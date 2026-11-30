import "server-only";
import { createClient } from "@/lib/supabase/server";
import { listMembers } from "@/modules/accounts/queries";
import type { PersonRef, TeamDef } from "./scope";

/** The organization's dispatch teams with their dispatchers (every member can read them). */
export async function listTeams(organizationId: string): Promise<TeamDef[]> {
  const supabase = await createClient();
  const [{ data: teams, error }, { data: members, error: membersError }] = await Promise.all([
    supabase.from("dispatch_teams").select("id, name, leader_id").eq("organization_id", organizationId).order("name"),
    supabase.from("dispatch_team_members").select("team_id, user_id").eq("organization_id", organizationId),
  ]);
  if (error || membersError) {
    console.error("listTeams failed", { organizationId, error: error ?? membersError });
    throw new Error("Could not load dispatch teams.");
  }
  return (teams ?? []).map((t) => ({
    id: t.id,
    name: t.name,
    leaderId: t.leader_id,
    memberIds: (members ?? []).filter((m) => m.team_id === t.id).map((m) => m.user_id),
  }));
}

/** Every member as a name (email when they have none), for pickers and labels. */
export async function listPeople(organizationId: string): Promise<PersonRef[]> {
  return (await listMembers(organizationId)).map((m) => ({ userId: m.userId, name: m.name ?? m.email }));
}
