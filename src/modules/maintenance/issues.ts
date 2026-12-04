import type { Database } from "@/lib/supabase/database.types";

/** Issues (0014a, decisions of 12/04/2026, PRODUCT_SPEC §4.9). */
export type IssuePriority = Database["public"]["Enums"]["issue_priority"];
export type IssueStatus = Database["public"]["Enums"]["issue_status"];

export const ISSUE_PRIORITIES = ["critical", "high", "medium", "low"] as const satisfies readonly IssuePriority[];
export const ISSUE_STATUSES = ["open", "resolved", "dismissed"] as const satisfies readonly IssueStatus[];

export const ISSUE_PRIORITY_LABELS: Record<IssuePriority, string> = {
  critical: "Critical", high: "High", medium: "Medium", low: "Low",
};
export const ISSUE_STATUS_LABELS: Record<IssueStatus, string> = { open: "Open", resolved: "Resolved", dismissed: "Dismissed" };

const RANK: Record<IssuePriority, number> = { critical: 0, high: 1, medium: 2, low: 3 };

/** Open issues first, then by priority (critical first), then the oldest report first. */
export function compareIssues(
  a: { status: IssueStatus; priority: IssuePriority; reported_on: string },
  b: { status: IssueStatus; priority: IssuePriority; reported_on: string },
): number {
  const open = Number(b.status === "open") - Number(a.status === "open");
  if (open) return open;
  if (a.status === "open") return RANK[a.priority] - RANK[b.priority] || a.reported_on.localeCompare(b.reported_on);
  return b.reported_on.localeCompare(a.reported_on);
}
