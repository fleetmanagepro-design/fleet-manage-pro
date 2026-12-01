-- 0011e_open_loads
-- Owner's decision of 12/01/2026 (PRODUCT_SPEC.md §4.4a), replacing "a load made by someone who sees all takes its
-- first driver's dispatcher":
--   * A load without a dispatcher is open: every member who sees loads sees it (on the dispatch board) and any
--     dispatcher can take it. Taking it makes it theirs; it's in the load's history.
--   * Until it is taken, only those who see all can change it. A dispatcher takes it first.
--   * Putting a driver on a load no longer gives the load a dispatcher.

drop trigger load_drivers_set_dispatcher on public.load_drivers;
drop function public.load_drivers_set_dispatcher();

-- Reading: open loads are seen by everyone with loads.view.
create or replace function public.can_see_load(p_load uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.loads l
    where l.id = p_load
      and (l.dispatcher_id is null or public.can_see_dispatcher(l.organization_id, l.dispatcher_id))
  );
$$;

-- Working on a load (writes): only its dispatcher's side, or someone who sees all. Open loads need taking first.
create or replace function public.can_work_load(p_load uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.loads l
    where l.id = p_load and public.can_see_dispatcher(l.organization_id, l.dispatcher_id)
  );
$$;
revoke execute on function public.can_work_load(uuid) from public, anon;
grant execute on function public.can_work_load(uuid) to authenticated;

drop policy "load readers" on public.loads;
create policy "load readers" on public.loads
  for select to authenticated
  using (public.has_permission(organization_id, 'loads.view')
         and (dispatcher_id is null or public.can_see_dispatcher(organization_id, dispatcher_id)));

-- Driver items were written on visible loads; now only on loads one works on.
drop policy "dispatch and pay write" on public.load_driver_items;
create policy "dispatch and pay write" on public.load_driver_items
  for all to authenticated
  using ((public.has_permission(organization_id, 'loads.edit') or public.has_permission(organization_id, 'pay.edit'))
         and public.can_work_load(load_id))
  with check ((public.has_permission(organization_id, 'loads.edit') or public.has_permission(organization_id, 'pay.edit'))
              and public.can_work_load(load_id));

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
  -- 0011e: the caller must work on the load (an open load is taken first).
  if v_org is null or not public.has_permission(v_org, 'loads.override') or not public.can_work_load(p_load) then
    raise exception 'You don''t have permission to override this warning' using errcode = '42501';
  end if;
  if coalesce(length(btrim(p_reason)), 0) = 0 then
    raise exception 'A reason is required' using errcode = 'P0001', hint = 'reason_required';
  end if;
  insert into public.load_events (organization_id, load_id, kind, reason)
  values (v_org, p_load, 'assignment_override', btrim(p_reason));
end;
$$;

-- Take an open load. Two dispatchers taking the same load at once: the first one gets it.
create or replace function public.claim_load(p_load uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
begin
  select organization_id into v_org from public.loads where id = p_load;
  if v_org is null or not public.has_permission(v_org, 'loads.edit') then
    raise exception 'Load not found' using errcode = '42501';
  end if;
  update public.loads set dispatcher_id = auth.uid()
  where id = p_load and dispatcher_id is null;
  if not found then
    raise exception 'Another dispatcher has already taken this load' using errcode = 'P0001', hint = 'load_taken';
  end if;
  insert into public.load_events (organization_id, load_id, kind, to_dispatcher_id)
  values (v_org, p_load, 'dispatcher_change', auth.uid());
end;
$$;
revoke execute on function public.claim_load(uuid) from public, anon;
grant execute on function public.claim_load(uuid) to authenticated;
