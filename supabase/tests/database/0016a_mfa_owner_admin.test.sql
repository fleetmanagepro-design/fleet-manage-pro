-- Tests for migration 0016a (two-step sign-in for owners and admins). Run: npm run test:db
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Sign in with a password only (aal1) or after the authenticator code (aal2).
create function pg_temp.login(uid text, aal text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', aal)::text, true);
  select set_config('role', 'authenticated', true);
$$;
create function pg_temp.logout() returns void language sql as $$
  select set_config('role', 'postgres', true);
  select set_config('request.jwt.claims', '', true);
$$;

create temp table ids as select 'a0000000-0000-4000-8000-000000000001'::uuid as org;
grant select on ids to authenticated;

-- =============================================================================
-- Owner and admin: nothing without the second step
-- =============================================================================
select pg_temp.login('10000000-0000-4000-8000-000000000001', 'aal1'); -- owner, password only
select ok(public.mfa_required(), 'an owner needs the second step');
select ok(not public.has_permission((select org from ids), 'fleet.view'), 'without it, no permission');
select ok(not public.is_org_owner((select org from ids)), 'and not treated as the owner');
select is((select count(*)::int from public.trucks), 0, 'sees no trucks');
select is((select count(*)::int from public.loads), 0, 'no loads');
select is((select count(*)::int from public.drivers), 0, 'no drivers');
select throws_ok($$ insert into public.customers (organization_id, name) values ((select org from ids), 'Stolen Password LLC') $$,
  '42501', null, 'and cannot write');
select ok((select count(*) from public.organization_members) > 0, 'the company and its members are still readable (to send them to the second step)');
select pg_temp.logout();

select pg_temp.login('10000000-0000-4000-8000-000000000002', 'aal1'); -- admin, password only
select ok(public.mfa_required(), 'an admin needs the second step');
select is((select count(*)::int from public.trucks), 0, 'an admin without it sees no trucks');
select throws_ok($$ select public.delete_comment(gen_random_uuid()) $$, '42501', null, 'nor does anything owner-only');
select pg_temp.logout();

select pg_temp.login('10000000-0000-4000-8000-000000000001', 'aal2'); -- owner after the code
select is((select count(*)::int from public.trucks), 12, 'with the second step the owner sees the 12 trucks');
select ok(public.is_org_owner((select org from ids)), 'and is the owner again');
select pg_temp.logout();

select pg_temp.login('10000000-0000-4000-8000-000000000002', 'aal2');
select ok((select count(*) from public.loads) > 0, 'the admin too');
select pg_temp.logout();

-- =============================================================================
-- Other members are not affected
-- =============================================================================
select pg_temp.login('10000000-0000-4000-8000-000000000004', 'aal1'); -- shop
select ok(not public.mfa_required(), 'other members don''t need it');
select is((select count(*)::int from public.trucks), 12, 'and work with a password only');
select pg_temp.logout();

select pg_temp.login('10000000-0000-4000-8000-000000000003', 'aal1'); -- dispatcher
select ok((select count(*) from public.loads) > 0, 'a dispatcher too');
select pg_temp.logout();

-- =============================================================================
-- Organization isolation still holds with the second step
-- =============================================================================
select pg_temp.login('20000000-0000-4000-8000-000000000001', 'aal2'); -- Org B owner
select is((select count(*)::int from public.trucks where organization_id = (select org from ids)), 0, 'Org B owner sees no Org A trucks');
select ok(not public.has_permission((select org from ids), 'fleet.view'), 'and holds no permission there');
select pg_temp.logout();

select * from finish();
rollback;
