import { z } from "zod";
import { COMMENT_ENTITIES, MAX_COMMENT_LENGTH } from "./rules";

export const addCommentSchema = z.object({
  entityType: z.enum(COMMENT_ENTITIES),
  entityId: z.uuid(),
  body: z.string().trim().min(1, { error: "Write a comment" })
    .max(MAX_COMMENT_LENGTH, { error: `Keep it under ${MAX_COMMENT_LENGTH} characters` }),
});

export const deleteCommentSchema = z.object({ id: z.uuid() });
