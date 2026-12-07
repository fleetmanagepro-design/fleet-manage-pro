-- Tests for migration 0012a (driver qualification file). Run: npm run test:db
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

create temp table ids as select
  (select id from public.drivers where last_name = 'Carter' and organization_id = 'a0000000-0000-4000-8000-000000000001') as a_driver,
  (select id from public.drivers where organization_id = 'b0000000-0000-4000-8000-000000000001' limit 1) as b_driver;
grant select on ids to authenticated;

select has_column('public', 'drivers', 'route_type', 'drivers have OTR / regional / local');
select has_column('public', 'drivers', 'mvr_checked_on', 'drivers have the last MVR date');
select has_column('public', 'drivers', 'clearinghouse_checked_on', 'drivers have the last Clearinghouse query date');
select has_column('public', 'drivers', 'psp_checked_on', 'drivers have the PSP date');
select is((select endorsements from public.drivers where id = (select a_driver from ids)), array['H', 'N', 'T'], 'seed: Carter''s endorsements');

-- Codes are the ones printed on a CDL.
select throws_ok($$ update public.drivers set endorsements = array['H', 'Q'] where id = (select a_driver from ids) $$,
  '23514', null, 'unknown endorsement codes are refused');
select throws_ok($$ update public.drivers set restrictions = array['A'] where id = (select a_driver from ids) $$,
  '23514', null, 'unknown restriction codes are refused');
select throws_ok($$ update public.drivers set route_type = 'interstate' where id = (select a_driver from ids) $$,
  '22P02', null, 'only OTR, regional or local');

-- Who can edit: those with drivers.edit (accounting), not dispatchers.
select pg_temp.login('10000000-0000-4000-8000-000000000005'); -- accounting
select lives_ok($$ update public.drivers set route_type = 'local', endorsements = array['H', 'X'], restrictions = array['L'],
                   mvr_checked_on = '2026-06-01', clearinghouse_checked_on = '2026-06-02', psp_checked_on = '2024-01-05',
                   hazmat_expires_on = '2030-01-01', twic_expires_on = '2029-01-01', passport_expires_on = '2031-01-01'
                   where id = (select a_driver from ids) $$, 'a driver editor saves the qualification file');
select pg_temp.logout();
select is((select route_type::text || ' ' || array_to_string(endorsements, ',') || ' ' || mvr_checked_on::text
           from public.drivers where id = (select a_driver from ids)), 'local H,X 2026-06-01', 'saved');

select pg_temp.login('10000000-0000-4000-8000-000000000003'); -- dispatcher: sees Carter, can't edit drivers
with u as (update public.drivers set mvr_checked_on = '2026-07-01' where id = (select a_driver from ids) returning 1)
select is((select count(*)::int from u), 0, 'a dispatcher cannot change the qualification file');
select pg_temp.logout();

-- Organization isolation
select pg_temp.login('20000000-0000-4000-8000-000000000001'); -- Org B owner
with u as (update public.drivers set mvr_checked_on = '2026-07-01' where id = (select a_driver from ids) returning 1)
select is((select count(*)::int from u), 0, 'Org B cannot change an Org A driver''s file');
select is((select count(*)::int from public.drivers where id = (select a_driver from ids)), 0, 'nor read it');
select pg_temp.logout();
select is((select mvr_checked_on from public.drivers where id = (select a_driver from ids)), '2026-06-01'::date, 'unchanged');

-- 0012b: W-2 or 1099
select has_column('public', 'drivers', 'tax_classification', 'drivers are W-2 or 1099');
select is((select tax_classification::text from public.drivers where last_name = 'Long'), '1099', 'seed: owner-operators are 1099');
select throws_ok($$ update public.drivers set tax_classification = 'c2c' where id = (select a_driver from ids) $$,
  '22P02', null, 'only W-2 or 1099');
select pg_temp.login('10000000-0000-4000-8000-000000000005'); -- accounting
select lives_ok($$ update public.drivers set tax_classification = '1099' where id = (select a_driver from ids) $$,
  'a driver editor sets W-2 / 1099');
select pg_temp.logout();
select pg_temp.login('10000000-0000-4000-8000-000000000003'); -- dispatcher
with u as (update public.drivers set tax_classification = 'w2' where id = (select a_driver from ids) returning 1)
select is((select count(*)::int from u), 0, 'a dispatcher cannot change it');
select pg_temp.logout();
select pg_temp.login('20000000-0000-4000-8000-000000000001'); -- Org B owner
with u as (update public.drivers set tax_classification = 'w2' where id = (select a_driver from ids) returning 1)
select is((select count(*)::int from u), 0, 'Org B cannot change it');
select pg_temp.logout();
select is((select tax_classification::text from public.drivers where id = (select a_driver from ids)), '1099', 'unchanged by others');

select * from finish();
rollback;
