import { Suspense } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { notFound } from "next/navigation";
import { requireOrg } from "@/lib/auth";
import { MembersTabs } from "@/modules/accounts/components/members-tabs";
import {
  AddTeamMemberForm,
  CreateTeamForm,
  DeleteTeamForm,
  EditTeamForm,
  RemoveTeamMemberForm,
} from "@/modules/dispatch-teams/components/team-forms";
import { listPeople, listTeams } from "@/modules/dispatch-teams/queries";
import { membersWithoutTeam } from "@/modules/dispatch-teams/scope";

export const metadata = { title: "Dispatch teams · Fleet Manage Pro" };

export default function DispatchTeamsPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
      <DispatchTeams />
    </Suspense>
  );
}

async function DispatchTeams() {
  const { user, active } = await requireOrg();
  const manages = active.permissions.has("dispatch.teams");
  const [allTeams, people] = await Promise.all([listTeams(active.organizationId), listPeople(active.organizationId)]);
  // Owners and admins manage every team; a team leader sees and staffs only the teams they lead.
  const teams = manages ? allTeams : allTeams.filter((t) => t.leaderId === user.id);
  if (teams.length === 0 && !manages) notFound();
  const nameOf = new Map(people.map((p) => [p.userId, p.name]));
  const free = membersWithoutTeam(people, allTeams);

  return (
    <div className="grid max-w-4xl gap-6">
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">
          {manages ? (active.permissions.has("members.manage") ? "Members" : "Dispatch teams") : teams.length === 1 ? "My team" : "My teams"}
        </h1>
      </div>

      <MembersTabs current="teams" permissions={active.permissions} />
      <p className="text-sm text-muted-foreground">
        A dispatcher sees only the drivers given to them and those drivers&apos; trucks. A team leader sees everything of
        the dispatchers on their team, takes free dispatchers into it and releases them, and can move drivers between them.
        Give a driver to a dispatcher on the driver&apos;s page.
      </p>

      {manages && (
        <Card>
          <CardHeader>
            <CardTitle>New team</CardTitle>
          </CardHeader>
          <CardContent>
            <CreateTeamForm people={people} />
          </CardContent>
        </Card>
      )}

      {teams.length === 0 && <p className="text-sm text-muted-foreground">No teams yet.</p>}
      {teams.map((t) => (
        <Card key={t.id} data-testid={`team-${t.name}`}>
          <CardHeader>
            <CardTitle>{t.name}</CardTitle>
            <CardDescription>
              Leader: {t.leaderId ? nameOf.get(t.leaderId) ?? "—" : "none"} · {t.memberIds.length} dispatcher{t.memberIds.length === 1 ? "" : "s"}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            {manages && <EditTeamForm id={t.id} name={t.name} leaderId={t.leaderId} people={people} />}
            <div className="grid gap-2">
              <h3 className="text-sm font-medium">Dispatchers</h3>
              {t.memberIds.length === 0 ? (
                <p className="text-sm text-muted-foreground">No dispatchers on this team yet.</p>
              ) : (
                <ul className="grid gap-1">
                  {t.memberIds
                    .map((id) => ({ id, name: nameOf.get(id) ?? "—" }))
                    .sort((a, b) => a.name.localeCompare(b.name))
                    .map((m) => (
                      <li key={m.id} className="flex items-center justify-between gap-3 rounded-md border px-3 py-1.5 text-sm"
                        data-testid="team-member">
                        {m.name}
                        <RemoveTeamMemberForm userId={m.id} name={m.name} />
                      </li>
                    ))}
                </ul>
              )}
              <AddTeamMemberForm teamId={t.id} teamName={t.name} people={free} />
            </div>
            {manages && (
              <div className="flex justify-end">
                <DeleteTeamForm id={t.id} name={t.name} />
              </div>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
