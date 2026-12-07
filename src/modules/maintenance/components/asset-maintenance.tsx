import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCents } from "@/lib/money";
import type { PermissionSet } from "@/lib/permissions";
import { maintenanceSummary } from "../calculations";
import type { AssetKind } from "../labels";
import { canEditMaintenance, canViewMaintenance } from "../permissions";
import { listPmRows } from "../pm-queries";
import { listWorkOrders } from "../queries";
import { AssetTires } from "./asset-tires";
import { PmTable } from "./pm-table";
import { WorkOrderTable } from "./work-order-table";
import { listIssues } from "../issue-queries";
import { IssuePriorityPill } from "./issue-bits";
import { ReportIssueForm } from "./issue-forms";
import { listVendors } from "../queries";
import { WARRANTY_COVERAGE_LABELS } from "../warranties";
import { listWarranties } from "../warranty-queries";
import { WarrantyStatusPill, warrantyLeftText, warrantyLimitText } from "./warranty-bits";
import { WarrantyForm } from "./warranty-forms";

/** The Maintenance tab of a truck or trailer: what it cost and every work order. */
export async function AssetMaintenance({ organizationId, permissions, kind, id, readOnly, today }: {
  organizationId: string; permissions: PermissionSet; kind: AssetKind; id: string; readOnly: boolean; today: string;
}) {
  if (!canViewMaintenance(permissions)) {
    return <p className="text-sm text-muted-foreground">You don&apos;t have access to maintenance.</p>;
  }
  const [rows, pm] = await Promise.all([
    listWorkOrders(organizationId, { asset: { kind, id } }),
    listPmRows(organizationId, today, { kind, id }),
  ]);
  const sum = maintenanceSummary(rows.map((r) => ({ status: r.status, totalCents: r.totals.totalCents, downtime_days: r.downtime_days })));
  const stats: [string, string][] = [
    ["Maintenance cost", formatCents(sum.totalCents)],
    ["Closed work orders", String(sum.closedCount)],
    ["Open now", String(sum.openCount)],
    ["Downtime", `${sum.downtimeDays} ${sum.downtimeDays === 1 ? "day" : "days"}`],
  ];
  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {stats.map(([label, value]) => (
          <Card key={label} className="gap-1 py-4">
            <CardContent className="grid gap-1 px-4">
              <span className="text-[11px] font-semibold tracking-[0.06em] text-muted-foreground uppercase">{label}</span>
              <span className="text-xl font-semibold tabular-nums" data-testid={`asset-maint-${label}`}>{value}</span>
            </CardContent>
          </Card>
        ))}
      </div>
      <AssetIssues organizationId={organizationId} kind={kind} id={id} readOnly={readOnly} />
      <AssetWarranties organizationId={organizationId} kind={kind} id={id} today={today}
        canEdit={canEditMaintenance(permissions) && !readOnly} />
      <AssetTires organizationId={organizationId} kind={kind} id={id} canEdit={canEditMaintenance(permissions) && !readOnly} today={today} />
      <Card>
        <CardHeader>
          <CardTitle>Preventive maintenance</CardTitle>
        </CardHeader>
        <CardContent>
          {pm.length === 0
            ? <p className="py-4 text-center text-sm text-muted-foreground">No PM services apply to this {kind}.</p>
            : <PmTable rows={pm} today={today} canEdit={canEditMaintenance(permissions) && !readOnly} showAsset={false} />}
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Work orders</CardTitle>
          {canEditMaintenance(permissions) && !readOnly && (
            <Link href={`/maintenance/new?asset=${kind}:${id}`} className={buttonVariants({ size: "sm" })}>New work order</Link>
          )}
        </CardHeader>
        <CardContent>
          {rows.length === 0
            ? <p className="py-4 text-center text-sm text-muted-foreground">No work orders yet.</p>
            : <WorkOrderTable rows={rows} showAsset={false} />}
          <p className="mt-3 text-xs text-muted-foreground">Cost counts closed work orders; voided ones are left out.</p>
        </CardContent>
      </Card>
    </div>
  );
}

/** Open issues on this truck or trailer, and a quick way to report one (0014a). */
async function AssetIssues({ organizationId, kind, id, readOnly }: {
  organizationId: string; kind: AssetKind; id: string; readOnly: boolean;
}) {
  const issues = await listIssues(organizationId, { asset: { kind, id }, status: "open" });
  return (
    <Card>
      <CardHeader>
        <CardTitle>Open issues ({issues.length})</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        {issues.length === 0 ? (
          <p className="text-sm text-muted-foreground">No open issues.</p>
        ) : (
          <ul className="grid gap-2 text-sm">
            {issues.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center gap-2" data-testid={`asset-issue-${i.issue_number}`}>
                <Link href={`/maintenance/issues/${i.id}`} className="font-medium hover:underline">{i.issue_number}</Link>
                <span>{i.title}</span>
                <IssuePriorityPill priority={i.priority} />
                {i.workOrderNumber && <span className="text-muted-foreground">on {i.workOrderNumber}</span>}
              </li>
            ))}
          </ul>
        )}
        {!readOnly && (
          <details>
            <summary className="cursor-pointer text-sm text-muted-foreground underline">Report an issue</summary>
            <div className="mt-2 max-w-2xl"><ReportIssueForm asset={`${kind}:${id}`} /></div>
          </details>
        )}
      </CardContent>
    </Card>
  );
}

/** Warranties on this truck or trailer (0015a): what is covered now, and a quick way to add one. */
async function AssetWarranties({ organizationId, kind, id, today, canEdit }: {
  organizationId: string; kind: AssetKind; id: string; today: string; canEdit: boolean;
}) {
  const [all, vendors] = await Promise.all([
    listWarranties(organizationId, today, { asset: { kind, id } }),
    canEdit ? listVendors(organizationId) : Promise.resolve([]),
  ]);
  const rows = all.filter((w) => w.status !== "voided");
  return (
    <Card>
      <CardHeader>
        <CardTitle>Warranties</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">No warranties on this {kind}.</p>
        ) : (
          <ul className="grid gap-2 text-sm">
            {rows.map((w) => (
              <li key={w.id} className="flex flex-wrap items-center gap-2" data-testid={`asset-warranty-${w.coverage}`}>
                <Link href={`/maintenance/warranties/${w.id}`} className="font-medium hover:underline">{WARRANTY_COVERAGE_LABELS[w.coverage]}</Link>
                <WarrantyStatusPill status={w.status} />
                <span className="text-muted-foreground">{warrantyLimitText(w)}</span>
                {warrantyLeftText(w) && <span className="text-muted-foreground">· {warrantyLeftText(w)}</span>}
              </li>
            ))}
          </ul>
        )}
        {canEdit && (
          <details>
            <summary className="cursor-pointer text-sm text-muted-foreground underline">Add warranty</summary>
            <div className="mt-2 max-w-3xl">
              <WarrantyForm asset={`${kind}:${id}`} today={today} vendors={vendors.map((v) => ({ id: v.id, name: v.name }))} canAddVendor />
            </div>
          </details>
        )}
      </CardContent>
    </Card>
  );
}
