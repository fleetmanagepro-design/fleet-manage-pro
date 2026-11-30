import Link from "next/link";
import { Suspense } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { requirePermission } from "@/lib/auth";
import { formatCents, sumCents } from "@/lib/money";
import { matchesTerm, searchTerm } from "@/lib/text-search";
import { PageLoading } from "@/modules/fleet/components/asset-page";
import { MaintenanceTabs } from "@/modules/maintenance/components/maintenance-tabs";
import { WorkOrderTable } from "@/modules/maintenance/components/work-order-table";
import {
  WORK_ORDER_STATUSES,
  WORK_ORDER_STATUS_LABELS,
  WORK_ORDER_TYPES,
  WORK_ORDER_TYPE_LABELS,
  type WorkOrderStatus,
  type WorkOrderType,
} from "@/modules/maintenance/labels";
import { canEditMaintenance } from "@/modules/maintenance/permissions";
import { listVendors, listWorkOrders, workOrderAssetOptions } from "@/modules/maintenance/queries";

export const metadata = { title: "Maintenance · Fleet Manage Pro" };

export default function MaintenancePage({ searchParams }: PageProps<"/maintenance">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <Maintenance searchParams={searchParams} />
    </Suspense>
  );
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

async function Maintenance({ searchParams }: Pick<PageProps<"/maintenance">, "searchParams">) {
  const { active } = await requirePermission("maintenance.view");
  const sp = await searchParams;
  const status = (WORK_ORDER_STATUSES as readonly string[]).includes(one(sp.status)) ? (one(sp.status) as WorkOrderStatus) : undefined;
  const woType = (WORK_ORDER_TYPES as readonly string[]).includes(one(sp.type)) ? (one(sp.type) as WorkOrderType) : undefined;
  const [assets, vendors] = await Promise.all([workOrderAssetOptions(active.organizationId), listVendors(active.organizationId)]);
  const asset = assets.find((a) => a.value === one(sp.asset));
  const vendorId = vendors.some((v) => v.id === one(sp.vendor)) ? one(sp.vendor) : undefined;
  const term = searchTerm(one(sp.q));

  const rows = (await listWorkOrders(active.organizationId, { status, woType, vendorId, asset: asset && { kind: asset.kind, id: asset.id } }))
    .filter((w) => matchesTerm([w.work_order_number, w.assetLabel, w.description, w.vendorName, w.notes], term));
  const filtered = !!(status || woType || asset || vendorId || term);
  const closedCost = sumCents(rows.filter((r) => r.status === "closed").map((r) => r.totals.totalCents));

  return (
    <div className="grid max-w-6xl gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Maintenance</h1>
          <p className="text-sm text-muted-foreground">
            {rows.filter((r) => r.status === "open").length} open · {formatCents(closedCost)} on closed work orders shown
          </p>
        </div>
        {canEditMaintenance(active.permissions) && (
          <Link href="/maintenance/new" className={buttonVariants()}>New work order</Link>
        )}
      </div>

      <MaintenanceTabs current="work-orders" />

      <form method="get" role="search" className="flex flex-wrap items-center gap-3 text-sm">
        <Input name="q" type="search" defaultValue={term ?? ""} placeholder="WO #, unit, work, vendor" aria-label="Search work orders" className="h-7 w-56" />
        <NativeSelect name="status" defaultValue={status ?? ""} aria-label="Filter by status" size="sm">
          <NativeSelectOption value="">All statuses</NativeSelectOption>
          {WORK_ORDER_STATUSES.map((s) => <NativeSelectOption key={s} value={s}>{WORK_ORDER_STATUS_LABELS[s]}</NativeSelectOption>)}
        </NativeSelect>
        <NativeSelect name="type" defaultValue={woType ?? ""} aria-label="Filter by type" size="sm">
          <NativeSelectOption value="">All types</NativeSelectOption>
          {WORK_ORDER_TYPES.map((t) => <NativeSelectOption key={t} value={t}>{WORK_ORDER_TYPE_LABELS[t]}</NativeSelectOption>)}
        </NativeSelect>
        <NativeSelect name="asset" defaultValue={asset?.value ?? ""} aria-label="Filter by truck or trailer" size="sm">
          <NativeSelectOption value="">All trucks and trailers</NativeSelectOption>
          {assets.map((a) => <NativeSelectOption key={a.value} value={a.value}>{a.label}</NativeSelectOption>)}
        </NativeSelect>
        <NativeSelect name="vendor" defaultValue={vendorId ?? ""} aria-label="Filter by vendor" size="sm">
          <NativeSelectOption value="">All vendors</NativeSelectOption>
          {vendors.map((v) => <NativeSelectOption key={v.id} value={v.id}>{v.name}</NativeSelectOption>)}
        </NativeSelect>
        <Button type="submit" size="sm" variant="outline">Apply</Button>
      </form>

      <Card>
        <CardContent>
          {rows.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {filtered ? "No work orders match these filters." : "No work orders yet."}
            </p>
          ) : (
            <WorkOrderTable rows={rows} />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
