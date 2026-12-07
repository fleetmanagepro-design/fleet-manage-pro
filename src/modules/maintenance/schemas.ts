import { z } from "zod";
import { isCalendarDate } from "@/lib/dates";
import {
  checkbox,
  optionalDollarsAsCents,
  optionalMeterValue,
  optionalText,
  optionalUsState,
} from "@/lib/form-fields";
import { LINE_TYPES, WORK_ORDER_TYPES } from "./labels";
import { WARRANTY_COVERAGES } from "./warranties";

const blank = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);
const requiredDate = (label: string) =>
  z.string({ error: `Enter the ${label}` }).refine(isCalendarDate, { error: `Enter the ${label}` });

/** "truck:<id>" or "trailer:<id>" from the asset picker. */
const assetRef = z
  .string({ error: "Choose a truck or trailer" })
  .regex(/^(truck|trailer):[0-9a-f-]{36}$/i, { error: "Choose a truck or trailer" })
  .transform((v) => {
    const [kind, id] = v.split(":") as ["truck" | "trailer", string];
    return { kind, id };
  });

const workOrderFields = {
  woType: z.enum(WORK_ORDER_TYPES, { error: "Choose the type" }),
  openedOn: requiredDate("opening date"),
  odometer: optionalMeterValue,
  vendorId: z.preprocess(blank, z.uuid({ error: "Choose a vendor" }).optional()),
  inHouse: checkbox,
  description: z.string().trim().min(1, { error: "Describe the work" }).max(2000, { error: "Keep it under 2000 characters" }),
  notes: optionalText(2000),
  pmScheduleId: z.preprocess(blank, z.uuid().optional()),
  warrantyId: z.preprocess(blank, z.uuid().optional()),
  warrantyClaimNumber: optionalText(60),
};

const vendorOrInHouse = <T extends { vendorId?: string; inHouse: boolean }>(d: T) => !!d.vendorId !== d.inHouse;
const vendorOrInHouseIssue = { error: "Choose the vendor, or tick “Done in house”", path: ["vendorId"] };

const pmOnlyPreventive = <T extends { pmScheduleId?: string; woType: string }>(d: T) => !d.pmScheduleId || d.woType === "preventive";
const pmOnlyPreventiveIssue = { error: "Only a preventive work order services a PM schedule", path: ["pmScheduleId"] };

const claimNeedsWarranty = <T extends { warrantyId?: string; warrantyClaimNumber?: string }>(d: T) => !d.warrantyClaimNumber || !!d.warrantyId;
const claimNeedsWarrantyIssue = { error: "Choose the warranty this claim is under", path: ["warrantyId"] };

export const createWorkOrderSchema = z.object({ asset: assetRef, ...workOrderFields })
  .refine(vendorOrInHouse, vendorOrInHouseIssue).refine(pmOnlyPreventive, pmOnlyPreventiveIssue)
  .refine(claimNeedsWarranty, claimNeedsWarrantyIssue);
export const updateWorkOrderSchema = z.object({ id: z.uuid(), ...workOrderFields })
  .refine(vendorOrInHouse, vendorOrInHouseIssue).refine(pmOnlyPreventive, pmOnlyPreventiveIssue)
  .refine(claimNeedsWarranty, claimNeedsWarrantyIssue);

/** Quantity: more than zero, up to two decimals. */
const quantity = z
  .string()
  .trim()
  .regex(/^\d{1,8}(\.\d{1,2})?$/, { error: "Enter a quantity like 1 or 1.5" })
  .transform(Number)
  .refine((n) => n > 0, { error: "Quantity must be more than zero" });

export const lineSchema = z.object({
  workOrderId: z.uuid(),
  lineType: z.enum(LINE_TYPES, { error: "Choose part, labor or fee" }),
  description: z.string().trim().min(1, { error: "Describe the line" }).max(300, { error: "Keep it under 300 characters" }),
  quantity,
  unitCostCents: z.preprocess(blank, z.unknown()).pipe(
    optionalDollarsAsCents.refine((v) => v !== undefined, { error: "Enter the unit cost" }),
  ),
});

export const lineIdSchema = z.object({ id: z.uuid() });

const downtime = z.preprocess(
  blank,
  z.string().trim().regex(/^\d{1,3}(\.\d)?$/, { error: "Enter days like 2 or 0.5" }).transform(Number).optional(),
);

export const closeWorkOrderSchema = z.object({
  id: z.uuid(),
  closedOn: requiredDate("closing date"),
  odometer: optionalMeterValue,
  downtimeDays: downtime,
});

export const voidWorkOrderSchema = z.object({
  id: z.uuid(),
  reason: z.string().trim().min(1, { error: "Say why it is voided" }).max(500, { error: "Keep it under 500 characters" }),
});

export const vendorIdSchema = z.object({ id: z.uuid() });

export const vendorSchema = z.object({
  name: z.string().trim().min(1, { error: "Enter the vendor's name" }).max(120, { error: "Keep it under 120 characters" }),
  phone: optionalText(40),
  email: z.preprocess(blank, z.email({ error: "Enter a valid email" }).optional()),
  city: optionalText(80),
  state: optionalUsState,
  notes: optionalText(1000),
});

// ---------------------------------------------------------------------------
// PM (0006b)
// ---------------------------------------------------------------------------

const optionalCount = (label: string, max: number) =>
  z.preprocess(blank, z.coerce.number({ error: `${label} must be a number` }).int({ error: `${label} must be a whole number` })
    .min(1, { error: `${label} must be at least 1` }).max(max, { error: `${label} is too large` }).optional());

export const pmTemplateSchema = z
  .object({
    id: z.preprocess(blank, z.uuid().optional()),
    name: z.string().trim().min(1, { error: "Name the service" }).max(80, { error: "Keep it under 80 characters" }),
    appliesTo: z.enum(["truck", "trailer", "reefer"], { error: "Choose what it applies to" }),
    intervalMiles: optionalMeterValue,
    intervalDays: optionalCount("Days", 3650),
    intervalHours: optionalMeterValue,
  })
  .refine((d) => d.intervalMiles || d.intervalDays || d.intervalHours, { error: "Give at least one interval", path: ["intervalDays"] })
  .refine((d) => !d.intervalHours || d.appliesTo === "reefer", { error: "Hours are for reefer services", path: ["intervalHours"] });

export const pmTemplateArchiveSchema = z.object({ id: z.uuid(), archive: z.enum(["1", "0"]) });

export const recordPmServiceSchema = z.object({
  id: z.uuid(),
  doneOn: requiredDate("service date"),
  miles: optionalMeterValue,
  hours: optionalMeterValue,
});

// ---------------------------------------------------------------------------
// Tires (0006c)
// ---------------------------------------------------------------------------

const tread = z.preprocess(blank, z.coerce.number({ error: "Tread must be a number" }).int({ error: "Tread in whole 32nds" })
  .min(0, { error: "Tread can't be negative" }).max(40, { error: "Tread is at most 40/32" }).optional());
const optionalDate = z.preprocess(blank, z.string().refine(isCalendarDate, { error: "Enter a valid date" }).optional());

export const addTireSchema = z.object({
  brand: z.string().trim().min(1, { error: "Enter the brand" }).max(60),
  model: optionalText(60),
  size: z.string().trim().min(1, { error: "Enter the size, e.g. 295/75R22.5" }).max(30),
  dotCode: optionalText(20),
  purchasedOn: optionalDate,
  costCents: optionalDollarsAsCents,
  vendorId: z.preprocess(blank, z.uuid().optional()),
  tread32nds: tread,
  notes: optionalText(1000),
  count: z.preprocess(blank, z.coerce.number().int().min(1, { error: "At least 1" }).max(20, { error: "Up to 20 at once" }).optional()),
});

export const mountTireSchema = z.object({
  tireId: z.uuid({ error: "Choose a tire" }),
  asset: z.string().regex(/^(truck|trailer):[0-9a-f-]{36}$/i, { error: "Choose a truck or trailer" })
    .transform((v) => { const [kind, id] = v.split(":") as ["truck" | "trailer", string]; return { kind, id }; }),
  position: z.string().regex(/^[A-Z0-9]+-[A-Z]+$/, { error: "Choose a position" }),
  on: requiredDate("date"),
  miles: optionalMeterValue,
});

export const removeTireSchema = z.object({
  tireId: z.uuid(),
  to: z.enum(["spare", "retread", "scrapped"], { error: "Choose where it goes" }),
  on: requiredDate("date"),
  miles: optionalMeterValue,
  tread32nds: tread,
  note: optionalText(500),
});

export const rotateTireSchema = z.object({
  tireId: z.uuid(),
  position: z.string().regex(/^[A-Z0-9]+-[A-Z]+$/, { error: "Choose a position" }),
  on: requiredDate("date"),
  miles: optionalMeterValue,
});

export const tireEventSchema = z.object({
  tireId: z.uuid(),
  type: z.enum(["tread_check", "repaired", "retreaded", "scrapped"]),
  on: requiredDate("date"),
  tread32nds: tread,
  costCents: optionalDollarsAsCents,
  note: optionalText(500),
}).refine((d) => d.type !== "tread_check" || d.tread32nds !== undefined, { error: "Enter the tread depth", path: ["tread32nds"] });

// ---------------------------------------------------------------------------
// Issues (0014a)
// ---------------------------------------------------------------------------

const issueFields = {
  title: z.string().trim().min(1, { error: "Say what's wrong" }).max(200, { error: "Keep it under 200 characters" }),
  description: optionalText(2000),
  priority: z.enum(["critical", "high", "medium", "low"], { error: "Choose a priority" }),
  odometer: optionalMeterValue,
};

export const reportIssueSchema = z.object({ asset: assetRef, ...issueFields });
export const updateIssueSchema = z.object({ id: z.uuid(), ...issueFields });
export const issueIdSchema = z.object({ id: z.uuid() });
export const closeIssueSchema = z.object({ id: z.uuid(), note: optionalText(1000) });

// ---------------------------------------------------------------------------
// Warranties (0015a)
// ---------------------------------------------------------------------------

const warrantyFields = {
  coverage: z.enum(WARRANTY_COVERAGES, { error: "Choose what it covers" }),
  description: optionalText(300),
  vendorId: z.preprocess(blank, z.uuid({ error: "Choose a vendor" }).optional()),
  warrantyNumber: optionalText(60),
  startsOn: requiredDate("start date"),
  expiresOn: optionalDate,
  expiresAtMiles: optionalMeterValue,
  expiresAtHours: optionalMeterValue,
  notes: optionalText(1000),
};

type WarrantyInput = { coverage: string; startsOn: string; expiresOn?: string; expiresAtMiles?: number; expiresAtHours?: number };
const warrantyRules = <T extends z.ZodType<WarrantyInput>>(s: T) => s
  .refine((d) => d.expiresOn || d.expiresAtMiles || d.expiresAtHours, {
    error: "Give the end date, the mileage or both", path: ["expiresOn"],
  })
  .refine((d) => !d.expiresOn || d.expiresOn >= d.startsOn, { error: "It can't end before it starts", path: ["expiresOn"] })
  .refine((d) => !d.expiresAtHours || d.coverage === "reefer_unit", { error: "Hours are for reefer units", path: ["expiresAtHours"] });

export const createWarrantySchema = warrantyRules(z.object({ asset: assetRef, ...warrantyFields }));
export const updateWarrantySchema = warrantyRules(z.object({ id: z.uuid(), ...warrantyFields }));
export const voidWarrantySchema = voidWorkOrderSchema;
