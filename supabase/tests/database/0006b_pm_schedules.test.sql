-- PM templates, schedules and the estimated meter (migration 0006b). Run: npm run test:db
-- Relies on supabase/seed.sql: Org A (Lakeside) 12 trucks, 18 trailers (6 reefers); Org B (Prairie Haul).
-- Users: Org A maintenance ..04, dispatcher ..03; Org B owner 2000..01.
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
create function pg_temp.truck(unit text) returns uuid language sql security definer as $$
  select id from public.trucks where organization_id = 'a0000000-0000-4000-8000-000000000001' and unit_number = unit $$;
create function pg_temp.oil(unit text) returns uuid language sql security definer as $$
  select s.id from public.pm_schedules s join public.pm_templates t on t.id = s.pm_template_id
  where s.truck_id = pg_temp.truck(unit) and t.name = 'Oil & filter service' $$;
grant execute on function pg_temp.truck(text), pg_temp.oil(text) to authenticated;

\set A '''a0000000-0000-4000-8000-000000000001'''

-- =============================================================================
-- Defaults: three templates per company, one schedule per matching asset
-- =============================================================================
select results_eq($$ select name, applies_to::text, interval_miles, interval_days, interval_hours from public.pm_templates
                     where organization_id = 'a0000000-0000-4000-8000-000000000001' order by name $$,
  $$ values ('Brake & wheel-end service', 'trailer', 50000.0::numeric, 365, null::numeric),
            ('Oil & filter service', 'truck', 25000.0::numeric, 180, null::numeric),
            ('Reefer service', 'reefer', null::numeric, 365, 1500.0::numeric) $$,
  'every company starts with the three default templates');
select is((select count(*)::int from public.pm_schedules s join public.pm_templates t on t.id = s.pm_template_id
           where s.organization_id = 'a0000000-0000-4000-8000-000000000001' and t.applies_to = 'reefer'),
  (select count(*)::int from public.trailers where organization_id = 'a0000000-0000-4000-8000-000000000001'
     and trailer_type = 'reefer' and archived_at is null and status <> 'sold'),
  'reefer service only on reefer trailers');
select is((select count(*)::int from public.pm_schedules where truck_id = pg_temp.truck('101')), 1, 'a truck gets the truck template');

-- A new truck gets its schedules; a new company gets its templates.
insert into public.trucks (organization_id, unit_number, vin, ownership) values (:A, '199', '1FUJA6CK99ZZ19999', 'owned');
select is((select count(*)::int from public.pm_schedules where truck_id = pg_temp.truck('199')), 1, 'a new truck gets a schedule at once');
insert into public.platform_admins (user_id) values ('20000000-0000-4000-8000-000000000001');
select pg_temp.login('20000000-0000-4000-8000-000000000001');
select public.create_organization('PM Test Co');
select pg_temp.logout();
select is((select count(*)::int from public.pm_templates t join public.organizations o on o.id = t.organization_id where o.name = 'PM Test Co'), 3,
  'a new company gets the default templates');

-- A new template reaches every matching asset.
select pg_temp.login('10000000-0000-4000-8000-000000000004');
select lives_ok($$ insert into public.pm_templates (organization_id, name, applies_to, interval_miles)
  values ('a0000000-0000-4000-8000-000000000001', 'Chassis lube', 'truck', 15000) $$, 'maintenance adds a template');
select pg_temp.logout();
select is((select count(*)::int from public.pm_schedules s join public.pm_templates t on t.id = s.pm_template_id where t.name = 'Chassis lube'),
  (select count(*)::int from public.trucks where organization_id = 'a0000000-0000-4000-8000-000000000001' and archived_at is null and status <> 'sold'),
  'a new template creates a schedule for every active truck');

-- Template rules
select throws_ok($$ insert into public.pm_templates (organization_id, name, applies_to) values ('a0000000-0000-4000-8000-000000000001', 'Nothing', 'truck') $$,
  '23514', null, 'a template needs at least one interval');
select throws_ok($$ insert into public.pm_templates (organization_id, name, applies_to, interval_hours) values ('a0000000-0000-4000-8000-000000000001', 'Hours', 'truck', 500) $$,
  '23514', null, 'hours are for reefer templates');

-- =============================================================================
-- Estimated meter: last reading + loads delivered since
-- =============================================================================
select pg_temp.login('10000000-0000-4000-8000-000000000004');
select results_eq($$ select base_miles, miles_since, estimated_miles = base_miles + miles_since
                     from public.asset_meter_estimate('a0000000-0000-4000-8000-000000000001', 'truck', pg_temp.truck('101')) $$,
  $$ select (select reading from public.odometer_readings where truck_id = pg_temp.truck('101') order by read_on desc, created_at desc limit 1),
       (select coalesce(sum(coalesce(loaded_miles, 0) + deadhead_miles), 0) from public.loads
        where truck_id = pg_temp.truck('101') and delivered_at is not null
          and (delivered_at at time zone 'America/Chicago')::date > (select max(read_on) from public.odometer_readings where truck_id = pg_temp.truck('101'))),
       true $$,
  'truck 101: last odometer reading plus loaded and empty miles delivered after it');
select is((select count(*)::int from public.asset_meter_estimate('a0000000-0000-4000-8000-000000000001', 'truck', pg_temp.truck('199'))), 0,
  'no estimate without any reading');
select is((select estimated_miles from public.org_meter_estimates('a0000000-0000-4000-8000-000000000001') where asset_id = pg_temp.truck('101')),
  (select estimated_miles from public.asset_meter_estimate('a0000000-0000-4000-8000-000000000001', 'truck', pg_temp.truck('101'))),
  'the company-wide list gives the same estimate');

-- A closed work order with a newer odometer becomes the base.
insert into public.work_orders (organization_id, asset_type, truck_id, wo_type, opened_on, in_house, description, pm_schedule_id)
values (:A, 'truck', pg_temp.truck('101'), 'preventive', current_date - 1, true, 'Oil change', pg_temp.oil('101'));
select public.close_work_order((select id from public.work_orders where description = 'Oil change'), current_date, 330000);
select results_eq($$ select base_miles, base_on, miles_since from public.asset_meter_estimate('a0000000-0000-4000-8000-000000000001', 'truck', pg_temp.truck('101')) $$,
  $$ values (330000.0::numeric, current_date, 0::numeric) $$, 'the odometer of a newer closed work order is the base');

-- =============================================================================
-- Closing a linked preventive work order records the service
-- =============================================================================
select results_eq($$ select last_done_on, last_done_miles, last_work_order_id is not null from public.pm_schedules where id = pg_temp.oil('101') $$,
  $$ values (current_date, 330000.0::numeric, true) $$, 'closing the oil change recorded it on the schedule');

select throws_ok($$ insert into public.work_orders (organization_id, asset_type, truck_id, wo_type, opened_on, in_house, description, pm_schedule_id)
  values ('a0000000-0000-4000-8000-000000000001', 'truck', pg_temp.truck('101'), 'repair', current_date, true, 'x', pg_temp.oil('101')) $$,
  'P0001', 'Only a preventive work order services a PM schedule', 'only preventive work orders link to PM');
select throws_ok($$ insert into public.work_orders (organization_id, asset_type, truck_id, wo_type, opened_on, in_house, description, pm_schedule_id)
  values ('a0000000-0000-4000-8000-000000000001', 'truck', pg_temp.truck('102'), 'preventive', current_date, true, 'x', pg_temp.oil('101')) $$,
  'P0001', 'That PM service belongs to another truck or trailer', 'a work order services only its own asset''s schedule');

-- Without an odometer, closing uses the estimate.
insert into public.work_orders (organization_id, asset_type, truck_id, wo_type, opened_on, in_house, description, pm_schedule_id)
values (:A, 'truck', pg_temp.truck('102'), 'preventive', current_date, true, 'Oil change 102', pg_temp.oil('102'));
select public.close_work_order((select id from public.work_orders where description = 'Oil change 102'), current_date);
select is((select last_done_miles from public.pm_schedules where id = pg_temp.oil('102')),
  (select estimated_miles from public.asset_meter_estimate('a0000000-0000-4000-8000-000000000001', 'truck', pg_temp.truck('102'))),
  'without an odometer the service is recorded at the estimated miles');

-- =============================================================================
-- Recording a past service by hand; who may
-- =============================================================================
select lives_ok($$ update public.pm_schedules set last_done_on = current_date - 90, last_done_miles = 300000 where id = pg_temp.oil('103') $$,
  'maintenance records a past service');
select throws_ok($$ update public.pm_schedules set last_done_on = current_date + 1 where id = pg_temp.oil('103') $$,
  'P0001', 'A service can''t be recorded in the future', 'no services in the future');
select throws_ok($$ update public.pm_schedules set pm_template_id = pm_template_id where id = pg_temp.oil('103') $$,
  '42501', null, 'the template and asset of a schedule are not editable');
select throws_ok($$ delete from public.pm_schedules $$, '42501', null, 'schedules are not deleted');
select pg_temp.logout();

select pg_temp.login('10000000-0000-4000-8000-000000000003'); -- dispatcher: sees, can't record
select ok((select count(*) from public.pm_schedules) > 0, 'a dispatcher sees PM schedules');
with u as (update public.pm_schedules set last_done_on = current_date returning 1) select is((select count(*)::int from u), 0,
  'a dispatcher can''t record a service');
with u as (update public.pm_templates set interval_days = 1 returning 1) select is((select count(*)::int from u), 0,
  'a dispatcher can''t change intervals');
select pg_temp.logout();

select pg_temp.login('20000000-0000-4000-8000-000000000001'); -- Org B
select is((select count(*)::int from public.pm_schedules where organization_id = 'a0000000-0000-4000-8000-000000000001'), 0,
  'Org B sees none of Org A''s schedules');
select is((select count(*)::int from public.pm_templates where organization_id = 'a0000000-0000-4000-8000-000000000001'), 0,
  'nor its templates');
select is((select count(*)::int from public.asset_meter_estimate('a0000000-0000-4000-8000-000000000001', 'truck', pg_temp.truck('101'))), 0,
  'nor its estimated meters');
select is((select count(*)::int from public.org_meter_estimates('a0000000-0000-4000-8000-000000000001')), 0, 'nor the company-wide list');
select throws_ok($$ insert into public.pm_templates (organization_id, name, applies_to, interval_days)
  values ('a0000000-0000-4000-8000-000000000001', 'Spy', 'truck', 30) $$, '42501', null, 'Org B can''t add templates to Org A');
select pg_temp.logout();

select * from finish();
rollback;
