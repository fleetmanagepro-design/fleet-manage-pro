"use client";

import {
  BadgeDollarSign,
  Boxes,
  Building2,
  CalendarRange,
  ChevronRight,
  CircleDot,
  ClipboardCheck,
  TriangleAlert,
  Container,
  LayoutDashboard,
  type LucideIcon,
  Package,
  ShieldCheck,
  ShieldPlus,
  Umbrella,
  Store,
  Truck,
  UserRound,
  UsersRound,
  Users,
  Wrench,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, use, useState } from "react";
import { cn } from "cn";

export const NAV_ICONS = {
  dashboard: LayoutDashboard,
  dispatch: CalendarRange,
  loads: Package,
  customers: Building2,
  trucks: Truck,
  trailers: Container,
  drivers: UserRound,
  maintenance: Wrench,
  assets: Boxes,
  tires: CircleDot,
  issues: TriangleAlert,
  inspections: ClipboardCheck,
  vendors: Store,
  warranties: ShieldPlus,
  insurance: Umbrella,
  pay: BadgeDollarSign,
  members: Users,
  roles: ShieldCheck,
  teams: UsersRound,
} satisfies Record<string, LucideIcon>;

/** A count shown next to a menu entry: `title` says what it counts; red when something is already expired. */
export type NavAlert = { count: number; expired: boolean; title: string; testId: string };
export type NavChild = { href: string; label: string };
/** A menu entry: a link, or (with `children`) a submenu that opens with a chevron. */
export type NavLinkItem = { href: string; label: string; icon: keyof typeof NAV_ICONS; children?: NavChild[] };
export type NavGroup = { title: string | null; items: NavLinkItem[] };

const matches = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);

/** Of several links, the one for this page is the longest that matches (/maintenance vs /maintenance/pm). */
function currentOf(pathname: string, hrefs: string[]): string | null {
  return hrefs.filter((h) => matches(pathname, h)).sort((a, b) => b.length - a.length)[0] ?? null;
}

/** Menu counts by link href. They arrive after the menu: the menu never waits for them. */
export type NavAlerts = Promise<Record<string, NavAlert>>;

function AlertBadge({ href, alerts }: { href: string; alerts: NavAlerts }) {
  return <Suspense fallback={null}><AlertBadgeFor href={href} alerts={alerts} /></Suspense>;
}

function AlertBadgeFor({ href, alerts }: { href: string; alerts: NavAlerts }) {
  const alert = use(alerts)[href];
  if (!alert || alert.count === 0) return null;
  return (
    <span data-testid={alert.testId} title={alert.title} aria-label={alert.title}
      className={cn(
        "ml-auto inline-flex min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] leading-5 font-semibold text-white",
        alert.expired ? "bg-red-600" : "bg-amber-500",
      )}>
      {alert.count}
    </span>
  );
}

function ItemLink({ href, on, children, className }: { href: string; on: boolean; children: React.ReactNode; className?: string }) {
  return (
    <Link href={href} aria-current={on ? "page" : undefined}
      className={cn(
        "relative flex items-center gap-2.5 rounded-md px-3 py-1.5 text-sm transition-colors",
        on ? "bg-sidebar-accent font-medium text-white" : "text-sidebar-foreground hover:bg-sidebar-accent/60 hover:text-white",
        className,
      )}>
      {on && <span aria-hidden className="absolute top-1.5 bottom-1.5 left-0 w-0.5 rounded-full bg-gold" />}
      {children}
    </Link>
  );
}

function Submenu({ item, current, alerts }: { item: NavLinkItem; current: string | null; alerts: NavAlerts }) {
  const Icon = NAV_ICONS[item.icon];
  const children = item.children ?? [];
  const on = children.some((c) => c.href === current) ? current : null;
  const [open, setOpen] = useState(on !== null);
  const expanded = open || on !== null;
  const id = `submenu-${item.href.replace(/\W+/g, "-")}`;
  return (
    <div className="grid gap-0.5">
      <button type="button" aria-expanded={expanded} aria-controls={id} onClick={() => setOpen(!expanded)}
        className={cn(
          "flex w-full items-center gap-2.5 rounded-md px-3 py-1.5 text-left text-sm transition-colors",
          on ? "font-medium text-white" : "text-sidebar-foreground hover:bg-sidebar-accent/60 hover:text-white",
        )}>
        <Icon aria-hidden className={cn("size-4", on ? "text-gold" : "text-sidebar-muted")} />
        <span className="flex-1">{item.label}</span>
        <ChevronRight aria-hidden className={cn("size-4 text-sidebar-muted transition-transform", expanded && "rotate-90")} />
      </button>
      {expanded && (
        <div id={id} role="group" aria-label={item.label} className="grid gap-0.5 md:ml-4 md:border-l md:border-sidebar-border md:pl-2">
          {children.map((c) => (
            <ItemLink key={c.href} href={c.href} on={on === c.href}>{c.label}<AlertBadge href={c.href} alerts={alerts} /></ItemLink>
          ))}
        </div>
      )}
    </div>
  );
}

/** The main menu, grouped; the current section is highlighted with a gold bar. Some entries open a submenu. */
export function NavLinks({ groups, alerts }: { groups: NavGroup[]; alerts: NavAlerts }) {
  const pathname = usePathname();
  // The page's link is the longest match in the whole menu (/maintenance/tires is Tires, not Work orders).
  const current = currentOf(pathname, groups.flatMap((g) => g.items.flatMap((i) => i.children ? i.children.map((c) => c.href) : [i.href])));
  return (
    <nav aria-label="Main" className="flex flex-row flex-wrap gap-x-1 gap-y-4 md:flex-col">
      {groups.map((g) => {
        return (
          <div key={g.title ?? "main"} className="flex flex-row flex-wrap gap-0.5 md:flex-col">
            {g.title && (
              <div className="hidden px-3 pb-1 text-[11px] font-semibold tracking-[0.08em] text-sidebar-muted uppercase md:block">{g.title}</div>
            )}
            {g.items.map((item) => {
              if (item.children) return <Submenu key={item.href} item={item} current={current} alerts={alerts} />;
              const Icon = NAV_ICONS[item.icon];
              const isOn = current === item.href;
              return (
                <ItemLink key={item.href} href={item.href} on={isOn}>
                  <Icon aria-hidden className={cn("size-4", isOn ? "text-gold" : "text-sidebar-muted")} />
                  {item.label}
                  <AlertBadge href={item.href} alerts={alerts} />
                </ItemLink>
              );
            })}
          </div>
        );
      })}
    </nav>
  );
}
