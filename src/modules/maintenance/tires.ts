import { sumCents, type Cents } from "@/lib/money";
import type { Database } from "@/lib/supabase/database.types";
import type { AssetKind } from "./labels";

/**
 * Tire positions, history math and cost per mile (PRODUCT_SPEC.md §4.9, 0006c). Pure functions.
 * Positions mirror tire_positions() in the database.
 */

type Enums = Database["public"]["Enums"];
export type TireStatus = Enums["tire_status"];
export type TireEventType = Enums["tire_event_type"];

export const TIRE_STATUS_LABELS: Record<TireStatus, string> = {
  in_service: "On a truck / trailer", spare: "Spare", retread: "At retread", scrapped: "Scrapped",
};
export const TIRE_EVENT_LABELS: Record<TireEventType, string> = {
  purchased: "Bought", mounted: "Mounted", removed: "Removed", rotated: "Rotated", tread_check: "Tread check",
  repaired: "Repaired", retreaded: "Back from retread", scrapped: "Scrapped",
};

export function tirePositions(kind: AssetKind, wideSingle: boolean): string[] {
  if (kind === "truck") {
    return wideSingle
      ? ["STEER-L", "STEER-R", "D1-L", "D1-R", "D2-L", "D2-R"]
      : ["STEER-L", "STEER-R", "D1-LO", "D1-LI", "D1-RI", "D1-RO", "D2-LO", "D2-LI", "D2-RI", "D2-RO"];
  }
  return wideSingle ? ["T1-L", "T1-R", "T2-L", "T2-R"] : ["T1-LO", "T1-LI", "T1-RI", "T1-RO", "T2-LO", "T2-LI", "T2-RI", "T2-RO"];
}

const SIDE: Record<string, string> = { L: "left", R: "right", LO: "left outer", LI: "left inner", RI: "right inner", RO: "right outer" };

/** "D1-LO" → "Drive 1 · left outer"; "STEER-L" → "Steer · left"; "T2-R" → "Axle 2 · right". */
export function positionLabel(code: string): string {
  const [axle, side] = code.split("-");
  const axleName = axle === "STEER" ? "Steer" : axle.startsWith("D") ? `Drive ${axle.slice(1)}` : `Axle ${axle.slice(1)}`;
  return `${axleName} · ${SIDE[side] ?? side}`;
}

export type AxleRow = { axle: string; left: string[]; right: string[] };

/** Positions grouped by axle, left side outer → inner and right side inner → outer, for the diagram. */
export function tireLayout(kind: AssetKind, wideSingle: boolean): AxleRow[] {
  const rows = new Map<string, AxleRow>();
  for (const code of tirePositions(kind, wideSingle)) {
    const [axle, side] = code.split("-");
    const row = rows.get(axle) ?? { axle: positionLabel(code).split(" · ")[0], left: [], right: [] };
    (side.startsWith("L") ? row.left : row.right).push(code);
    rows.set(axle, row);
  }
  return [...rows.values()];
}

export type TireEventLite = {
  event_type: TireEventType;
  truck_id: string | null;
  trailer_id: string | null;
  miles: number | null;
  cost_cents: Cents | null;
};

/**
 * Miles a tire has run: from each mounting to its removal, on the same asset. A tire still mounted runs up to
 * `currentMiles` (the asset's estimated miles now). Spells without miles at both ends are left out.
 */
export function tireMiles(events: readonly TireEventLite[], currentMiles: number | null): number {
  let total = 0;
  let start: { miles: number | null } | null = null;
  for (const e of events) {
    if (e.event_type === "mounted") start = { miles: e.miles };
    else if (e.event_type === "removed" && start) {
      if (start.miles !== null && e.miles !== null && e.miles >= start.miles) total += e.miles - start.miles;
      start = null;
    }
  }
  if (start && start.miles !== null && currentMiles !== null && currentMiles >= start.miles) total += currentMiles - start.miles;
  return Math.round(total * 10) / 10;
}

/** Purchase cost plus repairs and retreading. */
export function tireTotalCostCents(purchaseCents: Cents, events: readonly TireEventLite[]): Cents {
  return sumCents([
    purchaseCents,
    ...events.filter((e) => e.event_type === "repaired" || e.event_type === "retreaded").map((e) => e.cost_cents ?? 0),
  ]);
}

/** Cost per mile in cents (rounded), or null before the tire has run any miles. */
export function tireCostPerMileCents(totalCents: Cents, miles: number): number | null {
  return miles > 0 ? Math.round((totalCents / miles) * 100) / 100 : null;
}

/** Tread is low at 4/32" on drive and trailer tires, 6/32" on steer (a common replacement point; DOT minimum is 4 / 2). */
export function treadIsLow(position: string | null, tread32nds: number | null): boolean {
  if (tread32nds === null) return false;
  return tread32nds <= (position?.startsWith("STEER") ? 6 : 4);
}
