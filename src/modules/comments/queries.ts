import "server-only";
import { createClient } from "@/lib/supabase/server";
import { COMMENT_COLUMN, type CommentEntity } from "./rules";

export type CommentRow = { id: string; body: string; createdBy: string; createdAt: string };

/** Comments on one record, oldest first; deleted ones are left out. RLS shows only records the user can see. */
export async function listComments(organizationId: string, entity: CommentEntity, entityId: string): Promise<CommentRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("comments").select("id, body, created_by, created_at")
    .eq("organization_id", organizationId).eq(COMMENT_COLUMN[entity], entityId).is("deleted_at", null)
    .order("created_at", { ascending: true });
  if (error) {
    console.error("listComments failed", { entity, entityId, error });
    throw new Error("Could not load comments.");
  }
  return (data ?? []).map((c) => ({ id: c.id, body: c.body, createdBy: c.created_by, createdAt: c.created_at }));
}
