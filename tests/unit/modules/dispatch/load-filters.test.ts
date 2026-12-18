import { describe, expect, it } from "vitest";
import { LOAD_STATUSES } from "@/modules/dispatch/labels";
import { VIEW_STATUSES, lazyShown, loadView, pickupDateRange } from "@/modules/dispatch/load-filters";

describe("pickupDateRange", () => {
  it("keeps valid days, drops anything else, swaps a reversed range", () => {
    expect(pickupDateRange("2026-11-01", "2026-11-30")).toEqual({ from: "2026-11-01", to: "2026-11-30" });
    expect(pickupDateRange("2026-11-30", "2026-11-01")).toEqual({ from: "2026-11-01", to: "2026-11-30" });
    expect(pickupDateRange("", "2026-02-30")).toEqual({ from: undefined, to: undefined });
    expect(pickupDateRange(["2026-11-05", "x"], undefined)).toEqual({ from: "2026-11-05", to: undefined });
  });
});

describe("loads list views", () => {
  it("splits every status between Active and Lazy loads", () => {
    expect([...VIEW_STATUSES.active, ...VIEW_STATUSES.lazy].sort()).toEqual([...LOAD_STATUSES].sort());
    expect(VIEW_STATUSES.active).toEqual(["planned", "dispatched", "at_pickup", "in_transit"]);
    expect(VIEW_STATUSES.lazy).toEqual(["delivered", "invoiced", "paid", "cancelled"]);
  });

  it("opens Active unless asked for Lazy loads; a chosen status picks its view", () => {
    expect(loadView(undefined)).toBe("active");
    expect(loadView("lazy")).toBe("lazy");
    expect(loadView("anything")).toBe("active");
    expect(loadView("active", "delivered")).toBe("lazy");
    expect(loadView("lazy", "in_transit")).toBe("active");
  });

  it("shows lazy loads a page at a time, up to the cap", () => {
    expect(lazyShown(undefined)).toBe(50);
    expect(lazyShown("100")).toBe(100);
    expect(lazyShown("120")).toBe(150);
    expect(lazyShown("0")).toBe(50);
    expect(lazyShown("-5")).toBe(50);
    expect(lazyShown("abc")).toBe(50);
    expect(lazyShown("999999")).toBe(1000);
  });
});
