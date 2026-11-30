import Link from "next/link";
import { StatusPill, type Tone } from "@/components/status-pill";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatCalendarDate } from "@/lib/dates";
import { formatMiles } from "@/lib/miles";
import { describeInterval, type PmState } from "../pm";
import type { PmRow } from "../pm-queries";
import { RecordServiceForm } from "./record-service-form";

export const PM_STATE_LABELS: Record<PmState, string> = {
  overdue: "Overdue", due_soon: "Due soon", ok: "OK", no_history: "No service recorded",
};
const PM_STATE_TONE: Record<PmState, Tone> = { overdue: "red", due_soon: "amber", ok: "green", no_history: "neutral" };

export function PmStatePill({ state }: { state: PmState }) {
  return <StatusPill tone={PM_STATE_TONE[state]}>{PM_STATE_LABELS[state]}</StatusPill>;
}

function left(n: number | null, unit: string) {
  if (n === null) return null;
  return n < 0 ? `${formatMiles(-n)} ${unit} over` : `${formatMiles(n)} ${unit} left`;
}

/** PM schedules with what's due; `showAsset` off on a truck's or trailer's own page. */
export function PmTable({ rows, today, canEdit, showAsset = true }: { rows: PmRow[]; today: string; canEdit: boolean; showAsset?: boolean }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          {showAsset && <TableHead>Truck / trailer</TableHead>}
          <TableHead>Service</TableHead>
          <TableHead>Last done</TableHead>
          <TableHead>Next due</TableHead>
          <TableHead className="text-right">Miles now (est.)</TableHead>
          <TableHead>Status</TableHead>
          {canEdit && <TableHead><span className="sr-only">Actions</span></TableHead>}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r) => {
          const d = r.due;
          const dueParts = [
            d.dueOn && `${formatCalendarDate(d.dueOn)}${d.daysLeft !== null ? ` (${d.daysLeft < 0 ? `${-d.daysLeft} days over` : `${d.daysLeft} days`})` : ""}`,
            d.dueMiles !== null && `${formatMiles(d.dueMiles)} mi${d.milesLeft !== null ? ` (${left(d.milesLeft, "mi")})` : ""}`,
            d.dueHours !== null && `${formatMiles(d.dueHours)} h${d.hoursLeft !== null ? ` (${left(d.hoursLeft, "h")})` : ""}`,
          ].filter(Boolean);
          return (
            <TableRow key={r.id} data-testid={`pm-${r.assetLabel}-${r.service}`}>
              {showAsset && <TableCell className="font-medium"><Link href={r.assetHref} className="hover:underline">{r.assetLabel}</Link></TableCell>}
              <TableCell>
                <div>{r.service}</div>
                <div className="text-xs text-muted-foreground">{describeInterval(r.interval)}</div>
              </TableCell>
              <TableCell>
                {r.last.on ? (
                  <>
                    <div>{formatCalendarDate(r.last.on)}</div>
                    <div className="text-xs text-muted-foreground">
                      {[r.interval.miles && r.last.miles !== null && `${formatMiles(r.last.miles)} mi`, r.interval.hours && r.last.hours !== null && `${formatMiles(r.last.hours)} h`].filter(Boolean).join(" · ")}
                      {r.lastWorkOrderId && <> · <Link href={`/maintenance/${r.lastWorkOrderId}`} className="underline">work order</Link></>}
                    </div>
                  </>
                ) : "—"}
              </TableCell>
              <TableCell className="whitespace-normal">
                {dueParts.length ? dueParts.map((p) => <div key={p as string}>{p}</div>) : <span className="text-muted-foreground">Record the last service</span>}
              </TableCell>
              <TableCell className="text-right" title={r.estimateBaseOn ? `Reading of ${formatCalendarDate(r.estimateBaseOn)} plus delivered loads since` : "No reading yet"}>
                {r.kind === "trailer" && r.currentHours !== null && r.interval.hours ? `${formatMiles(r.currentHours)} h` : r.estimatedMiles !== null ? formatMiles(r.estimatedMiles) : "—"}
              </TableCell>
              <TableCell><PmStatePill state={d.state} /></TableCell>
              {canEdit && (
                <TableCell className="text-right align-top">
                  <div className="grid justify-items-end gap-1">
                    <Link href={`/maintenance/new?asset=${r.kind}:${r.assetId}&pm=${r.id}`} className="text-xs underline">Open work order</Link>
                    <RecordServiceForm id={r.id} today={today} label={`${r.assetLabel} ${r.service}`} withMiles={!!r.interval.miles}
                      withHours={!!r.interval.hours} estimatedMiles={r.estimatedMiles} />
                  </div>
                </TableCell>
              )}
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
