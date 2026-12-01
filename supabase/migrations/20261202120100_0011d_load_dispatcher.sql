-- 0011d_load_dispatcher
-- Dispatch visibility, part 2: loads (owner's decisions of 11/30/2026, PRODUCT_SPEC.md §4.4a).
--   * A load has a dispatcher. A load made by a dispatcher (someone who doesn't see all) is theirs; a load made by
--     someone who sees all gets the dispatcher of its first driver when a driver is put on it.
--   * The load stays with its dispatcher when the driver moves to another dispatcher later.
--   * Owners and admins (dispatch.teams) give a load to anyone; a team leader moves loads between the dispatchers they
--     cover. Every change is in the load's history.
--   * Without dispatch.see_all a member sees only the loads of the dispatchers they cover (themselves, or their team),
--     with their stops, drivers, extras and history.
--   * The overlap warning still sees every open load of the company (only numbers and times), so a dispatcher can't
--     double-book a truck or driver whose other load they can't see.

alter table public.loads add column dispatcher_id uuid,
  add foreign key (organization_id, dispatcher_id) references public.organization_members (organization_id, user_id)
    on delete set null (dispatcher_id);
create index loads_dispatcher_idx on public.loads (organization_id, dispatcher_id);

alter table public.load_events
  add column from_dispatcher_id uuid,  -- history: no FK, survives the member leaving
  add column to_dispatcher_id uuid;

-- Existing loads: the dispatcher of their first driver.
update public.loads l set dispatcher_id = d.dispatcher_id
from public.load_drivers ld
join public.drivers d on d.id = ld.driver_id
where ld.load_id = l.id and ld.is_primary and d.dispatcher_id is not null;

-- ---------------------------------------------------------------------------
-- Who sees a load
-- ---------------------------------------------------------------------------

create or replace function public.can_see_load(p_load uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.loads l
    where l.id = p_load and public.can_see_dispatcher(l.organization_id, l.dispatcher_id)
  );
$$;
revoke execute on function public.can_see_load(uuid) from public, anon;
grant execute on function public.can_see_load(uuid) to authenticated;

-- Editing a load also needs seeing it.
create or replace function public.can_edit_load(p_load uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.loads l
    where l.id = p_load
      and l.status not in ('invoiced', 'paid')
      and public.has_permission(l.organization_id, 'loads.edit')
      and public.can_see_dispatcher(l.organization_id, l.dispatcher_id)
  );
$$;

-- ---------------------------------------------------------------------------
-- Setting the dispatcher
-- ---------------------------------------------------------------------------

-- New loads: a member who doesn't see all makes loads for themselves.
create or replace function public.loads_default_dispatcher()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null and not public.has_permission(new.organization_id, 'dispatch.see_all') then
    new.dispatcher_id := auth.uid();
  end if;
  return new;
end;
$$;
revoke execute on function public.loads_default_dispatcher() from public, anon, authenticated;
create trigger loads_default_dispatcher before insert on public.loads
  for each row execute function public.loads_default_dispatcher();

-- A load without a dispatcher takes its first driver's dispatcher when that driver is put on it.
create or replace function public.load_drivers_set_dispatcher()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dispatcher uuid;
begin
  if not new.is_primary then
    return new;
  end if;
  select dispatcher_id into v_dispatcher from public.drivers where id = new.driver_id;
  if v_dispatcher is null then
    return new;
  end if;
  update public.loads set dispatcher_id = v_dispatcher
  where id = new.load_id and dispatcher_id is null;
  if found then
    insert into public.load_events (organization_id, load_id, kind, to_dispatcher_id)
    values (new.organization_id, new.load_id, 'dispatcher_change', v_dispatcher);
  end if;
  return new;
end;
$$;
revoke execute on function public.load_drivers_set_dispatcher() from public, anon, authenticated;
create trigger load_drivers_set_dispatcher after insert or update of is_primary on public.load_drivers
  for each row execute function public.load_drivers_set_dispatcher();

-- Give a load to another dispatcher: team managers anywhere, a team leader within the dispatchers they cover.
create or replace function public.set_load_dispatcher(p_load uuid, p_dispatcher uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_load public.loads;
begin
  select * into v_load from public.loads where id = p_load for update;
  if v_load.id is null or not public.has_permission(v_load.organization_id, 'loads.view')
     or not public.can_see_dispatcher(v_load.organization_id, v_load.dispatcher_id) then
    raise exception 'Load not found' using errcode = '42501';
  end if;
  if v_load.dispatcher_id is not distinct from p_dispatcher then
    return;
  end if;
  if p_dispatcher is not null and not exists (
    select 1 from public.organization_members
    where organization_id = v_load.organization_id and user_id = p_dispatcher
  ) then
    raise exception 'That dispatcher is not a member of this company' using errcode = '22023';
  end if;
  if not public.can_move_driver(v_load.organization_id, v_load.dispatcher_id, p_dispatcher) then
    raise exception 'Only owners, admins and team leaders can change a load''s dispatcher' using errcode = '42501';
  end if;
  update public.loads set dispatcher_id = p_dispatcher where id = p_load;
  insert into public.load_events (organization_id, load_id, kind, from_dispatcher_id, to_dispatcher_id)
  values (v_load.organization_id, p_load, 'dispatcher_change', v_load.dispatcher_id, p_dispatcher);
end;
$$;
revoke execute on function public.set_load_dispatcher(uuid, uuid) from public, anon;
grant execute on function public.set_load_dispatcher(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Policies
-- ---------------------------------------------------------------------------

drop policy "load readers" on public.loads;
create policy "load readers" on public.loads
  for select to authenticated
  using (public.has_permission(organization_id, 'loads.view')
         and public.can_see_dispatcher(organization_id, dispatcher_id));
drop policy "dispatch insert" on public.loads;
create policy "dispatch insert" on public.loads
  for insert to authenticated
  with check (public.has_permission(organization_id, 'loads.edit')
              and public.can_see_dispatcher(organization_id, dispatcher_id));
drop policy "dispatch update" on public.loads;
create policy "dispatch update" on public.loads
  for update to authenticated
  using (public.has_permission(organization_id, 'loads.edit')
         and public.can_see_dispatcher(organization_id, dispatcher_id))
  with check (public.has_permission(organization_id, 'loads.edit'));

drop policy "load readers" on public.load_stops;
create policy "load readers" on public.load_stops
  for select to authenticated
  using (public.has_permission(organization_id, 'loads.view') and public.can_see_load(load_id));
drop policy "load readers" on public.load_drivers;
create policy "load readers" on public.load_drivers
  for select to authenticated
  using (public.has_permission(organization_id, 'loads.view') and public.can_see_load(load_id));
drop policy "load readers" on public.load_accessorials;
create policy "load readers" on public.load_accessorials
  for select to authenticated
  using (public.has_permission(organization_id, 'loads.view') and public.can_see_load(load_id));
drop policy "load readers" on public.load_events;
create policy "load readers" on public.load_events
  for select to authenticated
  using (public.has_permission(organization_id, 'loads.view') and public.can_see_load(load_id));

drop policy "dispatch and pay read" on public.load_driver_items;
create policy "dispatch and pay read" on public.load_driver_items
  for select to authenticated
  using ((public.has_permission(organization_id, 'loads.edit') or public.has_permission(organization_id, 'pay.view'))
         and public.can_see_load(load_id));
drop policy "dispatch and pay write" on public.load_driver_items;
create policy "dispatch and pay write" on public.load_driver_items
  for all to authenticated
  using ((public.has_permission(organization_id, 'loads.edit') or public.has_permission(organization_id, 'pay.edit'))
         and public.can_see_load(load_id))
  with check ((public.has_permission(organization_id, 'loads.edit') or public.has_permission(organization_id, 'pay.edit'))
              and public.can_see_load(load_id));

-- ---------------------------------------------------------------------------
-- Functions that act on a load check that the caller sees it
-- ---------------------------------------------------------------------------

create or replace function public.change_load_status(p_load uuid, p_to public.load_status, p_reason text default null,
  p_delivered_at timestamptz default null, p_loaded_miles numeric default null, p_deadhead_miles numeric default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_load public.loads;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_backward boolean;
begin
  select * into v_load from public.loads where id = p_load for update;
  -- 0011d: the caller must also see the load.
  if v_load.id is null or not public.has_permission(v_load.organization_id, 'loads.edit')
     or not public.can_see_dispatcher(v_load.organization_id, v_load.dispatcher_id) then
    raise exception 'Load not found' using errcode = '42501';
  end if;
  if p_to = v_load.status then
    return;
  end if;
  if p_to in ('invoiced', 'paid') or v_load.status in ('invoiced', 'paid') then
    raise exception 'Invoicing is not available yet' using errcode = 'P0001', hint = 'invoicing_not_built';
  end if;

  v_backward := v_load.status = 'cancelled'
    or (p_to <> 'cancelled' and public.load_status_rank(p_to) < public.load_status_rank(v_load.status));

  if p_to = 'cancelled' and v_load.status = 'delivered' then
    raise exception 'A delivered load can''t be cancelled; move it back first' using errcode = 'P0001', hint = 'cancel_delivered';
  end if;
  if (p_to = 'cancelled' or v_backward) and v_reason is null then
    raise exception 'A reason is required' using errcode = 'P0001', hint = 'reason_required';
  end if;

  if p_to <> 'cancelled' and public.load_status_rank(p_to) >= 2 then
    if v_load.truck_id is null
       or not exists (select 1 from public.load_drivers where load_id = p_load)
       or not exists (select 1 from public.load_stops where load_id = p_load and stop_type = 'pickup')
       or not exists (select 1 from public.load_stops where load_id = p_load and stop_type = 'delivery') then
      raise exception 'Assign a truck and a driver and add a pickup and a delivery first'
        using errcode = 'P0001', hint = 'not_ready_to_dispatch';
    end if;
  end if;

  update public.loads set
    status = p_to,
    loaded_miles = case when p_to = 'delivered' then coalesce(p_loaded_miles, loaded_miles) else loaded_miles end,
    deadhead_miles = case when p_to = 'delivered' then coalesce(p_deadhead_miles, deadhead_miles) else deadhead_miles end,
    delivered_at = case
      when p_to = 'delivered' then coalesce(p_delivered_at, delivered_at)
      when public.load_status_rank(p_to) < 5 then null
      else delivered_at end,
    cancelled_reason = case when p_to = 'cancelled' then v_reason else null end
  where id = p_load;

  insert into public.load_events (organization_id, load_id, kind, from_status, to_status, reason)
  values (v_load.organization_id, p_load, 'status_change', v_load.status, p_to, v_reason);
exception
  when check_violation then
    if p_to = 'delivered' then
      raise exception 'Delivered needs the delivery time and loaded miles' using errcode = 'P0001', hint = 'delivery_details_required';
    end if;
    raise;
end;
$$;

create or replace function public.record_load_override(p_load uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
begin
  select organization_id into v_org from public.loads where id = p_load;
  -- 0011d: the caller must also see the load.
  if v_org is null or not public.has_permission(v_org, 'loads.override') or not public.can_see_load(p_load) then
    raise exception 'You don''t have permission to override this warning' using errcode = '42501';
  end if;
  if coalesce(length(btrim(p_reason)), 0) = 0 then
    raise exception 'A reason is required' using errcode = 'P0001', hint = 'reason_required';
  end if;
  insert into public.load_events (organization_id, load_id, kind, reason)
  values (v_org, p_load, 'assignment_override', btrim(p_reason));
end;
$$;

-- The overlap warning: open loads of the whole company using this truck or these drivers. Only numbers, the truck,
-- the drivers and the stop times are returned, so loads a dispatcher can't see still block a double booking.
create or replace function public.assignment_candidates(p_org uuid, p_truck uuid, p_drivers uuid[])
returns table (id uuid, load_number text, truck_id uuid, driver_ids uuid[], stops jsonb)
language sql stable security definer
set search_path = ''
as $$
  select l.id, l.load_number, l.truck_id,
    coalesce((select array_agg(ld.driver_id) from public.load_drivers ld where ld.load_id = l.id), '{}'),
    coalesce((select jsonb_agg(jsonb_build_object('appointment_start', s.appointment_start, 'appointment_end', s.appointment_end))
              from public.load_stops s where s.load_id = l.id), '[]'::jsonb)
  from public.loads l
  where public.has_permission(p_org, 'loads.edit')
    and l.organization_id = p_org
    and l.status in ('planned', 'dispatched', 'at_pickup', 'in_transit')
    and ((p_truck is not null and l.truck_id = p_truck)
         or exists (select 1 from public.load_drivers ld where ld.load_id = l.id and ld.driver_id = any (coalesce(p_drivers, '{}'))));
$$;
revoke execute on function public.assignment_candidates(uuid, uuid, uuid[]) from public, anon;
grant execute on function public.assignment_candidates(uuid, uuid, uuid[]) to authenticated;
