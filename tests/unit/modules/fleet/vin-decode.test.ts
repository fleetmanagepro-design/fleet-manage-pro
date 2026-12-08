import { describe, expect, it } from "vitest";
import {
  cleanMake,
  describeSuggestion,
  fieldsToFill,
  parseVpicResult,
  trailerTypeFrom,
  type VpicResult,
} from "@/modules/fleet/vin-decode";

const TODAY = new Date("2026-12-08T12:00:00Z");

// Trimmed from real vPIC DecodeVinValues responses (12/08/2026).
const CASCADIA: VpicResult = {
  ErrorCode: "0", Make: "FREIGHTLINER", Model: "Cascadia", ModelYear: "2022", VehicleType: "TRUCK",
  TrailerBodyType: "Not Applicable", TrailerLength: "",
};
const WABASH_VAN: VpicResult = {
  ErrorCode: "0", Make: "WABASH VANS", Model: "Dry Van Duraplate", ModelYear: "2019", VehicleType: "TRAILER",
  TrailerBodyType: "Box or Van Enclosed Trailer", TrailerLength: "53",
};
const UTILITY_FLATBED: VpicResult = {
  ErrorCode: "0", Make: "UTILITY TRAILER MANUFACTURER", Model: "Utility Trailer Manufacturer", ModelYear: "2019",
  VehicleType: "TRAILER", TrailerBodyType: "Flatbed or Platform Trailer", TrailerLength: "48",
};
const UNKNOWN: VpicResult = {
  ErrorCode: "7,11", Make: "", Model: "", ModelYear: "", VehicleType: "", TrailerBodyType: "", TrailerLength: "",
};

describe("parseVpicResult", () => {
  it("reads a truck: year, make and model", () => {
    expect(parseVpicResult(CASCADIA, TODAY)).toEqual({
      ok: true,
      suggestion: { kind: "truck", year: 2022, make: "Freightliner", model: "Cascadia" },
    });
  });

  it("reads a trailer: no model, length kept, dry van vs reefer not guessed", () => {
    expect(parseVpicResult(WABASH_VAN, TODAY)).toEqual({
      ok: true,
      suggestion: { kind: "trailer", year: 2019, make: "Wabash", trailerType: undefined, lengthFt: 53 },
    });
  });

  it("maps a flatbed body type", () => {
    const r = parseVpicResult(UTILITY_FLATBED, TODAY);
    expect(r.ok && r.suggestion).toMatchObject({ make: "Utility", trailerType: "flatbed", lengthFt: 48 });
  });

  it("reports nothing found when vPIC knows neither year nor make", () => {
    expect(parseVpicResult(UNKNOWN, TODAY)).toEqual({ ok: false, reason: "not_found" });
    expect(parseVpicResult(undefined, TODAY)).toEqual({ ok: false, reason: "not_found" });
  });

  it("still uses a VIN whose check digit fails (common on older trailers)", () => {
    const r = parseVpicResult({ ...CASCADIA, ErrorCode: "1" }, TODAY);
    expect(r.ok).toBe(true);
  });

  it("drops a year outside what the form accepts and a nonsense length", () => {
    const r = parseVpicResult({ ...WABASH_VAN, ModelYear: "2029", TrailerLength: "06" }, TODAY);
    expect(r.ok && r.suggestion).toMatchObject({ year: undefined, lengthFt: undefined, make: "Wabash" });
  });

  it("accepts next year's models", () => {
    const r = parseVpicResult({ ...CASCADIA, ModelYear: "2027" }, TODAY);
    expect(r.ok && r.suggestion.year).toBe(2027);
  });
});

describe("cleanMake", () => {
  it.each([
    ["FREIGHTLINER", "Freightliner"],
    ["GREAT DANE TRAILERS", "Great Dane"],
    ["UTILITY TRAILER MANUFACTURER", "Utility"],
    ["FONTAINE TRAILER CO.", "Fontaine"],
    ["WABASH VANS", "Wabash"],
    ["WESTERN STAR", "Western Star"],
    ["PJ TRAILERS", "PJ"],
    ["", undefined],
    ["Not Applicable", undefined],
  ])("%s → %s", (raw, expected) => {
    expect(cleanMake(raw)).toBe(expected);
  });
});

describe("trailerTypeFrom", () => {
  it.each([
    ["Box or Van Enclosed Trailer", undefined],
    ["Refrigerated Van", "reefer"],
    ["Flatbed or Platform Trailer", "flatbed"],
    ["Drop Deck", "step_deck"],
    ["Lowboy Trailer", "step_deck"],
    ["Tank Trailer", undefined],
    ["Not Applicable", undefined],
  ])("%s → %s", (raw, expected) => {
    expect(trailerTypeFrom(raw)).toBe(expected);
  });
});

describe("fieldsToFill", () => {
  const truck = { kind: "truck" as const, year: 2022, make: "Freightliner", model: "Cascadia" };

  it("fills empty fields", () => {
    expect(fieldsToFill("truck", truck, { year: "", make: "", model: "" }, {})).toEqual({
      year: "2022", make: "Freightliner", model: "Cascadia",
    });
  });

  it("never overwrites what the user typed", () => {
    expect(fieldsToFill("truck", truck, { year: "", make: "FREIGHTLINER", model: "" }, {})).toEqual({
      year: "2022", model: "Cascadia",
    });
  });

  it("replaces values it filled earlier (a corrected VIN) and form defaults", () => {
    const trailer = { kind: "trailer" as const, year: 2019, make: "Utility", trailerType: "flatbed" as const, lengthFt: 48 };
    expect(
      fieldsToFill(
        "trailer",
        trailer,
        { year: "2018", make: "Wabash", trailerType: "dry_van", lengthFt: "53" },
        { year: "2018", make: "Wabash", trailerType: "dry_van", lengthFt: "53" },
      ),
    ).toEqual({ year: "2019", make: "Utility", trailerType: "flatbed", lengthFt: "48" });
  });

  it("does not put a model on the trailer form", () => {
    expect(fieldsToFill("trailer", truck, {}, {})).toEqual({ year: "2022", make: "Freightliner" });
  });

  it("skips what the VIN doesn't say", () => {
    expect(fieldsToFill("trailer", { kind: "trailer", make: "Wabash" }, { year: "", make: "" }, {})).toEqual({ make: "Wabash" });
  });
});

describe("describeSuggestion", () => {
  it("joins what is known", () => {
    expect(describeSuggestion({ kind: "truck", year: 2022, make: "Freightliner", model: "Cascadia" })).toBe(
      "2022 Freightliner Cascadia",
    );
    expect(describeSuggestion({ kind: "trailer", make: "Wabash" })).toBe("Wabash");
  });
});
