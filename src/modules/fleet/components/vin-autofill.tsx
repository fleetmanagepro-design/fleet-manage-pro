"use client";

import { type ChangeEvent, type RefObject, useRef, useState, useTransition } from "react";
import { isValidVinFormat, normalizeVin } from "@/lib/vin";
import { decodeVin } from "../actions";
import { describeSuggestion, fieldsToFill } from "../vin-decode";

type Status =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "filled"; text: string }
  | { kind: "nothing"; text: string }
  | { kind: "warning"; text: string };

type Field = HTMLInputElement | HTMLSelectElement;

/**
 * Fills year/make/model (and trailer type/length) from the VIN once 17 valid characters
 * are in. Values the user typed are never overwritten; everything stays editable.
 */
export function useVinAutofill(
  formRef: RefObject<HTMLFormElement | null>,
  form: "truck" | "trailer",
  defaults: Record<string, string> = {},
  onFilled?: (values: Record<string, string>) => void,
) {
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [, startTransition] = useTransition();
  const autoFilled = useRef<Record<string, string>>({ ...defaults });
  const lastVin = useRef("");

  function field(name: string): Field | null {
    const el = formRef.current?.elements.namedItem(name);
    return el instanceof HTMLInputElement || el instanceof HTMLSelectElement ? el : null;
  }

  function onVinChange(ev: ChangeEvent<HTMLInputElement>) {
    const vin = normalizeVin(ev.target.value);
    if (!isValidVinFormat(vin)) {
      lastVin.current = "";
      setStatus({ kind: "idle" });
      return;
    }
    if (vin === lastVin.current) return;
    lastVin.current = vin;
    setStatus({ kind: "loading" });
    startTransition(async () => {
      const result = await decodeVin(vin);
      if (lastVin.current !== vin) return; // the VIN changed while we waited
      if (!result.ok) {
        setStatus({
          kind: "nothing",
          text:
            result.reason === "not_found"
              ? "No details found for this VIN. Fill them in by hand."
              : "Couldn't look up this VIN right now. Fill the details in by hand.",
        });
        return;
      }
      const s = result.suggestion;
      const summary = describeSuggestion(s);
      if (s.kind !== "other" && s.kind !== form) {
        // Wrong kind of vehicle: most likely a typo or the other unit's VIN, so fill nothing.
        setStatus({ kind: "warning", text: `This VIN looks like a ${s.kind}${summary ? ` (${summary})` : ""}. Check the number.` });
        return;
      }
      const current: Record<string, string> = {};
      for (const name of ["year", "make", "model", "trailerType", "lengthFt"]) current[name] = field(name)?.value ?? "";
      const fill = fieldsToFill(form, s, current, autoFilled.current);
      for (const [name, value] of Object.entries(fill)) {
        const el = field(name);
        if (el) el.value = value;
      }
      autoFilled.current = { ...autoFilled.current, ...fill };
      onFilled?.(fill);
      setStatus({
        kind: "filled",
        text:
          Object.keys(fill).length > 0
            ? `Filled in from VIN: ${summary}. Check and correct if needed.`
            : `VIN: ${summary}. Your entries were kept.`,
      });
    });
  }

  const message = (
    <p
      data-testid="vin-status"
      aria-live="polite"
      className={status.kind === "warning" ? "text-xs text-amber-700 dark:text-amber-400" : "text-xs text-muted-foreground"}
    >
      {status.kind === "idle" ? null : status.kind === "loading" ? "Looking up VIN…" : status.text}
    </p>
  );

  return { onVinChange, message };
}
