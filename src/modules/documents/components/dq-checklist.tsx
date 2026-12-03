import { Badge } from "@/components/ui/badge";
import { formatCalendarDate, formatDate } from "@/lib/dates";
import { expiryItem } from "@/lib/expiry";
import type { PermissionSet } from "@/lib/permissions";
import type { DocumentRow } from "../queries";
import { REQUIRED_DRIVER_DOCS, canAddDocuments } from "../rules";
import { DocumentUpload } from "./document-upload";

/**
 * The driver qualification file (decision of 12/03/2026): every required document with its status and an Upload
 * button. A type counts as on file when there is a current (not removed) document of it; the newest one is shown.
 */
export function DqChecklist({ organizationId, permissions, driverId, documents, timeZone, today, readOnly = false }: {
  organizationId: string; permissions: PermissionSet; driverId: string; documents: DocumentRow[]; timeZone: string; today: string;
  readOnly?: boolean;
}) {
  const canAdd = canAddDocuments(permissions, "driver") && !readOnly;
  const current = documents.filter((d) => !d.archived_at);
  const newest = (type: string) =>
    current.filter((d) => d.doc_type === type).sort((a, b) => b.uploaded_at.localeCompare(a.uploaded_at))[0];
  const onFile = REQUIRED_DRIVER_DOCS.filter((r) => newest(r.type)).length;

  return (
    <div className="grid gap-3">
      <p className="text-sm text-muted-foreground" data-testid="dq-count">
        {onFile} of {REQUIRED_DRIVER_DOCS.length} on file
      </p>
      <ul className="grid gap-2">
        {REQUIRED_DRIVER_DOCS.map((r) => {
          const doc = newest(r.type);
          const exp = doc?.expires_on ? expiryItem(doc.id, "", doc.expires_on, today) : null;
          return (
            <li key={r.type} className="grid gap-2 rounded-lg border px-3 py-2 text-sm" data-testid={`dq-${r.type}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="grid gap-0.5">
                  <span className="flex flex-wrap items-center gap-2 font-medium">
                    {r.label}
                    {!doc && <Badge variant="outline" className="border-[var(--tone-red-fg)]/40 text-[var(--tone-red-fg)]">Missing</Badge>}
                    {exp?.state === "expired" && <Badge variant="destructive">Expired {formatCalendarDate(doc!.expires_on)}</Badge>}
                    {exp?.state === "due_soon" && <Badge variant="outline">Expires {formatCalendarDate(doc!.expires_on)}</Badge>}
                  </span>
                  {doc && (
                    <span className="text-xs text-muted-foreground">
                      On file · {doc.file_name} · added {formatDate(doc.uploaded_at, timeZone)}
                      {exp && exp.state !== "expired" && exp.state !== "due_soon" ? ` · expires ${formatCalendarDate(doc.expires_on)}` : ""}
                    </span>
                  )}
                </div>
                {canAdd && (
                  <details className="group w-full sm:w-auto">
                    <summary className="ml-auto w-fit cursor-pointer list-none rounded-md border px-2.5 py-1 text-xs font-medium hover:bg-muted group-open:mb-2">
                      {doc ? "Upload new" : "Upload"}
                    </summary>
                    <div className="sm:min-w-96">
                      <DocumentUpload organizationId={organizationId} entity="driver" entityId={driverId} docType={r.type} label={r.label} />
                    </div>
                  </details>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
