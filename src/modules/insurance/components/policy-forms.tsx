"use client";

import { useActionState, useEffect, useRef } from "react";
import { FormField } from "@/components/form-field";
import { SubmitButton } from "@/components/submit-button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { type ActionState, initialActionState } from "@/lib/action-state";
import { formatCents } from "@/lib/money";
import { addPolicyUnits, createPolicy, removePolicyUnit, updatePolicy, voidPolicy } from "../actions";
import { POLICY_COVERAGES, POLICY_COVERAGE_LABELS, PREMIUM_PERIOD_LABELS, PREMIUM_PERIODS } from "../policies";

function Message({ state, fields }: { state: ActionState; fields?: boolean }) {
  if (state.status === "error" && !(fields && Object.keys(state.fieldErrors ?? {}).length)) {
    return <p role="alert" className="text-xs text-destructive">{state.message}</p>;
  }
  if (state.status === "success") return <p role="status" className="text-xs text-muted-foreground">{state.message}</p>;
  return null;
}

type Saved = {
  id: string; coverage: string; description: string | null; insurer: string; policy_number: string;
  agent_name: string | null; agent_phone: string | null; agent_email: string | null; starts_on: string; expires_on: string;
  limit_cents: number | null; deductible_cents: number | null; premium_cents: number | null; premium_period: string | null;
  notes: string | null;
};

const money = (c: number | null) => (c === null ? "" : formatCents(c).replace("$", ""));

/** Add a policy, or edit one (`saved`). */
export function PolicyForm({ saved, today }: { saved?: Saved; today: string }) {
  const [state, action] = useActionState(saved ? updatePolicy : createPolicy, initialActionState);
  const e = state.fieldErrors ?? {};
  const v: Record<string, string | undefined> = state.status === "error" ? state.values ?? {} : saved ? {
    coverage: saved.coverage, description: saved.description ?? "", insurer: saved.insurer, policyNumber: saved.policy_number,
    agentName: saved.agent_name ?? "", agentPhone: saved.agent_phone ?? "", agentEmail: saved.agent_email ?? "",
    startsOn: saved.starts_on, expiresOn: saved.expires_on, limitCents: money(saved.limit_cents),
    deductibleCents: money(saved.deductible_cents), premiumCents: money(saved.premium_cents),
    premiumPeriod: saved.premium_period ?? "", notes: saved.notes ?? "",
  } : {};
  const p = saved ? `p-${saved.id}` : "p";

  return (
    <form action={action} className="grid gap-3" noValidate aria-label={saved ? "Edit policy" : "Add policy"}>
      {saved && <input type="hidden" name="id" value={saved.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField id={`${p}-coverage`} label="Coverage" errors={e.coverage}>
          <NativeSelect id={`${p}-coverage`} name="coverage" defaultValue={v.coverage ?? "auto_liability"} className="w-full">
            {POLICY_COVERAGES.map((c) => <NativeSelectOption key={c} value={c}>{POLICY_COVERAGE_LABELS[c]}</NativeSelectOption>)}
          </NativeSelect>
        </FormField>
        <FormField id={`${p}-description`} name="description" label="Description (optional)" placeholder="e.g. Primary, stated value"
          defaultValue={v.description} errors={e.description} />
        <FormField id={`${p}-insurer`} name="insurer" label="Insurance company" required defaultValue={v.insurer} errors={e.insurer} />
        <FormField id={`${p}-number`} name="policyNumber" label="Policy #" required defaultValue={v.policyNumber} errors={e.policyNumber} />
        <FormField id={`${p}-starts`} name="startsOn" label="Effective" type="date" defaultValue={v.startsOn ?? today} errors={e.startsOn} />
        <FormField id={`${p}-expires`} name="expiresOn" label="Expires" type="date" defaultValue={v.expiresOn} errors={e.expiresOn} />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <FormField id={`${p}-limit`} name="limitCents" label="Limit (USD, optional)" inputMode="decimal" placeholder="1,000,000.00"
          defaultValue={v.limitCents} errors={e.limitCents} />
        <FormField id={`${p}-deductible`} name="deductibleCents" label="Deductible (USD, optional)" inputMode="decimal"
          placeholder="2,500.00" defaultValue={v.deductibleCents} errors={e.deductibleCents} />
        <div className="grid grid-cols-[1fr_7.5rem] items-start gap-2">
          <FormField id={`${p}-premium`} name="premiumCents" label="Premium (optional)" inputMode="decimal"
            defaultValue={v.premiumCents} errors={e.premiumCents} />
          <FormField id={`${p}-period`} label="Billed" errors={e.premiumPeriod}>
            <NativeSelect id={`${p}-period`} name="premiumPeriod" defaultValue={v.premiumPeriod ?? "monthly"} className="w-full">
              {PREMIUM_PERIODS.map((x) => <NativeSelectOption key={x} value={x}>{PREMIUM_PERIOD_LABELS[x]}</NativeSelectOption>)}
            </NativeSelect>
          </FormField>
        </div>
      </div>
      <fieldset className="grid gap-3 sm:grid-cols-3">
        <legend className="mb-1 text-sm font-medium">Agent (optional)</legend>
        <FormField id={`${p}-agent`} name="agentName" label="Name" defaultValue={v.agentName} errors={e.agentName} />
        <FormField id={`${p}-agent-phone`} name="agentPhone" label="Phone" type="tel" defaultValue={v.agentPhone} errors={e.agentPhone} />
        <FormField id={`${p}-agent-email`} name="agentEmail" label="Email" type="email" defaultValue={v.agentEmail} errors={e.agentEmail} />
      </fieldset>
      <FormField id={`${p}-notes`} label="Notes (optional)" errors={e.notes}>
        <Textarea id={`${p}-notes`} name="notes" rows={2} maxLength={1000} defaultValue={v.notes} />
      </FormField>
      <div className="flex items-center justify-between gap-2">
        <Message state={state} fields />
        <SubmitButton size="sm" variant={saved ? "outline" : "default"} pendingLabel="Saving…">
          {saved ? "Save policy" : "Add policy"}
        </SubmitButton>
      </div>
    </form>
  );
}

export function VoidPolicyForm({ id }: { id: string }) {
  const [state, action] = useActionState(voidPolicy, initialActionState);
  const e = state.fieldErrors ?? {};
  return (
    <form action={action} className="grid gap-2" noValidate aria-label="Void policy">
      <input type="hidden" name="id" value={id} />
      <FormField id={`void-${id}-reason`} name="reason" label="Why is it voided?" errors={e.reason} />
      <div className="flex items-center justify-between gap-2">
        <Message state={state} fields />
        <SubmitButton size="sm" variant="outline" pendingLabel="Voiding…">Void policy</SubmitButton>
      </div>
    </form>
  );
}

/** Check the trucks and trailers to put on the policy. */
export function AddUnitsForm({ policyId, units, today }: {
  policyId: string; units: { value: string; label: string }[]; today: string;
}) {
  const [state, action] = useActionState(addPolicyUnits, initialActionState);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.status === "success") formRef.current?.reset();
  }, [state]);
  const e = state.fieldErrors ?? {};
  const trucks = units.filter((u) => u.value.startsWith("truck:"));
  const trailers = units.filter((u) => u.value.startsWith("trailer:"));
  const group = (title: string, list: typeof units) => list.length > 0 && (
    <fieldset className="grid gap-1">
      <legend className="mb-1 flex items-center gap-3 text-sm font-medium">
        {title}
        <button type="button" className="text-xs font-normal text-primary hover:underline"
          onClick={(ev) => ev.currentTarget.closest("fieldset")?.querySelectorAll<HTMLInputElement>("input[type=checkbox]").forEach((c) => { c.checked = true; })}>
          Select all
        </button>
      </legend>
      <div className="grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-4">
        {list.map((u) => (
          <label key={u.value} className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="units" value={u.value} className="size-4" /> {u.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
  if (units.length === 0) return <p className="text-sm text-muted-foreground">Every truck and trailer is already on this policy.</p>;
  return (
    <form ref={formRef} action={action} className="grid gap-3" noValidate aria-label="Add units to policy">
      <input type="hidden" name="policyId" value={policyId} />
      {group("Trucks", trucks)}
      {group("Trailers", trailers)}
      {e.units && <p className="text-xs text-destructive">{e.units[0]}</p>}
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="w-44">
          <FormField id={`add-${policyId}-date`} name="addedOn" label="Added on" type="date" defaultValue={today} errors={e.addedOn} />
        </div>
        <div className="flex items-center gap-2">
          <Message state={state} fields />
          <SubmitButton size="sm" pendingLabel="Adding…">Add to policy</SubmitButton>
        </div>
      </div>
    </form>
  );
}

/** Take one unit off (it stays listed as history). */
export function RemoveUnitForm({ id, label, today }: { id: string; label: string; today: string }) {
  const [state, action] = useActionState(removePolicyUnit, initialActionState);
  const e = state.fieldErrors ?? {};
  return (
    <form action={action} className="flex flex-wrap items-center justify-end gap-2" noValidate aria-label={`Take ${label} off the policy`}>
      <input type="hidden" name="id" value={id} />
      <input type="date" name="removedOn" defaultValue={today} aria-label={`Date ${label} comes off`}
        className="h-7 rounded-md border bg-transparent px-2 text-xs" />
      <SubmitButton size="sm" variant="outline" pendingLabel="…">Take off</SubmitButton>
      {(e.removedOn || state.status === "error") && (
        <p role="alert" className="w-full text-right text-xs text-destructive">{e.removedOn?.[0] ?? state.message}</p>
      )}
    </form>
  );
}
