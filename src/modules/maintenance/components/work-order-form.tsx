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
import type { WarrantyOption } from "../warranty-queries";

type Saved = {
  id: string; wo_type: string; opened_on: string; odometer_at_service: number | null; vendor_id: string | null;
  in_house: boolean; description: string; notes: string | null; pm_schedule_id: string | null; asset_type: string;
  truck_id: string | null; trailer_id: string | null; warranty_id: string | null; warranty_claim_number: string | null;
};

type PmOption = { id: string; name: string };

/** Open a work order (`assets` given) or edit an open one (`saved` given). */
export function WorkOrderForm({ assets, defaultAsset, defaultPm, pmByAsset, warrantiesByAsset, vendors, today, saved, canAddVendor, issue }: {
  assets?: { value: string; label: string }[];
  defaultAsset?: string;
  /** The issue this work order fixes (from "Create work order" on an issue): linked once saved. */
  issue?: { id: string; number: string; description: string };
  /** A PM service to link (from "Open work order" on the PM schedule). */
  defaultPm?: string;
  /** PM services of each asset, keyed like the asset picker ("truck:<id>"). */
  pmByAsset: Record<string, PmOption[]>;
  /** Warranties of each asset (not voided), keyed like the asset picker: warns before paying for a covered repair. */
  warrantiesByAsset: Record<string, WarrantyOption[]>;
  vendors: { id: string; name: string }[];
  today: string;
  saved?: Saved;
  canAddVendor: boolean;
}) {
  const [state, action] = useActionState(saved ? updateWorkOrder : createWorkOrder, initialActionState);
  const v = state.values;
  const e = state.fieldErrors ?? {};
  const [inHouse, setInHouse] = useState(v ? v.inHouse === "on" : (saved?.in_house ?? false));
  const savedAsset = saved ? `${saved.asset_type}:${saved.truck_id ?? saved.trailer_id}` : undefined;
  const [asset, setAsset] = useState(v?.asset ?? defaultAsset ?? savedAsset ?? "");
  const [woType, setWoType] = useState(v?.woType ?? saved?.wo_type ?? (defaultPm ? "preventive" : "repair"));
  const pmOptions = pmByAsset[asset] ?? [];
  const warranties = warrantiesByAsset[asset] ?? [];
  const covering = warranties.filter((w) => w.covers);
  const [warrantyId, setWarrantyId] = useState(v?.warrantyId ?? saved?.warranty_id ?? "");
  const chosenWarranty = warranties.some((w) => w.id === warrantyId) ? warrantyId : "";

  return (
    <form action={action} className="grid gap-4" noValidate>
      <FormMessage state={state} />
      {saved && <input type="hidden" name="id" value={saved.id} />}
      {issue && <input type="hidden" name="issueId" value={issue.id} />}
      {issue && <p className="text-sm text-muted-foreground">Fixes {issue.number}; closing this work order resolves it.</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        {assets && (
          <FormField id="asset" label="Truck or trailer" errors={e.asset}>
            <NativeSelect id="asset" name="asset" value={asset} onChange={(ev) => setAsset(ev.target.value)} className="w-full"
              aria-invalid={e.asset ? true : undefined}>
              <NativeSelectOption value="">Choose…</NativeSelectOption>
              {assets.map((a) => <NativeSelectOption key={a.value} value={a.value}>{a.label}</NativeSelectOption>)}
            </NativeSelect>
          </FormField>
        )}
        <FormField id="woType" label="Type" errors={e.woType}>
          <NativeSelect id="woType" name="woType" value={woType} onChange={(ev) => setWoType(ev.target.value)} className="w-full">
            {WORK_ORDER_TYPES.map((t) => <NativeSelectOption key={t} value={t}>{WORK_ORDER_TYPE_LABELS[t]}</NativeSelectOption>)}
          </NativeSelect>
        </FormField>
        {woType === "preventive" && (
          <FormField id="pmScheduleId" label="PM service (optional)" errors={e.pmScheduleId}>
            <NativeSelect id="pmScheduleId" name="pmScheduleId" key={asset} className="w-full"
              defaultValue={v?.pmScheduleId ?? saved?.pm_schedule_id ?? (pmOptions.some((o) => o.id === defaultPm) ? defaultPm : "")}>
              <NativeSelectOption value="">{pmOptions.length ? "None" : "No PM services for this asset"}</NativeSelectOption>
              {pmOptions.map((o) => <NativeSelectOption key={o.id} value={o.id}>{o.name}</NativeSelectOption>)}
            </NativeSelect>
          </FormField>
        )}
        <FormField id="openedOn" label="Opened" type="date" max={today} errors={e.openedOn}
          defaultValue={v?.openedOn ?? saved?.opened_on ?? today} />
        <FormField id="odometer" label="Odometer / hubodometer (mi, optional)" inputMode="decimal" errors={e.odometer}
          defaultValue={v?.odometer ?? (saved?.odometer_at_service != null ? String(saved.odometer_at_service) : "")} />
      </div>

      {covering.length > 0 && (
        <div role="note" aria-label="Under warranty" className="rounded-lg border border-[var(--tone-amber-fg)]/25 bg-[var(--tone-amber-bg)] px-4 py-3 text-sm">
          <p className="font-medium">Under warranty: check before paying for this repair.</p>
          <ul className="mt-1 grid gap-0.5">
            {covering.map((w) => <li key={w.id}>{w.label}</li>)}
          </ul>
        </div>
      )}
      {warranties.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField id="warrantyId" label="Warranty repair" errors={e.warrantyId}>
            <NativeSelect id="warrantyId" name="warrantyId" value={chosenWarranty} onChange={(ev) => setWarrantyId(ev.target.value)}
              className="w-full">
              <NativeSelectOption value="">No, we pay</NativeSelectOption>
              {warranties.map((w) => <NativeSelectOption key={w.id} value={w.id}>{w.label}</NativeSelectOption>)}
            </NativeSelect>
          </FormField>
          {chosenWarranty && (
            <FormField id="warrantyClaimNumber" label="Claim # (optional)" errors={e.warrantyClaimNumber}
              defaultValue={v?.warrantyClaimNumber ?? saved?.warranty_claim_number ?? ""} />
          )}
        </div>
      )}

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
          defaultValue={v?.description ?? saved?.description ?? issue?.description ?? ""} aria-invalid={e.description ? true : undefined} />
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
