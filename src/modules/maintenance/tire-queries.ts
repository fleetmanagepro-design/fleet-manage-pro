import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/supabase/database.types";
import type { AssetKind } from "./labels";
import { tireCostPerMileCents, tireMiles, tireTotalCostCents, type TireStatus } from "./tires";

export type Tire = Tables<"tires">;
export type TireEvent = Tables<"tire_events">;

export type TireRow = Tire & {
  assetLabel: string | null;
  assetHref: string | null;
  vendorName: string | null;
  miles: number;
  totalCostCents: number;
  cpmCents: number | null;
};

type RawTire = Tire & {
  trucks: { unit_number: string } | null;
  trailers: { unit_number: string } | null;
  vendors: { name: string } | null;
  tire_events: Pick<TireEvent, "event_type" | "truck_id" | "trailer_id" | "miles" | "cost_cents" | "event_on" | "created_at">[];
};

const SELECT = "*, trucks(unit_number), trailers(unit_number), vendors(name), tire_events(event_type, truck_id, trailer_id, miles, cost_cents, event_on, created_at)";

async function estimates(organizationId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("org_meter_estimates", { p_org: organizationId });
  if (error) throw error;
  return new Map((data ?? []).map((e) => [e.asset_id, e.estimated_miles]));
}

function shape(t: RawTire, est: Map<string, number | null>): TireRow {
  const { trucks, trailers, vendors, tire_events, ...rest } = t;
  const events = [...(tire_events ?? [])].sort((a, b) => a.event_on.localeCompare(b.event_on) || a.created_at.localeCompare(b.created_at));
  const assetId = t.truck_id ?? t.trailer_id;
  const miles = tireMiles(events, assetId ? (est.get(assetId) ?? null) : null);
  const totalCostCents = tireTotalCostCents(t.cost_cents, events);
  return {
    ...rest,
    assetLabel: t.truck_id ? `Truck ${trucks?.unit_number}` : t.trailer_id ? `Trailer ${trailers?.unit_number}` : null,
    assetHref: t.truck_id ? `/trucks/${t.truck_id}` : t.trailer_id ? `/trailers/${t.trailer_id}` : null,
    vendorName: vendors?.name ?? null,
    miles,
    totalCostCents,
    cpmCents: tireCostPerMileCents(totalCostCents, miles),
  };
}

export async function listTires(organizationId: string, filter: { status?: TireStatus; asset?: { kind: AssetKind; id: string } } = {}): Promise<TireRow[]> {
  const supabase = await createClient();
  let q = supabase.from("tires").select(SELECT).eq("organization_id", organizationId);
  if (filter.status) q = q.eq("status", filter.status);
  if (filter.asset) q = q.eq(filter.asset.kind === "truck" ? "truck_id" : "trailer_id", filter.asset.id);
  try {
    const [{ data, error }, est] = await Promise.all([q.order("created_at", { ascending: false }).limit(1000), estimates(organizationId)]);
    if (error) throw error;
    return ((data ?? []) as unknown as RawTire[]).map((t) => shape(t, est));
  } catch (error) {
    console.error("listTires failed", { organizationId, error });
    throw new Error("Could not load tires.");
  }
}

export type TireEventRow = TireEvent & { assetLabel: string | null };

export async function getTire(organizationId: string, id: string): Promise<(TireRow & { events: TireEventRow[] }) | null> {
  const supabase = await createClient();
  try {
    const [{ data, error }, { data: events, error: evError }, est] = await Promise.all([
      supabase.from("tires").select(SELECT).eq("organization_id", organizationId).eq("id", id).maybeSingle(),
      supabase.from("tire_events").select("*, trucks(unit_number), trailers(unit_number)").eq("organization_id", organizationId)
        .eq("tire_id", id).order("event_on").order("created_at"),
      estimates(organizationId),
    ]);
    if (error || evError) throw error ?? evError;
    if (!data) return null;
    return {
      ...shape(data as unknown as RawTire, est),
      events: ((events ?? []) as unknown as (TireEvent & { trucks: { unit_number: string } | null; trailers: { unit_number: string } | null })[])
        .map(({ trucks, trailers, ...e }) => ({
          ...e,
          assetLabel: e.truck_id ? `Truck ${trucks?.unit_number}` : e.trailer_id ? `Trailer ${trailers?.unit_number}` : null,
        })),
    };
  } catch (error) {
    console.error("getTire failed", { id, error });
    throw new Error("Could not load this tire.");
  }
}

/** Spares and retreaded tires ready to mount, for the "Mount" picker. */
export async function mountableTires(organizationId: string): Promise<Pick<Tire, "id" | "brand" | "model" | "size" | "dot_code" | "tread_32nds">[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("tires").select("id, brand, model, size, dot_code, tread_32nds")
    .eq("organization_id", organizationId).eq("status", "spare").order("size").order("brand");
  if (error) {
    console.error("mountableTires failed", { organizationId, error });
    throw new Error("Could not load spare tires.");
  }
  return data ?? [];
}

/** The tire setup (wide singles) and estimated miles of a truck or trailer. */
export async function assetTireSetup(organizationId: string, kind: AssetKind, id: string): Promise<{ wideSingle: boolean; estimatedMiles: number | null }> {
  const supabase = await createClient();
  const [{ data: asset, error }, { data: est, error: estError }] = await Promise.all([
    supabase.from(kind === "truck" ? "trucks" : "trailers").select("wide_single").eq("organization_id", organizationId).eq("id", id).maybeSingle(),
    supabase.rpc("asset_meter_estimate", { p_org: organizationId, p_kind: kind, p_asset: id }),
  ]);
  if (error || estError) {
    console.error("assetTireSetup failed", { id, error: error ?? estError });
    throw new Error("Could not load the tire setup.");
  }
  return { wideSingle: asset?.wide_single ?? false, estimatedMiles: est?.[0]?.estimated_miles ?? null };
}
