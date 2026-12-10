import Link from "next/link";
import { formatCalendarDate } from "@/lib/dates";
import { coverageGaps, inForce, POLICY_COVERAGE_LABELS } from "../policies";
import { listPolicies, policiesForUnit } from "../queries";
import { PolicyStatusPill } from "./policy-bits";

/** Policies a truck or trailer is on, and coverage it is missing (insurance.view only). */
export async function AssetInsurance({ organizationId, kind, id, label, today }: {
  organizationId: string; kind: "truck" | "trailer"; id: string; label: string; today: string;
}) {
  const policies = await listPolicies(organizationId, today);
  const mine = policiesForUnit(policies, kind, id);
  const live = (m: (typeof mine)[number]) => m.current && (inForce(m.policy.status) || m.policy.status === "upcoming");
  const current = mine.filter(live);
  const past = mine.filter((m) => !live(m) && m.policy.status !== "voided");
  const gap = coverageGaps([{ kind, id, label }], policies, today)[0];

  return (
    <div className="grid gap-3 text-sm" data-testid="asset-insurance">
      {gap && (
        <p role="note" className="rounded-md bg-[var(--tone-amber-bg)] px-3 py-2 text-[var(--tone-amber-fg)]">
          Not on a {gap.missing.map((c) => POLICY_COVERAGE_LABELS[c].toLowerCase()).join(" or ")} policy in force.
        </p>
      )}
      {current.length === 0 ? (
        <p className="text-muted-foreground">Not on any policy.</p>
      ) : (
        <ul className="grid gap-2">
          {current.map(({ policy: p }) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-2">
              <span>
                <Link href={`/insurance/${p.id}`} className="font-medium hover:underline">{POLICY_COVERAGE_LABELS[p.coverage]}</Link>
                <span className="text-muted-foreground"> · {p.insurer} · until {formatCalendarDate(p.expires_on)}</span>
              </span>
              <PolicyStatusPill status={p.status} />
            </li>
          ))}
        </ul>
      )}
      {past.length > 0 && (
        <p className="text-xs text-muted-foreground">
          Previously on {past.length} {past.length === 1 ? "policy" : "policies"}.
        </p>
      )}
    </div>
  );
}
