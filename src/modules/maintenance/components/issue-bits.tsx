import { StatusPill } from "@/components/status-pill";
import { ISSUE_PRIORITY_LABELS, ISSUE_STATUS_LABELS, type IssuePriority, type IssueStatus } from "../issues";

const PRIORITY_TONE = { critical: "red", high: "amber", medium: "blue", low: "neutral" } as const;
const STATUS_TONE = { open: "amber", resolved: "green", dismissed: "neutral" } as const;

export function IssuePriorityPill({ priority }: { priority: IssuePriority }) {
  return <StatusPill tone={PRIORITY_TONE[priority]}>{ISSUE_PRIORITY_LABELS[priority]}</StatusPill>;
}

export function IssueStatusPill({ status }: { status: IssueStatus }) {
  return <StatusPill tone={STATUS_TONE[status]}>{ISSUE_STATUS_LABELS[status]}</StatusPill>;
}
