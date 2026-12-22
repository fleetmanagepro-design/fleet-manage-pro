# Fleet Manage Pro — Product Specification (MVP)

Version 0.1 · Status: draft for review · Website: fleetmanagepro.com · App: app.fleetmanagepro.com

## 1. Product summary

Fleet Manage Pro is a web TMS for US trucking carriers that combines dispatch, fleet, maintenance and money in one place, built around one question:

> **"Where am I making money, and where am I losing it?"**

Most small-carrier tools track loads well but treat costs as an afterthought. Fleet Manage Pro makes cost per mile, profit per truck/trailer/load and maintenance spend the center of the product.

### Target customers (MVP)
- Primary: carriers with **5–50 trucks** (owner runs the business, 1–3 office staff, often still on spreadsheets).
- Secondary: owner-operators with 1–4 trucks (cheaper plan, same product).
- Later: 50–500 trucks (architecture must support it; MVP UI does not need to be optimized for it).

### Users and roles
| Role | Who | Access |
|---|---|---|
| Owner | Company owner | Everything, incl. billing, users, all financials |
| Admin | Office manager | Everything except billing and deleting the company |
| Fleet Director | Runs the fleet day to day | Members, loads, customers, trucks, trailers, drivers, driver pay and statements, documents, pay on the dashboard; not company settings or the audit log |
| Fleet Manager | Fleet / operations manager | Loads and dispatch, trucks and trailers, drivers, adding documents; sees customers; no pay, no members |
| Dispatcher | Dispatch staff | Loads, drivers, trucks, trailers; sees load revenue, not company P&L. Sees only their own drivers and those drivers' trucks (§4.4a) |
| Maintenance | Shop / fleet manager | Trucks, trailers, maintenance, tires, related expenses |
| Accounting | Bookkeeper | Expenses, invoices, payments, reports |
| Viewer | Investor / partner | Read-only dashboards and reports |

A role is a set of permissions (decided 11/27/2026). A member can have one or more roles and may do whatever any of
them allows. Besides the built-in roles above, the company can create its own roles by ticking permissions
(see §4.1 "Roles and permissions").

Drivers do not log in during MVP (driver app is Phase 2).

## 2. MVP scope

### In scope
1. Accounts, organizations, users, roles
2. Dashboard (company health at a glance)
3. Customers (brokers / shippers)
4. Loads & simple dispatch board
5. Trucks
6. Trailers
7. Drivers (profiles, pay rules, compliance dates)
8. Expenses (incl. fuel) and recurring fixed costs
9. Maintenance: work orders, preventive maintenance schedules, tires
10. Invoicing (basic) and payment status
11. Profitability reports
12. Documents (upload and link to records)
13. Alerts (expirations, maintenance due, unpaid invoices)
14. CSV import for trucks, trailers, drivers, customers, expenses

### Out of scope for MVP (Phase 2+)
Driver mobile app · full driver settlements with statements · ELD/GPS integrations · fuel card imports · QuickBooks sync · load boards · factoring integration · IFTA reports · OCR · AI assistant · Stripe billing (MVP pilots are invoiced manually).

## 3. Core business definitions

These definitions are used everywhere. Implement once in `calculations.ts`.

### Miles
- **Loaded miles**: miles with freight on a load.
- **Deadhead (empty) miles**: miles driven to the pickup without freight. Stored on the load.
- **Total miles** = loaded + deadhead.
- **Empty mile %** = deadhead ÷ total miles.
- MVP: miles are entered manually per load (Mapbox auto-calculation is Phase 2).

### Revenue
- **Load revenue** ("load value") = linehaul + accessorials billed to the customer (detention, layover, lumper reimbursement, TONU, on-time bonus, etc.) − late penalties the broker deducts.
- Revenue is recognized on the load's **delivery date** for reporting periods.

### Costs — three levels
Every expense is attached to exactly one level:
1. **Load-direct** — belongs to one load (lumper, tolls on that trip, driver pay for that load).
2. **Equipment** — belongs to a truck or trailer (fuel, repairs, tires, truck payment, plates).
3. **Company overhead** — belongs to no asset (office rent, software, insurance if not split, salaries).

Fixed recurring costs (truck payment, insurance, trailer lease) are entered once as **recurring costs** and generate monthly expense entries automatically.

### Key metrics (for any period)
- **RPM** (revenue per mile) = revenue ÷ total miles
- **CPM** (cost per mile) = all costs ÷ total miles
- **Truck CPM** = (equipment costs of the truck + load-direct costs of its loads + its share of overhead) ÷ truck's total miles
- **Trailer CPM** = trailer equipment costs ÷ miles the trailer moved on loads
- **Overhead allocation** (default): company overhead is split across trucks by miles in the period. Setting: allocate by miles (default) / equally per active truck / don't allocate.
- **Profit** = revenue − costs
- **Load contribution** = load revenue − load-direct costs (incl. driver pay)
- **Load estimated profit** = load contribution − (truck's trailing 90-day CPM excluding driver pay × load total miles). Shown as an estimate and labeled as such.
- **Maintenance CPM** = repair + PM + tire costs ÷ miles (per truck and per trailer).

### Driver pay (MVP) — decided 11/10/2026 with the project owner
There are two kinds of drivers, each set up with their own rule when the driver is created (rules are dated; a new rule starts on a date, old ones stay for history):
- **Owner-operators** keep a percentage of the load value; the rest is the **company fee** (default 12%, set per driver).
  Example statement line: *Load 1042 · value $3,800.00 · −12% company fee −$456.00 · driver $3,344.00*.
  Owner-operators may drive their own truck or rent one from the company (see deductions).
- **Company drivers** are paid a rate per mile (loaded miles, or all miles incl. deadhead), set per driver.

Load value includes broker bonuses and penalties: e.g. broker pays $3,600 for 1,000 miles, +$200 if on time, −$200 if late.
The owner-operator's percentage applies to that final value.

**Driver extras** on a load (e.g. "unloaded the trailer himself" $100) are paid to the driver in full, no company fee.
They are entered on the load by dispatch or accounting.

**Deductions** are free-form per driver, set by the agreement with each driver (amounts differ per driver): a name plus one of
- % of the week's gross (e.g. truck rent 10%),
- a fixed amount per week (e.g. trailer rent $250), or
- **weekly + per mile** (decision of 11/11/2026): an optional fixed weekly amount plus a rate per mile for the miles over a
  number of free miles per week. Example: truck rent $300/week + $0.10/mi over 2,000 mi; a 2,600-mile week → $300 + 600 × $0.10 = $360.
  Miles are **all miles (loaded + empty)** of the week's paid loads; the free miles **start over every week**.
They start on a date and are ended (never deleted), so old statements stay explainable.

**Which rule applies:** the rule in effect on the load's first pickup day (company time zone).

**Weekly statements (Task 4c-2, decisions of 11/11/2026):**
- Pay week is Monday–Sunday in company time. A load belongs to the week of its **first pickup** (appointment), not its delivery
  (picked up Sunday, delivered Tuesday → the earlier week). Without a pickup appointment, its delivery day counts.
- Statement: loads (owner-operator: value − company fee; company driver: miles × rate) → **gross** → −company fee → +extras
  → −deductions → + balance carried in → **net pay**.
- **% deductions** (e.g. truck rent 10%) are taken from the **gross load value, before the company fee** ($3,800 → $380).
  For company drivers, gross is their mileage pay.
- A deduction applies to a week if it is active on any day of that week; fixed amounts are not prorated.
- **Company drivers can have deductions too** (advances, escrow, …).
- If deductions are larger than earnings, **the net goes negative and is carried into the next statement as a debt**.
- Only delivered (or invoiced/paid) loads are paid. A week with loads picked up but not delivered yet, or loads without a pay
  rule, can't be finalized; neither can a week that isn't over. Cancelled loads are not paid.
- **Finalize** stores an immutable snapshot (the numbers are recomputed on the server, never taken from the browser).
  A mistake is fixed by **voiding with a reason** and finalizing again. Weeks are finalized and voided in order, so the balance
  carried forward is always the previous finalized net. A load is paid on one live statement only.
- Owners, admins and accounting see and finalize statements; dispatchers never see pay. Print / Save as PDF from the browser.

On the load page, driver pay is computed live from the rule in effect, with a link to that driver's statement for the week.

Legacy rule shapes (flat per load, % of linehaul only, stop/detention pay) remain readable in the database but are no longer offered in the UI.

### Stops: ZIP lookup and remembered facilities (decision of 11/11/2026)
- **ZIP lookup.** Typing a stop's 5-digit ZIP fills in its city, state and local time zone. All three can still be changed.
  In states with two time zones (e.g. KY, IN, TN, TX) the form asks to check the zone.
  A ZIP that isn't in the list says so, and city and state are typed by hand.
- **Remembered facilities.** Every stop saved with a facility name is remembered for the organization: name, street,
  city, state, ZIP and time zone. Typing in the facility field suggests the matching ones, most used first.
  Picking one fills the whole stop except its appointment.
  - A stop keeps its own copy of the address, so changing a facility never changes past loads.
  - Same name + street + ZIP is one facility.
  - Facilities are never deleted (archive).
  - A screen to manage facilities comes later.

## 4. Modules and screens

Each module lists screens, key fields, business rules and **acceptance criteria (AC)**.

### 4.1 Accounts & organizations
- Sign up with email + password (Supabase Auth); email verification required.
- **Only the platform administrator opens a company** (decision of 12/22/2026): company name, USDOT number, MC number
  (optional), address, time zone. They become its owner, invite the carrier's owner, and leave once that owner has
  joined. Nobody else sees "New organization", owners included; someone who signs up without an invitation is told
  to ask their company for one. The database enforces it (`platform_admins`).
- Owner invites users by email with a role.
- A user may belong to multiple organizations and switch between them.

**Rules** (decided 11/09/2026)
- Only an Owner can grant the Owner role (invite an owner or promote a member). Admins can invite and manage every other role, but cannot change or remove an Owner.
- An organization must always have at least one Owner: the last Owner cannot be demoted, removed or leave.
- Invitations expire after 7 days, are single-use, and can only be accepted by a signed-in user whose verified email matches the invitation. Accepting an invitation to an org the user already belongs to keeps their current role.

**Roles and permissions** (decided 11/27/2026)
- Permissions (fixed list): manage members and roles · edit company settings and see the audit log · view loads ·
  create/edit loads and dispatch · override an overlapping assignment · view / edit customers · view trucks and trailers ·
  add/edit trucks and trailers · change their status · mark them sold · correct meter readings · view / edit drivers ·
  view driver pay, deductions and statements · edit pay rules and deductions · finalize/void statements · add documents ·
  remove documents · see driver pay and contribution on the dashboard.
- Some permissions need another one (editing needs viewing; pay needs viewing drivers); a role must include both.
- Built-in roles: Owner, Admin, Fleet Director, Fleet Manager, Dispatcher, Maintenance, Accounting, Viewer. Their
  permissions can be edited (with "reset to default") except Owner, which allows everything and can't be changed.
  Built-in roles can't be deleted; a role the company made can be deleted while nobody has it.
- Anyone with "manage members and roles" manages members and roles, but can never give a permission they don't have
  themselves, and can only change or remove members whose permissions they fully have. The Owner role stays owner-only.
- Fleet Director / Fleet Manager permissions follow the table approved 11/27/2026: Fleet Director gets members, loads
  (with override), customers (edit), trucks/trailers (add, edit, status), drivers, driver pay and statements, documents
  (add and remove) and pay on the dashboard; Fleet Manager gets loads, customers (view), trucks/trailers (add, edit,
  status), drivers and adding documents. Neither may mark assets sold or correct readings, or edit company settings;
  the owner can tick these for them.

**Two-step sign-in** (decided 12/07/2026, `0016a`)
- Owners and Admins sign in with their password **and** a 6-digit code from an authenticator app (Google
  Authenticator, Microsoft Authenticator, 1Password, Authy). The first time, the app asks them to set it up (QR code or
  key) before anything else; after that it asks for the code at every sign-in.
- The database enforces it: without the code, an owner or admin holds no permission in that company (they see and can
  change nothing), so a stolen password alone opens nothing.
- Other roles sign in with the password only (they can be added later).
- A lost phone is reset by the Fleet Manage Pro team (Supabase dashboard → Authentication → the user → remove the
  factor) after confirming who is asking; there is no self-service reset yet.

**AC**
- A user from Org A cannot see, query or modify any record of Org B (verified by automated tests per table).
- Removing a user immediately revokes access.
- Every role sees only the menus and data its role allows.

### 4.2 Dashboard
Period selector: this week / this month / last month / quarter / year / custom.

Cards: Revenue · Costs · Profit & margin % · RPM · CPM · Total miles · Empty mile % · Loads delivered · Open receivables (and >30 days overdue) · Maintenance due/overdue count · Expiring documents (next 30 days).

Lists: Top 5 and bottom 5 trucks by profit · Top 5 costliest trailers by maintenance CPM · Loads in progress.

**AC**
- All numbers match the Reports module for the same period.
- Loads in under 2 seconds for an org with 50 trucks and 2 years of data.
- Each card links to the underlying list.

**First version built 11/25/2026** (before expenses, invoicing and maintenance exist):
- **Cards:** revenue, loads delivered, total miles, RPM, empty mile %, and for owner/admin/accounting driver pay and
  contribution (revenue − driver pay).
- **Revenue chart:** per day up to a month, per week up to a quarter, per month beyond. It has hover details and a
  table view.
- **Lists:**
  - open loads by status
  - expiring in 30 days (CDL/medical, registration, inspection, insurance, documents)
  - top and lowest trucks by revenue (by profit once expenses exist)
  - loads in progress
  - unassigned loads for the next 7 days
- **Not shown yet:** costs, profit, CPM, receivables and maintenance. They're named as coming, never faked.
- **Menu counts:** Drivers, Trucks and Trailers in the menu show how many drivers or units have something expired or
  expiring within 30 days (the same items as the dashboard list; one driver or unit counts once). Red when at least one is
  already expired, amber when they are only expiring. Driver counts only for those who can see drivers.
- Revenue counts delivered loads on their delivery day in company time.

### 4.3 Customers
Fields: name, type (broker / shipper / both), MC number, contact(s), billing email, payment terms (days), notes, status (active / do-not-use).

**Rules** (decided 11/09/2026)
- Status: Active, Inactive (not working with them now), Do not use (requires a reason; such a customer can't be put on new loads).
- MC number is unique within the company among non-archived customers; names may repeat.
- Customers are never deleted, only archived. Contacts (name, role, email or phone) can be added and removed.
- Owner, Admin, Dispatcher and Accounting edit customers; Maintenance and Viewer read them.

**AC**: cannot delete a customer with loads; can mark inactive.

### 4.4 Loads & dispatch
**Load fields**: internal load #, customer, customer reference / PO #, pickup # per pickup stop, rate confirmation document, linehaul amount (all-in: there is no separate fuel surcharge — decision of 11/12/2026), accessorials (list of type + amount), commodity, weight, equipment type, stops, assigned truck, trailer, driver(s), loaded miles, deadhead miles, notes.

**Stops**: ordered list; each has type (pickup / delivery), facility name, address, city, state, ZIP, appointment window, actual arrival / departure.

**Statuses**: `planned → dispatched → at_pickup → in_transit → delivered → invoiced → paid`, plus `cancelled` (with reason; TONU allowed).

**Screens**
- Load list (filters: status, date, customer, truck, driver). Two views (decision of 12/18/2026):
  **Active** (opens by default) and **Lazy loads**, the archive, newest first, 50 at a time with "Load more".
  The owner wants only **paid** (and cancelled) loads in Lazy loads. Until invoicing exists nothing can be invoiced or
  paid, so for now **delivered** loads go there too; once invoicing is built, Delivered and Invoiced stay in Active.
  A search on one view says when the other has matching loads; a link to a status opens the view that holds it.
- New/edit load: **"+ New customer"** next to the customer opens a short form (name, type, MC #, billing email,
  phone) for whoever may edit customers. The customer is saved active with 30-day terms and picked on the load
  (decision of 12/22/2026); the rest is filled in on the customer's page.
- Load detail (all info, documents, expenses, status history, profitability box).
- Dispatch board: trucks as rows, days as columns, loads as blocks; shows unassigned loads. Drag a load onto a truck to assign (MVP may use a select instead of drag-and-drop if needed).

**Rules**
- A truck or driver cannot be on two overlapping loads (warn, allow override by Admin/Owner with reason).
- Moving to `delivered` requires actual delivery date and miles; triggers driver pay calculation.
- Moving to `invoiced` creates an invoice (see 4.10).
- Every status change creates a `load_events` record (who, when, from, to).

**Decisions** (11/10/2026)
- Load numbers are assigned automatically per company (1001, 1002, …), are unique, and can't be typed or changed by hand (decision of 11/12/2026, replacing "can be changed").
- Each pickup stop has a **Pickup #** (the shipper's pickup number); deliveries don't (decision of 11/12/2026).
- Status moves forward freely. Moving back (or reactivating a cancelled load) is allowed for Owner, Admin and Dispatcher with a required reason, recorded in the load history. A delivered load must be moved back before it can be cancelled.
- Stop appointments are entered in the facility's local time; the time zone is suggested from the stop's state and can be changed.
- Dispatching needs a truck, a driver, a pickup and a delivery. A do-not-use or archived customer, a sold/archived truck or trailer, and an inactive driver or one with an expired CDL/medical card can't be put on an open load.
- Overlap check uses each load's window (earliest appointment → latest appointment). Dispatchers are blocked; Owner/Admin can save with a reason, recorded in the history.
- Revenue counts accessorials only when they are billed to the customer.
- Dispatch board (decided 11/10/2026): 7 days from today with previous/next week; days are in the company's time zone.
  Assignment from the board is by choosing truck and driver for each unassigned load (no drag-and-drop yet);
  the same overlap rule applies.

**AC**
- Dispatcher can create a 2-stop load and assign it in under 1 minute.
- Load detail shows revenue, direct costs, contribution, estimated profit and RPM.

### 4.4a Dispatch teams and visibility (decisions of 11/30/2026)
- **A driver has a dispatcher** (any member of the company). A dispatcher sees only their own drivers and the trucks
  those drivers use as their default truck. Trailers stay visible to everyone who sees the fleet (they move between
  trucks all the time).
- **Dispatch teams**: a team has a name, a leader and dispatchers; a dispatcher is on one team at most. The leader sees
  the drivers and trucks of every dispatcher on the team and can move drivers between them (and to themselves).
  A team leader is simply a member set as a team's leader; there is no separate role.
- **Taking and releasing dispatchers** (decision of 12/01/2026): a team leader takes dispatchers who are on no team into
  their own team and releases them ("My team"). A dispatcher on a team can't be taken by another leader until their
  leader (or an owner/admin) releases them. Leaders can't rename, delete or re-lead teams.
- **Who sees everything**: the permission "See all drivers, trucks and loads". Every built-in role has it except
  Dispatcher. Existing custom roles kept it when it was introduced.
- **Who manages teams**: owners and admins ("Manage dispatch teams"): create, rename and delete teams, choose leaders
  and dispatchers, and give any driver to any dispatcher (Settings → Members → Dispatch teams tab; the driver's page).
- A driver without a dispatcher, and a truck no visible driver uses, are seen only with "See all". A driver added by
  someone who doesn't see all is theirs. When a member is removed, their drivers are left without a dispatcher.
- What hangs off a truck or driver follows it: readings, work orders, PM, tires on it, documents, pay. Spare tires and
  trailer maintenance stay visible.
- The database enforces all of this (RLS), not only the screens.
- **Loads** (0011d): a load has a dispatcher. A load made by a dispatcher is theirs. Old loads stay with the old
  dispatcher when a driver moves.
- **Open loads** (decision of 12/01/2026, 0011e, replacing "takes the first driver's dispatcher"): a load made by someone
  who sees all (owner, admin, …) has no dispatcher. It is open: it shows on the dispatch board under "Open loads", every
  dispatcher sees it and any of them can take it ("Take load"); the first one gets it. Until it is taken, a dispatcher
  can look at it but not change it. Putting a driver on it doesn't give it a dispatcher. Owners/admins can still give
  it to someone or make a load open again on the load's page. The
  team leader (within the team) and owners/admins change a load's dispatcher on the load's page; it's in the load's
  history. A dispatcher sees only their loads (a leader: the team's) on the list, the board, the dashboard and search.
- The overlap warning still checks every open load of the company, so a truck or driver can't be double-booked
  through a load the dispatcher can't see (only the other load's number is shown).

**AC**
- A dispatcher can't see another dispatcher's drivers or trucks, in lists, by address, or in search.
- A team leader sees the whole team and can move a driver from one of their dispatchers to another.
- A user from another company sees none of it.

### 4.5 Trucks
Fields: unit #, VIN, year, make, model, plate + state, ownership (owned / financed / leased), purchase date & price, current odometer, status (active / in shop / out of service / sold), assigned driver, registration expiry, annual inspection date, insurance expiry, notes, documents.

Truck detail tabs: Overview (profit, RPM, CPM, maintenance CPM for selected period) · Loads · Expenses · Maintenance · Documents.

**Rules** (decided 11/09/2026)
- Unit numbers are unique per company among non-archived trucks; trucks and trailers have separate numbering (truck 101 and trailer 101 may both exist). VINs are unique among non-archived trucks.
- Trucks and trailers are never deleted, only archived (history and costs stay). Archiving frees the unit number and VIN.
- VIN: 17 characters, no I/O/Q (required for trucks, optional for trailers). A wrong check digit is shown as a warning only.
- **VIN auto-fill (trucks and trailers):** once 17 valid characters are typed, the VIN is looked up in NHTSA's free
  public decoder (vPIC). It fills year, make and model (trucks), or year, make, type and length (trailers). Only empty
  fields (or form defaults) are filled; anything the user typed stays, and everything stays editable. Trailer type is
  filled only when the decoder is certain (flatbed, reefer, step deck); "van" can be dry or reefer, so it is left to
  the user. A VIN that belongs to the other kind of vehicle fills nothing and shows a warning. If the VIN is unknown
  or the service is down, the form says so and works by hand.
- Sold assets are read-only and will not be offered for load assignment. Only an Owner or Admin can mark an asset sold or change a sold status.
- Dispatchers can change the status of trucks and trailers, nothing else.
- Inspections: the user enters the date of the last inspection and how long it is valid (3, 6, 9 or 12 months; default 12). The due date is computed from those two and flagged 30 days ahead.
- Odometer, hubodometer and reefer hours are kept as a history of readings. A reading lower than the current value is a correction: Owner/Admin only, with a reason, and audited.

**AC**: odometer can only increase (correction requires Admin and is audited); expirations within 30 days create alerts.

### 4.6 Trailers
Fields: unit #, VIN, year, make, type (dry van / reefer / flatbed / step deck / other), length, plate + state, ownership, hubodometer reading (optional), status, registration expiry, annual inspection date, reefer unit hours (reefer only), notes, documents.

Trailer miles: sum of total miles of loads the trailer was assigned to, plus manual hubodometer readings if entered.

Trailer detail: maintenance history, tires by position, maintenance CPM, total cost of ownership, loads.

**AC**: trailer maintenance CPM is visible per trailer and comparable across the fleet.

### 4.7 Drivers
Fields: name, phone, email, type (company driver / owner-operator / team), hire date, status, CDL number + state + class + expiry, medical card expiry, pay rule (see §3), default truck, default trailer, emergency contact, documents.

**Rules** (decided 11/09/2026)
- Drivers are never deleted: set status Inactive/Terminated, or archive.
- Pay rules are history. A raise is a new rule with an "effective from" date; a rule that is already in effect can't be changed or deleted (only future rules can). The rule used for a load is the latest one effective on or before the delivery date.
- Team drivers: each driver is paid with their own rule on the load's miles (e.g. $0.32/mi × all miles each); the rate is not split.
- The default truck is set on the driver; a truck shows the drivers who have it as default (two for a team).
- Equipment is tied to the driver (decision of 11/12/2026): the driver also has a default trailer. On a load (and on the
  dispatch board), picking the driver fills in their truck and trailer; picking a truck first suggests its driver and that
  driver's trailer. A truck or trailer chosen by hand is kept. On the load form, Assignment comes before Stops.
- Who sees pay: Owner, Admin, Accounting. Dispatch and Maintenance see drivers without pay; Viewers see no drivers.

**Qualification file** (decisions of 12/03/2026, 0012a)
- Driving: OTR, Regional or Local (besides company driver / owner-operator / team).
- W-2 or 1099 (0012b): a new driver starts as W-2 and follows the type to 1099 for owner-operators until chosen by
  hand. Existing owner-operators became 1099; other existing drivers are left for the company to set.
- CDL endorsements (H hazmat, N tank, P passenger, S school bus, T doubles/triples, X tank + hazmat) and restrictions
  (E, K, L, M, N, O, V, Z), as printed on the license.
- MVR and Clearinghouse limited query: the date of the last one; each is due again 12 months later (49 CFR 391.25,
  382.701) and warns at 60 and 30 days like the CDL. Missing until entered. PSP: the date it was run at hiring, never due.
- Hazmat endorsement expiry (tracked for H or X drivers), TWIC card and passport expiry (when entered).
- Driver documents with an expiry date count toward the driver's compliance too.
- Only an expired CDL or medical card blocks putting the driver on a load; everything else warns.
- **DQ checklist** (12/03/2026, 0013a): the driver page lists the documents every driver should have (application, CDL
  copy, medical card, MVR, PSP report, Clearinghouse query, pre-employment drug test, road test certificate, previous
  employer verification), each "Missing" or "On file" with an Upload button that uploads that type directly.

**AC**: CDL and medical card expiry produce alerts at 60 and 30 days and on expiry; assigning an expired driver to a load shows a blocking warning.

### 4.8 Expenses
Fields: date, category, amount, vendor, payment method, level (load / truck / trailer / company) + linked record, description, receipt document, fuel-only fields (gallons, price per gallon, state, odometer).

Categories (editable list, defaults): Fuel · DEF · Driver pay · Repairs · Preventive maintenance · Tires · Truck payment/lease · Trailer payment/lease · Insurance · Permits & licenses · Tolls · Lumper · Parking · Factoring fees · Office & software · Salaries · Other.

Recurring costs: amount, category, level + linked record, frequency (monthly / weekly / yearly), start/end date.

**AC**
- Expenses are never hard-deleted; void requires a reason and is audited.
- A fuel expense with gallons and odometer updates truck MPG statistics.
- Totals by category and by level match the Reports module.

### 4.9 Maintenance
**Work orders**: asset (truck or trailer), date opened/closed, type (repair / preventive / inspection / breakdown / tire), odometer or hubodometer, vendor or in-house, line items (parts, labor, description, cost), downtime days, documents. Closing a work order creates the matching expense(s) automatically.

**Preventive maintenance (PM) schedules**: per asset or per asset type; interval by miles and/or days (and reefer hours); last done; next due. Status: OK / due soon (default 10% of interval or 14 days) / overdue.

Default PM templates (editable): truck oil & filter service, truck annual inspection, trailer annual inspection, trailer brake & wheel-end service, reefer service.

**Tires**: tire record with brand, size, DOT code, purchase date, cost, status (in service / spare / retread / scrapped), current asset + position (e.g. axle 2 left outer), tread depth readings with date. Moving a tire between assets is recorded.

**Decisions of 11/30/2026**
- Vendors are picked from the company's list; a vendor that isn't on it is added on the spot ("+ Add vendor")
  from the work order form. A work order is done by a vendor or in house, never both.
- Opening a work order puts the truck or trailer "In shop"; closing or voiding the last open one puts it back to
  "Active". Sold and out-of-service assets are left alone.
- No parts inventory: parts are lines on the work order (this is not a shop system).
- Work orders are numbered automatically (WO-1001, …). Lines can change only while the work order is open;
  closed and voided work orders are read-only. Work orders are never deleted: void with a reason.
- Downtime defaults to the days between opening and closing; it can be changed when closing.
- Until expenses exist (Task 5), a work order's cost lives on the work order and counts toward maintenance cost.
  Closing will create the expense once expenses are built.
- Mileage-based PM uses an estimated odometer: the last reading plus the miles of loads delivered since; every
  closed work order with an odometer corrects it. (Built with PM schedules.)
- Tires: dual tires by default; a position can be marked single (wide single). (Built with tires.)

**PM schedules** (built 12/01/2026, `0006b_pm_schedules`)
- Default templates per company, editable on Maintenance → PM templates: Oil & filter service (trucks,
  25,000 mi or 180 days), Brake & wheel-end service (trailers, 50,000 mi or 365 days), Reefer service (reefer
  trailers, 1,500 h or 365 days). The annual DOT inspection is not a PM template: it stays a compliance date on
  the asset.
- Every active truck / trailer / reefer trailer gets a schedule for each template that applies to it, including
  assets and templates added later. Turning a template off hides its schedules.
- Due = last service + interval, whichever interval comes first; never stored, so changing an interval applies at
  once. Due soon: within 14 days or 10% of a miles / hours interval. "No service recorded" until a service is
  recorded ("Record service") or a linked preventive work order is closed.
- Estimated miles: the newest of the last odometer / hubodometer reading and the odometer of the last closed work
  order, plus loaded + empty miles of loads delivered after that day. Reefer hours: latest reading only.
- A preventive work order can be linked to one PM service of its own truck or trailer; closing it records the
  service (its odometer, or the estimate when none was entered).
- Shown on Maintenance → PM schedule (overdue first, filter by status), on each asset's Maintenance tab and on the
  dashboard (overdue and due soon).

**Tires** (built 12/01/2026, `0006c_tires`)
- Positions: truck steer left/right + drive axles 1–2 with duals (outer/inner, left/right) = 10; trailer axles 1–2
  with duals = 8. "Wide single tires" on the asset (drive axles on a truck, all axles on a trailer) gives one tire per
  side. An asset can't switch while tires sit on positions that would disappear.
- New tires are spares. A spare is mounted on a free position; a mounted tire is moved (trading places with a tire
  already there), removed back to spares, to the retreader or scrapped; a tire back from retread is a spare again.
  Tread checks and repairs (with cost) at any time; only an unmounted tire is scrapped.
- Every step is an event with date, miles, position and cost, so the history shows every asset and position.
- Cost per mile of a tire = (purchase + repairs + retreads) / miles run, where miles run are counted from each
  mounting to its removal (to the estimated miles now while mounted).
- Low tread is flagged at 6/32" on steer tires and 4/32" on others.
- Permissions: "View work orders and maintenance costs" and "Open, edit, close and void work orders" (role
  matrix: everyone views; owner, admin, maintenance, Fleet Director and Fleet Manager edit).

**AC**
- Overdue PM appears on the dashboard and on the asset.
- Maintenance CPM per asset is computed from closed work orders and tire costs.
- Tire history shows every position and asset the tire has been on.

**Issues** (decisions of 12/04/2026, 0014a)
- A defect reported on a truck or trailer: what's wrong, details, priority (Critical / High / Medium / Low), odometer
  if known; numbered ISS-1001… per company; dated and signed by the reporter.
- Everyone who sees the truck or trailer can report one (a dispatcher on their own trucks and any trailer).
- Maintenance editors handle them: edit an open issue, **Create work order** (prefilled with the asset and the
  problem, linked), resolve with an optional note, dismiss with a required reason, reopen.
- Closing the linked work order resolves the issue ("Fixed on WO-…"); voiding it puts the issue back to open.
- Fleet → Issues (open first, most urgent first), the issue page, open issues on a truck's or trailer's Maintenance
  tab, and "Fixes ISS-…" on the work order. Issues are never deleted.

**Inspections** (decisions of 12/04/2026; module not built yet, only its place in the menu)
- Which inspections to record (annual DOT, roadside, DVIR) is decided later.
- Defects found are only noted on the inspection; an Issue is reported by hand when something needs fixing.
- An out-of-service finding is only recorded; it doesn't change the truck's or trailer's status.

**Warranties** (decision of 12/07/2026)
- A warranty on a truck or trailer: what it covers (Base / whole unit, Engine, Aftertreatment, Transmission, Drivetrain,
  Reefer unit, Tires, Other), a short description, who gives it (dealer or manufacturer, from the vendor list), the
  warranty #, the start date, and the end: a date and/or a mileage (reefer units also engine hours). Whichever comes
  first ends it.
- Status is computed, not stored: Not started, Active, **Expiring soon** (within 60 days, 10,000 miles or 500 hours),
  Expired, Voided. Miles are measured against the estimated odometer / hubodometer, hours against the last reefer
  reading; a mileage limit without any reading can't end it.
- Maintenance readers see them (a dispatcher only on their own trucks); maintenance editors add, edit and void (reason
  required, kept read-only, never deleted).
- **Opening or editing a work order** on a truck or trailer with an active warranty shows "Under warranty: check before
  paying for this repair". The work order can be marked as a **warranty repair** (which warranty, claim #); the
  warranty page lists its repairs. The full claim workflow (submitted / approved / paid back) is not built.
- Fleet → Warranties (Active, Expiring soon, Expired, All; search), the warranty page, and a Warranties card on a
  truck's or trailer's Maintenance tab.

**Menu and vendors** (decisions of 12/04/2026)
- The menu has a **Safety** group (Drivers, Trucks, Trailers: Safety enters and keeps them) and a **Fleet** group for
  maintenance with submenus, Fleetio-style: Assets › Trucks, Trailers (the same pages as under Safety); Services ›
  Work orders, PM schedule, PM templates; Tires; Vendors. Grouping by team makes it easier later to decide which
  members see what. Entries are added as their modules are built (Issues, Inspections, Fuel, Warranties, Insurances,
  Carrier terminals, Reports); Parts & inventory stays out (not a shop system, decision of 11/30/2026).
- Vendors page: every vendor with its work orders (link to the filtered list), open ones, what was spent (closed work
  orders only) and the last visit; add, edit, archive / restore.

### 4.10 Invoicing & receivables
- Invoice created from one load (MVP; multi-load invoices later).
- Invoice #, date, due date (from customer terms), line items from load revenue, PDF generated with company info.
- Status: draft / sent / partially paid / paid / voided.
- Record payments (date, amount, method, reference). Factored invoices: mark as factored, record factoring fee as expense.
- Aging report: current / 1–30 / 31–60 / 61–90 / 90+ days.

**AC**: invoice totals always equal load revenue at the time of invoicing; changes after invoicing require voiding and reissuing.

### 4.11 Reports
All reports have period filter and CSV export.
- Profit & loss (company) by month
- Profitability by truck (revenue, miles, RPM, CPM, profit, margin)
- Profitability by driver
- Profitability by customer / lane (origin state → destination state)
- Load profitability list (contribution and estimated profit)
- Trailer cost report (maintenance CPM, tire spend, total cost)
- Maintenance spend by asset and category
- Fuel report (gallons, spend, MPG by truck)
- Receivables aging

**AC**: every report number can be traced to underlying records (click-through).

### 4.12 Documents
Upload PDF/JPG/PNG (max 20 MB) to Supabase Storage; link to load, truck, trailer, driver, expense, work order or company. Types: rate confirmation, BOL, POD, invoice, receipt, registration, insurance certificate, inspection report, CDL, medical card, other. Optional expiry date → alerts.

**AC**: files are private per organization (Storage policies), accessed via short-lived signed URLs.

**Built 11/23/2026 for drivers, trucks and trailers** (loads, expenses, work orders come later):
- **Types.** Driver: CDL, medical card, MVR, drug test, application, other. Truck: registration, insurance, annual
  inspection, lease/title, IFTA/permits, other. Trailer: registration, annual inspection, lease/title, other.
- **Files.** PDF, JPG and PNG only (no HEIC), up to 20 MB. Optional expiry date: expired or due within 30 days is
  flagged in the list.
- **Who.** For now, a document is seen by whoever sees the driver, truck or trailer. Everyone but viewers adds documents.
  Those with "remove documents" remove them, which archives the record and keeps the file. Final roles are decided with the users work
  (owner's decision).

### 4.12a Global search (decision of 11/25/2026)
One search box at the top of the menu, on every page (press "/" to jump to it). It finds:
- **loads** by load #, pickup #, customer ref/PO # or a stop's city;
- **drivers** by name (every word counts: "james car"), phone or CDL #;
- **trucks and trailers** by unit #, VIN (or part of it) or plate;
- **customers** by name or MC #.

Each list also has its own search box (same rule: every word must match), kept in the URL (`?q=`):
- **Loads:** load #, pickup #, PO, facility, city, customer. Searches all loads, not only the newest.
- **Trucks:** unit #, VIN, plate, make/model. **Trailers:** unit #, VIN, plate, type.
- **Drivers:** name, phone, email, CDL #, truck. **Customers:** name or MC # (since Task 3c).
- **Dispatch board:** a truck row stays when the truck or its driver matches (with all its loads) or one of its
  loads matches (only those loads); unassigned loads are filtered too. The search stays when changing weeks.

**Date pickers (decision of 11/25/2026):**
- **Loads:** "Pickup from / to" (any day, month and year, company time). The same day in both fields gives that day's
  pickups; a reversed range is swapped.
- **Dispatch board:** "Week starting" opens the 7-day board at any chosen day within 5 years. The search is kept.

Results are grouped loads → drivers → trucks → trailers → customers. Arrow keys and Enter open a result. Each role finds
only what it may see (e.g. viewers find no drivers).

### 4.13 Alerts
Generated daily and shown in an alert center + dashboard:
expiring registrations, inspections, insurance, CDL, medical cards · PM due/overdue · invoices overdue · loads delivered but not invoiced after 2 days.
Email digest (daily, opt-in) for Owner/Admin.

### 4.14 CSV import
Templates for trucks, trailers, drivers, customers, expenses. Preview with validation errors before import. Import is all-or-nothing per file.

### 4.15 Comments (decisions of 12/03/2026, 0013b)
- A Comments section on every driver, truck, trailer and load page.
- Everyone who can see the record can comment on it (dispatch visibility applies: a dispatcher comments on their own
  drivers, trucks and loads, on trailers and on open loads). A comment shows who wrote it and when.
- Comments can't be edited. Only an owner can delete a comment; it is hidden for everyone, kept in the database and
  the deletion is in the audit log.

### 4.16 Bank accounts (rule decided 12/07/2026; nothing is stored yet)
The app doesn't store bank accounts today. When it does (driver or owner-operator payouts, carrier or factoring
payment details), changing where money goes is the most common fraud in trucking, so:
- A new or changed bank account is **pending** until a **second member** with the right permission approves it (not
  the person who entered it), or the owner confirms it after calling the payee on a phone number already on file
  (never one given in the change request).
- No payment goes to a pending account; payments keep going to the old one, or wait.
- The change is announced by email to the **old** address on file (and the company owners), saying what changed,
  when and by whom, without showing the full account number.
- Only the last 4 digits are ever shown; every change and approval is in the audit log; accounts are never
  hard-deleted.

### 4.17 Insurance (go-ahead of 12/08/2026, 0017a)
- **Policies belong to the company:** coverage (auto liability, physical damage, cargo, general liability,
  non-trucking liability / bobtail, trailer interchange, occupational accident, workers' comp, other), insurance
  company, policy #, effective and expiration dates, limit, deductible, premium per month or per year, agent (name,
  phone, email), notes. Money in cents. The premium is information only until expenses exist.
- **Status is computed:** not started, active, expiring soon (60 days before), expired (from the expiration date: US
  policies end at 12:01 AM that day), voided.
- **Trucks and trailers on a policy (schedule of autos):** checked in bulk with the date added; taken off with a date
  and then kept as history. A unit is on a policy once at a time.
- **Missing coverage:** a truck not on an auto liability or physical damage policy in force, or a trailer not on a
  physical damage one, is listed on the Insurance page and noted on its own page. A coverage the company has no
  policy for at all is not flagged (it may be insured elsewhere or not entered yet). Owner-operators often carry their
  own physical damage, so this is a prompt to check, not an error.
- **Dashboard:** policies expiring within 30 days, and policies expired in the last 30 days with no policy of the same
  coverage in force (not renewed), are in "Expiring in 30 days".
- **Who:** own permissions `insurance.view` / `insurance.edit` (premiums and limits are financial). Owners and admins
  have them by default; the owner can give them to another role (e.g. safety).
- **Never deleted:** void with a reason (entered by mistake), then read-only; every change is audited.
- **Not yet:** the policy PDF is attached through Documents later; the truck's own "Insurance expires" date stays as is
  for now (to be replaced by the policies once the owner has entered them).

## 5. Non-functional requirements
- **Security**: RLS on all tables; role checks server-side; audit log for create/update/void on financial and asset records; HTTPS only.
  Bank account changes follow §4.16. Packages are kept free of known vulnerabilities (Dependabot, `npm audit` in CI).
- **Performance**: list pages < 1.5 s, dashboard < 2 s at 50 trucks / 2 years of data.
- **Reliability**: daily database backups (Supabase), tested restore procedure before first paying customer.
- **Data ownership**: owner can export all data as CSV at any time.
- **Browser support**: latest Chrome, Edge, Safari; usable on a tablet; phone layout is "view-friendly", not optimized.
- **Time zones**: store UTC; display in organization time zone; stops use the facility's local time.

## 6. Pricing (to validate with pilots)
| Plan | Price |
|---|---|
| Starter (1–4 trucks) | $99 / month |
| Growth | $199 + $15 per truck / month |
| Professional | $399 + $18 per truck / month |

Pilot customers: free for 90 days in exchange for weekly feedback.

## 7. Open questions (answer through customer interviews)
1. Do target carriers do their own invoicing or use factoring for most loads?
2. Is "profit per truck" the number owners care about most, or cash flow?
3. How do they track trailer maintenance today (if at all)?
4. Which ELD provider do they use? (decides first integration in Phase 2)
5. Would they pay more for automatic fuel card import?
6. Do dispatchers need to see load revenue?
