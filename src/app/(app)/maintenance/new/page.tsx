import { Suspense } from "react";
import { BackLink } from "@/components/back-link";
import { requirePermission } from "@/lib/auth";
import { todayIn } from "@/lib/dates";
import { PageLoading, SectionCard } from "@/modules/fleet/components/asset-page";
import { WorkOrderForm } from "@/modules/maintenance/components/work-order-form";
import { listVendors, workOrderAssetOptions } from "@/modules/maintenance/queries";

export const metadata = { title: "New work order · Fleet Manage Pro" };

export default function NewWorkOrderPage({ searchParams }: PageProps<"/maintenance/new">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <NewWorkOrder searchParams={searchParams} />
    </Suspense>
  );
}

async function NewWorkOrder({ searchParams }: Pick<PageProps<"/maintenance/new">, "searchParams">) {
  const { active } = await requirePermission("maintenance.edit");
  const sp = await searchParams;
  const [assets, vendors] = await Promise.all([workOrderAssetOptions(active.organizationId), listVendors(active.organizationId)]);
  const wanted = typeof sp.asset === "string" ? sp.asset : undefined;
  return (
    <div className="grid max-w-3xl gap-4">
      <div className="grid gap-1">
        <BackLink fallback="/maintenance" />
        <h1 className="text-2xl font-semibold tracking-tight">New work order</h1>
        <p className="text-sm text-muted-foreground">The truck or trailer goes “In shop” while the work order is open.</p>
      </div>
      <SectionCard title="Work order">
        <WorkOrderForm assets={assets} defaultAsset={assets.some((a) => a.value === wanted) ? wanted : undefined}
          vendors={vendors.map((v) => ({ id: v.id, name: v.name }))} today={todayIn(active.timezone)} canAddVendor />
      </SectionCard>
    </div>
  );
}
