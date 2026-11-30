-- 0006c_tires
-- Maintenance, part 3: tires (PRODUCT_SPEC.md §4.9, decisions of 11/30/2026).
--   * A tire is a record: brand, model, size, DOT code, purchase date and cost, status
--     (in service / spare / retread / scrapped) and, in service, its truck or trailer and position.
--   * Positions: dual tires by default (truck: steer left/right + 2 drive axles × 4; trailer: 2 axles × 4).
--     An asset marked "wide single" has one tire per side on its drive / trailer axles.
--   * Everything that happens to a tire is an event (mounted, removed, rotated, tread check, repaired, sent to
--     retread, scrapped) with date, miles and position, so the history shows every asset and position it was on.
--   * Tires and their events are written only through the functions below.

alter table public.trucks add column wide_single boolean not null default false;
alter table public.trailers add column wide_single boolean not null default false;
grant update (wide_single) on public.trucks, public.trailers to authenticated;

-- Valid positions of an asset, in display order.
create or replace function public.tire_positions(p_kind public.asset_type, p_wide_single boolean)
returns text[]
language sql immutable
set search_path = ''
as $$
  select case
    when p_kind = 'truck' and not p_wide_single then
      array['STEER-L', 'STEER-R', 'D1-LO', 'D1-LI', 'D1-RI', 'D1-RO', 'D2-LO', 'D2-LI', 'D2-RI', 'D2-RO']
    when p_kind = 'truck' then array['STEER-L', 'STEER-R', 'D1-L', 'D1-R', 'D2-L', 'D2-R']
    when not p_wide_single then array['T1-LO', 'T1-LI', 'T1-RI', 'T1-RO', 'T2-LO', 'T2-LI', 'T2-RI', 'T2-RO']
    else array['T1-L', 'T1-R', 'T2-L', 'T2-R']
  end;
$$;
grant execute on function public.tire_positions(public.asset_type, boolean) to authenticated;

create type public.tire_status as enum ('in_service', 'spare', 'retread', 'scrapped');
create type public.tire_event_type as enum ('purchased', 'mounted', 'removed', 'rotated', 'tread_check', 'repaired', 'retreaded', 'scrapped');

create table public.tires (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id),
  brand text not null check (length(btrim(brand)) between 1 and 60),
  model text check (length(model) <= 60),
  size text not null check (length(btrim(size)) between 1 and 30),
  dot_code text check (length(dot_code) <= 20),
  purchased_on date,
  cost_cents bigint not null default 0 check (cost_cents >= 0),
  vendor_id uuid,
  status public.tire_status not null default 'spare',
  asset_type public.asset_type,
  truck_id uuid,
  trailer_id uuid,
  position text,
  tread_32nds int check (tread_32nds between 0 and 40),
  notes text check (length(notes) <= 1000),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  foreign key (organization_id, vendor_id) references public.vendors (organization_id, id),
  foreign key (organization_id, truck_id) references public.trucks (organization_id, id),
  foreign key (organization_id, trailer_id) references public.trailers (organization_id, id),
  -- in service ⇔ on exactly one asset at a position
  constraint tires_mounted check (
    (status = 'in_service' and position is not null and (
      (asset_type = 'truck' and truck_id is not null and trailer_id is null)
      or (asset_type = 'trailer' and trailer_id is not null and truck_id is null)))
    or (status <> 'in_service' and asset_type is null and truck_id is null and trailer_id is null and position is null)
  )
);
create unique index tires_truck_position_uniq on public.tires (truck_id, position) where truck_id is not null;
create unique index tires_trailer_position_uniq on public.tires (trailer_id, position) where trailer_id is not null;
create index tires_org_status_idx on public.tires (organization_id, status);

create table public.tire_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  tire_id uuid not null,
  event_type public.tire_event_type not null,
  event_on date not null,
  asset_type public.asset_type,
  truck_id uuid,
  trailer_id uuid,
  position text,
  from_position text,
  -- odometer (trucks) / hubodometer (trailers) at the event, when known
  miles numeric(10,1) check (miles >= 0),
  tread_32nds int check (tread_32nds between 0 and 40),
  cost_cents bigint check (cost_cents >= 0),
  work_order_id uuid,
  note text check (length(note) <= 500),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  foreign key (organization_id, tire_id) references public.tires (organization_id, id),
  foreign key (organization_id, truck_id) references public.trucks (organization_id, id),
  foreign key (organization_id, trailer_id) references public.trailers (organization_id, id),
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id)
);
create index tire_events_tire_idx on public.tire_events (tire_id, event_on, created_at);
create index tire_events_truck_idx on public.tire_events (truck_id) where truck_id is not null;
create index tire_events_trailer_idx on public.tire_events (trailer_id) where trailer_id is not null;

create trigger tires_set_updated_at before update on public.tires
  for each row execute function public.set_updated_at();
create trigger audit_tires after insert or update on public.tires
  for each row execute function public.audit_trigger();
create trigger audit_tire_events after insert on public.tire_events
  for each row execute function public.audit_trigger();

-- An asset can't switch dual / wide single while tires sit on positions it would no longer have.
create or replace function public.assets_wide_single_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.wide_single is distinct from old.wide_single and exists (
    select 1 from public.tires t
    where t.status = 'in_service'
      and (case when tg_table_name = 'trucks' then t.truck_id else t.trailer_id end) = new.id
      and not (t.position = any (public.tire_positions(
        (case when tg_table_name = 'trucks' then 'truck' else 'trailer' end)::public.asset_type, new.wide_single)))
  ) then
    raise exception 'Take the tires off the positions that change first' using errcode = 'P0001', hint = 'tires_on_positions';
  end if;
  return new;
end;
$$;
revoke execute on function public.assets_wide_single_guard() from public, anon, authenticated;
create trigger trucks_wide_single_guard before update of wide_single on public.trucks
  for each row execute function public.assets_wide_single_guard();
create trigger trailers_wide_single_guard before update of wide_single on public.trailers
  for each row execute function public.assets_wide_single_guard();

-- ---------------------------------------------------------------------------
-- Functions: the only way to add tires and record what happens to them
-- ---------------------------------------------------------------------------

-- Shared checks: the caller edits maintenance, the tire is theirs; returns the locked tire.
create or replace function public.tire_for_change(p_tire uuid)
returns public.tires
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_t public.tires;
begin
  select * into v_t from public.tires where id = p_tire for update;
  if v_t.id is null or not public.has_permission(v_t.organization_id, 'maintenance.edit') then
    raise exception 'Tire not found' using errcode = '42501';
  end if;
  return v_t;
end;
$$;
revoke execute on function public.tire_for_change(uuid) from public, anon, authenticated;

create or replace function public.tire_check_date(p_org uuid, p_on date)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if p_on is null or p_on > public.org_today(p_org) then
    raise exception 'The date can''t be in the future' using errcode = 'P0001', hint = 'date_in_future';
  end if;
end;
$$;
revoke execute on function public.tire_check_date(uuid, date) from public, anon, authenticated;

create or replace function public.add_tire(
  p_org uuid, p_brand text, p_size text, p_model text default null, p_dot_code text default null,
  p_purchased_on date default null, p_cost_cents bigint default 0, p_vendor uuid default null,
  p_tread_32nds int default null, p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not public.has_permission(p_org, 'maintenance.edit') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if p_purchased_on is not null then
    perform public.tire_check_date(p_org, p_purchased_on);
  end if;
  insert into public.tires (organization_id, brand, model, size, dot_code, purchased_on, cost_cents, vendor_id, tread_32nds, notes)
  values (p_org, btrim(p_brand), nullif(btrim(coalesce(p_model, '')), ''), upper(btrim(p_size)),
          nullif(upper(btrim(coalesce(p_dot_code, ''))), ''), p_purchased_on, coalesce(p_cost_cents, 0), p_vendor,
          p_tread_32nds, nullif(btrim(coalesce(p_notes, '')), ''))
  returning id into v_id;
  insert into public.tire_events (organization_id, tire_id, event_type, event_on, tread_32nds, cost_cents)
  values (p_org, v_id, 'purchased', coalesce(p_purchased_on, public.org_today(p_org)), p_tread_32nds, coalesce(p_cost_cents, 0));
  return v_id;
end;
$$;

-- Mount a spare on a free position (a tire sent to retread is recorded back first and becomes a spare).
create or replace function public.mount_tire(p_tire uuid, p_kind public.asset_type, p_asset uuid, p_position text, p_on date, p_miles numeric default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_t public.tires := public.tire_for_change(p_tire);
  v_wide boolean;
  v_status public.asset_status;
begin
  perform public.tire_check_date(v_t.organization_id, p_on);
  if v_t.status <> 'spare' then
    raise exception 'Only a spare tire can be mounted (a retread comes back first)' using errcode = 'P0001', hint = 'tire_not_available';
  end if;
  if p_kind = 'truck' then
    select wide_single, status into v_wide, v_status from public.trucks where id = p_asset and organization_id = v_t.organization_id and archived_at is null;
  else
    select wide_single, status into v_wide, v_status from public.trailers where id = p_asset and organization_id = v_t.organization_id and archived_at is null;
  end if;
  if v_wide is null or v_status = 'sold' then
    raise exception 'Truck or trailer not found' using errcode = '42501';
  end if;
  if not (p_position = any (public.tire_positions(p_kind, v_wide))) then
    raise exception 'Not a tire position on this %', p_kind using errcode = 'P0001', hint = 'bad_position';
  end if;
  if exists (select 1 from public.tires where status = 'in_service' and position = p_position
             and (case when p_kind = 'truck' then truck_id else trailer_id end) = p_asset) then
    raise exception 'Another tire is on that position' using errcode = 'P0001', hint = 'position_taken';
  end if;
  update public.tires set status = 'in_service', asset_type = p_kind,
    truck_id = case when p_kind = 'truck' then p_asset end, trailer_id = case when p_kind = 'trailer' then p_asset end,
    position = p_position
  where id = p_tire;
  insert into public.tire_events (organization_id, tire_id, event_type, event_on, asset_type, truck_id, trailer_id, position, miles)
  values (v_t.organization_id, p_tire, 'mounted', p_on, p_kind,
          case when p_kind = 'truck' then p_asset end, case when p_kind = 'trailer' then p_asset end, p_position, p_miles);
end;
$$;

-- Take a tire off: keep it as a spare, send it to retread, or scrap it.
create or replace function public.remove_tire(p_tire uuid, p_to public.tire_status, p_on date, p_miles numeric default null,
  p_tread int default null, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_t public.tires := public.tire_for_change(p_tire);
begin
  perform public.tire_check_date(v_t.organization_id, p_on);
  if v_t.status <> 'in_service' then
    raise exception 'This tire is not on a truck or trailer' using errcode = 'P0001', hint = 'tire_not_mounted';
  end if;
  if p_to not in ('spare', 'retread', 'scrapped') then
    raise exception 'Choose spare, retread or scrapped' using errcode = '22023';
  end if;
  insert into public.tire_events (organization_id, tire_id, event_type, event_on, asset_type, truck_id, trailer_id, position, miles, tread_32nds, note)
  values (v_t.organization_id, p_tire, 'removed', p_on, v_t.asset_type, v_t.truck_id, v_t.trailer_id, v_t.position, p_miles, p_tread,
          nullif(btrim(coalesce(p_note, '')), ''));
  if p_to = 'scrapped' then
    insert into public.tire_events (organization_id, tire_id, event_type, event_on, note)
    values (v_t.organization_id, p_tire, 'scrapped', p_on, nullif(btrim(coalesce(p_note, '')), ''));
  end if;
  update public.tires set status = p_to, asset_type = null, truck_id = null, trailer_id = null, position = null,
    tread_32nds = coalesce(p_tread, tread_32nds)
  where id = p_tire;
end;
$$;

-- Move a mounted tire to another position on the same asset; a tire already there trades places with it.
create or replace function public.rotate_tire(p_tire uuid, p_position text, p_on date, p_miles numeric default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_t public.tires := public.tire_for_change(p_tire);
  v_wide boolean;
  v_other public.tires;
begin
  perform public.tire_check_date(v_t.organization_id, p_on);
  if v_t.status <> 'in_service' then
    raise exception 'This tire is not on a truck or trailer' using errcode = 'P0001', hint = 'tire_not_mounted';
  end if;
  if p_position = v_t.position then
    return;
  end if;
  if v_t.asset_type = 'truck' then
    select wide_single into v_wide from public.trucks where id = v_t.truck_id;
  else
    select wide_single into v_wide from public.trailers where id = v_t.trailer_id;
  end if;
  if not (p_position = any (public.tire_positions(v_t.asset_type, v_wide))) then
    raise exception 'Not a tire position on this %', v_t.asset_type using errcode = 'P0001', hint = 'bad_position';
  end if;
  select * into v_other from public.tires
  where status = 'in_service' and position = p_position and truck_id is not distinct from v_t.truck_id
    and trailer_id is not distinct from v_t.trailer_id
  for update;

  -- free the target first (positions are unique), then swap
  if v_other.id is not null then
    update public.tires set position = null, status = 'spare', asset_type = null, truck_id = null, trailer_id = null where id = v_other.id;
  end if;
  update public.tires set position = p_position where id = p_tire;
  insert into public.tire_events (organization_id, tire_id, event_type, event_on, asset_type, truck_id, trailer_id, position, from_position, miles)
  values (v_t.organization_id, p_tire, 'rotated', p_on, v_t.asset_type, v_t.truck_id, v_t.trailer_id, p_position, v_t.position, p_miles);
  if v_other.id is not null then
    update public.tires set status = 'in_service', asset_type = v_t.asset_type, truck_id = v_t.truck_id, trailer_id = v_t.trailer_id,
      position = v_t.position
    where id = v_other.id;
    insert into public.tire_events (organization_id, tire_id, event_type, event_on, asset_type, truck_id, trailer_id, position, from_position, miles)
    values (v_t.organization_id, v_other.id, 'rotated', p_on, v_t.asset_type, v_t.truck_id, v_t.trailer_id, v_t.position, p_position, p_miles);
  end if;
end;
$$;

-- Tread check, repair (with cost), back from retread (with cost), or scrap a tire that isn't mounted.
create or replace function public.record_tire_event(p_tire uuid, p_type public.tire_event_type, p_on date,
  p_tread int default null, p_cost_cents bigint default null, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_t public.tires := public.tire_for_change(p_tire);
begin
  perform public.tire_check_date(v_t.organization_id, p_on);
  if p_type not in ('tread_check', 'repaired', 'retreaded', 'scrapped') then
    raise exception 'Use mount, remove or rotate for that' using errcode = '22023';
  end if;
  if v_t.status = 'scrapped' then
    raise exception 'This tire is scrapped' using errcode = 'P0001', hint = 'tire_scrapped';
  end if;
  if p_type = 'tread_check' and p_tread is null then
    raise exception 'Enter the tread depth' using errcode = 'P0001', hint = 'tread_required';
  end if;
  if p_type = 'retreaded' and v_t.status <> 'retread' then
    raise exception 'Only a tire sent to retread comes back retreaded' using errcode = 'P0001', hint = 'not_at_retread';
  end if;
  if p_type = 'scrapped' and v_t.status = 'in_service' then
    raise exception 'Take the tire off first' using errcode = 'P0001', hint = 'tire_mounted';
  end if;
  insert into public.tire_events (organization_id, tire_id, event_type, event_on, asset_type, truck_id, trailer_id, position,
    tread_32nds, cost_cents, note)
  values (v_t.organization_id, p_tire, p_type, p_on, v_t.asset_type, v_t.truck_id, v_t.trailer_id, v_t.position,
    p_tread, p_cost_cents, nullif(btrim(coalesce(p_note, '')), ''));
  update public.tires set
    tread_32nds = coalesce(p_tread, tread_32nds),
    status = case p_type when 'scrapped' then 'scrapped'::public.tire_status when 'retreaded' then 'spare'::public.tire_status else status end
  where id = p_tire;
end;
$$;

revoke execute on function
  public.add_tire(uuid, text, text, text, text, date, bigint, uuid, int, text),
  public.mount_tire(uuid, public.asset_type, uuid, text, date, numeric),
  public.remove_tire(uuid, public.tire_status, date, numeric, int, text),
  public.rotate_tire(uuid, text, date, numeric),
  public.record_tire_event(uuid, public.tire_event_type, date, int, bigint, text)
  from public, anon;
grant execute on function
  public.add_tire(uuid, text, text, text, text, date, bigint, uuid, int, text),
  public.mount_tire(uuid, public.asset_type, uuid, text, date, numeric),
  public.remove_tire(uuid, public.tire_status, date, numeric, int, text),
  public.rotate_tire(uuid, text, date, numeric),
  public.record_tire_event(uuid, public.tire_event_type, date, int, bigint, text)
  to authenticated;

-- ---------------------------------------------------------------------------
-- RLS and privileges: read with maintenance.view; write only through the functions
-- ---------------------------------------------------------------------------

alter table public.tires enable row level security;
alter table public.tire_events enable row level security;
create policy "maintenance readers" on public.tires
  for select to authenticated using (public.has_permission(organization_id, 'maintenance.view'));
create policy "maintenance editors update details" on public.tires
  for update to authenticated
  using (public.has_permission(organization_id, 'maintenance.edit'))
  with check (public.has_permission(organization_id, 'maintenance.edit'));
create policy "maintenance readers" on public.tire_events
  for select to authenticated using (public.has_permission(organization_id, 'maintenance.view'));

revoke all on public.tires, public.tire_events from anon;
revoke insert, update, delete, truncate on public.tires, public.tire_events from authenticated;
-- details can be corrected directly; where the tire is and its status only through the functions
grant update (brand, model, size, dot_code, purchased_on, cost_cents, vendor_id, notes) on public.tires to authenticated;
