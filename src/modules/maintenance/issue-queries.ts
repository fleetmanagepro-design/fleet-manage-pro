import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/supabase/database.types";
import { compareIssues, type IssueStatus } from "./issues";
import type { AssetKind } from "./labels";

export type IssueRow = Tables<"issues"> & {
  assetLabel: string;
  assetHref: string;
  workOrderNumber: string | null;
};

const SELECT = "*, trucks(unit_number), trailers(unit_number), work_orders(work_order_number)";
type Raw = Tables<"issues"> & {
  trucks: { unit_number: string } | null;
  trailers: { unit_number: string } | null;
  work_orders: { work_order_number: string } | null;
};

function shape({ trucks, trailers, work_orders, ...i }: Raw): IssueRow {
  return {
    ...i,
    assetLabel: i.asset_type === "truck" ? `Truck ${trucks?.unit_number ?? "—"}` : `Trailer ${trailers?.unit_number ?? "—"}`,
    assetHref: i.asset_type === "truck" ? `/trucks/${i.truck_id}` : `/trailers/${i.trailer_id}`,
    workOrderNumber: work_orders?.work_order_number ?? null,
  };
}

/** Issues the user can see (RLS), open and most urgent first. */
export async function listIssues(organizationId: string, filter: {
  status?: IssueStatus; asset?: { kind: AssetKind; id: string }; workOrderId?: string;
} = {}): Promise<IssueRow[]> {
  const supabase = await createClient();
  let q = supabase.from("issues").select(SELECT).eq("organization_id", organizationId);
  if (filter.status) q = q.eq("status", filter.status);
  if (filter.asset) q = q.eq(filter.asset.kind === "truck" ? "truck_id" : "trailer_id", filter.asset.id);
  if (filter.workOrderId) q = q.eq("work_order_id", filter.workOrderId);
  const { data, error } = await q.order("reported_on", { ascending: false }).limit(500);
  if (error) {
    console.error("listIssues failed", { organizationId, error });
    throw new Error("Could not load issues.");
  }
  return ((data ?? []) as unknown as Raw[]).map(shape).sort(compareIssues);
}

export async function getIssue(organizationId: string, id: string): Promise<IssueRow | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("issues").select(SELECT).eq("organization_id", organizationId).eq("id", id).maybeSingle();
  if (error) {
    console.error("getIssue failed", { id, error });
    throw new Error("Could not load the issue.");
  }
  return data ? shape(data as unknown as Raw) : null;
}
