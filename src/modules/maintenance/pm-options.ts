import type { PmRow } from "./pm-queries";

/** PM services by asset picker value ("truck:<id>"), for linking a preventive work order. */
export function groupPm(rows: readonly Pick<PmRow, "id" | "service" | "kind" | "assetId">[]): Record<string, { id: string; name: string }[]> {
  const out: Record<string, { id: string; name: string }[]> = {};
  for (const r of rows) (out[`${r.kind}:${r.assetId}`] ??= []).push({ id: r.id, name: r.service });
  return out;
}
