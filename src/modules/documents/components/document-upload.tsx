"use client";

import { useRouter } from "next/navigation";
import { FileUp } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { createClient } from "@/lib/supabase/client";
import { registerDocument } from "../actions";
import { DOC_TYPES, DOC_TYPE_LABELS, type DocumentEntity, documentPath, fileProblem } from "../rules";

type Props = {
  organizationId: string; entity: DocumentEntity; entityId: string;
  /** Upload a given type (the DQ checklist); the type isn't asked. */
  docType?: string; label?: string;
};

/** Uploads the file straight to Storage (private bucket), then records the document. */
export function DocumentUpload({ organizationId, entity, entityId, docType, label }: Props) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [fileName, setFileName] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const id = (f: string) => `doc-${entity}-${docType ?? "any"}-${f}`;

  return (
    <form ref={formRef} className="grid gap-3" noValidate aria-label={label ? `Upload ${label}` : "Upload a document"}
      onSubmit={(ev) => {
        ev.preventDefault();
        setError(null);
        setDone(null);
        const fd = new FormData(ev.currentTarget);
        const file = fd.get("file");
        if (!(file instanceof File) || file.size === 0) {
          setError("Choose a file.");
          return;
        }
        const problem = fileProblem(file);
        if (problem) {
          setError(problem);
          return;
        }
        startTransition(async () => {
          const documentId = crypto.randomUUID();
          const storagePath = documentPath(organizationId, entity, documentId, file.name);
          const { error: uploadError } = await createClient().storage.from("documents")
            .upload(storagePath, file, { contentType: file.type, upsert: false });
          if (uploadError) {
            console.error("document upload failed", uploadError);
            setError("The file couldn't be uploaded. Check your connection and try again.");
            return;
          }
          const result = await registerDocument({
            entityType: entity, entityId, documentId, storagePath, fileName: file.name,
            docType: fd.get("docType"), expiresOn: fd.get("expiresOn"), notes: fd.get("notes"),
          });
          if (!result.ok) {
            setError(result.message);
            return;
          }
          formRef.current?.reset();
          setFileName(null);
          setDone(`${file.name} added.`);
          router.refresh();
        });
      }}>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {done && <p role="status" className="text-sm text-muted-foreground">{done}</p>}
      {/* The whole box picks a file; a file can also be dropped on it. */}
      <label htmlFor={id("file")}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (fileRef.current && e.dataTransfer.files.length) {
            fileRef.current.files = e.dataTransfer.files;
            setFileName(e.dataTransfer.files[0]?.name ?? null);
          }
        }}
        className={`flex cursor-pointer items-center gap-3 rounded-lg border border-dashed px-4 py-3 transition-colors hover:border-primary/60 hover:bg-muted/40 ${dragging ? "border-primary bg-muted/60" : ""}`}>
        <FileUp aria-hidden className="size-5 shrink-0 text-muted-foreground" />
        <span className="grid min-w-0 text-sm">
          {fileName ? (
            <span className="truncate font-medium">{fileName}</span>
          ) : (
            <span className="font-medium">Choose a file <span className="font-normal text-muted-foreground">or drop it here</span></span>
          )}
          <span className="text-xs text-muted-foreground">PDF, JPG or PNG, up to 20 MB</span>
        </span>
        <input ref={fileRef} id={id("file")} name="file" type="file" className="sr-only"
          aria-label="File (PDF, JPG or PNG, up to 20 MB)" accept="application/pdf,image/jpeg,image/png"
          onChange={(e) => setFileName(e.currentTarget.files?.[0]?.name ?? null)} />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        {docType ? (
          <input type="hidden" name="docType" value={docType} />
        ) : (
          <FormField id={id("type")} label="Document type">
            <NativeSelect id={id("type")} name="docType" defaultValue="" className="w-full">
              <NativeSelectOption value="">Choose…</NativeSelectOption>
              {DOC_TYPES[entity].map((t) => <NativeSelectOption key={t} value={t}>{DOC_TYPE_LABELS[t]}</NativeSelectOption>)}
            </NativeSelect>
          </FormField>
        )}
        <FormField id={id("expires")} name="expiresOn" label="Expires (optional)" type="date" />
      </div>
      <FormField id={id("notes")} name="notes" label="Notes (optional)" />
      <div className="flex justify-end">
        <Button type="submit" disabled={pending} aria-busy={pending}>{pending ? "Uploading…" : "Upload document"}</Button>
      </div>
    </form>
  );
}
