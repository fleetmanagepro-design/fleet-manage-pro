import { describe, expect, it } from "vitest";
import { compareWarranties, coversNow, warrantyStanding } from "@/modules/maintenance/warranties";

const w = (over: Partial<Parameters<typeof warrantyStanding>[0]> = {}) => ({
  starts_on: "2026-01-01", expires_on: "2028-01-01", expires_at_miles: null, expires_at_hours: null, voided_at: null, ...over,
});
const none = { miles: null, hours: null };

describe("warrantyStanding", () => {
  it("is active well before its end date", () => {
    expect(warrantyStanding(w(), "2026-12-07", none)).toEqual({ status: "active", daysLeft: 390, milesLeft: null, hoursLeft: null });
  });

  it("is expiring within 60 days, and still covers on its last day", () => {
    expect(warrantyStanding(w({ expires_on: "2027-02-05" }), "2026-12-07", none).status).toBe("expiring");
    expect(warrantyStanding(w({ expires_on: "2026-12-07" }), "2026-12-07", none).status).toBe("expiring");
  });

  it("is expired the day after its end date", () => {
    expect(warrantyStanding(w({ expires_on: "2026-12-06" }), "2026-12-07", none)).toMatchObject({ status: "expired", daysLeft: -1 });
  });

  it("ends at the mileage even before the date: whichever comes first", () => {
    const miles = w({ expires_at_miles: 500_000 });
    expect(warrantyStanding(miles, "2026-12-07", { miles: 495_000.5, hours: null })).toMatchObject({ status: "expiring", milesLeft: 4999.5 });
    expect(warrantyStanding(miles, "2026-12-07", { miles: 500_000, hours: null })).toMatchObject({ status: "expired", milesLeft: 0 });
    expect(warrantyStanding(miles, "2026-12-07", { miles: 120_000, hours: null }).status).toBe("active");
  });

  it("a mileage-only warranty without a reading stays active", () => {
    const s = warrantyStanding(w({ expires_on: null, expires_at_miles: 250_000 }), "2026-12-07", none);
    expect(s).toEqual({ status: "active", daysLeft: null, milesLeft: null, hoursLeft: null });
  });

  it("counts reefer hours", () => {
    const hours = w({ expires_on: null, expires_at_hours: 10_000 });
    expect(warrantyStanding(hours, "2026-12-07", { miles: null, hours: 9_600 }).status).toBe("expiring");
    expect(warrantyStanding(hours, "2026-12-07", { miles: null, hours: 10_200 }).status).toBe("expired");
  });

  it("has not started before its start date", () => {
    expect(warrantyStanding(w({ starts_on: "2027-01-01" }), "2026-12-07", none).status).toBe("upcoming");
  });

  it("voided wins over everything", () => {
    expect(warrantyStanding(w({ voided_at: "2026-12-01T10:00:00Z", expires_on: "2020-01-01" }), "2026-12-07", none).status).toBe("voided");
  });
});

describe("coversNow", () => {
  it("only active and expiring warranties cover a repair", () => {
    expect(["upcoming", "active", "expiring", "expired", "voided"].filter((s) => coversNow(s as never))).toEqual(["active", "expiring"]);
  });
});

describe("compareWarranties", () => {
  it("puts expiring first, then active, not started, expired, voided; soonest end first", () => {
    const list = [
      { id: "voided", status: "voided" as const, expires_on: "2027-01-01" },
      { id: "active-late", status: "active" as const, expires_on: null },
      { id: "expired", status: "expired" as const, expires_on: "2026-01-01" },
      { id: "active-soon", status: "active" as const, expires_on: "2027-06-01" },
      { id: "expiring", status: "expiring" as const, expires_on: "2027-01-10" },
      { id: "upcoming", status: "upcoming" as const, expires_on: "2029-01-01" },
    ];
    expect(list.sort(compareWarranties).map((x) => x.id)).toEqual(["expiring", "active-soon", "active-late", "upcoming", "expired", "voided"]);
  });
});
