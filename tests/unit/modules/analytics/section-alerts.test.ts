import { describe, expect, it } from "vitest";
import { sectionAlerts } from "@/modules/analytics/calculations";

const item = (section: string, entityId: string, state: "expired" | "due_soon") => ({ section, entityId, state });

describe("sectionAlerts", () => {
  it("is empty when nothing is expiring", () => {
    expect(sectionAlerts([])).toEqual({});
  });

  it("counts drivers and units, not documents", () => {
    const a = sectionAlerts([
      item("trucks", "t1", "due_soon"), item("trucks", "t1", "due_soon"), item("trucks", "t2", "due_soon"),
      item("drivers", "d1", "due_soon"),
    ]);
    expect(a.trucks).toEqual({ count: 2, expired: false });
    expect(a.drivers).toEqual({ count: 1, expired: false });
    expect(a.trailers).toBeUndefined();
  });

  it("marks a section expired when any of its items is already expired", () => {
    expect(sectionAlerts([item("trailers", "r1", "due_soon"), item("trailers", "r2", "expired")]).trailers)
      .toEqual({ count: 2, expired: true });
  });

  it("leaves insurance policies out of the menu counts", () => {
    expect(sectionAlerts([item("insurance", "p1", "expired")])).toEqual({});
  });
});
