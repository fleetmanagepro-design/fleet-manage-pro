"use server";

import { redirect } from "next/navigation";
import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { type ActionState, errorState, validationError } from "@/lib/action-state";
import { getSessionContext } from "@/lib/auth";
import { publicEnv } from "@/lib/env";
import { safeNextPath } from "@/lib/safe-redirect";
import { createClient } from "@/lib/supabase/server";
import { mfaCodeSchema } from "./schemas";

const SITE = publicEnv.NEXT_PUBLIC_SITE_URL;
const FRIENDLY_NAME = "Authenticator app";

export type MfaEnrollment = { ok: true; factorId: string; qrCode: string; secret: string } | { ok: false; message: string };

/**
 * Start setting up the authenticator app: a QR code and the secret to type in by hand.
 * Unfinished earlier attempts are removed first (an unverified factor can't be used to sign in).
 */
export async function startMfaEnrollment(): Promise<MfaEnrollment> {
  const ctx = await getSessionContext();
  if (!ctx) redirect("/sign-in");
  if (ctx.mfa.enrolled) return { ok: false, message: "An authenticator app is already set up. Enter its code." };
  const supabase = await createClient();
  const { data: factors, error: listError } = await supabase.auth.mfa.listFactors();
  if (listError) {
    console.error("[accounts.startMfaEnrollment] listFactors", { userId: ctx.user.id, error: listError });
    return { ok: false, message: "Something went wrong. Please try again." };
  }
  for (const f of factors.all.filter((f) => f.status === "unverified")) {
    const { error } = await supabase.auth.mfa.unenroll({ factorId: f.id });
    if (error) console.error("[accounts.startMfaEnrollment] unenroll", { userId: ctx.user.id, error });
  }
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: FRIENDLY_NAME, issuer: "Fleet Manage Pro" });
  if (error) {
    console.error("[accounts.startMfaEnrollment] enroll", { userId: ctx.user.id, error });
    return { ok: false, message: "Something went wrong. Please try again." };
  }
  return { ok: true, factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret };
}

/** Check the 6-digit code: finishes the setup (factorId given) or the second step of signing in. */
export async function verifyMfa(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await getSessionContext();
  if (!ctx) redirect("/sign-in");
  const parsed = mfaCodeSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError(parsed.error, formData);
  const supabase = await createClient();

  let factorId = parsed.data.factorId;
  if (!factorId) {
    const { data, error } = await supabase.auth.mfa.listFactors();
    if (error) {
      console.error("[accounts.verifyMfa] listFactors", { userId: ctx.user.id, error });
      return errorState("Something went wrong. Please try again.");
    }
    factorId = data.totp[0]?.id;
    if (!factorId) return errorState("No authenticator app is set up yet. Reload the page to set one up.");
  }
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: parsed.data.code });
  if (error) {
    // The session ended meanwhile (e.g. signed out elsewhere): start over.
    if (isAuthSessionMissingError(error)) redirect("/sign-in");
    if (error.code !== "mfa_verification_failed") console.error("[accounts.verifyMfa] verify", { userId: ctx.user.id, error });
    return { status: "error", message: "That code didn't work. Check the time on your phone and try the newest code.",
      fieldErrors: { code: ["That code didn't work"] } };
  }
  redirect(safeNextPath(parsed.data.next, SITE));
}
