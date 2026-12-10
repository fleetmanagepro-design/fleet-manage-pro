-- Tests for migration 0017a (insurance policies). Run: npm run test:db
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
  'a0000000-0000-4000-8000-000000000001'::uuid as org,
  'b0000000-0000-4000-8000-000000000001'::uuid as org_b,
  'c1700000-0000-4000-8000-000000000001'::uuid as al,
  'c1700000-0000-4000-8000-000000000002'::uuid as pd,
  'c1700000-0000-4000-8000-000000000005'::uuid as b_al,
  (select id from public.trucks where organization_id = 'a0000000-0000-4000-8000-000000000001' and unit_number = '104') as truck_104,
  (select id from public.trucks where organization_id = 'a0000000-0000-4000-8000-000000000001' and unit_number = '101') as truck_101,
  (select id from public.trucks where organization_id = 'b0000000-0000-4000-8000-000000000001' and unit_number = 'PH1') as truck_ph1;
grant select on ids to authenticated;

select has_table('public', 'insurance_policies', 'insurance_policies exists');
select has_table('public', 'insurance_policy_units', 'insurance_policy_units exists');
select ok((select relrowsecurity from pg_class where oid = 'public.insurance_policies'::regclass), 'RLS on insurance_policies');
select ok((select relrowsecurity from pg_class where oid = 'public.insurance_policy_units'::regclass), 'RLS on insurance_policy_units');
select ok((select 'insurance.edit' = any (permissions) from public.org_roles
           where organization_id = (select org from ids) and system_key = 'admin'), 'existing Admin roles get insurance.edit');
select ok(not exists (select 1 from public.org_roles where system_key in ('dispatcher', 'maintenance', 'accounting', 'viewer')
                      and 'insurance.view' = any (permissions)), 'other built-in roles do not see insurance');

-- =============================================================================
-- Admin adds, edits, schedules units, voids
-- =============================================================================
select pg_temp.login('10000000-0000-4000-8000-000000000002'); -- Dana (admin)
select is((select count(*)::int from public.insurance_policies), 4, 'admin sees the company''s policies');
create temp table newp (id uuid);
grant all on newp to authenticated;
select lives_ok($$ with i as (insert into public.insurance_policies (organization_id, coverage, insurer, policy_number, starts_on, expires_on, limit_cents)
                   values ((select org from ids), 'trailer_interchange', 'Great Lakes Mutual', 'TI-1', current_date, current_date + 365, 2500000) returning id)
                   insert into newp select id from i $$, 'admin adds a policy');
select throws_ok($$ insert into public.insurance_policies (organization_id, coverage, insurer, policy_number, starts_on, expires_on)
                    values ((select org from ids), 'cargo', 'X', 'C-1', current_date, current_date) $$,
  '23514', null, 'a policy ends after it starts');
select throws_ok($$ insert into public.insurance_policies (organization_id, coverage, insurer, policy_number, starts_on, expires_on, premium_cents)
                    values ((select org from ids), 'cargo', 'X', 'C-1', current_date, current_date + 1, 1000) $$,
  '23514', null, 'a premium needs monthly or annual');
select lives_ok($$ update public.insurance_policies set notes = 'Renewal quote requested' where id = (select al from ids) $$, 'admin edits it');
select throws_ok($$ update public.insurance_policies set organization_id = (select org_b from ids) where id = (select al from ids) $$,
  '42501', null, 'the company can''t be changed');
select throws_ok($$ delete from public.insurance_policies $$, '42501', null, 'policies are never deleted');

select lives_ok($$ insert into public.insurance_policy_units (organization_id, policy_id, asset_type, truck_id, added_on)
                   values ((select org from ids), (select pd from ids), 'truck', (select truck_104 from ids), current_date) $$,
  'admin puts truck 104 on the physical damage policy');
select throws_ok($$ insert into public.insurance_policy_units (organization_id, policy_id, asset_type, truck_id, added_on)
                    values ((select org from ids), (select pd from ids), 'truck', (select truck_104 from ids), current_date) $$,
  '23505', null, 'a unit is on a policy once at a time');
select lives_ok($$ update public.insurance_policy_units set removed_on = current_date
                   where policy_id = (select pd from ids) and truck_id = (select truck_104 from ids) and removed_on is null $$,
  'admin takes it off');
select throws_ok($$ update public.insurance_policy_units set removed_on = current_date + 1
                    where policy_id = (select pd from ids) and truck_id = (select truck_104 from ids) $$,
  'P0001', 'This unit was already taken off the policy', 'a removal is final');
select throws_ok($$ update public.insurance_policy_units set added_on = current_date - 1
                    where policy_id = (select pd from ids) and truck_id = (select truck_101 from ids) $$,
  '42501', null, 'only the removal date can change');
select throws_ok($$ delete from public.insurance_policy_units $$, '42501', null, 'units are never deleted');
select lives_ok($$ insert into public.insurance_policy_units (organization_id, policy_id, asset_type, truck_id, added_on)
                   values ((select org from ids), (select pd from ids), 'truck', (select truck_104 from ids), current_date) $$,
  'and can put it back later');
select throws_ok($$ insert into public.insurance_policy_units (organization_id, policy_id, asset_type, truck_id, added_on)
                    values ((select org from ids), (select pd from ids), 'truck', (select truck_ph1 from ids), current_date) $$,
  '23503', null, 'another company''s truck can''t go on the policy');

select throws_ok($$ select public.void_insurance_policy((select id from newp), ' ') $$, 'P0001', 'Say why it is voided', 'voiding needs a reason');
select lives_ok($$ select public.void_insurance_policy((select id from newp), 'Duplicate entry') $$, 'admin voids it');
with u as (update public.insurance_policies set notes = 'x' where id = (select id from newp) returning 1)
select is((select count(*)::int from u), 0, 'a voided policy can''t be edited');
select throws_ok($$ insert into public.insurance_policy_units (organization_id, policy_id, asset_type, truck_id, added_on)
                    values ((select org from ids), (select id from newp), 'truck', (select truck_101 from ids), current_date) $$,
  'P0001', 'A voided policy can''t be changed', 'no units go on a voided policy');
select pg_temp.logout();
select ok((select voided_by = '10000000-0000-4000-8000-000000000002' and void_reason = 'Duplicate entry'
           from public.insurance_policies where id = (select id from newp)), 'it is kept, with who voided it and why');
select ok((select count(*) from public.audit_logs where table_name = 'insurance_policy_units') > 0, 'unit changes are audited');

-- =============================================================================
-- Roles without insurance permissions
-- =============================================================================
select pg_temp.login('10000000-0000-4000-8000-000000000004'); -- shop
select is((select count(*)::int from public.insurance_policies), 0, 'maintenance does not see policies');
select is((select count(*)::int from public.insurance_policy_units), 0, 'nor units on them');
select throws_ok($$ insert into public.insurance_policies (organization_id, coverage, insurer, policy_number, starts_on, expires_on)
                    values ((select org from ids), 'cargo', 'X', 'C-1', current_date, current_date + 1) $$,
  '42501', null, 'and cannot add them');
select throws_ok($$ select public.void_insurance_policy((select al from ids), 'x') $$, '42501', 'Policy not found', 'nor void them');
select pg_temp.logout();

select pg_temp.login('10000000-0000-4000-8000-000000000005'); -- accounting
select is((select count(*)::int from public.insurance_policies), 0, 'accounting does not see policies by default');
select pg_temp.logout();

-- =============================================================================
-- Two-step sign-in still applies
-- =============================================================================
select set_config('request.jwt.claims', json_build_object('sub', '10000000-0000-4000-8000-000000000002', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select set_config('role', 'authenticated', true);
select is((select count(*)::int from public.insurance_policies), 0, 'an admin without two-step sign-in sees no policies');
select pg_temp.logout();

-- =============================================================================
-- Organization isolation
-- =============================================================================
select pg_temp.login('20000000-0000-4000-8000-000000000001'); -- Org B owner
select is((select count(*)::int from public.insurance_policies), 1, 'Org B sees only its own policy');
select is((select count(*)::int from public.insurance_policy_units where organization_id = (select org from ids)), 0,
  'Org B sees no Org A units');
select throws_ok($$ insert into public.insurance_policies (organization_id, coverage, insurer, policy_number, starts_on, expires_on)
                    values ((select org from ids), 'cargo', 'X', 'C-1', current_date, current_date + 1) $$,
  '42501', null, 'Org B cannot add policies to Org A');
select throws_ok($$ insert into public.insurance_policy_units (organization_id, policy_id, asset_type, truck_id, added_on)
                    values ((select org from ids), (select al from ids), 'truck', (select truck_101 from ids), current_date) $$,
  '42501', null, 'Org B cannot put units on Org A policies');
with u as (update public.insurance_policies set notes = 'hacked' where id = (select al from ids) returning 1)
select is((select count(*)::int from u), 0, 'Org B cannot edit Org A policies');
select throws_ok($$ select public.void_insurance_policy((select al from ids), 'x') $$, '42501', 'Policy not found', 'nor void them');
select throws_ok($$ insert into public.insurance_policy_units (organization_id, policy_id, asset_type, truck_id, added_on)
                    values ((select org_b from ids), (select al from ids), 'truck', (select truck_ph1 from ids), current_date) $$,
  '23503', null, 'nor point their own rows at an Org A policy');
select pg_temp.logout();

select * from finish();
rollback;
