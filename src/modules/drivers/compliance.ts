import { addYears, formatCalendarDate } from "@/lib/dates";
import { type ExpiryItem, expiryItem } from "@/lib/expiry";

/** Everything warns at 60 and 30 days and on expiry (PRODUCT_SPEC.md §4.7 AC). */
export const DRIVER_THRESHOLDS = { soonDays: 30, upcomingDays: 60 } as const;

export type DriverComplianceKey =
  | "cdl" | "medical_card" | "mvr" | "clearinghouse" | "hazmat" | "twic" | "passport" | `document:${string}`;
export type DriverComplianceItem = ExpiryItem<DriverComplianceKey>;

export type ComplianceDriver = {
  cdl_expires_on: string | null;
  medical_card_expires_on: string | null;
  mvr_checked_on?: string | null;
  clearinghouse_checked_on?: string | null;
  endorsements?: readonly string[] | null;
  hazmat_expires_on?: string | null;
  twic_expires_on?: string | null;
  passport_expires_on?: string | null;
};

/** A driver document with an expiry date (from Documents). */
export type ExpiringDocument = { id: string; label: string; expires_on: string };

/** A check that is due again one year after it was done (MVR review, Clearinghouse limited query). */
function annualCheck(key: "mvr" | "clearinghouse", label: string, lastOn: string | null | undefined, today: string): DriverComplianceItem {
  const item = expiryItem(key, label, lastOn ? addYears(lastOn, 1) : null, today, DRIVER_THRESHOLDS);
  return lastOn ? { ...item, note: `last ${formatCalendarDate(lastOn)}, due yearly` } : item;
}

/**
 * The driver's dated requirements (decisions of 12/03/2026):
 *   * CDL and medical card always.
 *   * MVR and Clearinghouse: due one year after the last one (49 CFR 391.25, 382.701); missing until entered.
 *   * Hazmat endorsement expiry when the driver has H or X, or a date is entered; TWIC and passport when entered.
 *   * Driver documents that have an expiry date.
 * PSP is done once at hiring and is never due.
 */
export function driverCompliance(
  driver: ComplianceDriver,
  today: string,
  documents: readonly ExpiringDocument[] = [],
): DriverComplianceItem[] {
  const items: DriverComplianceItem[] = [
    expiryItem("cdl" as const, "CDL", driver.cdl_expires_on, today, DRIVER_THRESHOLDS),
    expiryItem("medical_card" as const, "Medical card", driver.medical_card_expires_on, today, DRIVER_THRESHOLDS),
  ];
  if (driver.mvr_checked_on !== undefined) items.push(annualCheck("mvr", "MVR", driver.mvr_checked_on, today));
  if (driver.clearinghouse_checked_on !== undefined) {
    items.push(annualCheck("clearinghouse", "Clearinghouse query", driver.clearinghouse_checked_on, today));
  }
  const hazmat = (driver.endorsements ?? []).some((e) => e === "H" || e === "X");
  if (hazmat || driver.hazmat_expires_on) {
    items.push(expiryItem("hazmat" as const, "Hazmat endorsement", driver.hazmat_expires_on ?? null, today, DRIVER_THRESHOLDS));
  }
  if (driver.twic_expires_on) items.push(expiryItem("twic" as const, "TWIC card", driver.twic_expires_on, today, DRIVER_THRESHOLDS));
  if (driver.passport_expires_on) items.push(expiryItem("passport" as const, "Passport", driver.passport_expires_on, today, DRIVER_THRESHOLDS));
  for (const d of documents) {
    items.push(expiryItem(`document:${d.id}` as const, `${d.label} (document)`, d.expires_on, today, DRIVER_THRESHOLDS));
  }
  return items;
}

/** Only an expired CDL or medical card blocks assignment to a load (as the database does); the rest only warn. */
export function isBlockedFromDriving(items: DriverComplianceItem[]): boolean {
  return items.some((i) => (i.key === "cdl" || i.key === "medical_card") && i.state === "expired");
}
