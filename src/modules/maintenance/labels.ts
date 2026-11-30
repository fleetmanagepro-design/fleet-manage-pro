import type { Tone } from "@/components/status-pill";
import type { Database } from "@/lib/supabase/database.types";

type Enums = Database["public"]["Enums"];
export type WorkOrderType = Enums["work_order_type"];
export type WorkOrderStatus = Enums["work_order_status"];
export type WorkOrderLineType = Enums["work_order_line_type"];

export const WORK_ORDER_TYPES = ["repair", "preventive", "inspection", "breakdown", "tire"] as const satisfies readonly WorkOrderType[];
export const WORK_ORDER_TYPE_LABELS: Record<WorkOrderType, string> = {
  repair: "Repair",
  preventive: "Preventive",
  inspection: "Inspection",
  breakdown: "Breakdown",
  tire: "Tire",
};

export const WORK_ORDER_STATUSES = ["open", "closed", "voided"] as const satisfies readonly WorkOrderStatus[];
export const WORK_ORDER_STATUS_LABELS: Record<WorkOrderStatus, string> = { open: "Open", closed: "Closed", voided: "Voided" };
export const WORK_ORDER_STATUS_TONE: Record<WorkOrderStatus, Tone> = { open: "amber", closed: "green", voided: "neutral" };

export const LINE_TYPES = ["part", "labor", "fee"] as const satisfies readonly WorkOrderLineType[];
export const LINE_TYPE_LABELS: Record<WorkOrderLineType, string> = { part: "Part", labor: "Labor", fee: "Fee" };

export type AssetKind = "truck" | "trailer";
