import Link from "next/link";
import type { PermissionSet } from "@/lib/permissions";

const TABS = [
  { key: "members", label: "Members", href: "/settings/members", needs: "members.manage" },
  { key: "teams", label: "Dispatch teams", href: "/settings/members/teams", needs: "dispatch.teams" },
] as const;

/** Members and dispatch teams share one place in Settings; each tab shows to whoever may open it. */
export function MembersTabs({ current, permissions }: { current: (typeof TABS)[number]["key"]; permissions: PermissionSet }) {
  const tabs = TABS.filter((t) => permissions.has(t.needs));
  if (tabs.length < 2) return null;
  return (
    <nav aria-label="Members sections" className="flex flex-wrap gap-1 border-b">
      {tabs.map((t) => (
        <Link key={t.key} href={t.href} aria-current={t.key === current ? "page" : undefined}
          className={`-mb-px border-b-2 px-3 py-2 text-sm ${t.key === current ? "border-gold font-medium" : "border-transparent text-muted-foreground hover:text-foreground"}`}>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
