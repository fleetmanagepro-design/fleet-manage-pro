import { sumCents, type Cents } from "@/lib/money";
import { daysBetween } from "@/lib/dates";
import type { WorkOrderLineType, WorkOrderStatus } from "./labels";

/**
 * Work order math (PRODUCT_SPEC.md §4.9). Pure functions, mirrored by the database where it stores results.
 */

/** Quantity (up to two decimals) as whole hundredths, without floating-point drift: 1.5 → 150. */
export function quantityHundredths(quantity: number): number {
  const h = Math.round(quantity * 100);
  if (!Number.isSafeInteger(h) || h <= 0) throw new RangeError(`Invalid quantity ${quantity}`);
  return h;
}

/**
 * quantity × unit cost in cents, rounded half away from zero — the same as the database's
 * generated column `round(quantity * unit_cost_cents)` (0006a).
 */
export function lineTotalCents(quantity: number, unitCostCents: Cents): Cents {
  const n = quantityHundredths(quantity) * unitCostCents;
  const whole = Math.trunc(n / 100);
  return n % 100 >= 50 ? whole + 1 : whole;
}

export type CostLine = { line_type: WorkOrderLineType; total_cents: Cents };
export type WorkOrderTotals = { partsCents: Cents; laborCents: Cents; feesCents: Cents; totalCents: Cents };

/** Parts, labor, fees and the grand total of a work order's lines. */
export function workOrderTotals(lines: readonly CostLine[]): WorkOrderTotals {
  const of = (t: WorkOrderLineType) => sumCents(lines.filter((l) => l.line_type === t).map((l) => l.total_cents));
  const partsCents = of("part");
  const laborCents = of("labor");
  const feesCents = of("fee");
  return { partsCents, laborCents, feesCents, totalCents: sumCents([partsCents, laborCents, feesCents]) };
}

/** Days in the shop, used as the default downtime when closing: same day = 0. */
export function defaultDowntimeDays(openedOn: string, closedOn: string): number {
  return Math.max(0, daysBetween(openedOn, closedOn));
}

export type CostedWorkOrder = { status: WorkOrderStatus; totalCents: Cents; downtime_days: number | null };

/**
 * What maintenance cost an asset: closed work orders only (open ones are still running, voided ones never
 * happened).
 */
export function maintenanceSummary(workOrders: readonly CostedWorkOrder[]) {
  const closed = workOrders.filter((w) => w.status === "closed");
  return {
    closedCount: closed.length,
    openCount: workOrders.filter((w) => w.status === "open").length,
    totalCents: sumCents(closed.map((w) => w.totalCents)),
    downtimeDays: Math.round(closed.reduce((s, w) => s + (w.downtime_days ?? 0), 0) * 10) / 10,
  };
}

export type VendorWorkOrder = { vendor_id: string | null; status: WorkOrderStatus; totalCents: Cents; opened_on: string };
export type VendorStats = { workOrders: number; open: number; spentCents: Cents; lastOn: string | null };

/**
 * Per vendor: work orders sent there (voided ones don't count), how many are still open, what the closed ones cost
 * (same rule as an asset's maintenance cost) and when the last one was opened.
 */
export function vendorStats(workOrders: readonly VendorWorkOrder[]): Map<string, VendorStats> {
  const out = new Map<string, VendorStats>();
  for (const w of workOrders) {
    if (!w.vendor_id || w.status === "voided") continue;
    const s = out.get(w.vendor_id) ?? { workOrders: 0, open: 0, spentCents: 0, lastOn: null };
    s.workOrders += 1;
    if (w.status === "open") s.open += 1;
    if (w.status === "closed") s.spentCents = sumCents([s.spentCents, w.totalCents]);
    if (!s.lastOn || w.opened_on > s.lastOn) s.lastOn = w.opened_on;
    out.set(w.vendor_id, s);
  }
  return out;
}
