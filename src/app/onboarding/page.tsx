import Link from "next/link";
import { Suspense } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { isPlatformAdmin, requireUser } from "@/lib/auth";
import { signOut } from "@/modules/accounts/actions";
import { CreateOrganizationForm } from "@/modules/accounts/components/create-organization-form";

export const metadata = { title: "Create organization · Fleet Manage Pro" };

export default function OnboardingPage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-4 py-10">
      <p className="text-lg font-semibold tracking-tight">Fleet Manage Pro</p>
      <Card className="w-full max-w-lg">
        <Suspense>
          <Onboarding />
        </Suspense>
      </Card>
    </main>
  );
}

/** Only platform administrators open companies (0018a); everyone else joins one by invitation. */
async function Onboarding() {
  const [ctx, canOpen] = await Promise.all([requireUser(), isPlatformAdmin()]);
  const back = ctx.active && (
    <Link href="/dashboard" className="text-center text-sm text-muted-foreground hover:underline">
      Back to {ctx.active.organizationName}
    </Link>
  );

  if (!canOpen) {
    return (
      <>
        {ctx.active ? (
          <CardHeader>
            <CardTitle>New companies are opened by Fleet Manage Pro</CardTitle>
            <CardDescription>To join another company, ask its owner or admin to invite {ctx.user.email}.</CardDescription>
          </CardHeader>
        ) : (
          <CardHeader>
            <CardTitle>You need an invitation</CardTitle>
            <CardDescription>
              You&apos;re signed in as {ctx.user.email}, but this account isn&apos;t part of a company yet. Ask your
              company&apos;s owner or admin to invite this email, then open the link in the invitation.
            </CardDescription>
          </CardHeader>
        )}
        <CardContent className="grid gap-4">
          {back}
          <form action={signOut} className="text-center">
            <button type="submit" className="text-sm text-muted-foreground hover:underline">Sign out</button>
          </form>
        </CardContent>
      </>
    );
  }

  return (
    <>
      <CardHeader>
        <CardTitle>Set up a company</CardTitle>
        <CardDescription>
          You&apos;ll be its owner. Invite the company&apos;s owner from Members, then leave the company once they have
          joined.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <CreateOrganizationForm />
        {back}
      </CardContent>
    </>
  );
}
