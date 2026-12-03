"use client";

import { useActionState, useEffect, useRef } from "react";
import { SubmitButton } from "@/components/submit-button";
import { Textarea } from "@/components/ui/textarea";
import { initialActionState } from "@/lib/action-state";
import { addComment, deleteComment } from "../actions";
import { type CommentEntity, MAX_COMMENT_LENGTH } from "../rules";

export function AddCommentForm({ entityType, entityId }: { entityType: CommentEntity; entityId: string }) {
  const [state, action] = useActionState(addComment, initialActionState);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.status === "success") formRef.current?.reset();
  }, [state]);
  const err = state.fieldErrors?.body?.[0];
  return (
    <form ref={formRef} action={action} className="grid gap-2" noValidate aria-label="Add comment">
      <input type="hidden" name="entityType" value={entityType} />
      <input type="hidden" name="entityId" value={entityId} />
      <Textarea name="body" rows={2} maxLength={MAX_COMMENT_LENGTH} placeholder="Write a comment…" aria-label="Comment"
        defaultValue={state.status === "error" ? state.values?.body : undefined} aria-invalid={err ? true : undefined} />
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs">
          {err && <span role="alert" className="text-destructive">{err}</span>}
          {state.status === "error" && !err && <span role="alert" className="text-destructive">{state.message}</span>}
        </span>
        <SubmitButton size="sm" pendingLabel="Posting…">Add comment</SubmitButton>
      </div>
    </form>
  );
}

export function DeleteCommentButton({ id }: { id: string }) {
  const [state, action] = useActionState(deleteComment, initialActionState);
  return (
    <form action={action} className="inline"
      onSubmit={(e) => { if (!window.confirm("Delete this comment? It will be hidden for everyone.")) e.preventDefault(); }}>
      <input type="hidden" name="id" value={id} />
      <SubmitButton size="sm" variant="ghost" className="h-6 px-2 text-xs text-muted-foreground" pendingLabel="Deleting…"
        aria-label="Delete comment">Delete</SubmitButton>
      {state.status === "error" && <span role="alert" className="text-xs text-destructive">{state.message}</span>}
    </form>
  );
}
