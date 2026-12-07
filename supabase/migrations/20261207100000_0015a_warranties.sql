-- 0015a_warranties
-- Warranties (owner's decision of 12/07/2026, PRODUCT_SPEC.md §4.9 "Warranties"):
--   * A warranty covers part of a truck or trailer: the whole unit (base warranty), engine, aftertreatment,
--     transmission, drivetrain, reefer unit, tires or other. Who gives it (dealer or manufacturer, from the vendor
--     list), its number, from when, and until a date and/or a mileage (reefer units: engine hours). Whichever comes
--     first ends it.
--   * Maintenance readers see warranties of the trucks and trailers they see; maintenance editors add, edit and void
--     them (void with a reason, never deleted).
--   * A work order can be marked as a warranty repair: which warranty (same truck or trailer, not voided) and the
--     claim number. The full claim workflow (submitted / approved / paid) is not built.

create table public.warranties (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id),
  asset_type public.asset_type not null,
  truck_id uuid,
  trailer_id uuid,
  coverage text not null check (coverage in ('base', 'engine', 'aftertreatment', 'transmission', 'drivetrain',
                                             'reefer_unit', 'tires', 'other')),
  description text check (length(description) <= 300),
  vendor_id uuid,
  warranty_number text check (length(btrim(warranty_number)) between 1 and 60),
  starts_on date not null,
  expires_on date,
  expires_at_miles numeric(10,1) check (expires_at_miles > 0),
  expires_at_hours numeric(10,1) check (expires_at_hours > 0),
  notes text check (length(notes) <= 1000),
  voided_at timestamptz,
  voided_by uuid,
  void_reason text check (length(btrim(void_reason)) between 1 and 500),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  foreign key (organization_id, truck_id) references public.trucks (organization_id, id),
  foreign key (organization_id, trailer_id) references public.trailers (organization_id, id),
  foreign key (organization_id, vendor_id) references public.vendors (organization_id, id),
  constraint warranties_one_asset check (
    (asset_type = 'truck' and truck_id is not null and trailer_id is null)
    or (asset_type = 'trailer' and trailer_id is not null and truck_id is null)
  ),
  constraint warranties_has_limit check (expires_on is not null or expires_at_miles is not null or expires_at_hours is not null),
  constraint warranties_dates check (expires_on is null or expires_on >= starts_on),
  constraint warranties_hours_reefer check (expires_at_hours is null or coverage = 'reefer_unit'),
  constraint warranties_void check ((voided_at is null) = (void_reason is null))
);
create index warranties_truck_idx on public.warranties (truck_id) where truck_id is not null;
create index warranties_trailer_idx on public.warranties (trailer_id) where trailer_id is not null;
create index warranties_org_idx on public.warranties (organization_id, expires_on);

create trigger warranties_set_updated_at before update on public.warranties
  for each row execute function public.set_updated_at();
create trigger audit_warranties after insert or update on public.warranties
  for each row execute function public.audit_trigger();

-- The truck or trailer of a warranty never changes; a voided warranty is read-only.
create or replace function public.warranties_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.organization_id <> old.organization_id or new.asset_type <> old.asset_type
     or new.truck_id is distinct from old.truck_id or new.trailer_id is distinct from old.trailer_id then
    raise exception 'The truck or trailer of a warranty can''t be changed' using errcode = 'P0001', hint = 'warranty_locked';
  end if;
  if old.voided_at is not null then
    raise exception 'A voided warranty can''t be changed' using errcode = 'P0001', hint = 'warranty_locked';
  end if;
  return new;
end;
$$;
revoke execute on function public.warranties_guard() from public, anon, authenticated;
create trigger warranties_guard before update on public.warranties
  for each row execute function public.warranties_guard();

alter table public.warranties enable row level security;
create policy "maintenance readers" on public.warranties
  for select to authenticated
  using (public.has_permission(organization_id, 'maintenance.view')
         and (truck_id is null or public.can_see_truck(organization_id, truck_id)));
create policy "maintenance editors insert" on public.warranties
  for insert to authenticated
  with check (voided_at is null and public.has_permission(organization_id, 'maintenance.edit')
              and (truck_id is null or public.can_see_truck(organization_id, truck_id)));
create policy "maintenance editors update" on public.warranties
  for update to authenticated
  using (voided_at is null and public.has_permission(organization_id, 'maintenance.edit')
         and (truck_id is null or public.can_see_truck(organization_id, truck_id)))
  with check (voided_at is null and public.has_permission(organization_id, 'maintenance.edit'));

revoke all on public.warranties from anon;
revoke update, delete, truncate on public.warranties from authenticated;
grant update (coverage, description, vendor_id, warranty_number, starts_on, expires_on, expires_at_miles,
  expires_at_hours, notes) on public.warranties to authenticated;

-- Void (entered by mistake): kept, read-only, and its work orders keep pointing at it.
create or replace function public.void_warranty(p_warranty uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.warranties;
begin
  select * into v from public.warranties where id = p_warranty for update;
  if v.id is null or not public.has_permission(v.organization_id, 'maintenance.edit')
     or (v.truck_id is not null and not public.can_see_truck(v.organization_id, v.truck_id)) then
    raise exception 'Warranty not found' using errcode = '42501';
  end if;
  if v.voided_at is not null then
    raise exception 'This warranty is already voided' using errcode = 'P0001', hint = 'warranty_locked';
  end if;
  if coalesce(length(btrim(p_reason)), 0) = 0 then
    raise exception 'Say why it is voided' using errcode = 'P0001', hint = 'reason_required';
  end if;
  update public.warranties set voided_at = now(), voided_by = auth.uid(), void_reason = btrim(p_reason)
  where id = p_warranty;
end;
$$;
revoke execute on function public.void_warranty(uuid, text) from public, anon;
grant execute on function public.void_warranty(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Warranty repairs on work orders
-- ---------------------------------------------------------------------------

alter table public.work_orders
  add column warranty_id uuid,
  add column warranty_claim_number text check (length(btrim(warranty_claim_number)) between 1 and 60),
  add constraint work_orders_claim_needs_warranty check (warranty_claim_number is null or warranty_id is not null);
alter table public.work_orders
  add foreign key (organization_id, warranty_id) references public.warranties (organization_id, id);
create index work_orders_warranty_idx on public.work_orders (warranty_id) where warranty_id is not null;
grant update (warranty_id, warranty_claim_number) on public.work_orders to authenticated;

create or replace function public.work_orders_warranty_validate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.warranty_id is null or (tg_op = 'UPDATE' and new.warranty_id is not distinct from old.warranty_id) then
    return new;
  end if;
  if not exists (
    select 1 from public.warranties w
    where w.id = new.warranty_id and w.voided_at is null
      and w.truck_id is not distinct from new.truck_id and w.trailer_id is not distinct from new.trailer_id
  ) then
    raise exception 'That warranty is for another truck or trailer' using errcode = 'P0001', hint = 'warranty_other_asset';
  end if;
  return new;
end;
$$;
revoke execute on function public.work_orders_warranty_validate() from public, anon, authenticated;
create trigger work_orders_warranty_validate before insert or update of warranty_id on public.work_orders
  for each row execute function public.work_orders_warranty_validate();
