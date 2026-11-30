"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import type { PostgrestError } from "@supabase/supabase-js";
import { type ActionState, errorState, formValues, validationError } from "@/lib/action-state";
import { authorizeAction } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import {
  closeWorkOrderSchema,
  pmTemplateArchiveSchema,
  pmTemplateSchema,
  recordPmServiceSchema,
  createWorkOrderSchema,
  lineIdSchema,
  lineSchema,
  updateWorkOrderSchema,
  vendorSchema,
  voidWorkOrderSchema,
} from "./schemas";

const NO_PERMISSION = "You don't have permission to do that.";
const UNEXPECTED = "Something went wrong. Please try again.";

function logError(action: string, error: unknown, context: Record<string, unknown> = {}) {
  console.error(`[maintenance.${action}]`, { ...context, error });
}

function fieldError(field: string, message: string, formData?: FormData): ActionState {
  return {
    status: "error", message: "Please fix the highlighted fields.", fieldErrors: { [field]: [message] },
    values: formData ? formValues(formData) : undefined,
  };
}

/** Database errors from 0006a as form feedback. */
function dbError(action: string, error: PostgrestError, formData?: FormData): ActionState {
  switch (error.hint) {
    case "work_order_locked":
      return errorState("This work order is closed or voided and can't be changed.", formData);
    case "closed_before_opened":
      return fieldError("closedOn", "The closing date can't be before the opening date.", formData);
    case "closed_in_future":
      return fieldError("closedOn", "The closing date can't be in the future.", formData);
    case "reason_required":
      return fieldError("reason", "Say why it is voided.", formData);
    case "pm_needs_preventive":
      return fieldError("pmScheduleId", "Only a preventive work order services a PM schedule.", formData);
    case "pm_other_asset":
      return fieldError("pmScheduleId", "That PM service belongs to another truck or trailer.", formData);
    case "done_in_future":
      return fieldError("doneOn", "A service can't be recorded in the future.", formData);
  }
  if (error.code === "42501") return errorState(NO_PERMISSION, formData);
  if (error.code === "23503") return errorState("That truck, trailer or vendor isn't in this company.", formData);
  logError(action, error);
  return errorState(UNEXPECTED, formData);
}

export async function createWorkOrder(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorizeAction("maintenance.edit");
  if (!ctx) return errorState(NO_PERMISSION, formData);
  const parsed = createWorkOrderSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError(parsed.error, formData);
  const d = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("work_orders")
    .insert({
      organization_id: ctx.active.organizationId,
      asset_type: d.asset.kind,
      truck_id: d.asset.kind === "truck" ? d.asset.id : null,
      trailer_id: d.asset.kind === "trailer" ? d.asset.id : null,
      wo_type: d.woType,
      opened_on: d.openedOn,
      odometer_at_service: d.odometer ?? null,
      vendor_id: d.inHouse ? null : (d.vendorId ?? null),
      in_house: d.inHouse,
      description: d.description,
      notes: d.notes ?? null,
      pm_schedule_id: d.pmScheduleId ?? null,
      // assigned by the database
      work_order_number: "",
    })
    .select("id")
    .single();
  if (error) return dbError("createWorkOrder", error, formData);
  redirect(`/maintenance/${data.id}`);
}

export async function updateWorkOrder(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorizeAction("maintenance.edit");
  if (!ctx) return errorState(NO_PERMISSION, formData);
  const parsed = updateWorkOrderSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError(parsed.error, formData);
  const d = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("work_orders")
    .update({
      wo_type: d.woType,
      opened_on: d.openedOn,
      odometer_at_service: d.odometer ?? null,
      vendor_id: d.inHouse ? null : (d.vendorId ?? null),
      in_house: d.inHouse,
      description: d.description,
      notes: d.notes ?? null,
      pm_schedule_id: d.pmScheduleId ?? null,
    })
    .eq("organization_id", ctx.active.organizationId)
    .eq("id", d.id)
    .select("id");
  if (error) return dbError("updateWorkOrder", error, formData);
  if (!data?.length) return errorState("This work order is closed or voided and can't be changed.", formData);
  redirect(`/maintenance/${d.id}`);
}

export async function addLine(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorizeAction("maintenance.edit");
  if (!ctx) return errorState(NO_PERMISSION, formData);
  const parsed = lineSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError(parsed.error, formData);
  const d = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.from("work_order_lines").insert({
    organization_id: ctx.active.organizationId,
    work_order_id: d.workOrderId,
    line_type: d.lineType,
    description: d.description,
    quantity: d.quantity,
    unit_cost_cents: d.unitCostCents as number,
  });
  if (error) return dbError("addLine", error, formData);
  refresh();
  return { status: "success", message: "Line added." };
}

export async function removeLine(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorizeAction("maintenance.edit");
  if (!ctx) return errorState(NO_PERMISSION);
  const parsed = lineIdSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return errorState(UNEXPECTED);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("work_order_lines").delete()
    .eq("organization_id", ctx.active.organizationId).eq("id", parsed.data.id)
    .select("id");
  if (error) return dbError("removeLine", error);
  if (!data?.length) return errorState("This line can't be removed: the work order is closed or voided.");
  refresh();
  return { status: "success", message: "Line removed." };
}

export async function closeWorkOrder(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorizeAction("maintenance.edit");
  if (!ctx) return errorState(NO_PERMISSION, formData);
  const parsed = closeWorkOrderSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError(parsed.error, formData);
  const d = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.rpc("close_work_order", {
    p_work_order: d.id,
    p_closed_on: d.closedOn,
    p_odometer: d.odometer ?? undefined,
    p_downtime_days: d.downtimeDays ?? undefined,
  });
  if (error) return dbError("closeWorkOrder", error, formData);
  refresh();
  return { status: "success", message: "Work order closed." };
}

export async function voidWorkOrder(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorizeAction("maintenance.edit");
  if (!ctx) return errorState(NO_PERMISSION, formData);
  const parsed = voidWorkOrderSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError(parsed.error, formData);

  const supabase = await createClient();
  const { error } = await supabase.rpc("void_work_order", { p_work_order: parsed.data.id, p_reason: parsed.data.reason });
  if (error) return dbError("voidWorkOrder", error, formData);
  refresh();
  return { status: "success", message: "Work order voided." };
}

export type CreateVendorResult =
  | { ok: true; vendor: { id: string; name: string } }
  | { ok: false; message: string; fieldErrors?: Record<string, string[] | undefined> };

/** Adds a vendor from the work order form ("+ Add vendor") and hands it back to be selected. */
export async function createVendor(input: unknown): Promise<CreateVendorResult> {
  const ctx = await authorizeAction("maintenance.edit");
  if (!ctx) return { ok: false, message: NO_PERMISSION };
  const parsed = vendorSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of parsed.error.issues) (fieldErrors[String(issue.path[0] ?? "form")] ??= []).push(issue.message);
    return { ok: false, message: "Please fix the highlighted fields.", fieldErrors };
  }
  const v = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("vendors")
    .insert({
      organization_id: ctx.active.organizationId,
      name: v.name, phone: v.phone ?? null, email: v.email ?? null, city: v.city ?? null, state: v.state ?? null,
      notes: v.notes ?? null,
    })
    .select("id, name")
    .single();
  if (error) {
    if (error.code === "23505") return { ok: false, message: "A vendor with this name already exists.", fieldErrors: { name: ["A vendor with this name already exists."] } };
    if (error.code === "42501") return { ok: false, message: NO_PERMISSION };
    logError("createVendor", error);
    return { ok: false, message: UNEXPECTED };
  }
  return { ok: true, vendor: data };
}

// ---------------------------------------------------------------------------
// PM (0006b)
// ---------------------------------------------------------------------------

/** Record a service done outside a work order (e.g. the last oil change before using the app). */
export async function recordPmService(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorizeAction("maintenance.edit");
  if (!ctx) return errorState(NO_PERMISSION, formData);
  const parsed = recordPmServiceSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError(parsed.error, formData);
  const d = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("pm_schedules")
    .update({ last_done_on: d.doneOn, last_done_miles: d.miles ?? null, last_done_hours: d.hours ?? null })
    .eq("organization_id", ctx.active.organizationId).eq("id", d.id)
    .select("id");
  if (error) return dbError("recordPmService", error, formData);
  if (!data?.length) return errorState(NO_PERMISSION, formData);
  refresh();
  return { status: "success", message: "Service recorded." };
}

export async function savePmTemplate(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorizeAction("maintenance.edit");
  if (!ctx) return errorState(NO_PERMISSION, formData);
  const parsed = pmTemplateSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError(parsed.error, formData);
  const d = parsed.data;
  const values = {
    name: d.name,
    interval_miles: d.intervalMiles ?? null,
    interval_days: d.intervalDays ?? null,
    interval_hours: d.intervalHours ?? null,
  };
  const supabase = await createClient();
  const { error } = d.id
    ? await supabase.from("pm_templates").update(values).eq("organization_id", ctx.active.organizationId).eq("id", d.id)
    : await supabase.from("pm_templates").insert({ ...values, organization_id: ctx.active.organizationId, applies_to: d.appliesTo });
  if (error) {
    if (error.code === "23505") return fieldError("name", "A service with this name already exists.", formData);
    if (error.code === "23514") return errorState("Hours are for reefer services, and every service needs an interval.", formData);
    return dbError("savePmTemplate", error, formData);
  }
  refresh();
  return { status: "success", message: d.id ? "Service saved." : "Service added to every matching truck or trailer." };
}

export async function archivePmTemplate(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorizeAction("maintenance.edit");
  if (!ctx) return errorState(NO_PERMISSION);
  const parsed = pmTemplateArchiveSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return errorState(UNEXPECTED);
  const supabase = await createClient();
  const { error } = await supabase
    .from("pm_templates")
    .update({ archived_at: parsed.data.archive === "1" ? new Date().toISOString() : null })
    .eq("organization_id", ctx.active.organizationId).eq("id", parsed.data.id);
  if (error) {
    if (error.code === "23505") return errorState("An active service already has this name.");
    return dbError("archivePmTemplate", error);
  }
  refresh();
  return { status: "success", message: parsed.data.archive === "1" ? "Service turned off." : "Service turned back on." };
}
