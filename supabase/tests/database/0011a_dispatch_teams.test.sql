-- Tests for migration 0011a (dispatch teams, a driver's dispatcher, limited visibility). Run: npm run test:db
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

-- Seed: Priya (..09) has the two drivers of truck 105, Luis (..03) the drivers of the other trucks and one without a truck,
-- the driver on 112 has no dispatcher. Carla (..10) leads Team North = Luis + Priya.
create temp table ids as
select
  (select d.id from public.drivers d join public.trucks t on t.id = d.default_truck_id
    where t.organization_id = 'a0000000-0000-4000-8000-000000000001' and t.unit_number = '101') as luis_driver,
  (select d.id from public.drivers d join public.trucks t on t.id = d.default_truck_id
    where t.organization_id = 'a0000000-0000-4000-8000-000000000001' and t.unit_number = '105' and d.first_name = 'Michael') as priya_driver,
  (select d.id from public.drivers d join public.trucks t on t.id = d.default_truck_id
    where t.organization_id = 'a0000000-0000-4000-8000-000000000001' and t.unit_number = '112') as free_driver,
  (select id from public.trucks where organization_id = 'a0000000-0000-4000-8000-000000000001' and unit_number = '101') as luis_truck,
  (select id from public.trucks where organization_id = 'a0000000-0000-4000-8000-000000000001' and unit_number = '105') as priya_truck,
  (select id from public.trucks where organization_id = 'a0000000-0000-4000-8000-000000000001' and unit_number = '112') as free_truck,
  'd1000000-0000-4000-8000-000000000001'::uuid as team;
grant select on ids to authenticated;

-- A document on Priya's driver and one on her truck.
insert into storage.objects (bucket_id, name, owner, metadata)
values ('documents', 'a0000000-0000-4000-8000-000000000001/driver/e1000000-0000-4000-8000-000000000001/cdl.pdf', null,
        '{"mimetype":"application/pdf","size":100}'),
       ('documents', 'a0000000-0000-4000-8000-000000000001/truck/e1000000-0000-4000-8000-000000000002/reg.pdf', null,
        '{"mimetype":"application/pdf","size":100}');
insert into public.documents (id, organization_id, entity_type, driver_id, truck_id, doc_type, file_name, storage_path, mime_type, size_bytes)
values ('e1000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'driver', (select priya_driver from ids), null,
        'cdl', 'cdl.pdf', 'a0000000-0000-4000-8000-000000000001/driver/e1000000-0000-4000-8000-000000000001/cdl.pdf', 'application/pdf', 100),
       ('e1000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', 'truck', null, (select priya_truck from ids),
        'registration', 'reg.pdf', 'a0000000-0000-4000-8000-000000000001/truck/e1000000-0000-4000-8000-000000000002/reg.pdf', 'application/pdf', 100);

-- =============================================================================
-- Schema
-- =============================================================================
select has_table('public', 'dispatch_teams', 'dispatch_teams exists');
select has_table('public', 'dispatch_team_members', 'dispatch_team_members exists');
select has_column('public', 'drivers', 'dispatcher_id', 'drivers have a dispatcher');
select ok((select relrowsecurity from pg_class where oid = 'public.dispatch_teams'::regclass), 'RLS on dispatch_teams');
select ok((select relrowsecurity from pg_class where oid = 'public.dispatch_team_members'::regclass), 'RLS on dispatch_team_members');

-- =============================================================================
-- A dispatcher sees their own drivers and trucks
-- =============================================================================
select pg_temp.login('10000000-0000-4000-8000-000000000003'); -- Luis
select is((select count(*)::int from public.drivers), 11, 'Luis sees his 11 drivers');
select is((select count(*)::int from public.drivers where id = (select priya_driver from ids)), 0, 'Luis does not see Priya''s driver');
select is((select count(*)::int from public.drivers where id = (select free_driver from ids)), 0, 'Luis does not see a driver without a dispatcher');
select is((select count(*)::int from public.trucks), 10, 'Luis sees the 10 trucks his drivers use');
select is((select count(*)::int from public.trucks where id = (select priya_truck from ids)), 0, 'Luis does not see Priya''s truck');
select is((select count(*)::int from public.trailers), 18, 'Luis sees every trailer');
select is((select count(*)::int from public.odometer_readings where truck_id = (select priya_truck from ids)), 0,
  'Luis does not see readings of Priya''s truck');
select ok((select count(*) from public.odometer_readings where truck_id = (select luis_truck from ids)) > 0,
  'Luis sees readings of his truck');
select ok((select count(*) from public.tires where truck_id = (select luis_truck from ids)) > 0, 'Luis sees tires on his truck');
select is((select count(*)::int from public.pm_schedules where truck_id = (select priya_truck from ids)), 0,
  'Luis does not see PM of Priya''s truck');
select is((select count(*)::int from public.documents where id in ('e1000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-000000000002')), 0,
  'Luis does not see documents of Priya''s driver and truck');
select is((select count(*)::int from storage.objects where name like '%/e1000000-0000-4000-8000-00000000000%'), 0,
  'Luis cannot read those files');
with u as (update public.trucks set status = 'in_shop' where id = (select priya_truck from ids) returning 1)
select is((select count(*)::int from u), 0, 'Luis cannot change the status of Priya''s truck');
select lives_ok($$ update public.trucks set status = 'active' where id = (select luis_truck from ids) $$,
  'Luis can change the status of his truck');
select throws_ok($$ select public.set_driver_dispatcher((select luis_driver from ids), '10000000-0000-4000-8000-000000000009') $$,
  '42501', 'Only owners, admins and team leaders can change a driver''s dispatcher', 'Luis cannot give his driver away');
select throws_ok($$ select public.set_driver_dispatcher((select priya_driver from ids), '10000000-0000-4000-8000-000000000003') $$,
  '42501', 'Driver not found', 'Luis cannot take Priya''s driver');
select throws_ok($$ insert into public.dispatch_teams (organization_id, name) values ('a0000000-0000-4000-8000-000000000001', 'Mine') $$,
  '42501', null, 'a dispatcher cannot create teams');
select is((select count(*)::int from public.dispatch_teams), 1, 'members see the teams');
select pg_temp.logout();

select pg_temp.login('10000000-0000-4000-8000-000000000009'); -- Priya
select is((select count(*)::int from public.drivers), 2, 'Priya sees her 2 drivers');
select is((select count(*)::int from public.trucks), 1, 'Priya sees her truck');
select is((select count(*)::int from public.documents where id in ('e1000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-000000000002')), 2,
  'Priya sees the documents of her driver and truck');
select pg_temp.logout();

-- =============================================================================
-- The team leader sees the team and moves drivers inside it
-- =============================================================================
select pg_temp.login('10000000-0000-4000-8000-000000000010'); -- Carla
select is((select count(*)::int from public.drivers), 13, 'Carla sees the 13 drivers of her team');
select is((select count(*)::int from public.trucks), 11, 'Carla sees the 11 trucks of her team');
select is((select count(*)::int from public.trucks where id = (select free_truck from ids)), 0, 'Carla does not see a truck outside her team');
select lives_ok($$ select public.set_driver_dispatcher((select priya_driver from ids), '10000000-0000-4000-8000-000000000003') $$,
  'Carla moves a driver from Priya to Luis');
select throws_ok($$ select public.set_driver_dispatcher((select luis_driver from ids), '10000000-0000-4000-8000-000000000008') $$,
  '42501', 'Only owners, admins and team leaders can change a driver''s dispatcher', 'Carla cannot give a driver to someone outside her team');
select throws_ok($$ select public.set_driver_dispatcher((select free_driver from ids), '10000000-0000-4000-8000-000000000003') $$,
  '42501', 'Driver not found', 'Carla cannot take a driver nobody gave her team');
select throws_ok($$ select public.set_driver_dispatcher((select luis_driver from ids), null) $$,
  '42501', null, 'Carla cannot leave a driver without a dispatcher');
-- Since 0011b a leader takes free members into her team and releases them (more in 0011b's tests).
select lives_ok($$ insert into public.dispatch_team_members (organization_id, user_id, team_id)
                   values ('a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000008', (select team from ids)) $$,
  'a team leader takes a free member into her team (0011b)');
select lives_ok($$ delete from public.dispatch_team_members where user_id = '10000000-0000-4000-8000-000000000008' $$,
  'and releases them');
select pg_temp.logout();
select is((select dispatcher_id from public.drivers where id = (select priya_driver from ids)),
  '10000000-0000-4000-8000-000000000003'::uuid, 'the move was saved');
select ok(exists (select 1 from public.audit_logs where table_name = 'drivers' and record_id = (select priya_driver from ids)
                  and new_data ->> 'dispatcher_id' = '10000000-0000-4000-8000-000000000003'), 'the move is in the audit log');

select pg_temp.login('10000000-0000-4000-8000-000000000003'); -- Luis
select is((select count(*)::int from public.drivers where id = (select priya_driver from ids)), 1, 'Luis now sees the moved driver');
select is((select count(*)::int from public.trucks where id = (select priya_truck from ids)), 1, 'and the truck comes with the driver');
select pg_temp.logout();
select pg_temp.login('10000000-0000-4000-8000-000000000009'); -- Priya
select is((select count(*)::int from public.trucks where id = (select priya_truck from ids)), 1,
  'Priya still sees the truck: her other driver uses it too');
select pg_temp.logout();

-- =============================================================================
-- Owners and admins manage teams and give any driver to anyone
-- =============================================================================
select pg_temp.login('10000000-0000-4000-8000-000000000002'); -- admin
select is((select count(*)::int from public.drivers where organization_id = 'a0000000-0000-4000-8000-000000000001'), 14, 'the admin sees all drivers');
select lives_ok($$ select public.set_driver_dispatcher((select free_driver from ids), '10000000-0000-4000-8000-000000000009') $$,
  'the admin gives the free driver to Priya');
select lives_ok($$ insert into public.dispatch_teams (id, organization_id, name, leader_id)
                   values ('d1000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', 'Team South', '10000000-0000-4000-8000-000000000008') $$,
  'the admin creates a team');
select throws_ok($$ insert into public.dispatch_teams (organization_id, name) values ('a0000000-0000-4000-8000-000000000001', 'team north') $$,
  '23505', null, 'team names are unique');
select throws_ok($$ insert into public.dispatch_team_members (organization_id, user_id, team_id)
                    values ('a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000003', 'd1000000-0000-4000-8000-000000000002') $$,
  '23505', null, 'a dispatcher is on one team only');
select throws_ok($$ insert into public.dispatch_team_members (organization_id, user_id, team_id)
                    values ('a0000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'd1000000-0000-4000-8000-000000000002') $$,
  '23503', null, 'only members of the company can be on a team');
select throws_ok($$ select public.set_driver_dispatcher((select luis_driver from ids), '20000000-0000-4000-8000-000000000001') $$,
  '22023', 'That dispatcher is not a member of this company', 'a driver''s dispatcher must be a member');
select throws_ok($$ update public.drivers set dispatcher_id = '10000000-0000-4000-8000-000000000009' where id = (select luis_driver from ids) $$,
  '42501', null, 'the dispatcher column changes only through set_driver_dispatcher');
select pg_temp.logout();

select pg_temp.login('10000000-0000-4000-8000-000000000008'); -- fleet manager: drivers.edit, sees all, no teams
select throws_ok($$ select public.set_driver_dispatcher((select luis_driver from ids), '10000000-0000-4000-8000-000000000009') $$,
  '42501', 'Only owners, admins and team leaders can change a driver''s dispatcher', 'a fleet manager cannot change dispatchers');
select lives_ok($$ insert into public.drivers (organization_id, first_name, last_name, driver_type, status)
                   values ('a0000000-0000-4000-8000-000000000001', 'New', 'Hire', 'company', 'active') $$,
  'a fleet manager can still add drivers');
select pg_temp.logout();
select is((select dispatcher_id from public.drivers where last_name = 'Hire'), null, 'a driver added by someone who sees all has no dispatcher yet');

-- A removed member's drivers lose their dispatcher; their team place goes too.
delete from public.member_roles where organization_id = 'a0000000-0000-4000-8000-000000000001' and user_id = '10000000-0000-4000-8000-000000000009';
delete from public.organization_members where organization_id = 'a0000000-0000-4000-8000-000000000001' and user_id = '10000000-0000-4000-8000-000000000009';
select is((select count(*)::int from public.drivers where dispatcher_id = '10000000-0000-4000-8000-000000000009'), 0,
  'a removed member leaves their drivers without a dispatcher');
select is((select count(*)::int from public.dispatch_team_members where user_id = '10000000-0000-4000-8000-000000000009'), 0,
  'and leaves their team');

-- =============================================================================
-- Organization isolation
-- =============================================================================
select pg_temp.login('20000000-0000-4000-8000-000000000001'); -- Org B owner
select is((select count(*)::int from public.dispatch_teams), 0, 'Org B does not see Org A teams');
select is((select count(*)::int from public.dispatch_team_members), 0, 'Org B does not see Org A team members');
select throws_ok($$ insert into public.dispatch_teams (organization_id, name) values ('a0000000-0000-4000-8000-000000000001', 'Hijack') $$,
  '42501', null, 'Org B cannot create a team in Org A');
with d as (delete from public.dispatch_teams returning 1) select is((select count(*)::int from d), 0, 'Org B cannot delete Org A teams');
select throws_ok($$ select public.set_driver_dispatcher((select luis_driver from ids), '20000000-0000-4000-8000-000000000001') $$,
  '42501', 'Driver not found', 'Org B cannot touch Org A drivers');
select is((select count(*)::int from public.drivers), 3, 'Org B still sees its 3 drivers');
select pg_temp.logout();

select pg_temp.login('10000000-0000-4000-8000-000000000002'); -- Org A admin
select is((select count(*)::int from public.drivers where organization_id = 'b0000000-0000-4000-8000-000000000001'), 0, 'Org A does not see Org B drivers');
select pg_temp.logout();

select * from finish();
rollback;
