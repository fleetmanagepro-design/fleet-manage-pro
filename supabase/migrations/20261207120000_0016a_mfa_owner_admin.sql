-- 0016a_mfa_owner_admin
-- Two-step sign-in for owners and admins (owner's decision of 12/07/2026, PRODUCT_SPEC.md §4.1 "Two-step sign-in"):
--   * A member holding the Owner or Admin role in a company must sign in with a code from an authenticator app
--     (TOTP, Supabase Auth MFA). Their session then has assurance level aal2.
--   * The database enforces it: in that company, has_permission() and is_org_owner() are false for an owner or admin
--     whose session is not aal2. Every business table's policies go through these (or functions built on them), so
--     a stolen password alone opens nothing. Reading the company's member and role lists (is_org_member) still works,
--     so the app can send them to the second step.
--   * Members without Owner or Admin are not affected. Background jobs (no signed-in user) are not affected.

-- True unless the signed-in user is an owner or admin of the company and hasn't done the second step.
create or replace function public.mfa_satisfied(org uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce((select auth.jwt() ->> 'aal'), 'aal1') = 'aal2'
    or not exists (
      select 1 from public.member_roles mr
      join public.org_roles r on r.id = mr.role_id
      where mr.organization_id = org and mr.user_id = (select auth.uid()) and r.system_key in ('owner', 'admin')
    );
$$;
revoke execute on function public.mfa_satisfied(uuid) from public, anon;
grant execute on function public.mfa_satisfied(uuid) to authenticated;

create or replace function public.is_org_owner(org uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select public.mfa_satisfied(org) and exists (
    select 1 from public.member_roles mr
    join public.org_roles r on r.id = mr.role_id
    where mr.organization_id = org and mr.user_id = (select auth.uid()) and r.system_key = 'owner'
  );
$$;

create or replace function public.has_permission(org uuid, perm text)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select public.mfa_satisfied(org) and exists (
    select 1 from public.member_roles mr
    join public.org_roles r on r.id = mr.role_id
    where mr.organization_id = org and mr.user_id = (select auth.uid())
      and (r.system_key = 'owner' or perm = any (r.permissions))
  );
$$;

-- The app asks whether the second step is needed (any company where the user is an owner or admin).
create or replace function public.mfa_required()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.member_roles mr
    join public.org_roles r on r.id = mr.role_id
    where mr.user_id = (select auth.uid()) and r.system_key in ('owner', 'admin')
  );
$$;
revoke execute on function public.mfa_required() from public, anon;
grant execute on function public.mfa_required() to authenticated;
