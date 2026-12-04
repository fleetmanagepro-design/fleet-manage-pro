"use client";

import { useActionState, useEffect, useRef } from "react";
import { FormField } from "@/components/form-field";
import { SubmitButton } from "@/components/submit-button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { type ActionState, initialActionState } from "@/lib/action-state";
import { dismissIssue, reopenIssue, reportIssue, resolveIssue, updateIssue } from "../actions";
import { ISSUE_PRIORITIES, ISSUE_PRIORITY_LABELS, type IssuePriority } from "../issues";

function Message({ state, fields }: { state: ActionState; fields?: boolean }) {
  if (state.status === "error" && !(fields && Object.keys(state.fieldErrors ?? {}).length)) {
    return <p role="alert" className="text-xs text-destructive">{state.message}</p>;
  }
  if (state.status === "success") return <p role="status" className="text-xs text-muted-foreground">{state.message}</p>;
  return null;
}

function IssueFields({ prefix, v, e }: {
  prefix: string; v: Record<string, string | undefined>; e: Record<string, string[] | undefined>;
}) {
  return (
    <>
      <FormField id={`${prefix}-title`} name="title" label="What's wrong" defaultValue={v.title} errors={e.title} />
      <FormField id={`${prefix}-description`} label="Details (optional)" errors={e.description}>
        <Textarea id={`${prefix}-description`} name="description" rows={2} maxLength={2000} defaultValue={v.description} />
      </FormField>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField id={`${prefix}-priority`} label="Priority" errors={e.priority}>
          <NativeSelect id={`${prefix}-priority`} name="priority" defaultValue={v.priority || "medium"} className="w-full">
            {ISSUE_PRIORITIES.map((p) => <NativeSelectOption key={p} value={p}>{ISSUE_PRIORITY_LABELS[p]}</NativeSelectOption>)}
          </NativeSelect>
        </FormField>
        <FormField id={`${prefix}-odometer`} name="odometer" label="Odometer (optional)" inputMode="decimal"
          defaultValue={v.odometer} errors={e.odometer} />
      </div>
    </>
  );
}

/** Report an issue: on a chosen truck or trailer, or on a fixed one (`asset` given). */
export function ReportIssueForm({ assets, asset }: { assets?: { value: string; label: string }[]; asset?: string }) {
  const [state, action] = useActionState(reportIssue, initialActionState);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.status === "success") formRef.current?.reset();
  }, [state]);
  const e = state.fieldErrors ?? {};
  const v = state.status === "error" ? state.values ?? {} : {};
  return (
    <form ref={formRef} action={action} className="grid gap-3" noValidate aria-label="Report an issue">
      {asset ? (
        <input type="hidden" name="asset" value={asset} />
      ) : (
        <FormField id="issue-asset" label="Truck or trailer" errors={e.asset}>
          <NativeSelect id="issue-asset" name="asset" defaultValue={v.asset ?? ""} className="w-full">
            <NativeSelectOption value="">Choose…</NativeSelectOption>
            {(assets ?? []).map((a) => <NativeSelectOption key={a.value} value={a.value}>{a.label}</NativeSelectOption>)}
          </NativeSelect>
        </FormField>
      )}
      <IssueFields prefix={asset ? `issue-${asset}` : "issue"} v={v} e={e} />
      <div className="flex items-center justify-between gap-2">
        <Message state={state} fields />
        <SubmitButton size="sm" pendingLabel="Reporting…">Report issue</SubmitButton>
      </div>
    </form>
  );
}

export function EditIssueForm({ issue }: {
  issue: { id: string; title: string; description: string | null; priority: IssuePriority; odometer: number | null };
}) {
  const [state, action] = useActionState(updateIssue, initialActionState);
  const e = state.fieldErrors ?? {};
  const v = state.status === "error" ? state.values ?? {} : {
    title: issue.title, description: issue.description ?? "", priority: issue.priority,
    odometer: issue.odometer === null ? "" : String(issue.odometer),
  };
  return (
    <form action={action} className="grid gap-3" noValidate aria-label="Edit issue">
      <input type="hidden" name="id" value={issue.id} />
      <IssueFields prefix={`edit-${issue.id}`} v={v} e={e} />
      <div className="flex items-center justify-between gap-2">
        <Message state={state} fields />
        <SubmitButton size="sm" variant="outline" pendingLabel="Saving…">Save</SubmitButton>
      </div>
    </form>
  );
}

/** Resolve (optional note) or dismiss (reason required) an open issue. */
export function CloseIssueForm({ id, kind }: { id: string; kind: "resolve" | "dismiss" }) {
  const [state, action] = useActionState(kind === "resolve" ? resolveIssue : dismissIssue, initialActionState);
  const e = state.fieldErrors ?? {};
  return (
    <form action={action} className="grid gap-2" noValidate aria-label={kind === "resolve" ? "Resolve issue" : "Dismiss issue"}>
      <input type="hidden" name="id" value={id} />
      <FormField id={`${kind}-${id}-note`} name="note" label={kind === "resolve" ? "Note (optional)" : "Why is it dismissed?"}
        errors={e.note} />
      <div className="flex items-center justify-between gap-2">
        <Message state={state} fields />
        <SubmitButton size="sm" variant={kind === "resolve" ? "default" : "outline"} pendingLabel="Saving…">
          {kind === "resolve" ? "Mark resolved" : "Dismiss"}
        </SubmitButton>
      </div>
    </form>
  );
}

export function ReopenIssueButton({ id }: { id: string }) {
  const [state, action] = useActionState(reopenIssue, initialActionState);
  return (
    <form action={action} className="flex items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <SubmitButton size="sm" variant="outline" pendingLabel="Reopening…">Reopen</SubmitButton>
      <Message state={state} />
    </form>
  );
}
