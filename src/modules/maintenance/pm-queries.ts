import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/supabase/database.types";
import type { AssetKind } from "./labels";
import { comparePmDue, pmDue, type PmDue } from "./pm";

export type PmTemplate = Tables<"pm_templates">;

export type PmRow = {
  id: string;
  templateId: string;
  service: string;
  interval: { miles: number | null; days: number | null; hours: number | null };
  kind: AssetKind;
  assetId: string;
  assetLabel: string;
  assetHref: string;
  last: { on: string | null; miles: number | null; hours: number | null };
  lastWorkOrderId: string | null;
  estimatedMiles: number | null;
  estimateBaseOn: string | null;
  currentHours: number | null;
  due: PmDue;
};

type Raw = Tables<"pm_schedules"> & {
  pm_templates: Pick<PmTemplate, "name" | "applies_to" | "interval_miles" | "interval_days" | "interval_hours" | "archived_at"> | null;
  trucks: { unit_number: string; status: string; archived_at: string | null } | null;
  trailers: { unit_number: string; status: string; archived_at: string | null; trailer_type: string; reefer_hours: number | null } | null;
};

/**
 * PM schedules with when each is due, most urgent first. Leaves out archived templates, archived or sold assets,
 * and reefer services on trailers that are no longer reefers.
 */
export async function listPmRows(organizationId: string, today: string, asset?: { kind: AssetKind; id: string }): Promise<PmRow[]> {
  const supabase = await createClient();
  let q = supabase
    .from("pm_schedules")
    .select("*, pm_templates(name, applies_to, interval_miles, interval_days, interval_hours, archived_at), trucks(unit_number, status, archived_at), trailers(unit_number, status, archived_at, trailer_type, reefer_hours)")
    .eq("organization_id", organizationId);
  if (asset) q = q.eq(asset.kind === "truck" ? "truck_id" : "trailer_id", asset.id);
  const [{ data, error }, { data: estimates, error: estError }] = await Promise.all([
    q,
    supabase.rpc("org_meter_estimates", { p_org: organizationId }),
  ]);
  if (error || estError) {
    console.error("listPmRows failed", { organizationId, error: error ?? estError });
    throw new Error("Could not load PM schedules.");
  }
  const est = new Map((estimates ?? []).map((e) => [e.asset_id, e]));

  const rows: PmRow[] = [];
  for (const s of (data ?? []) as unknown as Raw[]) {
    const t = s.pm_templates;
    const a = s.asset_type === "truck" ? s.trucks : s.trailers;
    if (!t || t.archived_at || !a || a.archived_at || a.status === "sold") continue;
    if (t.applies_to === "reefer" && s.trailers?.trailer_type !== "reefer") continue;
    const assetId = (s.truck_id ?? s.trailer_id)!;
    const e = est.get(assetId);
    const interval = { miles: t.interval_miles, days: t.interval_days, hours: t.interval_hours };
    const last = { on: s.last_done_on, miles: s.last_done_miles, hours: s.last_done_hours };
    const currentHours = s.trailers?.reefer_hours ?? null;
    rows.push({
      id: s.id,
      templateId: s.pm_template_id,
      service: t.name,
      interval,
      kind: s.asset_type,
      assetId,
      assetLabel: `${s.asset_type === "truck" ? "Truck" : "Trailer"} ${a.unit_number}`,
      assetHref: `/${s.asset_type === "truck" ? "trucks" : "trailers"}/${assetId}`,
      last,
      lastWorkOrderId: s.last_work_order_id,
      estimatedMiles: e?.estimated_miles ?? null,
      estimateBaseOn: e?.base_on ?? null,
      currentHours,
      due: pmDue({ interval, last, today, estimatedMiles: e?.estimated_miles ?? null, currentHours }),
    });
  }
  return rows.sort((x, y) => comparePmDue(x.due, y.due) || x.assetLabel.localeCompare(y.assetLabel, undefined, { numeric: true }));
}

export async function listPmTemplates(organizationId: string): Promise<PmTemplate[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("pm_templates").select("*").eq("organization_id", organizationId).order("archived_at", { nullsFirst: true }).order("name");
  if (error) {
    console.error("listPmTemplates failed", { organizationId, error });
    throw new Error("Could not load PM templates.");
  }
  return data ?? [];
}
