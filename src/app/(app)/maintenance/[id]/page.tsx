import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { BackLink } from "@/components/back-link";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requirePermission } from "@/lib/auth";
import { formatCalendarDate, formatDate, todayIn } from "@/lib/dates";
import { formatMiles } from "@/lib/miles";
import { formatCents } from "@/lib/money";
import { DocumentsSection } from "@/modules/documents/components/documents-section";
import { DetailList, PageLoading, SectionCard } from "@/modules/fleet/components/asset-page";
import { defaultDowntimeDays } from "@/modules/maintenance/calculations";
import {
  AddLineForm,
  CloseWorkOrderForm,
  RemoveLineButton,
  VoidWorkOrderForm,
} from "@/modules/maintenance/components/work-order-controls";
import { WorkOrderStatusPill } from "@/modules/maintenance/components/work-order-table";
import { LINE_TYPE_LABELS, WORK_ORDER_TYPE_LABELS } from "@/modules/maintenance/labels";
import { canEditMaintenance } from "@/modules/maintenance/permissions";
import { getWorkOrder } from "@/modules/maintenance/queries";
import { listIssues } from "@/modules/maintenance/issue-queries";
import { IssueStatusPill } from "@/modules/maintenance/components/issue-bits";
import { getWarranty } from "@/modules/maintenance/warranty-queries";
import { WARRANTY_COVERAGE_LABELS } from "@/modules/maintenance/warranties";

export const metadata = { title: "Work order · Fleet Manage Pro" };

export default function WorkOrderPage({ params }: PageProps<"/maintenance/[id]">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <WorkOrder params={params} />
    </Suspense>
  );
}

async function WorkOrder({ params }: Pick<PageProps<"/maintenance/[id]">, "params">) {
  const { active } = await requirePermission("maintenance.view");
  const id = z.uuid().safeParse((await params).id);
  const wo = id.success ? await getWorkOrder(active.organizationId, id.data) : null;
  if (!wo) notFound();
  const today = todayIn(active.timezone);
  const open = wo.status === "open";
  const editable = open && canEditMaintenance(active.permissions);
  const assetHref = wo.asset_type === "truck" ? `/trucks/${wo.truck_id}` : `/trailers/${wo.trailer_id}`;
  const t = wo.totals;

  return (
    <div className="grid max-w-5xl gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <BackLink fallback="/maintenance" />
          <h1 className="flex flex-wrap items-center gap-3 text-2xl font-semibold tracking-tight">
            {wo.work_order_number}
            <WorkOrderStatusPill status={wo.status} />
          </h1>
          <p className="text-sm text-muted-foreground">
            <Link href={assetHref} className="hover:underline">{wo.assetLabel}</Link> · {WORK_ORDER_TYPE_LABELS[wo.wo_type]}
          </p>
        </div>
        {editable && <Link href={`/maintenance/${wo.id}/edit`} className={buttonVariants({ variant: "outline" })}>Edit</Link>}
      </div>

      {wo.status === "voided" && (
        <p role="note" className="rounded-lg border border-[var(--tone-neutral-fg)]/20 bg-[var(--tone-neutral-bg)] px-4 py-3 text-sm">
          Voided {wo.voided_at ? formatDate(wo.voided_at, active.timezone) : ""}: {wo.void_reason}. Its cost no longer counts.
        </p>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="grid gap-5">
          <SectionCard title="Work">
            <p className="text-sm whitespace-pre-line">{wo.description}</p>
            {wo.notes && <p className="mt-3 text-sm whitespace-pre-line text-muted-foreground">{wo.notes}</p>}
            <Suspense fallback={null}>
              <FixesIssues organizationId={active.organizationId} workOrderId={wo.id} />
            </Suspense>
          </SectionCard>

          <SectionCard title="Parts, labor and fees" description={open ? "Lines can change while the work order is open." : undefined}>
            {wo.lines.length === 0 ? (
              <p className="text-sm text-muted-foreground">No lines yet.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Line</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead className="text-right">Qty</TableHead>
                    <TableHead className="text-right">Unit cost</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    {editable && <TableHead><span className="sr-only">Remove</span></TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {wo.lines.map((l) => (
                    <TableRow key={l.id} data-testid="wo-line">
                      <TableCell>{LINE_TYPE_LABELS[l.line_type]}</TableCell>
                      <TableCell className="whitespace-normal">{l.description}</TableCell>
                      <TableCell className="text-right">{l.quantity}</TableCell>
                      <TableCell className="text-right">{formatCents(l.unit_cost_cents)}</TableCell>
                      <TableCell className="text-right">{formatCents(l.total_cents ?? 0)}</TableCell>
                      {editable && <TableCell className="text-right"><RemoveLineButton id={l.id} label={l.description} /></TableCell>}
                    </TableRow>
                  ))}
                </TableBody>
                <TableFooter>
                  <TableRow>
                    <TableCell colSpan={4} className="text-right font-medium">Total</TableCell>
                    <TableCell className="text-right font-semibold" data-testid="wo-total">{formatCents(t.totalCents)}</TableCell>
                    {editable && <TableCell />}
                  </TableRow>
                </TableFooter>
              </Table>
            )}
            {editable && <div className="mt-4 border-t pt-4"><AddLineForm workOrderId={wo.id} /></div>}
          </SectionCard>

          <SectionCard title="Documents" description="Shop invoice, estimate, photos. PDF, JPG or PNG; private to your company.">
            <Suspense fallback={<PageLoading />}>
              <DocumentsSection organizationId={active.organizationId} permissions={active.permissions} entity="work_order"
                entityId={wo.id} timeZone={active.timezone} today={today} readOnly={wo.status === "voided"} />
            </Suspense>
          </SectionCard>
        </div>

        <div className="grid gap-5">
          <SectionCard title="Details">
            <DetailList rows={[
              ["Vendor", wo.in_house ? "In house" : (wo.vendorName ?? "—")],
              ...(wo.warranty_id ? [["Warranty", (
                <Suspense key="w" fallback="…">
                  <WarrantyLink organizationId={active.organizationId} today={today} id={wo.warranty_id} claim={wo.warranty_claim_number} />
                </Suspense>
              )] as [string, React.ReactNode]] : []),
              ["Opened", formatCalendarDate(wo.opened_on)],
              ["Closed", wo.closed_on ? formatCalendarDate(wo.closed_on) : "—"],
              [wo.asset_type === "truck" ? "Odometer" : "Hubodometer", wo.odometer_at_service != null ? `${formatMiles(wo.odometer_at_service)} mi` : "—"],
              ["Downtime", wo.downtime_days != null ? `${wo.downtime_days} days` : "—"],
              ["Parts", formatCents(t.partsCents)],
              ["Labor", formatCents(t.laborCents)],
              ["Fees", formatCents(t.feesCents)],
              ["Total", <strong key="t">{formatCents(t.totalCents)}</strong>],
            ]} />
          </SectionCard>
          {editable && (
            <SectionCard title="Close" description="When the work is done. The truck or trailer goes back to Active if nothing else is open.">
              <CloseWorkOrderForm id={wo.id} today={today} openedOn={wo.opened_on} odometer={wo.odometer_at_service}
                defaultDowntime={defaultDowntimeDays(wo.opened_on, today)} />
            </SectionCard>
          )}
          {wo.status !== "voided" && canEditMaintenance(active.permissions) && (
            <SectionCard title="Void" description="Entered by mistake? Voiding keeps the record; it just stops counting.">
              <VoidWorkOrderForm id={wo.id} />
            </SectionCard>
          )}
        </div>
      </div>
    </div>
  );
}

/** The issues this work order fixes (0014a): closing it resolves them. */
async function FixesIssues({ organizationId, workOrderId }: { organizationId: string; workOrderId: string }) {
  const issues = await listIssues(organizationId, { workOrderId });
  if (issues.length === 0) return null;
  return (
    <ul className="mt-3 grid gap-1 border-t pt-3 text-sm" data-testid="wo-issues">
      {issues.map((i) => (
        <li key={i.id} className="flex flex-wrap items-center gap-2">
          <span className="text-muted-foreground">Fixes</span>
          <Link href={`/maintenance/issues/${i.id}`} className="font-medium hover:underline">{i.issue_number}</Link>
          <span>{i.title}</span>
          <IssueStatusPill status={i.status} />
        </li>
      ))}
    </ul>
  );
}

/** The warranty this repair is under (0015a), with the claim number. */
async function WarrantyLink({ organizationId, today, id, claim }: { organizationId: string; today: string; id: string; claim: string | null }) {
  const w = await getWarranty(organizationId, today, id);
  if (!w) return <span>—</span>;
  return (
    <span data-testid="wo-warranty">
      <Link href={`/maintenance/warranties/${w.id}`} className="hover:underline">{WARRANTY_COVERAGE_LABELS[w.coverage]}</Link>
      {claim ? ` · claim ${claim}` : ""}
    </span>
  );
}
