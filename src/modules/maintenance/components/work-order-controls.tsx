"use client";

import { useActionState, useEffect, useRef } from "react";
import { FormField } from "@/components/form-field";
import { FormMessage } from "@/components/form-message";
import { SubmitButton } from "@/components/submit-button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { initialActionState } from "@/lib/action-state";
import { addLine, closeWorkOrder, removeLine, voidWorkOrder } from "../actions";
import { LINE_TYPES, LINE_TYPE_LABELS } from "../labels";

/** Add a part, labor or fee line; clears itself after each line. */
export function AddLineForm({ workOrderId }: { workOrderId: string }) {
  const [state, action] = useActionState(addLine, initialActionState);
  const form = useRef<HTMLFormElement>(null);
  const v = state.status === "error" ? state.values : undefined;
  const e = state.fieldErrors ?? {};
  useEffect(() => {
    if (state.status === "success") form.current?.reset();
  }, [state]);

  return (
    <form ref={form} action={action} className="grid gap-3" noValidate aria-label="Add line">
      {state.status === "error" && <FormMessage state={state} />}
      <input type="hidden" name="workOrderId" value={workOrderId} />
      <div className="grid gap-3 sm:grid-cols-[8rem_1fr_6rem_8rem_auto] sm:items-end">
        <FormField id="lineType" label="Line" errors={e.lineType}>
          <NativeSelect id="lineType" name="lineType" defaultValue={v?.lineType ?? "part"} className="w-full">
            {LINE_TYPES.map((t) => <NativeSelectOption key={t} value={t}>{LINE_TYPE_LABELS[t]}</NativeSelectOption>)}
          </NativeSelect>
        </FormField>
        <FormField id="lineDescription" name="description" label="Description" errors={e.description} defaultValue={v?.description}
          placeholder="Brake chamber 30/30, labor 1.5 h…" />
        <FormField id="quantity" label="Qty" inputMode="decimal" errors={e.quantity} defaultValue={v?.quantity ?? "1"} />
        <FormField id="unitCostCents" label="Unit cost ($)" inputMode="decimal" errors={e.unitCostCents} defaultValue={v?.unitCostCents} />
        <SubmitButton variant="outline" pendingLabel="Adding…">Add line</SubmitButton>
      </div>
    </form>
  );
}

export function RemoveLineButton({ id, label }: { id: string; label: string }) {
  const [state, action] = useActionState(removeLine, initialActionState);
  return (
    <form action={action} className="inline-grid justify-items-end">
      <input type="hidden" name="id" value={id} />
      <SubmitButton size="sm" variant="ghost" pendingLabel="…" aria-label={`Remove ${label}`}>Remove</SubmitButton>
      {state.status === "error" && <span role="alert" className="text-xs text-destructive">{state.message}</span>}
    </form>
  );
}

/** Close: date (today by default), final odometer, downtime (defaults to the days in the shop). */
export function CloseWorkOrderForm({ id, today, openedOn, odometer, defaultDowntime }: {
  id: string; today: string; openedOn: string; odometer: number | null; defaultDowntime: number;
}) {
  const [state, action] = useActionState(closeWorkOrder, initialActionState);
  const v = state.values;
  const e = state.fieldErrors ?? {};
  return (
    <form action={action} className="grid gap-3" noValidate aria-label="Close work order">
      <FormMessage state={state} />
      <input type="hidden" name="id" value={id} />
      <FormField id="closedOn" label="Closed" type="date" min={openedOn} max={today} defaultValue={v?.closedOn ?? today} errors={e.closedOn} />
      <FormField id="closeOdometer" name="odometer" label="Odometer at service (mi, optional)" inputMode="decimal" errors={e.odometer}
        defaultValue={v?.odometer ?? (odometer != null ? String(odometer) : "")} />
      <FormField id="downtimeDays" label="Downtime (days)" inputMode="decimal" errors={e.downtimeDays}
        defaultValue={v?.downtimeDays} placeholder={String(defaultDowntime)}
        hint={`Leave empty for the days in the shop (${defaultDowntime}).`} />
      <div>
        <SubmitButton pendingLabel="Closing…">Close work order</SubmitButton>
      </div>
    </form>
  );
}

export function VoidWorkOrderForm({ id }: { id: string }) {
  const [state, action] = useActionState(voidWorkOrder, initialActionState);
  const e = state.fieldErrors ?? {};
  return (
    <form action={action} className="grid gap-3" noValidate aria-label="Void work order"
      onSubmit={(ev) => { if (!window.confirm("Void this work order? It stays on record, but its cost no longer counts.")) ev.preventDefault(); }}>
      {state.status === "error" && !e.reason && <FormMessage state={state} />}
      <input type="hidden" name="id" value={id} />
      <FormField id="reason" label="Reason" errors={e.reason} defaultValue={state.values?.reason} placeholder="Entered twice, wrong truck…" />
      <div>
        <SubmitButton variant="destructive" pendingLabel="Voiding…">Void work order</SubmitButton>
      </div>
    </form>
  );
}
