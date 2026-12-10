import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/supabase/database.types";
import {
  comparePolicies,
  onPolicy,
  type PolicyCoverage,
  type PolicyStanding,
  policyStanding,
  type PremiumPeriod,
} from "./policies";

export type PolicyUnit = {
  id: string;
  kind: "truck" | "trailer";
  assetId: string;
  label: string;
  href: string;
  added_on: string;
  removed_on: string | null;
  /** On the policy today (added, not yet taken off). */
  current: boolean;
};

export type PolicyRow = Omit<Tables<"insurance_policies">, "coverage" | "premium_period"> & PolicyStanding & {
  coverage: PolicyCoverage;
  premium_period: PremiumPeriod | null;
  units: PolicyUnit[];
};

const SELECT = "*, insurance_policy_units(id, asset_type, truck_id, trailer_id, added_on, removed_on, trucks(unit_number), trailers(unit_number))";
type RawUnit = Pick<Tables<"insurance_policy_units">, "id" | "asset_type" | "truck_id" | "trailer_id" | "added_on" | "removed_on"> & {
  trucks: { unit_number: string } | null;
  trailers: { unit_number: string } | null;
};
type Raw = Tables<"insurance_policies"> & { insurance_policy_units: RawUnit[] };

/** Trucks before trailers, then by unit number. */
const byUnit = (a: { label: string }, b: { label: string }) =>
  Number(a.label.startsWith("Trailer")) - Number(b.label.startsWith("Trailer"))
  || a.label.localeCompare(b.label, undefined, { numeric: true });

function toUnit(u: RawUnit, today: string): PolicyUnit {
  const kind = u.asset_type;
  const assetId = (u.truck_id ?? u.trailer_id)!;
  return {
    id: u.id,
    kind,
    assetId,
    label: kind === "truck" ? `Truck ${u.trucks?.unit_number ?? "—"}` : `Trailer ${u.trailers?.unit_number ?? "—"}`,
    href: kind === "truck" ? `/trucks/${assetId}` : `/trailers/${assetId}`,
    added_on: u.added_on,
    removed_on: u.removed_on,
    current: onPolicy(u, today),
  };
}

/** Policies the user can see (RLS: insurance.view), with where each stands today and the units on it. */
export async function listPolicies(organizationId: string, today: string, filter: { id?: string } = {}): Promise<PolicyRow[]> {
  const supabase = await createClient();
  let q = supabase.from("insurance_policies").select(SELECT).eq("organization_id", organizationId);
  if (filter.id) q = q.eq("id", filter.id);
  const { data, error } = await q.limit(500);
  if (error) {
    console.error("listPolicies failed", { organizationId, error });
    throw new Error("Could not load insurance policies.");
  }
  return ((data ?? []) as unknown as Raw[]).map(({ insurance_policy_units, ...p }) => ({
    ...p,
    ...policyStanding(p, today),
    coverage: p.coverage as PolicyCoverage,
    premium_period: p.premium_period as PremiumPeriod | null,
    // Current units first, then the history (most recently taken off first).
    units: insurance_policy_units.map((u) => toUnit(u, today)).sort((a, b) =>
      Number(b.current) - Number(a.current) || (a.current ? byUnit(a, b) : (b.removed_on ?? "").localeCompare(a.removed_on ?? ""))),
  })).sort(comparePolicies);
}

export async function getPolicy(organizationId: string, today: string, id: string): Promise<PolicyRow | null> {
  return (await listPolicies(organizationId, today, { id }))[0] ?? null;
}

export type InsurableUnit = { kind: "truck" | "trailer"; id: string; value: string; label: string };

/** Trucks and trailers that should be insured: not archived, not sold. */
export async function insurableUnits(organizationId: string): Promise<InsurableUnit[]> {
  const supabase = await createClient();
  const [trucks, trailers] = await Promise.all([
    supabase.from("trucks").select("id, unit_number").eq("organization_id", organizationId)
      .is("archived_at", null).neq("status", "sold"),
    supabase.from("trailers").select("id, unit_number").eq("organization_id", organizationId)
      .is("archived_at", null).neq("status", "sold"),
  ]);
  if (trucks.error || trailers.error) {
    console.error("insurableUnits failed", { organizationId, error: trucks.error ?? trailers.error });
    throw new Error("Could not load trucks and trailers.");
  }
  return [
    ...(trucks.data ?? []).map((t) => ({ kind: "truck" as const, id: t.id, value: `truck:${t.id}`, label: `Truck ${t.unit_number}` })).sort(byUnit),
    ...(trailers.data ?? []).map((t) => ({ kind: "trailer" as const, id: t.id, value: `trailer:${t.id}`, label: `Trailer ${t.unit_number}` })).sort(byUnit),
  ];
}

/** Policies a truck or trailer is on today or was on before (for its page). */
export function policiesForUnit(policies: readonly PolicyRow[], kind: "truck" | "trailer", assetId: string) {
  return policies.flatMap((p) => {
    const rows = p.units.filter((u) => u.kind === kind && u.assetId === assetId);
    if (!rows.length) return [];
    const current = rows.find((u) => u.current);
    return [{ policy: p, current: !!current, unit: current ?? rows[0] }];
  });
}
