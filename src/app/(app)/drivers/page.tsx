import Link from "next/link";
import { matchesTerm, searchTerm } from "@/lib/text-search";
import { Suspense } from "react";
import { ComplianceSummary } from "@/components/expiry-badges";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requirePermission } from "@/lib/auth";
import { formatCalendarDate, todayIn } from "@/lib/dates";
import { driverCompliance } from "@/modules/drivers/compliance";
import { DriverStatusBadge } from "@/modules/drivers/components/status-badge";
import { DRIVER_STATUSES, DRIVER_STATUS_LABELS, DRIVER_TYPE_LABELS, ROUTE_TYPE_LABELS, TAX_CLASSIFICATION_LABELS, type DriverStatus } from "@/modules/drivers/labels";
import { canEditDrivers } from "@/modules/drivers/permissions";
import { listDrivers } from "@/modules/drivers/queries";
import { ListFilters, PageLoading } from "@/modules/fleet/components/asset-page";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { listPeople, listTeams } from "@/modules/dispatch-teams/queries";
import { coveredDispatchers, leadsATeam } from "@/modules/dispatch-teams/scope";

export const metadata = { title: "Drivers · Fleet Manage Pro" };

const STATUS_OPTIONS = DRIVER_STATUSES.map((s) => [s, DRIVER_STATUS_LABELS[s]] as const);

export default function DriversPage({ searchParams }: PageProps<"/drivers">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <Drivers searchParams={searchParams} />
    </Suspense>
  );
}

async function Drivers({ searchParams }: Pick<PageProps<"/drivers">, "searchParams">) {
  const { user, active } = await requirePermission("drivers.view");
  const sp = await searchParams;
  const status = DRIVER_STATUSES.includes(sp.status as DriverStatus) ? (sp.status as DriverStatus) : undefined;
  const includeArchived = sp.archived === "1";
  const term = searchTerm(sp.q);
  const [allDrivers, teams, people] = await Promise.all([
    listDrivers(active.organizationId, { status, includeArchived }),
    listTeams(active.organizationId),
    listPeople(active.organizationId),
  ]);
  const nameOf = new Map(people.map((p) => [p.userId, p.name]));
  // The dispatcher filter is shown to whoever sees more than their own drivers.
  const seesAll = active.permissions.has("dispatch.see_all");
  const dispatcherOptions = seesAll
    ? people
    : leadsATeam(user.id, teams) ? people.filter((p) => coveredDispatchers(user.id, teams).has(p.userId)) : [];
  const dispatcher = typeof sp.dispatcher === "string" && (sp.dispatcher === "none" || nameOf.has(sp.dispatcher)) ? sp.dispatcher : "";
  const drivers = allDrivers
    .filter((d) => !dispatcher || (dispatcher === "none" ? !d.dispatcher_id : d.dispatcher_id === dispatcher))
    .filter((d) => matchesTerm([d.first_name, d.last_name, d.phone, d.email, d.cdl_number, d.default_truck?.unit_number,
      d.dispatcher_id ? nameOf.get(d.dispatcher_id) : null], term));
  const today = todayIn(active.timezone);

  return (
    <div className="grid max-w-6xl gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Drivers</h1>
        {canEditDrivers(active.permissions) && <Link href="/drivers/new" className={buttonVariants()}>Add driver</Link>}
      </div>
      <ListFilters status={status} includeArchived={includeArchived} statusOptions={STATUS_OPTIONS} search={term}
        searchPlaceholder="Name, phone, CDL #, truck"
        extra={dispatcherOptions.length > 0 && (
          <NativeSelect name="dispatcher" defaultValue={dispatcher} aria-label="Filter by dispatcher" size="sm" className="min-w-44">
            <NativeSelectOption value="">All dispatchers</NativeSelectOption>
            {seesAll && <NativeSelectOption value="none">No dispatcher</NativeSelectOption>}
            {[...dispatcherOptions].sort((a, b) => a.name.localeCompare(b.name)).map((p) => (
              <NativeSelectOption key={p.userId} value={p.userId}>{p.name}</NativeSelectOption>
            ))}
          </NativeSelect>
        )} />
      <Card>
        <CardContent>
          {drivers.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {status || includeArchived || term || dispatcher ? "No drivers match these filters." : "No drivers yet."}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead>Truck</TableHead>
                  <TableHead>Dispatcher</TableHead>
                  <TableHead>CDL expires</TableHead>
                  <TableHead>Medical expires</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Compliance</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {drivers.map((d) => {
                  const name = `${d.first_name} ${d.last_name}`;
                  return (
                    <TableRow key={d.id} data-testid={`driver-${d.last_name}-${d.first_name}`}>
                      <TableCell className="font-medium">
                        <Link href={`/drivers/${d.id}`} className="hover:underline">{name}</Link>
                      </TableCell>
                      <TableCell>
                        {DRIVER_TYPE_LABELS[d.driver_type]}
                        {(d.tax_classification || d.route_type) && (
                          <div className="text-xs text-muted-foreground">
                            {[d.tax_classification && TAX_CLASSIFICATION_LABELS[d.tax_classification], d.route_type && ROUTE_TYPE_LABELS[d.route_type]]
                              .filter(Boolean).join(" · ")}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>{d.phone ?? "—"}</TableCell>
                      <TableCell>
                        {d.default_truck ? (
                          <Link href={`/trucks/${d.default_truck.id}`} className="hover:underline">{d.default_truck.unit_number}</Link>
                        ) : "—"}
                      </TableCell>
                      <TableCell>{d.dispatcher_id ? nameOf.get(d.dispatcher_id) ?? "—" : "—"}</TableCell>
                      <TableCell>{formatCalendarDate(d.cdl_expires_on)}</TableCell>
                      <TableCell>{formatCalendarDate(d.medical_card_expires_on)}</TableCell>
                      <TableCell><DriverStatusBadge status={d.status} archived={!!d.archived_at} /></TableCell>
                      <TableCell><ComplianceSummary items={driverCompliance(d, today)} /></TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
