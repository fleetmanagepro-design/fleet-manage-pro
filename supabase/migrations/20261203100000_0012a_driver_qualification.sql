-- 0012a_driver_qualification
-- Driver qualification file (owner's decisions of 12/03/2026, PRODUCT_SPEC.md §4.7):
--   * Kind of driving: OTR, regional or local.
--   * CDL endorsements and restrictions (codes as printed on the license).
--   * MVR and Clearinghouse: the date of the last one; each is due again one year later (49 CFR 391.25 annual review,
--     382.701 annual limited query). PSP: the date it was run at hiring; nothing is due after it.
--   * Hazmat endorsement, TWIC card and passport expiry dates.
-- Hire date and notes already exist.

create type public.driver_route_type as enum ('otr', 'regional', 'local');

alter table public.drivers
  add column route_type public.driver_route_type,
  add column endorsements text[] not null default '{}'
    check (endorsements <@ array['H', 'N', 'P', 'S', 'T', 'X']::text[]),
  add column restrictions text[] not null default '{}'
    check (restrictions <@ array['E', 'K', 'L', 'M', 'N', 'O', 'V', 'Z']::text[]),
  add column mvr_checked_on date,
  add column psp_checked_on date,
  add column clearinghouse_checked_on date,
  add column hazmat_expires_on date,
  add column twic_expires_on date,
  add column passport_expires_on date;

-- (Check dates in the future are refused by the app's validation; a CHECK can't depend on today's date.)

grant update (route_type, endorsements, restrictions, mvr_checked_on, psp_checked_on, clearinghouse_checked_on,
  hazmat_expires_on, twic_expires_on, passport_expires_on) on public.drivers to authenticated;
