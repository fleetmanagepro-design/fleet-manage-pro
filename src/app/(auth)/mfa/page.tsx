import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { mfaPassed, requireUser } from "@/lib/auth";
import { publicEnv } from "@/lib/env";
import { safeNextPath } from "@/lib/safe-redirect";
import { signOut } from "@/modules/accounts/actions";
import { MfaEnroll, MfaVerifyForm } from "@/modules/accounts/components/mfa-forms";

export const metadata = { title: "Two-step sign-in · Fleet Manage Pro" };

export default function MfaPage({ searchParams }: PageProps<"/mfa">) {
  return (
    <Suspense>
      <Mfa searchParams={searchParams} />
    </Suspense>
  );
}

/** Owners and admins: set up the authenticator app once, then enter its code at every sign-in (0016a). */
async function Mfa({ searchParams }: Pick<PageProps<"/mfa">, "searchParams">) {
  const { mfa } = await requireUser();
  const sp = await searchParams;
  const next = safeNextPath(typeof sp.next === "string" ? sp.next : undefined, publicEnv.NEXT_PUBLIC_SITE_URL);
  if (mfaPassed(mfa)) redirect(next);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{mfa.enrolled ? "Enter your code" : "Set up two-step sign-in"}</CardTitle>
        <CardDescription>
          {mfa.enrolled
            ? "Open your authenticator app and enter the 6-digit code for Fleet Manage Pro."
            : "Owners and admins sign in with a password and a code from an authenticator app on their phone (Google Authenticator, Microsoft Authenticator, 1Password, Authy). A stolen password alone then opens nothing."}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {mfa.enrolled ? <MfaVerifyForm next={next} /> : <MfaEnroll next={next} />}
        <form action={signOut} className="border-t pt-3">
          <button type="submit" className="text-sm text-muted-foreground underline">Sign out</button>
        </form>
        {mfa.enrolled && (
          <p className="text-xs text-muted-foreground">
            Lost your phone? Contact the Fleet Manage Pro team to reset it.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
