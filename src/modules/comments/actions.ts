"use server";

import { refresh } from "next/cache";
import { type ActionState, errorState, validationError } from "@/lib/action-state";
import { authorizeAction } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { COMMENT_COLUMN } from "./rules";
import { addCommentSchema, deleteCommentSchema } from "./schemas";

const NO_PERMISSION = "You don't have permission to do that.";
const UNEXPECTED = "Something went wrong. Please try again.";

/** Any member who can see the record may comment (checked by RLS). */
export async function addComment(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorizeAction();
  if (!ctx) return errorState(NO_PERMISSION, formData);
  const parsed = addCommentSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError(parsed.error, formData);
  const d = parsed.data;
  const supabase = await createClient();
  const column = COMMENT_COLUMN[d.entityType];
  const { error } = await supabase.from("comments").insert({
    organization_id: ctx.active.organizationId,
    entity_type: d.entityType,
    driver_id: column === "driver_id" ? d.entityId : null,
    truck_id: column === "truck_id" ? d.entityId : null,
    trailer_id: column === "trailer_id" ? d.entityId : null,
    load_id: column === "load_id" ? d.entityId : null,
    body: d.body,
    created_by: ctx.user.id,
  });
  if (error) {
    if (error.code === "42501") return errorState(NO_PERMISSION, formData);
    console.error("[comments.addComment]", { error });
    return errorState(UNEXPECTED, formData);
  }
  refresh();
  return { status: "success", message: "Comment added." };
}

/** Only an owner deletes a comment (the database checks it); it is hidden and kept in the audit log. */
export async function deleteComment(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorizeAction();
  if (!ctx || !ctx.active.isOwner) return errorState(NO_PERMISSION);
  const parsed = deleteCommentSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return errorState(UNEXPECTED);
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_comment", { p_comment: parsed.data.id });
  if (error) {
    if (error.code === "42501") return errorState(NO_PERMISSION);
    console.error("[comments.deleteComment]", { error });
    return errorState(UNEXPECTED);
  }
  refresh();
  return { status: "success", message: "Comment deleted." };
}
