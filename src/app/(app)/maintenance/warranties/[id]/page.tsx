import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { BackLink } from "@/components/back-link";
import { requirePermission } from "@/lib/auth";
import { formatCalendarDate, formatDate, todayIn } from "@/lib/dates";
import { formatMiles } from "@/lib/miles";
import { formatCents } from "@/lib/money";
import { DetailList, PageLoading, SectionCard } from "@/modules/fleet/components/asset-page";
import { WarrantyStatusPill, warrantyLeftText, warrantyLimitText } from "@/modules/maintenance/components/warranty-bits";
import { VoidWarrantyForm, WarrantyForm } from "@/modules/maintenance/components/warranty-forms";
import { WorkOrderTable } from "@/modules/maintenance/components/work-order-table";
import { canEditMaintenance } from "@/modules/maintenance/permissions";
import { listVendors, listWorkOrders } from "@/modules/maintenance/queries";
import { getWarranty } from "@/modules/maintenance/warranty-queries";
import { WARRANTY_COVERAGE_LABELS } from "@/modules/maintenance/warranties";
import { sumCents } from "@/lib/money";

export const metadata = { title: "Warranty · Fleet Manage Pro" };

export default function WarrantyPage({ params }: PageProps<"/maintenance/warranties/[id]">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <WarrantyDetail params={params} />
    </Suspense>
  );
}

async function WarrantyDetail({ params }: Pick<PageProps<"/maintenance/warranties/[id]">, "params">) {
  const { active } = await requirePermission("maintenance.view");
  const today = todayIn(active.timezone);
  const id = z.uuid().safeParse((await params).id);
  const w = id.success ? await getWarranty(active.organizationId, today, id.data) : null;
  if (!w) notFound();
  const canEdit = canEditMaintenance(active.permissions) && w.status !== "voided";
  const [repairs, vendors] = await Promise.all([
    listWorkOrders(active.organizationId, { warrantyId: w.id }),
    canEdit ? listVendors(active.organizationId, true) : Promise.resolve([]),
  ]);
  const claimed = sumCents(repairs.filter((r) => r.status === "closed").map((r) => r.totals.totalCents));
  const meter = w.kind === "truck" ? "Odometer now (est.)" : "Hubodometer now (est.)";

  return (
    <div className="grid max-w-5xl gap-5">
      <div className="grid gap-1">
        <BackLink fallback="/maintenance/warranties" />
        <h1 className="flex flex-wrap items-center gap-3 text-2xl font-semibold tracking-tight">
          {WARRANTY_COVERAGE_LABELS[w.coverage]} warranty
          <WarrantyStatusPill status={w.status} />
        </h1>
        <p className="text-sm text-muted-foreground">
          <Link href={w.assetHref} className="hover:underline">{w.assetLabel}</Link>
          {w.description ? ` · ${w.description}` : ""}
        </p>
      </div>

      {w.status === "voided" && (
        <p role="note" className="rounded-lg border border-[var(--tone-neutral-fg)]/20 bg-[var(--tone-neutral-bg)] px-4 py-3 text-sm">
          Voided {w.voided_at ? formatDate(w.voided_at, active.timezone) : ""}: {w.void_reason}.
        </p>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="grid gap-5">
          <SectionCard title="Coverage">
            <DetailList rows={[
              ["Covers", WARRANTY_COVERAGE_LABELS[w.coverage]],
              ["Given by", w.vendorName],
              ["Warranty #", w.warranty_number],
              ["Started", formatCalendarDate(w.starts_on)],
              ["Ends", warrantyLimitText(w)],
              ["Left", warrantyLeftText(w) || null],
              ...(w.expires_at_miles !== null ? [[meter, w.currentMiles === null ? "No reading yet" : `${formatMiles(w.currentMiles)} mi`] as [string, string]] : []),
              ...(w.expires_at_hours !== null ? [["Reefer hours now", w.currentHours === null ? "No reading yet" : formatMiles(w.currentHours)] as [string, string]] : []),
              ["Notes", w.notes],
            ]} />
          </SectionCard>
          <SectionCard title="Warranty repairs" description={repairs.length ? `Closed repairs under this warranty: ${formatCents(claimed)}.` : undefined}>
            {repairs.length === 0
              ? <p className="text-sm text-muted-foreground">No work orders under this warranty yet.</p>
              : <WorkOrderTable rows={repairs} showAsset={false} />}
          </SectionCard>
          {canEdit && (
            <SectionCard title="Edit">
              <WarrantyForm saved={w} today={today} canAddVendor
                vendors={vendors.filter((v) => !v.archived_at || v.id === w.vendor_id).map((v) => ({ id: v.id, name: v.name }))} />
            </SectionCard>
          )}
        </div>
        {canEdit && (
          <SectionCard title="Void" description="Entered by mistake? Voiding keeps the record; it just stops counting.">
            <VoidWarrantyForm id={w.id} />
          </SectionCard>
        )}
      </div>
    </div>
  );
}
