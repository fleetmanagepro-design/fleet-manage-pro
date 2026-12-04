import Link from "next/link";
import { Suspense } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { requirePermission } from "@/lib/auth";
import { formatCalendarDate } from "@/lib/dates";
import { formatCents } from "@/lib/money";
import { matchesTerm, searchTerm } from "@/lib/text-search";
import { PageLoading } from "@/modules/fleet/components/asset-page";
import { MaintenanceTabs } from "@/modules/maintenance/components/maintenance-tabs";
import { VendorArchiveButton, VendorForm } from "@/modules/maintenance/components/vendor-forms";
import { canEditMaintenance } from "@/modules/maintenance/permissions";
import { listVendorRows } from "@/modules/maintenance/queries";

export const metadata = { title: "Vendors · Fleet Manage Pro" };

export default function VendorsPage({ searchParams }: PageProps<"/maintenance/vendors">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <Vendors searchParams={searchParams} />
    </Suspense>
  );
}

/** Service vendors: shops, tire shops, mobile mechanics; with what was spent there. */
async function Vendors({ searchParams }: Pick<PageProps<"/maintenance/vendors">, "searchParams">) {
  const { active } = await requirePermission("maintenance.view");
  const sp = await searchParams;
  const includeArchived = sp.archived === "1";
  const term = searchTerm(sp.q);
  const canEdit = canEditMaintenance(active.permissions);
  const vendors = (await listVendorRows(active.organizationId, includeArchived))
    .filter((v) => matchesTerm([v.name, v.city, v.state, v.phone, v.email], term))
    .sort((a, b) => b.stats.spentCents - a.stats.spentCents || a.name.localeCompare(b.name));

  return (
    <div className="grid max-w-6xl gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">Maintenance</h1>
      <MaintenanceTabs current="vendors" />
      <form method="get" role="search" className="flex flex-wrap items-center gap-3 text-sm">
        <Input name="q" type="search" defaultValue={term ?? ""} placeholder="Name, city, phone" aria-label="Search vendors" className="h-7 w-56" />
        <label className="flex items-center gap-2">
          <input type="checkbox" name="archived" value="1" defaultChecked={includeArchived} />
          Show archived
        </label>
        <Button type="submit" size="sm" variant="outline">Apply</Button>
      </form>

      {canEdit && (
        <details className="rounded-xl border bg-card p-4">
          <summary className="cursor-pointer text-sm font-medium">Add vendor</summary>
          <div className="mt-3"><VendorForm /></div>
        </details>
      )}

      <Card>
        <CardContent className="grid gap-2">
          {vendors.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">{term || includeArchived ? "No vendors match." : "No vendors yet."}</p>
          ) : vendors.map((v) => (
            <div key={v.id} className="grid gap-2 rounded-lg border p-3" data-testid={`vendor-${v.name}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="grid gap-0.5">
                  <span className="font-medium">
                    {v.name}
                    {v.archived_at && <span className="ml-2 text-xs font-normal text-muted-foreground">(archived)</span>}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {[[v.city, v.state].filter(Boolean).join(", "), v.phone, v.email].filter(Boolean).join(" · ") || "No contact details"}
                  </span>
                  {v.notes && <span className="text-xs text-muted-foreground">{v.notes}</span>}
                </div>
                <div className="flex flex-wrap items-center gap-4 text-sm">
                  <Link href={`/maintenance?vendor=${v.id}`} className="hover:underline">
                    {v.stats.workOrders} work order{v.stats.workOrders === 1 ? "" : "s"}{v.stats.open ? ` · ${v.stats.open} open` : ""}
                  </Link>
                  <span className="tabular-nums" title="Closed work orders">Spent {formatCents(v.stats.spentCents)}</span>
                  <span className="text-muted-foreground">{v.stats.lastOn ? `Last ${formatCalendarDate(v.stats.lastOn)}` : "Not used yet"}</span>
                  {canEdit && <VendorArchiveButton id={v.id} name={v.name} archived={!!v.archived_at} />}
                </div>
              </div>
              {canEdit && !v.archived_at && (
                <details>
                  <summary className="cursor-pointer text-xs text-muted-foreground underline">Edit</summary>
                  <div className="mt-2"><VendorForm vendor={v} /></div>
                </details>
              )}
            </div>
          ))}
        </CardContent>
      </Card>
      <p className="text-xs text-muted-foreground">Spent counts closed work orders only; open ones are still running and voided ones never happened.</p>
    </div>
  );
}
