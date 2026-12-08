-- Tires and tire events (migration 0006c). Run: npm run test:db
-- Relies on supabase/seed.sql: Org A trucks 101–112, trailers 5301–5318; maintenance ..04, dispatcher ..03;
-- Org B owner 2000..01.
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
create function pg_temp.truck(unit text) returns uuid language sql security definer as $$
  select id from public.trucks where organization_id = 'a0000000-0000-4000-8000-000000000001' and unit_number = unit $$;
create function pg_temp.tire(dot text) returns uuid language sql security definer as $$
  select id from public.tires where dot_code = dot $$;
create function pg_temp.where_is(dot text) returns text language sql security definer as $$
  select status || coalesce(':' || position, '') from public.tires where dot_code = dot $$;
grant execute on function pg_temp.truck(text), pg_temp.tire(text), pg_temp.where_is(text) to authenticated;

-- =============================================================================
-- Positions
-- =============================================================================
select is(cardinality(public.tire_positions('truck', false)), 10, 'a truck with duals has 10 positions');
select is(cardinality(public.tire_positions('truck', true)), 6, 'with wide singles, 6');
select is(cardinality(public.tire_positions('trailer', false)), 8, 'a trailer with duals has 8');
select is(cardinality(public.tire_positions('trailer', true)), 4, 'with wide singles, 4');

-- =============================================================================
-- Add, mount, rotate, remove
-- =============================================================================
select pg_temp.login('10000000-0000-4000-8000-000000000004'); -- maintenance
select lives_ok($$ select public.add_tire('a0000000-0000-4000-8000-000000000001', 'Michelin', '295/75R22.5', 'X Line Energy D',
  'dotA1', current_date - 30, 52000, null, 26, null) $$, 'add a tire');
select is(pg_temp.where_is('DOTA1'), 'spare', 'a new tire is a spare (DOT code upper-cased)');
select public.add_tire('a0000000-0000-4000-8000-000000000001', 'Michelin', '295/75R22.5', null, 'DOTA2', current_date - 30, 52000, null, 26, null);
select throws_ok($$ select public.add_tire('a0000000-0000-4000-8000-000000000001', 'X', '1', null, 'F', current_date + 1, 0, null, null, null) $$,
  'P0001', 'The date can''t be in the future', 'no purchases in the future');

select lives_ok($$ select public.mount_tire(pg_temp.tire('DOTA1'), 'truck', pg_temp.truck('110'), 'D1-LO', current_date - 20, 400000) $$,
  'mount on truck 110, drive 1 left outer');
select is(pg_temp.where_is('DOTA1'), 'in_service:D1-LO', 'the tire is on the truck');
select throws_ok($$ select public.mount_tire(pg_temp.tire('DOTA2'), 'truck', pg_temp.truck('110'), 'D1-LO', current_date, null) $$,
  'P0001', 'Another tire is on that position', 'one tire per position');
select throws_ok($$ select public.mount_tire(pg_temp.tire('DOTA2'), 'truck', pg_temp.truck('110'), 'T1-LO', current_date, null) $$,
  'P0001', null, 'trailer positions are not truck positions');
select throws_ok($$ select public.mount_tire(pg_temp.tire('DOTA1'), 'truck', pg_temp.truck('111'), 'D1-LO', current_date, null) $$,
  'P0001', 'Only a spare tire can be mounted (a retread comes back first)', 'a mounted tire can''t be mounted twice');
select lives_ok($$ select public.mount_tire(pg_temp.tire('DOTA2'), 'truck', pg_temp.truck('110'), 'D1-LI', current_date - 20, 400000) $$,
  'mount the second tire inside');

-- rotate onto an occupied position: the two trade places
select lives_ok($$ select public.rotate_tire(pg_temp.tire('DOTA1'), 'D1-LI', current_date - 5, 405000) $$, 'rotate outer to inner');
select is(pg_temp.where_is('DOTA1') || ' ' || pg_temp.where_is('DOTA2'), 'in_service:D1-LI in_service:D1-LO', 'the tires traded places');

select lives_ok($$ select public.record_tire_event(pg_temp.tire('DOTA1'), 'tread_check', current_date, 18, null, null) $$, 'tread check');
select is((select tread_32nds from public.tires where id = pg_temp.tire('DOTA1')), 18, 'the latest tread is kept on the tire');
select throws_ok($$ select public.record_tire_event(pg_temp.tire('DOTA1'), 'tread_check', current_date, null, null, null) $$,
  'P0001', 'Enter the tread depth', 'a tread check needs a depth');

select lives_ok($$ select public.remove_tire(pg_temp.tire('DOTA1'), 'retread', current_date, 410000, 6, 'worn') $$, 'off to retread');
select is(pg_temp.where_is('DOTA1'), 'retread', 'at the retreader');
select throws_ok($$ select public.mount_tire(pg_temp.tire('DOTA1'), 'truck', pg_temp.truck('110'), 'D2-LO', current_date, null) $$,
  'P0001', null, 'a tire at the retreader can''t be mounted');
select lives_ok($$ select public.record_tire_event(pg_temp.tire('DOTA1'), 'retreaded', current_date, 22, 18000, null) $$, 'back from retread');
select is(pg_temp.where_is('DOTA1'), 'spare', 'a retreaded tire is a spare again');
select lives_ok($$ select public.record_tire_event(pg_temp.tire('DOTA1'), 'scrapped', current_date, null, null, 'sidewall') $$, 'scrap a spare');
select throws_ok($$ select public.record_tire_event(pg_temp.tire('DOTA2'), 'scrapped', current_date, null, null, null) $$,
  'P0001', 'Take the tire off first', 'a mounted tire is removed before it is scrapped');
select throws_ok($$ select public.mount_tire(pg_temp.tire('DOTA1'), 'truck', pg_temp.truck('110'), 'D2-LO', current_date, null) $$,
  'P0001', null, 'a scrapped tire can''t be mounted');

-- direct writes are closed: status and position only through the functions
select throws_ok($$ update public.tires set status = 'spare' where id = pg_temp.tire('DOTA2') $$, '42501', null, 'status is not directly updatable');
select throws_ok($$ insert into public.tire_events (organization_id, tire_id, event_type, event_on)
  values ('a0000000-0000-4000-8000-000000000001', pg_temp.tire('DOTA2'), 'repaired', current_date) $$, '42501', null, 'events only through the functions');
select lives_ok($$ update public.tires set notes = 'Front pair' where id = pg_temp.tire('DOTA2') $$, 'details can be corrected');
select pg_temp.logout();

-- =============================================================================
-- History and wide singles
-- =============================================================================
select results_eq($$ select event_type::text, position, from_position from public.tire_events where tire_id = pg_temp.tire('DOTA1') order by created_at $$,
  $$ values ('purchased', null::text, null::text), ('mounted', 'D1-LO', null), ('rotated', 'D1-LI', 'D1-LO'), ('tread_check', 'D1-LI', null),
            ('removed', 'D1-LI', null), ('retreaded', null, null), ('scrapped', null, null) $$,
  'the history shows every position the tire was on');

select throws_ok($$ update public.trucks set wide_single = true where id = pg_temp.truck('110') $$,
  'P0001', 'Take the tires off the positions that change first', 'no switch to wide singles over mounted duals');
select lives_ok($$ update public.trucks set wide_single = true where id = pg_temp.truck('111') $$, 'an empty truck can switch to wide singles');

-- =============================================================================
-- Who may
-- =============================================================================
select pg_temp.login('10000000-0000-4000-8000-000000000003'); -- dispatcher
select ok((select count(*) from public.tires) > 0, 'a dispatcher sees tires');
select ok((select count(*) from public.tire_events) > 0, 'and their history');
select throws_ok($$ select public.add_tire('a0000000-0000-4000-8000-000000000001', 'X', '1', null, null, null, 0, null, null, null) $$,
  '42501', null, 'a dispatcher can''t add tires');
select throws_ok($$ select public.rotate_tire(pg_temp.tire('DOTA2'), 'D2-LO', current_date, null) $$, '42501', null, 'nor move them');
select pg_temp.logout();

select pg_temp.login('20000000-0000-4000-8000-000000000001'); -- Org B
select is((select count(*)::int from public.tires where organization_id = 'a0000000-0000-4000-8000-000000000001'), 0, 'Org B sees none of Org A''s tires');
select is((select count(*)::int from public.tire_events where organization_id = 'a0000000-0000-4000-8000-000000000001'), 0, 'nor their history');
select throws_ok($$ select public.remove_tire(pg_temp.tire('DOTA2'), 'spare', current_date, null, null, null) $$, '42501', null,
  'Org B can''t touch Org A''s tires');
select throws_ok($$ select public.add_tire('a0000000-0000-4000-8000-000000000001', 'X', '1', null, null, null, 0, null, null, null) $$,
  '42501', null, 'nor add tires to Org A');
select pg_temp.logout();

select ok((select count(*) from public.audit_logs where table_name = 'tire_events') > 0, 'tire events are audited');

select * from finish();
rollback;
