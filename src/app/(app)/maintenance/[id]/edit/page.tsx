import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { BackLink } from "@/components/back-link";
import { requirePermission } from "@/lib/auth";
import { todayIn } from "@/lib/dates";
import { PageLoading, SectionCard } from "@/modules/fleet/components/asset-page";
import { WorkOrderForm } from "@/modules/maintenance/components/work-order-form";
import { groupPm } from "@/modules/maintenance/pm-options";
import { getWorkOrder, listVendors } from "@/modules/maintenance/queries";
import { listPmRows } from "@/modules/maintenance/pm-queries";
import { groupWarranties, listWarranties } from "@/modules/maintenance/warranty-queries";

export const metadata = { title: "Edit work order · Fleet Manage Pro" };

export default function EditWorkOrderPage({ params }: PageProps<"/maintenance/[id]/edit">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <EditWorkOrder params={params} />
    </Suspense>
  );
}

async function EditWorkOrder({ params }: Pick<PageProps<"/maintenance/[id]/edit">, "params">) {
  const { active } = await requirePermission("maintenance.edit");
  const id = z.uuid().safeParse((await params).id);
  const wo = id.success ? await getWorkOrder(active.organizationId, id.data) : null;
  if (!wo || wo.status !== "open") notFound();
  // Keep an archived vendor selectable if this work order already names it.
  const today = todayIn(active.timezone);
  const asset = { kind: wo.asset_type as "truck" | "trailer", id: (wo.truck_id ?? wo.trailer_id)! };
  const [allVendors, pm, warranties] = await Promise.all([
    listVendors(active.organizationId, true),
    listPmRows(active.organizationId, today, asset),
    listWarranties(active.organizationId, today, { asset }),
  ]);
  const vendors = allVendors.filter((v) => !v.archived_at || v.id === wo.vendor_id);
  return (
    <div className="grid max-w-3xl gap-4">
      <div className="grid gap-1">
        <BackLink fallback={`/maintenance/${wo.id}`} />
        <h1 className="text-2xl font-semibold tracking-tight">Edit {wo.work_order_number}</h1>
        <p className="text-sm text-muted-foreground">{wo.assetLabel}</p>
      </div>
      <SectionCard title="Work order">
        <WorkOrderForm saved={wo} vendors={vendors.map((v) => ({ id: v.id, name: v.name }))} today={today} canAddVendor
          pmByAsset={groupPm(pm)} warrantiesByAsset={groupWarranties(warranties)} />
      </SectionCard>
    </div>
  );
}
