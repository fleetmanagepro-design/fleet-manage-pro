/**
 * Who covers which dispatcher (PRODUCT_SPEC.md §4.4a, migration 0011a). The database decides with
 * covers_dispatcher() / can_move_driver(); these mirror it so the app shows only what will work.
 */

export type TeamDef = { id: string; name: string; leaderId: string | null; memberIds: string[] };
export type PersonRef = { userId: string; name: string };

/** The dispatchers a user covers: themselves, plus everyone on the teams they lead. */
export function coveredDispatchers(userId: string, teams: readonly TeamDef[]): Set<string> {
  const out = new Set([userId]);
  for (const t of teams) if (t.leaderId === userId) for (const m of t.memberIds) out.add(m);
  return out;
}

export function leadsATeam(userId: string, teams: readonly TeamDef[]): boolean {
  return teams.some((t) => t.leaderId === userId);
}

/**
 * Whether the user can give a driver who is now with `currentDispatcher` to someone else:
 * team managers always, a team leader only for drivers of dispatchers they cover.
 */
export function canChangeDispatcher(args: {
  userId: string; canManageTeams: boolean; teams: readonly TeamDef[]; currentDispatcher: string | null;
}): boolean {
  if (args.canManageTeams) return true;
  if (!args.currentDispatcher || !leadsATeam(args.userId, args.teams)) return false;
  return coveredDispatchers(args.userId, args.teams).has(args.currentDispatcher);
}

/** The people a driver can be given to by this user (team managers: anyone; a leader: whom they cover). */
export function dispatcherChoices(args: {
  userId: string; canManageTeams: boolean; teams: readonly TeamDef[]; members: readonly PersonRef[];
}): PersonRef[] {
  const sorted = [...args.members].sort((a, b) => a.name.localeCompare(b.name));
  if (args.canManageTeams) return sorted;
  if (!leadsATeam(args.userId, args.teams)) return [];
  const covered = coveredDispatchers(args.userId, args.teams);
  return sorted.filter((m) => covered.has(m.userId));
}

/** The team a dispatcher is on, if any. */
export function teamOf(userId: string, teams: readonly TeamDef[]): TeamDef | undefined {
  return teams.find((t) => t.memberIds.includes(userId));
}

/** Members who can still join a team (a dispatcher is on one team at most). */
export function membersWithoutTeam(members: readonly PersonRef[], teams: readonly TeamDef[]): PersonRef[] {
  const taken = new Set(teams.flatMap((t) => t.memberIds));
  return members.filter((m) => !taken.has(m.userId)).sort((a, b) => a.name.localeCompare(b.name));
}
