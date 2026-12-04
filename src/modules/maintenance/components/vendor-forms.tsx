"use client";

import { useActionState } from "react";
import { FormField } from "@/components/form-field";
import { SubmitButton } from "@/components/submit-button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { initialActionState } from "@/lib/action-state";
import { US_STATES } from "@/lib/us";
import { saveVendor, setVendorArchived } from "../actions";
import type { Vendor } from "../queries";

/** Add a vendor, or edit one (`vendor` given). */
export function VendorForm({ vendor }: { vendor?: Vendor }) {
  const [state, action] = useActionState(saveVendor, initialActionState);
  const e = state.fieldErrors ?? {};
  const v = state.status === "error" ? state.values ?? {} : {
    name: vendor?.name ?? "", phone: vendor?.phone ?? "", email: vendor?.email ?? "", city: vendor?.city ?? "",
    state: vendor?.state ?? "", notes: vendor?.notes ?? "",
  };
  const p = vendor ? `vendor-${vendor.id}` : "vendor-new";
  return (
    <form action={action} className="grid gap-3" noValidate aria-label={vendor ? `Edit ${vendor.name}` : "Add vendor"}>
      {vendor && <input type="hidden" name="id" value={vendor.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField id={`${p}-name`} name="name" label="Name" defaultValue={v.name} errors={e.name} />
        <FormField id={`${p}-phone`} name="phone" label="Phone (optional)" type="tel" defaultValue={v.phone} errors={e.phone} />
      </div>
      <div className="grid gap-3 sm:grid-cols-[1fr_1fr_6rem]">
        <FormField id={`${p}-email`} name="email" label="Email (optional)" type="email" defaultValue={v.email} errors={e.email} />
        <FormField id={`${p}-city`} name="city" label="City (optional)" defaultValue={v.city} errors={e.city} />
        <FormField id={`${p}-state`} label="State" errors={e.state}>
          <NativeSelect id={`${p}-state`} name="state" defaultValue={v.state ?? ""} className="w-full">
            <NativeSelectOption value="">—</NativeSelectOption>
            {US_STATES.map(([c]) => <NativeSelectOption key={c} value={c}>{c}</NativeSelectOption>)}
          </NativeSelect>
        </FormField>
      </div>
      <FormField id={`${p}-notes`} name="notes" label="Notes (optional)" defaultValue={v.notes} errors={e.notes} />
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs">
          {state.status === "error" && !Object.keys(e).length && <span role="alert" className="text-destructive">{state.message}</span>}
          {state.status === "success" && <span role="status" className="text-muted-foreground">{state.message}</span>}
        </span>
        <SubmitButton size="sm" pendingLabel="Saving…">{vendor ? "Save" : "Add vendor"}</SubmitButton>
      </div>
    </form>
  );
}

export function VendorArchiveButton({ id, name, archived }: { id: string; name: string; archived: boolean }) {
  const [state, action] = useActionState(setVendorArchived, initialActionState);
  return (
    <form action={action} className="inline">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="archive" value={archived ? "0" : "1"} />
      <SubmitButton size="sm" variant="ghost" pendingLabel="…" aria-label={`${archived ? "Restore" : "Archive"} ${name}`}>
        {archived ? "Restore" : "Archive"}
      </SubmitButton>
      {state.status === "error" && <span role="alert" className="text-xs text-destructive">{state.message}</span>}
    </form>
  );
}
