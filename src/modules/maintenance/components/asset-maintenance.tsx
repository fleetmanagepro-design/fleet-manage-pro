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
