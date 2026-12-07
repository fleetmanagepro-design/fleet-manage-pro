import { StatusPill } from "@/components/status-pill";
import { formatCalendarDate } from "@/lib/dates";
import { formatMiles } from "@/lib/miles";
import { WARRANTY_STATUS_LABELS, type WarrantyStanding, type WarrantyStatus } from "../warranties";

const TONE = { upcoming: "blue", active: "green", expiring: "amber", expired: "red", voided: "neutral" } as const;

export function WarrantyStatusPill({ status }: { status: WarrantyStatus }) {
  return <StatusPill tone={TONE[status]}>{WARRANTY_STATUS_LABELS[status]}</StatusPill>;
}

/** "Until 01/31/2028 or 500,000 mi" */
export function warrantyLimitText(w: { expires_on: string | null; expires_at_miles: number | null; expires_at_hours: number | null }): string {
  const parts = [
    w.expires_on ? formatCalendarDate(w.expires_on) : null,
    w.expires_at_miles !== null ? `${formatMiles(w.expires_at_miles)} mi` : null,
    w.expires_at_hours !== null ? `${formatMiles(w.expires_at_hours)} hours` : null,
  ].filter(Boolean);
  return parts.length ? `Until ${parts.join(" or ")}` : "—";
}

/** "412 days · 38,200 mi left" while it covers; empty otherwise. */
export function warrantyLeftText(s: WarrantyStanding): string {
  if (s.status !== "active" && s.status !== "expiring") return "";
  const parts = [
    s.daysLeft !== null ? `${s.daysLeft} ${s.daysLeft === 1 ? "day" : "days"}` : null,
    s.milesLeft !== null ? `${formatMiles(s.milesLeft)} mi` : null,
    s.hoursLeft !== null ? `${formatMiles(s.hoursLeft)} hours` : null,
  ].filter(Boolean);
  return parts.length ? `${parts.join(" · ")} left` : "";
}
