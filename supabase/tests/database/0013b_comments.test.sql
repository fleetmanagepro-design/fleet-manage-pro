-- Tests for migration 0013b (comments on drivers, trucks, trailers and loads). Run: npm run test:db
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

-- Seed: Luis (..03) dispatches Carter; Priya (..09) the Reed team. Load 1066 is open (no dispatcher).
create temp table ids as select
  'a0000000-0000-4000-8000-000000000001'::uuid as org,
  (select id from public.drivers where last_name = 'Carter') as luis_driver,
  (select id from public.drivers where first_name = 'Michael' and last_name = 'Reed') as priya_driver,
  (select id from public.trucks where organization_id = 'a0000000-0000-4000-8000-000000000001' and unit_number = '101') as truck,
  (select id from public.trailers where organization_id = 'a0000000-0000-4000-8000-000000000001' and unit_number = '5301') as trailer,
  (select id from public.loads where organization_id = 'a0000000-0000-4000-8000-000000000001' and load_number = '1066') as open_load;
grant select on ids to authenticated;

create function pg_temp.comment(entity text, target uuid, body text) returns uuid language sql as $$
  insert into public.comments (organization_id, entity_type, driver_id, truck_id, trailer_id, load_id, body, created_by)
  values ('a0000000-0000-4000-8000-000000000001', entity,
          case when entity = 'driver' then target end, case when entity = 'truck' then target end,
          case when entity = 'trailer' then target end, case when entity = 'load' then target end,
          body, auth.uid())
  returning id;
$$;

select has_table('public', 'comments', 'comments exists');
select ok((select relrowsecurity from pg_class where oid = 'public.comments'::regclass), 'RLS on comments');

-- =============================================================================
-- Anyone who sees the record comments on it
-- =============================================================================
select pg_temp.login('10000000-0000-4000-8000-000000000003'); -- Luis
select lives_ok($$ select pg_temp.comment('driver', (select luis_driver from ids), 'Needs a new medical card') $$, 'Luis comments on his driver');
select lives_ok($$ select pg_temp.comment('truck', (select truck from ids), 'AC is weak') $$, 'on his truck');
select lives_ok($$ select pg_temp.comment('trailer', (select trailer from ids), 'Door seal torn') $$, 'on a trailer');
select lives_ok($$ select pg_temp.comment('load', (select open_load from ids), 'I can take this one Friday') $$, 'on an open load');
select throws_ok($$ select pg_temp.comment('driver', (select priya_driver from ids), 'x') $$,
  '42501', null, 'not on a driver he can''t see');
select throws_ok($$ insert into public.comments (organization_id, entity_type, driver_id, body, created_by)
                    values ((select org from ids), 'driver', (select luis_driver from ids), 'x', '10000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'a comment is always signed by its writer');
select throws_ok($$ select pg_temp.comment('driver', (select luis_driver from ids), '   ') $$, '23514', null, 'an empty comment is refused');
select throws_ok($$ update public.comments set body = 'edited' $$, '42501', null, 'comments can''t be edited');
select throws_ok($$ delete from public.comments $$, '42501', null, 'comments can''t be deleted directly');
select is((select count(*)::int from public.comments where driver_id = (select luis_driver from ids)), 1, 'Luis sees his comment');
select pg_temp.logout();

select pg_temp.login('10000000-0000-4000-8000-000000000009'); -- Priya
select is((select count(*)::int from public.comments where driver_id = (select luis_driver from ids)), 0,
  'Priya does not see comments on Luis''s driver');
select is((select count(*)::int from public.comments where trailer_id = (select trailer from ids)), 1, 'but sees trailer comments');
select pg_temp.logout();

select pg_temp.login('10000000-0000-4000-8000-000000000006'); -- viewer: no drivers.view
select throws_ok($$ select pg_temp.comment('driver', (select luis_driver from ids), 'x') $$, '42501', null,
  'a viewer cannot comment on drivers they can''t see');
select lives_ok($$ select pg_temp.comment('truck', (select truck from ids), 'Seen at the yard') $$, 'a viewer comments on a truck');
select pg_temp.logout();

-- =============================================================================
-- Only an owner deletes
-- =============================================================================
select pg_temp.login('10000000-0000-4000-8000-000000000003'); -- Luis
select throws_ok($$ select public.delete_comment((select id from public.comments where truck_id = (select truck from ids) limit 1)) $$,
  '42501', 'Only an owner can delete a comment', 'the writer cannot delete');
select pg_temp.logout();
select pg_temp.login('10000000-0000-4000-8000-000000000002'); -- admin
select throws_ok($$ select public.delete_comment((select id from public.comments where truck_id = (select truck from ids) limit 1)) $$,
  '42501', 'Only an owner can delete a comment', 'an admin cannot delete');
select pg_temp.logout();
select pg_temp.login('10000000-0000-4000-8000-000000000001'); -- owner
select lives_ok($$ select public.delete_comment((select id from public.comments where body = 'AC is weak')) $$, 'the owner deletes');
select pg_temp.logout();
select ok((select deleted_at is not null and deleted_by = '10000000-0000-4000-8000-000000000001' from public.comments where body = 'AC is weak'),
  'it is hidden, not removed');
select ok(exists (select 1 from public.audit_logs where table_name = 'comments' and new_data ->> 'deleted_at' is not null),
  'and the deletion is in the audit log');

-- =============================================================================
-- Organization isolation
-- =============================================================================
select pg_temp.login('20000000-0000-4000-8000-000000000001'); -- Org B owner
select is((select count(*)::int from public.comments), 0, 'Org B sees no Org A comments');
select throws_ok($$ select pg_temp.comment('truck', (select truck from ids), 'x') $$, '42501', null, 'Org B cannot comment on Org A records');
select throws_ok($$ select public.delete_comment((select id from public.comments limit 1)) $$, '42501', null, 'Org B cannot delete Org A comments');
select pg_temp.logout();
select is((select count(*)::int from public.comments where deleted_at is null), 4, 'Org A comments are intact');

select * from finish();
rollback;
