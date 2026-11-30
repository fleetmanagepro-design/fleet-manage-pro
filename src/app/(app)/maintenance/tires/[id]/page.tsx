import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { BackLink } from "@/components/back-link";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requirePermission } from "@/lib/auth";
import { formatCalendarDate, todayIn } from "@/lib/dates";
import { formatMiles } from "@/lib/miles";
import { formatCents } from "@/lib/money";
import { DetailList, PageLoading, SectionCard } from "@/modules/fleet/components/asset-page";
import { TireStatusPill, Tread, formatTireCpm } from "@/modules/maintenance/components/tire-bits";
import { RemoveTireForm, RotateTireForm, TireEventForm } from "@/modules/maintenance/components/tire-forms";
import { canEditMaintenance } from "@/modules/maintenance/permissions";
import { assetTireSetup, getTire } from "@/modules/maintenance/tire-queries";
import { TIRE_EVENT_LABELS, positionLabel, tirePositions } from "@/modules/maintenance/tires";

export const metadata = { title: "Tire · Fleet Manage Pro" };

export default function TirePage({ params }: PageProps<"/maintenance/tires/[id]">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <TireDetail params={params} />
    </Suspense>
  );
}

async function TireDetail({ params }: Pick<PageProps<"/maintenance/tires/[id]">, "params">) {
  const { active } = await requirePermission("maintenance.view");
  const id = z.uuid().safeParse((await params).id);
  const tire = id.success ? await getTire(active.organizationId, id.data) : null;
  if (!tire) notFound();
  const today = todayIn(active.timezone);
  const canEdit = canEditMaintenance(active.permissions);

  // Where it is now: the asset's tire setup and estimated miles, for moving or removing it.
  let positions: string[] = [];
  let estimatedMiles: number | null = null;
  if (tire.status === "in_service" && tire.asset_type) {
    const setup = await assetTireSetup(active.organizationId, tire.asset_type, (tire.truck_id ?? tire.trailer_id)!);
    positions = tirePositions(tire.asset_type, setup.wideSingle);
    estimatedMiles = setup.estimatedMiles;
  }

  return (
    <div className="grid max-w-5xl gap-5">
      <div className="grid gap-1">
        <BackLink fallback="/maintenance/tires" />
        <h1 className="flex flex-wrap items-center gap-3 text-2xl font-semibold tracking-tight">
          {tire.brand}{tire.model ? ` ${tire.model}` : ""}
          <TireStatusPill status={tire.status} />
        </h1>
        <p className="text-sm text-muted-foreground">
          {tire.size} · <span className="font-mono">{tire.dot_code ?? "no DOT code"}</span>
          {tire.assetHref && <> · <Link href={tire.assetHref} className="hover:underline">{tire.assetLabel}</Link>, {tire.position && positionLabel(tire.position)}</>}
        </p>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="grid gap-5">
          <SectionCard title="Details">
            <DetailList rows={[
              ["Tread", <Tread key="t" position={tire.position} value={tire.tread_32nds} />],
              ["Bought", tire.purchased_on ? formatCalendarDate(tire.purchased_on) : "—"],
              ["From", tire.vendorName ?? "—"],
              ["Cost", formatCents(tire.cost_cents)],
              ["Cost with repairs", formatCents(tire.totalCostCents)],
              ["Miles run", tire.miles ? `${formatMiles(tire.miles)} mi` : "—"],
              ["Cost per mile", formatTireCpm(tire.cpmCents)],
              ["Notes", tire.notes ?? "—"],
            ]} />
          </SectionCard>
          <SectionCard title="History" description="Every truck, trailer and position this tire has been on.">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>What</TableHead>
                  <TableHead>Where</TableHead>
                  <TableHead className="text-right">Miles</TableHead>
                  <TableHead>Tread</TableHead>
                  <TableHead className="text-right">Cost</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {tire.events.map((e) => (
                  <TableRow key={e.id} data-testid="tire-event">
                    <TableCell>{formatCalendarDate(e.event_on)}</TableCell>
                    <TableCell>
                      {TIRE_EVENT_LABELS[e.event_type]}
                      {e.note && <div className="text-xs text-muted-foreground">{e.note}</div>}
                    </TableCell>
                    <TableCell className="whitespace-normal">
                      {e.assetLabel ? `${e.assetLabel}${e.position ? `, ${positionLabel(e.position)}` : ""}` : "—"}
                      {e.from_position && <div className="text-xs text-muted-foreground">from {positionLabel(e.from_position)}</div>}
                    </TableCell>
                    <TableCell className="text-right">{e.miles !== null ? formatMiles(e.miles) : "—"}</TableCell>
                    <TableCell>{e.tread_32nds !== null ? `${e.tread_32nds}/32` : "—"}</TableCell>
                    <TableCell className="text-right">{e.cost_cents ? formatCents(e.cost_cents) : "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </SectionCard>
        </div>

        {canEdit && tire.status !== "scrapped" && (
          <div className="grid gap-5">
            {tire.status === "in_service" && tire.position && (
              <>
                <SectionCard title="Move"><RotateTireForm tireId={tire.id} positions={positions} current={tire.position} estimatedMiles={estimatedMiles} today={today} /></SectionCard>
                <SectionCard title="Remove"><RemoveTireForm tireId={tire.id} estimatedMiles={estimatedMiles} today={today} /></SectionCard>
              </>
            )}
            {tire.status === "spare" && (
              <SectionCard title="Mount" description="Open the truck or trailer, Maintenance tab, and use Mount on an empty position.">
                <p className="text-sm text-muted-foreground">Spares appear in the Mount list there.</p>
              </SectionCard>
            )}
            {tire.status === "retread" && (
              <SectionCard title="Back from retread"><TireEventForm tireId={tire.id} type="retreaded" today={today} /></SectionCard>
            )}
            {tire.status !== "retread" && <SectionCard title="Tread check"><TireEventForm tireId={tire.id} type="tread_check" today={today} /></SectionCard>}
            {tire.status !== "retread" && <SectionCard title="Repair"><TireEventForm tireId={tire.id} type="repaired" today={today} /></SectionCard>}
            {tire.status !== "in_service" && <SectionCard title="Scrap"><TireEventForm tireId={tire.id} type="scrapped" today={today} /></SectionCard>}
          </div>
        )}
      </div>
    </div>
  );
}
