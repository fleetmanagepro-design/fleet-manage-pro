import Link from "next/link";
import { Suspense } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requirePermission } from "@/lib/auth";
import { formatCalendarDate, todayIn } from "@/lib/dates";
import { matchesTerm, searchTerm } from "@/lib/text-search";
import { PageLoading } from "@/modules/fleet/components/asset-page";
import { MaintenanceTabs } from "@/modules/maintenance/components/maintenance-tabs";
import { WarrantyStatusPill, warrantyLeftText, warrantyLimitText } from "@/modules/maintenance/components/warranty-bits";
import { WarrantyForm } from "@/modules/maintenance/components/warranty-forms";
import { canEditMaintenance } from "@/modules/maintenance/permissions";
import { listVendors, workOrderAssetOptions } from "@/modules/maintenance/queries";
import { listWarranties } from "@/modules/maintenance/warranty-queries";
import { WARRANTY_COVERAGE_LABELS, type WarrantyStatus } from "@/modules/maintenance/warranties";

export const metadata = { title: "Warranties · Fleet Manage Pro" };

const FILTERS = [
  { key: "covering", label: "Active", match: (s: WarrantyStatus) => s === "active" || s === "expiring" },
  { key: "expiring", label: "Expiring soon", match: (s: WarrantyStatus) => s === "expiring" },
  { key: "expired", label: "Expired", match: (s: WarrantyStatus) => s === "expired" },
  { key: "all", label: "All", match: (s: WarrantyStatus) => s !== "voided" },
] as const;

export default function WarrantiesPage({ searchParams }: PageProps<"/maintenance/warranties">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <Warranties searchParams={searchParams} />
    </Suspense>
  );
}

/** What is under warranty, until when, and what runs out soon (0015a). */
async function Warranties({ searchParams }: Pick<PageProps<"/maintenance/warranties">, "searchParams">) {
  const { active } = await requirePermission("maintenance.view");
  const sp = await searchParams;
  const today = todayIn(active.timezone);
  const filter = FILTERS.find((f) => f.key === sp.show) ?? FILTERS[0];
  const term = searchTerm(typeof sp.q === "string" ? sp.q : undefined);
  const canEdit = canEditMaintenance(active.permissions);
  const [all, assets, vendors] = await Promise.all([
    listWarranties(active.organizationId, today),
    canEdit ? workOrderAssetOptions(active.organizationId) : Promise.resolve([]),
    canEdit ? listVendors(active.organizationId) : Promise.resolve([]),
  ]);
  const rows = all.filter((w) => filter.match(w.status)
    && matchesTerm([w.assetLabel, WARRANTY_COVERAGE_LABELS[w.coverage], w.description, w.vendorName, w.warranty_number], term));
  const chip = (on: boolean) => `rounded-full border px-3 py-1 ${on ? "border-primary bg-primary text-primary-foreground" : "bg-card"}`;
  const q = term ? `&q=${encodeURIComponent(term)}` : "";

  return (
    <div className="grid max-w-6xl gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Maintenance</h1>
        <p className="text-sm text-muted-foreground">What is under warranty and until when. Check here before paying for a repair.</p>
      </div>
      <MaintenanceTabs current="warranties" />
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {FILTERS.map((f) => (
          <Link key={f.key} href={`/maintenance/warranties?show=${f.key}${q}`} aria-current={filter.key === f.key ? "page" : undefined}
            className={chip(filter.key === f.key)}>
            {f.label} ({all.filter((w) => f.match(w.status)).length})
          </Link>
        ))}
        <form method="get" role="search" className="ml-auto">
          <input type="hidden" name="show" value={filter.key} />
          <Input name="q" type="search" defaultValue={term ?? ""} placeholder="Unit, coverage, vendor, #" aria-label="Search warranties"
            className="h-7 w-56" />
        </form>
      </div>

      {canEdit && (
        <details className="rounded-xl border bg-card p-4">
          <summary className="cursor-pointer text-sm font-medium">Add warranty</summary>
          <div className="mt-3 max-w-3xl">
            <WarrantyForm assets={assets.map((a) => ({ value: a.value, label: a.label }))} today={today}
              vendors={vendors.map((v) => ({ id: v.id, name: v.name }))} canAddVendor />
          </div>
        </details>
      )}

      <Card>
        <CardContent>
          {rows.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {all.length === 0 ? "No warranties yet." : "No warranties match."}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Truck / trailer</TableHead>
                  <TableHead>Covers</TableHead>
                  <TableHead>Given by</TableHead>
                  <TableHead>Started</TableHead>
                  <TableHead>Ends</TableHead>
                  <TableHead>Left</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((w) => (
                  <TableRow key={w.id} data-testid={`warranty-${w.assetLabel}-${w.coverage}`}>
                    <TableCell><Link href={w.assetHref} className="hover:underline">{w.assetLabel}</Link></TableCell>
                    <TableCell>
                      <Link href={`/maintenance/warranties/${w.id}`} className="font-medium hover:underline">
                        {WARRANTY_COVERAGE_LABELS[w.coverage]}
                      </Link>
                      {w.description && <div className="max-w-64 truncate text-xs text-muted-foreground">{w.description}</div>}
                    </TableCell>
                    <TableCell>
                      {w.vendorName ?? "—"}
                      {w.warranty_number && <div className="text-xs text-muted-foreground">#{w.warranty_number}</div>}
                    </TableCell>
                    <TableCell>{formatCalendarDate(w.starts_on)}</TableCell>
                    <TableCell>{warrantyLimitText(w)}</TableCell>
                    <TableCell className="text-muted-foreground">{warrantyLeftText(w) || "—"}</TableCell>
                    <TableCell><WarrantyStatusPill status={w.status} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          <p className="mt-3 text-xs text-muted-foreground">
            Miles are measured against the estimated odometer (hubodometer for trailers); reefer hours against the last reading.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
