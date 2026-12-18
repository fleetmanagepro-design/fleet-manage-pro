import { isCalendarDate } from "@/lib/dates";
import { LOAD_STATUSES, type LoadStatus } from "./labels";

/**
 * Pickup date filter on the loads list (decision of 11/25/2026): "From" and "To" calendar days in company time,
 * either may be empty; the same day in both shows that day's pickups. Reversed dates are swapped.
 */
export function pickupDateRange(fromParam: unknown, toParam: unknown): { from?: string; to?: string } {
  const pick = (v: unknown) => {
    const s = Array.isArray(v) ? v[0] : v;
    return typeof s === "string" && isCalendarDate(s) ? s : undefined;
  };
  const from = pick(fromParam);
  const to = pick(toParam);
  if (from && to && from > to) return { from: to, to: from };
  return { from, to };
}

/**
 * Loads list views (decision of 12/18/2026): "Active" holds the loads still being worked; "Lazy loads" is the archive.
 * Until invoicing exists nothing can reach Invoiced or Paid, so delivered loads go to Lazy loads for now. Once invoicing
 * is built, Delivered and Invoiced stay in Active until paid (PRODUCT_SPEC.md §4.4).
 */
export const LOAD_VIEWS = ["active", "lazy"] as const;
export type LoadView = (typeof LOAD_VIEWS)[number];
export const LOAD_VIEW_LABELS: Record<LoadView, string> = { active: "Active", lazy: "Lazy loads" };
export const LAZY_STATUSES: readonly LoadStatus[] = ["delivered", "invoiced", "paid", "cancelled"];
export const VIEW_STATUSES: Record<LoadView, readonly LoadStatus[]> = {
  active: LOAD_STATUSES.filter((s) => !LAZY_STATUSES.includes(s)),
  lazy: LAZY_STATUSES,
};

/** The view to show: a chosen status decides it (a link to "Delivered" opens Lazy loads); otherwise `?view=`. */
export function loadView(viewParam: unknown, status?: LoadStatus): LoadView {
  if (status) return LAZY_STATUSES.includes(status) ? "lazy" : "active";
  return viewParam === "lazy" ? "lazy" : "active";
}

/** Lazy loads shows this many at a time; "Load more" adds as many again, up to the cap. */
export const LAZY_PAGE_SIZE = 50;
export const LAZY_MAX_SHOWN = 1000;

/** How many lazy loads to show from `?shown=`: a whole number of pages between one page and the cap. */
export function lazyShown(param: unknown): number {
  const n = typeof param === "string" && /^\d+$/.test(param) ? Number(param) : LAZY_PAGE_SIZE;
  const pages = Math.max(1, Math.ceil(n / LAZY_PAGE_SIZE));
  return Math.min(pages * LAZY_PAGE_SIZE, LAZY_MAX_SHOWN);
}
