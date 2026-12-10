import { describe, expect, it } from "vitest";
import {
  annualPremiumCents,
  comparePolicies,
  coverageGaps,
  onPolicy,
  policyAlerts,
  policyStanding,
  type PolicyCoverage,
  type PolicyStatus,
} from "@/modules/insurance/policies";

const TODAY = "2026-12-08";
const p = (starts_on: string, expires_on: string, voided_at: string | null = null) => ({ starts_on, expires_on, voided_at });

describe("policyStanding", () => {
  it("is active well before it expires", () => {
    expect(policyStanding(p("2026-06-01", "2027-06-01"), TODAY)).toEqual({ status: "active", daysLeft: 175 });
  });

  it("is expiring within 60 days", () => {
    expect(policyStanding(p("2026-02-06", "2027-02-06"), TODAY).status).toBe("expiring");
    expect(policyStanding(p("2026-02-08", "2027-02-07"), TODAY).status).toBe("active"); // 61 days
  });

  it("is expired on the expiration date (coverage ends at 12:01 AM that day)", () => {
    expect(policyStanding(p("2025-12-08", "2026-12-08"), TODAY)).toEqual({ status: "expired", daysLeft: 0 });
    expect(policyStanding(p("2025-12-08", "2026-12-09"), TODAY)).toEqual({ status: "expiring", daysLeft: 1 });
  });

  it("is not started before the effective date", () => {
    expect(policyStanding(p("2026-12-09", "2027-12-09"), TODAY).status).toBe("upcoming");
  });

  it("voided wins over everything", () => {
    expect(policyStanding(p("2026-06-01", "2027-06-01", "2026-12-01T00:00:00Z"), TODAY).status).toBe("voided");
  });
});

describe("onPolicy", () => {
  it("counts from the day added until the day taken off", () => {
    expect(onPolicy({ added_on: "2026-12-08", removed_on: null }, TODAY)).toBe(true);
    expect(onPolicy({ added_on: "2026-12-09", removed_on: null }, TODAY)).toBe(false);
    expect(onPolicy({ added_on: "2026-01-01", removed_on: "2026-12-08" }, TODAY)).toBe(false);
    expect(onPolicy({ added_on: "2026-01-01", removed_on: "2026-12-09" }, TODAY)).toBe(true);
  });
});

describe("annualPremiumCents", () => {
  it("turns a monthly premium into a yearly one", () => {
    expect(annualPremiumCents(285_000, "monthly")).toBe(3_420_000);
    expect(annualPremiumCents(1_840_000, "annual")).toBe(1_840_000);
    expect(annualPremiumCents(null, null)).toBeNull();
    expect(annualPremiumCents(0, "monthly")).toBe(0);
  });
});

describe("comparePolicies", () => {
  it("expiring first, then active, not started, expired (newest first), voided", () => {
    const rows: { status: PolicyStatus; expires_on: string }[] = [
      { status: "voided", expires_on: "2027-01-01" },
      { status: "expired", expires_on: "2025-01-01" },
      { status: "active", expires_on: "2027-06-01" },
      { status: "expired", expires_on: "2026-06-01" },
      { status: "upcoming", expires_on: "2028-01-01" },
      { status: "expiring", expires_on: "2027-01-01" },
      { status: "active", expires_on: "2027-03-01" },
    ];
    expect(rows.sort(comparePolicies).map((r) => `${r.status} ${r.expires_on}`)).toEqual([
      "expiring 2027-01-01", "active 2027-03-01", "active 2027-06-01", "upcoming 2028-01-01",
      "expired 2026-06-01", "expired 2025-01-01", "voided 2027-01-01",
    ]);
  });
});

describe("coverageGaps", () => {
  const units = [
    { kind: "truck" as const, id: "t1", label: "Truck 101" },
    { kind: "truck" as const, id: "t2", label: "Truck 102" },
    { kind: "trailer" as const, id: "r1", label: "Trailer 5301" },
  ];
  const on = (kind: string, assetId: string, removed_on: string | null = null) => ({ kind, assetId, added_on: "2026-01-01", removed_on });
  const policy = (coverage: PolicyCoverage, status: PolicyStatus, u: ReturnType<typeof on>[]) => ({ coverage, status, units: u });

  it("flags units missing from an in-force policy of an expected coverage", () => {
    const gaps = coverageGaps(units, [
      policy("auto_liability", "active", [on("truck", "t1"), on("truck", "t2")]),
      policy("physical_damage", "expiring", [on("truck", "t1"), on("trailer", "r1")]),
    ], TODAY);
    expect(gaps).toEqual([{ kind: "truck", id: "t2", label: "Truck 102", missing: ["physical_damage"] }]);
  });

  it("a unit taken off or on an expired policy is not covered", () => {
    const gaps = coverageGaps(units.slice(0, 1), [
      policy("auto_liability", "expired", [on("truck", "t1")]),
      policy("auto_liability", "active", [on("truck", "t1", "2026-12-01")]),
    ], TODAY);
    expect(gaps).toEqual([{ kind: "truck", id: "t1", label: "Truck 101", missing: ["auto_liability"] }]);
  });

  it("doesn't flag a coverage the company has no policy for, nor trailers for liability", () => {
    expect(coverageGaps(units, [policy("auto_liability", "active", [on("truck", "t1"), on("truck", "t2")])], TODAY)).toEqual([]);
    expect(coverageGaps(units, [], TODAY)).toEqual([]);
  });

  it("ignores voided policies entirely", () => {
    expect(coverageGaps(units, [policy("physical_damage", "voided", [])], TODAY)).toEqual([]);
  });
});

describe("policyAlerts", () => {
  const row = (coverage: PolicyCoverage, status: PolicyStatus, daysLeft: number) => ({ coverage, status, daysLeft });

  it("flags policies expiring within 30 days", () => {
    expect(policyAlerts([row("cargo", "expiring", 30), row("cargo", "expiring", 31), row("cargo", "active", 200)]))
      .toEqual([row("cargo", "expiring", 30)]);
  });

  it("flags a recently expired policy that was not renewed", () => {
    expect(policyAlerts([row("cargo", "expired", -5)])).toEqual([row("cargo", "expired", -5)]);
  });

  it("drops it once a new policy of the same coverage is in force or starts later", () => {
    expect(policyAlerts([row("cargo", "expired", -5), row("cargo", "active", 360)])).toEqual([]);
    expect(policyAlerts([row("cargo", "expired", -5), row("cargo", "upcoming", 400)])).toEqual([]);
  });

  it("an expiring replacement still counts as not renewed until it is far enough out", () => {
    expect(policyAlerts([row("cargo", "expired", -5), row("cargo", "expiring", 10)])).toHaveLength(2);
  });

  it("forgets policies that expired more than 30 days ago", () => {
    expect(policyAlerts([row("auto_liability", "expired", -30), row("auto_liability", "expired", -200)])).toEqual([]);
  });
});
