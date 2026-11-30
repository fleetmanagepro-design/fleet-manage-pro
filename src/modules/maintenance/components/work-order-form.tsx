"use client";

import { useActionState, useState } from "react";
import { FormField } from "@/components/form-field";
import { FormMessage } from "@/components/form-message";
import { SubmitButton } from "@/components/submit-button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { initialActionState } from "@/lib/action-state";
import { createWorkOrder, updateWorkOrder } from "../actions";
import { WORK_ORDER_TYPES, WORK_ORDER_TYPE_LABELS } from "../labels";
import { VendorPicker } from "./vendor-picker";

type Saved = {
  id: string; wo_type: string; opened_on: string; odometer_at_service: number | null; vendor_id: string | null;
  in_house: boolean; description: string; notes: string | null;
};

/** Open a work order (`assets` given) or edit an open one (`saved` given). */
export function WorkOrderForm({ assets, defaultAsset, vendors, today, saved, canAddVendor }: {
  assets?: { value: string; label: string }[];
  defaultAsset?: string;
  vendors: { id: string; name: string }[];
  today: string;
  saved?: Saved;
  canAddVendor: boolean;
}) {
  const [state, action] = useActionState(saved ? updateWorkOrder : createWorkOrder, initialActionState);
  const v = state.values;
  const e = state.fieldErrors ?? {};
  const [inHouse, setInHouse] = useState(v ? v.inHouse === "on" : (saved?.in_house ?? false));

  return (
    <form action={action} className="grid gap-4" noValidate>
      <FormMessage state={state} />
      {saved && <input type="hidden" name="id" value={saved.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        {assets && (
          <FormField id="asset" label="Truck or trailer" errors={e.asset}>
            <NativeSelect id="asset" name="asset" defaultValue={v?.asset ?? defaultAsset ?? ""} className="w-full"
              aria-invalid={e.asset ? true : undefined}>
              <NativeSelectOption value="">Choose…</NativeSelectOption>
              {assets.map((a) => <NativeSelectOption key={a.value} value={a.value}>{a.label}</NativeSelectOption>)}
            </NativeSelect>
          </FormField>
        )}
        <FormField id="woType" label="Type" errors={e.woType}>
          <NativeSelect id="woType" name="woType" defaultValue={v?.woType ?? saved?.wo_type ?? "repair"} className="w-full">
            {WORK_ORDER_TYPES.map((t) => <NativeSelectOption key={t} value={t}>{WORK_ORDER_TYPE_LABELS[t]}</NativeSelectOption>)}
          </NativeSelect>
        </FormField>
        <FormField id="openedOn" label="Opened" type="date" max={today} errors={e.openedOn}
          defaultValue={v?.openedOn ?? saved?.opened_on ?? today} />
        <FormField id="odometer" label="Odometer / hubodometer (mi, optional)" inputMode="decimal" errors={e.odometer}
          defaultValue={v?.odometer ?? (saved?.odometer_at_service != null ? String(saved.odometer_at_service) : "")} />
      </div>

      <div className="grid gap-2">
        <VendorPicker vendors={vendors} defaultValue={v?.vendorId ?? saved?.vendor_id ?? undefined} disabled={inHouse}
          errors={e.vendorId} canAdd={canAddVendor} />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="inHouse" checked={inHouse} onChange={(ev) => setInHouse(ev.target.checked)} className="size-4 accent-primary" />
          Done in house (our own mechanic)
        </label>
      </div>

      <FormField id="description" label="Work to do" errors={e.description}>
        <Textarea id="description" name="description" rows={3} maxLength={2000} required
          defaultValue={v?.description ?? saved?.description ?? ""} aria-invalid={e.description ? true : undefined} />
      </FormField>
      <FormField id="notes" label="Notes (optional)" errors={e.notes}>
        <Textarea id="notes" name="notes" rows={2} maxLength={2000} defaultValue={v?.notes ?? saved?.notes ?? ""} />
      </FormField>
      <div>
        <SubmitButton pendingLabel="Saving…">{saved ? "Save work order" : "Open work order"}</SubmitButton>
      </div>
    </form>
  );
}
