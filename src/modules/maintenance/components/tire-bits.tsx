import { StatusPill, type Tone } from "@/components/status-pill";
import { TIRE_STATUS_LABELS, treadIsLow, type TireStatus } from "../tires";

const TONE: Record<TireStatus, Tone> = { in_service: "green", spare: "blue", retread: "amber", scrapped: "neutral" };

export function TireStatusPill({ status }: { status: TireStatus }) {
  return <StatusPill tone={TONE[status]}>{TIRE_STATUS_LABELS[status]}</StatusPill>;
}

export function Tread({ position, value }: { position: string | null; value: number | null }) {
  if (value === null) return <span className="text-muted-foreground">—</span>;
  return treadIsLow(position, value)
    ? <StatusPill tone="red">{value}/32 low</StatusPill>
    : <span className="tabular-nums">{value}/32</span>;
}

/** Tire cost per mile: tenths of a cent matter here ($0.0074/mi). */
export const formatTireCpm = (cents: number | null) => (cents === null ? "—" : `$${(cents / 100).toFixed(4)}/mi`);
