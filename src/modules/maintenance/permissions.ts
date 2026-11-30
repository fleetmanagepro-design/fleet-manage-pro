import type { PermissionSet } from "@/lib/permissions";

/** Maintenance (PRODUCT_SPEC.md §4.9 / role matrix); RLS enforces the same. */
export const canViewMaintenance = (p: PermissionSet) => p.has("maintenance.view");
export const canEditMaintenance = (p: PermissionSet) => p.has("maintenance.edit");
