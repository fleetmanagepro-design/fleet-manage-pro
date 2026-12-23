import { LogOut, Plus } from "lucide-react";
import Link from "next/link";
import { BrandLogo } from "@/components/brand";
import { NavLinks, type NavGroup, type NavLinkItem } from "@/components/nav-links";
import { ThemeSwitch } from "@/components/theme-switch";
import { isPlatformAdmin, requireOrg } from "@/lib/auth";
import type { Permission } from "@/lib/permissions";
import { signOut } from "@/modules/accounts/actions";
import { OrganizationSwitcher } from "@/modules/accounts/components/organization-switcher";
import { GlobalSearch } from "@/modules/search/components/global-search";
import { listTeams } from "@/modules/dispatch-teams/queries";
import { leadsATeam } from "@/modules/dispatch-teams/scope";
import { todayIn } from "@/lib/dates";
import { type AlertSection, type SectionAlert, sectionAlerts } from "@/modules/analytics/calculations";
import { expiringItems } from "@/modules/analytics/queries";
import { canViewDrivers } from "@/modules/drivers/permissions";
import type { NavAlert, NavAlerts } from "@/components/nav-links";

const ALERT_NOUN: Record<AlertSection, [string, string]> = { drivers: ["driver", "drivers"], trucks: ["truck", "trucks"], trailers: ["trailer", "trailers"] };

function navAlert(section: AlertSection, a: SectionAlert | undefined): NavAlert | undefined {
  if (!a) return undefined;
  const noun = ALERT_NOUN[section][a.count === 1 ? 0 : 1];
  return {
    count: a.count, expired: a.expired, testId: `nav-alert-${section}`,
    title: `${a.count} ${noun}: ${a.expired ? "something expired or expiring soon" : "something expiring soon"}`,
  };
}

/** Counts by menu href: drivers, trucks and trailers with something expired or due within 30 days. The menu still works if this fails. */
async function menuAlerts(organizationId: string, timeZone: string, seeDrivers: boolean): NavAlerts {
  try {
    const alerts = sectionAlerts(await expiringItems(organizationId, todayIn(timeZone), seeDrivers));
    const out: Record<string, NavAlert> = {};
    for (const section of Object.keys(ALERT_NOUN) as AlertSection[]) {
      const a = navAlert(section, alerts[section]);
      if (a) out[`/${section}`] = a;
    }
    return out;
  } catch (error) {
    console.error("[sidebar] expiring documents count failed", { error });
    return {};
  }
}

/** `needs`: the permission that opens the page; none = every member. */
type NavItem = NavLinkItem & { needs?: Permission };

/** Only modules that exist are listed; more appear as they are built. */
const NAV: { title: string | null; items: NavItem[] }[] = [
  { title: null, items: [{ href: "/dashboard", label: "Dashboard", icon: "dashboard" }] },
  {
    title: "Operations",
    items: [
      { href: "/dispatch", label: "Dispatch board", icon: "dispatch", needs: "loads.view" },
      { href: "/loads", label: "Loads", icon: "loads", needs: "loads.view" },
      { href: "/customers", label: "Customers", icon: "customers", needs: "customers.view" },
    ],
  },
  {
    // Safety enters and keeps drivers, trucks and trailers (12/04/2026).
    title: "Safety",
    items: [
      { href: "/drivers", label: "Drivers", icon: "drivers", needs: "drivers.view" },
      { href: "/trucks", label: "Trucks", icon: "trucks", needs: "fleet.view" },
      { href: "/trailers", label: "Trailers", icon: "trailers", needs: "fleet.view" },
    ],
  },
  {
    // Fleet maintenance has its own menu; Assets are the same truck and trailer pages, placed here too.
    title: "Fleet",
    items: [
      { href: "#assets", label: "Assets", icon: "assets", needs: "fleet.view",
        children: [{ href: "/trucks", label: "Trucks" }, { href: "/trailers", label: "Trailers" }] },
      { href: "/maintenance/issues", label: "Issues", icon: "issues", needs: "fleet.view" },
      { href: "/maintenance/inspections", label: "Inspections", icon: "inspections", needs: "fleet.view" },
      { href: "#services", label: "Services", icon: "maintenance", needs: "maintenance.view",
        children: [
          { href: "/maintenance", label: "Work orders" },
          { href: "/maintenance/pm", label: "PM schedule" },
          { href: "/maintenance/pm/templates", label: "PM templates" },
        ] },
      { href: "/maintenance/tires", label: "Tires", icon: "tires", needs: "maintenance.view" },
      { href: "/maintenance/vendors", label: "Vendors", icon: "vendors", needs: "maintenance.view" },
      { href: "/maintenance/warranties", label: "Warranties", icon: "warranties", needs: "maintenance.view" },
      { href: "/insurance", label: "Insurance", icon: "insurance", needs: "insurance.view" },
    ],
  },
  { title: "Finance", items: [{ href: "/statements", label: "Driver pay", icon: "pay", needs: "pay.view" }] },
  {
    title: "Settings",
    items: [
      { href: "/settings/members", label: "Members", icon: "members", needs: "members.manage" },
      { href: "/settings/roles", label: "Roles", icon: "roles", needs: "members.manage" },
    ],
  },
];

export async function AppSidebar() {
  const [{ user, memberships, active }, canOpenCompanies] = await Promise.all([requireOrg(), isPlatformAdmin()]);
  // Dispatch teams live under Members. Someone who manages teams but not members gets "Dispatch teams" on its own;
  // a team leader (without "Manage dispatch teams") gets "My team" for staffing their own team.
  const perms = active.permissions;
  const teamsItem: NavLinkItem | null = perms.has("dispatch.teams")
    ? (perms.has("members.manage") ? null : { href: "/settings/members/teams", label: "Dispatch teams", icon: "teams" })
    : leadsATeam(user.id, await listTeams(active.organizationId))
      ? { href: "/settings/members/teams", label: "My team", icon: "teams" }
      : null;
  // Not awaited: the menu shows right away and the counts fill in when ready.
  const alerts: NavAlerts = perms.has("fleet.view") || canViewDrivers(perms)
    ? menuAlerts(active.organizationId, active.timezone, canViewDrivers(perms))
    : Promise.resolve({});
  const groups: NavGroup[] = NAV.map((g) => ({
    title: g.title,
    items: [
      ...g.items.filter((i) => !i.needs || perms.has(i.needs)).map(({ href, label, icon, children }) => ({ href, label, icon, children })),
      ...(g.title === "Settings" && teamsItem ? [teamsItem] : []),
    ],
  })).filter((g) => g.items.length > 0);

  return (
    <div className="flex h-full flex-col gap-5 p-4 text-sidebar-foreground">
      <Link href="/dashboard" className="px-1"><BrandLogo onDark /></Link>
      <div className="grid gap-0.5 rounded-lg border border-sidebar-border bg-sidebar-accent/50 px-3 py-2.5">
        <span className="truncate text-sm font-semibold text-white" data-testid="active-org">{active.organizationName}</span>
        <span className="truncate text-xs text-gold" data-testid="active-role">{active.roleNames.join(", ")}</span>
      </div>
      <OrganizationSwitcher memberships={memberships} activeId={active.organizationId} />
      <GlobalSearch />
      <NavLinks groups={groups} alerts={alerts} />
      <div className="mt-auto grid gap-1 border-t border-sidebar-border pt-3">
        {canOpenCompanies && (
          <Link href="/onboarding" className="flex items-center gap-2.5 rounded-md px-3 py-1.5 text-sm text-sidebar-muted hover:bg-sidebar-accent/60 hover:text-white">
            <Plus aria-hidden className="size-4" /> New organization
          </Link>
        )}
        <div className="px-3 pt-1"><ThemeSwitch /></div>
        <div className="grid gap-1 px-3 pt-1">
          <span className="truncate text-xs text-sidebar-muted" title={user.email}>{user.email}</span>
          <form action={signOut}>
            <button type="submit" className="-ml-2 inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs whitespace-nowrap text-sidebar-foreground hover:bg-sidebar-accent hover:text-white">
              <LogOut aria-hidden className="size-3.5" /> Sign out
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
