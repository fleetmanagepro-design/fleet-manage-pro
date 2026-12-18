import "server-only";
import { addDays } from "@/lib/dates";
import { zonedLocalToUtc } from "@/lib/zoned-time";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/supabase/database.types";
import type { AssignmentCandidate } from "./overlap";
import type { LoadStatus } from "./labels";
import type { Facility, ZipInfo } from "./stop-lookup";

export type LoadStop = Tables<"load_stops">;
export type LoadAccessorial = Tables<"load_accessorials">;
export type LoadEvent = Tables<"load_events">;

type Person = { id: string; first_name: string; last_name: string };

export type LoadListItem = Tables<"loads"> & {
  customer: { id: string; name: string } | null;
  truck: { id: string; unit_number: string } | null;
  stops: LoadStop[];
  drivers: { is_primary: boolean; driver: Person | null }[];
  accessorials: Pick<LoadAccessorial, "type" | "amount_cents" | "billable_to_customer">[];
};

export type LoadDetail = Omit<LoadListItem, "accessorials"> & {
  trailer: { id: string; unit_number: string } | null;
  accessorials: LoadAccessorial[];
};

const LIST_SELECT = `*,
  customer:customers!loads_organization_id_customer_id_fkey ( id, name ),
  truck:trucks!loads_organization_id_truck_id_fkey ( id, unit_number ),
  stops:load_stops ( * ),
  drivers:load_drivers ( is_primary, driver:drivers!load_drivers_organization_id_driver_id_fkey ( id, first_name, last_name ) ),
  accessorials:load_accessorials ( type, amount_cents, billable_to_customer )`;

export type LoadFilter = {
  /** Pickup between these calendar days (inclusive) in `timeZone`. */
  pickupFrom?: string;
  pickupTo?: string;
  timeZone?: string;
  /** From searchTerm(): load #, customer ref/PO, pickup #, facility, stop city or customer name. */
  search?: string;
  status?: LoadStatus;
  /** Only these statuses (the list's Active / Lazy loads view). */
  statuses?: readonly LoadStatus[];
  customerId?: string;
  truckId?: string;
  driverId?: string;
  /** A member's id, or "none" for loads without a dispatcher (0011d). */
  dispatcherId?: string;
};

function sortChildren<T extends { stops: LoadStop[]; drivers: { is_primary: boolean }[] }>(l: T): T {
  l.stops.sort((a, b) => a.sequence - b.sequence);
  l.drivers.sort((a, b) => Number(b.is_primary) - Number(a.is_primary));
  return l;
}

export async function listLoads(organizationId: string, filter: LoadFilter = {}, limit = 200): Promise<LoadListItem[]> {
  const supabase = await createClient();
  let loadIds: string[] | null = null;
  if (filter.driverId) {
    const { data, error } = await supabase
      .from("load_drivers").select("load_id").eq("organization_id", organizationId).eq("driver_id", filter.driverId);
    if (error) {
      console.error("listLoads drivers filter failed", { error });
      throw new Error("Could not load loads.");
    }
    loadIds = (data ?? []).map((d) => d.load_id);
    if (loadIds.length === 0) return [];
  }
  if (filter.pickupFrom || filter.pickupTo) {
    const tz = filter.timeZone ?? "America/Chicago";
    let stops = supabase.from("load_stops").select("load_id").eq("organization_id", organizationId).eq("stop_type", "pickup");
    if (filter.pickupFrom) stops = stops.gte("appointment_start", zonedLocalToUtc(`${filter.pickupFrom}T00:00`, tz));
    if (filter.pickupTo) stops = stops.lt("appointment_start", zonedLocalToUtc(`${addDays(filter.pickupTo, 1)}T00:00`, tz));
    const { data, error } = await stops.limit(2000);
    if (error) {
      console.error("listLoads pickup filter failed", { error });
      throw new Error("Could not load loads.");
    }
    const ids = new Set((data ?? []).map((s) => s.load_id));
    loadIds = (loadIds ? loadIds.filter((id) => ids.has(id)) : [...ids]).slice(0, 300);
    if (loadIds.length === 0) return [];
  }
  if (filter.search) {
    const like = `%${filter.search}%`;
    const [direct, viaStops, viaCustomers] = await Promise.all([
      supabase.from("loads").select("id").eq("organization_id", organizationId)
        .or(`load_number.ilike.${like},customer_reference.ilike.${like}`).limit(500),
      supabase.from("load_stops").select("load_id").eq("organization_id", organizationId)
        .or(`reference_number.ilike.${like},city.ilike.${like},facility_name.ilike.${like}`).limit(1000),
      supabase.from("customers").select("id").eq("organization_id", organizationId).ilike("name", like).limit(50),
    ]);
    for (const r of [direct, viaStops, viaCustomers]) {
      if (r.error) {
        console.error("listLoads search failed", { error: r.error });
        throw new Error("Could not load loads.");
      }
    }
    let customerLoads: string[] = [];
    const customerIds = (viaCustomers.data ?? []).map((c) => c.id);
    if (customerIds.length) {
      const r = await supabase.from("loads").select("id").eq("organization_id", organizationId).in("customer_id", customerIds).limit(500);
      if (r.error) {
        console.error("listLoads search failed", { error: r.error });
        throw new Error("Could not load loads.");
      }
      customerLoads = (r.data ?? []).map((l) => l.id);
    }
    const found = new Set([
      ...(direct.data ?? []).map((l) => l.id), ...(viaStops.data ?? []).map((s) => s.load_id), ...customerLoads,
    ]);
    // Capped so the id list stays a reasonable request; the list shows at most `limit` loads anyway.
    loadIds = (loadIds ? loadIds.filter((id) => found.has(id)) : [...found]).slice(0, 300);
    if (loadIds.length === 0) return [];
  }
  let q = supabase.from("loads").select(LIST_SELECT).eq("organization_id", organizationId);
  if (filter.status) q = q.eq("status", filter.status);
  if (filter.statuses) q = q.in("status", [...filter.statuses]);
  if (filter.customerId) q = q.eq("customer_id", filter.customerId);
  if (filter.truckId) q = q.eq("truck_id", filter.truckId);
  if (filter.dispatcherId) q = filter.dispatcherId === "none" ? q.is("dispatcher_id", null) : q.eq("dispatcher_id", filter.dispatcherId);
  if (loadIds) q = q.in("id", loadIds);
  const { data, error } = await q
    .order("created_at", { ascending: false })
    .order("load_number", { ascending: false })
    .limit(limit);
  if (error) {
    console.error("listLoads failed", { organizationId, error });
    throw new Error("Could not load loads.");
  }
  return ((data ?? []) as unknown as LoadListItem[]).map(sortChildren);
}

export async function getLoad(organizationId: string, id: string): Promise<LoadDetail | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("loads")
    .select(`${LIST_SELECT.replace("accessorials:load_accessorials ( type, amount_cents, billable_to_customer )", "accessorials:load_accessorials ( * )")},
      trailer:trailers!loads_organization_id_trailer_id_fkey ( id, unit_number )`)
    .eq("organization_id", organizationId)
    .eq("id", id)
    .maybeSingle();
  if (error) {
    console.error("getLoad failed", { id, error });
    throw new Error("Could not load this load.");
  }
  if (!data) return null;
  const load = sortChildren(data as unknown as LoadDetail);
  load.accessorials.sort((a, b) => a.created_at.localeCompare(b.created_at));
  return load;
}

export async function listLoadEvents(organizationId: string, loadId: string): Promise<LoadEvent[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("load_events").select("*").eq("organization_id", organizationId).eq("load_id", loadId)
    .order("created_at", { ascending: true });
  if (error) {
    console.error("listLoadEvents failed", { loadId, error });
    throw new Error("Could not load the history.");
  }
  return data ?? [];
}

/**
 * Open loads using this truck or these drivers, for the overlap warning. Comes from assignment_candidates() (0011d),
 * which sees every open load of the company (numbers and times only), including loads this user can't open.
 */
export async function listAssignmentCandidates(
  organizationId: string,
  truckId: string | null,
  driverIds: string[],
): Promise<AssignmentCandidate[]> {
  if (!truckId && driverIds.length === 0) return [];
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("assignment_candidates", {
    p_org: organizationId,
    // The generated types say string; null (no truck) is valid in SQL.
    p_truck: truckId as string,
    p_drivers: driverIds,
  });
  if (error) {
    console.error("listAssignmentCandidates failed", { error });
    throw new Error("Could not check assignments.");
  }
  return (data ?? []).map((l) => ({
    id: l.id,
    load_number: l.load_number,
    truck_id: l.truck_id,
    driver_ids: l.driver_ids ?? [],
    stops: (l.stops ?? []) as { appointment_start: string | null; appointment_end: string | null }[],
  }));
}

/** Choices for the load form. Inactive/archived options are kept when already on the load. */
export async function loadFormOptions(organizationId: string, current?: LoadDetail | null) {
  const supabase = await createClient();
  const [customers, trucks, trailers, drivers, facilities] = await Promise.all([
    supabase.from("customers").select("id, name, status, archived_at").eq("organization_id", organizationId).order("name"),
    supabase.from("trucks").select("id, unit_number, status, archived_at").eq("organization_id", organizationId),
    supabase.from("trailers").select("id, unit_number, trailer_type, status, archived_at").eq("organization_id", organizationId),
    supabase
      .from("drivers")
      .select("id, first_name, last_name, status, archived_at, cdl_expires_on, medical_card_expires_on, default_truck_id, default_trailer_id")
      .eq("organization_id", organizationId)
      .order("last_name"),
    // Remembered shippers / receivers (0004g), most used first; a small fleet has a few hundred.
    supabase
      .from("facilities")
      .select("id, name, address_line1, city, state, zip, timezone, use_count")
      .eq("organization_id", organizationId)
      .is("archived_at", null)
      .order("use_count", { ascending: false })
      .order("last_used_at", { ascending: false })
      .limit(1000),
  ]);
  for (const r of [customers, trucks, trailers, drivers, facilities]) {
    if (r.error) {
      console.error("loadFormOptions failed", { error: r.error });
      throw new Error("Could not load form options.");
    }
  }
  const byUnit = new Intl.Collator("en-US", { numeric: true });
  const currentDrivers = new Set((current?.drivers ?? []).map((d) => d.driver?.id));
  return {
    customers: (customers.data ?? [])
      .filter((c) => c.id === current?.customer_id || (!c.archived_at && c.status !== "do_not_use"))
      .map((c) => ({ id: c.id, label: c.status === "inactive" ? `${c.name} (inactive)` : c.name })),
    trucks: (trucks.data ?? [])
      .filter((t) => t.id === current?.truck_id || (!t.archived_at && t.status !== "sold"))
      .sort((a, b) => byUnit.compare(a.unit_number, b.unit_number))
      .map((t) => ({ id: t.id, label: t.unit_number + (t.status === "active" ? "" : ` (${t.status.replace("_", " ")})`) })),
    trailers: (trailers.data ?? [])
      .filter((t) => t.id === current?.trailer_id || (!t.archived_at && t.status !== "sold"))
      .sort((a, b) => byUnit.compare(a.unit_number, b.unit_number))
      .map((t) => ({ id: t.id, label: `${t.unit_number} · ${t.trailer_type.replace("_", " ")}`, trailerType: t.trailer_type })),
    drivers: (drivers.data ?? [])
      .filter((d) => currentDrivers.has(d.id) || (!d.archived_at && d.status === "active"))
      .map((d) => ({
        id: d.id,
        label: `${d.first_name} ${d.last_name}`,
        defaultTruckId: d.default_truck_id,
        defaultTrailerId: d.default_trailer_id,
        cdlExpiresOn: d.cdl_expires_on,
        medicalCardExpiresOn: d.medical_card_expires_on,
      })),
    facilities: (facilities.data ?? []) as Facility[],
  };
}
export type LoadFormOptions = Awaited<ReturnType<typeof loadFormOptions>>;

export type BoardTruck = { id: string; unit_number: string; status: string; drivers: string[] };

/** Everything the dispatch board needs for the days [from, to) (UTC instants). */
export async function boardData(organizationId: string, fromIso: string, toIso: string) {
  const supabase = await createClient();
  // Loads with a stop in range (±7 days, so loads crossing the board's edges still show).
  const stopsInRange = await supabase
    .from("load_stops")
    .select("load_id")
    .eq("organization_id", organizationId)
    .gte("appointment_start", new Date(Date.parse(fromIso) - 7 * 86_400_000).toISOString())
    .lt("appointment_start", new Date(Date.parse(toIso) + 7 * 86_400_000).toISOString())
    .limit(5000);
  if (stopsInRange.error) {
    console.error("boardData stops failed", { error: stopsInRange.error });
    throw new Error("Could not load the dispatch board.");
  }
  const loadIds = [...new Set((stopsInRange.data ?? []).map((s) => s.load_id))];

  const [trucks, drivers, loads, unassigned, open] = await Promise.all([
    supabase.from("trucks").select("id, unit_number, status").eq("organization_id", organizationId)
      .is("archived_at", null).neq("status", "sold"),
    supabase.from("drivers").select("first_name, last_name, default_truck_id").eq("organization_id", organizationId)
      .is("archived_at", null).eq("status", "active").not("default_truck_id", "is", null),
    loadIds.length
      ? supabase.from("loads").select(LIST_SELECT).eq("organization_id", organizationId).neq("status", "cancelled")
          .not("truck_id", "is", null).in("id", loadIds)
      : Promise.resolve({ data: [], error: null }),
    supabase.from("loads").select(LIST_SELECT).eq("organization_id", organizationId)
      .in("status", ["planned", "dispatched", "at_pickup", "in_transit"]).is("truck_id", null)
      .not("dispatcher_id", "is", null)
      .order("created_at", { ascending: false }).limit(100),
    // Open loads (0011e): no dispatcher yet; every dispatcher sees them and can take one.
    supabase.from("loads").select(LIST_SELECT).eq("organization_id", organizationId)
      .in("status", ["planned", "dispatched", "at_pickup", "in_transit"]).is("dispatcher_id", null)
      .order("created_at", { ascending: false }).limit(100),
  ]);
  for (const r of [trucks, drivers, loads, unassigned, open]) {
    if (r.error) {
      console.error("boardData failed", { error: r.error });
      throw new Error("Could not load the dispatch board.");
    }
  }
  const byUnit = new Intl.Collator("en-US", { numeric: true });
  const driversByTruck = new Map<string, string[]>();
  for (const d of drivers.data ?? []) {
    const list = driversByTruck.get(d.default_truck_id!) ?? [];
    list.push(`${d.first_name} ${d.last_name}`);
    driversByTruck.set(d.default_truck_id!, list);
  }
  return {
    trucks: (trucks.data ?? [])
      .sort((a, b) => byUnit.compare(a.unit_number, b.unit_number))
      .map((t): BoardTruck => ({ ...t, drivers: driversByTruck.get(t.id) ?? [] })),
    loads: ((loads.data ?? []) as unknown as LoadListItem[]).map(sortChildren),
    unassigned: ((unassigned.data ?? []) as unknown as LoadListItem[]).map(sortChildren),
    open: ((open.data ?? []) as unknown as LoadListItem[]).map(sortChildren),
  };
}

export type LoadDriverItem = Tables<"load_driver_items">;

/** Driver extras on a load. [] for roles that may not see them (RLS). */
export async function listLoadDriverItems(organizationId: string, loadId: string): Promise<LoadDriverItem[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("load_driver_items").select("*").eq("organization_id", organizationId).eq("load_id", loadId)
    .order("created_at");
  if (error) {
    console.error("listLoadDriverItems failed", { loadId, error });
    throw new Error("Could not load driver extras.");
  }
  return data ?? [];
}

/** Pay rules of the load's drivers. [] for roles that may not see pay (RLS). */
export async function listPayRulesForDrivers(organizationId: string, driverIds: string[]) {
  if (driverIds.length === 0) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("driver_pay_rules").select("*").eq("organization_id", organizationId).in("driver_id", driverIds);
  if (error) {
    console.error("listPayRulesForDrivers failed", { error });
    throw new Error("Could not load pay rules.");
  }
  return data ?? [];
}

/** City, state and time zone of a US ZIP code (0004f), or null when the ZIP isn't in the list. */
export async function lookupZip(zip: string): Promise<ZipInfo | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("us_zip_codes").select("zip, city, state, timezone").eq("zip", zip).maybeSingle();
  if (error) {
    console.error("lookupZip failed", { error });
    throw new Error("Could not look up the ZIP code.");
  }
  return data;
}
