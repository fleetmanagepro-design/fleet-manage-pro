"use client";

import { Plus } from "lucide-react";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { US_STATES } from "@/lib/us";
import { createVendor } from "../actions";

type VendorOption = { id: string; name: string };

/**
 * Vendor select (name `vendorId`) with "+ Add vendor": a missing vendor is added on the spot and selected,
 * without leaving the work order form (decision of 11/30/2026).
 */
export function VendorPicker({ vendors, defaultValue, disabled, errors, canAdd }: {
  vendors: VendorOption[]; defaultValue?: string; disabled?: boolean; errors?: string[]; canAdd: boolean;
}) {
  const [options, setOptions] = useState(vendors);
  const [value, setValue] = useState(defaultValue ?? "");
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState({ name: "", phone: "", city: "", state: "" });
  const [problems, setProblems] = useState<Record<string, string[] | undefined>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const save = () =>
    start(async () => {
      const res = await createVendor(draft);
      if (!res.ok) {
        setProblems(res.fieldErrors ?? {});
        setMessage(res.message);
        return;
      }
      setOptions((o) => [...o, res.vendor].sort((a, b) => a.name.localeCompare(b.name)));
      setValue(res.vendor.id);
      setAdding(false);
      setDraft({ name: "", phone: "", city: "", state: "" });
      setProblems({});
      setMessage(null);
    });

  return (
    <div className="grid gap-1.5">
      <Label htmlFor="vendorId">Vendor</Label>
      <div className="flex gap-2">
        <NativeSelect id="vendorId" name="vendorId" value={disabled ? "" : value} onChange={(e) => setValue(e.target.value)}
          disabled={disabled} className="w-full" aria-invalid={errors ? true : undefined}>
          <NativeSelectOption value="">{disabled ? "Done in house" : "Choose a vendor"}</NativeSelectOption>
          {options.map((v) => <NativeSelectOption key={v.id} value={v.id}>{v.name}</NativeSelectOption>)}
        </NativeSelect>
        {canAdd && !disabled && (
          <Button type="button" variant="outline" onClick={() => setAdding((a) => !a)} aria-expanded={adding}>
            <Plus aria-hidden /> Add vendor
          </Button>
        )}
      </div>
      {errors?.[0] && <p className="text-xs text-destructive">{errors[0]}</p>}

      {adding && (
        <div role="group" aria-label="New vendor" className="mt-1 grid gap-3 rounded-lg border bg-muted/40 p-3 sm:grid-cols-2">
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="newVendorName">Vendor name</Label>
            <Input id="newVendorName" value={draft.name} autoFocus onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); save(); } }}
              aria-invalid={problems.name ? true : undefined} />
            {problems.name?.[0] && <p className="text-xs text-destructive">{problems.name[0]}</p>}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="newVendorPhone">Phone (optional)</Label>
            <Input id="newVendorPhone" value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} />
          </div>
          <div className="grid grid-cols-[1fr_6rem] gap-2">
            <div className="grid gap-1.5">
              <Label htmlFor="newVendorCity">City (optional)</Label>
              <Input id="newVendorCity" value={draft.city} onChange={(e) => setDraft({ ...draft, city: e.target.value })} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="newVendorState">State</Label>
              <NativeSelect id="newVendorState" value={draft.state} onChange={(e) => setDraft({ ...draft, state: e.target.value })} className="w-full">
                <NativeSelectOption value="">—</NativeSelectOption>
                {US_STATES.map(([code]) => <NativeSelectOption key={code} value={code}>{code}</NativeSelectOption>)}
              </NativeSelect>
            </div>
          </div>
          {message && !problems.name && <p role="alert" className="text-xs text-destructive sm:col-span-2">{message}</p>}
          <div className="flex gap-2 sm:col-span-2">
            <Button type="button" size="sm" onClick={save} disabled={pending}>{pending ? "Saving…" : "Save vendor"}</Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setAdding(false)}>Cancel</Button>
          </div>
        </div>
      )}
    </div>
  );
}
