import Link from "next/link";
import { Input } from "@/components/ui/input";
import { searchTerm } from "@/lib/text-search";
import { pickupDateRange } from "@/modules/dispatch/load-filters";
import { Suspense } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requirePermission } from "@/lib/auth";
import { formatMiles } from "@/lib/miles";
import { formatCents } from "@/lib/money";
import { formatInZone } from "@/lib/zoned-time";
import { loadRevenueCents, revenuePerMileCents, totalMiles } from "@/modules/dispatch/calculations";
import { LoadStatusBadge } from "@/modules/dispatch/components/status-badge";
import { LOAD_STATUSES, LOAD_STATUS_LABELS, type LoadStatus } from "@/modules/dispatch/labels";
import { type LoadStop, listLoads, loadFormOptions } from "@/modules/dispatch/queries";
import { canEditLoads } from "@/modules/dispatch/status";
import { PageLoading } from "@/modules/fleet/components/asset-page";
import { listPeople, listTeams } from "@/modules/dispatch-teams/queries";
import { coveredDispatchers, leadsATeam } from "@/modules/dispatch-teams/scope";

export const metadata = { title: "Loads · Fleet Manage Pro" };

const pick = (v: string | string[] | undefined) => (typeof v === "string" && v ? v : undefined);

export default function LoadsPage({ searchParams }: PageProps<"/loads">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <Loads searchParams={searchParams} />
    </Suspense>
  );
}

function StopCell({ stop }: { stop?: LoadStop }) {
  if (!stop) return <span className="text-muted-foreground">—</span>;
  return (
    <div>
      <div>{stop.city}, {stop.state}</div>
      {stop.appointment_start && (
        <div className="text-xs text-muted-foreground">{formatInZone(stop.appointment_start, stop.timezone)}</div>
      )}
    </div>
  );
}

async function Loads({ searchParams }: Pick<PageProps<"/loads">, "searchParams">) {
  const { user, active } = await requirePermission("loads.view");
  const sp = await searchParams;
  const [teams, people] = await Promise.all([listTeams(active.organizationId), listPeople(active.organizationId)]);
  const nameOf = new Map(people.map((p) => [p.userId, p.name]));
  // The dispatcher filter is for whoever sees more than their own loads.
  const seesAll = active.permissions.has("dispatch.see_all");
  const dispatcherOptions = (seesAll
    ? people
    : leadsATeam(user.id, teams) ? people.filter((p) => coveredDispatchers(user.id, teams).has(p.userId)) : [])
    .slice().sort((a, b) => a.name.localeCompare(b.name));
  const dispatcherParam = pick(sp.dispatcher);
  const dispatcherId = dispatcherParam === "none" || (dispatcherParam && nameOf.has(dispatcherParam)) ? dispatcherParam : undefined;
  const status = LOAD_STATUSES.includes(sp.status as LoadStatus) ? (sp.status as LoadStatus) : undefined;
  const term = searchTerm(sp.q);
  const range = pickupDateRange(sp.from, sp.to);
  const filter = { search: term ?? undefined, pickupFrom: range.from, pickupTo: range.to, timeZone: active.timezone, status, customerId: pick(sp.customer), truckId: pick(sp.truck), driverId: pick(sp.driver), dispatcherId };
  const [loads, options] = await Promise.all([listLoads(active.organizationId, filter), loadFormOptions(active.organizationId)]);
  const filtered = [filter.search, filter.pickupFrom, filter.pickupTo, filter.status, filter.customerId, filter.truckId, filter.driverId, filter.dispatcherId].some(Boolean);

  return (
    <div className="grid max-w-7xl gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Loads</h1>
        {canEditLoads(active.permissions) && <Link href="/loads/new" className={buttonVariants()}>New load</Link>}
      </div>
      <form method="get" role="search" className="flex flex-wrap items-center gap-3 text-sm">
        <Input name="q" type="search" defaultValue={term ?? ""} placeholder="Load #, pickup #, PO, city, customer"
          aria-label="Search this list" className="h-7 w-64" />
        <NativeSelect name="status" defaultValue={status ?? ""} aria-label="Filter by status" size="sm" className="min-w-36">
          <NativeSelectOption value="">All statuses</NativeSelectOption>
          {LOAD_STATUSES.map((s) => <NativeSelectOption key={s} value={s}>{LOAD_STATUS_LABELS[s]}</NativeSelectOption>)}
        </NativeSelect>
        <NativeSelect name="customer" defaultValue={filter.customerId ?? ""} aria-label="Filter by customer" size="sm" className="min-w-44">
          <NativeSelectOption value="">All customers</NativeSelectOption>
          {options.customers.map((c) => <NativeSelectOption key={c.id} value={c.id}>{c.label}</NativeSelectOption>)}
        </NativeSelect>
        <NativeSelect name="truck" defaultValue={filter.truckId ?? ""} aria-label="Filter by truck" size="sm" className="min-w-32">
          <NativeSelectOption value="">All trucks</NativeSelectOption>
          {options.trucks.map((t) => <NativeSelectOption key={t.id} value={t.id}>{t.label}</NativeSelectOption>)}
        </NativeSelect>
        <NativeSelect name="driver" defaultValue={filter.driverId ?? ""} aria-label="Filter by driver" size="sm" className="min-w-40">
          <NativeSelectOption value="">All drivers</NativeSelectOption>
          {options.drivers.map((d) => <NativeSelectOption key={d.id} value={d.id}>{d.label}</NativeSelectOption>)}
        </NativeSelect>
        {dispatcherOptions.length > 0 && (
          <NativeSelect name="dispatcher" defaultValue={dispatcherId ?? ""} aria-label="Filter by dispatcher" size="sm" className="min-w-40">
            <NativeSelectOption value="">All dispatchers</NativeSelectOption>
            {seesAll && <NativeSelectOption value="none">No dispatcher</NativeSelectOption>}
            {dispatcherOptions.map((p) => <NativeSelectOption key={p.userId} value={p.userId}>{p.name}</NativeSelectOption>)}
          </NativeSelect>
        )}
        <label className="flex items-center gap-1.5">
          <span className="text-muted-foreground">Pickup from</span>
          <Input name="from" type="date" defaultValue={range.from ?? ""} aria-label="Pickup from" className="h-7 w-36" />
        </label>
        <label className="flex items-center gap-1.5">
          <span className="text-muted-foreground">to</span>
          <Input name="to" type="date" defaultValue={range.to ?? ""} aria-label="Pickup to" className="h-7 w-36" />
        </label>
        <Button type="submit" size="sm" variant="outline">Apply</Button>
        {filtered && <Link href="/loads" className="text-muted-foreground hover:underline">Clear</Link>}
      </form>
      <Card>
        <CardContent>
          {loads.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">{filtered ? "No loads match these filters." : "No loads yet."}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Load #</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Pickup</TableHead>
                  <TableHead>Delivery</TableHead>
                  <TableHead>Truck</TableHead>
                  <TableHead>Driver</TableHead>
                  <TableHead>Dispatcher</TableHead>
                  <TableHead className="text-right">Revenue</TableHead>
                  <TableHead className="text-right">Miles</TableHead>
                  <TableHead className="text-right">RPM</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loads.map((l) => {
                  const revenue = loadRevenueCents(l, l.accessorials);
                  const miles = totalMiles(l);
                  const rpm = revenuePerMileCents(revenue, miles);
                  const pickup = l.stops.find((s) => s.stop_type === "pickup");
                  const delivery = l.stops.findLast((s) => s.stop_type === "delivery");
                  return (
                    <TableRow key={l.id} data-testid={`load-${l.load_number}`}>
                      <TableCell className="font-medium">
                        <Link href={`/loads/${l.id}`} className="hover:underline">{l.load_number}</Link>
                      </TableCell>
                      <TableCell><LoadStatusBadge status={l.status} /></TableCell>
                      <TableCell className="max-w-48 truncate">{l.customer?.name ?? "—"}</TableCell>
                      <TableCell><StopCell stop={pickup} /></TableCell>
                      <TableCell><StopCell stop={delivery} /></TableCell>
                      <TableCell>{l.truck?.unit_number ?? <span className="text-muted-foreground">—</span>}</TableCell>
                      <TableCell>
                        {l.drivers.map((d) => d.driver && `${d.driver.first_name} ${d.driver.last_name}`).filter(Boolean).join(" & ") ||
                          <span className="text-muted-foreground">—</span>}
                      </TableCell>
                      <TableCell>{l.dispatcher_id ? nameOf.get(l.dispatcher_id) ?? "—" : <span className="text-muted-foreground">—</span>}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatCents(revenue)}</TableCell>
                      <TableCell className="text-right tabular-nums">{miles ? formatMiles(miles) : "—"}</TableCell>
                      <TableCell className="text-right tabular-nums">{rpm === null ? "—" : formatCents(rpm)}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
          {loads.length === 200 && (
            <p className="pt-3 text-xs text-muted-foreground">Showing the 200 most recent loads. Use the filters to narrow down.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
