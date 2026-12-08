import Link from "next/link";
import { BackLink } from "@/components/back-link";
import { AssetMaintenance } from "@/modules/maintenance/components/asset-maintenance";
import { AssetInsurance } from "@/modules/insurance/components/asset-insurance";
import { DocumentsSection } from "@/modules/documents/components/documents-section";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { buttonVariants } from "@/components/ui/button";
import { requirePermission } from "@/lib/auth";
import { CommentsSection } from "@/modules/comments/components/comments-section";
import { formatCalendarDate, todayIn } from "@/lib/dates";
import { formatMiles } from "@/lib/miles";
import { formatCents } from "@/lib/money";
import { hasValidCheckDigit } from "@/lib/vin";
import { complianceItems } from "@/modules/fleet/compliance";
import { ArchiveForm, ReadingForm, StatusForm } from "@/modules/fleet/components/asset-controls";
import {
  AssetTabs,
  DetailList,
  NotBuiltYet,
  PageLoading,
  ReadingHistory,
  SectionCard,
  parseTab,
} from "@/modules/fleet/components/asset-page";
import { AssetStatusBadge, ComplianceList } from "@/modules/fleet/components/badges";
import { OWNERSHIP_LABELS } from "@/modules/fleet/labels";
import {
  canChangeAssetStatus,
  canCorrectReadings,
  canEditAssets,
  canRecordReadings,
  canSetSold,
} from "@/modules/fleet/permissions";
import { getTruck, listReadings } from "@/modules/fleet/queries";
import { canViewDrivers } from "@/modules/drivers/permissions";
import { listDriversForTruck } from "@/modules/drivers/queries";

export const metadata = { title: "Truck · Fleet Manage Pro" };

export default function TruckPage({ params, searchParams }: PageProps<"/trucks/[id]">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <TruckDetail params={params} searchParams={searchParams} />
    </Suspense>
  );
}

const NOT_BUILT: Record<string, string> = {
  loads: "Loads assigned to this truck will appear here once dispatch is built.",
  expenses: "Fuel, repairs and fixed costs for this truck will appear here once expenses are built.",
};

async function TruckDetail({ params, searchParams }: Pick<PageProps<"/trucks/[id]">, "params" | "searchParams">) {
  const { active } = await requirePermission("fleet.view");
  const id = z.uuid().safeParse((await params).id);
  const truck = id.success ? await getTruck(active.organizationId, id.data) : null;
  if (!truck) notFound();
  const tab = parseTab((await searchParams).tab);
  const perms = active.permissions;
  const sold = truck.status === "sold";
  const archived = !!truck.archived_at;
  const today = todayIn(active.timezone);
  const basePath = `/trucks/${truck.id}`;

  return (
    <div className="grid max-w-5xl gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <BackLink fallback="/trucks" />
          <h1 className="flex flex-wrap items-center gap-3 text-2xl font-semibold tracking-tight">
            Truck {truck.unit_number}
            <AssetStatusBadge status={truck.status} archived={archived} />
          </h1>
          <p className="text-sm text-muted-foreground">{[truck.year, truck.make, truck.model].filter(Boolean).join(" ")}</p>
        </div>
        {canEditAssets(perms) && (
          <div className="flex items-start gap-2">
            {!sold && !archived && (
              <Link href={`${basePath}/edit`} className={buttonVariants({ variant: "outline" })}>Edit</Link>
            )}
            <ArchiveForm kind="truck" id={truck.id} archived={archived} label={`truck ${truck.unit_number}`} />
          </div>
        )}
      </div>

      <AssetTabs basePath={basePath} current={tab} />

      {tab === "documents" ? (
        <SectionCard title="Documents" description="PDF, JPG or PNG. Files are private to your company.">
          <Suspense fallback={<PageLoading />}>
            <DocumentsSection organizationId={active.organizationId} permissions={perms} entity="truck" entityId={truck.id}
              timeZone={active.timezone} today={today} readOnly={archived} />
          </Suspense>
        </SectionCard>
      ) : tab === "maintenance" ? (
        <Suspense fallback={<PageLoading />}>
          <AssetMaintenance organizationId={active.organizationId} permissions={perms} kind="truck" id={truck.id}
            readOnly={archived || sold} today={today} />
        </Suspense>
      ) : tab !== "overview" ? (
        <NotBuiltYet title={tab[0].toUpperCase() + tab.slice(1)}>{NOT_BUILT[tab]}</NotBuiltYet>
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <SectionCard title="Details">
            <DetailList
              rows={[
                ["VIN", (
                  <span key="vin" className="font-mono text-xs">
                    {truck.vin}
                    {!hasValidCheckDigit(truck.vin) && (
                      <span className="ml-2 font-sans text-amber-700 dark:text-amber-400">check digit doesn&apos;t match</span>
                    )}
                  </span>
                )],
                ["Plate", truck.plate ? `${truck.plate}${truck.plate_state ? ` (${truck.plate_state})` : ""}` : null],
                ["Ownership", OWNERSHIP_LABELS[truck.ownership]],
                ["Purchased", truck.purchase_date ? formatCalendarDate(truck.purchase_date) : null],
                ["Purchase price", truck.purchase_price_cents === null ? null : formatCents(truck.purchase_price_cents)],
                ["Odometer", truck.current_odometer === null ? null : `${formatMiles(truck.current_odometer)} mi`],
                ["Notes", truck.notes],
              ]}
            />
          </SectionCard>

          <div className="grid gap-5">
            <SectionCard title="Compliance" description="Flagged 30 days before expiry.">
              <ComplianceList items={complianceItems(truck, today)} />
            </SectionCard>
            {perms.has("insurance.view") && (
              <SectionCard title="Insurance">
                <Suspense fallback={<PageLoading />}>
                  <AssetInsurance organizationId={active.organizationId} kind="truck" id={truck.id}
                    label={`Truck ${truck.unit_number}`} today={today} />
                </Suspense>
              </SectionCard>
            )}
            {canViewDrivers(perms) && (
              <SectionCard title="Drivers" description="Drivers who have this as their default truck.">
                <Suspense fallback={<PageLoading />}>
                  <TruckDrivers organizationId={active.organizationId} truckId={truck.id} />
                </Suspense>
              </SectionCard>
            )}
            {canChangeAssetStatus(perms) && !archived && (!sold || canSetSold(perms)) && (
              <SectionCard title="Status">
                <StatusForm kind="truck" id={truck.id} status={truck.status} allowSold={canSetSold(perms)} />
              </SectionCard>
            )}
          </div>

          <NotBuiltYet title="Profitability">
            Revenue, RPM, CPM, maintenance CPM and profit for this truck will appear once loads and expenses exist.
          </NotBuiltYet>

          <SectionCard title="Odometer">
            <div className="grid gap-5">
              {canRecordReadings(perms) && !sold && !archived && (
                <ReadingForm id={truck.id} meterTypes={["odometer"]} today={today} canCorrect={canCorrectReadings(perms)} />
              )}
              <Suspense fallback={<PageLoading />}>
                <Readings organizationId={active.organizationId} truckId={truck.id} timeZone={active.timezone} />
              </Suspense>
            </div>
          </SectionCard>

          <SectionCard title="Comments">
            <Suspense fallback={<PageLoading />}>
              <CommentsSection organizationId={active.organizationId} entity="truck" entityId={truck.id}
                timeZone={active.timezone} isOwner={active.isOwner} />
            </Suspense>
          </SectionCard>
        </div>
      )}
    </div>
  );
}

async function Readings({ organizationId, truckId, timeZone }: { organizationId: string; truckId: string; timeZone: string }) {
  const readings = await listReadings(organizationId, { truckId });
  return <ReadingHistory readings={readings} timeZone={timeZone} />;
}

async function TruckDrivers({ organizationId, truckId }: { organizationId: string; truckId: string }) {
  const drivers = await listDriversForTruck(organizationId, truckId);
  if (drivers.length === 0) return <p className="text-sm text-muted-foreground">No driver assigned.</p>;
  return (
    <ul className="grid gap-1 text-sm">
      {drivers.map((d) => (
        <li key={d.id}>
          <Link href={`/drivers/${d.id}`} className="hover:underline">{d.first_name} {d.last_name}</Link>
        </li>
      ))}
    </ul>
  );
}
