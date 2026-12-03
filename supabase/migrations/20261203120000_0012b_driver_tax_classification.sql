-- 0012b_driver_tax_classification
-- Owner's decision of 12/03/2026 (PRODUCT_SPEC.md §4.7): a driver is paid as a W-2 employee or a 1099 contractor.
-- Existing owner-operators are 1099; other existing drivers are left for the company to set (not guessed).

create type public.driver_tax_classification as enum ('w2', '1099');

alter table public.drivers add column tax_classification public.driver_tax_classification;

update public.drivers set tax_classification = '1099' where driver_type = 'owner_operator';

grant update (tax_classification) on public.drivers to authenticated;
