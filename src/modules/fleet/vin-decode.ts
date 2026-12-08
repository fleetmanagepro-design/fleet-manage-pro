/**
 * Turns an NHTSA vPIC "DecodeVinValues" result into form suggestions.
 * Pure: the network call lives in vin-lookup.ts.
 */
import type { TrailerType } from "./labels";

export type VinVehicleKind = "truck" | "trailer" | "other";

export type VinSuggestion = {
  kind: VinVehicleKind;
  year?: number;
  make?: string;
  /** Trucks only: trailer "models" in vPIC are usually just the maker's name again. */
  model?: string;
  trailerType?: TrailerType;
  lengthFt?: number;
};

export type VinDecodeResult =
  | { ok: true; suggestion: VinSuggestion }
  | { ok: false; reason: "not_found" | "unavailable" };

/** The vPIC fields we read; every value comes back as a string ("" when unknown). */
export type VpicResult = Partial<
  Record<"ErrorCode" | "Make" | "Model" | "ModelYear" | "VehicleType" | "TrailerBodyType" | "TrailerLength", string>
>;

const MIN_YEAR = 1950;
const MAX_TEXT = 50;

/** Company-name endings vPIC adds to trailer makers: "GREAT DANE TRAILERS" → "Great Dane". */
const MAKE_SUFFIX =
  /\s+(TRAILERS?|TRAILER\s+(MANUFACTURER|MANUFACTURING|MFG\.?|CO\.?|COMPANY)|VANS|MANUFACTURING|MFG\.?|CO\.?|COMPANY|INC\.?|CORP\.?|CORPORATION|LLC)$/i;

function clean(value: string | undefined): string {
  const v = (value ?? "").trim();
  return v === "Not Applicable" ? "" : v;
}

/** "FREIGHTLINER" → "Freightliner"; two-letter words stay upper ("PJ"). */
function titleCase(text: string): string {
  return text
    .toLowerCase()
    .split(/\s+/)
    .map((w) => (w.length <= 2 ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(" ");
}

export function cleanMake(raw: string | undefined): string | undefined {
  let make = clean(raw).replace(/,$/, "");
  for (let i = 0; i < 3 && MAKE_SUFFIX.test(make); i++) make = make.replace(MAKE_SUFFIX, "").replace(/,$/, "");
  make = make.trim();
  return make ? titleCase(make).slice(0, MAX_TEXT) : undefined;
}

function vehicleKind(vehicleType: string): VinVehicleKind {
  const t = vehicleType.toUpperCase();
  if (t.includes("TRAILER")) return "trailer";
  if (t.includes("TRUCK") || t.includes("INCOMPLETE")) return "truck";
  return "other";
}

/**
 * Only types vPIC can tell apart. "Box or Van Enclosed Trailer" covers dry vans and
 * reefers alike, so it suggests nothing rather than guessing wrong.
 */
export function trailerTypeFrom(bodyType: string | undefined): TrailerType | undefined {
  const b = clean(bodyType).toLowerCase();
  if (!b) return undefined;
  if (b.includes("refrigerat") || b.includes("reefer")) return "reefer";
  if (b.includes("flatbed") || b.includes("platform")) return "flatbed";
  if (b.includes("drop deck") || b.includes("step deck") || b.includes("lowboy")) return "step_deck";
  return undefined;
}

function intIn(raw: string | undefined, min: number, max: number): number | undefined {
  const v = clean(raw);
  if (!/^\d+$/.test(v)) return undefined;
  const n = Number(v);
  return n >= min && n <= max ? n : undefined;
}

export function parseVpicResult(r: VpicResult | undefined, today: Date = new Date()): VinDecodeResult {
  if (!r) return { ok: false, reason: "not_found" };
  const kind = vehicleKind(clean(r.VehicleType));
  const year = intIn(r.ModelYear, MIN_YEAR, today.getFullYear() + 1);
  const make = cleanMake(r.Make);
  if (!year && !make) return { ok: false, reason: "not_found" };

  const suggestion: VinSuggestion = { kind, year, make };
  if (kind === "trailer") {
    suggestion.trailerType = trailerTypeFrom(r.TrailerBodyType);
    suggestion.lengthFt = intIn(r.TrailerLength, 10, 65);
  } else {
    const model = clean(r.Model);
    if (model) suggestion.model = model.slice(0, MAX_TEXT);
  }
  return { ok: true, suggestion };
}

/** Form fields a VIN suggestion can fill, per form. */
const FILLABLE = {
  truck: ["year", "make", "model"],
  trailer: ["year", "make", "trailerType", "lengthFt"],
} as const;

/**
 * Which form fields to set from a suggestion. A field is filled only when it is empty or
 * still holds what was filled automatically before (a default, or an earlier VIN), so
 * nothing the user typed is overwritten.
 */
export function fieldsToFill(
  form: "truck" | "trailer",
  suggestion: VinSuggestion,
  current: Readonly<Record<string, string>>,
  autoFilled: Readonly<Record<string, string>>,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const field of FILLABLE[form]) {
    const value = suggestion[field];
    if (value === undefined) continue;
    const now = current[field] ?? "";
    if (now === "" || now === autoFilled[field]) out[field] = String(value);
  }
  return out;
}

/** One-line summary for the form: "2022 Freightliner Cascadia". */
export function describeSuggestion(s: VinSuggestion): string {
  return [s.year, s.make, s.model].filter((p) => p !== undefined && p !== "").join(" ");
}
