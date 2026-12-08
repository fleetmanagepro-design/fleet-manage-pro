import { daysBetween } from "@/lib/dates";

/** Insurance policies (0017a, PRODUCT_SPEC §4.17). Pure functions, unit-tested. */
export const POLICY_COVERAGES = [
  "auto_liability", "physical_damage", "cargo", "general_liability", "non_trucking_liability",
  "trailer_interchange", "occupational_accident", "workers_comp", "other",
] as const;
export type PolicyCoverage = (typeof POLICY_COVERAGES)[number];

export const POLICY_COVERAGE_LABELS: Record<PolicyCoverage, string> = {
  auto_liability: "Auto liability",
  physical_damage: "Physical damage",
  cargo: "Cargo",
  general_liability: "General liability",
  non_trucking_liability: "Non-trucking liability (bobtail)",
  trailer_interchange: "Trailer interchange",
  occupational_accident: "Occupational accident",
  workers_comp: "Workers' comp",
  other: "Other",
};

export const PREMIUM_PERIODS = ["monthly", "annual"] as const;
export type PremiumPeriod = (typeof PREMIUM_PERIODS)[number];
export const PREMIUM_PERIOD_LABELS: Record<PremiumPeriod, string> = { monthly: "per month", annual: "per year" };

export type PolicyStatus = "upcoming" | "active" | "expiring" | "expired" | "voided";
export const POLICY_STATUS_LABELS: Record<PolicyStatus, string> = {
  upcoming: "Not started", active: "Active", expiring: "Expiring soon", expired: "Expired", voided: "Voided",
};

/** "Expiring soon" from 60 days before the expiration date (time to shop the renewal). */
export const EXPIRING_DAYS = 60;

export type PolicyDates = { starts_on: string; expires_on: string; voided_at: string | null };
export type PolicyStanding = { status: PolicyStatus; daysLeft: number };

/**
 * Where a policy stands today. Coverage ends on the expiration date (US policies end at 12:01 AM that day),
 * so it is expired from that day on.
 */
export function policyStanding(p: PolicyDates, today: string): PolicyStanding {
  const daysLeft = daysBetween(today, p.expires_on);
  if (p.voided_at !== null) return { status: "voided", daysLeft };
  if (daysLeft <= 0) return { status: "expired", daysLeft };
  if (daysBetween(today, p.starts_on) > 0) return { status: "upcoming", daysLeft };
  return { status: daysLeft <= EXPIRING_DAYS ? "expiring" : "active", daysLeft };
}

/** A policy that covers today. */
export const inForce = (s: PolicyStatus) => s === "active" || s === "expiring";

const RANK: Record<PolicyStatus, number> = { expiring: 0, active: 1, upcoming: 2, expired: 3, voided: 4 };

/** Expiring first, then active, not started, expired, voided; within a group the soonest expiration first. */
export function comparePolicies(
  a: { status: PolicyStatus; expires_on: string },
  b: { status: PolicyStatus; expires_on: string },
): number {
  const byRank = RANK[a.status] - RANK[b.status];
  if (byRank !== 0) return byRank;
  // Expired ones: most recent first.
  return a.status === "expired" || a.status === "voided"
    ? b.expires_on.localeCompare(a.expires_on)
    : a.expires_on.localeCompare(b.expires_on);
}

/** A unit is on a policy from `added_on` until it is taken off (`removed_on`, that day no longer counts). */
export function onPolicy(u: { added_on: string; removed_on: string | null }, today: string): boolean {
  return u.added_on <= today && (u.removed_on === null || u.removed_on > today);
}

/** The premium for a year, whichever way it is billed (for the yearly total of in-force policies). */
export function annualPremiumCents(premiumCents: number | null, period: PremiumPeriod | null): number | null {
  if (premiumCents === null || period === null) return null;
  return period === "monthly" ? premiumCents * 12 : premiumCents;
}

export type UnitRef = { kind: "truck" | "trailer"; id: string; label: string };
export type CoverageGap = UnitRef & { missing: PolicyCoverage[] };

/** What every unit should be on: trucks on auto liability and physical damage, trailers on physical damage. */
export const EXPECTED_COVERAGE: Record<UnitRef["kind"], readonly PolicyCoverage[]> = {
  truck: ["auto_liability", "physical_damage"],
  trailer: ["physical_damage"],
};

/**
 * Units that are not on an in-force policy of each expected coverage. A company with no policy of a coverage at all
 * isn't flagged for it (it may insure that elsewhere, or not have entered policies yet).
 */
export function coverageGaps(
  units: readonly UnitRef[],
  policies: readonly { coverage: PolicyCoverage; status: PolicyStatus; units: readonly { kind: string; assetId: string; added_on: string; removed_on: string | null }[] }[],
  today: string,
): CoverageGap[] {
  const tracked = new Set(policies.filter((p) => p.status !== "voided").map((p) => p.coverage));
  const covered = new Map<string, Set<PolicyCoverage>>();
  for (const p of policies) {
    if (!inForce(p.status)) continue;
    for (const u of p.units) {
      if (!onPolicy(u, today)) continue;
      const key = `${u.kind}:${u.assetId}`;
      (covered.get(key) ?? covered.set(key, new Set()).get(key)!).add(p.coverage);
    }
  }
  const gaps: CoverageGap[] = [];
  for (const unit of units) {
    const has = covered.get(`${unit.kind}:${unit.id}`);
    const missing = EXPECTED_COVERAGE[unit.kind].filter((c) => tracked.has(c) && !has?.has(c));
    if (missing.length) gaps.push({ ...unit, missing });
  }
  return gaps;
}

/** Dashboard window: flag a policy 30 days before it expires, like other compliance dates. */
export const ALERT_DAYS = 30;

/**
 * Policies to flag on the dashboard: expiring within 30 days, or expired in the last 30 days with no policy of the
 * same coverage in force (it was not renewed). Older expired policies are history, not alerts.
 */
export function policyAlerts<T extends { coverage: PolicyCoverage; status: PolicyStatus; daysLeft: number }>(policies: readonly T[]): T[] {
  const renewed = new Set(policies.filter((p) => p.status === "active" || p.status === "upcoming"
    || (p.status === "expiring" && p.daysLeft > ALERT_DAYS)).map((p) => p.coverage));
  return policies.filter((p) =>
    (p.status === "expiring" && p.daysLeft <= ALERT_DAYS)
    || (p.status === "expired" && p.daysLeft > -ALERT_DAYS && !renewed.has(p.coverage)));
}
