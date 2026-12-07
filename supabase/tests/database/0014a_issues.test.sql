-- Tests for migration 0014a (issues). Run: npm run test:db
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

-- Seed: ISS-1001 open on truck 103 (Luis's), ISS-1002 open on trailer 5302. Truck 105 is Priya's.
create temp table ids as select
  'a0000000-0000-4000-8000-000000000001'::uuid as org,
  (select id from public.trucks where organization_id = 'a0000000-0000-4000-8000-000000000001' and unit_number = '103') as truck_103,
  (select id from public.trucks where organization_id = 'a0000000-0000-4000-8000-000000000001' and unit_number = '105') as truck_105,
  (select id from public.trailers where organization_id = 'a0000000-0000-4000-8000-000000000001' and unit_number = '5302') as trailer,
  (select id from public.issues where issue_number = 'ISS-1001') as iss_truck,
  (select id from public.issues where issue_number = 'ISS-1002') as iss_trailer;
grant select on ids to authenticated;

select has_table('public', 'issues', 'issues exists');
select ok((select relrowsecurity from pg_class where oid = 'public.issues'::regclass), 'RLS on issues');

-- =============================================================================
-- Reporting
-- =============================================================================
select pg_temp.login('10000000-0000-4000-8000-000000000003'); -- Luis (dispatcher)
select lives_ok($$ insert into public.issues (organization_id, asset_type, truck_id, title, priority, status, issue_number, reported_by, reported_on)
                   values ((select org from ids), 'truck', (select truck_103 from ids), 'Mirror cracked', 'medium', 'resolved',
                           'ISS-9', '10000000-0000-4000-8000-000000000003', '2020-01-01') $$,
  'a dispatcher reports an issue on his truck');
select is((select status::text || ' ' || (issue_number <> 'ISS-9')::text from public.issues where title = 'Mirror cracked'),
  'open true', 'a new issue is open and numbered by the company, whatever was sent');
select throws_ok($$ insert into public.issues (organization_id, asset_type, truck_id, title, reported_by)
                    values ((select org from ids), 'truck', (select truck_105 from ids), 'x', '10000000-0000-4000-8000-000000000003') $$,
  '42501', null, 'not on a truck he can''t see');
select lives_ok($$ insert into public.issues (organization_id, asset_type, trailer_id, title, reported_by)
                   values ((select org from ids), 'trailer', (select trailer from ids), 'Door hinge bent', '10000000-0000-4000-8000-000000000003') $$,
  'on any trailer');
select is((select count(*)::int from public.issues where truck_id = (select truck_105 from ids)), 0, 'he sees no issues on Priya''s truck');
with u as (update public.issues set title = 'x' where id = (select iss_truck from ids) returning 1)
select is((select count(*)::int from u), 0, 'a dispatcher cannot edit issues');
select throws_ok($$ select public.resolve_issue((select iss_truck from ids)) $$, '42501', 'Issue not found', 'nor resolve them');
select throws_ok($$ update public.issues set status = 'resolved' $$, '42501', null, 'the status changes only through the functions');
select throws_ok($$ delete from public.issues $$, '42501', null, 'issues are never deleted');
select pg_temp.logout();
select is((select reported_by from public.issues where title = 'Door hinge bent'), '10000000-0000-4000-8000-000000000003'::uuid,
  'signed by the reporter');

-- =============================================================================
-- Maintenance handles them
-- =============================================================================
select pg_temp.login('10000000-0000-4000-8000-000000000004'); -- shop
select lives_ok($$ update public.issues set priority = 'critical' where id = (select iss_truck from ids) $$, 'the shop sets the priority');
select throws_ok($$ select public.dismiss_issue((select iss_trailer from ids), '  ') $$, 'P0001', 'Say why it is dismissed', 'dismissing needs a reason');
select lives_ok($$ select public.dismiss_issue((select iss_trailer from ids), 'Bulb replaced by the driver') $$, 'the shop dismisses with a reason');
with u as (update public.issues set title = 'x' where id = (select iss_trailer from ids) returning 1)
select is((select count(*)::int from u), 0, 'a closed issue cannot be edited');
select lives_ok($$ select public.reopen_issue((select iss_trailer from ids)) $$, 'and reopens it');
select is((select status::text from public.issues where id = (select iss_trailer from ids)), 'open', 'open again');
select pg_temp.logout();

-- A work order fixes the issue: closing it resolves the issue; voiding puts it back.
select pg_temp.login('10000000-0000-4000-8000-000000000004');
create temp table wo (id uuid);
grant all on wo to authenticated;
with x as (insert into public.work_orders (organization_id, asset_type, truck_id, wo_type, opened_on, description, in_house)
  values ((select org from ids), 'truck', (select truck_103 from ids), 'repair', current_date - 1, 'Diagnose check engine light', true) returning id)
insert into wo select id from x;
select throws_ok($$ select public.link_issue_work_order((select iss_trailer from ids), (select id from wo)) $$,
  'P0001', 'That work order is for another truck or trailer', 'an issue goes only on a work order for its own asset');
select lives_ok($$ select public.link_issue_work_order((select iss_truck from ids), (select id from wo)) $$, 'the issue goes on the work order');
select lives_ok($$ select public.close_work_order((select id from wo), current_date) $$, 'the work order is closed');
select is((select status::text || ' / ' || resolution_note from public.issues where id = (select iss_truck from ids)),
  'resolved / Fixed on ' || (select work_order_number from public.work_orders where id = (select id from wo)),
  'closing the work order resolves the issue');
select lives_ok($$ select public.void_work_order((select id from wo), 'Opened on the wrong truck') $$, 'the work order is voided');
select is((select status::text || ' ' || (work_order_id is null)::text from public.issues where id = (select iss_truck from ids)),
  'open true', 'voiding it puts the issue back to open, unlinked');
select pg_temp.logout();

-- =============================================================================
-- Organization isolation
-- =============================================================================
select pg_temp.login('20000000-0000-4000-8000-000000000001'); -- Org B owner
select is((select count(*)::int from public.issues), 0, 'Org B sees no Org A issues');
select throws_ok($$ insert into public.issues (organization_id, asset_type, truck_id, title, reported_by)
                    values ((select org from ids), 'truck', (select truck_103 from ids), 'x', '20000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'Org B cannot report on Org A trucks');
select throws_ok($$ select public.resolve_issue((select iss_truck from ids)) $$, '42501', 'Issue not found', 'nor resolve Org A issues');
select pg_temp.logout();

select * from finish();
rollback;
