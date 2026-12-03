-- 0013b_comments
-- Comments (owner's decisions of 12/03/2026, PRODUCT_SPEC.md §4.15):
--   * On drivers, trucks, trailers and loads.
--   * Every member who can see the record can comment on it (dispatch visibility applies: a dispatcher comments on
--     their own drivers, trucks and loads, and on trailers and open loads).
--   * A comment can't be edited. Only an owner can delete one; it is hidden, kept, and the deletion is in the audit log.

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id),
  entity_type text not null check (entity_type in ('driver', 'truck', 'trailer', 'load')),
  driver_id uuid,
  truck_id uuid,
  trailer_id uuid,
  load_id uuid,
  body text not null check (length(btrim(body)) between 1 and 2000),
  created_by uuid not null default auth.uid(),  -- history: no FK, survives the member leaving
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  deleted_by uuid,
  unique (organization_id, id),
  foreign key (organization_id, driver_id) references public.drivers (organization_id, id),
  foreign key (organization_id, truck_id) references public.trucks (organization_id, id),
  foreign key (organization_id, trailer_id) references public.trailers (organization_id, id),
  foreign key (organization_id, load_id) references public.loads (organization_id, id),
  constraint comments_one_entity check (
    (entity_type = 'driver' and driver_id is not null and truck_id is null and trailer_id is null and load_id is null)
    or (entity_type = 'truck' and truck_id is not null and driver_id is null and trailer_id is null and load_id is null)
    or (entity_type = 'trailer' and trailer_id is not null and driver_id is null and truck_id is null and load_id is null)
    or (entity_type = 'load' and load_id is not null and driver_id is null and truck_id is null and trailer_id is null)
  )
);
create index comments_driver_idx on public.comments (driver_id, created_at) where driver_id is not null;
create index comments_truck_idx on public.comments (truck_id, created_at) where truck_id is not null;
create index comments_trailer_idx on public.comments (trailer_id, created_at) where trailer_id is not null;
create index comments_load_idx on public.comments (load_id, created_at) where load_id is not null;
create index comments_org_idx on public.comments (organization_id);

create trigger audit_comments after insert or update on public.comments
  for each row execute function public.audit_trigger();

-- Who sees the record sees (and may write) its comments.
create or replace function public.can_see_comment_target(p_org uuid, p_entity text, p_driver uuid, p_truck uuid,
  p_trailer uuid, p_load uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select case p_entity
    when 'driver' then public.has_permission(p_org, 'drivers.view') and public.can_see_driver(p_org, p_driver)
    when 'truck' then public.has_permission(p_org, 'fleet.view') and public.can_see_truck(p_org, p_truck)
    when 'trailer' then public.has_permission(p_org, 'fleet.view')
    when 'load' then public.has_permission(p_org, 'loads.view') and public.can_see_load(p_load)
    else false
  end;
$$;
revoke execute on function public.can_see_comment_target(uuid, text, uuid, uuid, uuid, uuid) from public, anon;
grant execute on function public.can_see_comment_target(uuid, text, uuid, uuid, uuid, uuid) to authenticated;

alter table public.comments enable row level security;
create policy "readers of the record" on public.comments
  for select to authenticated
  using (public.can_see_comment_target(organization_id, entity_type, driver_id, truck_id, trailer_id, load_id));
create policy "readers of the record comment as themselves" on public.comments
  for insert to authenticated
  with check (created_by = (select auth.uid()) and deleted_at is null and deleted_by is null
              and public.can_see_comment_target(organization_id, entity_type, driver_id, truck_id, trailer_id, load_id));

revoke all on public.comments from anon;
revoke update, delete, truncate on public.comments from authenticated;

-- Only an owner deletes a comment: it is hidden, not removed.
create or replace function public.delete_comment(p_comment uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
begin
  select organization_id into v_org from public.comments where id = p_comment and deleted_at is null;
  if v_org is null or not public.is_org_owner(v_org) then
    raise exception 'Only an owner can delete a comment' using errcode = '42501';
  end if;
  update public.comments set deleted_at = now(), deleted_by = auth.uid() where id = p_comment;
end;
$$;
revoke execute on function public.delete_comment(uuid) from public, anon;
grant execute on function public.delete_comment(uuid) to authenticated;
