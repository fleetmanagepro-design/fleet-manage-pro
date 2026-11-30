import { addDays, daysBetween } from "@/lib/dates";

/**
 * When a preventive maintenance service is due (PRODUCT_SPEC.md §4.9, decisions of 11/30/2026).
 * Pure: the database supplies the last service, the template's intervals and the estimated meter.
 *
 * - Each interval (days, miles, reefer hours) is measured from the last recorded service.
 * - Overdue when any interval has run out; due soon within 14 days, or within 10% of a miles / hours interval;
 *   no history when nothing about the last service is recorded, so nothing can be measured.
 */

export type PmState = "overdue" | "due_soon" | "ok" | "no_history";

export type PmInput = {
  interval: { miles: number | null; days: number | null; hours: number | null };
  last: { on: string | null; miles: number | null; hours: number | null };
  today: string;
  /** Estimated odometer / hubodometer now; null when unknown. */
  estimatedMiles: number | null;
  /** Current reefer hours; null when unknown or not a reefer. */
  currentHours: number | null;
};

export type PmDue = {
  state: PmState;
  dueOn: string | null;
  daysLeft: number | null;
  dueMiles: number | null;
  milesLeft: number | null;
  dueHours: number | null;
  hoursLeft: number | null;
};

const DUE_SOON_DAYS = 14;
const DUE_SOON_SHARE = 0.1;
const round1 = (n: number) => Math.round(n * 10) / 10;

export function pmDue(input: PmInput): PmDue {
  const { interval, last, today } = input;
  const out: PmDue = { state: "no_history", dueOn: null, daysLeft: null, dueMiles: null, milesLeft: null, dueHours: null, hoursLeft: null };
  const states: PmState[] = [];

  if (interval.days && last.on) {
    out.dueOn = addDays(last.on, interval.days);
    out.daysLeft = daysBetween(today, out.dueOn);
    states.push(out.daysLeft < 0 ? "overdue" : out.daysLeft <= DUE_SOON_DAYS ? "due_soon" : "ok");
  }
  if (interval.miles && last.miles !== null) {
    out.dueMiles = round1(last.miles + interval.miles);
    if (input.estimatedMiles !== null) {
      out.milesLeft = round1(out.dueMiles - input.estimatedMiles);
      states.push(out.milesLeft < 0 ? "overdue" : out.milesLeft <= interval.miles * DUE_SOON_SHARE ? "due_soon" : "ok");
    }
  }
  if (interval.hours && last.hours !== null) {
    out.dueHours = round1(last.hours + interval.hours);
    if (input.currentHours !== null) {
      out.hoursLeft = round1(out.dueHours - input.currentHours);
      states.push(out.hoursLeft < 0 ? "overdue" : out.hoursLeft <= interval.hours * DUE_SOON_SHARE ? "due_soon" : "ok");
    }
  }

  out.state = states.includes("overdue") ? "overdue" : states.includes("due_soon") ? "due_soon" : states.length ? "ok" : "no_history";
  return out;
}

const RANK: Record<PmState, number> = { overdue: 0, due_soon: 1, no_history: 2, ok: 3 };

/** Most urgent first; within a state, the one that runs out soonest. */
export function comparePmDue(a: PmDue, b: PmDue): number {
  const urgency = (d: PmDue) => Math.min(d.daysLeft ?? Infinity, d.milesLeft !== null ? d.milesLeft / 100 : Infinity);
  return RANK[a.state] - RANK[b.state] || urgency(a) - urgency(b);
}

/** "Every 25,000 mi or 180 days" */
export function describeInterval(interval: PmInput["interval"]): string {
  const parts: string[] = [];
  if (interval.miles) parts.push(`${interval.miles.toLocaleString("en-US")} mi`);
  if (interval.hours) parts.push(`${interval.hours.toLocaleString("en-US")} h`);
  if (interval.days) parts.push(`${interval.days} days`);
  return parts.length ? `Every ${parts.join(" or ")}` : "No interval";
}
