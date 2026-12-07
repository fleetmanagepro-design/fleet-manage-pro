-- Tests for migration 0011d (a load's dispatcher; loads limited per dispatcher). Run: npm run test:db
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

-- Seed: Priya (..09) has the Reed team on truck 105, Luis (..03) the other drivers, Susan Coleman (truck 112) has no
-- dispatcher. Carla (..10) leads Team North = Luis + Priya.
create temp table ids as select
  (select l.id from public.loads l join public.trucks t on t.id = l.truck_id
    where t.unit_number = '105' and l.organization_id = 'a0000000-0000-4000-8000-000000000001' order by l.load_number limit 1) as priya_load,
  (select l.id from public.loads l join public.trucks t on t.id = l.truck_id
    where t.unit_number = '101' and l.organization_id = 'a0000000-0000-4000-8000-000000000001' order by l.load_number limit 1) as luis_load,
  (select l.id from public.loads l join public.trucks t on t.id = l.truck_id
    where t.unit_number = '112' and l.organization_id = 'a0000000-0000-4000-8000-000000000001' order by l.load_number limit 1) as free_load,
  (select id from public.trucks where organization_id = 'a0000000-0000-4000-8000-000000000001' and unit_number = '105') as truck_105,
  (select id from public.drivers where first_name = 'Michael' and last_name = 'Reed') as priya_driver,
  (select id from public.customers where name = 'Riverbend Foods') as customer,
  (select id from public.loads where organization_id = 'b0000000-0000-4000-8000-000000000001' limit 1) as b_load;
grant select on ids to authenticated;

select has_column('public', 'loads', 'dispatcher_id', 'loads have a dispatcher');
select is((select dispatcher_id from public.loads where id = (select priya_load from ids)),
  '10000000-0000-4000-8000-000000000009'::uuid, 'existing loads got their first driver''s dispatcher');
select is((select dispatcher_id from public.loads where id = (select free_load from ids)), null,
  'a load whose driver has no dispatcher has none');

-- =============================================================================
-- A dispatcher sees only their own loads
-- =============================================================================
select pg_temp.login('10000000-0000-4000-8000-000000000003'); -- Luis
select ok((select count(*) from public.loads where id = (select luis_load from ids)) = 1, 'Luis sees his load');
select is((select count(*)::int from public.loads where id = (select priya_load from ids)), 0, 'Luis does not see Priya''s load');
select is((select count(*)::int from public.loads where dispatcher_id <> '10000000-0000-4000-8000-000000000003'), 0,
  'every load Luis sees is his or open');
select is((select count(*)::int from public.loads where id = (select free_load from ids)), 1, 'Luis sees an open load (0011e)');
select throws_ok($$ select public.change_load_status((select free_load from ids), 'cancelled', 'test') $$,
  '42501', 'Load not found', 'but cannot change an open load before taking it');
select is((select count(*)::int from public.load_stops where load_id = (select priya_load from ids)), 0, 'nor its stops');
select is((select count(*)::int from public.load_drivers where load_id = (select priya_load from ids)), 0, 'nor its drivers');
select is((select count(*)::int from public.load_events where load_id = (select priya_load from ids)), 0, 'nor its history');
select is((select count(*)::int from public.load_accessorials where load_id = (select priya_load from ids)), 0, 'nor its extras');
select throws_ok($$ select public.change_load_status((select priya_load from ids), 'cancelled', 'test') $$,
  '42501', 'Load not found', 'Luis cannot change the status of Priya''s load');
select throws_ok($$ select public.assign_load((select priya_load from ids), null, null, '{}') $$,
  '42501', 'Load not found', 'Luis cannot reassign Priya''s load');
select throws_ok($$ select public.set_load_dispatcher((select priya_load from ids), '10000000-0000-4000-8000-000000000003') $$,
  '42501', 'Load not found', 'Luis cannot take Priya''s load');
select throws_ok($$ select public.set_load_dispatcher((select luis_load from ids), '10000000-0000-4000-8000-000000000009') $$,
  '42501', 'Only owners, admins and team leaders can change a load''s dispatcher', 'Luis cannot give his load away');

-- A load Luis makes is his.
select lives_ok($$ select public.save_load(jsonb_build_object('organization_id', 'a0000000-0000-4000-8000-000000000001',
  'customer_id', (select customer from ids), 'linehaul_cents', 100000), '[]'::jsonb, '{}') $$, 'Luis makes a load');
select pg_temp.logout();
select is((select dispatcher_id from public.loads where created_by = '10000000-0000-4000-8000-000000000003' order by created_at desc limit 1),
  '10000000-0000-4000-8000-000000000003'::uuid, 'the new load is Luis''s');

-- The overlap check still sees loads Luis can't: an open load of Priya's on truck 105.
insert into public.loads (organization_id, customer_id, truck_id, dispatcher_id)
values ('a0000000-0000-4000-8000-000000000001', (select customer from ids), (select truck_105 from ids), '10000000-0000-4000-8000-000000000009');
select pg_temp.login('10000000-0000-4000-8000-000000000003');
select ok((select count(*) from public.assignment_candidates('a0000000-0000-4000-8000-000000000001', (select truck_105 from ids), '{}')) > 0,
  'the overlap check sees other dispatchers'' open loads');
select pg_temp.logout();

-- =============================================================================
-- Loads made by someone who sees all are open until a dispatcher takes one (0011e)
-- =============================================================================
select pg_temp.login('10000000-0000-4000-8000-000000000002'); -- admin
create temp table admin_load (id uuid);
grant all on admin_load to authenticated;
insert into admin_load select public.save_load(jsonb_build_object('organization_id', 'a0000000-0000-4000-8000-000000000001',
  'customer_id', (select customer from ids), 'linehaul_cents', 100000), '[]'::jsonb, '{}');
select lives_ok($$ select public.assign_load((select id from admin_load), null, null, array[(select priya_driver from ids)]) $$,
  'the admin puts Priya''s driver on it');
select is((select dispatcher_id from public.loads where id = (select id from admin_load)), null,
  'the load stays open: putting a driver on it doesn''t give it a dispatcher');
select pg_temp.logout();

select pg_temp.login('10000000-0000-4000-8000-000000000009'); -- Priya
select is((select count(*)::int from public.loads where id = (select id from admin_load)), 1, 'every dispatcher sees the open load');
select is((select count(*)::int from public.load_drivers where load_id = (select id from admin_load)), 1, 'with its details (the driver on it)');
select throws_ok($$ select public.assign_load((select id from admin_load), null, null, '{}') $$,
  '42501', 'Load not found', 'Priya cannot change it before taking it');
select pg_temp.logout();

select pg_temp.login('10000000-0000-4000-8000-000000000003'); -- Luis
select lives_ok($$ select public.claim_load((select id from admin_load)) $$, 'Luis takes the open load');
select lives_ok($$ select public.assign_load((select id from admin_load), null, null, array[(select id from public.drivers where last_name = 'Carter')]) $$,
  'and can now work on it');
select pg_temp.logout();
select is((select dispatcher_id from public.loads where id = (select id from admin_load)), '10000000-0000-4000-8000-000000000003'::uuid,
  'the load is Luis''s');
select ok(exists (select 1 from public.load_events where load_id = (select id from admin_load) and kind = 'dispatcher_change'
                  and from_dispatcher_id is null and to_dispatcher_id = '10000000-0000-4000-8000-000000000003'
                  and created_by = '10000000-0000-4000-8000-000000000003'), 'taking it is in the history');

select pg_temp.login('10000000-0000-4000-8000-000000000009'); -- Priya
select throws_ok($$ select public.claim_load((select id from admin_load)) $$,
  'P0001', 'Another dispatcher has already taken this load', 'a taken load can''t be taken again');
select is((select count(*)::int from public.loads where id = (select id from admin_load)), 0, 'and Priya no longer sees it');
select pg_temp.logout();

select pg_temp.login('10000000-0000-4000-8000-000000000006'); -- viewer: loads.view, no loads.edit
select throws_ok($$ select public.claim_load((select free_load from ids)) $$, '42501', 'Load not found', 'a viewer cannot take loads');
select pg_temp.logout();

-- =============================================================================
-- Moving loads: the team leader within the team, owners and admins anywhere
-- =============================================================================
-- When a driver moves to another dispatcher, their old loads stay.
select pg_temp.login('10000000-0000-4000-8000-000000000010'); -- Carla
select lives_ok($$ select public.set_driver_dispatcher((select priya_driver from ids), '10000000-0000-4000-8000-000000000003') $$,
  'Carla moves Michael Reed to Luis');
select is((select dispatcher_id from public.loads where id = (select priya_load from ids)), '10000000-0000-4000-8000-000000000009'::uuid,
  'his old loads stay with Priya');
select lives_ok($$ select public.set_load_dispatcher((select priya_load from ids), '10000000-0000-4000-8000-000000000003') $$,
  'Carla gives one of Priya''s loads to Luis');
select ok(exists (select 1 from public.load_events where load_id = (select priya_load from ids) and kind = 'dispatcher_change'
                  and from_dispatcher_id = '10000000-0000-4000-8000-000000000009' and to_dispatcher_id = '10000000-0000-4000-8000-000000000003'),
  'the move is in the load''s history');
select throws_ok($$ select public.set_load_dispatcher((select priya_load from ids), '10000000-0000-4000-8000-000000000008') $$,
  '42501', 'Only owners, admins and team leaders can change a load''s dispatcher', 'Carla cannot give a load outside her team');
select throws_ok($$ select public.set_load_dispatcher((select free_load from ids), '10000000-0000-4000-8000-000000000003') $$,
  '42501', 'Load not found', 'Carla cannot hand out an open load (a dispatcher takes it)');
select pg_temp.logout();

select pg_temp.login('10000000-0000-4000-8000-000000000003'); -- Luis
select is((select count(*)::int from public.loads where id = (select priya_load from ids)), 1, 'Luis now sees the load he was given');
select pg_temp.logout();

select pg_temp.login('10000000-0000-4000-8000-000000000002'); -- admin
select lives_ok($$ select public.set_load_dispatcher((select free_load from ids), '10000000-0000-4000-8000-000000000009') $$,
  'the admin gives any load to anyone');
select throws_ok($$ select public.set_load_dispatcher((select free_load from ids), '20000000-0000-4000-8000-000000000001') $$,
  '22023', 'That dispatcher is not a member of this company', 'a load''s dispatcher must be a member');
select pg_temp.logout();

-- =============================================================================
-- Organization isolation
-- =============================================================================
select pg_temp.login('20000000-0000-4000-8000-000000000001'); -- Org B owner
select is((select count(*)::int from public.loads where organization_id = 'a0000000-0000-4000-8000-000000000001'), 0, 'Org B sees no Org A loads');
select throws_ok($$ select public.set_load_dispatcher((select luis_load from ids), '20000000-0000-4000-8000-000000000001') $$,
  '42501', 'Load not found', 'Org B cannot touch an Org A load');
select throws_ok($$ select public.claim_load((select free_load from ids)) $$, '42501', 'Load not found', 'Org B cannot take an Org A open load');
select is((select count(*)::int from public.assignment_candidates('a0000000-0000-4000-8000-000000000001', (select truck_105 from ids), '{}')), 0,
  'Org B gets nothing from the Org A overlap check');
select ok((select count(*) from public.loads) > 0, 'Org B still sees its own loads');
select pg_temp.logout();

select * from finish();
rollback;
