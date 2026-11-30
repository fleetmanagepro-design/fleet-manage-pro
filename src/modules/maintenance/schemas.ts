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
};

const vendorOrInHouse = <T extends { vendorId?: string; inHouse: boolean }>(d: T) => !!d.vendorId !== d.inHouse;
const vendorOrInHouseIssue = { error: "Choose the vendor, or tick “Done in house”", path: ["vendorId"] };

export const createWorkOrderSchema = z.object({ asset: assetRef, ...workOrderFields }).refine(vendorOrInHouse, vendorOrInHouseIssue);
export const updateWorkOrderSchema = z.object({ id: z.uuid(), ...workOrderFields }).refine(vendorOrInHouse, vendorOrInHouseIssue);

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

export const vendorSchema = z.object({
  name: z.string().trim().min(1, { error: "Enter the vendor's name" }).max(120, { error: "Keep it under 120 characters" }),
  phone: optionalText(40),
  email: z.preprocess(blank, z.email({ error: "Enter a valid email" }).optional()),
  city: optionalText(80),
  state: optionalUsState,
  notes: optionalText(1000),
});
