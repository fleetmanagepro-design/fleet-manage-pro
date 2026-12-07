import { daysBetween } from "@/lib/dates";

/** Warranties (0015a, decision of 12/07/2026, PRODUCT_SPEC §4.9). Pure functions, unit-tested. */
export const WARRANTY_COVERAGES = [
  "base", "engine", "aftertreatment", "transmission", "drivetrain", "reefer_unit", "tires", "other",
] as const;
export type WarrantyCoverage = (typeof WARRANTY_COVERAGES)[number];

export const WARRANTY_COVERAGE_LABELS: Record<WarrantyCoverage, string> = {
  base: "Base (whole unit)",
  engine: "Engine",
  aftertreatment: "Aftertreatment (DPF / SCR)",
  transmission: "Transmission",
  drivetrain: "Drivetrain / axles",
  reefer_unit: "Reefer unit",
  tires: "Tires",
  other: "Other",
};

export type WarrantyStatus = "upcoming" | "active" | "expiring" | "expired" | "voided";
export const WARRANTY_STATUS_LABELS: Record<WarrantyStatus, string> = {
  upcoming: "Not started", active: "Active", expiring: "Expiring soon", expired: "Expired", voided: "Voided",
};

/** "Expiring soon": within 60 days, 10,000 miles or 500 engine hours of the end. */
export const EXPIRING_DAYS = 60;
export const EXPIRING_MILES = 10_000;
export const EXPIRING_HOURS = 500;

export type WarrantyLimits = {
  starts_on: string;
  expires_on: string | null;
  expires_at_miles: number | null;
  expires_at_hours: number | null;
  voided_at: string | null;
};

/** The asset's meters now: miles (estimated odometer / hubodometer) and reefer hours, when known. */
export type CurrentMeters = { miles: number | null; hours: number | null };

export type WarrantyStanding = {
  status: WarrantyStatus;
  /** What is left until each limit (negative once passed); null when there is no such limit or no reading. */
  daysLeft: number | null;
  milesLeft: number | null;
  hoursLeft: number | null;
};

/** Where a warranty stands today: whichever limit comes first ends it. A meter limit without a reading can't end it. */
export function warrantyStanding(w: WarrantyLimits, today: string, meters: CurrentMeters): WarrantyStanding {
  const daysLeft = w.expires_on === null ? null : daysBetween(today, w.expires_on);
  const milesLeft = w.expires_at_miles === null || meters.miles === null ? null : round1(w.expires_at_miles - meters.miles);
  const hoursLeft = w.expires_at_hours === null || meters.hours === null ? null : round1(w.expires_at_hours - meters.hours);
  const left = { daysLeft, milesLeft, hoursLeft };
  if (w.voided_at !== null) return { status: "voided", ...left };
  if (daysLeft !== null && daysLeft < 0) return { status: "expired", ...left };
  if (milesLeft !== null && milesLeft <= 0) return { status: "expired", ...left };
  if (hoursLeft !== null && hoursLeft <= 0) return { status: "expired", ...left };
  if (daysBetween(today, w.starts_on) > 0) return { status: "upcoming", ...left };
  const soon = (daysLeft !== null && daysLeft <= EXPIRING_DAYS)
    || (milesLeft !== null && milesLeft <= EXPIRING_MILES)
    || (hoursLeft !== null && hoursLeft <= EXPIRING_HOURS);
  return { status: soon ? "expiring" : "active", ...left };
}

/** A warranty that can cover a repair today. */
export const coversNow = (s: WarrantyStatus) => s === "active" || s === "expiring";

const round1 = (n: number) => Math.round(n * 10) / 10;

const RANK: Record<WarrantyStatus, number> = { expiring: 0, active: 1, upcoming: 2, expired: 3, voided: 4 };

/** Expiring first, then active, not started, expired, voided; within a group the soonest end date first. */
export function compareWarranties(
  a: { status: WarrantyStatus; expires_on: string | null },
  b: { status: WarrantyStatus; expires_on: string | null },
): number {
  return RANK[a.status] - RANK[b.status] || (a.expires_on ?? "9999-12-31").localeCompare(b.expires_on ?? "9999-12-31");
}
