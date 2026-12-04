-- 0014a_issues
-- Issues (owner's decisions of 12/04/2026, PRODUCT_SPEC.md §4.9 "Issues"):
--   * A defect reported on a truck or trailer: a title, details, priority (low / medium / high / critical), who
--     reported it and when, and the odometer if known. Numbered ISS-1001, ISS-1002, ... per company.
--   * Everyone who sees the truck or trailer can report one (dispatch visibility applies to trucks).
--   * Maintenance editors handle them: fix the text, open a work order from one, resolve or dismiss (with a reason),
--     reopen.
--   * An issue linked to a work order is resolved when that work order is closed; it opens again if the work order
--     is voided.
--   * Issues are never deleted.

create type public.issue_priority as enum ('low', 'medium', 'high', 'critical');
create type public.issue_status as enum ('open', 'resolved', 'dismissed');

create table public.issues (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id),
  issue_number text not null,
  asset_type public.asset_type not null,
  truck_id uuid,
  trailer_id uuid,
  title text not null check (length(btrim(title)) between 1 and 200),
  description text check (length(description) <= 2000),
  priority public.issue_priority not null default 'medium',
  status public.issue_status not null default 'open',
  reported_by uuid not null default auth.uid(),  -- history: no FK, survives the member leaving
  reported_on date not null,
  odometer numeric(10,1) check (odometer >= 0),
  work_order_id uuid,
  resolved_at timestamptz,
  resolved_by uuid,
  resolution_note text check (length(resolution_note) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, issue_number),
  foreign key (organization_id, truck_id) references public.trucks (organization_id, id),
  foreign key (organization_id, trailer_id) references public.trailers (organization_id, id),
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id),
  constraint issues_one_asset check (
    (asset_type = 'truck' and truck_id is not null and trailer_id is null)
    or (asset_type = 'trailer' and trailer_id is not null and truck_id is null)
  ),
  constraint issues_resolution check ((status = 'open') = (resolved_at is null)),
  constraint issues_dismiss_reason check (status <> 'dismissed' or length(btrim(resolution_note)) > 0)
);
create index issues_org_status_idx on public.issues (organization_id, status, reported_on desc);
create index issues_truck_idx on public.issues (truck_id) where truck_id is not null;
create index issues_trailer_idx on public.issues (trailer_id) where trailer_id is not null;
create index issues_work_order_idx on public.issues (work_order_id) where work_order_id is not null;

create or replace function public.next_issue_number(p_org uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_next bigint;
begin
  insert into public.organization_counters (organization_id, name, next_value)
  values (p_org, 'issue_number', 1002)
  on conflict (organization_id, name) do update set next_value = public.organization_counters.next_value + 1
  returning next_value - 1 into v_next;
  return 'ISS-' || v_next;
end;
$$;
revoke execute on function public.next_issue_number(uuid) from public, anon, authenticated;

-- A new issue is open, numbered, dated today (company time) and signed by its reporter.
create or replace function public.issues_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.issue_number := public.next_issue_number(new.organization_id);
  new.status := 'open';
  new.work_order_id := null;
  new.resolved_at := null;
  new.resolved_by := null;
  new.resolution_note := null;
  new.reported_on := coalesce(new.reported_on, public.org_today(new.organization_id));
  if auth.uid() is not null then
    new.reported_by := auth.uid();
  end if;
  return new;
end;
$$;
revoke execute on function public.issues_before_insert() from public, anon, authenticated;
create trigger issues_before_insert before insert on public.issues
  for each row execute function public.issues_before_insert();

create trigger issues_set_updated_at before update on public.issues
  for each row execute function public.set_updated_at();
create trigger audit_issues after insert or update on public.issues
  for each row execute function public.audit_trigger();

-- Who sees the truck or trailer sees its issues.
create or replace function public.can_see_issue_asset(p_org uuid, p_truck uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select public.has_permission(p_org, 'fleet.view') and (p_truck is null or public.can_see_truck(p_org, p_truck));
$$;
revoke execute on function public.can_see_issue_asset(uuid, uuid) from public, anon;
grant execute on function public.can_see_issue_asset(uuid, uuid) to authenticated;

alter table public.issues enable row level security;
create policy "who sees the asset" on public.issues
  for select to authenticated using (public.can_see_issue_asset(organization_id, truck_id));
create policy "who sees the asset reports" on public.issues
  for insert to authenticated
  with check (public.can_see_issue_asset(organization_id, truck_id) and reported_by = (select auth.uid()));
create policy "maintenance editors fix open issues" on public.issues
  for update to authenticated
  using (status = 'open' and public.has_permission(organization_id, 'maintenance.edit')
         and public.can_see_issue_asset(organization_id, truck_id))
  with check (status = 'open' and public.has_permission(organization_id, 'maintenance.edit'));

revoke all on public.issues from anon;
revoke update, delete, truncate on public.issues from authenticated;
grant update (title, description, priority, odometer) on public.issues to authenticated;

-- ---------------------------------------------------------------------------
-- Status changes (the only way to change status and the work order link)
-- ---------------------------------------------------------------------------

create or replace function public.issue_for_edit(p_issue uuid)
returns public.issues
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.issues;
begin
  select * into v from public.issues where id = p_issue for update;
  if v.id is null or not public.has_permission(v.organization_id, 'maintenance.edit')
     or not public.can_see_issue_asset(v.organization_id, v.truck_id) then
    raise exception 'Issue not found' using errcode = '42501';
  end if;
  return v;
end;
$$;
revoke execute on function public.issue_for_edit(uuid) from public, anon, authenticated;

create or replace function public.resolve_issue(p_issue uuid, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.issues := public.issue_for_edit(p_issue);
begin
  if v.status <> 'open' then
    raise exception 'Only an open issue can be resolved' using errcode = 'P0001', hint = 'issue_not_open';
  end if;
  update public.issues set status = 'resolved', resolved_at = now(), resolved_by = auth.uid(),
    resolution_note = nullif(btrim(coalesce(p_note, '')), '')
  where id = p_issue;
end;
$$;

create or replace function public.dismiss_issue(p_issue uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.issues := public.issue_for_edit(p_issue);
begin
  if v.status <> 'open' then
    raise exception 'Only an open issue can be dismissed' using errcode = 'P0001', hint = 'issue_not_open';
  end if;
  if coalesce(length(btrim(p_reason)), 0) = 0 then
    raise exception 'Say why it is dismissed' using errcode = 'P0001', hint = 'reason_required';
  end if;
  update public.issues set status = 'dismissed', resolved_at = now(), resolved_by = auth.uid(),
    resolution_note = btrim(p_reason), work_order_id = null
  where id = p_issue;
end;
$$;

create or replace function public.reopen_issue(p_issue uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.issues := public.issue_for_edit(p_issue);
begin
  if v.status = 'open' then
    return;
  end if;
  update public.issues set status = 'open', resolved_at = null, resolved_by = null, resolution_note = null,
    work_order_id = null
  where id = p_issue;
end;
$$;

-- Link an open issue to an open work order on the same truck or trailer.
create or replace function public.link_issue_work_order(p_issue uuid, p_work_order uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.issues := public.issue_for_edit(p_issue);
  w public.work_orders;
begin
  if v.status <> 'open' then
    raise exception 'Only an open issue can go on a work order' using errcode = 'P0001', hint = 'issue_not_open';
  end if;
  select * into w from public.work_orders where id = p_work_order and organization_id = v.organization_id;
  if w.id is null then
    raise exception 'Work order not found' using errcode = '42501';
  end if;
  if w.status <> 'open' then
    raise exception 'That work order is not open' using errcode = 'P0001', hint = 'work_order_locked';
  end if;
  if w.truck_id is distinct from v.truck_id or w.trailer_id is distinct from v.trailer_id then
    raise exception 'That work order is for another truck or trailer' using errcode = 'P0001', hint = 'issue_other_asset';
  end if;
  update public.issues set work_order_id = p_work_order where id = p_issue;
end;
$$;

revoke execute on function public.resolve_issue(uuid, text), public.dismiss_issue(uuid, text), public.reopen_issue(uuid),
  public.link_issue_work_order(uuid, uuid) from public, anon;
grant execute on function public.resolve_issue(uuid, text), public.dismiss_issue(uuid, text), public.reopen_issue(uuid),
  public.link_issue_work_order(uuid, uuid) to authenticated;

-- Closing a work order resolves its issues; voiding it puts them back to open.
create or replace function public.work_orders_sync_issues()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'closed' and old.status = 'open' then
    update public.issues set status = 'resolved', resolved_at = now(), resolved_by = auth.uid(),
      resolution_note = 'Fixed on ' || new.work_order_number
    where work_order_id = new.id and status = 'open';
  elsif new.status = 'voided' and old.status <> 'voided' then
    update public.issues set status = 'open', resolved_at = null, resolved_by = null, resolution_note = null,
      work_order_id = null
    where work_order_id = new.id and status in ('open', 'resolved');
  end if;
  return new;
end;
$$;
revoke execute on function public.work_orders_sync_issues() from public, anon, authenticated;
create trigger work_orders_sync_issues after update of status on public.work_orders
  for each row execute function public.work_orders_sync_issues();
