"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { redirect } from "next/navigation";
import type { PostgrestError } from "@supabase/supabase-js";
import { type ActionState, errorState, formValues, validationError } from "@/lib/action-state";
import { authorizeAction } from "@/lib/auth";
import { todayIn } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import {
  addTireSchema,
  mountTireSchema,
  removeTireSchema,
  rotateTireSchema,
  tireEventSchema,
  closeWorkOrderSchema,
  pmTemplateArchiveSchema,
  pmTemplateSchema,
  recordPmServiceSchema,
  createWorkOrderSchema,
  lineIdSchema,
  lineSchema,
  updateWorkOrderSchema,
  vendorIdSchema,
  reportIssueSchema,
  updateIssueSchema,
  issueIdSchema,
  closeIssueSchema,
  createWarrantySchema,
  updateWarrantySchema,
  voidWarrantySchema,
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
    case "warranty_other_asset":
      return fieldError("warrantyId", "That warranty is for another truck or trailer, or was voided.", formData);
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
      warranty_id: d.warrantyId ?? null,
      warranty_claim_number: d.warrantyId ? (d.warrantyClaimNumber ?? null) : null,
      // assigned by the database
      work_order_number: "",
    })
    .select("id")
    .single();
  if (error) return dbError("createWorkOrder", error, formData);
  // Opened from an issue: link it, so closing the work order resolves it (0014a).
  const issueId = z.uuid().safeParse(formData.get("issueId"));
  if (issueId.success) {
    const { error: linkError } = await supabase.rpc("link_issue_work_order", { p_issue: issueId.data, p_work_order: data.id });
    if (linkError) logError("createWorkOrder.linkIssue", linkError, { issueId: issueId.data });
  }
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
      warranty_id: d.warrantyId ?? null,
      warranty_claim_number: d.warrantyId ? (d.warrantyClaimNumber ?? null) : null,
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

/** The Vendors page: add a vendor (no id) or edit one. */
export async function saveVendor(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorizeAction("maintenance.edit");
  if (!ctx) return errorState(NO_PERMISSION, formData);
  const parsed = vendorSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError(parsed.error, formData);
  const id = formData.get("id");
  const v = parsed.data;
  const columns = {
    name: v.name, phone: v.phone ?? null, email: v.email ?? null, city: v.city ?? null, state: v.state ?? null,
    notes: v.notes ?? null,
  };
  const supabase = await createClient();
  const { error } = typeof id === "string" && id
    ? await supabase.from("vendors").update(columns).eq("organization_id", ctx.active.organizationId).eq("id", id)
    : await supabase.from("vendors").insert({ organization_id: ctx.active.organizationId, ...columns });
  if (error) {
    if (error.code === "23505") return fieldError("name", "A vendor with this name already exists.", formData);
    if (error.code === "42501") return errorState(NO_PERMISSION, formData);
    logError("saveVendor", error);
    return errorState(UNEXPECTED, formData);
  }
  refresh();
  return { status: "success", message: id ? "Vendor saved." : `${v.name} added.` };
}

/** Archive a vendor (it stays on its work orders) or bring it back. */
export async function setVendorArchived(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorizeAction("maintenance.edit");
  if (!ctx) return errorState(NO_PERMISSION);
  const parsed = vendorIdSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) return errorState(UNEXPECTED);
  const archive = formData.get("archive") === "1";
  const supabase = await createClient();
  const { data, error } = await supabase.from("vendors")
    .update({ archived_at: archive ? new Date().toISOString() : null })
    .eq("organization_id", ctx.active.organizationId).eq("id", parsed.data.id).select("id");
  if (error) {
    logError("setVendorArchived", error);
    return errorState(UNEXPECTED);
  }
  if (!data?.length) return errorState(NO_PERMISSION);
  refresh();
  return { status: "success", message: archive ? "Vendor archived." : "Vendor restored." };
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

// ---------------------------------------------------------------------------
// Tires (0006c)
// ---------------------------------------------------------------------------

function tireError(action: string, error: PostgrestError, formData: FormData): ActionState {
  switch (error.hint) {
    case "position_taken": return fieldError("position", "Another tire is on that position.", formData);
    case "bad_position": return fieldError("position", "That position isn't on this truck or trailer.", formData);
    case "tire_not_available": return errorState("Only a spare tire can be mounted. A tire at the retreader is recorded back first.", formData);
    case "tire_not_mounted": return errorState("This tire isn't on a truck or trailer.", formData);
    case "tire_mounted": return errorState("Take the tire off first.", formData);
    case "tire_scrapped": return errorState("This tire is scrapped.", formData);
    case "not_at_retread": return errorState("Only a tire sent to retread comes back retreaded.", formData);
    case "tread_required": return fieldError("tread32nds", "Enter the tread depth.", formData);
    case "date_in_future": return fieldError("on", "The date can't be in the future.", formData);
    case "tires_on_positions": return errorState("Take the tires off the positions that change first.", formData);
  }
  return dbError(action, error, formData);
}

export async function addTire(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorizeAction("maintenance.edit");
  if (!ctx) return errorState(NO_PERMISSION, formData);
  const parsed = addTireSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError(parsed.error, formData);
  const d = parsed.data;
  const supabase = await createClient();
  const count = d.count ?? 1;
  for (let i = 0; i < count; i++) {
    const { error } = await supabase.rpc("add_tire", {
      p_org: ctx.active.organizationId, p_brand: d.brand, p_model: d.model, p_size: d.size, p_dot_code: d.dotCode,
      p_purchased_on: d.purchasedOn, p_cost_cents: d.costCents ?? 0, p_vendor: d.vendorId,
      p_tread_32nds: d.tread32nds, p_notes: d.notes,
    });
    if (error) return tireError("addTire", error, formData);
  }
  refresh();
  return { status: "success", message: count === 1 ? "Tire added as a spare." : `${count} tires added as spares.` };
}

export async function mountTire(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorizeAction("maintenance.edit");
  if (!ctx) return errorState(NO_PERMISSION, formData);
  const parsed = mountTireSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError(parsed.error, formData);
  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("mount_tire", {
    p_tire: d.tireId, p_kind: d.asset.kind, p_asset: d.asset.id, p_position: d.position, p_on: d.on, p_miles: d.miles ?? undefined,
  });
  if (error) return tireError("mountTire", error, formData);
  refresh();
  return { status: "success", message: "Tire mounted." };
}

export async function removeTire(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorizeAction("maintenance.edit");
  if (!ctx) return errorState(NO_PERMISSION, formData);
  const parsed = removeTireSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError(parsed.error, formData);
  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_tire", {
    p_tire: d.tireId, p_to: d.to, p_on: d.on, p_miles: d.miles ?? undefined, p_tread: d.tread32nds ?? undefined, p_note: d.note ?? "",
  });
  if (error) return tireError("removeTire", error, formData);
  refresh();
  return { status: "success", message: d.to === "spare" ? "Tire removed; it's a spare now." : d.to === "retread" ? "Tire sent to retread." : "Tire scrapped." };
}

export async function rotateTire(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorizeAction("maintenance.edit");
  if (!ctx) return errorState(NO_PERMISSION, formData);
  const parsed = rotateTireSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError(parsed.error, formData);
  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("rotate_tire", { p_tire: d.tireId, p_position: d.position, p_on: d.on, p_miles: d.miles ?? undefined });
  if (error) return tireError("rotateTire", error, formData);
  refresh();
  return { status: "success", message: "Tire moved." };
}

export async function recordTireEvent(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorizeAction("maintenance.edit");
  if (!ctx) return errorState(NO_PERMISSION, formData);
  const parsed = tireEventSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError(parsed.error, formData);
  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("record_tire_event", {
    p_tire: d.tireId, p_type: d.type, p_on: d.on, p_tread: d.tread32nds ?? undefined, p_cost_cents: d.costCents ?? undefined, p_note: d.note ?? "",
  });
  if (error) return tireError("recordTireEvent", error, formData);
  refresh();
  return { status: "success", message: "Saved." };
}

export async function setWideSingle(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorizeAction(["maintenance.edit"]);
  if (!ctx) return errorState(NO_PERMISSION, formData);
  const kind = formData.get("kind") === "trailer" ? "trailer" : "truck";
  const id = String(formData.get("id") ?? "");
  const wide = formData.get("wideSingle") === "on";
  const supabase = await createClient();
  const { data, error } = await supabase.from(kind === "truck" ? "trucks" : "trailers").update({ wide_single: wide })
    .eq("organization_id", ctx.active.organizationId).eq("id", id).select("id");
  if (error) return tireError("setWideSingle", error, formData);
  if (!data?.length) return errorState(NO_PERMISSION, formData);
  refresh();
  return { status: "success", message: wide ? "Set to wide single tires." : "Set to dual tires." };
}

// ---------------------------------------------------------------------------
// Issues (0014a)
// ---------------------------------------------------------------------------

function issueDbError(action: string, error: PostgrestError, formData?: FormData): ActionState {
  switch (error.hint) {
    case "issue_not_open": return errorState("This issue is no longer open.", formData);
    case "reason_required": return fieldError("note", "Say why it is dismissed.", formData);
  }
  if (error.code === "42501") return errorState(NO_PERMISSION, formData);
  if (error.code === "23503") return errorState("That truck or trailer isn't in this company.", formData);
  logError(action, error);
  return errorState(UNEXPECTED, formData);
}

/** Anyone who sees the truck or trailer reports an issue on it (RLS decides). */
export async function reportIssue(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorizeAction("fleet.view");
  if (!ctx) return errorState(NO_PERMISSION, formData);
  const parsed = reportIssueSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError(parsed.error, formData);
  const d = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.from("issues").insert({
    organization_id: ctx.active.organizationId,
    asset_type: d.asset.kind,
    truck_id: d.asset.kind === "truck" ? d.asset.id : null,
    trailer_id: d.asset.kind === "trailer" ? d.asset.id : null,
    title: d.title,
    description: d.description ?? null,
    priority: d.priority,
    odometer: d.odometer ?? null,
    reported_by: ctx.user.id,
    reported_on: todayIn(ctx.active.timezone),
    // assigned by the database
    issue_number: "",
  }).select("id, issue_number").single();
  if (error) return issueDbError("reportIssue", error, formData);
  refresh();
  return { status: "success", message: `${data.issue_number} reported.`, data: { id: data.id } };
}

export async function updateIssue(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorizeAction("maintenance.edit");
  if (!ctx) return errorState(NO_PERMISSION, formData);
  const parsed = updateIssueSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError(parsed.error, formData);
  const d = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.from("issues")
    .update({ title: d.title, description: d.description ?? null, priority: d.priority, odometer: d.odometer ?? null })
    .eq("organization_id", ctx.active.organizationId).eq("id", d.id).select("id");
  if (error) return issueDbError("updateIssue", error, formData);
  if (!data?.length) return errorState("This issue is no longer open.", formData);
  refresh();
  return { status: "success", message: "Issue saved." };
}

async function closeIssue(fn: "resolve_issue" | "dismiss_issue", formData: FormData, done: string): Promise<ActionState> {
  const ctx = await authorizeAction("maintenance.edit");
  if (!ctx) return errorState(NO_PERMISSION, formData);
  const parsed = closeIssueSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError(parsed.error, formData);
  const supabase = await createClient();
  const { error } = fn === "resolve_issue"
    ? await supabase.rpc("resolve_issue", { p_issue: parsed.data.id, p_note: parsed.data.note ?? "" })
    : await supabase.rpc("dismiss_issue", { p_issue: parsed.data.id, p_reason: parsed.data.note ?? "" });
  if (error) return issueDbError(fn, error, formData);
  refresh();
  return { status: "success", message: done };
}

export async function resolveIssue(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return closeIssue("resolve_issue", formData, "Issue resolved.");
}

export async function dismissIssue(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return closeIssue("dismiss_issue", formData, "Issue dismissed.");
}

export async function reopenIssue(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorizeAction("maintenance.edit");
  if (!ctx) return errorState(NO_PERMISSION);
  const parsed = issueIdSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return errorState(UNEXPECTED);
  const supabase = await createClient();
  const { error } = await supabase.rpc("reopen_issue", { p_issue: parsed.data.id });
  if (error) return issueDbError("reopenIssue", error);
  refresh();
  return { status: "success", message: "Issue reopened." };
}

// ---------------------------------------------------------------------------
// Warranties (0015a)
// ---------------------------------------------------------------------------

function warrantyDbError(action: string, error: PostgrestError, formData?: FormData): ActionState {
  switch (error.hint) {
    case "warranty_locked": return errorState("This warranty is voided and can't be changed.", formData);
    case "reason_required": return fieldError("reason", "Say why it is voided.", formData);
  }
  if (error.code === "42501") return errorState(NO_PERMISSION, formData);
  if (error.code === "23503") return errorState("That truck, trailer or vendor isn't in this company.", formData);
  if (error.code === "23514") return errorState("Check the dates and limits: the end can't be before the start.", formData);
  logError(action, error);
  return errorState(UNEXPECTED, formData);
}

type WarrantyData = {
  coverage: string; description?: string; vendorId?: string; warrantyNumber?: string; startsOn: string;
  expiresOn?: string; expiresAtMiles?: number; expiresAtHours?: number; notes?: string;
};
const warrantyColumns = (d: WarrantyData) => ({
  coverage: d.coverage,
  description: d.description ?? null,
  vendor_id: d.vendorId ?? null,
  warranty_number: d.warrantyNumber ?? null,
  starts_on: d.startsOn,
  expires_on: d.expiresOn ?? null,
  expires_at_miles: d.expiresAtMiles ?? null,
  expires_at_hours: d.coverage === "reefer_unit" ? (d.expiresAtHours ?? null) : null,
  notes: d.notes ?? null,
});

export async function createWarranty(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorizeAction("maintenance.edit");
  if (!ctx) return errorState(NO_PERMISSION, formData);
  const parsed = createWarrantySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError(parsed.error, formData);
  const d = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.from("warranties").insert({
    organization_id: ctx.active.organizationId,
    asset_type: d.asset.kind,
    truck_id: d.asset.kind === "truck" ? d.asset.id : null,
    trailer_id: d.asset.kind === "trailer" ? d.asset.id : null,
    ...warrantyColumns(d),
  }).select("id").single();
  if (error) return warrantyDbError("createWarranty", error, formData);
  refresh();
  return { status: "success", message: "Warranty added.", data: { id: data.id } };
}

export async function updateWarranty(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorizeAction("maintenance.edit");
  if (!ctx) return errorState(NO_PERMISSION, formData);
  const parsed = updateWarrantySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError(parsed.error, formData);
  const d = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.from("warranties").update(warrantyColumns(d))
    .eq("organization_id", ctx.active.organizationId).eq("id", d.id).select("id");
  if (error) return warrantyDbError("updateWarranty", error, formData);
  if (!data?.length) return errorState("This warranty is voided and can't be changed.", formData);
  refresh();
  return { status: "success", message: "Warranty saved." };
}

export async function voidWarranty(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorizeAction("maintenance.edit");
  if (!ctx) return errorState(NO_PERMISSION, formData);
  const parsed = voidWarrantySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError(parsed.error, formData);
  const supabase = await createClient();
  const { error } = await supabase.rpc("void_warranty", { p_warranty: parsed.data.id, p_reason: parsed.data.reason });
  if (error) return warrantyDbError("voidWarranty", error, formData);
  refresh();
  return { status: "success", message: "Warranty voided." };
}
