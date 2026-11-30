import { Suspense } from "react";
import { requirePermission } from "@/lib/auth";
import { PageLoading, SectionCard } from "@/modules/fleet/components/asset-page";
import { MaintenanceTabs } from "@/modules/maintenance/components/maintenance-tabs";
import { APPLIES_TO_LABELS, PmTemplateArchiveButton, PmTemplateForm } from "@/modules/maintenance/components/pm-template-forms";
import { canEditMaintenance } from "@/modules/maintenance/permissions";
import { describeInterval } from "@/modules/maintenance/pm";
import { listPmTemplates } from "@/modules/maintenance/pm-queries";

export const metadata = { title: "PM templates · Fleet Manage Pro" };

export default function PmTemplatesPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <PmTemplates />
    </Suspense>
  );
}

async function PmTemplates() {
  const { active } = await requirePermission("maintenance.view");
  const templates = await listPmTemplates(active.organizationId);
  const canEdit = canEditMaintenance(active.permissions);
  return (
    <div className="grid max-w-6xl gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Maintenance</h1>
        <p className="text-sm text-muted-foreground">
          Each service applies to every truck, trailer or reefer trailer. Due dates follow the interval at once when you change it.
          The annual DOT inspection is tracked under each asset&apos;s compliance dates.
        </p>
      </div>
      <MaintenanceTabs current="templates" />
      <SectionCard title="PM services" description="Whichever interval comes first.">
        <ul className="grid gap-4">
          {templates.map((t) => (
            <li key={t.id} className={`grid gap-2 border-b pb-4 last:border-0 ${t.archived_at ? "opacity-60" : ""}`} data-testid={`pm-template-${t.name}`}>
              {canEdit && !t.archived_at ? (
                <PmTemplateForm saved={t} />
              ) : (
                <div className="text-sm">
                  <span className="font-medium">{t.name}</span> · {APPLIES_TO_LABELS[t.applies_to]} ·{" "}
                  {describeInterval({ miles: t.interval_miles, days: t.interval_days, hours: t.interval_hours })}
                  {t.archived_at && <span className="text-muted-foreground"> · turned off</span>}
                </div>
              )}
              {canEdit && <div><PmTemplateArchiveButton id={t.id} archived={!!t.archived_at} name={t.name} /></div>}
            </li>
          ))}
        </ul>
      </SectionCard>
      {canEdit && (
        <SectionCard title="Add a service" description="It is added to every matching truck or trailer right away.">
          <PmTemplateForm />
        </SectionCard>
      )}
    </div>
  );
}
