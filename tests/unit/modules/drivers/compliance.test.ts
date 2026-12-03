import { describe, expect, it } from "vitest";
import { driverCompliance, isBlockedFromDriving } from "@/modules/drivers/compliance";

const T = "2026-11-09";

describe("driverCompliance", () => {
  it("warns at 60 and 30 days and on expiry (PRODUCT_SPEC §4.7)", () => {
    const at = (cdl: string) => driverCompliance({ cdl_expires_on: cdl, medical_card_expires_on: null }, T)[0].state;
    expect(at("2027-02-01")).toBe("ok");
    expect(at("2026-12-25")).toBe("upcoming"); // 46 days
    expect(at("2026-11-30")).toBe("due_soon"); // 21 days
    expect(at(T)).toBe("due_soon");
    expect(at("2026-11-01")).toBe("expired");
  });

  it("blocks dispatch only when a document has expired", () => {
    expect(isBlockedFromDriving(driverCompliance({ cdl_expires_on: "2026-11-30", medical_card_expires_on: null }, T))).toBe(false);
    expect(isBlockedFromDriving(driverCompliance({ cdl_expires_on: "2027-11-30", medical_card_expires_on: "2026-11-01" }, T))).toBe(true);
  });
});

describe("driver qualification (0012a, decisions of 12/03/2026)", () => {
  const base = { cdl_expires_on: "2028-01-01", medical_card_expires_on: "2027-06-01" };
  const item = (driver: Parameters<typeof driverCompliance>[0], key: string, docs = []) =>
    driverCompliance(driver, T, docs).find((i) => i.key === key);

  it("MVR and Clearinghouse are due one year after the last one", () => {
    expect(item({ ...base, mvr_checked_on: "2026-01-01" }, "mvr")).toMatchObject({ dueOn: "2027-01-01", state: "upcoming" });
    expect(item({ ...base, mvr_checked_on: "2025-11-01" }, "mvr")).toMatchObject({ dueOn: "2026-11-01", state: "expired" });
    expect(item({ ...base, clearinghouse_checked_on: "2026-03-01" }, "clearinghouse")).toMatchObject({ dueOn: "2027-03-01", state: "ok" });
    expect(item({ ...base, mvr_checked_on: "2024-02-29" }, "mvr")?.dueOn).toBe("2025-02-28");
  });

  it("shows MVR and Clearinghouse as missing until entered, and says when the last one was", () => {
    expect(item({ ...base, mvr_checked_on: null }, "mvr")?.state).toBe("missing");
    expect(item({ ...base, clearinghouse_checked_on: "2026-03-01" }, "clearinghouse")?.note).toBe("last 03/01/2026, due yearly");
    // Callers that don't load qualification data get CDL and medical only.
    expect(driverCompliance(base, T).map((i) => i.key)).toEqual(["cdl", "medical_card"]);
  });

  it("tracks the hazmat endorsement for H and X drivers, TWIC and passport only when entered", () => {
    expect(item({ ...base, endorsements: ["T"] }, "hazmat")).toBeUndefined();
    expect(item({ ...base, endorsements: ["X"] }, "hazmat")?.state).toBe("missing");
    expect(item({ ...base, endorsements: ["H"], hazmat_expires_on: "2026-12-01" }, "hazmat")?.state).toBe("due_soon");
    expect(item({ ...base, twic_expires_on: null }, "twic")).toBeUndefined();
    expect(item({ ...base, passport_expires_on: "2026-10-01" }, "passport")?.state).toBe("expired");
  });

  it("includes driver documents that have an expiry date", () => {
    const items = driverCompliance(base, T, [{ id: "d1", label: "Drug test", expires_on: "2026-12-20" }]);
    expect(items.at(-1)).toMatchObject({ key: "document:d1", label: "Drug test (document)", state: "upcoming" });
  });

  it("only an expired CDL or medical card blocks dispatch; an overdue MVR only warns", () => {
    expect(isBlockedFromDriving(driverCompliance({ ...base, mvr_checked_on: "2024-01-01", passport_expires_on: "2025-01-01" }, T))).toBe(false);
  });
});
