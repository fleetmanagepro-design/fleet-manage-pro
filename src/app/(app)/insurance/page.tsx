import Link from "next/link";
import { Suspense } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requirePermission } from "@/lib/auth";
import { todayIn } from "@/lib/dates";
import { formatCents, sumCents } from "@/lib/money";
import { matchesTerm, searchTerm } from "@/lib/text-search";
import { PageLoading, SectionCard } from "@/modules/fleet/components/asset-page";
import { centsText, PolicyStatusPill, policyLeftText, policyTermText, premiumText } from "@/modules/insurance/components/policy-bits";
import { PolicyForm } from "@/modules/insurance/components/policy-forms";
import { annualPremiumCents, coverageGaps, inForce, POLICY_COVERAGE_LABELS, type PolicyStatus } from "@/modules/insurance/policies";
import { insurableUnits, listPolicies } from "@/modules/insurance/queries";

export const metadata = { title: "Insurance · Fleet Manage Pro" };

const FILTERS = [
  { key: "in-force", label: "In force", match: (s: PolicyStatus) => inForce(s) || s === "upcoming" },
  { key: "expiring", label: "Expiring soon", match: (s: PolicyStatus) => s === "expiring" },
  { key: "expired", label: "Expired", match: (s: PolicyStatus) => s === "expired" },
  { key: "all", label: "All", match: (s: PolicyStatus) => s !== "voided" },
  { key: "voided", label: "Voided", match: (s: PolicyStatus) => s === "voided" },
] as const;

export default function InsurancePage({ searchParams }: PageProps<"/insurance">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <Insurance searchParams={searchParams} />
    </Suspense>
  );
}

/** The company's policies, what expires soon, and which units are missing coverage (0017a). */
async function Insurance({ searchParams }: Pick<PageProps<"/insurance">, "searchParams">) {
  const { active } = await requirePermission("insurance.view");
  const sp = await searchParams;
  const today = todayIn(active.timezone);
  const filter = FILTERS.find((f) => f.key === sp.show) ?? FILTERS[0];
  const term = searchTerm(typeof sp.q === "string" ? sp.q : undefined);
  const canEdit = active.permissions.has("insurance.edit");
  const [all, units] = await Promise.all([listPolicies(active.organizationId, today), insurableUnits(active.organizationId)]);
  const rows = all.filter((p) => filter.match(p.status)
    && matchesTerm([POLICY_COVERAGE_LABELS[p.coverage], p.insurer, p.policy_number, p.description, p.agent_name], term));
  const gaps = coverageGaps(units, all, today);
  const yearly = sumCents(all.filter((p) => inForce(p.status))
    .map((p) => annualPremiumCents(p.premium_cents, p.premium_period)).filter((c): c is number => c !== null));
  const chip = (on: boolean) => `rounded-full border px-3 py-1 ${on ? "border-primary bg-primary text-primary-foreground" : "bg-card"}`;
  const q = term ? `&q=${encodeURIComponent(term)}` : "";

  return (
    <div className="grid max-w-6xl gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Insurance</h1>
        <p className="text-sm text-muted-foreground">
          Policies, what is on them, and what expires soon.
          {yearly > 0 && <> Premiums of policies in force: <span className="font-medium text-foreground">{formatCents(yearly)} a year</span>.</>}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {FILTERS.map((f) => (
          <Link key={f.key} href={`/insurance?show=${f.key}${q}`} aria-current={filter.key === f.key ? "page" : undefined}
            className={chip(filter.key === f.key)}>
            {f.label} ({all.filter((p) => f.match(p.status)).length})
          </Link>
        ))}
        <form method="get" role="search" className="ml-auto">
          <input type="hidden" name="show" value={filter.key} />
          <Input name="q" type="search" defaultValue={term ?? ""} placeholder="Coverage, insurer, policy #" aria-label="Search policies"
            className="h-7 w-56" />
        </form>
      </div>

      {canEdit && (
        <details className="rounded-xl border bg-card p-4">
          <summary className="cursor-pointer text-sm font-medium">Add policy</summary>
          <div className="mt-3 max-w-3xl"><PolicyForm today={today} /></div>
        </details>
      )}

      <Card>
        <CardContent>
          {rows.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {all.length === 0 ? "No policies yet." : "No policies match."}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Coverage</TableHead>
                  <TableHead>Insurer · policy #</TableHead>
                  <TableHead>Term</TableHead>
                  <TableHead className="text-right">Limit</TableHead>
                  <TableHead>Premium</TableHead>
                  <TableHead className="text-right">Units</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((p) => (
                  <TableRow key={p.id} data-testid={`policy-${p.policy_number}`}>
                    <TableCell>
                      <Link href={`/insurance/${p.id}`} className="font-medium hover:underline">{POLICY_COVERAGE_LABELS[p.coverage]}</Link>
                      {p.description && <div className="max-w-64 truncate text-xs text-muted-foreground">{p.description}</div>}
                    </TableCell>
                    <TableCell>
                      {p.insurer}
                      <div className="text-xs text-muted-foreground">#{p.policy_number}</div>
                    </TableCell>
                    <TableCell>
                      {policyTermText(p)}
                      <div className="text-xs text-muted-foreground">{policyLeftText(p)}</div>
                    </TableCell>
                    <TableCell className="text-right">{centsText(p.limit_cents) ?? "—"}</TableCell>
                    <TableCell>{premiumText(p) ?? "—"}</TableCell>
                    <TableCell className="text-right">{p.units.filter((u) => u.current).length}</TableCell>
                    <TableCell><PolicyStatusPill status={p.status} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {gaps.length > 0 && (
        <SectionCard title="Missing coverage"
          description="Trucks not on an auto liability or physical damage policy in force, and trailers not on a physical damage one. Owner-operators often carry their own physical damage; check before you act.">
          <ul className="grid gap-1 text-sm" data-testid="coverage-gaps">
            {gaps.map((g) => (
              <li key={`${g.kind}:${g.id}`}>
                <Link href={g.kind === "truck" ? `/trucks/${g.id}` : `/trailers/${g.id}`} className="font-medium hover:underline">{g.label}</Link>
                <span className="text-muted-foreground"> · no {g.missing.map((c) => POLICY_COVERAGE_LABELS[c].toLowerCase()).join(", no ")}</span>
              </li>
            ))}
          </ul>
        </SectionCard>
      )}
    </div>
  );
}
