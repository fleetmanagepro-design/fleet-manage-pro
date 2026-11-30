"use client";

import { useActionState } from "react";
import { FormField } from "@/components/form-field";
import { SubmitButton } from "@/components/submit-button";
import { initialActionState } from "@/lib/action-state";
import { recordPmService } from "../actions";

/** "Record service": the date and meter of a service done outside a work order. */
export function RecordServiceForm({ id, today, label, withMiles, withHours, estimatedMiles }: {
  id: string; today: string; label: string; withMiles: boolean; withHours: boolean; estimatedMiles: number | null;
}) {
  const [state, action] = useActionState(recordPmService, initialActionState);
  const e = state.fieldErrors ?? {};
  const v = state.status === "error" ? state.values : undefined;
  return (
    <details className="text-left">
      <summary className="cursor-pointer text-xs text-muted-foreground underline" aria-label={`Record service for ${label}`}>Record service</summary>
      <form action={action} className="mt-2 grid w-56 gap-2" noValidate aria-label={`Record service for ${label}`}>
        <input type="hidden" name="id" value={id} />
        <FormField id={`doneOn-${id}`} name="doneOn" label="Done on" type="date" max={today} defaultValue={v?.doneOn ?? today} errors={e.doneOn} />
        {withMiles && (
          <FormField id={`miles-${id}`} name="miles" label="At miles" inputMode="decimal" errors={e.miles}
            defaultValue={v?.miles ?? (estimatedMiles != null ? String(estimatedMiles) : "")} />
        )}
        {withHours && <FormField id={`hours-${id}`} name="hours" label="At reefer hours" inputMode="decimal" errors={e.hours} defaultValue={v?.hours} />}
        <SubmitButton size="sm" pendingLabel="Saving…">Save</SubmitButton>
        {state.status === "error" && !Object.keys(e).length && <p role="alert" className="text-xs text-destructive">{state.message}</p>}
        {state.status === "success" && <p role="status" className="text-xs text-muted-foreground">{state.message}</p>}
      </form>
    </details>
  );
}
