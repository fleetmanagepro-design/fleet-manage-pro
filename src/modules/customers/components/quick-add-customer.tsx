"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { quickAddCustomer } from "../actions";
import { CUSTOMER_TYPES, CUSTOMER_TYPE_LABELS } from "../labels";

type Customer = { id: string; label: string };
const EMPTY = { name: "", customerType: "broker", mcNumber: "", billingEmail: "", phone: "" };

/**
 * "New customer" inside the load form. Its fields have no `name`, so they never go out with the load, and Enter adds
 * the customer instead of saving the load. A nested <form> isn't allowed inside the load form.
 */
export function QuickAddCustomer({ onAdded }: { onAdded: (c: Customer) => void }) {
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const set = (k: keyof typeof EMPTY) => (ev: { target: { value: string } }) => setValues((v) => ({ ...v, [k]: ev.target.value }));

  const add = () =>
    startTransition(async () => {
      const r = await quickAddCustomer(values);
      if (!r.ok) {
        setErrors(r.fieldErrors ?? {});
        setMessage(r.message);
        return;
      }
      onAdded(r.customer);
      setValues(EMPTY);
      setErrors({});
      setMessage(null);
      setOpen(false);
    });
  const onEnter = (ev: React.KeyboardEvent) => {
    if (ev.key === "Enter") {
      ev.preventDefault();
      add();
    }
  };

  if (!open) {
    return (
      <Button type="button" variant="link" size="sm" className="h-auto justify-self-start px-0" onClick={() => setOpen(true)}>
        + New customer
      </Button>
    );
  }
  const field = (k: keyof typeof EMPTY, label: string, props: React.ComponentProps<typeof Input> = {}) => (
    <div className="grid gap-1">
      <Label htmlFor={`new-customer-${k}`}>{label}</Label>
      <Input id={`new-customer-${k}`} value={values[k]} onChange={set(k)} onKeyDown={onEnter}
        aria-invalid={errors[k] ? true : undefined} {...props} />
      {errors[k]?.[0] && <p className="text-xs text-destructive">{errors[k]?.[0]}</p>}
    </div>
  );
  return (
    <div role="group" aria-label="New customer" className="grid gap-3 rounded-lg border bg-muted/40 p-3">
      <div className="text-sm font-medium">New customer</div>
      <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
        {field("name", "Customer name", { autoFocus: true })}
        <div className="grid gap-1">
          <Label htmlFor="new-customer-customerType">Type</Label>
          <NativeSelect id="new-customer-customerType" value={values.customerType} onChange={set("customerType")} className="w-full">
            {CUSTOMER_TYPES.map((t) => <NativeSelectOption key={t} value={t}>{CUSTOMER_TYPE_LABELS[t]}</NativeSelectOption>)}
          </NativeSelect>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {field("mcNumber", "MC number (optional)", { inputMode: "numeric" })}
        {field("billingEmail", "Billing email (optional)", { type: "email" })}
        {field("phone", "Phone (optional)", { type: "tel" })}
      </div>
      <p className="text-xs text-muted-foreground">Active, with 30-day payment terms. Add the rest later on the customer&apos;s page.</p>
      {message && <p role="alert" className="text-sm text-destructive">{message}</p>}
      <div className="flex gap-2">
        <Button type="button" size="sm" onClick={add} disabled={pending}>{pending ? "Adding…" : "Add customer"}</Button>
        <Button type="button" size="sm" variant="ghost" disabled={pending}
          onClick={() => { setOpen(false); setErrors({}); setMessage(null); }}>Cancel</Button>
      </div>
    </div>
  );
}
