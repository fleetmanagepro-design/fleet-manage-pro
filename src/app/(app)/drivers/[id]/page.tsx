import Link from "next/link";
import { BackLink } from "@/components/back-link";
import { DocumentsSection } from "@/modules/documents/components/documents-section";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { ComplianceList } from "@/components/expiry-badges";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requirePermission } from "@/lib/auth";
import { addDays, formatCalendarDate, mondayOf, todayIn } from "@/lib/dates";
import { driverCompliance, isBlockedFromDriving } from "@/modules/drivers/compliance";
import {
  DeductionForm,
  DeletePayRuleButton,
  DriverArchiveForm,
  EndDeductionButton,
  PayRuleForm,
} from "@/modules/drivers/components/pay-rule-controls";
import { DriverStatusBadge } from "@/modules/drivers/components/status-badge";
import {
  DRIVER_TYPE_LABELS, ENDORSEMENT_LABELS, RESTRICTION_LABELS, ROUTE_TYPE_LABELS, TAX_CLASSIFICATION_LABELS, describeCodes,
} from "@/modules/drivers/labels";
import { listDocuments } from "@/modules/documents/queries";
import { DOC_TYPE_LABELS } from "@/modules/documents/rules";
import { DqChecklist } from "@/modules/documents/components/dq-checklist";
import { CommentsSection } from "@/modules/comments/components/comments-section";
import { describeExtras, describePayRule, isRuleLocked, ruleInEffect } from "@/modules/drivers/pay-rules";
import { canEditDrivers, canViewPay } from "@/modules/drivers/permissions";
import { getDriver, listDeductions, listPayRules } from "@/modules/drivers/queries";
import { listDriverStatements } from "@/modules/drivers/statement-queries";
import { describeDeduction } from "@/modules/drivers/calculations";
import { formatCents } from "@/lib/money";
import { DetailList, PageLoading, SectionCard } from "@/modules/fleet/components/asset-page";
import { DriverDispatcherForm } from "@/modules/dispatch-teams/components/team-forms";
import { listPeople, listTeams } from "@/modules/dispatch-teams/queries";
import { canChangeDispatcher, dispatcherChoices } from "@/modules/dispatch-teams/scope";

export const metadata = { title: "Driver · Fleet Manage Pro" };

export default function DriverPage({ params }: PageProps<"/drivers/[id]">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <DriverDetail params={params} />
    </Suspense>
  );
}

async function DriverDetail({ params }: Pick<PageProps<"/drivers/[id]">, "params">) {
  const { user, active } = await requirePermission("drivers.view");
  const id = z.uuid().safeParse((await params).id);
  const driver = id.success ? await getDriver(active.organizationId, id.data) : null;
  if (!driver) notFound();
  const today = todayIn(active.timezone);
  // Driver documents with an expiry date count toward compliance (decision of 12/03/2026).
  const driverDocs = await listDocuments(active.organizationId, "driver", driver.id);
  const documents = driverDocs
    .filter((d) => d.expires_on && !d.archived_at)
    .map((d) => ({ id: d.id, label: DOC_TYPE_LABELS[d.doc_type] ?? d.doc_type, expires_on: d.expires_on! }));
  const compliance = driverCompliance(driver, today, documents);
  const archived = !!driver.archived_at;
  const name = `${driver.first_name} ${driver.last_name}`;
  const editable = canEditDrivers(active.permissions);
  const [teams, people] = await Promise.all([listTeams(active.organizationId), listPeople(active.organizationId)]);
  const canManageTeams = active.permissions.has("dispatch.teams");
  const dispatcherName = driver.dispatcher_id ? people.find((p) => p.userId === driver.dispatcher_id)?.name ?? "—" : null;
  const changeDispatcher = !archived
    && canChangeDispatcher({ userId: user.id, canManageTeams, teams, currentDispatcher: driver.dispatcher_id });

  return (
    <div className="grid max-w-5xl gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <BackLink fallback="/drivers" />
          <h1 className="flex flex-wrap items-center gap-3 text-2xl font-semibold tracking-tight">
            {name}
            <DriverStatusBadge status={driver.status} archived={archived} />
          </h1>
          <p className="text-sm text-muted-foreground">
            {DRIVER_TYPE_LABELS[driver.driver_type]}
            {driver.tax_classification ? ` · ${TAX_CLASSIFICATION_LABELS[driver.tax_classification]}` : ""}
            {driver.route_type ? ` · ${ROUTE_TYPE_LABELS[driver.route_type]}` : ""}
          </p>
        </div>
        {editable && (
          <div className="flex items-start gap-2">
            {!archived && <Link href={`/drivers/${driver.id}/edit`} className={buttonVariants({ variant: "outline" })}>Edit</Link>}
            <DriverArchiveForm id={driver.id} archived={archived} name={name} />
          </div>
        )}
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <SectionCard title="Details">
          <DetailList
            rows={[
              ["Dispatcher", changeDispatcher ? (
                <DriverDispatcherForm key="dispatcher" driverId={driver.id} current={driver.dispatcher_id} allowNone={canManageTeams}
                  people={dispatcherChoices({ userId: user.id, canManageTeams, teams, members: people })} />
              ) : dispatcherName],
              ["Phone", driver.phone],
              ["Email", driver.email],
              ["Hire date", driver.hire_date ? formatCalendarDate(driver.hire_date) : null],
              ["W-2 / 1099", driver.tax_classification ? TAX_CLASSIFICATION_LABELS[driver.tax_classification] : "Not set"],
              ["Driving", driver.route_type ? ROUTE_TYPE_LABELS[driver.route_type] : null],
              ["CDL", driver.cdl_number ? `${driver.cdl_number} (${driver.cdl_state}${driver.cdl_class ? `, class ${driver.cdl_class}` : ""})` : null],
              ["Endorsements", describeCodes(driver.endorsements, ENDORSEMENT_LABELS)],
              ["Restrictions", describeCodes(driver.restrictions, RESTRICTION_LABELS)],
              ["Last MVR", driver.mvr_checked_on ? formatCalendarDate(driver.mvr_checked_on) : null],
              ["Last Clearinghouse query", driver.clearinghouse_checked_on ? formatCalendarDate(driver.clearinghouse_checked_on) : null],
              ["PSP report", driver.psp_checked_on ? formatCalendarDate(driver.psp_checked_on) : null],
              ["Default truck", driver.default_truck ? (
                <Link key="truck" href={`/trucks/${driver.default_truck.id}`} className="hover:underline">
                  {driver.default_truck.unit_number}
                </Link>
              ) : null],
              ["Default trailer", driver.default_trailer ? (
                <Link key="trailer" href={`/trailers/${driver.default_trailer.id}`} className="hover:underline">
                  {driver.default_trailer.unit_number}
                </Link>
              ) : null],
              ["Emergency contact", [driver.emergency_contact_name, driver.emergency_contact_phone].filter(Boolean).join(" · ") || null],
              ["Notes", driver.notes],
            ]}
          />
        </SectionCard>

        <SectionCard title="Compliance" description="Warned 60 and 30 days before expiry.">
          <div className="grid gap-3">
            <ComplianceList items={compliance} />
            {isBlockedFromDriving(compliance) && (
              <Badge variant="destructive">Can&apos;t be dispatched until renewed</Badge>
            )}
          </div>
        </SectionCard>

        {canViewPay(active.permissions) && (
          <SectionCard title="Pay" description="A raise is a new rule with a start date. Rules already in effect are kept as history.">
            <Suspense fallback={<PageLoading />}>
              <PayRules organizationId={active.organizationId} driverId={driver.id} today={today} editable={editable && !archived}
                defaultType={driver.driver_type === "owner_operator" ? "percent" : "per_mile"} />
            </Suspense>
          </SectionCard>
        )}

        {canViewPay(active.permissions) && (
          <SectionCard title="Deductions" description="Taken off every weekly statement while active: % of the week's gross or a fixed amount per week.">
            <Suspense fallback={<PageLoading />}>
              <Deductions organizationId={active.organizationId} driverId={driver.id} today={today} editable={editable && !archived} />
            </Suspense>
          </SectionCard>
        )}

        <SectionCard title="Comments">
          <Suspense fallback={<PageLoading />}>
            <CommentsSection organizationId={active.organizationId} entity="driver" entityId={driver.id}
              timeZone={active.timezone} isOwner={active.isOwner} />
          </Suspense>
        </SectionCard>

        <SectionCard title="Qualification file" description="The documents every driver should have on file (FMCSA DQ file).">
          <DqChecklist organizationId={active.organizationId} permissions={active.permissions} driverId={driver.id}
            documents={driverDocs} timeZone={active.timezone} today={today} readOnly={archived} />
        </SectionCard>

        <SectionCard title="Documents" description="CDL, medical card, MVR and other files. PDF, JPG or PNG; private to your company.">
          <Suspense fallback={<PageLoading />}>
            <DocumentsSection organizationId={active.organizationId} permissions={active.permissions} entity="driver" entityId={driver.id}
              timeZone={active.timezone} today={today} readOnly={archived} />
          </Suspense>
        </SectionCard>

        {canViewPay(active.permissions) && (
          <SectionCard title="Pay statements" description="Weekly, Monday–Sunday; loads count in the week they were picked up.">
            <Suspense fallback={<PageLoading />}>
              <Statements organizationId={active.organizationId} driverId={driver.id} today={today} />
            </Suspense>
          </SectionCard>
        )}
      </div>
    </div>
  );
}

async function PayRules({ organizationId, driverId, today, editable, defaultType }: {
  organizationId: string; driverId: string; today: string; editable: boolean; defaultType: "percent" | "per_mile";
}) {
  const rules = await listPayRules(organizationId, driverId);
  const current = ruleInEffect(rules, today);
  return (
    <div className="grid gap-5">
      {rules.length === 0 ? (
        <p className="text-sm text-muted-foreground">No pay rule yet. Add one so pay can be calculated for this driver&apos;s loads.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>From</TableHead>
              <TableHead>Pay</TableHead>
              <TableHead className="text-right"><span className="sr-only">Actions</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rules.map((r) => {
              const locked = isRuleLocked(r, today);
              return (
                <TableRow key={r.id} data-testid={`pay-rule-${r.effective_from}`}>
                  <TableCell className="align-top">
                    {formatCalendarDate(r.effective_from)}
                    <div>
                      {r.id === current?.id && <Badge>Current</Badge>}
                      {!locked && <Badge variant="secondary">Upcoming</Badge>}
                    </div>
                  </TableCell>
                  <TableCell className="whitespace-normal">
                    <div className="font-medium">{describePayRule(r)}</div>
                    {describeExtras(r) && <div className="text-xs text-muted-foreground">{describeExtras(r)}</div>}
                    {r.notes && <div className="text-xs text-muted-foreground">{r.notes}</div>}
                  </TableCell>
                  <TableCell className="text-right align-top">
                    {editable && !locked && <DeletePayRuleButton id={r.id} driverId={driverId} />}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
      {editable && <PayRuleForm driverId={driverId} today={today} defaultType={defaultType} />}
    </div>
  );
}

async function Deductions({ organizationId, driverId, today, editable }: {
  organizationId: string; driverId: string; today: string; editable: boolean;
}) {
  const deductions = await listDeductions(organizationId, driverId);
  return (
    <div className="grid gap-5">
      {deductions.length === 0 ? (
        <p className="text-sm text-muted-foreground">No deductions.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Deduction</TableHead>
              <TableHead>Amount</TableHead>
              <TableHead>Active</TableHead>
              <TableHead className="text-right"><span className="sr-only">Actions</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {deductions.map((d) => {
              const ended = d.ends_on !== null && d.ends_on < today;
              return (
                <TableRow key={d.id} data-testid={`deduction-${d.name}`}>
                  <TableCell className="font-medium">{d.name}</TableCell>
                  <TableCell>{describeDeduction({ ...d, percent: d.percent === null ? null : Number(d.percent), free_miles: d.free_miles === null ? null : Number(d.free_miles) })}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {formatCalendarDate(d.starts_on)} – {d.ends_on ? formatCalendarDate(d.ends_on) : "ongoing"}
                  </TableCell>
                  <TableCell className="text-right">
                    {editable && !ended && d.ends_on === null && <EndDeductionButton id={d.id} driverId={driverId} name={d.name} />}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
      {editable && <DeductionForm driverId={driverId} today={today} />}
    </div>
  );
}

async function Statements({ organizationId, driverId, today }: { organizationId: string; driverId: string; today: string }) {
  const statements = await listDriverStatements(organizationId, driverId);
  const lastWeek = addDays(mondayOf(today), -7);
  return (
    <div className="grid gap-3 text-sm">
      <div className="flex flex-wrap gap-2">
        <Link href={`/statements/${driverId}/${lastWeek}`} className={buttonVariants({ variant: "outline", size: "sm" })}>Last week&apos;s statement</Link>
        <Link href={`/statements/${driverId}/${mondayOf(today)}`} className={buttonVariants({ variant: "outline", size: "sm" })}>This week so far</Link>
      </div>
      {statements.length === 0 ? (
        <p className="text-muted-foreground">No finalized statements yet.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow><TableHead>Week</TableHead><TableHead className="text-right">Loads</TableHead><TableHead className="text-right">Net pay</TableHead><TableHead>Status</TableHead></TableRow>
          </TableHeader>
          <TableBody>
            {statements.map((s) => (
              <TableRow key={s.id} data-testid={`driver-statement-${s.week_start}`}>
                <TableCell><Link href={`/statements/${driverId}/${s.week_start}`} className="hover:underline">{formatCalendarDate(s.week_start)}</Link></TableCell>
                <TableCell className="text-right tabular-nums">{s.load_count}</TableCell>
                <TableCell className="text-right tabular-nums">{formatCents(s.net_cents)}</TableCell>
                <TableCell>{s.voided_at ? <Badge variant="outline">Voided</Badge> : <Badge>Finalized</Badge>}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
