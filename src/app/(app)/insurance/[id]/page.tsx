import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { BackLink } from "@/components/back-link";
import { requirePermission } from "@/lib/auth";
import { formatCalendarDate, formatDate, todayIn } from "@/lib/dates";
import { DetailList, PageLoading, SectionCard } from "@/modules/fleet/components/asset-page";
import { centsText, PolicyStatusPill, policyLeftText, policyTermText, premiumText } from "@/modules/insurance/components/policy-bits";
import { AddUnitsForm, PolicyForm, RemoveUnitForm, VoidPolicyForm } from "@/modules/insurance/components/policy-forms";
import { POLICY_COVERAGE_LABELS } from "@/modules/insurance/policies";
import { getPolicy, insurableUnits } from "@/modules/insurance/queries";

export const metadata = { title: "Insurance policy · Fleet Manage Pro" };

export default function PolicyPage({ params }: PageProps<"/insurance/[id]">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <PolicyDetail params={params} />
    </Suspense>
  );
}

async function PolicyDetail({ params }: Pick<PageProps<"/insurance/[id]">, "params">) {
  const { active } = await requirePermission("insurance.view");
  const today = todayIn(active.timezone);
  const id = z.uuid().safeParse((await params).id);
  const p = id.success ? await getPolicy(active.organizationId, today, id.data) : null;
  if (!p) notFound();
  const canEdit = active.permissions.has("insurance.edit") && p.status !== "voided";
  const units = canEdit ? await insurableUnits(active.organizationId) : [];
  const current = p.units.filter((u) => u.current);
  const history = p.units.filter((u) => !u.current);
  const onIt = new Set(current.map((u) => `${u.kind}:${u.assetId}`));
  const agent = [p.agent_name, p.agent_phone, p.agent_email].filter(Boolean).join(" · ");

  return (
    <div className="grid max-w-5xl gap-5">
      <div className="grid gap-1">
        <BackLink fallback="/insurance" />
        <h1 className="flex flex-wrap items-center gap-3 text-2xl font-semibold tracking-tight">
          {POLICY_COVERAGE_LABELS[p.coverage]}
          <PolicyStatusPill status={p.status} />
        </h1>
        <p className="text-sm text-muted-foreground">
          {p.insurer} · #{p.policy_number}{p.description ? ` · ${p.description}` : ""}
        </p>
      </div>

      {p.status === "voided" && (
        <p role="note" className="rounded-lg border border-[var(--tone-neutral-fg)]/20 bg-[var(--tone-neutral-bg)] px-4 py-3 text-sm">
          Voided {p.voided_at ? formatDate(p.voided_at, active.timezone) : ""}: {p.void_reason}.
        </p>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="grid gap-5">
          <SectionCard title="Policy">
            <DetailList rows={[
              ["Coverage", POLICY_COVERAGE_LABELS[p.coverage]],
              ["Insurance company", p.insurer],
              ["Policy #", p.policy_number],
              ["Term", policyTermText(p)],
              ["Left", policyLeftText(p) || null],
              ["Limit", centsText(p.limit_cents)],
              ["Deductible", centsText(p.deductible_cents)],
              ["Premium", premiumText(p)],
              ["Agent", agent || null],
              ["Notes", p.notes],
            ]} />
          </SectionCard>

          <SectionCard title={`Trucks and trailers on this policy (${current.length})`}
            description="The schedule of autos. Taking a unit off keeps it in the history below.">
            {current.length === 0 ? (
              <p className="text-sm text-muted-foreground">No units on this policy.</p>
            ) : (
              <ul className="divide-y text-sm" data-testid="policy-units">
                {current.map((u) => (
                  <li key={u.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span>
                      <Link href={u.href} className="font-medium hover:underline">{u.label}</Link>
                      <span className="text-muted-foreground"> · since {formatCalendarDate(u.added_on)}</span>
                    </span>
                    {canEdit && <RemoveUnitForm id={u.id} label={u.label} today={today} />}
                  </li>
                ))}
              </ul>
            )}
            {history.length > 0 && (
              <details className="mt-3 text-sm">
                <summary className="cursor-pointer text-muted-foreground">Taken off ({history.length})</summary>
                <ul className="mt-2 grid gap-1" data-testid="policy-units-history">
                  {history.map((u) => (
                    <li key={u.id}>
                      <Link href={u.href} className="hover:underline">{u.label}</Link>
                      <span className="text-muted-foreground">
                        {" "}· {formatCalendarDate(u.added_on)} – {u.removed_on ? formatCalendarDate(u.removed_on) : "not yet on"}
                      </span>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </SectionCard>

          {canEdit && (
            <SectionCard title="Add trucks and trailers">
              <AddUnitsForm policyId={p.id} today={today}
                units={units.filter((u) => !onIt.has(u.value)).map((u) => ({ value: u.value, label: u.label }))} />
            </SectionCard>
          )}

          {canEdit && (
            <SectionCard title="Edit">
              <PolicyForm saved={p} today={today} />
            </SectionCard>
          )}
        </div>
        {canEdit && (
          <SectionCard title="Void" description="Entered by mistake? Voiding keeps the record; it just stops counting. An expired policy needs no voiding.">
            <VoidPolicyForm id={p.id} />
          </SectionCard>
        )}
      </div>
    </div>
  );
}
