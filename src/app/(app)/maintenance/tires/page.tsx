import Link from "next/link";
import { Suspense } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requirePermission } from "@/lib/auth";
import { todayIn } from "@/lib/dates";
import { formatMiles } from "@/lib/miles";
import { formatCents } from "@/lib/money";
import { matchesTerm, searchTerm } from "@/lib/text-search";
import { PageLoading, SectionCard } from "@/modules/fleet/components/asset-page";
import { MaintenanceTabs } from "@/modules/maintenance/components/maintenance-tabs";
import { TireStatusPill, Tread, formatTireCpm } from "@/modules/maintenance/components/tire-bits";
import { AddTireForm } from "@/modules/maintenance/components/tire-forms";
import { canEditMaintenance } from "@/modules/maintenance/permissions";
import { listVendors } from "@/modules/maintenance/queries";
import { listTires } from "@/modules/maintenance/tire-queries";
import { TIRE_STATUS_LABELS, positionLabel, type TireStatus } from "@/modules/maintenance/tires";

export const metadata = { title: "Tires · Fleet Manage Pro" };

export default function TiresPage({ searchParams }: PageProps<"/maintenance/tires">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <Tires searchParams={searchParams} />
    </Suspense>
  );
}

const STATUSES: TireStatus[] = ["in_service", "spare", "retread", "scrapped"];

async function Tires({ searchParams }: Pick<PageProps<"/maintenance/tires">, "searchParams">) {
  const { active } = await requirePermission("maintenance.view");
  const sp = await searchParams;
  const status = STATUSES.find((s) => s === sp.status);
  const term = searchTerm(typeof sp.q === "string" ? sp.q : undefined);
  const canEdit = canEditMaintenance(active.permissions);
  const [all, vendors] = await Promise.all([
    listTires(active.organizationId),
    canEdit ? listVendors(active.organizationId) : Promise.resolve([]),
  ]);
  const rows = all.filter((t) => (!status || t.status === status) && matchesTerm([t.dot_code, t.brand, t.model, t.size, t.assetLabel], term));
  const count = (s: TireStatus) => all.filter((t) => t.status === s).length;
  const chip = (on: boolean) => `rounded-full border px-3 py-1 ${on ? "border-primary bg-primary text-primary-foreground" : "bg-card"}`;

  return (
    <div className="grid max-w-6xl gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Maintenance</h1>
        <p className="text-sm text-muted-foreground">Every tire with where it is, its tread and what it costs per mile.</p>
      </div>
      <MaintenanceTabs current="tires" />
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Link href="/maintenance/tires" aria-current={!status ? "page" : undefined} className={chip(!status)}>All ({all.length})</Link>
        {STATUSES.map((s) => (
          <Link key={s} href={`/maintenance/tires?status=${s}`} aria-current={status === s ? "page" : undefined} className={chip(status === s)}>
            {TIRE_STATUS_LABELS[s]} ({count(s)})
          </Link>
        ))}
        <form method="get" role="search" className="ml-auto">
          {status && <input type="hidden" name="status" value={status} />}
          <input name="q" type="search" defaultValue={term ?? ""} placeholder="DOT, brand, size, unit" aria-label="Search tires"
            className="h-7 w-56 rounded-lg border bg-transparent px-2.5 text-sm" />
        </form>
      </div>
      <Card>
        <CardContent>
          {rows.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">{status || term ? "No tires match these filters." : "No tires yet."}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tire</TableHead>
                  <TableHead>Size</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>On</TableHead>
                  <TableHead>Tread</TableHead>
                  <TableHead className="text-right">Miles</TableHead>
                  <TableHead className="text-right">Cost</TableHead>
                  <TableHead className="text-right">Per mile</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((t) => (
                  <TableRow key={t.id} data-testid={`tire-${t.dot_code ?? t.id}`}>
                    <TableCell>
                      <Link href={`/maintenance/tires/${t.id}`} className="font-medium hover:underline">{t.brand}{t.model ? ` ${t.model}` : ""}</Link>
                      <div className="font-mono text-xs text-muted-foreground">{t.dot_code ?? "no DOT code"}</div>
                    </TableCell>
                    <TableCell>{t.size}</TableCell>
                    <TableCell><TireStatusPill status={t.status} /></TableCell>
                    <TableCell>
                      {t.assetHref ? (
                        <>
                          <Link href={t.assetHref} className="hover:underline">{t.assetLabel}</Link>
                          <div className="text-xs text-muted-foreground">{t.position && positionLabel(t.position)}</div>
                        </>
                      ) : "—"}
                    </TableCell>
                    <TableCell><Tread position={t.position} value={t.tread_32nds} /></TableCell>
                    <TableCell className="text-right">{t.miles ? formatMiles(t.miles) : "—"}</TableCell>
                    <TableCell className="text-right">{formatCents(t.totalCostCents)}</TableCell>
                    <TableCell className="text-right">{formatTireCpm(t.cpmCents)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
      {canEdit && (
        <SectionCard title="Add tires" description="New tires start as spares; mount them from a truck's or trailer's Maintenance tab.">
          <AddTireForm vendors={vendors.map((v) => ({ id: v.id, name: v.name }))} defaultDate={todayIn(active.timezone)} />
        </SectionCard>
      )}
    </div>
  );
}
