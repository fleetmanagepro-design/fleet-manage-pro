import { Suspense } from "react";
import { requirePermission } from "@/lib/auth";
import { NotBuiltYet, PageLoading } from "@/modules/fleet/components/asset-page";
import { MaintenanceTabs } from "@/modules/maintenance/components/maintenance-tabs";

export const metadata = { title: "Inspections · Fleet Manage Pro" };

/** A place for inspections in the Fleet menu (owner's decision of 12/04/2026); the module comes later. */
export default function InspectionsPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <Inspections />
    </Suspense>
  );
}

async function Inspections() {
  const { active } = await requirePermission("fleet.view");
  return (
    <div className="grid max-w-6xl gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">Maintenance</h1>
      {active.permissions.has("maintenance.view") && <MaintenanceTabs current="inspections" />}
      <NotBuiltYet title="Inspections">
        Annual DOT inspections, roadside inspections and DVIRs on trucks and trailers will be recorded here. Defects found
        are noted on the inspection (report an Issue for anything that needs fixing); an out-of-service finding doesn&apos;t
        change the truck&apos;s or trailer&apos;s status by itself.
      </NotBuiltYet>
    </div>
  );
}
