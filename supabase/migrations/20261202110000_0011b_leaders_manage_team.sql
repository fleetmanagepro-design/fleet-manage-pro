-- 0011b_leaders_manage_team
-- Owner's decision of 12/01/2026 (PRODUCT_SPEC.md §4.4a): a team leader takes free dispatchers into their own team
-- and releases them. A dispatcher on a team can't be taken by another team until their leader (or an owner/admin)
-- releases them; the one-team-per-dispatcher key already guarantees that.

create or replace function public.leads_team(p_org uuid, p_team uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.dispatch_teams t
    where t.organization_id = p_org and t.id = p_team and t.leader_id = (select auth.uid())
  ) and public.is_org_member(p_org);
$$;
revoke execute on function public.leads_team(uuid, uuid) from public, anon;
grant execute on function public.leads_team(uuid, uuid) to authenticated;

drop policy "team managers insert" on public.dispatch_team_members;
create policy "team managers and the leader insert" on public.dispatch_team_members
  for insert to authenticated
  with check (public.has_permission(organization_id, 'dispatch.teams') or public.leads_team(organization_id, team_id));

drop policy "team managers delete" on public.dispatch_team_members;
create policy "team managers and the leader delete" on public.dispatch_team_members
  for delete to authenticated
  using (public.has_permission(organization_id, 'dispatch.teams') or public.leads_team(organization_id, team_id));
