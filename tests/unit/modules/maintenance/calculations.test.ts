import { describe, expect, it } from "vitest";
import {
  defaultDowntimeDays,
  lineTotalCents,
  maintenanceSummary,
  quantityHundredths,
  workOrderTotals,
} from "@/modules/maintenance/calculations";

describe("work order lines", () => {
  it("multiplies quantity by unit cost in cents", () => {
    expect(lineTotalCents(2, 4875)).toBe(9750);
    expect(lineTotalCents(1.5, 12500)).toBe(18750);
    expect(lineTotalCents(1, 0)).toBe(0); // warranty part
  });

  it("rounds half a cent away from zero, like the database", () => {
    expect(lineTotalCents(0.5, 1999)).toBe(1000); // 999.5 → 1000
    expect(lineTotalCents(0.25, 1)).toBe(0); // 0.25 → 0
    expect(lineTotalCents(0.33, 100)).toBe(33);
  });

  it("reads quantities without floating-point drift", () => {
    expect(quantityHundredths(1.1)).toBe(110);
    expect(quantityHundredths(0.29)).toBe(29);
    expect(() => quantityHundredths(0)).toThrow();
    expect(() => quantityHundredths(-1)).toThrow();
  });
});

describe("work order totals", () => {
  it("splits parts, labor and fees", () => {
    expect(workOrderTotals([
      { line_type: "part", total_cents: 9750 },
      { line_type: "labor", total_cents: 18750 },
      { line_type: "fee", total_cents: 1999 },
      { line_type: "part", total_cents: 500 },
    ])).toEqual({ partsCents: 10250, laborCents: 18750, feesCents: 1999, totalCents: 30999 });
  });

  it("is zero without lines", () => {
    expect(workOrderTotals([])).toEqual({ partsCents: 0, laborCents: 0, feesCents: 0, totalCents: 0 });
  });
});

describe("downtime", () => {
  it("counts days in the shop; same day is 0", () => {
    expect(defaultDowntimeDays("2026-11-27", "2026-11-30")).toBe(3);
    expect(defaultDowntimeDays("2026-11-30", "2026-11-30")).toBe(0);
    expect(defaultDowntimeDays("2026-12-31", "2027-01-02")).toBe(2);
  });
});

describe("maintenance cost of an asset", () => {
  it("counts closed work orders only", () => {
    expect(maintenanceSummary([
      { status: "closed", totalCents: 30499, downtime_days: 3 },
      { status: "closed", totalCents: 12000, downtime_days: 0.5 },
      { status: "open", totalCents: 99999, downtime_days: null },
      { status: "voided", totalCents: 50000, downtime_days: 2 },
    ])).toEqual({ closedCount: 2, openCount: 1, totalCents: 42499, downtimeDays: 3.5 });
  });

  it("is empty for an asset that was never in the shop", () => {
    expect(maintenanceSummary([])).toEqual({ closedCount: 0, openCount: 0, totalCents: 0, downtimeDays: 0 });
  });
});
