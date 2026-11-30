import Link from "next/link";
import { Suspense } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth";
import { todayIn } from "@/lib/dates";
import { matchesTerm, searchTerm } from "@/lib/text-search";
import { PageLoading } from "@/modules/fleet/components/asset-page";
import { MaintenanceTabs } from "@/modules/maintenance/components/maintenance-tabs";
import { PM_STATE_LABELS, PmTable } from "@/modules/maintenance/components/pm-table";
import { canEditMaintenance } from "@/modules/maintenance/permissions";
import type { PmState } from "@/modules/maintenance/pm";
import { listPmRows } from "@/modules/maintenance/pm-queries";

export const metadata = { title: "PM schedule · Fleet Manage Pro" };

export default function PmPage({ searchParams }: PageProps<"/maintenance/pm">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <Pm searchParams={searchParams} />
    </Suspense>
  );
}

const STATES: PmState[] = ["overdue", "due_soon", "no_history", "ok"];

async function Pm({ searchParams }: Pick<PageProps<"/maintenance/pm">, "searchParams">) {
  const { active } = await requirePermission("maintenance.view");
  const sp = await searchParams;
  const today = todayIn(active.timezone);
  const all = await listPmRows(active.organizationId, today);
  const state = STATES.find((s) => s === sp.state);
  const term = searchTerm(typeof sp.q === "string" ? sp.q : undefined);
  const rows = all.filter((r) => (!state || r.due.state === state) && matchesTerm([r.assetLabel, r.service], term));
  const count = (s: PmState) => all.filter((r) => r.due.state === s).length;

  return (
    <div className="grid max-w-6xl gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Maintenance</h1>
        <p className="text-sm text-muted-foreground">
          Miles are estimated: the latest reading or work order odometer plus the miles of loads delivered since.
        </p>
      </div>
      <MaintenanceTabs current="pm" />
      <nav aria-label="PM status" className="flex flex-wrap gap-2 text-sm">
        <Link href="/maintenance/pm" aria-current={!state ? "page" : undefined}
          className={`rounded-full border px-3 py-1 ${!state ? "border-primary bg-primary text-primary-foreground" : "bg-card"}`}>All ({all.length})</Link>
        {STATES.map((s) => (
          <Link key={s} href={`/maintenance/pm?state=${s}`} aria-current={state === s ? "page" : undefined}
            className={`rounded-full border px-3 py-1 ${state === s ? "border-primary bg-primary text-primary-foreground" : "bg-card"}`}>
            {PM_STATE_LABELS[s]} ({count(s)})
          </Link>
        ))}
      </nav>
      <Card>
        <CardContent>
          {rows.length === 0
            ? <p className="py-6 text-center text-sm text-muted-foreground">{state ? `Nothing ${PM_STATE_LABELS[state].toLowerCase()}.` : "No PM schedules yet."}</p>
            : <PmTable rows={rows} today={today} canEdit={canEditMaintenance(active.permissions)} />}
        </CardContent>
      </Card>
    </div>
  );
}
