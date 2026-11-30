"use client";

import { useActionState } from "react";
import { FormField } from "@/components/form-field";
import { FormMessage } from "@/components/form-message";
import { SubmitButton } from "@/components/submit-button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { initialActionState } from "@/lib/action-state";
import { archivePmTemplate, savePmTemplate } from "../actions";

export const APPLIES_TO_LABELS = { truck: "Trucks", trailer: "Trailers", reefer: "Reefer trailers" } as const;
type AppliesTo = keyof typeof APPLIES_TO_LABELS;

type Saved = { id: string; name: string; applies_to: AppliesTo; interval_miles: number | null; interval_days: number | null; interval_hours: number | null };

const str = (n: number | null | undefined) => (n == null ? "" : String(n));

/** Add a PM service or change its name and intervals. What it applies to is fixed once created. */
export function PmTemplateForm({ saved }: { saved?: Saved }) {
  const [state, action] = useActionState(savePmTemplate, initialActionState);
  const v = state.status === "error" ? state.values : undefined;
  const e = state.fieldErrors ?? {};
  const p = saved?.id ?? "new";
  return (
    <form action={action} className="grid gap-3" noValidate aria-label={saved ? `Edit ${saved.name}` : "Add a PM service"}>
      <FormMessage state={state} />
      {saved && <input type="hidden" name="id" value={saved.id} />}
      {saved && <input type="hidden" name="appliesTo" value={saved.applies_to} />}
      <div className="grid gap-3 sm:grid-cols-[1fr_10rem_8rem_7rem_8rem_auto] sm:items-end">
        <FormField id={`name-${p}`} name="name" label="Service" defaultValue={v?.name ?? saved?.name} errors={e.name} />
        {saved ? (
          <div className="grid gap-1.5 text-sm"><span className="font-medium">For</span><span className="h-8 leading-8">{APPLIES_TO_LABELS[saved.applies_to]}</span></div>
        ) : (
          <FormField id={`appliesTo-${p}`} label="For" errors={e.appliesTo}>
            <NativeSelect id={`appliesTo-${p}`} name="appliesTo" defaultValue={v?.appliesTo ?? "truck"} className="w-full">
              {(Object.keys(APPLIES_TO_LABELS) as AppliesTo[]).map((k) => <NativeSelectOption key={k} value={k}>{APPLIES_TO_LABELS[k]}</NativeSelectOption>)}
            </NativeSelect>
          </FormField>
        )}
        <FormField id={`intervalMiles-${p}`} name="intervalMiles" label="Every (mi)" inputMode="decimal"
          defaultValue={v?.intervalMiles ?? str(saved?.interval_miles)} errors={e.intervalMiles} />
        <FormField id={`intervalDays-${p}`} name="intervalDays" label="or (days)" inputMode="numeric"
          defaultValue={v?.intervalDays ?? str(saved?.interval_days)} errors={e.intervalDays} />
        <FormField id={`intervalHours-${p}`} name="intervalHours" label="or (reefer h)" inputMode="decimal"
          defaultValue={v?.intervalHours ?? str(saved?.interval_hours)} errors={e.intervalHours} />
        <SubmitButton variant="outline" pendingLabel="Saving…">{saved ? "Save" : "Add service"}</SubmitButton>
      </div>
    </form>
  );
}

export function PmTemplateArchiveButton({ id, archived, name }: { id: string; archived: boolean; name: string }) {
  const [state, action] = useActionState(archivePmTemplate, initialActionState);
  return (
    <form action={action} className="inline-grid">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="archive" value={archived ? "0" : "1"} />
      <SubmitButton size="sm" variant="ghost" pendingLabel="…" aria-label={`${archived ? "Turn on" : "Turn off"} ${name}`}>
        {archived ? "Turn on" : "Turn off"}
      </SubmitButton>
      {state.status === "error" && <span role="alert" className="text-xs text-destructive">{state.message}</span>}
    </form>
  );
}
