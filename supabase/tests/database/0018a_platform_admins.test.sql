-- Tests for migration 0018a (only platform administrators open new companies). Run: npm run test:db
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

-- Seed: Lakeside owner 1000..01 is the platform administrator; Prairie Haul owner 2000..01 is not.
select is((select count(*)::int from public.organizations), 2, 'two companies to start with');

-- An owner of another company may not open one
select pg_temp.login('20000000-0000-4000-8000-000000000001');
select ok(not public.is_platform_admin(), 'Org B owner is not a platform administrator');
select throws_ok($$ select public.create_organization('Side Business LLC') $$, '42501',
  'Only the platform administrator can open a new company', 'an owner cannot open a company');
select throws_ok($$ select * from public.platform_admins $$, '42501', null, 'and cannot read the list');
select throws_ok($$ insert into public.platform_admins (user_id) values ('20000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'or add themselves to it');
select pg_temp.logout();

-- Nor may a dispatcher, or anyone signed out
select pg_temp.login('10000000-0000-4000-8000-000000000003');
select throws_ok($$ select public.create_organization('Dispatch Co') $$, '42501', null, 'a dispatcher cannot open a company');
select pg_temp.logout();
select set_config('role', 'anon', true);
select throws_ok($$ select public.is_platform_admin() $$, '42501', null, 'anon cannot ask');
select pg_temp.logout();

-- The platform administrator may, and becomes its owner
select pg_temp.login('10000000-0000-4000-8000-000000000001');
select ok(public.is_platform_admin(), 'the seeded owner is the platform administrator');
select throws_ok($$ select * from public.platform_admins $$, '42501', null, 'who cannot read the list from the app either');
select lives_ok($$ select public.create_organization('New Carrier LLC') $$, 'the platform administrator opens a company');
select pg_temp.logout();

select is((select count(*)::int from public.organizations), 3, 'only that company was created');
select is((select array_agg(r.system_key::text) from public.member_roles mr
  join public.org_roles r on r.id = mr.role_id
  join public.organizations o on o.id = mr.organization_id
  where o.name = 'New Carrier LLC' and mr.user_id = '10000000-0000-4000-8000-000000000001'),
  array['owner'], 'and its creator is the owner');

select * from finish();
rollback;
