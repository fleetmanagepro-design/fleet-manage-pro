import { describe, expect, it } from "vitest";
import { addUnitsSchema, createPolicySchema } from "@/modules/insurance/schemas";

const base = {
  coverage: "auto_liability", insurer: "Great Lakes Mutual", policyNumber: "AL-1", startsOn: "2026-12-01", expiresOn: "2027-12-01",
  description: "", agentName: "", agentPhone: "", agentEmail: "", limitCents: "", deductibleCents: "", premiumCents: "",
  premiumPeriod: "monthly", notes: "",
};
const issues = (input: Record<string, unknown>) => {
  const r = createPolicySchema.safeParse(input);
  // The form shows the first message of each field.
  const out: Record<string, string> = {};
  if (!r.success) for (const i of r.error.issues) out[i.path.join(".")] ??= i.message;
  return out;
};

describe("createPolicySchema", () => {
  it("accepts a minimal policy and turns dollars into cents", () => {
    const r = createPolicySchema.parse({ ...base, limitCents: "1,000,000", premiumCents: "2,850.00" });
    expect(r).toMatchObject({ limitCents: 100_000_000, premiumCents: 285_000, premiumPeriod: "monthly", description: undefined });
  });

  it("needs the insurer, policy number and both dates", () => {
    expect(issues({ ...base, insurer: " ", policyNumber: "", expiresOn: "" })).toMatchObject({
      insurer: "Enter the insurance company", policyNumber: "Enter the policy number", expiresOn: "Enter the expiration date",
    });
  });

  it("expires after it starts", () => {
    expect(issues({ ...base, expiresOn: "2026-12-01" })).toEqual({ expiresOn: "It must expire after it starts" });
  });

  it("a limit of $0 is not a limit", () => {
    expect(issues({ ...base, limitCents: "0" })).toEqual({ limitCents: "The limit must be more than $0" });
  });

  it("checks the agent's email", () => {
    expect(issues({ ...base, agentEmail: "karen@" })).toEqual({ agentEmail: "Enter a valid email" });
  });

  it("a premium needs a billing period", () => {
    expect(issues({ ...base, premiumCents: "100", premiumPeriod: "" })).toEqual({ premiumPeriod: "Choose per month or per year" });
  });
});

describe("addUnitsSchema", () => {
  const truck = "truck:11111111-1111-4111-8111-111111111111";
  it("reads checked units", () => {
    expect(addUnitsSchema.parse({ policyId: "22222222-2222-4222-8222-222222222222", addedOn: "2026-12-08", units: [truck] }).units)
      .toEqual([{ kind: "truck", id: "11111111-1111-4111-8111-111111111111" }]);
  });
  it("needs at least one", () => {
    const r = addUnitsSchema.safeParse({ policyId: "22222222-2222-4222-8222-222222222222", addedOn: "2026-12-08", units: [] });
    expect(r.success).toBe(false);
  });
});
