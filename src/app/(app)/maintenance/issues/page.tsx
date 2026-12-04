import Link from "next/link";
import { Suspense } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requirePermission } from "@/lib/auth";
import { formatCalendarDate } from "@/lib/dates";
import { matchesTerm, searchTerm } from "@/lib/text-search";
import { Input } from "@/components/ui/input";
import { PageLoading } from "@/modules/fleet/components/asset-page";
import { IssuePriorityPill, IssueStatusPill } from "@/modules/maintenance/components/issue-bits";
import { ReportIssueForm } from "@/modules/maintenance/components/issue-forms";
import { MaintenanceTabs } from "@/modules/maintenance/components/maintenance-tabs";
import { listIssues } from "@/modules/maintenance/issue-queries";
import { ISSUE_STATUSES, ISSUE_STATUS_LABELS, type IssueStatus } from "@/modules/maintenance/issues";
import { workOrderAssetOptions } from "@/modules/maintenance/queries";

export const metadata = { title: "Issues · Fleet Manage Pro" };

export default function IssuesPage({ searchParams }: PageProps<"/maintenance/issues">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <Issues searchParams={searchParams} />
    </Suspense>
  );
}

/** Defects reported on trucks and trailers: everyone who sees the asset reports; maintenance handles them. */
async function Issues({ searchParams }: Pick<PageProps<"/maintenance/issues">, "searchParams">) {
  const { active } = await requirePermission("fleet.view");
  const sp = await searchParams;
  const status: IssueStatus | undefined = sp.status === "all" ? undefined
    : ISSUE_STATUSES.find((s) => s === sp.status) ?? "open";
  const term = searchTerm(typeof sp.q === "string" ? sp.q : undefined);
  const [all, assets] = await Promise.all([listIssues(active.organizationId), workOrderAssetOptions(active.organizationId)]);
  const rows = all.filter((i) => (!status || i.status === status)
    && matchesTerm([i.issue_number, i.title, i.description, i.assetLabel], term));
  const count = (s: IssueStatus) => all.filter((i) => i.status === s).length;
  const chip = (on: boolean) => `rounded-full border px-3 py-1 ${on ? "border-primary bg-primary text-primary-foreground" : "bg-card"}`;
  const q = term ? `&q=${encodeURIComponent(term)}` : "";

  return (
    <div className="grid max-w-6xl gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Maintenance</h1>
        <p className="text-sm text-muted-foreground">Problems reported on trucks and trailers, until they are fixed.</p>
      </div>
      {active.permissions.has("maintenance.view") && <MaintenanceTabs current="issues" />}
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {ISSUE_STATUSES.map((s) => (
          <Link key={s} href={`/maintenance/issues?status=${s}${q}`} aria-current={status === s ? "page" : undefined} className={chip(status === s)}>
            {ISSUE_STATUS_LABELS[s]} ({count(s)})
          </Link>
        ))}
        <Link href={`/maintenance/issues?status=all${q}`} aria-current={!status ? "page" : undefined} className={chip(!status)}>All ({all.length})</Link>
        <form method="get" role="search" className="ml-auto">
          <input type="hidden" name="status" value={status ?? "all"} />
          <Input name="q" type="search" defaultValue={term ?? ""} placeholder="ISS #, unit, problem" aria-label="Search issues" className="h-7 w-56" />
        </form>
      </div>

      <details className="rounded-xl border bg-card p-4">
        <summary className="cursor-pointer text-sm font-medium">Report an issue</summary>
        <div className="mt-3 max-w-2xl"><ReportIssueForm assets={assets.map((a) => ({ value: a.value, label: a.label }))} /></div>
      </details>

      <Card>
        <CardContent>
          {rows.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {status === "open" && !term ? "No open issues." : "No issues match."}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Issue</TableHead>
                  <TableHead>Truck / trailer</TableHead>
                  <TableHead>Problem</TableHead>
                  <TableHead>Priority</TableHead>
                  <TableHead>Reported</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Work order</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((i) => (
                  <TableRow key={i.id} data-testid={`issue-${i.issue_number}`}>
                    <TableCell className="font-medium">
                      <Link href={`/maintenance/issues/${i.id}`} className="hover:underline">{i.issue_number}</Link>
                    </TableCell>
                    <TableCell><Link href={i.assetHref} className="hover:underline">{i.assetLabel}</Link></TableCell>
                    <TableCell className="max-w-80 truncate">{i.title}</TableCell>
                    <TableCell><IssuePriorityPill priority={i.priority} /></TableCell>
                    <TableCell>{formatCalendarDate(i.reported_on)}</TableCell>
                    <TableCell><IssueStatusPill status={i.status} /></TableCell>
                    <TableCell>
                      {i.work_order_id ? (
                        <Link href={`/maintenance/${i.work_order_id}`} className="hover:underline">{i.workOrderNumber}</Link>
                      ) : "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
