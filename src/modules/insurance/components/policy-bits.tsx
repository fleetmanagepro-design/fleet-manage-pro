import { StatusPill } from "@/components/status-pill";
import { formatCalendarDate } from "@/lib/dates";
import { formatCents } from "@/lib/money";
import { POLICY_STATUS_LABELS, PREMIUM_PERIOD_LABELS, type PolicyStanding, type PolicyStatus, type PremiumPeriod } from "../policies";

const TONE = { upcoming: "blue", active: "green", expiring: "amber", expired: "red", voided: "neutral" } as const;

export function PolicyStatusPill({ status }: { status: PolicyStatus }) {
  return <StatusPill tone={TONE[status]}>{POLICY_STATUS_LABELS[status]}</StatusPill>;
}

/** "01/01/2026 – 01/01/2027" */
export function policyTermText(p: { starts_on: string; expires_on: string }): string {
  return `${formatCalendarDate(p.starts_on)} – ${formatCalendarDate(p.expires_on)}`;
}

/** "25 days left" while in force or not started; "Expired 3 days ago" after. */
export function policyLeftText(s: PolicyStanding): string {
  if (s.status === "voided") return "";
  if (s.status === "expired") {
    const ago = -s.daysLeft;
    return ago === 0 ? "Expired today" : `Expired ${ago} ${ago === 1 ? "day" : "days"} ago`;
  }
  return `${s.daysLeft} ${s.daysLeft === 1 ? "day" : "days"} left`;
}

/** "$2,850.00 per month" */
export function premiumText(p: { premium_cents: number | null; premium_period: PremiumPeriod | null }): string | null {
  return p.premium_cents === null || p.premium_period === null ? null : `${formatCents(p.premium_cents)} ${PREMIUM_PERIOD_LABELS[p.premium_period]}`;
}

export const centsText = (c: number | null) => (c === null ? null : formatCents(c));
