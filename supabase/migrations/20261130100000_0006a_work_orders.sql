-- 0006a_work_orders
-- Maintenance, part 1 (owner's decisions of 11/30/2026, PRODUCT_SPEC.md §4.9):
--   * Work orders on a truck or trailer, with part / labor / fee lines; numbered automatically.
--   * Service vendors come from a list; a missing one is added on the spot from the work order form.
--   * Opening a work order puts the asset "In shop"; closing or voiding the last open one puts it back to
--     "Active". Sold and out-of-service assets are left alone.
--   * No parts inventory (this is not a shop system).
--   * Until expenses exist (Task 5), a work order's cost lives on the work order itself.
--   * Work orders are never deleted: void with a reason. Closed and voided work orders are read-only.

-- ---------------------------------------------------------------------------
-- Permissions: see and edit maintenance (role matrix, DATABASE_SCHEMA.md §5)
-- ---------------------------------------------------------------------------

insert into public.permissions (key, area, label, description, sort_order, requires) values
  ('maintenance.view', 'Maintenance', 'View work orders and maintenance costs', null, 55, '{fleet.view}'),
  ('maintenance.edit', 'Maintenance', 'Open, edit, close and void work orders', 'Includes adding service vendors.', 56, '{maintenance.view}');

create or replace function public.system_role_permissions(p_role public.org_role)
returns text[]
language sql immutable
set search_path = ''
as $$
  select case p_role
    when 'owner' then '{}'::text[]
    when 'admin' then array['members.manage', 'company.manage', 'loads.view', 'loads.edit', 'loads.override',
      'customers.view', 'customers.edit', 'fleet.view', 'fleet.edit', 'fleet.status', 'fleet.sell',
      'fleet.correct_readings', 'maintenance.view', 'maintenance.edit', 'drivers.view', 'drivers.edit',
      'pay.view', 'pay.edit', 'pay.finalize', 'documents.add', 'documents.remove', 'dashboard.pay']
    when 'fleet_director' then array['members.manage', 'loads.view', 'loads.edit', 'loads.override',
      'customers.view', 'customers.edit', 'fleet.view', 'fleet.edit', 'fleet.status', 'maintenance.view',
      'maintenance.edit', 'drivers.view', 'drivers.edit', 'pay.view', 'pay.edit', 'pay.finalize', 'documents.add',
      'documents.remove', 'dashboard.pay']
    when 'fleet_manager' then array['loads.view', 'loads.edit', 'customers.view', 'fleet.view', 'fleet.edit',
      'fleet.status', 'maintenance.view', 'maintenance.edit', 'drivers.view', 'drivers.edit', 'documents.add']
    when 'dispatcher' then array['loads.view', 'loads.edit', 'customers.view', 'customers.edit', 'fleet.view',
      'fleet.status', 'maintenance.view', 'drivers.view', 'documents.add']
    when 'maintenance' then array['loads.view', 'customers.view', 'fleet.view', 'fleet.edit', 'fleet.status',
      'maintenance.view', 'maintenance.edit', 'drivers.view', 'documents.add']
    when 'accounting' then array['loads.view', 'customers.view', 'customers.edit', 'fleet.view', 'maintenance.view',
      'drivers.view', 'drivers.edit', 'pay.view', 'pay.edit', 'pay.finalize', 'documents.add', 'dashboard.pay']
    when 'viewer' then array['loads.view', 'customers.view', 'fleet.view', 'maintenance.view']
  end;
$$;

-- Existing built-in roles get the new permissions (on top of any edits the company made).
update public.org_roles set permissions = permissions || array['maintenance.view']
where system_key in ('admin', 'fleet_director', 'fleet_manager', 'dispatcher', 'maintenance', 'accounting', 'viewer')
  and 'fleet.view' = any (permissions);
update public.org_roles set permissions = permissions || array['maintenance.edit']
where system_key in ('admin', 'fleet_director', 'fleet_manager', 'maintenance')
  and 'maintenance.view' = any (permissions);

-- ---------------------------------------------------------------------------
-- Vendors (repair shops, tire shops, mobile mechanics)
-- ---------------------------------------------------------------------------

create table public.vendors (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id),
  name text not null check (length(btrim(name)) between 1 and 120),
  phone text check (length(phone) <= 40),
  email text check (email is null or email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  city text check (length(city) <= 80),
  state char(2) check (state ~ '^[A-Z]{2}$'),
  notes text check (length(notes) <= 1000),
  archived_at timestamptz,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id)
);
create unique index vendors_name_uniq on public.vendors (organization_id, lower(btrim(name)));

create trigger vendors_set_updated_at before update on public.vendors
  for each row execute function public.set_updated_at();
create trigger audit_vendors after insert or update on public.vendors
  for each row execute function public.audit_trigger();

-- ---------------------------------------------------------------------------
-- Work orders and their lines
-- ---------------------------------------------------------------------------

create type public.work_order_type as enum ('repair', 'preventive', 'inspection', 'breakdown', 'tire');
create type public.work_order_status as enum ('open', 'closed', 'voided');
create type public.work_order_line_type as enum ('part', 'labor', 'fee');

create table public.work_orders (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id),
  work_order_number text not null,
  asset_type text not null check (asset_type in ('truck', 'trailer')),
  truck_id uuid,
  trailer_id uuid,
  wo_type public.work_order_type not null,
  status public.work_order_status not null default 'open',
  opened_on date not null,
  closed_on date,
  -- odometer (trucks) or hubodometer (trailers) at the service, miles
  odometer_at_service numeric(10,1) check (odometer_at_service >= 0),
  vendor_id uuid,
  in_house boolean not null default false,
  downtime_days numeric(5,1) check (downtime_days >= 0),
  description text not null check (length(btrim(description)) between 1 and 2000),
  notes text check (length(notes) <= 2000),
  voided_at timestamptz,
  voided_by uuid,
  void_reason text check (length(btrim(void_reason)) between 1 and 500),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, work_order_number),
  foreign key (organization_id, truck_id) references public.trucks (organization_id, id),
  foreign key (organization_id, trailer_id) references public.trailers (organization_id, id),
  foreign key (organization_id, vendor_id) references public.vendors (organization_id, id),
  constraint work_orders_one_asset check (
    (asset_type = 'truck' and truck_id is not null and trailer_id is null)
    or (asset_type = 'trailer' and trailer_id is not null and truck_id is null)
  ),
  constraint work_orders_vendor_or_in_house check (not (in_house and vendor_id is not null)),
  -- open: no closing date; closed: has one; voided keeps the closing date it had, if any
  constraint work_orders_closed check ((status <> 'closed' or closed_on is not null) and (status <> 'open' or closed_on is null)),
  constraint work_orders_closed_after_open check (closed_on is null or closed_on >= opened_on),
  constraint work_orders_voided check ((status = 'voided') = (voided_at is not null and void_reason is not null))
);
create index work_orders_org_status_idx on public.work_orders (organization_id, status, opened_on desc);
create index work_orders_truck_idx on public.work_orders (truck_id) where truck_id is not null;
create index work_orders_trailer_idx on public.work_orders (trailer_id) where trailer_id is not null;
create index work_orders_vendor_idx on public.work_orders (vendor_id) where vendor_id is not null;

create table public.work_order_lines (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  work_order_id uuid not null,
  line_type public.work_order_line_type not null,
  description text not null check (length(btrim(description)) between 1 and 300),
  quantity numeric(10,2) not null check (quantity > 0),
  unit_cost_cents bigint not null check (unit_cost_cents >= 0),
  -- rounded half away from zero, like calculations.ts lineTotalCents()
  total_cents bigint generated always as (round(quantity * unit_cost_cents)::bigint) stored,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id)
);
create index work_order_lines_wo_idx on public.work_order_lines (work_order_id);

-- Next number per organization (shared counter table from 0004).
create or replace function public.next_work_order_number(p_org uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_next bigint;
begin
  insert into public.organization_counters (organization_id, name, next_value)
  values (p_org, 'work_order_number', 1002)
  on conflict (organization_id, name) do update set next_value = public.organization_counters.next_value + 1
  returning next_value - 1 into v_next;
  return 'WO-' || v_next;
end;
$$;
revoke execute on function public.next_work_order_number(uuid) from public, anon, authenticated;

create or replace function public.work_orders_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.work_order_number := public.next_work_order_number(new.organization_id);
  new.status := 'open';
  new.closed_on := null;
  new.voided_at := null;
  new.voided_by := null;
  new.void_reason := null;
  return new;
end;
$$;
revoke execute on function public.work_orders_before_insert() from public, anon, authenticated;
create trigger work_orders_before_insert before insert on public.work_orders
  for each row execute function public.work_orders_before_insert();

-- Closed and voided work orders are read-only; the number and the asset never change.
create or replace function public.work_orders_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.work_order_number <> old.work_order_number or new.asset_type <> old.asset_type
     or new.truck_id is distinct from old.truck_id or new.trailer_id is distinct from old.trailer_id
     or new.organization_id <> old.organization_id then
    raise exception 'The number and the truck or trailer of a work order can''t be changed'
      using errcode = 'P0001', hint = 'work_order_locked';
  end if;
  if old.status <> 'open' and new.status <> 'voided' then
    raise exception 'A % work order can''t be changed', old.status using errcode = 'P0001', hint = 'work_order_locked';
  end if;
  if old.status = 'voided' then
    raise exception 'A voided work order can''t be changed' using errcode = 'P0001', hint = 'work_order_locked';
  end if;
  return new;
end;
$$;
revoke execute on function public.work_orders_guard() from public, anon, authenticated;
create trigger work_orders_guard before update on public.work_orders
  for each row execute function public.work_orders_guard();
create trigger work_orders_set_updated_at before update on public.work_orders
  for each row execute function public.set_updated_at();

-- The asset is "In shop" while it has an open work order (decision of 11/30/2026).
create or replace function public.work_orders_asset_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'open' and (tg_op = 'INSERT' or old.status <> 'open') then
    if new.asset_type = 'truck' then
      update public.trucks set status = 'in_shop' where id = new.truck_id and status = 'active';
    else
      update public.trailers set status = 'in_shop' where id = new.trailer_id and status = 'active';
    end if;
  elsif tg_op = 'UPDATE' and old.status = 'open' and new.status <> 'open' then
    if not exists (
      select 1 from public.work_orders w
      where w.status = 'open' and w.id <> new.id
        and w.truck_id is not distinct from new.truck_id and w.trailer_id is not distinct from new.trailer_id
    ) then
      if new.asset_type = 'truck' then
        update public.trucks set status = 'active' where id = new.truck_id and status = 'in_shop';
      else
        update public.trailers set status = 'active' where id = new.trailer_id and status = 'in_shop';
      end if;
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function public.work_orders_asset_status() from public, anon, authenticated;
create trigger work_orders_asset_status after insert or update of status on public.work_orders
  for each row execute function public.work_orders_asset_status();

create trigger audit_work_orders after insert or update on public.work_orders
  for each row execute function public.audit_trigger();
create trigger audit_work_order_lines after insert or update or delete on public.work_order_lines
  for each row execute function public.audit_trigger();

-- Lines change only while their work order is open.
create or replace function public.can_edit_work_order(p_work_order uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.work_orders w
    where w.id = p_work_order and w.status = 'open'
      and public.has_permission(w.organization_id, 'maintenance.edit')
  );
$$;
revoke execute on function public.can_edit_work_order(uuid) from public, anon;
grant execute on function public.can_edit_work_order(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Close and void (the only way to change a work order's status)
-- ---------------------------------------------------------------------------

create or replace function public.close_work_order(
  p_work_order uuid,
  p_closed_on date,
  p_odometer numeric default null,
  p_downtime_days numeric default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_wo public.work_orders;
begin
  select * into v_wo from public.work_orders where id = p_work_order for update;
  if v_wo.id is null or not public.has_permission(v_wo.organization_id, 'maintenance.edit') then
    raise exception 'Work order not found' using errcode = '42501';
  end if;
  if v_wo.status <> 'open' then
    raise exception 'Only an open work order can be closed' using errcode = 'P0001', hint = 'work_order_locked';
  end if;
  if p_closed_on is null or p_closed_on < v_wo.opened_on then
    raise exception 'The closing date can''t be before the opening date' using errcode = 'P0001', hint = 'closed_before_opened';
  end if;
  if p_closed_on > public.org_today(v_wo.organization_id) then
    raise exception 'The closing date can''t be in the future' using errcode = 'P0001', hint = 'closed_in_future';
  end if;
  update public.work_orders set
    status = 'closed',
    closed_on = p_closed_on,
    odometer_at_service = coalesce(p_odometer, odometer_at_service),
    downtime_days = coalesce(p_downtime_days, downtime_days, (p_closed_on - opened_on)::numeric)
  where id = p_work_order;
end;
$$;

create or replace function public.void_work_order(p_work_order uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_wo public.work_orders;
begin
  select * into v_wo from public.work_orders where id = p_work_order for update;
  if v_wo.id is null or not public.has_permission(v_wo.organization_id, 'maintenance.edit') then
    raise exception 'Work order not found' using errcode = '42501';
  end if;
  if v_wo.status = 'voided' then
    raise exception 'This work order is already void' using errcode = 'P0001', hint = 'work_order_locked';
  end if;
  if length(btrim(coalesce(p_reason, ''))) = 0 then
    raise exception 'A reason is required' using errcode = 'P0001', hint = 'reason_required';
  end if;
  update public.work_orders
  set status = 'voided', voided_at = now(), voided_by = auth.uid(), void_reason = btrim(p_reason)
  where id = p_work_order;
end;
$$;

revoke execute on function public.close_work_order(uuid, date, numeric, numeric), public.void_work_order(uuid, text)
  from public, anon;
grant execute on function public.close_work_order(uuid, date, numeric, numeric), public.void_work_order(uuid, text)
  to authenticated;

-- ---------------------------------------------------------------------------
-- RLS and privileges
-- ---------------------------------------------------------------------------

alter table public.vendors enable row level security;
alter table public.work_orders enable row level security;
alter table public.work_order_lines enable row level security;

create policy "maintenance readers" on public.vendors
  for select to authenticated using (public.has_permission(organization_id, 'maintenance.view'));
create policy "maintenance editors insert" on public.vendors
  for insert to authenticated with check (public.has_permission(organization_id, 'maintenance.edit'));
create policy "maintenance editors update" on public.vendors
  for update to authenticated
  using (public.has_permission(organization_id, 'maintenance.edit'))
  with check (public.has_permission(organization_id, 'maintenance.edit'));

create policy "maintenance readers" on public.work_orders
  for select to authenticated using (public.has_permission(organization_id, 'maintenance.view'));
create policy "maintenance editors insert" on public.work_orders
  for insert to authenticated with check (public.has_permission(organization_id, 'maintenance.edit'));
create policy "maintenance editors update open" on public.work_orders
  for update to authenticated
  using (status = 'open' and public.has_permission(organization_id, 'maintenance.edit'))
  with check (status = 'open' and public.has_permission(organization_id, 'maintenance.edit'));

create policy "maintenance readers" on public.work_order_lines
  for select to authenticated using (public.has_permission(organization_id, 'maintenance.view'));
create policy "editors while open" on public.work_order_lines
  for all to authenticated
  using (public.can_edit_work_order(work_order_id))
  with check (public.can_edit_work_order(work_order_id));

revoke all on public.vendors, public.work_orders, public.work_order_lines from anon;
revoke update, delete, truncate on public.vendors from authenticated;
grant update (name, phone, email, city, state, notes, archived_at) on public.vendors to authenticated;
revoke update, delete, truncate on public.work_orders from authenticated;
grant update (wo_type, opened_on, odometer_at_service, vendor_id, in_house, downtime_days, description, notes)
  on public.work_orders to authenticated;
revoke update, truncate on public.work_order_lines from authenticated;

-- ---------------------------------------------------------------------------
-- Documents on work orders (invoice from the shop, photos of the damage)
-- ---------------------------------------------------------------------------

alter table public.documents add column work_order_id uuid;
alter table public.documents add foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id);
create index documents_work_order_idx on public.documents (work_order_id) where work_order_id is not null;

alter table public.documents drop constraint documents_entity_type_check;
alter table public.documents add constraint documents_entity_type_check
  check (entity_type in ('driver', 'truck', 'trailer', 'work_order'));
alter table public.documents drop constraint documents_one_entity;
alter table public.documents add constraint documents_one_entity check (
  (entity_type = 'driver' and driver_id is not null and truck_id is null and trailer_id is null and work_order_id is null)
  or (entity_type = 'truck' and truck_id is not null and driver_id is null and trailer_id is null and work_order_id is null)
  or (entity_type = 'trailer' and trailer_id is not null and driver_id is null and truck_id is null and work_order_id is null)
  or (entity_type = 'work_order' and work_order_id is not null and driver_id is null and truck_id is null and trailer_id is null)
);
alter table public.documents drop constraint documents_type;
alter table public.documents add constraint documents_type check (
  (entity_type = 'driver' and doc_type in ('cdl', 'medical_card', 'mvr', 'drug_test', 'application', 'other'))
  or (entity_type = 'truck' and doc_type in ('registration', 'insurance', 'annual_inspection', 'lease_title', 'permits', 'other'))
  or (entity_type = 'trailer' and doc_type in ('registration', 'annual_inspection', 'lease_title', 'other'))
  or (entity_type = 'work_order' and doc_type in ('invoice', 'estimate', 'photo', 'other'))
);

create or replace function public.can_view_documents(p_org uuid, p_entity text)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select case p_entity
    when 'driver' then public.has_permission(p_org, 'drivers.view')
    when 'truck' then public.has_permission(p_org, 'fleet.view')
    when 'trailer' then public.has_permission(p_org, 'fleet.view')
    when 'work_order' then public.has_permission(p_org, 'maintenance.view')
    else false
  end;
$$;
