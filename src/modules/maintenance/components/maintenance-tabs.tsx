import Link from "next/link";

const TABS = [
  { key: "work-orders", label: "Work orders", href: "/maintenance" },
  { key: "issues", label: "Issues", href: "/maintenance/issues" },
  { key: "inspections", label: "Inspections", href: "/maintenance/inspections" },
  { key: "pm", label: "PM schedule", href: "/maintenance/pm" },
  { key: "templates", label: "PM templates", href: "/maintenance/pm/templates" },
  { key: "tires", label: "Tires", href: "/maintenance/tires" },
  { key: "warranties", label: "Warranties", href: "/maintenance/warranties" },
  { key: "vendors", label: "Vendors", href: "/maintenance/vendors" },
] as const;

export function MaintenanceTabs({ current }: { current: (typeof TABS)[number]["key"] }) {
  return (
    <nav aria-label="Maintenance sections" className="flex flex-wrap gap-1 border-b">
      {TABS.map((t) => (
        <Link key={t.key} href={t.href} aria-current={t.key === current ? "page" : undefined}
          className={`-mb-px border-b-2 px-3 py-2 text-sm ${t.key === current ? "border-gold font-medium" : "border-transparent text-muted-foreground hover:text-foreground"}`}>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
