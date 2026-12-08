"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import type { PostgrestError } from "@supabase/supabase-js";
import { type ActionState, errorState, formValues, validationError } from "@/lib/action-state";
import { authorizeAction } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { addUnitsSchema, createPolicySchema, removeUnitSchema, updatePolicySchema, voidPolicySchema } from "./schemas";

const NO_PERMISSION = "You don't have permission to do that.";
const UNEXPECTED = "Something went wrong. Please try again.";

function logError(action: string, error: unknown, context: Record<string, unknown> = {}) {
  console.error(`[insurance.${action}]`, { ...context, error });
}

function fieldError(field: string, message: string, formData?: FormData): ActionState {
  return {
    status: "error", message: "Please fix the highlighted fields.", fieldErrors: { [field]: [message] },
    values: formData ? formValues(formData) : undefined,
  };
}

/** Database errors from 0017a as form feedback. */
function dbError(action: string, error: PostgrestError, formData?: FormData): ActionState {
  switch (error.hint) {
    case "policy_locked": return errorState("This policy is voided and can't be changed.", formData);
    case "unit_locked": return errorState("That unit was already taken off this policy.", formData);
    case "reason_required": return fieldError("reason", "Say why it is voided.", formData);
  }
  if (error.code === "42501") return errorState(NO_PERMISSION, formData);
  if (error.code === "23505") return errorState("One of those units is already on this policy.", formData);
  if (error.code === "23503") return errorState("That truck or trailer isn't in this company.", formData);
  if (error.code === "23514") return errorState("Check the dates: a policy expires after it starts, and a unit comes off after it went on.", formData);
  logError(action, error);
  return errorState(UNEXPECTED, formData);
}

type PolicyData = {
  coverage: string; description?: string; insurer: string; policyNumber: string; agentName?: string; agentPhone?: string;
  agentEmail?: string; startsOn: string; expiresOn: string; limitCents?: number; deductibleCents?: number;
  premiumCents?: number; premiumPeriod?: string; notes?: string;
};
const policyColumns = (d: PolicyData) => ({
  coverage: d.coverage,
  description: d.description ?? null,
  insurer: d.insurer,
  policy_number: d.policyNumber,
  agent_name: d.agentName ?? null,
  agent_phone: d.agentPhone ?? null,
  agent_email: d.agentEmail ?? null,
  starts_on: d.startsOn,
  expires_on: d.expiresOn,
  limit_cents: d.limitCents ?? null,
  deductible_cents: d.deductibleCents ?? null,
  premium_cents: d.premiumCents ?? null,
  premium_period: d.premiumCents === undefined ? null : (d.premiumPeriod ?? null),
  notes: d.notes ?? null,
});

export async function createPolicy(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorizeAction("insurance.edit");
  if (!ctx) return errorState(NO_PERMISSION, formData);
  const parsed = createPolicySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError(parsed.error, formData);
  const supabase = await createClient();
  const { data, error } = await supabase.from("insurance_policies")
    .insert({ organization_id: ctx.active.organizationId, ...policyColumns(parsed.data) }).select("id").single();
  if (error) return dbError("createPolicy", error, formData);
  redirect(`/insurance/${data.id}`);
}

export async function updatePolicy(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorizeAction("insurance.edit");
  if (!ctx) return errorState(NO_PERMISSION, formData);
  const parsed = updatePolicySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError(parsed.error, formData);
  const supabase = await createClient();
  const { data, error } = await supabase.from("insurance_policies").update(policyColumns(parsed.data))
    .eq("organization_id", ctx.active.organizationId).eq("id", parsed.data.id).select("id");
  if (error) return dbError("updatePolicy", error, formData);
  if (!data?.length) return errorState("This policy is voided and can't be changed.", formData);
  refresh();
  return { status: "success", message: "Policy saved." };
}

export async function voidPolicy(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorizeAction("insurance.edit");
  if (!ctx) return errorState(NO_PERMISSION, formData);
  const parsed = voidPolicySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError(parsed.error, formData);
  const supabase = await createClient();
  const { error } = await supabase.rpc("void_insurance_policy", { p_policy: parsed.data.id, p_reason: parsed.data.reason });
  if (error) return dbError("voidPolicy", error, formData);
  refresh();
  return { status: "success", message: "Policy voided." };
}

/** Put trucks and trailers on a policy (the schedule of autos). Units already on it are skipped. */
export async function addPolicyUnits(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorizeAction("insurance.edit");
  if (!ctx) return errorState(NO_PERMISSION, formData);
  const parsed = addUnitsSchema.safeParse({
    policyId: formData.get("policyId"), addedOn: formData.get("addedOn"), units: formData.getAll("units"),
  });
  if (!parsed.success) return validationError(parsed.error, formData);
  const d = parsed.data;
  const orgId = ctx.active.organizationId;
  const supabase = await createClient();
  const { data: current, error: readError } = await supabase.from("insurance_policy_units")
    .select("truck_id, trailer_id").eq("organization_id", orgId).eq("policy_id", d.policyId).is("removed_on", null);
  if (readError) return dbError("addPolicyUnits", readError, formData);
  const already = new Set((current ?? []).map((u) => u.truck_id ?? u.trailer_id));
  const rows = d.units.filter((u) => !already.has(u.id)).map((u) => ({
    organization_id: orgId,
    policy_id: d.policyId,
    asset_type: u.kind,
    truck_id: u.kind === "truck" ? u.id : null,
    trailer_id: u.kind === "trailer" ? u.id : null,
    added_on: d.addedOn,
  }));
  if (rows.length === 0) return { status: "success", message: "Those units are already on this policy." };
  const { error } = await supabase.from("insurance_policy_units").insert(rows);
  if (error) return dbError("addPolicyUnits", error, formData);
  refresh();
  return { status: "success", message: rows.length === 1 ? "1 unit added." : `${rows.length} units added.` };
}

/** Take a unit off a policy; it stays listed as history. */
export async function removePolicyUnit(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorizeAction("insurance.edit");
  if (!ctx) return errorState(NO_PERMISSION, formData);
  const parsed = removeUnitSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError(parsed.error, formData);
  const supabase = await createClient();
  const { data, error } = await supabase.from("insurance_policy_units").update({ removed_on: parsed.data.removedOn })
    .eq("organization_id", ctx.active.organizationId).eq("id", parsed.data.id).select("id");
  if (error) return dbError("removePolicyUnit", error, formData);
  if (!data?.length) return errorState("That unit is no longer on this policy.", formData);
  refresh();
  return { status: "success", message: "Taken off the policy." };
}
