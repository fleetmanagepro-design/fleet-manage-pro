import { formatInZone } from "@/lib/zoned-time";
import { listMembers } from "@/modules/accounts/queries";
import { listComments } from "../queries";
import type { CommentEntity } from "../rules";
import { AddCommentForm, DeleteCommentButton } from "./comment-forms";

/** Comments on a driver, truck, trailer or load: everyone who sees the record can comment; only an owner deletes. */
export async function CommentsSection({ organizationId, entity, entityId, timeZone, isOwner }: {
  organizationId: string; entity: CommentEntity; entityId: string; timeZone: string; isOwner: boolean;
}) {
  const [comments, members] = await Promise.all([listComments(organizationId, entity, entityId), listMembers(organizationId)]);
  const who = new Map(members.map((m) => [m.userId, m.name ?? m.email]));
  return (
    <div className="grid gap-4">
      {comments.length === 0 ? (
        <p className="text-sm text-muted-foreground">No comments yet.</p>
      ) : (
        <ol className="grid gap-3">
          {comments.map((c) => (
            <li key={c.id} className="grid gap-1 rounded-lg border px-3 py-2" data-testid="comment">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>
                  <span className="font-medium text-foreground">{who.get(c.createdBy) ?? "Former member"}</span>
                  {" · "}{formatInZone(c.createdAt, timeZone)}
                </span>
                {isOwner && <DeleteCommentButton id={c.id} />}
              </div>
              <p className="text-sm whitespace-pre-wrap">{c.body}</p>
            </li>
          ))}
        </ol>
      )}
      <AddCommentForm entityType={entity} entityId={entityId} />
    </div>
  );
}
