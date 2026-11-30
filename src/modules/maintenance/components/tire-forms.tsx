"use client";

import { useActionState } from "react";
import { FormField } from "@/components/form-field";
import { FormMessage } from "@/components/form-message";
import { SubmitButton } from "@/components/submit-button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { initialActionState } from "@/lib/action-state";
import { addTire, mountTire, recordTireEvent, removeTire, rotateTire, setWideSingle } from "../actions";
import { positionLabel } from "../tires";

export function AddTireForm({ vendors, defaultDate }: { vendors: { id: string; name: string }[]; defaultDate: string }) {
  const [state, action] = useActionState(addTire, initialActionState);
  const v = state.status === "error" ? state.values : undefined;
  const e = state.fieldErrors ?? {};
  return (
    <form action={action} className="grid gap-3" noValidate aria-label="Add tires" key={state.status === "success" ? state.message : "f"}>
      <FormMessage state={state} />
      <div className="grid gap-3 sm:grid-cols-4">
        <FormField id="brand" label="Brand" defaultValue={v?.brand} errors={e.brand} placeholder="Michelin" />
        <FormField id="model" label="Model (optional)" defaultValue={v?.model} errors={e.model} />
        <FormField id="size" label="Size" defaultValue={v?.size} errors={e.size} placeholder="295/75R22.5" />
        <FormField id="dotCode" label="DOT code (optional)" defaultValue={v?.dotCode} errors={e.dotCode} />
        <FormField id="purchasedOn" label="Bought" type="date" max={defaultDate} defaultValue={v?.purchasedOn ?? defaultDate} errors={e.purchasedOn} />
        <FormField id="costCents" label="Cost each ($)" inputMode="decimal" defaultValue={v?.costCents} errors={e.costCents} />
        <FormField id="tread32nds" label="Tread (32nds)" inputMode="numeric" defaultValue={v?.tread32nds ?? "26"} errors={e.tread32nds} />
        <FormField id="count" label="How many" inputMode="numeric" defaultValue={v?.count ?? "1"} errors={e.count}
          hint="Same tire, one record each (add DOT codes later)." />
        <FormField id="vendorId" label="Bought from (optional)" errors={e.vendorId}>
          <NativeSelect id="vendorId" name="vendorId" defaultValue={v?.vendorId ?? ""} className="w-full">
            <NativeSelectOption value="">—</NativeSelectOption>
            {vendors.map((x) => <NativeSelectOption key={x.id} value={x.id}>{x.name}</NativeSelectOption>)}
          </NativeSelect>
        </FormField>
      </div>
      <div><SubmitButton pendingLabel="Adding…">Add as spares</SubmitButton></div>
    </form>
  );
}

/** Mount a spare on one empty position (the asset diagram). */
export function MountTireForm({ asset, position, spares, estimatedMiles, today }: {
  asset: string; position: string; spares: { id: string; label: string }[]; estimatedMiles: number | null; today: string;
}) {
  const [state, action] = useActionState(mountTire, initialActionState);
  const e = state.fieldErrors ?? {};
  const p = `${asset}-${position}`;
  return (
    <details className="text-xs">
      <summary className="cursor-pointer underline" aria-label={`Mount a tire on ${positionLabel(position)}`}>Mount</summary>
      {/* floats over the diagram so neighbouring positions don't cover it */}
      <form action={action} className="absolute top-full left-0 z-30 mt-1 grid w-60 gap-2 rounded-lg border bg-popover p-3 text-sm shadow-lg"
        noValidate aria-label={`Mount on ${positionLabel(position)}`}>
        <input type="hidden" name="asset" value={asset} />
        <input type="hidden" name="position" value={position} />
        {spares.length === 0 ? <p className="text-xs text-muted-foreground">No spare tires. Add tires on Maintenance → Tires.</p> : (
          <>
            <FormField id={`tire-${p}`} label="Spare tire" errors={e.tireId}>
              <NativeSelect id={`tire-${p}`} name="tireId" className="w-full">
                {spares.map((s) => <NativeSelectOption key={s.id} value={s.id}>{s.label}</NativeSelectOption>)}
              </NativeSelect>
            </FormField>
            <FormField id={`on-${p}`} name="on" label="Date" type="date" defaultValue={today} errors={e.on} />
            <FormField id={`miles-${p}`} name="miles" label="Odometer (mi)" inputMode="decimal" errors={e.miles}
              defaultValue={estimatedMiles != null ? String(estimatedMiles) : ""} />
            <SubmitButton size="sm" pendingLabel="Mounting…">Mount tire</SubmitButton>
          </>
        )}
        {state.status === "error" && <p role="alert" className="text-xs text-destructive">{state.message}</p>}
      </form>
    </details>
  );
}

export function RemoveTireForm({ tireId, estimatedMiles, today }: { tireId: string; estimatedMiles: number | null; today: string }) {
  const [state, action] = useActionState(removeTire, initialActionState);
  const e = state.fieldErrors ?? {};
  return (
    <form action={action} className="grid gap-3" noValidate aria-label="Remove tire">
      <FormMessage state={state} />
      <input type="hidden" name="tireId" value={tireId} />
      <FormField id="to" label="It goes" errors={e.to}>
        <NativeSelect id="to" name="to" defaultValue="spare" className="w-full">
          <NativeSelectOption value="spare">Back to spares</NativeSelectOption>
          <NativeSelectOption value="retread">To the retreader</NativeSelectOption>
          <NativeSelectOption value="scrapped">Scrapped</NativeSelectOption>
        </NativeSelect>
      </FormField>
      <FormField id="removeOn" name="on" label="Date" type="date" defaultValue={today} errors={e.on} />
      <FormField id="removeMiles" name="miles" label="Odometer (mi)" inputMode="decimal" errors={e.miles}
        defaultValue={estimatedMiles != null ? String(estimatedMiles) : ""} />
      <FormField id="removeTread" name="tread32nds" label="Tread (32nds, optional)" inputMode="numeric" errors={e.tread32nds} />
      <FormField id="removeNote" name="note" label="Why (optional)" errors={e.note} placeholder="Worn, flat, sidewall…" />
      <div><SubmitButton variant="outline" pendingLabel="Removing…">Remove tire</SubmitButton></div>
    </form>
  );
}

export function RotateTireForm({ tireId, positions, current, estimatedMiles, today }: {
  tireId: string; positions: string[]; current: string; estimatedMiles: number | null; today: string;
}) {
  const [state, action] = useActionState(rotateTire, initialActionState);
  const e = state.fieldErrors ?? {};
  return (
    <form action={action} className="grid gap-3" noValidate aria-label="Move tire">
      <FormMessage state={state} />
      <input type="hidden" name="tireId" value={tireId} />
      <FormField id="rotatePosition" name="position" label="To position" errors={e.position}
        hint="If a tire is there, the two trade places.">
        <NativeSelect id="rotatePosition" name="position" defaultValue="" className="w-full">
          <NativeSelectOption value="">Choose…</NativeSelectOption>
          {positions.filter((p) => p !== current).map((p) => <NativeSelectOption key={p} value={p}>{positionLabel(p)}</NativeSelectOption>)}
        </NativeSelect>
      </FormField>
      <FormField id="rotateOn" name="on" label="Date" type="date" defaultValue={today} errors={e.on} />
      <FormField id="rotateMiles" name="miles" label="Odometer (mi, optional)" inputMode="decimal" errors={e.miles}
        defaultValue={estimatedMiles != null ? String(estimatedMiles) : ""} />
      <div><SubmitButton variant="outline" pendingLabel="Moving…">Move tire</SubmitButton></div>
    </form>
  );
}

const EVENT_COPY = {
  tread_check: { title: "Tread check", button: "Save tread", cost: false },
  repaired: { title: "Repair", button: "Save repair", cost: true },
  retreaded: { title: "Back from retread", button: "Save", cost: true },
  scrapped: { title: "Scrap", button: "Scrap tire", cost: false },
} as const;

export function TireEventForm({ tireId, type, today }: { tireId: string; type: keyof typeof EVENT_COPY; today: string }) {
  const [state, action] = useActionState(recordTireEvent, initialActionState);
  const e = state.fieldErrors ?? {};
  const copy = EVENT_COPY[type];
  return (
    <form action={action} className="grid gap-3" noValidate aria-label={copy.title}>
      <FormMessage state={state} />
      <input type="hidden" name="tireId" value={tireId} />
      <input type="hidden" name="type" value={type} />
      <FormField id={`${type}-on`} name="on" label="Date" type="date" defaultValue={today} errors={e.on} />
      {type !== "scrapped" && type !== "repaired" && (
        <FormField id={`${type}-tread`} name="tread32nds" label="Tread (32nds)" inputMode="numeric" errors={e.tread32nds} />
      )}
      {copy.cost && <FormField id={`${type}-cost`} name="costCents" label="Cost ($)" inputMode="decimal" errors={e.costCents} />}
      <FormField id={`${type}-note`} name="note" label="Note (optional)" errors={e.note} />
      <div><SubmitButton variant={type === "scrapped" ? "destructive" : "outline"} pendingLabel="Saving…">{copy.button}</SubmitButton></div>
    </form>
  );
}

export function WideSingleForm({ kind, id, wideSingle }: { kind: "truck" | "trailer"; id: string; wideSingle: boolean }) {
  const [state, action] = useActionState(setWideSingle, initialActionState);
  return (
    <form action={action} className="flex flex-wrap items-center gap-3 text-sm" aria-label="Tire setup">
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <label className="flex items-center gap-2">
        <input type="checkbox" name="wideSingle" defaultChecked={wideSingle} className="size-4 accent-primary" />
        Wide single tires {kind === "truck" ? "on the drive axles" : ""}
      </label>
      <SubmitButton size="sm" variant="outline" pendingLabel="Saving…">Save</SubmitButton>
      {state.status === "error" && <span role="alert" className="text-xs text-destructive">{state.message}</span>}
    </form>
  );
}
