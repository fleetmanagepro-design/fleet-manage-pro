"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { FormField } from "@/components/form-field";
import { SubmitButton } from "@/components/submit-button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { type ActionState, initialActionState } from "@/lib/action-state";
import { createWarranty, updateWarranty, voidWarranty } from "../actions";
import { WARRANTY_COVERAGES, WARRANTY_COVERAGE_LABELS } from "../warranties";
import { VendorPicker } from "./vendor-picker";

function Message({ state, fields }: { state: ActionState; fields?: boolean }) {
  if (state.status === "error" && !(fields && Object.keys(state.fieldErrors ?? {}).length)) {
    return <p role="alert" className="text-xs text-destructive">{state.message}</p>;
  }
  if (state.status === "success") return <p role="status" className="text-xs text-muted-foreground">{state.message}</p>;
  return null;
}

type Saved = {
  id: string; coverage: string; description: string | null; vendor_id: string | null; warranty_number: string | null;
  starts_on: string; expires_on: string | null; expires_at_miles: number | null; expires_at_hours: number | null; notes: string | null;
};

const str = (n: number | null) => (n === null ? "" : String(n));

/**
 * Add a warranty (on a chosen truck or trailer, or a fixed one with `asset`) or edit one (`saved`).
 * It ends at a date and/or a mileage (reefer units: engine hours); whichever comes first.
 */
export function WarrantyForm({ assets, asset, saved, vendors, today, canAddVendor }: {
  assets?: { value: string; label: string }[];
  asset?: string;
  saved?: Saved;
  vendors: { id: string; name: string }[];
  today: string;
  canAddVendor: boolean;
}) {
  const [state, action] = useActionState(saved ? updateWarranty : createWarranty, initialActionState);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.status === "success" && !saved) formRef.current?.reset();
  }, [state, saved]);
  const e = state.fieldErrors ?? {};
  const v: Record<string, string | undefined> = state.status === "error" ? state.values ?? {} : saved ? {
    coverage: saved.coverage, description: saved.description ?? "", vendorId: saved.vendor_id ?? "",
    warrantyNumber: saved.warranty_number ?? "", startsOn: saved.starts_on, expiresOn: saved.expires_on ?? "",
    expiresAtMiles: str(saved.expires_at_miles), expiresAtHours: str(saved.expires_at_hours), notes: saved.notes ?? "",
  } : {};
  const [coverage, setCoverage] = useState(v.coverage ?? "engine");
  const p = saved ? `w-${saved.id}` : asset ? `w-${asset}` : "w";

  return (
    <form ref={formRef} action={action} className="grid gap-3" noValidate aria-label={saved ? "Edit warranty" : "Add warranty"}>
      {saved && <input type="hidden" name="id" value={saved.id} />}
      {asset && <input type="hidden" name="asset" value={asset} />}
      <div className="grid gap-3 sm:grid-cols-2">
        {assets && (
          <FormField id={`${p}-asset`} label="Truck or trailer" errors={e.asset}>
            <NativeSelect id={`${p}-asset`} name="asset" defaultValue={v.asset ?? ""} className="w-full">
              <NativeSelectOption value="">Choose…</NativeSelectOption>
              {assets.map((a) => <NativeSelectOption key={a.value} value={a.value}>{a.label}</NativeSelectOption>)}
            </NativeSelect>
          </FormField>
        )}
        <FormField id={`${p}-coverage`} label="Covers" errors={e.coverage}>
          <NativeSelect id={`${p}-coverage`} name="coverage" value={coverage} onChange={(ev) => setCoverage(ev.target.value)} className="w-full">
            {WARRANTY_COVERAGES.map((c) => <NativeSelectOption key={c} value={c}>{WARRANTY_COVERAGE_LABELS[c]}</NativeSelectOption>)}
          </NativeSelect>
        </FormField>
        <FormField id={`${p}-description`} name="description" label="What exactly (optional)" placeholder="e.g. Extended engine coverage"
          defaultValue={v.description} errors={e.description} />
        <FormField id={`${p}-number`} name="warrantyNumber" label="Warranty # (optional)" defaultValue={v.warrantyNumber}
          errors={e.warrantyNumber} />
        <FormField id={`${p}-starts`} name="startsOn" label="Starts" type="date" defaultValue={v.startsOn ?? today} errors={e.startsOn} />
        <FormField id={`${p}-expires`} name="expiresOn" label="Ends on (date)" type="date" defaultValue={v.expiresOn} errors={e.expiresOn}
          hint="Give the date, the mileage or both: whichever comes first." />
        <FormField id={`${p}-miles`} name="expiresAtMiles" label="Ends at (miles)" inputMode="decimal" placeholder="e.g. 500000"
          defaultValue={v.expiresAtMiles} errors={e.expiresAtMiles} />
        {coverage === "reefer_unit" && (
          <FormField id={`${p}-hours`} name="expiresAtHours" label="Ends at (reefer hours)" inputMode="decimal"
            defaultValue={v.expiresAtHours} errors={e.expiresAtHours} />
        )}
      </div>
      <VendorPicker vendors={vendors} defaultValue={v.vendorId || undefined} errors={e.vendorId} canAdd={canAddVendor} />
      <FormField id={`${p}-notes`} label="Notes (optional)" errors={e.notes}>
        <Textarea id={`${p}-notes`} name="notes" rows={2} maxLength={1000} defaultValue={v.notes} />
      </FormField>
      <div className="flex items-center justify-between gap-2">
        <Message state={state} fields />
        <SubmitButton size="sm" variant={saved ? "outline" : "default"} pendingLabel="Saving…">
          {saved ? "Save warranty" : "Add warranty"}
        </SubmitButton>
      </div>
    </form>
  );
}

export function VoidWarrantyForm({ id }: { id: string }) {
  const [state, action] = useActionState(voidWarranty, initialActionState);
  const e = state.fieldErrors ?? {};
  return (
    <form action={action} className="grid gap-2" noValidate aria-label="Void warranty">
      <input type="hidden" name="id" value={id} />
      <FormField id={`void-${id}-reason`} name="reason" label="Why is it voided?" errors={e.reason} />
      <div className="flex items-center justify-between gap-2">
        <Message state={state} fields />
        <SubmitButton size="sm" variant="outline" pendingLabel="Voiding…">Void warranty</SubmitButton>
      </div>
    </form>
  );
}
