-- Tests for migration 0013a (driver qualification file document types). Run: npm run test:db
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
create function pg_temp.put(path text) returns void language sql as $$
  insert into storage.objects (bucket_id, name, metadata)
  values ('documents', path, jsonb_build_object('size', 100, 'mimetype', 'application/pdf'));
$$;

create temp table ids as select
  'a0000000-0000-4000-8000-000000000001'::uuid as org,
  (select id from public.drivers where last_name = 'Carter') as driver,
  (select id from public.trucks where organization_id = 'a0000000-0000-4000-8000-000000000001' and unit_number = '101') as truck;
grant select on ids to authenticated;

-- Each new type is accepted on a driver, uploaded by someone who may add driver documents.
create temp table new_types as
select t, gen_random_uuid() as id from unnest(array['psp', 'clearinghouse', 'road_test', 'employment_verification']) t;
grant select on new_types to authenticated;
select pg_temp.put((select org from ids)::text || '/driver/' || id::text || '/' || t || '.pdf') from new_types;

select pg_temp.login('10000000-0000-4000-8000-000000000005'); -- accounting: drivers.view + documents.add
select lives_ok(format($$ insert into public.documents (id, organization_id, entity_type, driver_id, doc_type, file_name, storage_path, mime_type, size_bytes)
                          values (%L, %L, 'driver', %L, %L, %L, %L, 'application/pdf', 1) $$,
                       n.id, (select org from ids), (select driver from ids), n.t, n.t || '.pdf',
                       (select org from ids)::text || '/driver/' || n.id::text || '/' || n.t || '.pdf'),
                'a driver can have a ' || n.t || ' document')
from new_types n;
select pg_temp.logout();
select is((select count(*)::int from public.documents where id in (select id from new_types)), 4, 'all four are on file');

-- They are driver documents only.
select pg_temp.put((select org from ids)::text || '/truck/44444444-4444-4444-8444-444444444444/psp.pdf');
select throws_ok($$ insert into public.documents (id, organization_id, entity_type, truck_id, doc_type, file_name, storage_path, mime_type, size_bytes)
                    values ('44444444-4444-4444-8444-444444444444', (select org from ids), 'truck', (select truck from ids), 'psp', 'psp.pdf',
                      (select org from ids)::text || '/truck/44444444-4444-4444-8444-444444444444/psp.pdf', 'application/pdf', 1) $$,
  '23514', null, 'a truck can''t have a PSP report');

-- Org isolation still holds for the new types.
select pg_temp.login('20000000-0000-4000-8000-000000000001'); -- Org B owner
select is((select count(*)::int from public.documents where id in (select id from new_types)), 0, 'Org B does not see them');
select pg_temp.logout();

select * from finish();
rollback;
