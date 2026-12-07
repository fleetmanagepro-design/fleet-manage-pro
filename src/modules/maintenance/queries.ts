import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/supabase/database.types";
import { type VendorStats, vendorStats, workOrderTotals, type WorkOrderTotals } from "./calculations";
import type { AssetKind, WorkOrderStatus, WorkOrderType } from "./labels";

export type Vendor = Tables<"vendors">;
export type WorkOrderLine = Tables<"work_order_lines">;

export type WorkOrderRow = Tables<"work_orders"> & {
  assetLabel: string;
  vendorName: string | null;
  totals: WorkOrderTotals;
};

const SELECT = "*, trucks(unit_number), trailers(unit_number), vendors(name), work_order_lines(line_type, total_cents)";

type Raw = Tables<"work_orders"> & {
  trucks: { unit_number: string } | null;
  trailers: { unit_number: string } | null;
  vendors: { name: string } | null;
  work_order_lines: { line_type: WorkOrderLine["line_type"]; total_cents: number | null }[];
};

function shape(w: Raw): WorkOrderRow {
  const { trucks, trailers, vendors, work_order_lines, ...rest } = w;
  return {
    ...rest,
    assetLabel: w.asset_type === "truck" ? `Truck ${trucks?.unit_number ?? "?"}` : `Trailer ${trailers?.unit_number ?? "?"}`,
    vendorName: vendors?.name ?? null,
    totals: workOrderTotals((work_order_lines ?? []).map((l) => ({ line_type: l.line_type, total_cents: l.total_cents ?? 0 }))),
  };
}

export type WorkOrderFilter = {
  status?: WorkOrderStatus;
  woType?: WorkOrderType;
  asset?: { kind: AssetKind; id: string };
  vendorId?: string;
  warrantyId?: string;
};

/** Work orders, newest first. RLS returns nothing to those who may not see maintenance. */
export async function listWorkOrders(organizationId: string, filter: WorkOrderFilter = {}): Promise<WorkOrderRow[]> {
  const supabase = await createClient();
  let q = supabase.from("work_orders").select(SELECT).eq("organization_id", organizationId);
  if (filter.status) q = q.eq("status", filter.status);
  if (filter.woType) q = q.eq("wo_type", filter.woType);
  if (filter.vendorId) q = q.eq("vendor_id", filter.vendorId);
  if (filter.warrantyId) q = q.eq("warranty_id", filter.warrantyId);
  if (filter.asset) q = q.eq(filter.asset.kind === "truck" ? "truck_id" : "trailer_id", filter.asset.id);
  const { data, error } = await q.order("opened_on", { ascending: false }).order("created_at", { ascending: false }).limit(500);
  if (error) {
    console.error("listWorkOrders failed", { organizationId, error });
    throw new Error("Could not load work orders.");
  }
  return ((data ?? []) as unknown as Raw[]).map(shape);
}

export type WorkOrderDetail = WorkOrderRow & { lines: WorkOrderLine[] };

export async function getWorkOrder(organizationId: string, id: string): Promise<WorkOrderDetail | null> {
  const supabase = await createClient();
  const [{ data, error }, { data: lines, error: linesError }] = await Promise.all([
    supabase.from("work_orders").select(SELECT).eq("organization_id", organizationId).eq("id", id).maybeSingle(),
    supabase.from("work_order_lines").select("*").eq("organization_id", organizationId).eq("work_order_id", id)
      .order("created_at"),
  ]);
  if (error || linesError) {
    console.error("getWorkOrder failed", { id, error: error ?? linesError });
    throw new Error("Could not load this work order.");
  }
  if (!data) return null;
  return { ...shape(data as unknown as Raw), lines: lines ?? [] };
}

/** Vendors, by name. Archived ones only when asked (for the work orders that still name them). */
export async function listVendors(organizationId: string, includeArchived = false): Promise<Vendor[]> {
  const supabase = await createClient();
  let q = supabase.from("vendors").select("*").eq("organization_id", organizationId);
  if (!includeArchived) q = q.is("archived_at", null);
  const { data, error } = await q.order("name");
  if (error) {
    console.error("listVendors failed", { organizationId, error });
    throw new Error("Could not load vendors.");
  }
  return data ?? [];
}

export type VendorRow = Vendor & { stats: VendorStats };

/** The Vendors page: every vendor with its work orders, open ones, spending (closed) and last visit. */
export async function listVendorRows(organizationId: string, includeArchived: boolean): Promise<VendorRow[]> {
  const supabase = await createClient();
  const [vendors, orders] = await Promise.all([
    listVendors(organizationId, includeArchived),
    supabase.from("work_orders").select("vendor_id, status, opened_on, work_order_lines(line_type, total_cents)")
      .eq("organization_id", organizationId).not("vendor_id", "is", null),
  ]);
  if (orders.error) {
    console.error("listVendorRows failed", { organizationId, error: orders.error });
    throw new Error("Could not load vendors.");
  }
  const stats = vendorStats((orders.data ?? []).map((w) => ({
    vendor_id: w.vendor_id, status: w.status, opened_on: w.opened_on,
    totalCents: workOrderTotals((w.work_order_lines ?? []).map((l) => ({ line_type: l.line_type, total_cents: l.total_cents ?? 0 }))).totalCents,
  })));
  const none: VendorStats = { workOrders: 0, open: 0, spentCents: 0, lastOn: null };
  return vendors.map((v) => ({ ...v, stats: stats.get(v.id) ?? none }));
}

export type AssetOption = { value: string; label: string; kind: AssetKind; id: string };

/** Trucks and trailers a work order can be opened on (not archived, not sold), for the picker. */
export async function workOrderAssetOptions(organizationId: string): Promise<AssetOption[]> {
  const supabase = await createClient();
  const [trucks, trailers] = await Promise.all([
    supabase.from("trucks").select("id, unit_number, make, model").eq("organization_id", organizationId)
      .is("archived_at", null).neq("status", "sold"),
    supabase.from("trailers").select("id, unit_number, trailer_type").eq("organization_id", organizationId)
      .is("archived_at", null).neq("status", "sold"),
  ]);
  if (trucks.error || trailers.error) {
    console.error("workOrderAssetOptions failed", { organizationId, error: trucks.error ?? trailers.error });
    throw new Error("Could not load trucks and trailers.");
  }
  const byUnit = (a: { unit_number: string }, b: { unit_number: string }) =>
    a.unit_number.localeCompare(b.unit_number, undefined, { numeric: true });
  return [
    ...(trucks.data ?? []).sort(byUnit).map((t) => ({
      value: `truck:${t.id}`, kind: "truck" as const, id: t.id,
      label: `Truck ${t.unit_number}${t.make ? ` · ${[t.make, t.model].filter(Boolean).join(" ")}` : ""}`,
    })),
    ...(trailers.data ?? []).sort(byUnit).map((t) => ({
      value: `trailer:${t.id}`, kind: "trailer" as const, id: t.id, label: `Trailer ${t.unit_number}`,
    })),
  ];
}
