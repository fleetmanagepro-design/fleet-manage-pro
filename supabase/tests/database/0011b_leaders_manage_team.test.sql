-- Tests for migration 0011b (team leaders take and release dispatchers). Run: npm run test:db
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

create function pg_temp.login(uid text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  select set_config('role', 'authenticated', true);
$$;
create function pg_temp.logout() returns void language sql as $$
  select set_config('role', 'postgres', true);
  select set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.team_of(uid text) returns text language sql security definer as $$
  select t.name from public.dispatch_team_members m join public.dispatch_teams t on t.id = m.team_id where m.user_id = uid::uuid;
$$;

-- Seed: Carla (..10) leads Team North = Luis (..03) + Priya (..09). A second team, led by Victor (..08), has nobody.
insert into public.dispatch_teams (id, organization_id, name, leader_id)
values ('d1000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', 'Team South', '10000000-0000-4000-8000-000000000008');

-- =============================================================================
-- A dispatcher on a team can't be taken by another team
-- =============================================================================
select pg_temp.login('10000000-0000-4000-8000-000000000008'); -- Victor, leader of Team South
select throws_ok($$ insert into public.dispatch_team_members (organization_id, user_id, team_id)
                    values ('a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000003', 'd1000000-0000-4000-8000-000000000002') $$,
  '23505', null, 'another leader cannot take a dispatcher who is on a team');
with d as (delete from public.dispatch_team_members where user_id = '10000000-0000-4000-8000-000000000003' returning 1)
select is((select count(*)::int from d), 0, 'another leader cannot release someone else''s dispatcher');
select throws_ok($$ insert into public.dispatch_team_members (organization_id, user_id, team_id)
                    values ('a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002', 'd1000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'a leader cannot add people to a team they don''t lead');
select pg_temp.logout();
select is(pg_temp.team_of('10000000-0000-4000-8000-000000000003'), 'Team North', 'Luis is still on Team North');

-- =============================================================================
-- The leader releases, then another leader takes
-- =============================================================================
select pg_temp.login('10000000-0000-4000-8000-000000000010'); -- Carla
with d as (delete from public.dispatch_team_members where user_id = '10000000-0000-4000-8000-000000000003' returning 1)
select is((select count(*)::int from d), 1, 'the leader releases a dispatcher from her team');
select pg_temp.logout();

select pg_temp.login('10000000-0000-4000-8000-000000000008'); -- Victor
select lives_ok($$ insert into public.dispatch_team_members (organization_id, user_id, team_id)
                   values ('a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000003', 'd1000000-0000-4000-8000-000000000002') $$,
  'once released, another leader takes the dispatcher');
select pg_temp.logout();
select is(pg_temp.team_of('10000000-0000-4000-8000-000000000003'), 'Team South', 'Luis is now on Team South');

select pg_temp.login('10000000-0000-4000-8000-000000000010'); -- Carla
select is((select count(*)::int from public.drivers where dispatcher_id = '10000000-0000-4000-8000-000000000003'), 0,
  'Carla no longer sees Luis''s drivers');
select lives_ok($$ insert into public.dispatch_team_members (organization_id, user_id, team_id)
                   values ('a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000006', 'd1000000-0000-4000-8000-000000000001') $$,
  'a leader takes a free member into her own team');
with u as (update public.dispatch_teams set name = 'Mine' where id = 'd1000000-0000-4000-8000-000000000001' returning 1)
select is((select count(*)::int from u), 0, 'a leader still cannot rename the team');
select pg_temp.logout();

-- =============================================================================
-- Plain dispatchers and other companies
-- =============================================================================
select pg_temp.login('10000000-0000-4000-8000-000000000009'); -- Priya
select throws_ok($$ insert into public.dispatch_team_members (organization_id, user_id, team_id)
                    values ('a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000005', 'd1000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'a dispatcher cannot add to her team');
with d as (delete from public.dispatch_team_members where user_id = '10000000-0000-4000-8000-000000000009' returning 1)
select is((select count(*)::int from d), 0, 'a dispatcher cannot leave her team on her own');
select pg_temp.logout();

select pg_temp.login('20000000-0000-4000-8000-000000000001'); -- Org B owner
select throws_ok($$ insert into public.dispatch_team_members (organization_id, user_id, team_id)
                    values ('a0000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'd1000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'Org B cannot add to an Org A team');
with d as (delete from public.dispatch_team_members returning 1)
select is((select count(*)::int from d), 0, 'Org B cannot release Org A dispatchers');
select pg_temp.logout();

select * from finish();
rollback;
