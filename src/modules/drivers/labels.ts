import type { Database } from "@/lib/supabase/database.types";

type Enums = Database["public"]["Enums"];
export type DriverType = Enums["driver_type"];
export type DriverStatus = Enums["driver_status"];
export type CdlClass = Enums["cdl_class"];
export type PayType = Enums["pay_type"];
export type MilesBasis = Enums["miles_basis"];
export type PercentBasis = Enums["percent_basis"];

export const DRIVER_TYPES = ["company", "owner_operator", "team"] as const satisfies readonly DriverType[];
export const DRIVER_STATUSES = ["active", "inactive", "terminated"] as const satisfies readonly DriverStatus[];
export const CDL_CLASSES = ["A", "B", "C"] as const satisfies readonly CdlClass[];
export const PAY_TYPES = ["per_mile", "percent", "flat"] as const satisfies readonly PayType[];
export const MILES_BASES = ["loaded", "all"] as const satisfies readonly MilesBasis[];
export const PERCENT_BASES = ["linehaul", "linehaul_fsc", "total"] as const satisfies readonly PercentBasis[];

export const DRIVER_TYPE_LABELS: Record<DriverType, string> = {
  company: "Company driver",
  owner_operator: "Owner-operator",
  team: "Team",
};
export const DRIVER_STATUS_LABELS: Record<DriverStatus, string> = {
  active: "Active",
  inactive: "Inactive",
  terminated: "Terminated",
};
export const PAY_TYPE_LABELS: Record<PayType, string> = {
  per_mile: "Per mile",
  percent: "Percent of revenue",
  flat: "Flat per load",
};
export const MILES_BASIS_LABELS: Record<MilesBasis, string> = { loaded: "loaded miles", all: "all miles" };
export const PERCENT_BASIS_LABELS: Record<PercentBasis, string> = {
  linehaul: "linehaul",
  linehaul_fsc: "linehaul + fuel surcharge",
  total: "total load revenue",
};

// Driver qualification (0012a, decisions of 12/03/2026)
export type RouteType = Enums["driver_route_type"];
export const ROUTE_TYPES = ["otr", "regional", "local"] as const satisfies readonly RouteType[];
export const ROUTE_TYPE_LABELS: Record<RouteType, string> = { otr: "OTR", regional: "Regional", local: "Local" };

/** CDL endorsement codes as printed on the license. */
export const ENDORSEMENTS = ["H", "N", "P", "S", "T", "X"] as const;
export type Endorsement = (typeof ENDORSEMENTS)[number];
export const ENDORSEMENT_LABELS: Record<Endorsement, string> = {
  H: "Hazmat",
  N: "Tank vehicle",
  P: "Passenger",
  S: "School bus",
  T: "Doubles / triples",
  X: "Tank + hazmat",
};

/** CDL restriction codes as printed on the license. */
export const RESTRICTIONS = ["E", "K", "L", "M", "N", "O", "V", "Z"] as const;
export type Restriction = (typeof RESTRICTIONS)[number];
export const RESTRICTION_LABELS: Record<Restriction, string> = {
  E: "No manual transmission",
  K: "Intrastate only",
  L: "No air brakes",
  M: "No Class A passenger vehicle",
  N: "No Class A or B passenger vehicle",
  O: "No tractor-trailer",
  V: "Medical variance",
  Z: "No full air brakes",
};

/** "H, T" → "H Hazmat, T Doubles / triples"; nothing → null. */
export function describeCodes<K extends string>(codes: readonly string[], labels: Record<K, string>): string | null {
  const known = codes.filter((c): c is K => c in labels);
  return known.length ? known.map((c) => `${c} – ${labels[c]}`).join(", ") : null;
}

// W-2 employee or 1099 contractor (0012b, decision of 12/03/2026)
export type TaxClassification = Enums["driver_tax_classification"];
export const TAX_CLASSIFICATIONS = ["w2", "1099"] as const satisfies readonly TaxClassification[];
export const TAX_CLASSIFICATION_LABELS: Record<TaxClassification, string> = { w2: "W-2", "1099": "1099" };
/** What a new driver of this type usually is: owner-operators are contractors. */
export const defaultTaxClassification = (driverType: DriverType): TaxClassification =>
  driverType === "owner_operator" ? "1099" : "w2";
