-- 0011a_dispatch_teams
-- Dispatch visibility, part 1 (owner's decisions of 11/30/2026, PRODUCT_SPEC.md §4.4a):
--   * A driver has a dispatcher. A dispatcher sees only their own drivers and those drivers' default trucks.
--   * Dispatch teams: a team has a leader and dispatchers. The leader sees the drivers and trucks of every
--     dispatcher on their team and can move drivers between them. A dispatcher is on at most one team.
--   * "See all drivers, trucks and loads" (dispatch.see_all) lifts the limit. Every built-in role has it
--     except Dispatcher, and every existing role keeps it, so nobody else's access changes.
--   * Owners and admins (dispatch.teams) create teams and give drivers to any dispatcher.
--   * Trailers stay visible to everyone with fleet.view.
--   * A driver without a dispatcher, and a truck no visible driver uses, are seen only with dispatch.see_all.
-- Loads follow in part 2 (0011b).

-- ---------------------------------------------------------------------------
-- Permissions
-- ---------------------------------------------------------------------------

insert into public.permissions (key, area, label, description, sort_order, requires) values
  ('dispatch.see_all', 'Dispatch', 'See all drivers, trucks and loads',
   'Without it, a member sees only the drivers given to them (and their team''s, if they lead one), those drivers'' trucks, and their own loads.', 33, '{}'),
  ('dispatch.teams', 'Dispatch', 'Manage dispatch teams',
   'Create teams, choose their leaders and dispatchers, and give any driver to any dispatcher.', 34, '{dispatch.see_all}');

create or replace function public.system_role_permissions(p_role public.org_role)
returns text[]
language sql immutable
set search_path = ''
as $$
  select case p_role
    when 'owner' then '{}'::text[]
    when 'admin' then array['members.manage', 'company.manage', 'loads.view', 'loads.edit', 'loads.override',
      'dispatch.see_all', 'dispatch.teams', 'customers.view', 'customers.edit', 'fleet.view', 'fleet.edit',
      'fleet.status', 'fleet.sell', 'fleet.correct_readings', 'maintenance.view', 'maintenance.edit',
      'drivers.view', 'drivers.edit', 'pay.view', 'pay.edit', 'pay.finalize', 'documents.add', 'documents.remove',
      'dashboard.pay']
    when 'fleet_director' then array['members.manage', 'loads.view', 'loads.edit', 'loads.override',
      'dispatch.see_all', 'customers.view', 'customers.edit', 'fleet.view', 'fleet.edit', 'fleet.status',
      'maintenance.view', 'maintenance.edit', 'drivers.view', 'drivers.edit', 'pay.view', 'pay.edit',
      'pay.finalize', 'documents.add', 'documents.remove', 'dashboard.pay']
    when 'fleet_manager' then array['loads.view', 'loads.edit', 'dispatch.see_all', 'customers.view', 'fleet.view',
      'fleet.edit', 'fleet.status', 'maintenance.view', 'maintenance.edit', 'drivers.view', 'drivers.edit',
      'documents.add']
    when 'dispatcher' then array['loads.view', 'loads.edit', 'customers.view', 'customers.edit', 'fleet.view',
      'fleet.status', 'maintenance.view', 'drivers.view', 'documents.add']
    when 'maintenance' then array['loads.view', 'dispatch.see_all', 'customers.view', 'fleet.view', 'fleet.edit',
      'fleet.status', 'maintenance.view', 'maintenance.edit', 'drivers.view', 'documents.add']
    when 'accounting' then array['loads.view', 'dispatch.see_all', 'customers.view', 'customers.edit', 'fleet.view',
      'maintenance.view', 'drivers.view', 'drivers.edit', 'pay.view', 'pay.edit', 'pay.finalize', 'documents.add',
      'dashboard.pay']
    when 'viewer' then array['loads.view', 'dispatch.see_all', 'customers.view', 'fleet.view', 'maintenance.view']
  end;
$$;

-- Existing roles keep seeing everything (custom roles too); only the built-in Dispatcher is limited.
-- Owner allows everything already and can't be edited.
update public.org_roles set permissions = permissions || array['dispatch.see_all']
where (system_key is null or system_key not in ('owner', 'dispatcher')) and not ('dispatch.see_all' = any (permissions));
update public.org_roles set permissions = permissions || array['dispatch.teams']
where system_key = 'admin' and not ('dispatch.teams' = any (permissions));

-- ---------------------------------------------------------------------------
-- Teams
-- ---------------------------------------------------------------------------

create table public.dispatch_teams (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id),
  name text not null check (length(btrim(name)) between 1 and 60),
  leader_id uuid,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  foreign key (organization_id, leader_id) references public.organization_members (organization_id, user_id)
    on delete set null (leader_id)
);
create unique index dispatch_teams_name_uniq on public.dispatch_teams (organization_id, lower(btrim(name)));
create index dispatch_teams_leader_idx on public.dispatch_teams (organization_id, leader_id);

create trigger dispatch_teams_set_updated_at before update on public.dispatch_teams
  for each row execute function public.set_updated_at();
create trigger audit_dispatch_teams after insert or update or delete on public.dispatch_teams
  for each row execute function public.audit_trigger();

-- The dispatchers on a team; one team per dispatcher.
create table public.dispatch_team_members (
  organization_id uuid not null,
  user_id uuid not null,
  team_id uuid not null,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (organization_id, user_id),
  foreign key (organization_id, team_id) references public.dispatch_teams (organization_id, id) on delete cascade,
  foreign key (organization_id, user_id) references public.organization_members (organization_id, user_id)
    on delete cascade
);
create index dispatch_team_members_team_idx on public.dispatch_team_members (team_id);

create trigger audit_dispatch_team_members after insert or update or delete on public.dispatch_team_members
  for each row execute function public.audit_trigger();

alter table public.dispatch_teams enable row level security;
alter table public.dispatch_team_members enable row level security;

create policy "members read" on public.dispatch_teams
  for select to authenticated using (public.is_org_member(organization_id));
create policy "team managers insert" on public.dispatch_teams
  for insert to authenticated with check (public.has_permission(organization_id, 'dispatch.teams'));
create policy "team managers update" on public.dispatch_teams
  for update to authenticated
  using (public.has_permission(organization_id, 'dispatch.teams'))
  with check (public.has_permission(organization_id, 'dispatch.teams'));
create policy "team managers delete" on public.dispatch_teams
  for delete to authenticated using (public.has_permission(organization_id, 'dispatch.teams'));

create policy "members read" on public.dispatch_team_members
  for select to authenticated using (public.is_org_member(organization_id));
create policy "team managers insert" on public.dispatch_team_members
  for insert to authenticated with check (public.has_permission(organization_id, 'dispatch.teams'));
create policy "team managers delete" on public.dispatch_team_members
  for delete to authenticated using (public.has_permission(organization_id, 'dispatch.teams'));

revoke all on public.dispatch_teams, public.dispatch_team_members from anon;
revoke truncate on public.dispatch_teams, public.dispatch_team_members from authenticated;
revoke update on public.dispatch_team_members from authenticated;

-- ---------------------------------------------------------------------------
-- Drivers get a dispatcher
-- ---------------------------------------------------------------------------

alter table public.drivers add column dispatcher_id uuid,
  add foreign key (organization_id, dispatcher_id) references public.organization_members (organization_id, user_id)
    on delete set null (dispatcher_id);
create index drivers_dispatcher_idx on public.drivers (organization_id, dispatcher_id);

-- ---------------------------------------------------------------------------
-- Who sees what
-- ---------------------------------------------------------------------------

-- Dispatchers the signed-in user covers: themselves and, for a team leader, everyone on their teams.
create or replace function public.covers_dispatcher(p_org uuid, p_dispatcher uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select p_dispatcher is not null and public.is_org_member(p_org) and (
    p_dispatcher = (select auth.uid())
    or exists (
      select 1 from public.dispatch_team_members m
      join public.dispatch_teams t on t.organization_id = m.organization_id and t.id = m.team_id
      where m.organization_id = p_org and m.user_id = p_dispatcher and t.leader_id = (select auth.uid())
    )
  );
$$;

create or replace function public.can_see_dispatcher(p_org uuid, p_dispatcher uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select public.has_permission(p_org, 'dispatch.see_all') or public.covers_dispatcher(p_org, p_dispatcher);
$$;

create or replace function public.can_see_driver(p_org uuid, p_driver uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select public.has_permission(p_org, 'dispatch.see_all') or exists (
    select 1 from public.drivers d
    where d.organization_id = p_org and d.id = p_driver and public.covers_dispatcher(p_org, d.dispatcher_id)
  );
$$;

-- A truck is seen through the drivers who use it as their default truck.
create or replace function public.can_see_truck(p_org uuid, p_truck uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select public.has_permission(p_org, 'dispatch.see_all') or exists (
    select 1 from public.drivers d
    where d.organization_id = p_org and d.default_truck_id = p_truck and d.archived_at is null
      and public.covers_dispatcher(p_org, d.dispatcher_id)
  );
$$;

-- Whether the signed-in user may give drivers from one dispatcher to another: team managers anywhere,
-- a team leader within the dispatchers they cover.
create or replace function public.can_move_driver(p_org uuid, p_from uuid, p_to uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select public.has_permission(p_org, 'dispatch.teams')
    or (p_to is not null
        and exists (select 1 from public.dispatch_teams t where t.organization_id = p_org and t.leader_id = (select auth.uid()))
        and public.covers_dispatcher(p_org, p_from)
        and public.covers_dispatcher(p_org, p_to));
$$;

revoke execute on function public.covers_dispatcher(uuid, uuid), public.can_see_dispatcher(uuid, uuid),
  public.can_see_driver(uuid, uuid), public.can_see_truck(uuid, uuid), public.can_move_driver(uuid, uuid, uuid)
  from public, anon;
grant execute on function public.covers_dispatcher(uuid, uuid), public.can_see_dispatcher(uuid, uuid),
  public.can_see_driver(uuid, uuid), public.can_see_truck(uuid, uuid), public.can_move_driver(uuid, uuid, uuid)
  to authenticated;

-- A new driver added by a limited member is theirs; changing a driver's dispatcher is checked.
create or replace function public.drivers_dispatcher_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
begin
  if v_actor is null then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.dispatcher_id is null and not public.has_permission(new.organization_id, 'dispatch.see_all') then
      new.dispatcher_id := v_actor;
    end if;
    if new.dispatcher_id is distinct from v_actor and new.dispatcher_id is not null
       and not public.can_move_driver(new.organization_id, v_actor, new.dispatcher_id) then
      raise exception 'Only owners, admins and team leaders can choose a driver''s dispatcher' using errcode = '42501';
    end if;
  elsif new.dispatcher_id is distinct from old.dispatcher_id
        and not public.can_move_driver(new.organization_id, old.dispatcher_id, new.dispatcher_id) then
    raise exception 'Only owners, admins and team leaders can change a driver''s dispatcher' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke execute on function public.drivers_dispatcher_guard() from public, anon, authenticated;
create trigger drivers_dispatcher_guard before insert or update of dispatcher_id on public.drivers
  for each row execute function public.drivers_dispatcher_guard();

-- Give a driver to a dispatcher (team leaders don't need drivers.edit for this).
create or replace function public.set_driver_dispatcher(p_driver uuid, p_dispatcher uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_driver public.drivers;
begin
  select * into v_driver from public.drivers where id = p_driver;
  if v_driver.id is null or not public.has_permission(v_driver.organization_id, 'drivers.view')
     or not public.can_see_driver(v_driver.organization_id, p_driver) then
    raise exception 'Driver not found' using errcode = '42501';
  end if;
  if p_dispatcher is not null and not exists (
    select 1 from public.organization_members
    where organization_id = v_driver.organization_id and user_id = p_dispatcher
  ) then
    raise exception 'That dispatcher is not a member of this company' using errcode = '22023';
  end if;
  if v_driver.dispatcher_id is not distinct from p_dispatcher then
    return;
  end if;
  -- drivers_dispatcher_guard checks who may make the move.
  update public.drivers set dispatcher_id = p_dispatcher where id = p_driver;
end;
$$;
revoke execute on function public.set_driver_dispatcher(uuid, uuid) from public, anon;
grant execute on function public.set_driver_dispatcher(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Policies: drivers, trucks and what hangs off them
-- ---------------------------------------------------------------------------

drop policy "driver readers" on public.drivers;
drop policy "driver editors update" on public.drivers;
drop policy "driver editors insert" on public.drivers;
create policy "driver readers" on public.drivers
  for select to authenticated
  using (public.has_permission(organization_id, 'drivers.view')
         and public.can_see_dispatcher(organization_id, dispatcher_id));
create policy "driver editors insert" on public.drivers
  for insert to authenticated
  with check (public.has_permission(organization_id, 'drivers.edit')
              and public.can_see_dispatcher(organization_id, dispatcher_id));
create policy "driver editors update" on public.drivers
  for update to authenticated
  using (public.has_permission(organization_id, 'drivers.edit')
         and public.can_see_dispatcher(organization_id, dispatcher_id))
  with check (public.has_permission(organization_id, 'drivers.edit'));

drop policy "fleet readers" on public.trucks;
drop policy "fleet editors and status update" on public.trucks;
create policy "fleet readers" on public.trucks
  for select to authenticated
  using (public.has_permission(organization_id, 'fleet.view') and public.can_see_truck(organization_id, id));
create policy "fleet editors and status update" on public.trucks
  for update to authenticated
  using ((public.has_permission(organization_id, 'fleet.edit') or public.has_permission(organization_id, 'fleet.status'))
         and public.can_see_truck(organization_id, id))
  with check (public.has_permission(organization_id, 'fleet.edit') or public.has_permission(organization_id, 'fleet.status'));

drop policy "fleet readers" on public.odometer_readings;
create policy "fleet readers" on public.odometer_readings
  for select to authenticated
  using (public.has_permission(organization_id, 'fleet.view')
         and (truck_id is null or public.can_see_truck(organization_id, truck_id)));
drop policy "fleet editors insert" on public.odometer_readings;
create policy "fleet editors insert" on public.odometer_readings
  for insert to authenticated
  with check (public.has_permission(organization_id, 'fleet.edit')
              and (truck_id is null or public.can_see_truck(organization_id, truck_id)));

-- Maintenance on trucks follows the truck; trailers and spare tires stay visible.
create or replace function public.can_see_work_order(p_work_order uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.work_orders w
    where w.id = p_work_order and (w.truck_id is null or public.can_see_truck(w.organization_id, w.truck_id))
  );
$$;
revoke execute on function public.can_see_work_order(uuid) from public, anon;
grant execute on function public.can_see_work_order(uuid) to authenticated;

drop policy "maintenance readers" on public.work_orders;
create policy "maintenance readers" on public.work_orders
  for select to authenticated
  using (public.has_permission(organization_id, 'maintenance.view')
         and (truck_id is null or public.can_see_truck(organization_id, truck_id)));
drop policy "maintenance editors insert" on public.work_orders;
create policy "maintenance editors insert" on public.work_orders
  for insert to authenticated
  with check (public.has_permission(organization_id, 'maintenance.edit')
              and (truck_id is null or public.can_see_truck(organization_id, truck_id)));
drop policy "maintenance editors update open" on public.work_orders;
create policy "maintenance editors update open" on public.work_orders
  for update to authenticated
  using (status = 'open' and public.has_permission(organization_id, 'maintenance.edit')
         and (truck_id is null or public.can_see_truck(organization_id, truck_id)))
  with check (status = 'open' and public.has_permission(organization_id, 'maintenance.edit'));

drop policy "maintenance readers" on public.work_order_lines;
create policy "maintenance readers" on public.work_order_lines
  for select to authenticated
  using (public.has_permission(organization_id, 'maintenance.view') and public.can_see_work_order(work_order_id));
drop policy "editors while open" on public.work_order_lines;
create policy "editors while open" on public.work_order_lines
  for all to authenticated
  using (public.can_edit_work_order(work_order_id) and public.can_see_work_order(work_order_id))
  with check (public.can_edit_work_order(work_order_id) and public.can_see_work_order(work_order_id));

drop policy "maintenance readers" on public.pm_schedules;
create policy "maintenance readers" on public.pm_schedules
  for select to authenticated
  using (public.has_permission(organization_id, 'maintenance.view')
         and (truck_id is null or public.can_see_truck(organization_id, truck_id)));
drop policy "maintenance editors record service" on public.pm_schedules;
create policy "maintenance editors record service" on public.pm_schedules
  for update to authenticated
  using (public.has_permission(organization_id, 'maintenance.edit')
         and (truck_id is null or public.can_see_truck(organization_id, truck_id)))
  with check (public.has_permission(organization_id, 'maintenance.edit'));

drop policy "maintenance readers" on public.tires;
create policy "maintenance readers" on public.tires
  for select to authenticated
  using (public.has_permission(organization_id, 'maintenance.view')
         and (truck_id is null or public.can_see_truck(organization_id, truck_id)));
drop policy "maintenance editors update details" on public.tires;
create policy "maintenance editors update details" on public.tires
  for update to authenticated
  using (public.has_permission(organization_id, 'maintenance.edit')
         and (truck_id is null or public.can_see_truck(organization_id, truck_id)))
  with check (public.has_permission(organization_id, 'maintenance.edit'));

drop policy "maintenance readers" on public.tire_events;
create policy "maintenance readers" on public.tire_events
  for select to authenticated
  using (public.has_permission(organization_id, 'maintenance.view')
         and (truck_id is null or public.can_see_truck(organization_id, truck_id)));

-- Driver pay follows the driver.
drop policy "pay readers" on public.driver_pay_rules;
create policy "pay readers" on public.driver_pay_rules
  for select to authenticated
  using (public.has_permission(organization_id, 'pay.view') and public.can_see_driver(organization_id, driver_id));
drop policy "pay readers" on public.driver_deductions;
create policy "pay readers" on public.driver_deductions
  for select to authenticated
  using (public.has_permission(organization_id, 'pay.view') and public.can_see_driver(organization_id, driver_id));
drop policy "pay readers" on public.driver_statements;
create policy "pay readers" on public.driver_statements
  for select to authenticated
  using (public.has_permission(organization_id, 'pay.view') and public.can_see_driver(organization_id, driver_id));
drop policy "pay readers" on public.driver_statement_lines;
create policy "pay readers" on public.driver_statement_lines
  for select to authenticated
  using (public.has_permission(organization_id, 'pay.view') and exists (
    select 1 from public.driver_statements s where s.id = statement_id
  ));

-- Documents follow their driver, truck or work order.
create or replace function public.can_see_document_entity(p_org uuid, p_driver uuid, p_truck uuid, p_work_order uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select (p_driver is null or public.can_see_driver(p_org, p_driver))
     and (p_truck is null or public.can_see_truck(p_org, p_truck))
     and (p_work_order is null or public.can_see_work_order(p_work_order));
$$;
revoke execute on function public.can_see_document_entity(uuid, uuid, uuid, uuid) from public, anon;
grant execute on function public.can_see_document_entity(uuid, uuid, uuid, uuid) to authenticated;

drop policy "entity readers" on public.documents;
create policy "entity readers" on public.documents
  for select to authenticated
  using (public.can_view_documents(organization_id, entity_type)
         and public.can_see_document_entity(organization_id, driver_id, truck_id, work_order_id));
drop policy "entity uploaders" on public.documents;
create policy "entity uploaders" on public.documents
  for insert to authenticated
  with check (public.can_add_documents(organization_id, entity_type)
              and public.can_see_document_entity(organization_id, driver_id, truck_id, work_order_id));

-- The stored file follows its document record (files not yet registered fall back to the entity type).
create or replace function public.can_read_document_file(p_name text)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce(
    (select public.can_see_document_entity(d.organization_id, d.driver_id, d.truck_id, d.work_order_id)
     from public.documents d where d.storage_path = p_name limit 1),
    true);
$$;
revoke execute on function public.can_read_document_file(text) from public, anon;
grant execute on function public.can_read_document_file(text) to authenticated;

drop policy "documents: read by entity readers" on storage.objects;
create policy "documents: read by entity readers" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'documents'
    and public.can_view_documents(public.try_uuid(split_part(name, '/', 1)), split_part(name, '/', 2))
    and public.can_read_document_file(name)
  );
