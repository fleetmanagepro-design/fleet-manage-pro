import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { BackLink } from "@/components/back-link";
import { buttonVariants } from "@/components/ui/button";
import { requirePermission } from "@/lib/auth";
import { formatCalendarDate } from "@/lib/dates";
import { formatMiles } from "@/lib/miles";
import { formatInZone } from "@/lib/zoned-time";
import { listMembers } from "@/modules/accounts/queries";
import { DetailList, PageLoading, SectionCard } from "@/modules/fleet/components/asset-page";
import { IssuePriorityPill, IssueStatusPill } from "@/modules/maintenance/components/issue-bits";
import { CloseIssueForm, EditIssueForm, ReopenIssueButton } from "@/modules/maintenance/components/issue-forms";
import { getIssue } from "@/modules/maintenance/issue-queries";
import { canEditMaintenance } from "@/modules/maintenance/permissions";

export const metadata = { title: "Issue · Fleet Manage Pro" };

export default function IssuePage({ params }: PageProps<"/maintenance/issues/[id]">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <IssueDetail params={params} />
    </Suspense>
  );
}

async function IssueDetail({ params }: Pick<PageProps<"/maintenance/issues/[id]">, "params">) {
  const { active } = await requirePermission("fleet.view");
  const id = z.uuid().safeParse((await params).id);
  const issue = id.success ? await getIssue(active.organizationId, id.data) : null;
  if (!issue) notFound();
  const members = await listMembers(active.organizationId);
  const who = (uid: string | null) => (uid ? members.find((m) => m.userId === uid)?.name ?? "Former member" : "—");
  const canEdit = canEditMaintenance(active.permissions);
  const open = issue.status === "open";
  const asset = `${issue.asset_type}:${issue.truck_id ?? issue.trailer_id}`;

  return (
    <div className="grid max-w-5xl gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <BackLink fallback="/maintenance/issues" />
          <h1 className="flex flex-wrap items-center gap-3 text-2xl font-semibold tracking-tight">
            {issue.issue_number}
            <IssueStatusPill status={issue.status} />
            <IssuePriorityPill priority={issue.priority} />
          </h1>
          <p className="text-sm text-muted-foreground">
            <Link href={issue.assetHref} className="hover:underline">{issue.assetLabel}</Link> · {issue.title}
          </p>
        </div>
        {canEdit && open && !issue.work_order_id && (
          <Link href={`/maintenance/new?asset=${asset}&issue=${issue.id}`} className={buttonVariants()}>Create work order</Link>
        )}
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="grid gap-5">
          <SectionCard title="Details">
            <DetailList rows={[
              ["Problem", issue.title],
              ["Details", issue.description],
              ["Reported", `${formatCalendarDate(issue.reported_on)} by ${who(issue.reported_by)}`],
              ["Odometer", issue.odometer === null ? null : `${formatMiles(issue.odometer)} mi`],
              ["Work order", issue.work_order_id
                ? <Link key="wo" href={`/maintenance/${issue.work_order_id}`} className="hover:underline">{issue.workOrderNumber}</Link>
                : null],
              ...(issue.resolved_at ? [[
                issue.status === "dismissed" ? "Dismissed" : "Resolved",
                `${formatInZone(issue.resolved_at, active.timezone)} by ${who(issue.resolved_by)}${issue.resolution_note ? ` — ${issue.resolution_note}` : ""}`,
              ] as [string, string]] : []),
            ]} />
          </SectionCard>
          {canEdit && open && (
            <SectionCard title="Edit"><EditIssueForm issue={issue} /></SectionCard>
          )}
        </div>

        {canEdit && (
          <div className="grid gap-5">
            {open ? (
              <>
                <SectionCard title="Resolve" description={issue.work_order_id ? "Or close its work order: that resolves it too." : undefined}>
                  <CloseIssueForm id={issue.id} kind="resolve" />
                </SectionCard>
                <SectionCard title="Dismiss" description="Not a real problem, or a duplicate.">
                  <CloseIssueForm id={issue.id} kind="dismiss" />
                </SectionCard>
              </>
            ) : (
              <SectionCard title="Reopen"><ReopenIssueButton id={issue.id} /></SectionCard>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
