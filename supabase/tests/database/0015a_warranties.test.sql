-- Tests for migration 0015a (warranties). Run: npm run test:db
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

-- Seed: warranties on trucks 101 (engine), 102 (expired), 103 (base) and trailer 5311 (reefer unit). Truck 105 is Priya's.
create temp table ids as select
  'a0000000-0000-4000-8000-000000000001'::uuid as org,
  (select id from public.trucks where organization_id = 'a0000000-0000-4000-8000-000000000001' and unit_number = '101') as truck_101,
  (select id from public.trucks where organization_id = 'a0000000-0000-4000-8000-000000000001' and unit_number = '103') as truck_103,
  (select id from public.trucks where organization_id = 'a0000000-0000-4000-8000-000000000001' and unit_number = '105') as truck_105,
  (select id from public.trailers where organization_id = 'a0000000-0000-4000-8000-000000000001' and unit_number = '5302') as trailer,
  (select w.id from public.warranties w join public.trucks t on t.id = w.truck_id where t.unit_number = '101'
     and t.organization_id = 'a0000000-0000-4000-8000-000000000001') as w_101,
  (select w.id from public.warranties w join public.trucks t on t.id = w.truck_id where t.unit_number = '103'
     and t.organization_id = 'a0000000-0000-4000-8000-000000000001') as w_103;
grant select on ids to authenticated;

select has_table('public', 'warranties', 'warranties exists');
select ok((select relrowsecurity from pg_class where oid = 'public.warranties'::regclass), 'RLS on warranties');

-- =============================================================================
-- Maintenance editors add and edit
-- =============================================================================
select pg_temp.login('10000000-0000-4000-8000-000000000004'); -- shop
select lives_ok($$ insert into public.warranties (organization_id, asset_type, truck_id, coverage, starts_on, expires_at_miles)
                   values ((select org from ids), 'truck', (select truck_105 from ids), 'transmission', current_date, 750000) $$,
  'the shop adds a warranty');
select throws_ok($$ insert into public.warranties (organization_id, asset_type, truck_id, coverage, starts_on)
                    values ((select org from ids), 'truck', (select truck_105 from ids), 'engine', current_date) $$,
  '23514', null, 'a warranty ends at a date, a mileage or hours');
select throws_ok($$ insert into public.warranties (organization_id, asset_type, truck_id, coverage, starts_on, expires_at_hours)
                    values ((select org from ids), 'truck', (select truck_105 from ids), 'engine', current_date, 5000) $$,
  '23514', null, 'hours only for a reefer unit');
select throws_ok($$ insert into public.warranties (organization_id, asset_type, truck_id, coverage, starts_on, expires_on)
                    values ((select org from ids), 'truck', (select truck_105 from ids), 'engine', current_date, current_date - 1) $$,
  '23514', null, 'it can''t end before it starts');
select lives_ok($$ update public.warranties set warranty_number = 'EW-1' where id = (select w_101 from ids) $$, 'the shop edits it');
select throws_ok($$ update public.warranties set truck_id = (select truck_105 from ids) where id = (select w_101 from ids) $$,
  '42501', null, 'the truck can''t be changed');
select throws_ok($$ update public.warranties set voided_at = now() where id = (select w_101 from ids) $$,
  '42501', null, 'voiding only through the function');
select throws_ok($$ delete from public.warranties $$, '42501', null, 'warranties are never deleted');
select throws_ok($$ select public.void_warranty((select w_103 from ids), ' ') $$, 'P0001', 'Say why it is voided', 'voiding needs a reason');
select lives_ok($$ select public.void_warranty((select w_103 from ids), 'Entered on the wrong truck') $$, 'the shop voids it');
with u as (update public.warranties set notes = 'x' where id = (select w_103 from ids) returning 1)
select is((select count(*)::int from u), 0, 'a voided warranty can''t be edited');
select pg_temp.logout();
select ok((select voided_by = '10000000-0000-4000-8000-000000000004' and void_reason = 'Entered on the wrong truck'
           from public.warranties where id = (select w_103 from ids)), 'it is kept, with who voided it and why');

-- =============================================================================
-- Readers and dispatch visibility
-- =============================================================================
select pg_temp.login('10000000-0000-4000-8000-000000000003'); -- Luis (dispatcher: maintenance.view only)
select ok((select count(*) from public.warranties where truck_id = (select truck_101 from ids)) = 1, 'a dispatcher sees warranties on his trucks');
select is((select count(*)::int from public.warranties where truck_id = (select truck_105 from ids)), 0, 'but not on Priya''s truck');
select throws_ok($$ insert into public.warranties (organization_id, asset_type, truck_id, coverage, starts_on, expires_on)
                    values ((select org from ids), 'truck', (select truck_101 from ids), 'other', current_date, current_date + 1) $$,
  '42501', null, 'and cannot add them');
select throws_ok($$ select public.void_warranty((select w_101 from ids), 'x') $$, '42501', 'Warranty not found', 'nor void them');
select pg_temp.logout();

-- =============================================================================
-- Warranty repairs on work orders
-- =============================================================================
select pg_temp.login('10000000-0000-4000-8000-000000000004');
create temp table wo (id uuid);
grant all on wo to authenticated;
select throws_ok($$ insert into public.work_orders (organization_id, asset_type, trailer_id, wo_type, opened_on, description, in_house, warranty_id)
                    values ((select org from ids), 'trailer', (select trailer from ids), 'repair', current_date, 'x', true, (select w_101 from ids)) $$,
  'P0001', 'That warranty is for another truck or trailer', 'a warranty only covers its own truck');
with x as (insert into public.work_orders (organization_id, asset_type, truck_id, wo_type, opened_on, description, in_house,
                                           warranty_id, warranty_claim_number)
  values ((select org from ids), 'truck', (select truck_101 from ids), 'repair', current_date, 'Injector replaced', true,
          (select w_101 from ids), 'CLM-1001') returning id)
insert into wo select id from x;
select is((select warranty_claim_number from public.work_orders where id = (select id from wo)), 'CLM-1001', 'a warranty repair with its claim');
select throws_ok($$ update public.work_orders set warranty_id = null where id = (select id from wo) $$,
  '23514', null, 'a claim number needs the warranty');
select throws_ok($$ update public.work_orders set warranty_id = (select w_103 from ids), warranty_claim_number = null
                    where id = (select id from wo) $$,
  'P0001', 'That warranty is for another truck or trailer', 'nor a voided or another truck''s warranty');
select pg_temp.logout();

-- =============================================================================
-- Organization isolation
-- =============================================================================
select pg_temp.login('20000000-0000-4000-8000-000000000001'); -- Org B owner
select is((select count(*)::int from public.warranties), 0, 'Org B sees no Org A warranties');
select throws_ok($$ insert into public.warranties (organization_id, asset_type, truck_id, coverage, starts_on, expires_on)
                    values ((select org from ids), 'truck', (select truck_101 from ids), 'engine', current_date, current_date + 1) $$,
  '42501', null, 'Org B cannot add warranties to Org A trucks');
with u as (update public.warranties set notes = 'x' returning 1)
select is((select count(*)::int from u), 0, 'nor edit them');
select throws_ok($$ select public.void_warranty((select w_101 from ids), 'x') $$, '42501', 'Warranty not found', 'nor void them');
select pg_temp.logout();

select * from finish();
rollback;
