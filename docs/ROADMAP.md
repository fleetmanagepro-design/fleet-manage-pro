# Roadmap

Status of the MVP build. Updated at the end of every task.

## Done

### Task 1 — Project foundation + tenancy (11/09/2026)
- Next.js 16 (App Router, TypeScript strict), Tailwind 4, ESLint, Zod, Vitest, Playwright, Supabase CLI.
- Migration `0001_tenancy`: `organizations`, `organization_members`, `invitations`, `audit_logs`;
  `is_org_member` / `has_org_role`; generic `audit_trigger` and `set_updated_at`;
  last-owner guard; RPCs `create_organization` and `accept_invitation`; RLS + column grants.
- 53 pgTAP tests (`npm run test:db`): cross-org isolation in both directions, anon access,
  role rules, last-owner rule, immediate access revocation, invitation flow, audit log immutability.
- `src/lib/money.ts` (cents parsing/formatting/summing) with 43 unit tests.
- Supabase server/browser clients (user session only, no service-role client) and env validation.
- Seed: Lakeside Freight LLC (one user per role) and Prairie Haul Inc (owner). Password: `Password123!`.

### Task 2 — Auth & organization onboarding (11/09/2026)
- shadcn/ui (base-nova style) with the components in `src/components/ui/`.
- Sign up (email verification required), sign in, sign out, forgot/reset password.
  Auth emails use the token-hash flow via `/auth/confirm`; templates in `supabase/templates/`.
- `src/proxy.ts` refreshes the session and sends signed-out users to `/sign-in?next=…`.
- Onboarding: create organization (calls `create_organization`); organization switcher for multi-org users.
- `src/lib/auth.ts`: `getSessionContext`, `requireUser`, `requireOrg`, `requireOrgRole`, `authorizeAction`.
  Active organization is a cookie, re-validated against memberships on every request.
- Members page (owner/admin): invite by email + role, pending invitations with revoke,
  change role, remove member, leave organization. Accept-invitation page `/invite/[token]`.
- Invitation email via Resend (REST API, no SDK). Local dev and e2e use Mailpit from `supabase start`.
  If sending fails, the owner/admin sees the one-time invite link to share manually.
- Migration `0002_member_directory`: `list_organization_members`, `get_invitation_preview` (+10 pgTAP tests).
- 78 unit tests, 63 database tests, 5 end-to-end tests (full sign-up → org → invite → join flow,
  redirect after sign-in, wrong password, role-based menu, password reset).

### Task 3a — Trucks & trailers (11/09/2026)
- Migration `0003_fleet`: `trucks`, `trailers`, `odometer_readings` with RLS per role matrix,
  composite FKs against cross-tenant references, audit triggers, meter-reading triggers
  (readings only go up; corrections owner/admin with reason), sold = read-only, archive instead of delete.
- Screens: trucks and trailers lists (status filter, show archived, compliance badge), add/edit forms,
  detail pages with Overview (details, compliance, status, meter readings + history) and
  honest "not built yet" tabs for Loads / Expenses / Maintenance / Documents.
- Seed: Lakeside 12 trucks / 18 trailers, Prairie Haul 3 / 4, with reading history and expiring dates.
- Tests: 53 new pgTAP tests (116 total), 42 new unit tests (120 total), 5 new e2e tests (10 total).
- Spec: fleet business rules added to PRODUCT_SPEC.md §4.5.

### Task 3b — Drivers & pay rules (11/09/2026)
- Migration `0003b_drivers`: `drivers`, `driver_pay_rules`, `org_today()`. RLS: owner/admin/accounting edit;
  dispatcher/maintenance read drivers but not pay; viewers see no drivers. Pay rules in effect are immutable.
- Screens: drivers list (status filter, CDL/medical expiry, compliance), add/edit, detail with compliance
  (60/30-day warnings, "can't be dispatched" when expired) and pay history with current/upcoming rules.
  Truck page lists its drivers.
- Shared `src/lib/expiry.ts` for expiry warnings (fleet now uses it too).
- Tests: 37 new pgTAP (155 total), 22 new unit (146 total), 4 new e2e (14 total).

### Task 3c — Customers (11/09/2026)
- Migration `0003c_customers`: `customers`, `customer_contacts` with RLS (owner/admin/dispatcher/accounting edit,
  everyone reads), composite FK, audit, MC unique per org, do-not-use requires a reason, archive only.
- Screens: customer list (search by name or MC, type/status filters, show archived), add/edit, detail with
  contacts (add/remove) and "not built yet" cards for loads and invoices.
- Fixed a form bug found by the e2e test: after a failed submit, dropdowns snapped back to their first
  value (React applies a select's defaultValue only on mount). `NativeSelect` now remounts when its default changes.
- Tests: 22 new pgTAP (177 total), 12 new unit (158 total), 2 new e2e (16 total).

### Online (11/09–11/10/2026)
- Production at https://app.fleetmanagepro.com on Vercel + Supabase (East US); see `docs/DEPLOYMENT.md`.
- CI on every PR; migrations deploy to production from `main` via GitHub Actions; seed never runs in production.
- Email through Resend from `@fleetmanagepro.com`: invitations (app) and sign-up / password reset (Supabase SMTP).
- `0003d_user_deletion`: users who have used the app can be deleted (found in production).

### Task 4a — Loads (11/10/2026)
- Migration `0004_loads`: loads, stops (with local time zone), load drivers (team of two), accessorials, insert-only
  status history; automatic load numbers; `save_load()` (atomic) and `change_load_status()` (rules + history).
- Screens: load list with filters, new/edit load (stops add/remove/reorder, truck suggests its driver, expired drivers
  disabled, overlap warning with owner/admin override), load detail with status changes, accessorials, profitability
  (revenue, miles, RPM, empty %), assignment and history.
- Tests: 44 new pgTAP (230 total), 26 new unit (184 total), 4 new e2e (20 total), including the spec's
  "2-stop load in under a minute".

### Task 4b — Dispatch board (11/10/2026)
- `/dispatch`: trucks × 7 days (company time zone), loads as blocks spanning their days, overlapping loads stacked,
  in-shop / out-of-service trucks marked, previous/next week; unassigned open loads with an assign form
  (truck suggests its driver, expired drivers disabled, same overlap rule and override).
- Migration `0004b_assign_load`: `assign_load()` (runs as the caller; assignment rules apply).
- Tests: 9 new pgTAP (239 total), 7 new unit (191 total), 3 new e2e (23 total).

### Task 4c-1 — Driver pay per load (11/10/2026)
- Pay rules match how carriers pay: owner-operators keep a % of the load value (company fee per driver, default 12%),
  company drivers get a rate per mile. Rule in effect on the first pickup day applies.
- Migration `0004c_driver_pay`: on-time bonus / late penalty accessorials (penalties reduce load value),
  `load_driver_items` (extras paid in full), `driver_deductions` (free-form % of gross or $/week, ended not deleted).
- Load page: load value, driver pay per driver (value − company fee + extras, or miles × rate) and contribution
  (owner/admin/accounting only); driver extras section. Driver page: deductions section.
- Tests: 14 new pgTAP (253 total), 8 new unit (199 total), 4 new e2e (27 total).

### Task 4c-2 — Weekly driver statements (11/11/2026)
- `/statements` ("Driver pay"): every driver with loads, deductions or a balance for the week (Mon–Sun, by pickup week),
  gross, net, status; previous/next week. Defaults to last week.
- Statement page per driver and week: loads (value, company fee, driver share — or miles × rate), extras, deductions
  (% of gross before the fee, or fixed weekly), balance carried in, net pay. Finalize (immutable snapshot), void with reason,
  Print / Save as PDF. Links from the load page and the driver page (list of finalized/voided statements).
- Migration `0004d_driver_statements`: statements + lines, written only through `finalize_driver_statement()` /
  `void_driver_statement()` which check role, week order, carried balance, delivered loads, one statement per load, totals.
- Migration `0004e_per_mile_deductions`: truck/trailer rent by agreement — optional weekly amount + rate per mile over
  free miles per week (loaded + empty miles, starting over each week).
- Tests: 46 new pgTAP (299 total), 20 new unit (219 total), 4 new e2e (31 total).

### Stops: ZIP lookup + remembered facilities (11/11/2026)
- **ZIP lookup.** Migration `0004f_us_zip_codes`: 41,689 US ZIP codes with city, state and time zone, with corrected
  Kentucky/Indiana zones (`docs/THIRD_PARTY_DATA.md`). Typing a stop's ZIP fills city, state and zone; in two-zone states
  the form asks to check the zone.
- **Remembered facilities.** Migration `0004g_facilities`: every saved stop with a facility name is remembered per
  organization. The facility field suggests matches (most used first) and picking one fills the whole stop.
- **Fixed: stop street addresses were never saved.** The form parser dropped field names containing a digit (`addressLine1`)
  since Task 4a. Loads saved before this fix have no street address on their stops.
- **Tests:** 26 new pgTAP (325 total), 9 new unit (228 total), 2 new e2e (33 total).

### Loads: no fuel surcharge (11/12/2026)
- The load form has only Linehaul; the fuel surcharge field and row are gone. Loads saved from now on store 0. The owner
  chose not to touch older loads.

### Loads: pickup number; automatic load numbers only (11/12/2026)
- Pickup stops have a **Pickup #** field, shown on the load page.
- **Load #** is no longer on the form. Every new load gets the next number, and the database refuses to change one
  (migration `0004h_pickup_number_auto_load_number`).

### Driver equipment (11/12/2026)
- Drivers have a **default trailer** next to the default truck (migration `0004i_driver_default_trailer`; driver
  form and driver page).
- On the load form and the dispatch board's assign form, **picking the driver fills their truck and trailer**; picking
  a truck still suggests its driver. Equipment chosen by hand is kept.
- On the load form, Assignment moved above Stops.

### Documents on drivers, trucks and trailers (11/23/2026)
- Migration `0008a_asset_documents`: private Storage bucket `documents` with policies, a `documents` table and archive.
- The browser uploads straight to Storage (Vercel limits request size), then the server records the document. The
  database takes size and type from Storage.
- Documents section on the driver page and the truck/trailer Documents tab: upload, open (1-minute signed link),
  expiry flags, remove (archive).
- CI now starts Supabase Storage.
- A newly added truck or trailer opens on its Documents tab (11/23/2026).

### Global search (11/25/2026)
- A search box in the menu finds loads (number, pickup #, ref/PO, stop city), drivers, trucks, trailers and customers.
  "/" focuses it and the keyboard moves through results. It runs as the user, so RLS limits what each role finds.

### Search on every list (11/25/2026)
- **Loads, dispatch board, trucks, trailers and drivers** have a search box (customers already had one).
- Shared helpers live in `src/lib/text-search.ts`.
- The loads search runs in the database, so it finds older loads too. The board's narrowing is `filterBoard()`, with
  unit tests.

### Date pickers (11/25/2026)
- Loads list: pickup date range filter, done in the database.
- Dispatch board: "Week starting" date field (range widened to ±5 years).

### Dashboard, first version (11/25/2026)
- Period presets plus a custom range.
- Stat cards (pay cards for pay roles only), a revenue bar chart (inline SVG, no chart library) with hover and a table
  view, open loads by status, expiring items, top/lowest trucks, loads in progress and unassigned loads.
- Calculations in `src/modules/analytics/calculations.ts` with unit tests.
- Costs, profit, CPM, receivables and maintenance cards follow their modules.

### Roles and permissions, part A: database (11/27/2026)
- `0009a_fleet_roles_enum`, `0009b_permissions`: permission catalog, roles per organization (8 built-in, incl. Fleet
  Director and Fleet Manager), roles per member (one or more), `has_permission()`; every RLS policy and function
  rewritten from role lists to permissions.
- Existing members keep exactly the rights they had (pgTAP compares every built-in role with the old role lists).
- Nobody can give a permission they don't have; members can only be changed by someone who has all their permissions.
- The app still uses one role per member until parts B and C.

### Roles and permissions, part B: app on permissions (11/27/2026)
- The menu, pages, buttons and server actions check permissions (`my_permissions()`, `src/lib/permissions.ts`)
  instead of role names; list and detail pages need their "view" permission.
- Fleet Director and Fleet Manager can be chosen on Members and in invitations. The roles offered are only those whose
  permissions the person fully has (Owner only by an owner); members with more rights can't be changed or removed.
- Seed: a Fleet Director and a Fleet Manager in Lakeside (`director@` / `fleetmanager@lakesidefreight.test`).

### Roles and permissions, part C: Roles screen (11/27/2026)
- `0009c_roles_screen`: roles live only in `member_roles` (old single-role columns and `has_org_role` dropped);
  functions to create, edit, reset and delete roles, set a member's roles and invite with several roles.
- Settings → Roles: list with member counts, "Create role" with permission checkboxes grouped by area (ticking one
  ticks what it needs; permissions you don't have are greyed out), edit built-in roles with "Reset to default",
  delete a company role once nobody has it.
- Members: each member's roles can be changed (one or more); invitations give one or more roles.

### Maintenance, part 1: work orders (11/30/2026)
- `0006a_work_orders`: vendors, work orders (numbered WO-1001…), part / labor / fee lines, close and void,
  documents on work orders, permissions "View / edit maintenance".
- Opening a work order puts the truck or trailer In shop; closing or voiding the last open one puts it back.
- Maintenance page (search, status / type / asset / vendor filters), New work order with "+ Add vendor" in place,
  work order page (lines, totals, close, void, documents), Maintenance tab on trucks and trailers (cost, downtime).
- Next: PM schedules (with the estimated odometer from dispatch), then tires.

### Maintenance, part 2: PM schedules (12/01/2026)
- `0006b_pm_schedules`: PM templates (three defaults, editable), a schedule per matching truck / trailer / reefer,
  estimated miles from the last reading or work order plus delivered loads, preventive work orders linked to a
  PM service record it when they close.
- Maintenance → PM schedule (overdue first, status filter, "Record service", "Open work order" prefilled),
  PM templates, PM on each asset's Maintenance tab, Preventive maintenance card on the dashboard.
- Seed: PM history with overdue / due soon / OK / never recorded; fixed the seeded truck readings (they went
  down over time).
- Next: tires.

### Maintenance, part 3: tires (12/01/2026)
- `0006c_tires`: tires and their events; dual positions by default, wide single per asset; mount, move (swap),
  remove to spares / retread / scrap, tread checks, repairs, back from retread — all through database functions.
- Maintenance → Tires (status filter, search, add tires as spares, cost per mile), a page per tire (details, history,
  actions), tire diagram on each truck's and trailer's Maintenance tab with "Mount" on empty positions.
- Seed: full tire sets on trucks 101–102 and trailer 5301, three spares.
- Maintenance (Task 6) is done. Not yet: maintenance cost per mile per asset (needs expenses, Task 5), work order
  links on tire events in the UI.

### Dispatch visibility, part 1: teams, drivers and trucks (11/30/2026)
- `0011a_dispatch_teams`: dispatch teams with a leader, a dispatcher on every driver, permissions "See all drivers,
  trucks and loads" (everyone but Dispatcher) and "Manage dispatch teams" (owner, admin). RLS limits drivers, trucks and
  everything on them; trailers stay visible.
- Settings → Members → Dispatch teams (a tab since 12/02/2026; leaders: "My team"); "Dispatcher" on the driver's page (owners/admins: anyone; team leader: within the team);
  Dispatcher column and filter on the drivers list.
- Seed: dispatch2@ (Priya) and teamlead@ (Carla, Team North).
- Fix (#42): the migration first failed in production because it tried to edit the Owner role; migrations are now
  also tried on a database that already has data before a PR.
- `0011b_leaders_manage_team` (12/01/2026): a team leader takes free dispatchers into their team and releases them
  ("My team" in the menu); a dispatcher on a team can't be taken until released.
- `0011c`/`0011d` (12/01/2026), part 2: loads have a dispatcher (the maker, or the first driver's dispatcher); a
  dispatcher sees only their loads, a team leader the team's, everywhere (list, board, dashboard, search, history).
  "Dispatcher" on the load page (leader/admin can change it, logged in the history), Dispatcher column and filter on the
  loads list. The overlap warning checks all of the company's open loads through `assignment_candidates`.
- `0011e_open_loads` (12/01/2026): loads made by owners/admins are open on the dispatch board for any dispatcher to take
  ("Take load", first one wins); they no longer take the first driver's dispatcher.
- Dispatch visibility is done. Not yet: a dispatcher filter on the dispatch board; a dispatcher giving a load back to
  open loads (only owners/admins can now).

### Drivers: qualification file (12/03/2026)
- `0012a_driver_qualification`: OTR / Regional / Local, endorsements, restrictions, last MVR / Clearinghouse query (due
  yearly), PSP date, hazmat / TWIC / passport expiry. All in the driver form and page; the compliance list (and the
  dashboard's expiring items) now include MVR, Clearinghouse, hazmat, TWIC, passport and driver documents with an
  expiry date. Only an expired CDL or medical card blocks dispatching.
- `0012b`: W-2 / 1099 on every driver (form, page, list).
- `0013a`: Qualification file checklist on the driver page (9 required documents, status, Upload per row).
- `0013b`: Comments on drivers, trucks, trailers and loads (anyone who sees the record comments; only the owner deletes,
  hidden and audited).

### Menu: Safety and Fleet, Vendors page (12/04/2026)
- Sidebar: Safety (Drivers, Trucks, Trailers) and Fleet with submenus (Assets › Trucks/Trailers, Services › Work
  orders/PM schedule/PM templates, Tires, Vendors); the page you're on is the longest matching link.
- Vendors page with work orders, open, spent (closed only), last visit; add, edit, archive.
- `0014a` Issues (12/04/2026): report on a truck or trailer, work order from an issue, closing it resolves the issue.
- Fleet → Inspections: a "not built yet" page holds its place (owner: later).

### Warranties (`0015a`, 12/07/2026)
- Warranties on trucks and trailers: coverage, vendor, #, start, end by date and/or miles (reefer: hours); status
  computed (Active / Expiring soon / Expired / Not started / Voided); add, edit, void with a reason.
- Fleet → Warranties list with filters and search, warranty page with its repairs, Warranties card on the asset's
  Maintenance tab.
- Work order form warns "Under warranty" and can mark a warranty repair with a claim #.
- Next: Carrier terminals; Fuel and Reports need expenses (Task 5). Warranty claim workflow (submitted /
  approved / paid back) if the owner wants it.

### Security: package updates (12/07/2026)
- `npm audit fix` (cross-spawn critical, minimatch moderate; both in dev tools only); 0 known vulnerabilities.
- Dependabot (`.github/dependabot.yml`): weekly grouped updates for npm and GitHub Actions; CI fails on high or
  critical advisories in production packages.

### Security: rule for bank account changes (12/07/2026)
- PRODUCT_SPEC §4.16: a changed bank account needs a second member's approval (or a call-back), no payment to it until
  approved, email to the old address, last 4 digits only, audited. Applies when payouts are built.

### Security: two-step sign-in for owners and admins (`0016a`, 12/07/2026)
- Owners and admins set up an authenticator app (QR code or key) and enter its code at every sign-in (`/mfa`).
- Enforced by the database (`has_permission` / `is_org_owner` need `aal2` for owners and admins) and by the app
  (pages redirect to `/mfa`, actions refuse).
- Seeded owners and admins have the key `JBSWY3DPEHPK3PXP` locally; e2e computes the code.
- Later: self-service reset for a lost phone, optional two-step sign-in for other roles.

### Fleet: VIN auto-fill (12/08/2026)
- Typing a VIN on the truck/trailer form fills year, make, model (trailers: type when certain, length) from NHTSA vPIC
  (`decodeVin` action, `fleet.edit` only; parsing in `modules/fleet/vin-decode.ts`, unit-tested). Never overwrites
  what the user typed; wrong vehicle kind only warns.

### Fleet: Insurance (`0017a`, 12/08/2026)
- Fleet → Insurance: policies (coverage, insurer, policy #, term, limit, deductible, premium, agent) with status
  (active / expiring soon 60 days / expired / voided), filters and search; yearly premium total of policies in force.
- Policy page: trucks and trailers on it (bulk add with a date, take off with a date, history kept), edit, void.
- Missing coverage: trucks without auto liability or physical damage, trailers without physical damage (only for
  coverages the company has a policy for). Shown on the Insurance page and an Insurance card on the truck/trailer page.
- Dashboard "Expiring in 30 days" lists expiring policies and recently expired ones not renewed.
- New permissions `insurance.view` / `insurance.edit`: owners and admins.
- Later: attach the policy PDF (Documents), replace the truck's manual "Insurance expires" date with the policies,
  premiums as recurring expenses once expenses exist.

### Menu counts for expiring documents (12/10/2026)
- Drivers, Trucks and Trailers in the menu show a count of drivers/units with something expired or expiring in 30 days
  (red if anything is expired, amber otherwise). If the count can't be loaded, the menu still shows without it.

### Fix: Back after a quick click (12/10/2026)
- "← Back" sometimes went to the plain list (losing its search and filters) when the user moved on from the first page
  before the app had fully loaded. It now takes the first page from the browser, so it always goes back in history.

### Steadier end-to-end tests on CI (12/10/2026)
- CI runs the e2e tests against the production build instead of the dev server, which compiled each page on its first
  visit and made checks time out on a slow runner (suite: ~2.5 min instead of ~6 locally).
- Waiting for the next authenticator code no longer eats the whole test's time limit.
### Loads: Active and Lazy loads (12/18/2026)
- The loads list opens on **Active** (planned, dispatched, at pickup, in transit). **Lazy loads** is the archive:
  delivered and cancelled loads, 50 at a time with "Load more". Search on one view points to matches in the other.
- When invoicing is built: move Delivered and Invoiced back to Active, so Lazy loads holds only Paid and Cancelled
  (`LAZY_STATUSES` in `src/modules/dispatch/load-filters.ts`).

### Only the platform administrator opens companies (12/22/2026)
- Migration 0018a: `platform_admins`; `create_organization()` refuses everyone else, owners included.
- "New organization" shows only for the platform administrator; sign-up without an invitation explains that one is needed.
- Production: add your own account to `platform_admins` once, in the Supabase SQL editor.

### Loads: add a customer from the load form (12/22/2026)
- "+ New customer" on the new/edit load form: name, type, MC #, billing email, phone; saved and picked right away.

## Open questions for the owner (asked 11/11/2026, answer pending)
1. **Team loads (two owner-operators on one load):** how is the load value split between them, e.g. 50/50 before the
   company fee, or another split? Today each driver is paid on their own rule from the full load value (2 × 88%).
2. **TONU (truck ordered, not used):** when the broker pays TONU on a cancelled load, does the driver get part of it,
   and how much? Today TONU loads are not paid to drivers.

3. **Expenses (asked 11/23/2026, postponed by the owner):**
   - **Driver pay as an expense.** Should it be written automatically, per load, when a weekly statement is finalized,
     instead of being entered by hand?
   - **Fuel for owner-operators.** Who pays: the owner-operator (not a company expense), the company with a deduction
     on the statement, or does it depend on the driver?
   - **Who enters and sees expenses.** This is decided with the users work. The temporary proposal: owner, admin,
     accounting and maintenance enter expenses; owner, admin and accounting see them.

The owner will go back through the app from the start to correct and add things; answer these on the way.

## Known gaps / follow-ups
- Dispatch board: no drag-and-drop; loads without appointment times don't appear on it (they're in the list).
- Loads: Invoiced/Paid can't be set until invoicing exists; contribution counts driver pay only until expenses exist (Task 5);
  no document upload; actual arrival/departure times are stored but not editable in the UI yet.
- Driver pay: a team load pays each driver on their own rule from the full load value (two owner-operators would each get
  88%) — confirm how team loads split with the owner. Editing a load after its statement is finalized doesn't change the
  statement (void and finalize again); a warning on the load page would help. TONU (cancelled but paid) loads aren't paid to drivers yet.
- Facilities: no screen yet to edit, merge or archive remembered facilities (the database already allows it).
- Documents: roles are temporary (decided with the users work); no documents on loads/expenses yet; no alerts for
  expiring documents yet (Task 8); a file uploaded but not recorded (browser closed mid-way) stays in Storage unused.
- Customer contacts can be added and removed but not edited in place.
- No in-app "Delete organization" (owner only, with confirmation and data export) — needed once; done by SQL.
- Marketing site at `fleetmanagepro.com` not built; the root domain is parked at GoDaddy.
- Organization settings screen (edit name, USDOT, address, time zone, overhead allocation) — not built yet.
- A page the user may not open shows "not found" but returns HTTP 200 (pages stream with Cache Components).
  Data is never sent; consider moving role gates into `proxy.ts` later if real status codes matter.
- Next 16 keeps recently visited pages mounted but hidden; form field ids repeat across them.
  Labels still work in tests, but switch `FormField` to `useId`-based ids if it ever causes trouble.
- Compliance expirations are shown on assets; the alert center and daily email digest come with Task 8.

## Next


### Task 5 — Expenses (`0005_expenses`) — postponed by the owner (11/25/2026)
Categories, expenses (load-direct, equipment, overhead), fuel, recurring costs; void instead of delete; contribution on the
load page then includes load-direct expenses.

### After that (in order)
6. `0006_maintenance` — work orders, PM schedules, tires (done)
7. `0007_invoicing` — invoices, payments, aging
8. `0008_documents_alerts` — documents, alerts, CSV import
9. `0010_reporting` — views/functions, dashboard, reports
