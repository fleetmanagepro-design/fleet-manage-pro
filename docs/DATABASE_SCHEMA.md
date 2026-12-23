# Fleet Manage Pro — Database Schema (MVP)

PostgreSQL on Supabase. This document is the design; the actual SQL lives in `supabase/migrations/`.

## 1. Conventions

- Primary keys: `id uuid primary key default gen_random_uuid()`
- Every business table: `organization_id uuid not null references organizations(id)`
- Timestamps: `created_at timestamptz not null default now()`, `updated_at timestamptz not null default now()` (trigger), `created_by uuid references auth.users(id)`
- Money: `bigint` in **cents** (column suffix `_cents`)
- Miles: `numeric(10,1)`; gallons: `numeric(10,3)`
- Dates without time (expiry dates, expense dates): `date`
- Enums: Postgres enums for stable sets (statuses); lookup tables for user-editable lists (expense categories)
- Soft delete / void: `voided_at timestamptz`, `voided_by uuid`, `void_reason text` on financial tables; `archived_at` on master data
- Indexes: every `organization_id`, every foreign key, and common filters (status, dates)
- Names: snake_case, plural tables

## 2. Tenancy and access

```sql
create type org_role as enum ('owner','admin','fleet_director','fleet_manager','dispatcher','maintenance','accounting','viewer');

create table organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  usdot_number text,
  mc_number text,
  address_line1 text, city text, state char(2), zip text,
  timezone text not null default 'America/Chicago',
  overhead_allocation text not null default 'by_miles'
    check (overhead_allocation in ('by_miles','per_truck','none')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table organization_members (     -- roles: member_roles (0009c)
  organization_id uuid not null references organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (organization_id, user_id)
);

create table invitations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  email text not null,
  role_ids uuid[] not null,               -- one or more org_roles (0009c)
  token_hash text not null,
  expires_at timestamptz not null,
  accepted_at timestamptz
);
```

### Platform administrators (`0018a_platform_admins`, 12/22/2026)
- `platform_admins (user_id pk → auth.users, created_at)`: the only accounts that may open a company
  (`create_organization()` raises 42501, hint `platform_admin_only`, for everyone else, owners included).
- Platform data, so no `organization_id`. RLS on with no policies: nobody reads or writes it from the app; rows are
  added in the Supabase SQL editor. `is_platform_admin()` answers for the signed-in user.

### Roles and permissions (`0009b_permissions`, 11/27/2026)

```sql
create table permissions (            -- fixed catalog, readable by every signed-in user
  key text primary key,               -- e.g. 'loads.edit', 'pay.view'
  area text not null, label text not null, description text,
  sort_order int not null unique,
  requires text[] not null default '{}'   -- e.g. pay.edit requires pay.view
);

create table org_roles (              -- per organization: 8 built-in roles + the company's own
  id uuid primary key,
  organization_id uuid not null references organizations(id),
  system_key org_role,                -- set for built-in roles, null for custom ones
  name text not null,                 -- unique per org, ignoring case
  description text,
  permissions text[] not null default '{}',  -- validated against the catalog; Owner keeps '{}' and allows all
  unique (organization_id, id), unique (organization_id, system_key)
);

create table member_roles (           -- a member has one or more roles
  organization_id uuid not null, user_id uuid not null, role_id uuid not null,
  assigned_by uuid, created_at timestamptz,
  primary key (organization_id, user_id, role_id),
  foreign key (organization_id, user_id) references organization_members on delete cascade,
  foreign key (organization_id, role_id) references org_roles (organization_id, id)
);
```

- Built-in roles are created by a trigger when an organization is created; `system_role_permissions(role)` holds
  their defaults. Built-in roles can't be deleted; the Owner role can't be changed.
- Since `0009c_roles_screen`, `member_roles` is the only record of roles: `organization_members.role`,
  `invitations.role` and `has_org_role` are gone; invitations carry `role_ids uuid[]` (one or more). The "at least one
  owner" guard is a trigger on `member_roles`.
- Writes go only through security definer functions, which check `members.manage` and that nobody gives a
  permission they don't have: `create_role`, `update_role` (built-in roles keep their name; Owner can't be edited),
  `reset_role` (built-in: back to `system_role_permissions`), `delete_role` (custom, unused), `set_member_roles`,
  `create_invitation`; `accept_invitation` gives a new member the invitation's roles.
- `has_permission(org, key)` — true if any of the user's roles allows it (Owner: always). Every RLS policy and
  security definer function uses it.
- `my_permissions(org)` — the signed-in user's permissions (the app shows and hides by this).
- `can_grant(org, perms, grants_owner)` — has `members.manage`, holds every permission in `perms`, and is an owner if
  ownership is granted. `can_manage_member(org, user)` = can grant everything that member has.

### Helper functions (used by RLS)

```sql
-- Is the current user a member of this org?
create or replace function public.is_org_member(org uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from organization_members
    where organization_id = org and user_id = (select auth.uid())
  );
$$;

-- Does the current user have one of these roles in this org?
create or replace function public.has_org_role(org uuid, roles org_role[])
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from organization_members
    where organization_id = org
      and user_id = (select auth.uid())
      and role = any(roles)
  );
$$;
```

Since `0016a_mfa_owner_admin` (12/07/2026), `has_permission()` and `is_org_owner()` also require
`mfa_satisfied(org)`: an Owner or Admin of that company whose session isn't `aal2` (authenticator code) holds no
permission there. `mfa_required()` tells the app whether the signed-in user needs the second step.

### RLS pattern (apply to every business table)

```sql
alter table trucks enable row level security;

create policy "members read" on trucks
  for select using (public.is_org_member(organization_id));

create policy "editors insert" on trucks
  for insert with check (
    public.has_org_role(organization_id, array['owner','admin','dispatcher','maintenance']::org_role[])
  );

create policy "editors update" on trucks
  for update using (
    public.has_org_role(organization_id, array['owner','admin','dispatcher','maintenance']::org_role[])
  ) with check (
    public.has_org_role(organization_id, array['owner','admin','dispatcher','maintenance']::org_role[])
  );

-- No delete policy on financial tables: voiding only.
```

Role matrix per table is defined in §5. Financial visibility for dispatchers (company P&L) is restricted at the query/view level, not only in UI.

## 3. Tables by module

### Customers
**customers**: id, organization_id, name, customer_type (`broker`/`shipper`/`both`), mc_number (unique per org among non-archived), billing_email, phone, payment_terms_days int 0–180 default 30, address fields, notes, status (`active`/`inactive`/`do_not_use`), do_not_use_reason (required for do_not_use), archived_at
**customer_contacts**: id, organization_id, customer_id (composite FK), name, email, phone, role

### Fleet
**trucks**: id, organization_id, unit_number (unique per org), vin, year, make, model, plate, plate_state, ownership (`owned`/`financed`/`leased`), purchase_date, purchase_price_cents, current_odometer numeric(10,1), status (`active`/`in_shop`/`out_of_service`/`sold`), registration_expires_on, annual_inspection_on, annual_inspection_valid_months (3/6/9/12, default 12), insurance_expires_on, notes, archived_at

**trailers**: id, organization_id, unit_number (unique per org), vin, year, make, trailer_type (`dry_van`/`reefer`/`flatbed`/`step_deck`/`other`), length_ft, plate, plate_state, ownership, purchase_date, purchase_price_cents, hubodometer numeric(10,1), reefer_hours numeric(10,1), status, registration_expires_on, annual_inspection_on, annual_inspection_valid_months, notes, archived_at

**odometer_readings**: id, organization_id, asset_type (`truck`/`trailer`), truck_id, trailer_id, reading numeric(10,1), reading_type (`odometer`/`hubodometer`/`reefer_hours`), read_on date, source (`manual`/`fuel`/`work_order`/`load`), is_correction bool, note — insert-only
— check: exactly one of truck_id / trailer_id is set (same pattern used below wherever an asset is referenced)
— the asset's current meter values are maintained from these readings by triggers; users can't write them directly

**Cross-tenant references**: every table that references another tenant-owned row uses a composite foreign key `(organization_id, x_id) → x(organization_id, id)` so a row can never point at another organization's record (implemented from `0003_fleet` on; `trucks`/`trailers` carry `unique (organization_id, id)` for this).
A truck's drivers are `drivers.default_truck_id = trucks.id` (no `trucks.default_driver_id`, so there is one source of truth and teams work).

### Dispatch teams (`0011a_dispatch_teams`, PRODUCT_SPEC.md §4.4a)
**dispatch_teams**: id, organization_id, name (unique per org), leader_id (a member; set null when removed)
**dispatch_team_members**: organization_id, user_id (primary key: one team per dispatcher), team_id
— every member reads them; `dispatch.teams` writes; a team's leader adds and removes its dispatchers (0011b, `leads_team`). Visibility helpers (security definer): `covers_dispatcher(org, user)`
(yourself, or a dispatcher on a team you lead), `can_see_dispatcher`, `can_see_driver`, `can_see_truck` (through drivers
whose default truck it is), `can_see_work_order`, `can_see_document_entity`, `can_move_driver(org, from, to)`; RPC
`set_driver_dispatcher(driver, dispatcher)`. Policies on drivers, trucks, readings, work orders and lines, PM schedules,
tires, tire events, pay tables, documents and stored files add these checks; `dispatch.see_all` passes them all.

### Comments (`0013b_comments`, PRODUCT_SPEC.md §4.15)
**comments**: id, organization_id, entity_type (`driver`/`truck`/`trailer`/`load`), driver_id / truck_id / trailer_id / load_id (exactly one, composite FKs), body (1–2000), created_by (always the writer, no FK), created_at, deleted_at, deleted_by
— read and insert by whoever sees the record (`can_see_comment_target`); no update or delete; `delete_comment(id)` (owner only) hides it; audited.

### Issues (`0014a_issues`, PRODUCT_SPEC.md §4.9)
**issues**: id, organization_id, issue_number (ISS-…, counter), asset_type, truck_id / trailer_id, title, description, priority (`critical`/`high`/`medium`/`low`), status (`open`/`resolved`/`dismissed`), reported_by, reported_on, odometer, work_order_id, resolved_at, resolved_by, resolution_note
— read and insert by whoever sees the asset (`can_see_issue_asset`); maintenance editors edit text/priority while open; status only via `resolve_issue`, `dismiss_issue` (reason), `reopen_issue`, `link_issue_work_order`; closing a work order resolves its issues, voiding reopens them (trigger); audited; never deleted.

### Warranties (`0015a_warranties`, PRODUCT_SPEC.md §4.9)
**warranties**: id, organization_id, asset_type, truck_id / trailer_id, coverage (`base`/`engine`/`aftertreatment`/`transmission`/`drivetrain`/`reefer_unit`/`tires`/`other`), description, vendor_id, warranty_number, starts_on, expires_on, expires_at_miles, expires_at_hours (reefer unit only), notes, voided_at, voided_by, void_reason
— at least one limit; read by maintenance readers (dispatch visibility on trucks), insert/update by maintenance editors; the asset can't change; void only via `void_warranty(id, reason)`, then read-only; audited; never deleted. Status is computed in the app (`modules/maintenance/warranties.ts`).
**work_orders** gains `warranty_id` (same asset, not voided: trigger `work_orders_warranty_validate`) and `warranty_claim_number` (needs a warranty).

### Insurance (`0017a_insurances`, PRODUCT_SPEC.md §4.17)
**insurance_policies**: id, organization_id, coverage (`auto_liability`/`physical_damage`/`cargo`/`general_liability`/`non_trucking_liability`/`trailer_interchange`/`occupational_accident`/`workers_comp`/`other`), description, insurer, policy_number, agent_name, agent_phone, agent_email, starts_on, expires_on (> starts_on), limit_cents, deductible_cents, premium_cents, premium_period (`monthly`/`annual`, with a premium), notes, voided_at, voided_by, void_reason
**insurance_policy_units**: id, organization_id, policy_id, asset_type, truck_id / trailer_id, added_on, removed_on — one current row per (policy, unit); only `removed_on` can be set, once; nothing changes on a voided policy (trigger)
— read with `insurance.view`, insert/update with `insurance.edit` (new permissions; owners and admins by default); void only via `void_insurance_policy(id, reason)`, then read-only; both audited; never deleted. Status and missing coverage are computed in the app (`modules/insurance/policies.ts`).

### Drivers
**drivers**: id, organization_id, first_name, last_name, phone, email, driver_type (`company`/`owner_operator`/`team`), hire_date, status (`active`/`inactive`/`terminated`), cdl_number, cdl_state, cdl_class (`A`/`B`/`C`), cdl_expires_on, medical_card_expires_on, default_truck_id, default_trailer_id (0004i), dispatcher_id (0011a, a member; set only through `set_driver_dispatcher`), route_type (`otr`/`regional`/`local`), endorsements text[] (H N P S T X), restrictions text[] (E K L M N O V Z), mvr_checked_on, psp_checked_on, clearinghouse_checked_on, hazmat_expires_on, twic_expires_on, passport_expires_on (0012a), tax_classification (`w2`/`1099`, 0012b), emergency_contact_name, emergency_contact_phone, notes, archived_at — CDL unique per (org, state, number) among non-archived

**driver_pay_rules**: id, organization_id, driver_id, effective_from date, pay_type (`per_mile`/`percent`/`flat`), rate_cents_per_mile int, miles_basis (`loaded`/`all`), percent numeric(5,2), percent_basis (`linehaul`/`linehaul_fsc`/`total`), flat_cents bigint, stop_pay_cents bigint, detention_pay_cents_per_hour bigint
— owner-operators: `pay_type = 'percent'`, `percent` = driver share (100 − company fee), `percent_basis = 'total'`; company drivers: `per_mile`
— latest rule with `effective_from <=` the load's first pickup day (org time zone) applies; unique (driver_id, effective_from); a check constraint allows exactly the fields of the pay type; rules with `effective_from <= org_today(org)` can't be updated or deleted (trigger)

**driver_deductions** (`0004c`, `0004e`): id, organization_id, driver_id, name, kind (`percent_of_gross`/`fixed_weekly`/`per_mile`), percent numeric(5,2), amount_cents bigint, rate_cents_per_mile int, free_miles numeric(10,1), starts_on, ends_on, notes, created_by — check: percent only for `percent_of_gross`; amount_cents for `fixed_weekly`; `per_mile` = rate + free miles per week (+ optional weekly amount_cents); never deleted (end with `ends_on`); only name, ends_on, notes updatable; owner/admin/accounting only

**driver_statements** (`0004d`): id, organization_id, driver_id, week_start date (Monday), load_count, gross_cents,
company_fee_cents, extras_cents, deductions_cents, carried_in_cents (≤ 0), net_cents, finalized_by, finalized_at, voided_at,
voided_by, void_reason — check: net = gross − fee + extras − deductions + carried_in; one live (not voided) statement per driver
and week; written only by `finalize_driver_statement()` / `void_driver_statement()` (security definer, role-checked; finalize
and void in week order, carried_in = previous live net if negative); owner/admin/accounting read
**driver_statement_lines** (`0004d`): id, organization_id, statement_id, position, line_type (`load`/`extra`/`deduction`/`carryover`),
load_id, deduction_id, description, detail, miles, value_cents, fee_cents, amount_cents (effect on net) — insert-only snapshot;
lines must add up to the net; a load is on one live statement per driver

**us_zip_codes** (`0004f`): zip (pk), city, state, timezone. Reference data shared by every organization: the one table
without `organization_id`, because it holds no tenant data. Every signed-in user can read it and no one can write it.
Sources in `docs/THIRD_PARTY_DATA.md`.
**facilities** (`0004g`): id, organization_id, name, address_line1, city, state, zip, timezone, notes, use_count,
last_used_at, archived_at, created_by.
- Unique per organization on lower(name) + lower(street) + ZIP.
- Written by the `load_stops` insert trigger `remember_stop_facility()`, never inserted directly.
- Members read; owner/admin/dispatcher may correct or archive (column grants).
- No delete.

### Loads & dispatch
```
load_status: planned, dispatched, at_pickup, in_transit, delivered, invoiced, paid, cancelled
```
**loads**: id, organization_id, load_number (always assigned by the insert trigger from `organization_counters`, never changed — trigger `loads_number_locked` + no column privilege; 0004h), customer_id, customer_reference, status load_status, truck_id, trailer_id, dispatcher_id (0011d: a member; set by trigger and `set_load_dispatcher` only), linehaul_cents, fuel_surcharge_cents (not used since 11/12/2026: the app saves 0; older rows keep theirs), loaded_miles, deadhead_miles, commodity, weight_lbs, equipment_type, delivered_at timestamptz, cancelled_reason, is_tonu bool, notes — status, delivered_at and cancelled_reason change only through `change_load_status()`; loads are saved with stops and drivers in one transaction by `save_load()`
**load_drivers**: load_id, driver_id, organization_id, is_primary — supports team loads
**load_stops**: id, organization_id, load_id, sequence int, stop_type (`pickup`/`delivery`), facility_name, address_line1, city, state, zip, timezone (IANA, facility local time), appointment_start, appointment_end, arrived_at, departed_at, notes, reference_number (pickup # on pickup stops; 0004h)
**load_accessorials**: id, organization_id, load_id, type (`detention`/`layover`/`lumper`/`tonu`/`stop_off`/`on_time_bonus`/`late_penalty`/`other`), amount_cents, billable_to_customer bool, notes — `late_penalty` is subtracted from the load value
**load_driver_items** (`0004c`): id, organization_id, load_id, driver_id, description, amount_cents > 0, created_by, created_at — extras paid to a driver on the load in full (no company fee); the driver must be on the load; insert/delete only; owner/admin/dispatcher/accounting
**load_events**: id, organization_id, load_id, kind (`status_change`/`assignment_override`/`dispatcher_change` 0011c), from_status, to_status, from_dispatcher_id, to_dispatcher_id (0011d, no FK), reason, created_by (no FK), created_at — insert-only

Computed (view `load_financials`): total_revenue_cents, total_miles, rpm, direct_costs_cents, contribution_cents.

### Expenses
**expense_categories**: id, organization_id, name, kind (`fuel`/`driver_pay`/`maintenance`/`tires`/`fixed`/`variable`/`overhead`), is_system bool
**expenses**: id, organization_id, expense_date date, category_id, amount_cents, vendor, payment_method, level (`load`/`truck`/`trailer`/`company`), load_id, truck_id, trailer_id, driver_id (optional, for driver pay), description, work_order_id, recurring_cost_id, voided_at, voided_by, void_reason
— check: level matches which FK is set
**fuel_details**: expense_id (pk, fk), organization_id, gallons numeric(10,3), price_per_gallon_cents int, state char(2), odometer numeric(10,1), is_def bool
**recurring_costs**: id, organization_id, name, category_id, amount_cents, frequency (`weekly`/`monthly`/`yearly`), level, truck_id, trailer_id, starts_on, ends_on, last_generated_on

### Maintenance
Built in `0006a_work_orders` (11/30/2026): **vendors** (id, organization_id, name unique per org ignoring case,
phone, email, city, state, notes, archived_at), **work_orders** and **work_order_lines** as below, plus:
`work_order_number` assigned by trigger (`WO-1001`…, counter `work_order_number`), `void_reason`/`voided_at`/
`voided_by`, `notes`; lines have a generated `total_cents = round(quantity × unit_cost_cents)`. Status changes only
through `close_work_order()` / `void_work_order()`; a trigger moves the asset to/from `in_shop`. Documents can be
attached to a work order (`documents.work_order_id`, types invoice / estimate / photo / other).

**work_orders**: id, organization_id, work_order_number, asset_type, truck_id, trailer_id, wo_type (`repair`/`preventive`/`inspection`/`breakdown`/`tire`), status (`open`/`closed`/`voided`), opened_on, closed_on, odometer_at_service, vendor, in_house bool, downtime_days numeric(5,1), description, pm_schedule_id
**work_order_lines**: id, organization_id, work_order_id, line_type (`part`/`labor`/`fee`), description, quantity numeric(10,2), unit_cost_cents, total_cents
**pm_templates**: id, organization_id, name, applies_to (`truck`/`trailer`/`reefer`), interval_miles, interval_days, interval_hours, archived_at
(built in `0006b`: at least one interval; hours only for reefer; three defaults per company)
**pm_schedules**: id, organization_id, pm_template_id, asset_type, truck_id, trailer_id, last_done_on, last_done_miles, last_done_hours, last_work_order_id
— built in `0006b`. Next due is computed in the app (`modules/maintenance/pm.ts`), not stored. Created by
`ensure_pm_schedules()` for every matching asset; updated when a linked work order (`work_orders.pm_schedule_id`)
closes. `asset_meter_estimate()` / `org_meter_estimates()` return the estimated miles.
**tires**: id, organization_id, brand, model, size, dot_code, purchased_on, cost_cents, vendor_id, status (`in_service`/`spare`/`retread`/`scrapped`), asset_type, truck_id, trailer_id, position, tread_32nds, notes
(built in `0006c`; one tire per position; status and position change only through `add_tire`, `mount_tire`,
`remove_tire`, `rotate_tire`, `record_tire_event`; positions from `tire_positions(kind, wide_single)`;
`trucks.wide_single` / `trailers.wide_single`)
**tire_events**: id, organization_id, tire_id, event_type (`purchased`/`mounted`/`removed`/`rotated`/`tread_check`/`repaired`/`retreaded`/`scrapped`), event_on, asset_type, truck_id, trailer_id, position, from_position, miles, tread_32nds, cost_cents, work_order_id, note — insert-only

### Invoicing
**invoices**: id, organization_id, invoice_number (unique per org), customer_id, load_id, invoice_date, due_date, subtotal_cents, total_cents, status (`draft`/`sent`/`partially_paid`/`paid`/`voided`), is_factored bool, factoring_company, sent_at, voided_at, void_reason
**invoice_lines**: id, organization_id, invoice_id, description, amount_cents
**payments**: id, organization_id, invoice_id, paid_on, amount_cents, method, reference, voided_at, void_reason

### Documents
**documents** (`0008a`): id, organization_id, entity_type (`driver`/`truck`/`trailer`), driver_id / truck_id / trailer_id
(exactly one), doc_type, file_name, storage_path (unique), mime_type, size_bytes, expires_on, notes, uploaded_by,
uploaded_at, archived_at, archived_by.
- One explicit FK column per entity (composite FKs, so no cross-tenant link) instead of a generic link table.
  Loads, expenses and work orders get their own column when they need documents.
- An insert trigger requires the file to exist in Storage at `{organization_id}/{entity_type}/{id}/{file}` and copies
  its real size and type from Storage.
- RLS: read via `can_view_documents()`, insert via `can_add_documents()`. No update or delete; `archive_document()`
  is for owner/admin. Audited.

Storage bucket `documents`: private, 20 MB, PDF/JPEG/PNG. Path `{organization_id}/{entity_type}/{document_id}/{file_name}`.
Storage policies check the same functions on the first two path segments. Files are only added and read, never
replaced or deleted by users.

### Alerts & audit
**alerts**: id, organization_id, alert_type, severity (`info`/`warning`/`critical`), entity_type, entity_id, message, due_on, resolved_at — generated by a daily job, deduplicated by (alert_type, entity_id, due_on)
**audit_logs**: id, organization_id, actor_id (no FK, so history survives user deletion), action (`insert`/`update`/`void`/`delete`), table_name, record_id, old_data jsonb, new_data jsonb, created_at — written by triggers; insert-only; readable by owner/admin

### Import
**import_jobs**: id, organization_id, entity, file_name, status (`preview`/`committed`/`failed`), row_count, error_report jsonb

## 4. Reporting views
Implement as SQL views (with `security_invoker = true` so RLS applies):
- `load_financials` — revenue, miles, direct costs, contribution per load
- `truck_period_costs` — function `truck_profitability(org, from, to)` returning revenue, miles, equipment costs, direct costs, allocated overhead, profit, RPM, CPM per truck
- `trailer_period_costs` — function `trailer_costs(org, from, to)` returning miles, maintenance + tire costs, maintenance CPM
- `receivables_aging`

Business formulas must match `PRODUCT_SPEC.md §3`; the TypeScript `calculations.ts` and SQL functions are tested against the same fixture data so they cannot drift.

## 5. Role access matrix (summary)
Since 0009b the database checks permissions, not roles (§2 "Roles and permissions"); this table shows what the
built-in roles get. Fleet Director and Fleet Manager: see PRODUCT_SPEC.md §1 and §4.1.

| Area | owner | admin | dispatcher | maintenance | accounting | viewer |
|---|---|---|---|---|---|---|
| Org settings, users | RW | RW (no billing) | – | – | – | – |
| Customers | RW | RW | RW | R | RW | R |
| Loads, stops | RW | RW | RW | R | R | R |
| Trucks, trailers | RW | RW | R (status RW); trucks of own drivers only | RW | R | R |
| Drivers, pay rules | RW | RW | R own drivers only (no pay) | R (no pay) | RW | – |
| Expenses | RW | RW | load-level RW | equipment RW | RW | R |
| Maintenance, tires | RW | RW | R | RW | R | R |
| Insurance policies | RW | RW | – | – | – | – |
| Invoices, payments | RW | RW | R | – | RW | R |
| Reports: company P&L | R | R | – | – | R | R |
| Audit logs | R | R | – | – | – | – |

## 6. Seed data (`supabase/seed.sql`)
Two organizations for isolation tests:
- **Lakeside Freight LLC** — 12 trucks, 18 trailers, 14 drivers, ~6 months of loads, expenses, work orders.
- **Prairie Haul Inc** — 3 trucks, 4 trailers, 3 drivers.
One user per role in Lakeside; one owner in Prairie Haul. Lakeside also has a second dispatcher and a team leader
(Team North): Priya has the Reed team on truck 105, the driver on 112 has no dispatcher, Luis has the rest.

## 7. Migration order
1. `0001_tenancy` — organizations, members, invitations, helper functions, audit trigger function ✅
2. `0002_member_directory` — `list_organization_members(org)`, `get_invitation_preview(token)` ✅
3. `0003_fleet` — trucks, trailers, odometer readings ✅
3b. `0003b_drivers` — drivers, pay rules, `org_today()` ✅
3c. `0003c_customers` — customers, contacts ✅
3d. `0003d_user_deletion` — users who have acted can be deleted (audit keeps their id) ✅
4. `0004_loads` — loads, stops, drivers, accessorials, events, `organization_counters` ✅ (+ `0004b_assign_load`, `0004c_driver_pay`, `0004d_driver_statements`, `0004e_per_mile_deductions` ✅)
4b. `0004b_assign_load` — `assign_load()` for the dispatch board ✅
5. `0005_expenses` — categories, expenses, fuel details, recurring costs
6. `0006_maintenance` — work orders, lines, PM, tires
7. `0007_invoicing` — invoices, lines, payments
8. `0008_documents_alerts` — documents, links, alerts, import jobs, storage policies
9. `0009_reporting` — views and functions
11a. `0011a_dispatch_teams` — dispatch teams, a driver's dispatcher, visibility per dispatcher ✅
11b. `0011b_leaders_manage_team` — team leaders take and release dispatchers ✅
11c. `0011c_load_event_dispatcher` — load history kind `dispatcher_change` ✅
11d. `0011d_load_dispatcher` — `loads.dispatcher_id`, load visibility per dispatcher, `set_load_dispatcher`, `assignment_candidates` ✅
14a. `0014a_issues` — issues on trucks and trailers, linked to work orders ✅
15a. `0015a_warranties` — warranties on trucks and trailers, warranty repairs on work orders ✅
16a. `0016a_mfa_owner_admin` — owners and admins need the authenticator code (aal2) for any permission ✅
17a. `0017a_insurances` — insurance policies, units on them, `insurance.view` / `insurance.edit` ✅
13b. `0013b_comments` — comments on drivers, trucks, trailers, loads ✅
13a. `0013a_driver_dq_documents` — driver document types psp, clearinghouse, road_test, employment_verification ✅
12b. `0012b_driver_tax_classification` — W-2 or 1099 ✅
12a. `0012a_driver_qualification` — driving type, endorsements, restrictions, MVR / PSP / Clearinghouse dates, hazmat / TWIC / passport expiry ✅
11e. `0011e_open_loads` — loads without a dispatcher are open to every dispatcher (`can_see_load` reads, `can_work_load` writes), `claim_load` ✅
