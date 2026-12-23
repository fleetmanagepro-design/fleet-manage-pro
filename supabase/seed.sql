-- Local development seed. Runs on `npx supabase db reset`.
-- Two organizations for tenant-isolation testing (docs/DATABASE_SCHEMA.md §6).
-- So far it seeds tenancy only; later migrations extend it with fleet,
-- loads, expenses and maintenance data.
--
-- Every seeded user signs in with the password: Password123!
-- (local development only; these accounts never exist in production)

-- ---------------------------------------------------------------------------
-- Users
-- ---------------------------------------------------------------------------

with seed_users (id, email, first_name, last_name) as (
  values
    ('10000000-0000-4000-8000-000000000001'::uuid, 'owner@lakesidefreight.test',       'Mark',   'Lindqvist'),
    ('10000000-0000-4000-8000-000000000002'::uuid, 'admin@lakesidefreight.test',       'Dana',   'Price'),
    ('10000000-0000-4000-8000-000000000003'::uuid, 'dispatch@lakesidefreight.test',    'Luis',   'Ortega'),
    ('10000000-0000-4000-8000-000000000004'::uuid, 'shop@lakesidefreight.test',        'Ray',    'Kowalski'),
    ('10000000-0000-4000-8000-000000000005'::uuid, 'accounting@lakesidefreight.test',  'Janet',  'Hughes'),
    ('10000000-0000-4000-8000-000000000006'::uuid, 'viewer@lakesidefreight.test',      'Tom',    'Becker'),
    ('10000000-0000-4000-8000-000000000007'::uuid, 'director@lakesidefreight.test',    'Grace',  'Holloway'),
    ('10000000-0000-4000-8000-000000000008'::uuid, 'fleetmanager@lakesidefreight.test','Victor', 'Salas'),
    ('10000000-0000-4000-8000-000000000009'::uuid, 'dispatch2@lakesidefreight.test',   'Priya',  'Nair'),
    ('10000000-0000-4000-8000-000000000010'::uuid, 'teamlead@lakesidefreight.test',    'Carla',  'Mendes'),
    ('20000000-0000-4000-8000-000000000001'::uuid, 'owner@prairiehaul.test',           'Sarah',  'Mendez')
)
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
)
select
  '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated', email,
  extensions.crypt('Password123!', extensions.gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  jsonb_build_object('first_name', first_name, 'last_name', last_name),
  now(), now(), '', '', '', ''
from seed_users;

insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), id, id::text, 'email',
  jsonb_build_object('sub', id::text, 'email', email, 'email_verified', true),
  now(), now(), now()
from auth.users
where email like '%.test';

-- Two-step sign-in (0016a): owners and admins have an authenticator app set up. In a local authenticator app, add the
-- key JBSWY3DPEHPK3PXP (or let tests/e2e/support/totp.ts compute the code). Local development only.
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at, secret)
select gen_random_uuid(), id, 'Authenticator app', 'totp', 'verified', now(), now(), 'JBSWY3DPEHPK3PXP'
from auth.users
where email in ('owner@lakesidefreight.test', 'admin@lakesidefreight.test', 'owner@prairiehaul.test');

-- ---------------------------------------------------------------------------
-- Organizations
-- ---------------------------------------------------------------------------

insert into public.organizations
  (id, name, usdot_number, mc_number, address_line1, city, state, zip, timezone, created_by)
values
  ('a0000000-0000-4000-8000-000000000001', 'Lakeside Freight LLC', '3141592', '1088421',
   '2200 Industrial Pkwy', 'Joliet', 'IL', '60436', 'America/Chicago',
   '10000000-0000-4000-8000-000000000001'),
  ('b0000000-0000-4000-8000-000000000001', 'Prairie Haul Inc', '2718281', null,
   '815 County Rd 12', 'Kearney', 'NE', '68847', 'America/Chicago',
   '20000000-0000-4000-8000-000000000001');

-- One built-in role per seeded member (member_roles holds roles since 0009c).
with seed_members (organization_id, user_id, role) as (
  values
  ('a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'owner'::public.org_role),
  ('a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002', 'admin'),
  ('a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000003', 'dispatcher'),
  ('a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000004', 'maintenance'),
  ('a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000005', 'accounting'),
  ('a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000006', 'viewer'),
  ('a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000007', 'fleet_director'),
  ('a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000008', 'fleet_manager'),
  ('a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000009', 'dispatcher'),
  ('a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000010', 'dispatcher'),
  ('b0000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'owner')
), m as (
  insert into public.organization_members (organization_id, user_id)
  select organization_id::uuid, user_id::uuid from seed_members
  returning organization_id, user_id
)
insert into public.member_roles (organization_id, user_id, role_id)
select s.organization_id::uuid, s.user_id::uuid, r.id
from seed_members s
join public.org_roles r on r.organization_id = s.organization_id::uuid and r.system_key = s.role;

-- Platform administrator (0018a): only this account may open new companies. Local only; in production the row is
-- added by hand in the Supabase SQL editor.
insert into public.platform_admins (user_id) values ('10000000-0000-4000-8000-000000000001');

-- ---------------------------------------------------------------------------
-- Fleet (0003): Lakeside 12 trucks / 18 trailers, Prairie Haul 3 / 4.
-- Dates are relative to today so compliance warnings always show something.
-- ---------------------------------------------------------------------------

-- VIN check digit (position 9), so seeded VINs are realistic.
create function pg_temp.vin_with_check(base text) returns text language plpgsql as $$
declare
  map constant text := 'A1B2C3D4E5F6G7H8J1K2L3M4N5P7R9S2T3U4V5W6X7Y8Z9';
  weights constant int[] := array[8,7,6,5,4,3,2,10,0,9,8,7,6,5,4,3,2];
  total int := 0; ch text; val int; i int; r int;
begin
  for i in 1..17 loop
    ch := substr(base, i, 1);
    val := case when ch ~ '[0-9]' then ch::int else substr(map, strpos(map, ch) + 1, 1)::int end;
    total := total + val * weights[i];
  end loop;
  r := total % 11;
  return overlay(base placing (case when r = 10 then 'X' else r::text end) from 9 for 1);
end $$;

insert into public.trucks
  (organization_id, unit_number, vin, year, make, model, plate, plate_state, ownership,
   purchase_date, purchase_price_cents, status, registration_expires_on, annual_inspection_on,
   annual_inspection_valid_months, insurance_expires_on)
select
  'a0000000-0000-4000-8000-000000000001',
  (100 + n)::text,
  pg_temp.vin_with_check((array['1FUJHHDR','1XKYD49X','1XPBD49X','4V4NC9EH'])[1 + n % 4] || '0' ||
                         (array['J','K','L','M','N','P'])[1 + n % 6] || 'P' || lpad((48210 + n * 137)::text, 6, '0')),
  2017 + n % 8,
  (array['Freightliner','Kenworth','Peterbilt','Volvo'])[1 + n % 4],
  (array['Cascadia','T680','579','VNL 760'])[1 + n % 4],
  'P' || lpad((731000 + n)::text, 6, '0'), 'IL',
  (array['owned','financed','leased']::public.ownership_type[])[1 + n % 3],
  current_date - (400 * (1 + n % 5)), (8900000 + n * 125000)::bigint,
  case n when 4 then 'in_shop' when 9 then 'out_of_service' else 'active' end::public.asset_status,
  case n when 2 then current_date + 12 when 7 then current_date - 3 else current_date + 90 + n * 17 end,
  case n when 5 then current_date - 350 when 11 then current_date - 170 else current_date - 30 * n end,
  case n when 11 then 6 else 12 end,  -- truck 111: 6-month inspection, due soon
  current_date + 120 + n * 5
from generate_series(1, 12) n;

insert into public.trucks
  (organization_id, unit_number, vin, year, make, model, plate, plate_state, status,
   registration_expires_on, annual_inspection_on, insurance_expires_on)
select 'b0000000-0000-4000-8000-000000000001', 'PH' || n,
  pg_temp.vin_with_check('3AKJHHDR0' || chr(ascii('K') + n) || 'S' || lpad((10500 + n)::text, 6, '0')),
  2019 + n, 'Freightliner', 'Cascadia', 'NE' || lpad(n::text, 5, '0'), 'NE', 'active',
  current_date + 200, current_date - 60, current_date + 180
from generate_series(1, 3) n;

-- Odometer history: three readings over the last six months per truck.
insert into public.odometer_readings (organization_id, asset_type, truck_id, reading, reading_type, read_on, source)
select t.organization_id, 'truck', t.id,
  (180000 + t.rn * 41000 + k * 9500)::numeric(10, 1),
  'odometer', current_date - (180 - k * 60), 'manual'
-- number the trucks first, so each truck's three readings rise over time
from (select *, row_number() over (order by unit_number) as rn from public.trucks) t, generate_series(0, 2) k
order by t.unit_number, k;

insert into public.trailers
  (organization_id, unit_number, vin, year, make, trailer_type, length_ft, plate, plate_state, ownership,
   purchase_date, purchase_price_cents, status, registration_expires_on, annual_inspection_on)
select
  'a0000000-0000-4000-8000-000000000001',
  (5300 + n)::text,
  pg_temp.vin_with_check((array['1UYVS253','1JJV532D','1GRAA062'])[1 + n % 3] || '0' ||
                         (array['J','K','L','M','N','P'])[1 + n % 6] || 'M' || lpad((70100 + n * 53)::text, 6, '0')),
  2014 + n % 10,
  (array['Utility','Wabash','Great Dane'])[1 + n % 3],
  case when n <= 10 then 'dry_van' when n <= 16 then 'reefer' else 'flatbed' end::public.trailer_type,
  case when n % 5 = 0 then 48 else 53 end,
  'T' || lpad((88000 + n)::text, 6, '0'), 'IL',
  (array['owned','leased']::public.ownership_type[])[1 + n % 2],
  current_date - (300 * (1 + n % 6)), (3200000 + n * 90000)::bigint,
  case n when 6 then 'in_shop' else 'active' end::public.asset_status,
  case n when 3 then current_date + 20 when 14 then current_date - 10 else current_date + 60 + n * 11 end,
  case n when 11 then current_date - 355 else current_date - 20 * n end
from generate_series(1, 18) n;

insert into public.trailers (organization_id, unit_number, year, make, trailer_type, length_ft, status,
  registration_expires_on, annual_inspection_on)
select 'b0000000-0000-4000-8000-000000000001', 'PHT' || n, 2016 + n, 'Wabash',
  case when n = 4 then 'reefer' else 'dry_van' end::public.trailer_type, 53, 'active',
  current_date + 150, current_date - 90
from generate_series(1, 4) n;

-- Reefer hours and hubodometer for some Lakeside trailers.
insert into public.odometer_readings (organization_id, asset_type, trailer_id, reading, reading_type, read_on)
select organization_id, 'trailer', id, (4200 + unit_number::int % 100 * 310)::numeric(10, 1), 'reefer_hours', current_date - 14
from public.trailers where trailer_type = 'reefer' and organization_id = 'a0000000-0000-4000-8000-000000000001';

insert into public.odometer_readings (organization_id, asset_type, trailer_id, reading, reading_type, read_on)
select organization_id, 'trailer', id, (95000 + unit_number::int % 100 * 7300)::numeric(10, 1), 'hubodometer', current_date - 30
from public.trailers where unit_number in ('5301', '5302', '5303', '5304');

-- ---------------------------------------------------------------------------
-- Drivers (0003b): Lakeside 14, Prairie Haul 3, each with pay-rule history.
-- Drivers 1–12 run trucks 101–112; 13 is a team partner on truck 105; 14 is inactive.
-- ---------------------------------------------------------------------------

with names (n, first_name, last_name) as (
  values (1, 'James', 'Carter'), (2, 'Maria', 'Gonzalez'), (3, 'Robert', 'Hill'), (4, 'Linda', 'Brooks'),
         (5, 'Michael', 'Reed'), (6, 'Patricia', 'Ward'), (7, 'David', 'Foster'), (8, 'Jennifer', 'Price'),
         (9, 'William', 'Hayes'), (10, 'Elizabeth', 'Myers'), (11, 'Richard', 'Long'), (12, 'Susan', 'Coleman'),
         (13, 'Thomas', 'Reed'), (14, 'Karen', 'Bishop')
)
insert into public.drivers
  (organization_id, first_name, last_name, phone, email, driver_type, hire_date, status,
   cdl_number, cdl_state, cdl_class, cdl_expires_on, medical_card_expires_on, default_truck_id,
   emergency_contact_name, emergency_contact_phone)
select
  'a0000000-0000-4000-8000-000000000001', first_name, last_name,
  '(815) 555-' || lpad((100 + n)::text, 4, '0'),
  lower(first_name) || '.' || lower(last_name) || '@drivers.lakesidefreight.test',
  case when n in (5, 13) then 'team' when n in (11, 12) then 'owner_operator' else 'company' end::public.driver_type,
  current_date - (200 + n * 90),
  case when n = 14 then 'inactive' else 'active' end::public.driver_status,
  'L' || lpad((40002000 + n * 731)::text, 11, '0'), 'IL', 'A',
  case n when 3 then current_date + 20 when 6 then current_date + 45 when 9 then current_date - 5
         else current_date + 400 + n * 30 end,
  case n when 4 then current_date + 25 when 8 then current_date + 55 else current_date + 300 + n * 10 end,
  (select id from public.trucks t
    where t.organization_id = 'a0000000-0000-4000-8000-000000000001'
      and t.unit_number = (case when n = 13 then 105 when n <= 12 then 100 + n end)::text),
  'Emergency contact ' || n, '(815) 555-' || lpad((900 + n)::text, 4, '0')
from names;

insert into public.drivers (organization_id, first_name, last_name, phone, driver_type, hire_date, status,
  cdl_number, cdl_state, cdl_class, cdl_expires_on, medical_card_expires_on, default_truck_id)
select 'b0000000-0000-4000-8000-000000000001', f, l, '(308) 555-01' || n, 'company', current_date - 500, 'active',
  'H' || lpad((5100 + n)::text, 8, '0'), 'NE', 'A', current_date + 600, current_date + 200,
  (select id from public.trucks where organization_id = 'b0000000-0000-4000-8000-000000000001' and unit_number = 'PH' || n)
from (values (1, 'Gary', 'Olsen'), (2, 'Ruth', 'Lindgren'), (3, 'Dale', 'Becker')) v(n, f, l);

-- Qualification file (0012a): most drivers run OTR, two regional, one local. Everyone has a yearly MVR and
-- Clearinghouse query on file except: Linda Brooks's MVR is overdue, Robert Hill's Clearinghouse query is due within
-- 30 days, and Karen Bishop (inactive) has none. James Carter hauls hazmat (H, with the endorsement's expiry).
update public.drivers set
  -- 0012b: owner-operators are 1099 contractors, everyone else a W-2 employee.
  tax_classification = case when driver_type = 'owner_operator' then '1099' else 'w2' end::public.driver_tax_classification,
  route_type = case when last_name in ('Ward', 'Foster') then 'regional' when last_name = 'Price' then 'local'
                    else 'otr' end::public.driver_route_type,
  endorsements = case when last_name = 'Carter' then array['H', 'N', 'T'] when last_name = 'Reed' then array['T']
                      else '{}' end,
  restrictions = case when last_name = 'Gonzalez' then array['E'] else '{}' end,
  mvr_checked_on = case when last_name = 'Brooks' then current_date - 380 when last_name = 'Bishop' then null
                        else current_date - 120 end,
  clearinghouse_checked_on = case when last_name = 'Hill' then current_date - 350 when last_name = 'Bishop' then null
                                  else current_date - 120 end,
  psp_checked_on = case when last_name = 'Bishop' then null else hire_date - 7 end,
  hazmat_expires_on = case when last_name = 'Carter' then current_date + 500 end
where organization_id = 'a0000000-0000-4000-8000-000000000001';

-- Dispatch (0011a): Priya has the Reed team on truck 105, the owner-operator on 112 has no dispatcher yet,
-- Luis has everyone else (incl. the inactive driver). Carla leads Team North (Luis and Priya).
update public.drivers d set dispatcher_id = case
    when t.unit_number = '105' then '10000000-0000-4000-8000-000000000009'::uuid
    when t.unit_number = '112' then null
    else '10000000-0000-4000-8000-000000000003'::uuid end
from public.trucks t
where d.organization_id = 'a0000000-0000-4000-8000-000000000001' and t.id = d.default_truck_id;
update public.drivers set dispatcher_id = '10000000-0000-4000-8000-000000000003'
where organization_id = 'a0000000-0000-4000-8000-000000000001' and default_truck_id is null;

insert into public.dispatch_teams (id, organization_id, name, leader_id, created_by) values
  ('d1000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'Team North',
   '10000000-0000-4000-8000-000000000010', '10000000-0000-4000-8000-000000000001');
insert into public.dispatch_team_members (organization_id, user_id, team_id, created_by) values
  ('a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000003', 'd1000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001'),
  ('a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000009', 'd1000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001');

-- Pay rules: company drivers per mile (with a raise this year), team drivers per mile on all miles,
-- owner-operators a percentage of linehaul + FSC; one future raise to show an editable rule.
insert into public.driver_pay_rules (organization_id, driver_id, effective_from, pay_type, rate_cents_per_mile, miles_basis,
  stop_pay_cents, detention_pay_cents_per_hour)
select d.organization_id, d.id, d.hire_date, 'per_mile', case when d.driver_type = 'team' then 32 else 55 end,
  case when d.driver_type = 'team' then 'all' else 'loaded' end::public.miles_basis, 5000, 2000
from public.drivers d where d.driver_type in ('company', 'team');

insert into public.driver_pay_rules (organization_id, driver_id, effective_from, pay_type, rate_cents_per_mile, miles_basis,
  stop_pay_cents, detention_pay_cents_per_hour)
select d.organization_id, d.id, current_date - 60, 'per_mile', 58, 'loaded', 5000, 2500
from public.drivers d where d.driver_type = 'company' and d.status = 'active' and d.hire_date < current_date - 60;

-- Owner-operators keep 88% of the load value (12% company fee).
insert into public.driver_pay_rules (organization_id, driver_id, effective_from, pay_type, percent, percent_basis)
select d.organization_id, d.id, d.hire_date, 'percent', 88.00, 'total'
from public.drivers d where d.driver_type = 'owner_operator';

insert into public.driver_pay_rules (organization_id, driver_id, effective_from, pay_type, rate_cents_per_mile, miles_basis,
  stop_pay_cents, detention_pay_cents_per_hour, notes)
select d.organization_id, d.id, current_date + 21, 'per_mile', 60, 'loaded', 5000, 2500, 'Annual raise'
from public.drivers d where d.last_name = 'Carter' and d.organization_id = 'a0000000-0000-4000-8000-000000000001';

-- ---------------------------------------------------------------------------
-- Customers (0003c): invented brokers and shippers. Lakeside 10, Prairie Haul 3.
-- ---------------------------------------------------------------------------

insert into public.customers
  (organization_id, name, customer_type, mc_number, billing_email, phone, city, state, zip, payment_terms_days, status, do_not_use_reason)
values
  ('a0000000-0000-4000-8000-000000000001', 'Northline Freight Brokerage', 'broker', '610233', 'ap@northline-freight.test', '(312) 555-0140', 'Chicago', 'IL', '60607', 30, 'active', null),
  ('a0000000-0000-4000-8000-000000000001', 'Blue Prairie Logistics', 'broker', '702118', 'billing@blueprairie.test', '(402) 555-0177', 'Omaha', 'NE', '68102', 30, 'active', null),
  ('a0000000-0000-4000-8000-000000000001', 'Keystone Cargo Partners', 'broker', '583340', 'invoices@keystonecargo.test', '(717) 555-0123', 'Harrisburg', 'PA', '17101', 45, 'active', null),
  ('a0000000-0000-4000-8000-000000000001', 'Riverbend Foods', 'shipper', null, 'payables@riverbendfoods.test', '(563) 555-0188', 'Davenport', 'IA', '52801', 21, 'active', null),
  ('a0000000-0000-4000-8000-000000000001', 'Great Lakes Paper Co.', 'shipper', null, 'ap@glpaper.test', '(920) 555-0102', 'Green Bay', 'WI', '54301', 30, 'active', null),
  ('a0000000-0000-4000-8000-000000000001', 'Summit Ridge Transport Brokers', 'broker', '644871', 'ar@summitridge.test', '(303) 555-0165', 'Denver', 'CO', '80202', 15, 'active', null),
  ('a0000000-0000-4000-8000-000000000001', 'Heartland Building Supply', 'both', '691002', 'accounts@heartlandbuild.test', '(317) 555-0119', 'Indianapolis', 'IN', '46204', 30, 'active', null),
  ('a0000000-0000-4000-8000-000000000001', 'Cornerstone Load Exchange', 'broker', '577410', 'pay@cornerstone-lx.test', '(614) 555-0150', 'Columbus', 'OH', '43215', 60, 'inactive', null),
  ('a0000000-0000-4000-8000-000000000001', 'Quickturn Freight Solutions', 'broker', '699854', 'billing@quickturn.test', '(214) 555-0133', 'Dallas', 'TX', '75201', 30, 'do_not_use',
   'Paid 90+ days late on three loads in 2026; double-brokered a load in August.'),
  ('a0000000-0000-4000-8000-000000000001', 'Maple Valley Dairy', 'shipper', null, 'ap@maplevalleydairy.test', '(608) 555-0171', 'Madison', 'WI', '53703', 30, 'active', null),
  ('b0000000-0000-4000-8000-000000000001', 'Platte River Grain', 'shipper', null, 'ap@platteriver.test', '(308) 555-0144', 'Kearney', 'NE', '68847', 30, 'active', null),
  ('b0000000-0000-4000-8000-000000000001', 'Sandhills Freight Brokers', 'broker', '610233', 'billing@sandhills.test', '(308) 555-0156', 'North Platte', 'NE', '69101', 30, 'active', null),
  ('b0000000-0000-4000-8000-000000000001', 'Cattle Country Feed', 'shipper', null, null, '(308) 555-0163', 'Lexington', 'NE', '68850', 15, 'active', null);

insert into public.customer_contacts (organization_id, customer_id, name, email, phone, role)
select c.organization_id, c.id, v.name, v.email, v.phone, v.role
from public.customers c
join (values
  ('Northline Freight Brokerage', 'Kelly Morgan', 'kelly.morgan@northline-freight.test', '(312) 555-0141', 'Carrier sales'),
  ('Northline Freight Brokerage', 'Accounts Payable', 'ap@northline-freight.test', '(312) 555-0149', 'Billing'),
  ('Blue Prairie Logistics', 'Sam Whitfield', 'sam@blueprairie.test', '(402) 555-0178', 'Dispatch'),
  ('Riverbend Foods', 'Dock office', null, '(563) 555-0189', 'Shipping'),
  ('Platte River Grain', 'Jo Anders', 'jo@platteriver.test', '(308) 555-0145', 'Logistics')
) as v(customer, name, email, phone, role) on v.customer = c.name;

-- ---------------------------------------------------------------------------
-- Loads (0004): ~6 months of Lakeside history (delivered), a few in progress,
-- one planned, one cancelled; Prairie Haul gets a couple so isolation is visible.
-- ---------------------------------------------------------------------------

do $$
declare
  lanes constant jsonb := '[
    ["Joliet","IL","America/Chicago","Columbus","OH","America/New_York",355],
    ["Chicago","IL","America/Chicago","Dallas","TX","America/Chicago",925],
    ["Davenport","IA","America/Chicago","Atlanta","GA","America/New_York",880],
    ["Green Bay","WI","America/Chicago","Indianapolis","IN","America/Indiana/Indianapolis",370],
    ["Madison","WI","America/Chicago","Denver","CO","America/Denver",1010],
    ["Indianapolis","IN","America/Indiana/Indianapolis","Harrisburg","PA","America/New_York",585],
    ["Omaha","NE","America/Chicago","Kansas City","MO","America/Chicago",185],
    ["Columbus","OH","America/New_York","Joliet","IL","America/Chicago",355],
    ["Dallas","TX","America/Chicago","Memphis","TN","America/Chicago",450],
    ["Denver","CO","America/Denver","Phoenix","AZ","America/Phoenix",820]
  ]';
  customers uuid[];
  org constant uuid := 'a0000000-0000-4000-8000-000000000001';
  n int;
  lane jsonb;
  truck record;
  load_id uuid;
  pickup timestamptz;
  miles numeric;
  st public.load_status;
begin
  select array_agg(id order by name) into customers
  from public.customers where organization_id = org and status = 'active';

  for n in 1..64 loop
    lane := lanes -> (n % 10);
    -- open loads use trucks whose drivers are current; history uses every truck
    select t.id, t.unit_number into truck from public.trucks t
    where t.organization_id = org
      and t.unit_number = (case when n > 60 then (array['101','102','103','106'])[n - 60]
                                else (101 + n % 12)::text end);
    miles := (lane ->> 6)::numeric + (n % 7) * 5;
    pickup := ((current_date - (186 - n * 3))::timestamp + time '08:00') at time zone (lane ->> 2);
    st := case when n <= 58 then 'delivered' when n = 59 then 'cancelled' when n = 60 then 'delivered'
               when n = 61 then 'in_transit' when n = 62 then 'at_pickup' when n = 63 then 'dispatched' else 'planned' end;
    if n > 60 then pickup := ((current_date + (n - 62))::timestamp + time '08:00') at time zone (lane ->> 2); end if;

    insert into public.loads (organization_id, customer_id, customer_reference, status, truck_id, trailer_id,
      linehaul_cents, fuel_surcharge_cents, loaded_miles, deadhead_miles, commodity, weight_lbs, equipment_type,
      delivered_at, cancelled_reason)
    values (org, customers[1 + n % array_length(customers, 1)], 'PO-' || (48100 + n * 7), st, truck.id,
      (select id from public.trailers where organization_id = org and unit_number = (5300 + 1 + n % 16)::text),
      (miles * (210 + (n % 9) * 10))::bigint + (miles * 45)::bigint, 0,
      miles, 25 + (n % 6) * 18, (array['Paper products','Frozen food','Building materials','Dairy','Auto parts'])[1 + n % 5],
      36000 + (n % 5) * 1500, case when n % 16 between 10 and 15 then 'reefer' else 'dry_van' end::public.trailer_type,
      case when st = 'delivered' then pickup + interval '1 day' + (miles / 50) * interval '1 hour' end,
      case when st = 'cancelled' then 'Shipper cancelled — product not ready' end)
    returning id into load_id;

    insert into public.load_stops (organization_id, load_id, sequence, stop_type, facility_name, city, state, timezone,
      appointment_start, appointment_end)
    values
      (org, load_id, 1, 'pickup', (lane ->> 0) || ' Distribution Center', lane ->> 0, lane ->> 1, lane ->> 2,
       pickup, pickup + interval '2 hours'),
      (org, load_id, 2, 'delivery', (lane ->> 3) || ' Warehouse', lane ->> 3, lane ->> 4, lane ->> 5,
       pickup + interval '1 day' + (miles / 50) * interval '1 hour',
       pickup + interval '1 day' + (miles / 50) * interval '1 hour' + interval '3 hours');

    insert into public.load_drivers (organization_id, load_id, driver_id, is_primary)
    select org, load_id, d.id, row_number() over (order by d.last_name, d.first_name) = 1
    from public.drivers d where d.organization_id = org and d.default_truck_id = truck.id;

    if n % 9 = 0 and st = 'delivered' then
      insert into public.load_accessorials (organization_id, load_id, type, amount_cents, billable_to_customer, notes)
      values (org, load_id, 'detention', 15000, true, '3 hours at receiver');
    end if;
    if n % 13 = 0 and st = 'delivered' then
      insert into public.load_accessorials (organization_id, load_id, type, amount_cents, billable_to_customer, notes)
      values (org, load_id, 'lumper', 22500, true, 'Lumper receipt #' || n);
    end if;
  end loop;

  -- Prairie Haul: two delivered loads
  for n in 1..2 loop
    insert into public.loads (organization_id, customer_id, status, truck_id, linehaul_cents, fuel_surcharge_cents,
      loaded_miles, deadhead_miles, delivered_at)
    values ('b0000000-0000-4000-8000-000000000001',
      (select id from public.customers where name = 'Platte River Grain'), 'delivered',
      (select id from public.trucks where unit_number = 'PH' || n), 116000, 0, 410, 40, now() - n * interval '5 days')
    returning id into load_id;
    insert into public.load_stops (organization_id, load_id, sequence, stop_type, city, state, timezone) values
      ('b0000000-0000-4000-8000-000000000001', load_id, 1, 'pickup', 'Kearney', 'NE', 'America/Chicago'),
      ('b0000000-0000-4000-8000-000000000001', load_id, 2, 'delivery', 'Denver', 'CO', 'America/Denver');
  end loop;
end $$;

-- One open load with no truck yet, so the dispatch board has something to assign (0004b).
do $$
declare
  v_load uuid;
  p timestamptz := ((current_date + 3)::timestamp + time '09:00') at time zone 'America/Chicago';
begin
  insert into public.loads (organization_id, customer_id, customer_reference, linehaul_cents, fuel_surcharge_cents,
    loaded_miles, deadhead_miles, commodity, equipment_type)
  values ('a0000000-0000-4000-8000-000000000001', (select id from public.customers where name = 'Great Lakes Paper Co.'),
    'PO-77310', 166000, 0, 480, 30, 'Paper rolls', 'dry_van')
  returning id into v_load;
  insert into public.load_stops (organization_id, load_id, sequence, stop_type, facility_name, city, state, timezone,
    appointment_start, appointment_end)
  values
    ('a0000000-0000-4000-8000-000000000001', v_load, 1, 'pickup', 'Great Lakes Paper Mill', 'Green Bay', 'WI', 'America/Chicago', p, p + interval '2 hours'),
    ('a0000000-0000-4000-8000-000000000001', v_load, 2, 'delivery', 'Metro Print Center', 'Detroit', 'MI', 'America/Detroit',
     p + interval '11 hours', p + interval '13 hours');
end $$;

-- An open load (0011e) the office posted for any dispatcher to take: no dispatcher, no truck yet.
do $$
declare
  v_load uuid;
  p timestamptz := ((current_date + 4)::timestamp + time '07:00') at time zone 'America/Chicago';
begin
  insert into public.loads (organization_id, customer_id, customer_reference, linehaul_cents, fuel_surcharge_cents,
    loaded_miles, deadhead_miles, commodity, equipment_type)
  values ('a0000000-0000-4000-8000-000000000001', (select id from public.customers where name = 'Riverbend Foods'),
    'OPEN-4471', 212000, 0, 610, 45, 'Canned goods', 'dry_van')
  returning id into v_load;
  insert into public.load_stops (organization_id, load_id, sequence, stop_type, facility_name, city, state, timezone,
    appointment_start, appointment_end)
  values
    ('a0000000-0000-4000-8000-000000000001', v_load, 1, 'pickup', 'Riverbend Cannery', 'Rockford', 'IL', 'America/Chicago', p, p + interval '2 hours'),
    ('a0000000-0000-4000-8000-000000000001', v_load, 2, 'delivery', 'Twin Cities Grocers DC', 'Saint Paul', 'MN', 'America/Chicago',
     p + interval '12 hours', p + interval '14 hours');
end $$;

-- ---------------------------------------------------------------------------
-- Driver pay (0004c): deductions, driver extras, broker bonus/penalty on loads
-- ---------------------------------------------------------------------------

-- Richard Long runs a company truck (rent 10% of gross) and trailer ($250/week);
-- Susan Coleman owns her truck and pays an ELD/insurance fee.
insert into public.driver_deductions (organization_id, driver_id, name, kind, percent, amount_cents, starts_on)
select d.organization_id, d.id, v.name, v.kind::public.deduction_kind, v.pct, v.amt, d.hire_date
from public.drivers d
join (values
  ('Long', 'Truck rent', 'percent_of_gross', 10.00, null::bigint),
  ('Long', 'Trailer rent', 'fixed_weekly', null, 25000),
  ('Coleman', 'Insurance & ELD', 'fixed_weekly', null, 17500)
) v(last_name, name, kind, pct, amt) on v.last_name = d.last_name
where d.organization_id = 'a0000000-0000-4000-8000-000000000001';

-- On-time bonus and late penalty from brokers on some delivered loads.
insert into public.load_accessorials (organization_id, load_id, type, amount_cents, billable_to_customer, notes)
select organization_id, id, case when load_number::int % 7 = 0 then 'late_penalty' else 'on_time_bonus' end::public.accessorial_type,
  20000, true, case when load_number::int % 7 = 0 then 'Delivered 3h late' else 'Delivered on time' end
from public.loads
where organization_id = 'a0000000-0000-4000-8000-000000000001' and status = 'delivered'
  and (load_number::int % 5 = 0 or load_number::int % 7 = 0);

-- Drivers who unloaded themselves get $100.
insert into public.load_driver_items (organization_id, load_id, driver_id, description, amount_cents)
select ld.organization_id, ld.load_id, ld.driver_id, 'Unloaded the trailer', 10000
from public.load_drivers ld join public.loads l on l.id = ld.load_id
where l.organization_id = 'a0000000-0000-4000-8000-000000000001' and l.status = 'delivered'
  and ld.is_primary and l.load_number::int % 6 = 0;

-- ---------------------------------------------------------------------------
-- Equipment tied to the driver (0004i): each Lakeside driver on truck 1NN pulls trailer 53NN.
-- ---------------------------------------------------------------------------
update public.drivers d
set default_trailer_id = tr.id
from public.trucks t, public.trailers tr
where d.organization_id = 'a0000000-0000-4000-8000-000000000001'
  and t.id = d.default_truck_id
  and tr.organization_id = d.organization_id
  and t.unit_number ~ '^1[0-9]{2}$'
  and tr.unit_number = '53' || substr(t.unit_number, 2);

-- ---------------------------------------------------------------------------
-- PM history (0006b): a spread of OK / due soon / overdue / never recorded.
-- Trucks 101–112: oil & filter (25,000 mi / 180 days); trailers: brake & wheel-end (50,000 mi / 365 days).
-- ---------------------------------------------------------------------------
update public.pm_schedules s set
  last_done_on = current_date - (n.n * 16),
  last_done_miles = greatest(t.current_odometer - n.n * 2200, 0)
from public.trucks t
join lateral (select (t.unit_number::int - 100) as n) n on true
where s.truck_id = t.id and t.organization_id = 'a0000000-0000-4000-8000-000000000001'
  and t.unit_number <> '108';  -- truck 108: no PM recorded yet

update public.pm_schedules s set
  last_done_on = current_date - (row_number * 22)::int,
  last_done_miles = case when tr.hubodometer is not null then greatest(tr.hubodometer - row_number * 2900, 0) end,
  last_done_hours = case when tr.trailer_type = 'reefer' and t.applies_to = 'reefer' then greatest(coalesce(tr.reefer_hours, 0) - row_number * 90, 0) end
from (select id, hubodometer, reefer_hours, trailer_type, row_number() over (order by unit_number) as row_number
      from public.trailers where organization_id = 'a0000000-0000-4000-8000-000000000001') tr,
     public.pm_templates t
where s.trailer_id = tr.id and t.id = s.pm_template_id;

-- ---------------------------------------------------------------------------
-- Tires (0006c): full sets on trucks 101–102 and trailer 5301, a few spares, one tire's longer history.
-- Written directly (the seed runs as the database owner); the app uses add_tire / mount_tire / … .
-- ---------------------------------------------------------------------------
do $$
declare
  v_org constant uuid := 'a0000000-0000-4000-8000-000000000001';
  a record;
  p text;
  i int := 0;
  v_tire uuid;
  v_kind public.asset_type;
begin
  for a in
    select 'truck'::public.asset_type as kind, id, unit_number, current_odometer as miles from public.trucks
      where organization_id = v_org and unit_number in ('101', '102')
    union all
    select 'trailer', id, unit_number, hubodometer from public.trailers where organization_id = v_org and unit_number = '5301'
  loop
    v_kind := a.kind;
    foreach p in array public.tire_positions(v_kind, false) loop
      i := i + 1;
      insert into public.tires (organization_id, brand, model, size, dot_code, purchased_on, cost_cents, status, asset_type,
        truck_id, trailer_id, position, tread_32nds)
      values (v_org,
        case when p like 'STEER%' then 'Michelin' when v_kind = 'trailer' then 'Bridgestone' else 'Goodyear' end,
        case when p like 'STEER%' then 'X Line Energy Z' when v_kind = 'trailer' then 'R197' else 'Fuel Max RTD' end,
        case when v_kind = 'trailer' then '11R22.5' else '295/75R22.5' end,
        'DOT' || lpad(i::text, 4, '0') || 'X' || (20 + i % 5),
        current_date - (200 + i), (case when p like 'STEER%' then 58900 when v_kind = 'trailer' then 41500 else 52400 end),
        'in_service', v_kind, case when v_kind = 'truck' then a.id end, case when v_kind = 'trailer' then a.id end, p,
        case when p like 'STEER%' then 14 + i % 4 else 18 + i % 6 end)
      returning id into v_tire;
      insert into public.tire_events (organization_id, tire_id, event_type, event_on, asset_type, truck_id, trailer_id, position, miles, tread_32nds, cost_cents)
      values (v_org, v_tire, 'purchased', current_date - (200 + i), null, null, null, null, null, 26, (select cost_cents from public.tires where id = v_tire)),
             (v_org, v_tire, 'mounted', current_date - (195 + i), v_kind, case when v_kind = 'truck' then a.id end,
              case when v_kind = 'trailer' then a.id end, p, greatest(coalesce(a.miles, 0) - 48000, 0), null, null),
             (v_org, v_tire, 'tread_check', current_date - 20, v_kind, case when v_kind = 'truck' then a.id end,
              case when v_kind = 'trailer' then a.id end, p, null, (select tread_32nds from public.tires where id = v_tire), null);
    end loop;
  end loop;

  -- spares
  for i in 1..3 loop
    insert into public.tires (organization_id, brand, model, size, dot_code, purchased_on, cost_cents, status, tread_32nds)
    values (v_org, 'Goodyear', 'Fuel Max RTD', '295/75R22.5', 'DOTSP' || i || 'X25', current_date - 40, 52400, 'spare', 26)
    returning id into v_tire;
    insert into public.tire_events (organization_id, tire_id, event_type, event_on, tread_32nds, cost_cents)
    values (v_org, v_tire, 'purchased', current_date - 40, 26, 52400);
  end loop;
end $$;

-- Dispatch (0011d/0011e): each load belongs to its first driver's dispatcher; the loads nobody is on yet were made by
-- Luis, except OPEN-4471, posted for any dispatcher to take. The owner-operator on 112 has no dispatcher, so his loads are
-- open too (all finished).
update public.loads l set dispatcher_id = d.dispatcher_id
from public.load_drivers ld
join public.drivers d on d.id = ld.driver_id
where ld.load_id = l.id and ld.is_primary and l.organization_id = 'a0000000-0000-4000-8000-000000000001';
update public.loads l set dispatcher_id = '10000000-0000-4000-8000-000000000003'
where l.organization_id = 'a0000000-0000-4000-8000-000000000001' and l.dispatcher_id is null
  and l.customer_reference is distinct from 'OPEN-4471'
  and not exists (select 1 from public.load_drivers ld where ld.load_id = l.id);

-- Issues (0014a): two open defects reported by dispatch and the shop, one dismissed.
insert into public.issues (organization_id, asset_type, truck_id, title, description, priority, reported_by, reported_on, odometer)
select 'a0000000-0000-4000-8000-000000000001', 'truck', t.id, 'Check engine light on',
  'Driver reports the light came on near Gary, IN. Truck runs normal.', 'high', '10000000-0000-4000-8000-000000000003',
  current_date - 2, null
from public.trucks t where t.organization_id = 'a0000000-0000-4000-8000-000000000001' and t.unit_number = '103';
insert into public.issues (organization_id, asset_type, trailer_id, title, description, priority, reported_by, reported_on)
select 'a0000000-0000-4000-8000-000000000001', 'trailer', t.id, 'Right rear marker light out', null, 'low',
  '10000000-0000-4000-8000-000000000004', current_date - 5
from public.trailers t where t.organization_id = 'a0000000-0000-4000-8000-000000000001' and t.unit_number = '5302';
insert into public.issues (organization_id, asset_type, truck_id, title, priority, reported_by, reported_on)
select 'a0000000-0000-4000-8000-000000000001', 'truck', t.id, 'Squeaky seat', 'low', '10000000-0000-4000-8000-000000000003',
  current_date - 20
from public.trucks t where t.organization_id = 'a0000000-0000-4000-8000-000000000001' and t.unit_number = '107';
update public.issues set status = 'dismissed', resolved_at = now() - interval '18 days',
  resolved_by = '10000000-0000-4000-8000-000000000004', resolution_note = 'Seat is fine; driver adjusted it.'
where title = 'Squeaky seat';

-- Warranties (0015a): engine on 101, base warranty on 103 running out, an expired one on 102, a reefer unit by hours.
insert into public.vendors (organization_id, name, phone, city, state) values
  ('a0000000-0000-4000-8000-000000000001', 'Midwest Freightliner Dealer', '(708) 555-0142', 'Chicago', 'IL'),
  ('a0000000-0000-4000-8000-000000000001', 'Thermo King Chicagoland', '(630) 555-0177', 'Elk Grove Village', 'IL');
insert into public.warranties (organization_id, asset_type, truck_id, coverage, description, vendor_id, warranty_number,
  starts_on, expires_on, expires_at_miles)
select t.organization_id, 'truck', t.id, w.coverage, w.description,
  (select id from public.vendors where name = 'Midwest Freightliner Dealer'), w.num, current_date - w.age, current_date + w.left_days, w.miles
from public.trucks t
join (values
  ('101', 'engine', 'Extended engine coverage', 'EW-558120', 900, 900, 500000.0),
  ('103', 'base', 'Factory base warranty', 'BW-771034', 700, 25, null),
  ('102', 'aftertreatment', 'DPF and SCR', 'AT-330981', 1200, -40, 250000.0)
) as w(unit, coverage, description, num, age, left_days, miles) on w.unit = t.unit_number
where t.organization_id = 'a0000000-0000-4000-8000-000000000001';
insert into public.warranties (organization_id, asset_type, trailer_id, coverage, vendor_id, warranty_number, starts_on,
  expires_on, expires_at_hours)
select t.organization_id, 'trailer', t.id, 'reefer_unit', (select id from public.vendors where name = 'Thermo King Chicagoland'),
  'TK-20931', current_date - 400, current_date + 695, 10000.0
from public.trailers t
where t.organization_id = 'a0000000-0000-4000-8000-000000000001' and t.unit_number = '5311';

-- Insurance policies (0017a). Lakeside: current auto liability and cargo on every truck, physical damage expiring
-- soon (truck 104 left off it on purpose, 107 taken off 45 days ago), last year's expired policy.
insert into public.insurance_policies (id, organization_id, coverage, insurer, policy_number, agent_name, agent_phone,
  agent_email, starts_on, expires_on, limit_cents, deductible_cents, premium_cents, premium_period, description)
values
  ('c1700000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'auto_liability',
   'Great Lakes Mutual', 'GLM-AL-204511', 'Karen Walsh', '(312) 555-0190', 'karen@walshinsurance.test',
   current_date - 200, current_date + 165, 100000000, 0, 285000, 'monthly', 'Primary auto liability'),
  ('c1700000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', 'physical_damage',
   'Great Lakes Mutual', 'GLM-PD-204512', 'Karen Walsh', '(312) 555-0190', 'karen@walshinsurance.test',
   current_date - 340, current_date + 25, null, 250000, 1840000, 'annual', 'Stated value, trucks and trailers'),
  ('c1700000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000001', 'cargo',
   'Prairie Cargo Underwriters', 'PCU-77310', null, null, null,
   current_date - 60, current_date + 305, 10000000, 250000, 61000, 'monthly', null),
  ('c1700000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000001', 'auto_liability',
   'Great Lakes Mutual', 'GLM-AL-188240', 'Karen Walsh', '(312) 555-0190', null,
   current_date - 565, current_date - 200, 100000000, 0, 262000, 'monthly', 'Last year''s policy'),
  ('c1700000-0000-4000-8000-000000000005', 'b0000000-0000-4000-8000-000000000001', 'auto_liability',
   'Heartland Truck Insurance', 'HTI-90021', null, null, null,
   current_date - 30, current_date + 335, 100000000, 0, 98000, 'monthly', null);

insert into public.insurance_policy_units (organization_id, policy_id, asset_type, truck_id, added_on, removed_on)
select t.organization_id, p.id, 'truck', t.id, greatest(p.starts_on, current_date - 200), null
from public.trucks t
join public.insurance_policies p on p.organization_id = t.organization_id
where p.id in ('c1700000-0000-4000-8000-000000000001', 'c1700000-0000-4000-8000-000000000003',
               'c1700000-0000-4000-8000-000000000005')
  and t.archived_at is null;
insert into public.insurance_policy_units (organization_id, policy_id, asset_type, truck_id, added_on, removed_on)
select t.organization_id, 'c1700000-0000-4000-8000-000000000002', 'truck', t.id, current_date - 340,
  case when t.unit_number = '107' then current_date - 45 end
from public.trucks t
where t.organization_id = 'a0000000-0000-4000-8000-000000000001' and t.archived_at is null and t.unit_number <> '104';
insert into public.insurance_policy_units (organization_id, policy_id, asset_type, trailer_id, added_on)
select t.organization_id, 'c1700000-0000-4000-8000-000000000002', 'trailer', t.id, current_date - 340
from public.trailers t
where t.organization_id = 'a0000000-0000-4000-8000-000000000001' and t.archived_at is null;
insert into public.insurance_policy_units (organization_id, policy_id, asset_type, truck_id, added_on, removed_on)
select t.organization_id, 'c1700000-0000-4000-8000-000000000004', 'truck', t.id, current_date - 565, current_date - 200
from public.trucks t
where t.organization_id = 'a0000000-0000-4000-8000-000000000001' and t.archived_at is null;
