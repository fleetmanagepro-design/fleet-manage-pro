-- 0017a_insurances
-- Insurance policies (owner's go-ahead of 12/08/2026, PRODUCT_SPEC.md §4.17 "Insurance"):
--   * A policy belongs to the company: coverage (auto liability, physical damage, cargo, ...), insurer, agent,
--     policy number, effective and expiration dates, limit, deductible and premium (information only until
--     expenses exist).
--   * Trucks and trailers are listed on a policy (the "schedule of autos"), each with the date it was added and,
--     once taken off, the date it was removed. Removed units stay listed as history.
--   * Policies hold premiums and limits, so they have their own permissions: insurance.view / insurance.edit, given
--     to owners (all permissions) and admins by default.
--   * Policies are never deleted: void with a reason (entered by mistake). Expired policies simply stay.

-- ---------------------------------------------------------------------------
-- Permissions
-- ---------------------------------------------------------------------------

insert into public.permissions (key, area, label, description, sort_order, requires) values
  ('insurance.view', 'Insurance', 'View insurance policies', 'Includes premiums, limits and deductibles.', 57, '{fleet.view}'),
  ('insurance.edit', 'Insurance', 'Add, edit and void insurance policies', 'Includes which trucks and trailers are on a policy.', 58, '{insurance.view}');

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
      'insurance.view', 'insurance.edit', 'drivers.view', 'drivers.edit', 'pay.view', 'pay.edit', 'pay.finalize',
      'documents.add', 'documents.remove', 'dashboard.pay']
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

-- Existing Admin roles get the new permissions (on top of any edits the company made).
update public.org_roles set permissions = permissions || array['insurance.view', 'insurance.edit']
where system_key = 'admin' and 'fleet.view' = any (permissions) and not ('insurance.view' = any (permissions));

-- ---------------------------------------------------------------------------
-- Policies
-- ---------------------------------------------------------------------------

create table public.insurance_policies (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id),
  coverage text not null check (coverage in ('auto_liability', 'physical_damage', 'cargo', 'general_liability',
                                             'non_trucking_liability', 'trailer_interchange',
                                             'occupational_accident', 'workers_comp', 'other')),
  description text check (length(description) <= 300),
  insurer text not null check (length(btrim(insurer)) between 1 and 120),
  policy_number text not null check (length(btrim(policy_number)) between 1 and 60),
  agent_name text check (length(btrim(agent_name)) between 1 and 120),
  agent_phone text check (length(btrim(agent_phone)) between 1 and 30),
  agent_email text check (length(btrim(agent_email)) between 3 and 254),
  starts_on date not null,
  expires_on date not null,
  limit_cents bigint check (limit_cents > 0),
  deductible_cents bigint check (deductible_cents >= 0),
  premium_cents bigint check (premium_cents >= 0),
  premium_period text check (premium_period in ('monthly', 'annual')),
  notes text check (length(notes) <= 1000),
  voided_at timestamptz,
  voided_by uuid,
  void_reason text check (length(btrim(void_reason)) between 1 and 500),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  constraint insurance_policies_dates check (expires_on > starts_on),
  constraint insurance_policies_premium check ((premium_cents is null) = (premium_period is null)),
  constraint insurance_policies_void check ((voided_at is null) = (void_reason is null))
);
create index insurance_policies_org_idx on public.insurance_policies (organization_id, expires_on);

create trigger insurance_policies_set_updated_at before update on public.insurance_policies
  for each row execute function public.set_updated_at();
create trigger audit_insurance_policies after insert or update on public.insurance_policies
  for each row execute function public.audit_trigger();

-- A voided policy is read-only.
create or replace function public.insurance_policies_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.organization_id <> old.organization_id then
    raise exception 'A policy can''t move to another company' using errcode = 'P0001', hint = 'policy_locked';
  end if;
  if old.voided_at is not null then
    raise exception 'A voided policy can''t be changed' using errcode = 'P0001', hint = 'policy_locked';
  end if;
  return new;
end;
$$;
revoke execute on function public.insurance_policies_guard() from public, anon, authenticated;
create trigger insurance_policies_guard before update on public.insurance_policies
  for each row execute function public.insurance_policies_guard();

alter table public.insurance_policies enable row level security;
create policy "insurance readers" on public.insurance_policies
  for select to authenticated
  using (public.has_permission(organization_id, 'insurance.view'));
create policy "insurance editors insert" on public.insurance_policies
  for insert to authenticated
  with check (voided_at is null and public.has_permission(organization_id, 'insurance.edit'));
create policy "insurance editors update" on public.insurance_policies
  for update to authenticated
  using (voided_at is null and public.has_permission(organization_id, 'insurance.edit'))
  with check (voided_at is null and public.has_permission(organization_id, 'insurance.edit'));

revoke all on public.insurance_policies from anon;
revoke update, delete, truncate on public.insurance_policies from authenticated;
grant update (coverage, description, insurer, policy_number, agent_name, agent_phone, agent_email, starts_on,
  expires_on, limit_cents, deductible_cents, premium_cents, premium_period, notes) on public.insurance_policies
  to authenticated;

create or replace function public.void_insurance_policy(p_policy uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.insurance_policies;
begin
  select * into v from public.insurance_policies where id = p_policy for update;
  if v.id is null or not public.has_permission(v.organization_id, 'insurance.edit') then
    raise exception 'Policy not found' using errcode = '42501';
  end if;
  if v.voided_at is not null then
    raise exception 'This policy is already voided' using errcode = 'P0001', hint = 'policy_locked';
  end if;
  if coalesce(length(btrim(p_reason)), 0) = 0 then
    raise exception 'Say why it is voided' using errcode = 'P0001', hint = 'reason_required';
  end if;
  update public.insurance_policies set voided_at = now(), voided_by = auth.uid(), void_reason = btrim(p_reason)
  where id = p_policy;
end;
$$;
revoke execute on function public.void_insurance_policy(uuid, text) from public, anon;
grant execute on function public.void_insurance_policy(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Units on a policy (schedule of autos)
-- ---------------------------------------------------------------------------

create table public.insurance_policy_units (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id),
  policy_id uuid not null,
  asset_type public.asset_type not null,
  truck_id uuid,
  trailer_id uuid,
  added_on date not null,
  removed_on date,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (organization_id, policy_id) references public.insurance_policies (organization_id, id),
  foreign key (organization_id, truck_id) references public.trucks (organization_id, id),
  foreign key (organization_id, trailer_id) references public.trailers (organization_id, id),
  constraint insurance_policy_units_one_asset check (
    (asset_type = 'truck' and truck_id is not null and trailer_id is null)
    or (asset_type = 'trailer' and trailer_id is not null and truck_id is null)
  ),
  constraint insurance_policy_units_dates check (removed_on is null or removed_on >= added_on)
);
-- A unit is on a policy at most once at a time.
create unique index insurance_policy_units_truck_uq on public.insurance_policy_units (policy_id, truck_id)
  where truck_id is not null and removed_on is null;
create unique index insurance_policy_units_trailer_uq on public.insurance_policy_units (policy_id, trailer_id)
  where trailer_id is not null and removed_on is null;
create index insurance_policy_units_truck_idx on public.insurance_policy_units (truck_id) where truck_id is not null;
create index insurance_policy_units_trailer_idx on public.insurance_policy_units (trailer_id) where trailer_id is not null;

create trigger insurance_policy_units_set_updated_at before update on public.insurance_policy_units
  for each row execute function public.set_updated_at();
create trigger audit_insurance_policy_units after insert or update on public.insurance_policy_units
  for each row execute function public.audit_trigger();

-- Only the removal date changes, once; nothing is added to or changed on a voided policy.
create or replace function public.insurance_policy_units_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.insurance_policies p where p.id = new.policy_id and p.voided_at is not null) then
    raise exception 'A voided policy can''t be changed' using errcode = 'P0001', hint = 'policy_locked';
  end if;
  if tg_op = 'UPDATE' then
    if new.organization_id <> old.organization_id or new.policy_id <> old.policy_id
       or new.asset_type <> old.asset_type or new.truck_id is distinct from old.truck_id
       or new.trailer_id is distinct from old.trailer_id or new.added_on <> old.added_on then
      raise exception 'Only the removal date of a unit can change' using errcode = 'P0001', hint = 'unit_locked';
    end if;
    if old.removed_on is not null then
      raise exception 'This unit was already taken off the policy' using errcode = 'P0001', hint = 'unit_locked';
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function public.insurance_policy_units_guard() from public, anon, authenticated;
create trigger insurance_policy_units_guard before insert or update on public.insurance_policy_units
  for each row execute function public.insurance_policy_units_guard();

alter table public.insurance_policy_units enable row level security;
create policy "insurance readers" on public.insurance_policy_units
  for select to authenticated
  using (public.has_permission(organization_id, 'insurance.view'));
create policy "insurance editors insert" on public.insurance_policy_units
  for insert to authenticated
  with check (removed_on is null and public.has_permission(organization_id, 'insurance.edit'));
create policy "insurance editors update" on public.insurance_policy_units
  for update to authenticated
  using (public.has_permission(organization_id, 'insurance.edit'))
  with check (public.has_permission(organization_id, 'insurance.edit'));

revoke all on public.insurance_policy_units from anon;
revoke update, delete, truncate on public.insurance_policy_units from authenticated;
grant update (removed_on) on public.insurance_policy_units to authenticated;
