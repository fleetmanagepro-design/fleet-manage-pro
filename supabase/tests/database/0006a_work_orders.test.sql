-- Work orders, lines and vendors (migration 0006a). Run: npm run test:db
-- Relies on supabase/seed.sql: Org A (Lakeside) owner ..01, dispatcher ..03, maintenance ..04, viewer ..06;
-- Org B (Prairie Haul) owner 2000..01. Trucks 101–112 in Org A (104 in shop, 109 out of service).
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
-- ids read as the database owner
create function pg_temp.truck(unit text, org uuid default 'a0000000-0000-4000-8000-000000000001') returns uuid
language sql security definer as $$ select id from public.trucks where organization_id = org and unit_number = unit $$;
create function pg_temp.truck_status(unit text) returns text
language sql security definer as $$ select status::text from public.trucks where id = pg_temp.truck(unit) $$;
create function pg_temp.wo(num text) returns uuid
language sql security definer as $$ select id from public.work_orders where work_order_number = num $$;
grant execute on function pg_temp.truck(text, uuid), pg_temp.truck_status(text), pg_temp.wo(text) to authenticated;

-- =============================================================================
-- Maintenance opens a work order: numbered, truck goes "In shop"
-- =============================================================================
select is(pg_temp.truck_status('101'), 'active', 'truck 101 starts active');

select pg_temp.login('10000000-0000-4000-8000-000000000004'); -- maintenance
select lives_ok($$ insert into public.vendors (organization_id, name, city, state)
  values ('a0000000-0000-4000-8000-000000000001', 'Joliet Truck Repair', 'Joliet', 'IL') $$, 'maintenance adds a vendor');
select throws_ok($$ insert into public.vendors (organization_id, name) values ('a0000000-0000-4000-8000-000000000001', ' joliet truck repair ') $$,
  '23505', null, 'vendor names are unique per company, ignoring case and spaces');
select lives_ok($$ insert into public.work_orders (organization_id, asset_type, truck_id, wo_type, opened_on, vendor_id, description, status, work_order_number)
  values ('a0000000-0000-4000-8000-000000000001', 'truck', pg_temp.truck('101'), 'repair', current_date - 3,
          (select id from public.vendors where name = 'Joliet Truck Repair'), 'Air leak, rear brake chamber', 'closed', 'HACK-1') $$,
  'maintenance opens a work order');
select is((select work_order_number from public.work_orders where description = 'Air leak, rear brake chamber'), 'WO-1001',
  'the number is assigned automatically, whatever the caller sent');
select is((select status::text from public.work_orders where work_order_number = 'WO-1001'), 'open', 'a new work order is open');
select pg_temp.logout();
select is(pg_temp.truck_status('101'), 'in_shop', 'opening a work order puts the truck in the shop');

-- A second open work order on the same truck; out-of-service trucks keep their status.
select pg_temp.login('10000000-0000-4000-8000-000000000004');
insert into public.work_orders (organization_id, asset_type, truck_id, wo_type, opened_on, in_house, description)
values ('a0000000-0000-4000-8000-000000000001', 'truck', pg_temp.truck('101'), 'tire', current_date - 1, true, 'Replace steer tire'),
       ('a0000000-0000-4000-8000-000000000001', 'truck', pg_temp.truck('109'), 'breakdown', current_date, true, 'Engine fault');
select pg_temp.logout();
select is(pg_temp.truck_status('109'), 'out_of_service', 'an out-of-service truck stays out of service');

-- =============================================================================
-- Lines: added while open, totals computed by the database
-- =============================================================================
select pg_temp.login('10000000-0000-4000-8000-000000000004');
insert into public.work_order_lines (organization_id, work_order_id, line_type, description, quantity, unit_cost_cents) values
  ('a0000000-0000-4000-8000-000000000001', pg_temp.wo('WO-1001'), 'part', 'Brake chamber 30/30', 2, 4875),
  ('a0000000-0000-4000-8000-000000000001', pg_temp.wo('WO-1001'), 'labor', 'Labor', 1.5, 12500),
  ('a0000000-0000-4000-8000-000000000001', pg_temp.wo('WO-1001'), 'fee', 'Shop supplies', 1, 1999);
select is((select sum(total_cents)::bigint from public.work_order_lines where work_order_id = pg_temp.wo('WO-1001')), 30499::bigint,
  'line totals: 2 × $48.75 + 1.5 × $125.00 + $19.99 = $304.99');
select throws_ok($$ insert into public.work_order_lines (organization_id, work_order_id, line_type, description, quantity, unit_cost_cents, total_cents)
  values ('a0000000-0000-4000-8000-000000000001', pg_temp.wo('WO-1001'), 'part', 'x', 1, 100, 999999) $$,
  null, null, 'the total can''t be set by hand');
select throws_ok($$ insert into public.work_order_lines (organization_id, work_order_id, line_type, description, quantity, unit_cost_cents)
  values ('a0000000-0000-4000-8000-000000000001', pg_temp.wo('WO-1001'), 'part', 'x', 0, 100) $$,
  '23514', null, 'quantity must be more than zero');
select throws_ok($$ update public.work_orders set work_order_number = 'X' where work_order_number = 'WO-1001' $$,
  '42501', null, 'the number is not updatable');
select throws_ok($$ update public.work_orders set status = 'closed' where work_order_number = 'WO-1001' $$,
  '42501', null, 'the status changes only through close / void');
select pg_temp.logout();

-- =============================================================================
-- Who may do what
-- =============================================================================
select pg_temp.login('10000000-0000-4000-8000-000000000003'); -- dispatcher: sees, doesn't edit
select is((select count(*)::int from public.work_orders), 3, 'a dispatcher sees work orders');
select throws_ok($$ insert into public.work_orders (organization_id, asset_type, truck_id, wo_type, opened_on, in_house, description)
  values ('a0000000-0000-4000-8000-000000000001', 'truck', pg_temp.truck('102'), 'repair', current_date, true, 'x') $$,
  '42501', null, 'a dispatcher can''t open work orders');
select throws_ok($$ select public.close_work_order(pg_temp.wo('WO-1001'), current_date) $$, '42501', null,
  'a dispatcher can''t close work orders');
select pg_temp.logout();

select pg_temp.login('10000000-0000-4000-8000-000000000006'); -- viewer
select is((select count(*)::int from public.work_order_lines), 3, 'a viewer sees work order lines');
with d as (delete from public.work_order_lines returning 1) select is((select count(*)::int from d), 0, 'a viewer can''t delete lines');
select pg_temp.logout();

-- Org isolation
select pg_temp.login('20000000-0000-4000-8000-000000000001'); -- Org B owner
select is((select count(*)::int from public.work_orders), 0, 'Org B sees none of Org A''s work orders');
select is((select count(*)::int from public.work_order_lines), 0, 'nor their lines');
select is((select count(*)::int from public.vendors), 0, 'nor their vendors');
select throws_ok($$ insert into public.work_orders (organization_id, asset_type, truck_id, wo_type, opened_on, in_house, description)
  values ('a0000000-0000-4000-8000-000000000001', 'truck', pg_temp.truck('102'), 'repair', current_date, true, 'x') $$,
  '42501', null, 'Org B can''t open a work order in Org A');
select throws_ok($$ insert into public.work_orders (organization_id, asset_type, truck_id, wo_type, opened_on, in_house, description)
  values ('b0000000-0000-4000-8000-000000000001', 'truck', pg_temp.truck('102'), 'repair', current_date, true, 'x') $$,
  '23503', null, 'Org B can''t put Org A''s truck on its own work order');
select throws_ok($$ select public.void_work_order(pg_temp.wo('WO-1001'), 'x') $$, '42501', null, 'Org B can''t void Org A''s work order');
select pg_temp.logout();

-- =============================================================================
-- Closing: dates checked, downtime defaults to the days in the shop, lines locked, truck back when the last one closes
-- =============================================================================
select pg_temp.login('10000000-0000-4000-8000-000000000004');
select throws_ok($$ select public.close_work_order(pg_temp.wo('WO-1001'), current_date - 10) $$, 'P0001',
  'The closing date can''t be before the opening date', 'can''t close before it opened');
select throws_ok($$ select public.close_work_order(pg_temp.wo('WO-1001'), current_date + 5) $$, 'P0001',
  'The closing date can''t be in the future', 'can''t close in the future');
select lives_ok($$ select public.close_work_order(pg_temp.wo('WO-1001'), current_date, 412345.6) $$, 'close with the odometer');
select results_eq($$ select status::text, closed_on, odometer_at_service, downtime_days from public.work_orders where work_order_number = 'WO-1001' $$,
  $$ values ('closed', current_date, 412345.6::numeric, 3.0::numeric) $$, 'closed with date, odometer and 3 downtime days');
select pg_temp.logout();
select is(pg_temp.truck_status('101'), 'in_shop', 'the truck stays in the shop while another work order is open');

select pg_temp.login('10000000-0000-4000-8000-000000000004');
select throws_ok($$ insert into public.work_order_lines (organization_id, work_order_id, line_type, description, quantity, unit_cost_cents)
  values ('a0000000-0000-4000-8000-000000000001', pg_temp.wo('WO-1001'), 'part', 'late part', 1, 100) $$,
  '42501', null, 'no lines on a closed work order');
with d as (delete from public.work_order_lines where work_order_id = pg_temp.wo('WO-1001') returning 1)
select is((select count(*)::int from d), 0, 'lines of a closed work order can''t be removed');
with u as (update public.work_orders set description = 'changed' where work_order_number = 'WO-1001' returning 1)
select is((select count(*)::int from u), 0, 'a closed work order can''t be edited');
select lives_ok($$ select public.close_work_order(pg_temp.wo('WO-1002'), current_date, null, 0.5) $$, 'close the second one with half a day');
select pg_temp.logout();
select is(pg_temp.truck_status('101'), 'active', 'closing the last open work order puts the truck back to active');
select is((select downtime_days from public.work_orders where work_order_number = 'WO-1002'), 0.5::numeric, 'downtime given is kept');

-- =============================================================================
-- Voiding: reason required, closed date kept, never deleted, read-only afterwards
-- =============================================================================
select pg_temp.login('10000000-0000-4000-8000-000000000004');
select throws_ok($$ select public.void_work_order(pg_temp.wo('WO-1001'), ' ') $$, 'P0001', 'A reason is required', 'voiding needs a reason');
select lives_ok($$ select public.void_work_order(pg_temp.wo('WO-1001'), 'Entered twice') $$, 'a closed work order can be voided');
select throws_ok($$ select public.void_work_order(pg_temp.wo('WO-1001'), 'again') $$, 'P0001', null, 'voiding twice is refused');
select throws_ok($$ delete from public.work_orders $$, '42501', null, 'work orders are never deleted');
select pg_temp.logout();
select results_eq($$ select status::text, closed_on, void_reason from public.work_orders where work_order_number = 'WO-1001' $$,
  $$ values ('voided', current_date, 'Entered twice') $$, 'voided, with the reason and the closing date it had');

-- Voiding the open one on a truck that wasn't in the shop because of it leaves its status alone.
select pg_temp.login('10000000-0000-4000-8000-000000000004');
select lives_ok($$ select public.void_work_order(pg_temp.wo('WO-1003'), 'Wrong truck') $$, 'void an open work order');
select pg_temp.logout();
select is(pg_temp.truck_status('109'), 'out_of_service', 'voiding doesn''t touch an out-of-service truck');

-- =============================================================================
-- Rules on the record
-- =============================================================================
select throws_ok($$ insert into public.work_orders (organization_id, asset_type, truck_id, wo_type, opened_on, in_house, vendor_id, description)
  values ('a0000000-0000-4000-8000-000000000001', 'truck', pg_temp.truck('102'), 'repair', current_date, true,
          (select id from public.vendors limit 1), 'x') $$, '23514', null, 'in-house work has no vendor');
select throws_ok($$ insert into public.work_orders (organization_id, asset_type, truck_id, trailer_id, wo_type, opened_on, description)
  values ('a0000000-0000-4000-8000-000000000001', 'truck', pg_temp.truck('102'),
          (select id from public.trailers where unit_number = '5301'), 'repair', current_date, 'x') $$,
  '23514', null, 'a work order is on one truck or one trailer');
select ok((select count(*) from public.audit_logs where table_name = 'work_orders' and action = 'void') > 0, 'voids are audited');
select ok((select count(*) from public.audit_logs where table_name = 'work_order_lines') >= 3, 'lines are audited');
select ok((select count(*) from public.audit_logs where table_name = 'trucks' and new_data ->> 'status' = 'in_shop') > 0,
  'the automatic status change is audited');

select * from finish();
rollback;
