"use server";

import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { PostgrestError } from "@supabase/supabase-js";
import { z } from "zod";
import { type ActionState, errorState, formValues, validationError } from "@/lib/action-state";
import { authorizeAction } from "@/lib/auth";
import { checkbox } from "@/lib/form-fields";
import { createClient } from "@/lib/supabase/server";
import { contactSchema, customerSchema, removeContactSchema } from "./schemas";

const NO_PERMISSION = "You don't have permission to do that.";
const UNEXPECTED = "Something went wrong. Please try again.";
const nullable = <T,>(v: T | undefined) => (v === undefined ? null : v);

function dbError(action: string, error: PostgrestError, formData?: FormData): ActionState {
  if (error.code === "42501") return errorState(NO_PERMISSION, formData);
  if (error.code === "23505" && formData) {
    return {
      status: "error",
      message: "Please fix the highlighted fields.",
      fieldErrors: { mcNumber: ["Another active customer already has this MC number."] },
      values: formValues(formData),
    };
  }
  console.error(`[customers.${action}]`, { error });
  return errorState(UNEXPECTED, formData);
}

function columns(c: z.infer<typeof customerSchema>) {
  return {
    name: c.name,
    customer_type: c.customerType,
    mc_number: nullable(c.mcNumber),
    billing_email: nullable(c.billingEmail),
    phone: nullable(c.phone),
    address_line1: nullable(c.addressLine1),
    city: nullable(c.city),
    state: nullable(c.state),
    zip: nullable(c.zip),
    payment_terms_days: c.paymentTermsDays,
    status: c.status,
    // The reason only means something while the customer is marked do-not-use.
    do_not_use_reason: c.status === "do_not_use" ? nullable(c.doNotUseReason) : null,
    notes: nullable(c.notes),
  };
}

export async function createCustomer(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorizeAction("customers.edit");
  if (!ctx) return errorState(NO_PERMISSION);
  const parsed = customerSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError(parsed.error, formData);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("customers")
    .insert({ organization_id: ctx.active.organizationId, ...columns(parsed.data) })
    .select("id")
    .single();
  if (error) return dbError("createCustomer", error, formData);
  revalidatePath("/customers");
  redirect(`/customers/${data.id}`);
}

export async function updateCustomer(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorizeAction("customers.edit");
  if (!ctx) return errorState(NO_PERMISSION);
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return errorState(UNEXPECTED);
  const parsed = customerSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError(parsed.error, formData);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("customers")
    .update(columns(parsed.data))
    .eq("organization_id", ctx.active.organizationId)
    .eq("id", id.data)
    .select("id");
  if (error) return dbError("updateCustomer", error, formData);
  if (!data?.length) return errorState(NO_PERMISSION, formData);
  revalidatePath("/customers");
  redirect(`/customers/${id.data}`);
}

export async function setCustomerArchived(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorizeAction("customers.edit");
  if (!ctx) return errorState(NO_PERMISSION);
  const parsed = z.object({ id: z.uuid(), archive: checkbox }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return errorState(UNEXPECTED);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("customers")
    .update({ archived_at: parsed.data.archive ? new Date().toISOString() : null })
    .eq("organization_id", ctx.active.organizationId)
    .eq("id", parsed.data.id)
    .select("id");
  if (error) {
    if (error.code === "23505") return errorState("Can't restore: another active customer now has the same MC number.");
    return dbError("setCustomerArchived", error);
  }
  if (!data?.length) return errorState(NO_PERMISSION);
  revalidatePath("/customers");
  refresh();
  return { status: "success", message: parsed.data.archive ? "Archived." : "Restored." };
}

export async function addContact(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorizeAction("customers.edit");
  if (!ctx) return errorState(NO_PERMISSION);
  const parsed = contactSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError(parsed.error, formData);
  const c = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.from("customer_contacts").insert({
    organization_id: ctx.active.organizationId,
    customer_id: c.customerId,
    name: c.name,
    email: nullable(c.email),
    phone: nullable(c.phone),
    role: nullable(c.role),
  });
  if (error) return dbError("addContact", error, formData);
  revalidatePath(`/customers/${c.customerId}`);
  refresh();
  return { status: "success", message: "Contact added." };
}

export async function removeContact(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorizeAction("customers.edit");
  if (!ctx) return errorState(NO_PERMISSION);
  const parsed = removeContactSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return errorState(UNEXPECTED);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("customer_contacts")
    .delete()
    .eq("organization_id", ctx.active.organizationId)
    .eq("id", parsed.data.id)
    .select("id");
  if (error) return dbError("removeContact", error);
  if (!data?.length) return errorState(NO_PERMISSION);
  revalidatePath(`/customers/${parsed.data.customerId}`);
  refresh();
  return { status: "success", message: "Contact removed." };
}

export type QuickCustomerInput = { name: string; customerType: string; mcNumber: string; billingEmail: string; phone: string };
export type QuickCustomerResult =
  | { ok: true; customer: { id: string; label: string } }
  | { ok: false; message: string; fieldErrors?: Record<string, string[] | undefined> };

/**
 * Adds a customer from the load form without leaving it (decision of 12/22/2026): the basics only, active, standard
 * 30-day terms; the rest is filled in later on the customer's page.
 */
export async function quickAddCustomer(input: QuickCustomerInput): Promise<QuickCustomerResult> {
  const ctx = await authorizeAction("customers.edit");
  if (!ctx) return { ok: false, message: NO_PERMISSION };
  const parsed = customerSchema.safeParse({
    name: input.name, customerType: input.customerType, mcNumber: input.mcNumber, billingEmail: input.billingEmail,
    phone: input.phone, paymentTermsDays: 30, status: "active",
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of parsed.error.issues) (fieldErrors[String(issue.path[0] ?? "form")] ??= []).push(issue.message);
    return { ok: false, message: "Please fix the highlighted fields.", fieldErrors };
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("customers")
    .insert({ organization_id: ctx.active.organizationId, ...columns(parsed.data) })
    .select("id, name")
    .single();
  if (error) {
    const state = dbError("quickAddCustomer", error, new FormData());
    return { ok: false, message: state.message ?? UNEXPECTED, fieldErrors: state.fieldErrors };
  }
  revalidatePath("/customers");
  return { ok: true, customer: { id: data.id, label: data.name } };
}
