"use server";

import { refresh } from "next/cache";
import type { PostgrestError } from "@supabase/supabase-js";
import { type ActionState, errorState, formValues, validationError } from "@/lib/action-state";
import { authorizeAction } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import {
  claimLoadSchema,
  driverDispatcherSchema,
  loadDispatcherSchema,
  removeTeamMemberSchema,
  teamIdSchema,
  teamMemberSchema,
  teamSchema,
  updateTeamSchema,
} from "./schemas";

const NO_PERMISSION = "You don't have permission to do that.";
const UNEXPECTED = "Something went wrong. Please try again.";

function logError(action: string, error: unknown, context: Record<string, unknown> = {}) {
  console.error(`[dispatch-teams.${action}]`, { ...context, error });
}

function dbError(action: string, error: PostgrestError, formData?: FormData): ActionState {
  if (error.code === "42501") return errorState(NO_PERMISSION, formData);
  if (error.code === "23505") {
    const message = error.message.includes("dispatch_team_members")
      ? "That dispatcher is on another team. Its leader (or an owner or admin) must release them first."
      : "A team with that name already exists.";
    return { status: "error", message, values: formData ? formValues(formData) : undefined };
  }
  if (error.code === "23503") return errorState("That person isn't a member of this company.", formData);
  logError(action, error);
  return errorState(UNEXPECTED, formData);
}

export async function createTeam(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorizeAction("dispatch.teams");
  if (!ctx) return errorState(NO_PERMISSION, formData);
  const parsed = teamSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError(parsed.error, formData);
  const supabase = await createClient();
  const { error } = await supabase.from("dispatch_teams").insert({
    organization_id: ctx.active.organizationId, name: parsed.data.name, leader_id: parsed.data.leaderId,
  });
  if (error) return dbError("createTeam", error, formData);
  refresh();
  return { status: "success", message: `Team ${parsed.data.name} created.` };
}

export async function updateTeam(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorizeAction("dispatch.teams");
  if (!ctx) return errorState(NO_PERMISSION, formData);
  const parsed = updateTeamSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError(parsed.error, formData);
  const supabase = await createClient();
  const { data, error } = await supabase.from("dispatch_teams")
    .update({ name: parsed.data.name, leader_id: parsed.data.leaderId })
    .eq("organization_id", ctx.active.organizationId).eq("id", parsed.data.id).select("id");
  if (error) return dbError("updateTeam", error, formData);
  if (!data?.length) return errorState(NO_PERMISSION, formData);
  refresh();
  return { status: "success", message: "Team saved." };
}

export async function deleteTeam(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorizeAction("dispatch.teams");
  if (!ctx) return errorState(NO_PERMISSION);
  const parsed = teamIdSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return errorState(UNEXPECTED);
  const supabase = await createClient();
  const { data, error } = await supabase.from("dispatch_teams")
    .delete().eq("organization_id", ctx.active.organizationId).eq("id", parsed.data.id).select("id");
  if (error) return dbError("deleteTeam", error);
  if (!data?.length) return errorState(NO_PERMISSION);
  refresh();
  return { status: "success", message: "Team deleted. Its dispatchers keep their drivers." };
}

/** Owners and admins add to any team; a team leader takes free members into their own team (checked by RLS). */
export async function addTeamMember(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorizeAction();
  if (!ctx) return errorState(NO_PERMISSION, formData);
  const parsed = teamMemberSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError(parsed.error, formData);
  const supabase = await createClient();
  const { error } = await supabase.from("dispatch_team_members").insert({
    organization_id: ctx.active.organizationId, team_id: parsed.data.teamId, user_id: parsed.data.userId,
  });
  if (error) return dbError("addTeamMember", error, formData);
  refresh();
  return { status: "success", message: "Dispatcher added." };
}

/** Release a dispatcher from their team: owners, admins, or that team's leader (checked by RLS). */
export async function removeTeamMember(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorizeAction();
  if (!ctx) return errorState(NO_PERMISSION);
  const parsed = removeTeamMemberSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return errorState(UNEXPECTED);
  const supabase = await createClient();
  const { data, error } = await supabase.from("dispatch_team_members")
    .delete().eq("organization_id", ctx.active.organizationId).eq("user_id", parsed.data.userId).select("user_id");
  if (error) return dbError("removeTeamMember", error);
  if (!data?.length) return errorState(NO_PERMISSION);
  refresh();
  return { status: "success", message: "Dispatcher removed from the team." };
}

/** Give a driver to a dispatcher. The database checks who may (owners, admins, the team leader). */
export async function setDriverDispatcher(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorizeAction("drivers.view");
  if (!ctx) return errorState(NO_PERMISSION, formData);
  const parsed = driverDispatcherSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError(parsed.error, formData);
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_driver_dispatcher", {
    p_driver: parsed.data.driverId,
    // The generated type says string; null (no dispatcher) is valid in SQL.
    p_dispatcher: parsed.data.dispatcherId as string,
  });
  if (error) {
    if (error.code === "22023") return errorState("That person isn't a member of this company.", formData);
    return dbError("setDriverDispatcher", error, formData);
  }
  refresh();
  return { status: "success", message: "Dispatcher saved." };
}

/** Give a load to a dispatcher. The database checks who may (owners, admins, the team leader) and logs it. */
export async function setLoadDispatcher(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorizeAction("loads.view");
  if (!ctx) return errorState(NO_PERMISSION, formData);
  const parsed = loadDispatcherSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError(parsed.error, formData);
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_load_dispatcher", {
    p_load: parsed.data.loadId,
    // The generated type says string; null (no dispatcher) is valid in SQL.
    p_dispatcher: parsed.data.dispatcherId as string,
  });
  if (error) {
    if (error.code === "22023") return errorState("That person isn't a member of this company.", formData);
    return dbError("setLoadDispatcher", error, formData);
  }
  refresh();
  return { status: "success", message: "Dispatcher saved." };
}

/** Take an open load (no dispatcher yet): it becomes the signed-in member's. First one wins. */
export async function claimLoad(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorizeAction("loads.edit");
  if (!ctx) return errorState(NO_PERMISSION);
  const parsed = claimLoadSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return errorState(UNEXPECTED);
  const supabase = await createClient();
  const { error } = await supabase.rpc("claim_load", { p_load: parsed.data.loadId });
  if (error) {
    if (error.hint === "load_taken") return errorState("Another dispatcher has already taken this load.");
    return dbError("claimLoad", error);
  }
  refresh();
  return { status: "success", message: "The load is yours." };
}
