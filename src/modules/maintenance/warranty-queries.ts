import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/supabase/database.types";
import type { AssetKind } from "./labels";
import { warrantyLimitText } from "./components/warranty-bits";
import { compareWarranties, WARRANTY_COVERAGE_LABELS, WARRANTY_STATUS_LABELS, type WarrantyCoverage, type WarrantyStanding, warrantyStanding } from "./warranties";

export type WarrantyRow = Omit<Tables<"warranties">, "coverage"> & WarrantyStanding & {
  coverage: WarrantyCoverage;
  kind: AssetKind;
  assetId: string;
  assetLabel: string;
  assetHref: string;
  vendorName: string | null;
  /** The asset's estimated miles and reefer hours now (what the limits are measured against). */
  currentMiles: number | null;
  currentHours: number | null;
};

const SELECT = "*, trucks(unit_number), trailers(unit_number, reefer_hours), vendors(name)";
type Raw = Tables<"warranties"> & {
  trucks: { unit_number: string } | null;
  trailers: { unit_number: string; reefer_hours: number | null } | null;
  vendors: { name: string } | null;
};

/** Warranties the user can see (RLS: maintenance readers, dispatch visibility on trucks), with where each stands today. */
export async function listWarranties(organizationId: string, today: string, filter: {
  asset?: { kind: AssetKind; id: string }; id?: string;
} = {}): Promise<WarrantyRow[]> {
  const supabase = await createClient();
  let q = supabase.from("warranties").select(SELECT).eq("organization_id", organizationId);
  if (filter.asset) q = q.eq(filter.asset.kind === "truck" ? "truck_id" : "trailer_id", filter.asset.id);
  if (filter.id) q = q.eq("id", filter.id);
  const [{ data, error }, { data: estimates, error: estError }] = await Promise.all([
    q.limit(1000),
    supabase.rpc("org_meter_estimates", { p_org: organizationId }),
  ]);
  if (error || estError) {
    console.error("listWarranties failed", { organizationId, error: error ?? estError });
    throw new Error("Could not load warranties.");
  }
  const miles = new Map((estimates ?? []).map((e) => [e.asset_id, e.estimated_miles]));
  return ((data ?? []) as unknown as Raw[]).map(({ trucks, trailers, vendors, ...w }) => {
    const kind = w.asset_type;
    const assetId = (w.truck_id ?? w.trailer_id)!;
    const currentMiles = miles.get(assetId) ?? null;
    const currentHours = trailers?.reefer_hours ?? null;
    return {
      ...w,
      ...warrantyStanding(w, today, { miles: currentMiles, hours: currentHours }),
      coverage: w.coverage as WarrantyCoverage,
      kind,
      assetId,
      assetLabel: kind === "truck" ? `Truck ${trucks?.unit_number ?? "—"}` : `Trailer ${trailers?.unit_number ?? "—"}`,
      assetHref: kind === "truck" ? `/trucks/${assetId}` : `/trailers/${assetId}`,
      vendorName: vendors?.name ?? null,
      currentMiles,
      currentHours,
    };
  }).sort((a, b) => compareWarranties(a, b) || a.assetLabel.localeCompare(b.assetLabel, undefined, { numeric: true }));
}

export async function getWarranty(organizationId: string, today: string, id: string): Promise<WarrantyRow | null> {
  return (await listWarranties(organizationId, today, { id }))[0] ?? null;
}

/** Warranties by asset picker value ("truck:<id>"), for the work order form. */
export function groupWarranties(rows: readonly WarrantyRow[]): Record<string, WarrantyOption[]> {
  const out: Record<string, WarrantyOption[]> = {};
  for (const r of rows) {
    if (r.status === "voided") continue;
    (out[`${r.kind}:${r.assetId}`] ??= []).push({
      id: r.id, status: r.status, covers: r.status === "active" || r.status === "expiring", label: warrantyLabel(r),
    });
  }
  return out;
}

export type WarrantyOption = { id: string; status: WarrantyRow["status"]; covers: boolean; label: string };

/** "Engine · Midwest Freightliner Dealer #EW-558120 · Until 01/01/2029 or 500,000 mi" (+ the status when it doesn't cover). */
function warrantyLabel(r: WarrantyRow): string {
  const by = [r.vendorName, r.warranty_number ? `#${r.warranty_number}` : null].filter(Boolean).join(" ");
  const covers = r.status === "active" || r.status === "expiring";
  return [WARRANTY_COVERAGE_LABELS[r.coverage], by || null, warrantyLimitText(r), covers ? null : WARRANTY_STATUS_LABELS[r.status]]
    .filter(Boolean).join(" · ");
}
