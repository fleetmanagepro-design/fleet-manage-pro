import { describe, expect, it } from "vitest";
import { closeWorkOrderSchema, createWorkOrderSchema, lineSchema, vendorSchema } from "@/modules/maintenance/schemas";

const ID = "5b0f9a52-3c1e-4c7d-9f4e-2a6b8c0d1e2f";
const base = { asset: `truck:${ID}`, woType: "repair", openedOn: "2026-11-30", description: "Brake chamber" };

describe("work order form", () => {
  it("needs a vendor or in-house, not both", () => {
    expect(createWorkOrderSchema.safeParse({ ...base, vendorId: ID }).success).toBe(true);
    expect(createWorkOrderSchema.safeParse({ ...base, inHouse: "on" }).success).toBe(true);
    expect(createWorkOrderSchema.safeParse({ ...base }).success).toBe(false);
    expect(createWorkOrderSchema.safeParse({ ...base, vendorId: ID, inHouse: "on" }).success).toBe(false);
  });

  it("reads the asset picker", () => {
    expect(createWorkOrderSchema.parse({ ...base, inHouse: "on" }).asset).toEqual({ kind: "truck", id: ID });
    expect(createWorkOrderSchema.safeParse({ ...base, asset: "bus:1", inHouse: "on" }).success).toBe(false);
  });

  it("takes an optional odometer with one decimal", () => {
    expect(createWorkOrderSchema.parse({ ...base, inHouse: "on", odometer: "412,345.6" }).odometer).toBe(412345.6);
    expect(createWorkOrderSchema.safeParse({ ...base, inHouse: "on", odometer: "1.25" }).success).toBe(false);
  });
});

describe("line form", () => {
  const line = { workOrderId: ID, lineType: "part", description: "Filter" };
  it("needs a positive quantity with up to two decimals and a unit cost", () => {
    expect(lineSchema.parse({ ...line, quantity: "1.5", unitCostCents: "$48.75" })).toMatchObject({ quantity: 1.5, unitCostCents: 4875 });
    expect(lineSchema.safeParse({ ...line, quantity: "0", unitCostCents: "1" }).success).toBe(false);
    expect(lineSchema.safeParse({ ...line, quantity: "1.255", unitCostCents: "1" }).success).toBe(false);
    expect(lineSchema.safeParse({ ...line, quantity: "1", unitCostCents: "" }).success).toBe(false);
    expect(lineSchema.parse({ ...line, quantity: "1", unitCostCents: "0" }).unitCostCents).toBe(0);
  });
});

describe("closing", () => {
  it("needs a date; downtime is optional with one decimal", () => {
    expect(closeWorkOrderSchema.parse({ id: ID, closedOn: "2026-11-30", downtimeDays: "0.5" }).downtimeDays).toBe(0.5);
    expect(closeWorkOrderSchema.parse({ id: ID, closedOn: "2026-11-30", downtimeDays: "" }).downtimeDays).toBeUndefined();
    expect(closeWorkOrderSchema.safeParse({ id: ID, closedOn: "" }).success).toBe(false);
  });
});

describe("vendor form", () => {
  it("needs a name; the rest is optional", () => {
    expect(vendorSchema.parse({ name: " Joliet Truck Repair ", state: "il" })).toMatchObject({ name: "Joliet Truck Repair", state: "IL" });
    expect(vendorSchema.safeParse({ name: "" }).success).toBe(false);
    expect(vendorSchema.safeParse({ name: "X", email: "nope" }).success).toBe(false);
  });
});
