import { z } from "zod";
import { isCalendarDate } from "@/lib/dates";
import { optionalDollarsAsCents, optionalText } from "@/lib/form-fields";
import { POLICY_COVERAGES, PREMIUM_PERIODS } from "./policies";

const blank = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);
const requiredDate = (label: string) =>
  z.string({ error: `Enter the ${label}` }).refine(isCalendarDate, { error: `Enter the ${label}` });
const requiredText = (label: string, max: number) =>
  z.string({ error: `Enter the ${label}` }).trim().min(1, { error: `Enter the ${label}` })
    .max(max, { error: `Keep it under ${max} characters` });

const policyFields = {
  coverage: z.enum(POLICY_COVERAGES, { error: "Choose the coverage" }),
  description: optionalText(300),
  insurer: requiredText("insurance company", 120),
  policyNumber: requiredText("policy number", 60),
  agentName: optionalText(120),
  agentPhone: optionalText(30),
  agentEmail: z.preprocess(blank, z.email({ error: "Enter a valid email" }).max(254).optional()),
  startsOn: requiredDate("effective date"),
  expiresOn: requiredDate("expiration date"),
  limitCents: optionalDollarsAsCents,
  deductibleCents: optionalDollarsAsCents,
  premiumCents: optionalDollarsAsCents,
  premiumPeriod: z.preprocess(blank, z.enum(PREMIUM_PERIODS, { error: "Choose per month or per year" }).optional()),
  notes: optionalText(1000),
};

type PolicyInput = { startsOn: string; expiresOn: string; limitCents?: number; premiumCents?: number; premiumPeriod?: string };
const policyRules = <T extends z.ZodType<PolicyInput>>(s: T) => s
  .refine((d) => d.expiresOn > d.startsOn, { error: "It must expire after it starts", path: ["expiresOn"] })
  .refine((d) => d.limitCents === undefined || d.limitCents > 0, { error: "The limit must be more than $0", path: ["limitCents"] })
  .refine((d) => d.premiumCents === undefined || d.premiumPeriod !== undefined, {
    error: "Choose per month or per year", path: ["premiumPeriod"],
  });

export const createPolicySchema = policyRules(z.object(policyFields));
export const updatePolicySchema = policyRules(z.object({ id: z.uuid(), ...policyFields }));

export const voidPolicySchema = z.object({
  id: z.uuid(),
  reason: z.string().trim().min(1, { error: "Say why it is voided" }).max(500, { error: "Keep it under 500 characters" }),
});

const unitRef = z.string().regex(/^(truck|trailer):[0-9a-f-]{36}$/i).transform((v) => {
  const [kind, id] = v.split(":") as ["truck" | "trailer", string];
  return { kind, id };
});

/** Units come in as repeated "units" checkboxes; read them with formData.getAll. */
export const addUnitsSchema = z.object({
  policyId: z.uuid(),
  units: z.array(unitRef).min(1, { error: "Choose at least one truck or trailer" }).max(500),
  addedOn: requiredDate("date added"),
});

export const removeUnitSchema = z.object({
  id: z.uuid(),
  removedOn: requiredDate("date taken off"),
});
