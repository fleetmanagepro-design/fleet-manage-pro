-- 0006b_pm_schedules
-- Maintenance, part 2: preventive maintenance (PRODUCT_SPEC.md §4.9, decisions of 11/30/2026).
--   * PM templates per company (editable): truck oil & filter, trailer brake & wheel-end, reefer service.
--     The annual DOT inspection is not a template: it is already tracked as a compliance date on the asset.
--   * Every truck / trailer / reefer trailer gets a schedule for each template that applies to it.
--   * Due dates are computed from the last service and the template's interval, never stored, so changing an
--     interval takes effect at once.
--   * Mileage-based PM uses an estimated meter: the latest known reading (meter reading or the odometer on a
--     closed work order, whichever is newer) plus the miles of loads delivered since. Reefer hours have no
--     estimate (loads don't run the reefer meter): the latest reading only.
--   * Closing a preventive work order linked to a schedule records the service on it.

create type public.pm_applies_to as enum ('truck', 'trailer', 'reefer');

create table public.pm_templates (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id),
  name text not null check (length(btrim(name)) between 1 and 80),
  applies_to public.pm_applies_to not null,
  interval_miles numeric(10,1) check (interval_miles > 0),
  interval_days int check (interval_days between 1 and 3650),
  interval_hours numeric(10,1) check (interval_hours > 0),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  constraint pm_templates_has_interval check (num_nonnulls(interval_miles, interval_days, interval_hours) > 0),
  -- hours are a reefer meter
  constraint pm_templates_hours_for_reefer check (interval_hours is null or applies_to = 'reefer')
);
create unique index pm_templates_name_uniq on public.pm_templates (organization_id, lower(btrim(name))) where archived_at is null;

create table public.pm_schedules (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  pm_template_id uuid not null,
  asset_type public.asset_type not null,
  truck_id uuid,
  trailer_id uuid,
  last_done_on date,
  last_done_miles numeric(10,1) check (last_done_miles >= 0),
  last_done_hours numeric(10,1) check (last_done_hours >= 0),
  last_work_order_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  foreign key (organization_id, pm_template_id) references public.pm_templates (organization_id, id),
  foreign key (organization_id, truck_id) references public.trucks (organization_id, id),
  foreign key (organization_id, trailer_id) references public.trailers (organization_id, id),
  foreign key (organization_id, last_work_order_id) references public.work_orders (organization_id, id),
  constraint pm_schedules_one_asset check (
    (asset_type = 'truck' and truck_id is not null and trailer_id is null)
    or (asset_type = 'trailer' and trailer_id is not null and truck_id is null)
  )
);
create unique index pm_schedules_uniq on public.pm_schedules (pm_template_id, coalesce(truck_id, trailer_id));
create index pm_schedules_truck_idx on public.pm_schedules (truck_id) where truck_id is not null;
create index pm_schedules_trailer_idx on public.pm_schedules (trailer_id) where trailer_id is not null;

create trigger pm_templates_set_updated_at before update on public.pm_templates
  for each row execute function public.set_updated_at();
create trigger pm_schedules_set_updated_at before update on public.pm_schedules
  for each row execute function public.set_updated_at();
create trigger audit_pm_templates after insert or update on public.pm_templates
  for each row execute function public.audit_trigger();
create trigger audit_pm_schedules after insert or update on public.pm_schedules
  for each row execute function public.audit_trigger();

-- A recorded service can't be in the future.
create or replace function public.pm_schedules_validate()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.last_done_on > public.org_today(new.organization_id) then
    raise exception 'A service can''t be recorded in the future' using errcode = 'P0001', hint = 'done_in_future';
  end if;
  if tg_op = 'UPDATE' and (new.pm_template_id <> old.pm_template_id or new.truck_id is distinct from old.truck_id
                           or new.trailer_id is distinct from old.trailer_id) then
    raise exception 'A PM schedule can''t move to another template or asset' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke execute on function public.pm_schedules_validate() from public, anon, authenticated;
create trigger pm_schedules_validate before insert or update on public.pm_schedules
  for each row execute function public.pm_schedules_validate();

-- ---------------------------------------------------------------------------
-- Default templates and one schedule per matching asset
-- ---------------------------------------------------------------------------

create or replace function public.create_default_pm_templates(p_org uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.pm_templates (organization_id, name, applies_to, interval_miles, interval_days, interval_hours)
  select p_org, t.name, t.applies_to::public.pm_applies_to, t.miles, t.days, t.hours
  from (values
    ('Oil & filter service', 'truck', 25000.0, 180, null::numeric),
    ('Brake & wheel-end service', 'trailer', 50000.0, 365, null::numeric),
    ('Reefer service', 'reefer', null::numeric, 365, 1500.0)
  ) as t(name, applies_to, miles, days, hours)
  where not exists (select 1 from public.pm_templates x where x.organization_id = p_org);
$$;
revoke execute on function public.create_default_pm_templates(uuid) from public, anon, authenticated;

-- Every active (not archived, not sold) asset has a schedule for each template that applies to it.
create or replace function public.ensure_pm_schedules(p_org uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.pm_schedules (organization_id, pm_template_id, asset_type, truck_id)
  select p_org, t.id, 'truck', a.id
  from public.pm_templates t
  join public.trucks a on a.organization_id = t.organization_id and a.archived_at is null and a.status <> 'sold'
  where t.organization_id = p_org and t.applies_to = 'truck' and t.archived_at is null
  on conflict do nothing;

  insert into public.pm_schedules (organization_id, pm_template_id, asset_type, trailer_id)
  select p_org, t.id, 'trailer', a.id
  from public.pm_templates t
  join public.trailers a on a.organization_id = t.organization_id and a.archived_at is null and a.status <> 'sold'
    and (t.applies_to = 'trailer' or (t.applies_to = 'reefer' and a.trailer_type = 'reefer'))
  where t.organization_id = p_org and t.applies_to in ('trailer', 'reefer') and t.archived_at is null
  on conflict do nothing;
$$;
revoke execute on function public.ensure_pm_schedules(uuid) from public, anon, authenticated;

create or replace function public.pm_on_organization_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.create_default_pm_templates(new.id);
  return new;
end;
$$;
revoke execute on function public.pm_on_organization_insert() from public, anon, authenticated;
create trigger organizations_create_pm_templates after insert on public.organizations
  for each row execute function public.pm_on_organization_insert();

create or replace function public.pm_on_change_ensure_schedules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.ensure_pm_schedules(new.organization_id);
  return new;
end;
$$;
revoke execute on function public.pm_on_change_ensure_schedules() from public, anon, authenticated;
create trigger trucks_ensure_pm_schedules after insert on public.trucks
  for each row execute function public.pm_on_change_ensure_schedules();
create trigger trailers_ensure_pm_schedules after insert or update of trailer_type on public.trailers
  for each row execute function public.pm_on_change_ensure_schedules();
create trigger pm_templates_ensure_schedules after insert or update of archived_at on public.pm_templates
  for each row execute function public.pm_on_change_ensure_schedules();

select public.create_default_pm_templates(id) from public.organizations;
select public.ensure_pm_schedules(id) from public.organizations;

-- ---------------------------------------------------------------------------
-- Estimated meter (decision of 11/30/2026)
-- ---------------------------------------------------------------------------

-- Latest known miles of a truck (odometer) or trailer (hubodometer): the newest of the last meter reading and the
-- odometer of the last closed work order, plus loaded + empty miles of the loads delivered after that day.
-- Null when nothing is known yet.
create or replace function public.asset_meter_estimate(p_org uuid, p_kind public.asset_type, p_asset uuid)
returns table (estimated_miles numeric, base_miles numeric, base_on date, miles_since numeric)
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_reading numeric;
  v_reading_on date;
  v_wo numeric;
  v_wo_on date;
  v_since numeric;
begin
  if not public.has_permission(p_org, 'maintenance.view') then
    return;
  end if;

  select r.reading, r.read_on into v_reading, v_reading_on
  from public.odometer_readings r
  where r.organization_id = p_org
    and ((p_kind = 'truck' and r.truck_id = p_asset and r.reading_type = 'odometer')
      or (p_kind = 'trailer' and r.trailer_id = p_asset and r.reading_type = 'hubodometer'))
  order by r.read_on desc, r.created_at desc limit 1;

  select w.odometer_at_service, w.closed_on into v_wo, v_wo_on
  from public.work_orders w
  where w.organization_id = p_org and w.status = 'closed' and w.odometer_at_service is not null
    and ((p_kind = 'truck' and w.truck_id = p_asset) or (p_kind = 'trailer' and w.trailer_id = p_asset))
  order by w.closed_on desc, w.updated_at desc limit 1;

  if v_wo is not null and (v_reading_on is null or v_wo_on > v_reading_on) then
    v_reading := v_wo;
    v_reading_on := v_wo_on;
  end if;
  if v_reading is null then
    return;
  end if;

  select coalesce(sum(coalesce(l.loaded_miles, 0) + l.deadhead_miles), 0) into v_since
  from public.loads l
  where l.organization_id = p_org and l.delivered_at is not null
    and (l.delivered_at at time zone (select timezone from public.organizations where id = p_org))::date > v_reading_on
    and ((p_kind = 'truck' and l.truck_id = p_asset) or (p_kind = 'trailer' and l.trailer_id = p_asset));

  return query select v_reading + v_since, v_reading, v_reading_on, v_since;
end;
$$;
revoke execute on function public.asset_meter_estimate(uuid, public.asset_type, uuid) from public, anon;
grant execute on function public.asset_meter_estimate(uuid, public.asset_type, uuid) to authenticated;

-- The estimate for every active truck and trailer of a company, in one call (PM screens).
create or replace function public.org_meter_estimates(p_org uuid)
returns table (asset_type public.asset_type, asset_id uuid, estimated_miles numeric, base_miles numeric, base_on date, miles_since numeric)
language sql stable security definer
set search_path = ''
as $$
  select 'truck'::public.asset_type, t.id, e.estimated_miles, e.base_miles, e.base_on, e.miles_since
  from public.trucks t, lateral public.asset_meter_estimate(p_org, 'truck', t.id) e
  where t.organization_id = p_org and t.archived_at is null
  union all
  select 'trailer'::public.asset_type, t.id, e.estimated_miles, e.base_miles, e.base_on, e.miles_since
  from public.trailers t, lateral public.asset_meter_estimate(p_org, 'trailer', t.id) e
  where t.organization_id = p_org and t.archived_at is null;
$$;
revoke execute on function public.org_meter_estimates(uuid) from public, anon;
grant execute on function public.org_meter_estimates(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Work orders: link a preventive work order to the schedule it services
-- ---------------------------------------------------------------------------

alter table public.work_orders add column pm_schedule_id uuid;
alter table public.work_orders
  add foreign key (organization_id, pm_schedule_id) references public.pm_schedules (organization_id, id);
grant update (pm_schedule_id) on public.work_orders to authenticated;

create or replace function public.work_orders_pm_link_validate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.pm_schedule_id is null then
    return new;
  end if;
  if new.wo_type <> 'preventive' then
    raise exception 'Only a preventive work order services a PM schedule' using errcode = 'P0001', hint = 'pm_needs_preventive';
  end if;
  if not exists (
    select 1 from public.pm_schedules s
    where s.id = new.pm_schedule_id and s.truck_id is not distinct from new.truck_id
      and s.trailer_id is not distinct from new.trailer_id
  ) then
    raise exception 'That PM service belongs to another truck or trailer' using errcode = 'P0001', hint = 'pm_other_asset';
  end if;
  return new;
end;
$$;
revoke execute on function public.work_orders_pm_link_validate() from public, anon, authenticated;
create trigger work_orders_pm_link_validate before insert or update of pm_schedule_id, wo_type on public.work_orders
  for each row execute function public.work_orders_pm_link_validate();

-- Closing records the service: date, miles (odometer at service, else the estimate) and reefer hours.
create or replace function public.work_orders_record_pm()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_miles numeric := new.odometer_at_service;
  v_hours numeric;
begin
  if new.pm_schedule_id is null or new.status <> 'closed' or old.status = 'closed' then
    return new;
  end if;
  if v_miles is null then
    select e.estimated_miles into v_miles
    from public.asset_meter_estimate(new.organization_id, new.asset_type::public.asset_type, coalesce(new.truck_id, new.trailer_id)) e;
  end if;
  if new.asset_type = 'trailer' then
    select reefer_hours into v_hours from public.trailers where id = new.trailer_id;
  end if;
  update public.pm_schedules
  set last_done_on = new.closed_on, last_done_miles = v_miles, last_done_hours = coalesce(v_hours, last_done_hours),
      last_work_order_id = new.id
  where id = new.pm_schedule_id
    and (last_done_on is null or last_done_on <= new.closed_on);
  return new;
end;
$$;
revoke execute on function public.work_orders_record_pm() from public, anon, authenticated;
create trigger work_orders_record_pm after update of status on public.work_orders
  for each row execute function public.work_orders_record_pm();

-- ---------------------------------------------------------------------------
-- RLS and privileges
-- ---------------------------------------------------------------------------

alter table public.pm_templates enable row level security;
alter table public.pm_schedules enable row level security;

create policy "maintenance readers" on public.pm_templates
  for select to authenticated using (public.has_permission(organization_id, 'maintenance.view'));
create policy "maintenance editors insert" on public.pm_templates
  for insert to authenticated with check (public.has_permission(organization_id, 'maintenance.edit'));
create policy "maintenance editors update" on public.pm_templates
  for update to authenticated
  using (public.has_permission(organization_id, 'maintenance.edit'))
  with check (public.has_permission(organization_id, 'maintenance.edit'));

create policy "maintenance readers" on public.pm_schedules
  for select to authenticated using (public.has_permission(organization_id, 'maintenance.view'));
create policy "maintenance editors record service" on public.pm_schedules
  for update to authenticated
  using (public.has_permission(organization_id, 'maintenance.edit'))
  with check (public.has_permission(organization_id, 'maintenance.edit'));

revoke all on public.pm_templates, public.pm_schedules from anon;
revoke update, delete, truncate on public.pm_templates from authenticated;
grant update (name, interval_miles, interval_days, interval_hours, archived_at) on public.pm_templates to authenticated;
revoke insert, update, delete, truncate on public.pm_schedules from authenticated;
grant update (last_done_on, last_done_miles, last_done_hours) on public.pm_schedules to authenticated;
