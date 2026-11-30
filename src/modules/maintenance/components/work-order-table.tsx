import Link from "next/link";
import { StatusPill } from "@/components/status-pill";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatCalendarDate } from "@/lib/dates";
import { formatCents } from "@/lib/money";
import { WORK_ORDER_STATUS_LABELS, WORK_ORDER_STATUS_TONE, WORK_ORDER_TYPE_LABELS } from "../labels";
import type { WorkOrderRow } from "../queries";

export function WorkOrderStatusPill({ status }: { status: WorkOrderRow["status"] }) {
  return <StatusPill tone={WORK_ORDER_STATUS_TONE[status]}>{WORK_ORDER_STATUS_LABELS[status]}</StatusPill>;
}

/** Work orders as a table; `showAsset` off on a truck's or trailer's own page. */
export function WorkOrderTable({ rows, showAsset = true }: { rows: WorkOrderRow[]; showAsset?: boolean }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Work order</TableHead>
          <TableHead>Status</TableHead>
          {showAsset && <TableHead>Truck / trailer</TableHead>}
          <TableHead>Type</TableHead>
          <TableHead>Work</TableHead>
          <TableHead>Vendor</TableHead>
          <TableHead>Opened</TableHead>
          <TableHead>Closed</TableHead>
          <TableHead className="text-right">Cost</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((w) => (
          <TableRow key={w.id} data-testid={`wo-${w.work_order_number}`} className={w.status === "voided" ? "text-muted-foreground" : undefined}>
            <TableCell className="font-medium">
              <Link href={`/maintenance/${w.id}`} className="hover:underline">{w.work_order_number}</Link>
            </TableCell>
            <TableCell><WorkOrderStatusPill status={w.status} /></TableCell>
            {showAsset && (
              <TableCell>
                <Link href={w.asset_type === "truck" ? `/trucks/${w.truck_id}` : `/trailers/${w.trailer_id}`} className="hover:underline">
                  {w.assetLabel}
                </Link>
              </TableCell>
            )}
            <TableCell>{WORK_ORDER_TYPE_LABELS[w.wo_type]}</TableCell>
            <TableCell className="max-w-64 truncate" title={w.description}>{w.description}</TableCell>
            <TableCell>{w.in_house ? "In house" : (w.vendorName ?? "—")}</TableCell>
            <TableCell>{formatCalendarDate(w.opened_on)}</TableCell>
            <TableCell>{w.closed_on ? formatCalendarDate(w.closed_on) : "—"}</TableCell>
            <TableCell className="text-right">{formatCents(w.totals.totalCents)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
