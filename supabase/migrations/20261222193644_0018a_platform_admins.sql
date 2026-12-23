-- 0018a: only platform administrators open new companies (decision of 12/22/2026).
--
-- Fleet Manage Pro is not self-serve: the platform owner opens each carrier's company, invites its owner, and leaves.
-- * platform_admins lists the accounts that may call create_organization(). It is platform data, not a tenant's,
--   so it has no organization_id. RLS is on with no policies: no user can read or change it. Rows are added in the
--   Supabase SQL editor, e.g.
--     insert into public.platform_admins (user_id) select id from auth.users where email = '<your email>';
-- * is_platform_admin() tells the app whether to offer "New organization".
-- * create_organization() refuses everyone else (42501, hint platform_admin_only), even owners.

create table public.platform_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.platform_admins enable row level security;
revoke all on public.platform_admins from anon, authenticated;

create or replace function public.is_platform_admin()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (select 1 from public.platform_admins where user_id = (select auth.uid()));
$$;
revoke execute on function public.is_platform_admin() from public, anon;
grant execute on function public.is_platform_admin() to authenticated;

create or replace function public.create_organization(
  p_name text,
  p_timezone text default 'America/Chicago',
  p_usdot_number text default null,
  p_mc_number text default null,
  p_address_line1 text default null,
  p_city text default null,
  p_state text default null,
  p_zip text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_org uuid;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;
  if not public.is_platform_admin() then
    raise exception 'Only the platform administrator can open a new company'
      using errcode = '42501', hint = 'platform_admin_only';
  end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = p_timezone) then
    raise exception 'Unknown time zone: %', p_timezone using errcode = '22023';
  end if;

  insert into public.organizations
    (name, timezone, usdot_number, mc_number, address_line1, city, state, zip, created_by)
  values
    (btrim(p_name), p_timezone, nullif(btrim(p_usdot_number), ''), nullif(btrim(p_mc_number), ''),
     nullif(btrim(p_address_line1), ''), nullif(btrim(p_city), ''),
     upper(nullif(btrim(p_state), '')), nullif(btrim(p_zip), ''), v_uid)
  returning id into v_org;

  insert into public.organization_members (organization_id, user_id) values (v_org, v_uid);
  insert into public.member_roles (organization_id, user_id, role_id)
  select v_org, v_uid, id from public.org_roles where organization_id = v_org and system_key = 'owner';

  return v_org;
end;
$$;
