"use client";

import { useActionState, useState, useTransition } from "react";
import { FormField } from "@/components/form-field";
import { FormMessage } from "@/components/form-message";
import { SubmitButton } from "@/components/submit-button";
import { Button } from "@/components/ui/button";
import { initialActionState } from "@/lib/action-state";
import { type MfaEnrollment, startMfaEnrollment, verifyMfa } from "../mfa-actions";

/** The 6-digit code: the second step of signing in, or (with `factorId`) the last step of the setup. */
export function MfaVerifyForm({ next, factorId }: { next: string; factorId?: string }) {
  const [state, action] = useActionState(verifyMfa, initialActionState);
  return (
    <form action={action} className="grid gap-4" noValidate aria-label="Authenticator code">
      <FormMessage state={state} />
      <input type="hidden" name="next" value={next} />
      {factorId && <input type="hidden" name="factorId" value={factorId} />}
      <FormField id="code" label="6-digit code" inputMode="numeric" autoComplete="one-time-code" maxLength={7}
        autoFocus errors={state.fieldErrors?.code} />
      <SubmitButton className="w-full" pendingLabel="Checking…">{factorId ? "Turn on two-step sign-in" : "Continue"}</SubmitButton>
    </form>
  );
}

/** Set up the authenticator app: scan the QR code (or type the key), then enter the code it shows. */
export function MfaEnroll({ next }: { next: string }) {
  const [enrollment, setEnrollment] = useState<MfaEnrollment | null>(null);
  const [pending, start] = useTransition();
  const begin = () => start(async () => setEnrollment(await startMfaEnrollment()));

  if (!enrollment?.ok) {
    return (
      <div className="grid gap-3">
        {enrollment && <p role="alert" className="text-sm text-destructive">{enrollment.message}</p>}
        <Button type="button" onClick={begin} disabled={pending} className="w-full">
          {pending ? "Preparing…" : "Set up authenticator app"}
        </Button>
      </div>
    );
  }
  const qr = enrollment.qrCode.startsWith("data:") ? enrollment.qrCode : `data:image/svg+xml;utf-8,${enrollment.qrCode}`;
  return (
    <div className="grid gap-4">
      <ol className="grid list-decimal gap-1 pl-5 text-sm">
        <li>Open your authenticator app and add an account.</li>
        <li>Scan this QR code, or type the key below.</li>
        <li>Enter the 6-digit code the app shows.</li>
      </ol>
      {/* A data: URL with the QR code SVG from Supabase Auth; next/image doesn't apply. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={qr} alt="QR code for your authenticator app" width={180} height={180} className="mx-auto rounded-md bg-white p-2" />
      <div className="grid gap-1 text-sm">
        <span className="text-muted-foreground">Key (if you can&apos;t scan)</span>
        <code data-testid="mfa-secret" className="rounded-md bg-muted px-2 py-1 font-mono text-sm break-all select-all">{enrollment.secret}</code>
      </div>
      <MfaVerifyForm next={next} factorId={enrollment.factorId} />
    </div>
  );
}
