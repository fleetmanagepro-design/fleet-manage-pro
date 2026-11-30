import { describe, expect, it } from "vitest";
import { comparePmDue, describeInterval, pmDue, type PmInput } from "@/modules/maintenance/pm";

const oil: PmInput["interval"] = { miles: 25000, days: 180, hours: null };
const base = (over: Partial<PmInput> = {}): PmInput => ({
  interval: oil, last: { on: "2026-09-01", miles: 300000, hours: null }, today: "2026-12-01",
  estimatedMiles: 310000, currentHours: null, ...over,
});

describe("PM due", () => {
  it("is OK well within both intervals", () => {
    expect(pmDue(base())).toMatchObject({ state: "ok", dueOn: "2027-02-28", daysLeft: 89, dueMiles: 325000, milesLeft: 15000 });
  });

  it("is due soon within 14 days", () => {
    expect(pmDue(base({ last: { on: "2026-06-10", miles: 300000, hours: null } })).state).toBe("due_soon"); // due 12/07
  });

  it("is due soon within 10% of the miles interval", () => {
    expect(pmDue(base({ estimatedMiles: 322600 })).state).toBe("due_soon"); // 2,400 left of 25,000
    expect(pmDue(base({ estimatedMiles: 322400 })).state).toBe("ok"); // 2,600 left
  });

  it("is overdue when either interval has run out, whichever comes first", () => {
    expect(pmDue(base({ estimatedMiles: 325100 })).state).toBe("overdue"); // miles first
    expect(pmDue(base({ last: { on: "2026-05-01", miles: 300000, hours: null } })).state).toBe("overdue"); // days first
  });

  it("due today counts as due soon, not overdue", () => {
    expect(pmDue(base({ last: { on: "2026-06-04", miles: 300000, hours: null } }))).toMatchObject({ daysLeft: 0, state: "due_soon" });
  });

  it("uses what it can measure: days only when the estimate is unknown", () => {
    expect(pmDue(base({ estimatedMiles: null }))).toMatchObject({ state: "ok", dueMiles: 325000, milesLeft: null });
  });

  it("has no history when no service was recorded", () => {
    expect(pmDue(base({ last: { on: null, miles: null, hours: null } }))).toMatchObject({ state: "no_history", dueOn: null, dueMiles: null });
  });

  it("measures reefer hours", () => {
    const reefer = { miles: null, days: 365, hours: 1500 };
    expect(pmDue(base({ interval: reefer, last: { on: "2026-11-01", miles: null, hours: 8000 }, currentHours: 9450 })).state).toBe("due_soon");
    expect(pmDue(base({ interval: reefer, last: { on: "2026-11-01", miles: null, hours: 8000 }, currentHours: 9600 })).state).toBe("overdue");
  });
});

describe("PM ordering and labels", () => {
  it("puts overdue first, then due soon, no history, OK", () => {
    const list = [
      pmDue(base()),
      pmDue(base({ last: { on: null, miles: null, hours: null } })),
      pmDue(base({ estimatedMiles: 326000 })),
      pmDue(base({ estimatedMiles: 323000 })),
    ];
    expect(list.sort(comparePmDue).map((d) => d.state)).toEqual(["overdue", "due_soon", "no_history", "ok"]);
  });

  it("describes intervals", () => {
    expect(describeInterval(oil)).toBe("Every 25,000 mi or 180 days");
    expect(describeInterval({ miles: null, days: 365, hours: 1500 })).toBe("Every 1,500 h or 365 days");
  });
});
