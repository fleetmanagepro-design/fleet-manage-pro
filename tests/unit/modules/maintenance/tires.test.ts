import { describe, expect, it } from "vitest";
import {
  positionLabel,
  tireCostPerMileCents,
  tireLayout,
  tireMiles,
  tirePositions,
  tireTotalCostCents,
  treadIsLow,
  type TireEventLite,
} from "@/modules/maintenance/tires";

const ev = (event_type: TireEventLite["event_type"], miles: number | null = null, cost_cents: number | null = null): TireEventLite =>
  ({ event_type, miles, cost_cents, truck_id: null, trailer_id: null });

describe("tire positions", () => {
  it("dual by default, wide single on request", () => {
    expect(tirePositions("truck", false)).toHaveLength(10);
    expect(tirePositions("truck", true)).toEqual(["STEER-L", "STEER-R", "D1-L", "D1-R", "D2-L", "D2-R"]);
    expect(tirePositions("trailer", false)).toHaveLength(8);
    expect(tirePositions("trailer", true)).toHaveLength(4);
  });

  it("labels positions in words", () => {
    expect(positionLabel("STEER-L")).toBe("Steer · left");
    expect(positionLabel("D1-LO")).toBe("Drive 1 · left outer");
    expect(positionLabel("T2-RI")).toBe("Axle 2 · right inner");
  });

  it("lays out axles with left and right sides", () => {
    expect(tireLayout("truck", false)[1]).toEqual({ axle: "Drive 1", left: ["D1-LO", "D1-LI"], right: ["D1-RI", "D1-RO"] });
    expect(tireLayout("trailer", true).map((r) => r.axle)).toEqual(["Axle 1", "Axle 2"]);
  });
});

describe("tire miles and cost", () => {
  it("adds up each spell from mounting to removal; rotations don't break a spell", () => {
    expect(tireMiles([ev("purchased"), ev("mounted", 400000), ev("rotated", 405000), ev("removed", 410000),
      ev("mounted", 500000), ev("removed", 520000)], null)).toBe(30000);
  });

  it("runs a mounted tire up to the asset's miles now", () => {
    expect(tireMiles([ev("mounted", 400000)], 412500.5)).toBe(12500.5);
    expect(tireMiles([ev("mounted", 400000)], null)).toBe(0);
  });

  it("leaves out spells without miles", () => {
    expect(tireMiles([ev("mounted", null), ev("removed", 410000)], null)).toBe(0);
  });

  it("totals purchase, repairs and retreads; cost per mile in cents", () => {
    const total = tireTotalCostCents(52400, [ev("repaired", null, 3500), ev("retreaded", null, 18000), ev("tread_check")]);
    expect(total).toBe(73900);
    expect(tireCostPerMileCents(total, 100000)).toBe(0.74);
    expect(tireCostPerMileCents(total, 0)).toBeNull();
  });

  it("flags low tread: 6/32 on steer, 4/32 elsewhere", () => {
    expect(treadIsLow("STEER-L", 6)).toBe(true);
    expect(treadIsLow("STEER-L", 7)).toBe(false);
    expect(treadIsLow("D1-LO", 5)).toBe(false);
    expect(treadIsLow("D1-LO", 4)).toBe(true);
    expect(treadIsLow(null, null)).toBe(false);
  });
});
