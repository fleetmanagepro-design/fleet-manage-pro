import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { AssetKind } from "../labels";
import { assetTireSetup, listTires, mountableTires } from "../tire-queries";
import { positionLabel, tireLayout, treadIsLow } from "../tires";
import { MountTireForm, WideSingleForm } from "./tire-forms";

/** The tire diagram of a truck or trailer: each position with its tire and tread, or "Mount" when empty. */
export async function AssetTires({ organizationId, kind, id, canEdit, today }: {
  organizationId: string; kind: AssetKind; id: string; canEdit: boolean; today: string;
}) {
  const [setup, mounted, spares] = await Promise.all([
    assetTireSetup(organizationId, kind, id),
    listTires(organizationId, { asset: { kind, id } }),
    canEdit ? mountableTires(organizationId) : Promise.resolve([]),
  ]);
  const byPosition = new Map(mounted.map((t) => [t.position, t]));
  const spareOptions = spares.map((s) => ({
    id: s.id,
    label: `${s.brand}${s.model ? ` ${s.model}` : ""} · ${s.size}${s.dot_code ? ` · ${s.dot_code}` : ""}${s.tread_32nds !== null ? ` · ${s.tread_32nds}/32` : ""}`,
  }));
  const asset = `${kind}:${id}`;

  const cell = (code: string) => {
    const t = byPosition.get(code);
    const low = t ? treadIsLow(code, t.tread_32nds) : false;
    return (
      <div key={code} data-testid={`tire-pos-${code}`}
        className={`relative grid min-h-20 w-28 content-start gap-0.5 rounded-lg border p-2 text-xs ${t ? (low ? "border-[var(--tone-red-fg)]/40 bg-[var(--tone-red-bg)]" : "bg-card") : "border-dashed bg-muted/40"}`}>
        <span className="text-[10px] font-semibold tracking-wide text-muted-foreground uppercase" title={positionLabel(code)}>{code}</span>
        {t ? (
          <>
            <Link href={`/maintenance/tires/${t.id}`} className="font-medium hover:underline">{t.brand}</Link>
            <span className="truncate font-mono text-[10px] text-muted-foreground">{t.dot_code ?? "—"}</span>
            <span className={low ? "font-semibold text-[var(--tone-red-fg)]" : "tabular-nums"}>{t.tread_32nds !== null ? `${t.tread_32nds}/32` : "tread —"}</span>
          </>
        ) : canEdit ? (
          <MountTireForm asset={asset} position={code} spares={spareOptions} estimatedMiles={setup.estimatedMiles} today={today} />
        ) : (
          <span className="text-muted-foreground">empty</span>
        )}
      </div>
    );
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Tires</CardTitle>
        <CardDescription>
          {mounted.length} mounted · {setup.wideSingle ? "wide single" : "dual"} tires. Low tread is red (6/32 steer, 4/32 others).
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="grid gap-3 overflow-x-auto pb-64 -mb-64 md:overflow-visible md:pb-0 md:mb-0" aria-label="Tire positions">
          {tireLayout(kind, setup.wideSingle).map((row) => (
            <div key={row.axle} className="flex items-center gap-3">
              <span className="w-16 shrink-0 text-xs font-medium text-muted-foreground">{row.axle}</span>
              <div className="flex gap-1.5">{row.left.map(cell)}</div>
              <div aria-hidden className="h-1 min-w-8 flex-1 rounded-full bg-border" />
              <div className="flex gap-1.5">{row.right.map(cell)}</div>
            </div>
          ))}
        </div>
        {canEdit && <WideSingleForm kind={kind} id={id} wideSingle={setup.wideSingle} />}
      </CardContent>
    </Card>
  );
}
