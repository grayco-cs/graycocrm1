# Positions — plan (audit + design, no code yet)

Owner's goal: "have the ability to add any position I want even if it's created and have all the back end work to be able
to grow this company with this CRM without major editing in the future."

So: an Owner creates a **position** (title, department, company, reports-to), ticks its **permissions** from a fixed catalog,
picks its **data scope**, and says which **routing slots / alerts / approval queues** it can fill. No code edit for a new
position. Today's roles become **built-in presets** that reproduce today's behavior exactly.

Machine-readable inventory and catalog: `docs/positions-catalog.json` (85 capabilities, 4 scope areas, 17 presets,
14 routing slots, 12 notification kinds). Titles only, no people, no secrets, no live data.

---

## 1. Audit — where a role decides behavior today

Counts are from `origin/main` at 2650990 (r140). "Sites" = textual occurrences; several per line are counted.

### 1.1 Where the identity comes from (five sources, read in different places)

| Source | Field(s) | Written by | Read by |
|---|---|---|---|
| `gc_staff` (Supabase table) | `role` ('admin' / 'staff'), `active`, `payroll`, `profile` (estimator, insurance, mitigation, super, pm, apm, office, field, marketing), `mkt_active` | `staff-admin.js` only (service key, admin only) | sign-in (`S.role`, `S.profile`), every server staff check, every SQL rule |
| `gc_kv` key `users` (the people list) | `role` (free text: Admin, Project Manager, Estimator, Office…), `payType` ('owner'), `title` / `jobTitle` ("Owner 1"), `assistsPm`, `ccName` | admins (a trigger keeps a non-admin's own role edits out) | ~130 local client checks, the compiled React bundle, `owners.js`, `notifyprefs.roleOf`, `emergency.js`, `estimator.js`, `office-full-access.sql` fallback |
| `OWNER_EMAILS` / `LEAD_ADMINS` / `STAFF_EMAILS` (Netlify env) | e-mail lists | Netlify settings | `_lib/staff-role.js`, 15 functions |
| Seats in gc_kv | `gc_owner_roles` {owner1, owner2}, `gc_senior_pm`, `gc_team_settings` {apmCanApprove, leadRoles.insurancePm / roofingMgr}, `gc_lead_inbox_settings.estimator`, call order slots, LSA default PM, on-call rota, `gc_sms_alerts.people[email]` (text / mail / approval duties) | admins | routing, alerts, approvals |
| The device | `_fieldmode` class (DEVMODE: phone → GrayCo Field, computer → Desk) | the device | 242 sites; **not a role** — positions only add "may open the Desk" |

### 1.2 Client (`index.html`, 289k lines)

| What | Sites | Notes |
|---|---|---|
| `isAdmin()` calls | ~844 | through **132 separate local `function isAdmin()` definitions** with at least four meanings (below) |
| `realAdmin()` | 106 | strict gc_staff admin (bypasses View as) |
| `_gcIsOfficeFull()` | 102 | OFFICEFULL: office profile / role, else the people-list role |
| `isOffice` (local fns: 41 defs) | 185 | regexes on role / name / e-mail (`/office|bookkeep|accounting|reception/`, `^office@`) |
| `isOwner` (14 defs) | 87 | `payType === 'owner'` or `role === 'Admin'` |
| `isMM(` (16 defs) | 75 | Marketing Manager (`__GC_AUTH__.marketing()`) |
| `canSee(` / `canMoney(` / `isAdminLike(` | 88 / 26 / 37 | local money / visibility gates |
| `isPM` / `isPm` / `isPmRole` / `isSuper` / `isEst*` / `isIns` | ~80 | role-string regexes |
| `_gcRP` (role profiles: menu, home, field view, View as) | 257 | `PROFILE_ROLE`, `TAILORED`, `MM_TABS`, `VIEWAS` tables |
| `_gcVAS` (View as) | 185 | some local isAdmin() answer *false* while previewing |
| `_gcRoleHolders` (Owner 1/2, Office, Lead Estimator, PM, APM, Super, Marketing, Mitigation holders) | 73 | client twin of `_lib/owners.js` + role regex TESTS |
| `_gcLeadRoles`, `_gcBidRole`, `_gcDefEst` | 59 / 56 / 38 | lead routing (twins of `_lib/lead-roles.js`, `bid-role.js`, `estimator.js`) |
| `payType` | 519 | mostly payroll math; ~60 are "owner" checks |
| role string literals | 'Admin' 156, 'Project Manager' 61, 'Office' 61, 'Subcontractor' 42, 'Estimator' 27, 'Marketing Manager' 20, 'Superintendent' 19 … | several role lists: `BASE_ROLES` (Employees picker), `ROLES` ×5 (training, hiring packet, ESTFLOW defaults, my-roles…) |
| Compiled React bundle (10 very long lines) | ~30 | `role==="Admin"` ×23, `role!=="Admin"` ×2, `role==="Project Manager"` ×3, `payType==="owner"` ×4 — **cannot be hand-edited**; must be fed a projected `role` |
| `__GC_SEC2` (key classes mirrored from SQL) | 43 | OFFICE_READ / OFFICE_WRITE lists must match the SQL |

The 132 local `isAdmin()` bodies fall into these families (heuristic classification of the bodies):

| Family | Defs (approx.) | Meaning |
|---|---|---|
| A. `__GC_AUTH__.isAdmin()` only | ~30 | strict: gc_staff role admin |
| B. A **or** `_gcIsOfficeFull()` | ~20 | admin or full office |
| C. A, else people-list `role`/`payType` regex | ~20 | admin, with a spoofable fallback while sign-in is unknown |
| D. people-list only, some **include `/office/i`** | ~22 | e.g. `payType owner \|\| role==='Admin' \|\| /office/i` — office counts as admin here |
| E. View-as aware (returns false or the previewed role while previewing) | ~9 | |
| F. other (`P().isAdmin()`, `kit()`, `C().admin`, `__GC_SEC2.access().admin`) | ~10 | |

So "admin" does not mean one thing today. Any migration has to keep each family's answer, not merge them.

Rough split of the ~844 `isAdmin()` sites by what they guard (keyword near the call): team / access / employees ~223,
money ~156, marketing ~133, settings / automations ~129, leads / bids / estimates ~54, payroll ~53, approvals ~42,
jobs ~35, schedule / field ~8, portal ~4, subs ~4.

### 1.3 Server (`netlify/functions`, 147 functions + 190 `_lib` modules)

| What | Files / sites | Notes |
|---|---|---|
| `gcStaffAuth(event)` | **43 copy-pasted definitions**, 57 files, ~100 calls | returns `{ok, email, role, name}` from gc_staff; any active staff passes |
| `isAdmin(` / `isOfficeOrAdmin(` / `officeOrAdmin(` / `withOffice(` | 40 / 7 / 10 / 2 files | `_lib/staff-role.js` (AUTHFIX: admin\|owner role, OWNER_EMAILS), `_lib/office-access.js` |
| Raw role tests | `role === 'admin'` 9 files; `/office/i` ~45 regexes; `/^admin$/i` 16; `/estimat/` 18; `/mitig/` 4; `/marketing/i` 6 | |
| Marketing (restricted audience) | `_lib/mm.js` `auth` / `orStaff` (6 files), `isMarketingRow` | not active staff by construction; answers redacted in soc.js / mm.js |
| Payroll | 6 files (`adp.js`, `paystubs.js`, `staff-admin.js`, `brain.js`, `envcomp.js`, `mail-sent.js`) | `gc_staff.payroll` |
| Approvals routing | `_lib/office-kinds.js` (OFFICE_KINDS ~70 kinds, ADMIN_ONLY_KINDS + ADMIN_ONLY_RE), `apprping.js`, `auto-digest.js`, `approval-escalate.js`, `appr-noon.js` | office takes customer kinds as final; admin-only regex for money / staff / delete |
| Notification defaults | `_lib/notifyprefs.js` `roleOf()` (regex on role / title / profile) → `defaults()`; DUTIES (cust, admin, pm, costs, payroll, feed) | per-person overrides in `gc_sms_alerts` |
| Seats / routing | `owners.js` (Owner 1/2), `people.js` (Senior PM, APM), `estimator.js` (Senior Estimator), `lead-roles.js` (Senior Insurance / Roofing PM), `callorder.js` (office, owner1, owner2, gm, leadpm; kinds senior / mitigation / oncall), `emergency.js` (mitigationMgrs, officeOf), `smsalert.js` (LSA rater / default PM — **being changed on claude/lsamm**), `msgroute.js`, `bid-role.js`, `claim-lead.js` | |
| External audiences | `subportal.js`, `sub-accounts.js`, `portal*.js`, `gc-portal.js`, `agency.js` | subs, customers, GCs, agencies have their own sign-ins — **out of scope** for positions |

### 1.4 SQL (RLS, Supabase)

| File | Functions / rules |
|---|---|
| `security-prepare.sql`, `security-lockdown.sql` | `gc_staff` (role admin/staff), `gc_is_staff()`, permissive `gc_staff_all` on gc_kv / app_data |
| `security-data.sql` | `gc_is_admin()`, `gc_can_payroll()`, `gc_kv_class(key)` → staff / admin / adminwrite / payroll / users / server, restrictive `gc_sec2_*` rules, users vs users_private split, `gc_my_access()` |
| `role-profiles.sql`, `team-roles.sql`, `marketing-role.sql` | `gc_staff.profile` + check-constraint list of profiles; payroll only admin/office; `gc_is_marketing()`, marketing shape (active=false) and its 4-key read rule |
| `office-full-access.sql` | `gc_is_office_full()` (profile, else people-list role `^office`), `gc_office_can_read/write(key)` lists, `gc_admin_kv` cash rows |
| `timeclock-access.sql` | `gc_tc_ok(key)`: own time-clock key or payroll |
| also | `admin-data.sql`, `payroll-stubs.sql`, `storage-setup.sql`, `subportal-setup.sql`, `bigplans.sql`, `roofscout-setup.sql`, `training.sql`, `automation-pause.sql`, `google-tokens.sql` use `gc_is_admin` / `gc_is_staff` / `gc_can_payroll` |

Note: there is no `payroll-access.sql`; payroll rules live in `security-data.sql` (+ `payroll-stubs.sql`, `timeclock-access.sql`).
Two older SQL files hard-code one person's e-mail as a seed; `positions.sql` must not.

**Most important structural fact:** almost all business data (projects, leads, estimates, invoices…) lives in **one gc_kv
row per collection** (chunked JSON arrays). RLS can gate a *key*, never a *record*. So "own / team / company" data scopes
**cannot be enforced by RLS** without moving reads behind the server (the way the Marketing Manager already works).

---

## 2. The model

### 2.1 Three things, kept separate

1. **Capabilities** — what a person may do. Fixed catalog in code (85 today, grouped in 14 areas; `docs/positions-catalog.json`).
   Adding a capability is a code change; adding a *position* never is.
2. **Data scope** — how much they see, per area: `leads`, `jobs`, `money`, `people` ∈ `own` / `team` / `company` / `all`.
   - own = records where I am owner / PM / APM / super / estimator / co-assignee;
   - team = own + everyone below me in the reports-to tree + PMs I assist;
   - company = records whose `companyId` is one of the position's companies (`window._gcCo`, MULTICO);
   - all = every company.
3. **Routing slots** — single seats or groups that receive work: Owner 1, Owner 2, the owners, GM, Office, Senior PM,
   Senior Estimator, Senior Insurance PM, Senior Roofing PM, Mitigation Manager, On call, LSA rater, LSA default PM,
   APM-assists. A **position says which slots it is eligible for** (by a capability); the **seat holder stays a person**
   (Owner 1 is a person, not a title). Notification defaults (the 12 kinds) and approval queues come from the position
   instead of `notifyprefs.roleOf()`'s regexes.

Plus one thing that is **not** a capability: the **tier**. `owner` or `staff`. Owner is never a position someone can be
given through the Positions screen; it is a separate, owner-only action.

### 2.2 Owner-only and never-grantable

| Capability | Rule |
|---|---|
| `owners.manage` (make / remove an Owner, Owner 1 / 2 seats) | owner tier only, never in any position |
| `secrets.view` (API keys, server settings) | owner tier only, never in any position (they stay in Netlify env; the CRM shows only "set / not set") |
| `security.manage` (lockdown, emergency open, SQL re-runs) | owner tier only, never grantable |
| `positions.owner_caps` (edit the Owner preset or a position holding owner-only caps) | owner tier only, never grantable |
| `data.restore`, `payroll.view.owner`, `money.bank` | owner-only (Decisions 12/7). An Owner may grant them to a person as a per-person extra. Today the office can write bank / ACH details; the Office presets keep `money.bank` until Phase 3 so nothing changes before then. Removing it from the office is a visible change the Owner confirms at Phase 3 |
| `audit.purge` | nobody, ever |

Anti-sabotage guards (shared with the Executive work on `claude/exec`; enforced on the server, mirrored in the UI):
- **No escalation:** a person may only grant capabilities they hold themselves, and never an owner-only one.
- **No self-edit:** nobody edits the position they hold, or their own position assignment / overrides.
- **Owners are untouchable by non-owners:** no edit, deactivate, password reset, demotion or reassignment of an Owner.
- **Never zero:** the last Owner cannot be removed; the last holder of `access.manage` cannot be removed.
- **Built-ins are locked:** Owner and Executive presets cannot be edited except by an Owner; other built-ins can be
  **cloned**, and edits to a built-in are kept as a diff with "reset to built-in".
- **Everything is versioned and audited:** every change writes the before / after, who, when; one-click roll back to any version.
- **Break glass:** an e-mail in `OWNER_EMAILS` is always owner tier on the server, whatever the table says.
- **Rate limit:** more than N position / access changes in an hour by one person → the rest wait for an Owner's approval.

### 2.3 Data model

Recommendation: **Supabase tables, not gc_kv** (decision D1). RLS functions must read capabilities cheaply and the rows
must be unwritable from the browser (same as `gc_staff`). gc_kv rows are chunked JSON and writable by staff by class.

```sql
create table public.gc_positions (
  id            text primary key,                 -- 'pm', 'senior_estimator', 'p_8f2c…' for custom
  title         text not null,
  department    text not null default '',
  companies     text[] not null default '{}',     -- empty = every company (MULTICO ids)
  reports_to    text references public.gc_positions(id),
  caps          text[] not null default '{}',     -- from the catalog only (checked by a trigger against gc_cap_catalog)
  scope         jsonb not null default '{"leads":"own","jobs":"own","money":"own","people":"own"}',
  slots         text[] not null default '{}',     -- slots this position is eligible for
  notify        jsonb not null default '{}',      -- notification-kind defaults { text:{}, mail:{} }
  acts_as       text not null default '',         -- the legacy role string old code sees (Admin, Project Manager, Office…)
  audience      text not null default 'staff' check (audience in ('staff','restricted')),   -- restricted = Marketing-style
  builtin       boolean not null default false,
  locked        boolean not null default false,   -- Owner / Executive
  archived      boolean not null default false,
  version       int not null default 1,
  updated_by    text not null default '',
  updated_at    timestamptz not null default now()
);
create table public.gc_cap_catalog (id text primary key, area text, owner_only bool, never_grantable bool);  -- seeded from the JSON
create table public.gc_position_audit (id bigserial primary key, at timestamptz default now(), actor text, action text,
  position_id text, staff_email text, before jsonb, after jsonb);       -- append-only (no update / delete grants)
alter table public.gc_staff add column position_id text references public.gc_positions(id);
alter table public.gc_staff add column tier text not null default 'staff' check (tier in ('owner','staff'));
alter table public.gc_staff add column cap_add text[] not null default '{}';    -- per-person extras (decision D2)
alter table public.gc_staff add column cap_remove text[] not null default '{}';
alter table public.gc_staff add column companies text[];                        -- null = the position's
```

- `gc_staff.role` stays ('admin' / 'staff') and `profile` stays during migration; a trigger keeps them **derived from the
  position** (`role = 'admin'` iff the effective caps contain `legacy.admin`; `profile` = the position's legacy profile), so
  every old reader keeps working. `payroll` = has `payroll.prepare`. The `gc_staff_profile_known` list check is dropped in the
  last phase (it would refuse new positions).
- Slot seats keep their current keys (`gc_owner_roles`, `gc_senior_pm`, `gc_team_settings.leadRoles`,
  `gc_lead_inbox_settings.estimator`, call-order slots, LSA default PM) behind one read-through module; a later
  `gc_slots` key may consolidate them, but no data move is required to ship positions.
- People list (`users`) keeps `role` as a **display copy** of the position title. It is never trusted for access.

Effective capabilities: `caps(person) = tier=owner ? ALL : (position.caps ∪ cap_add) − cap_remove − NEVER_GRANTABLE`.

### 2.4 Client: `can()` with a compatibility shim

One new patch block near `__GC_AUTH__` (line ~5704):

```js
window.GC.can(cap)            // effective caps of the signed-in person (View as → the previewed position's caps)
window.GC.scope(area)         // 'own' | 'team' | 'company' | 'all'
window.GC.scopeFilter(area, list)   // one filter for leads / jobs / money lists
window.GC.position()          // { id, title, department, acts_as, audience, slots }
window.GC.isOwnerTier()
```

- **Phase 1 source:** caps are *derived from today's fields* (gc_staff role / profile / payroll / mkt_active, OFFICEFULL,
  people-list role) by a function `legacyCaps(S, me)` that produces exactly the preset's caps. No data change.
- **Later source:** `gc_positions` row (cached in localStorage with its `version`; re-read on sign-in and on a realtime
  ping), falling back to `legacyCaps` while the table is missing.
- **Old checks keep working:** the existing root `isAdmin()` (line 5676) becomes `can('legacy.admin')`, `officeFull()` becomes
  `can('legacy.fullaccess')`, and `_gcRoleOf(u)` returns the position's `acts_as` — that is what the compiled React bundle and
  the ~22 people-list-based local `isAdmin()`s read, so they follow the position with no edit to them. A new position picks
  an `acts_as` ("behaves like, in screens not yet migrated": Admin / Office / Project Manager / Estimator / Insurance /
  Mitigation / Superintendent / Field Supervisor / Marketing Manager / none) — **choosing Admin there is owner-only** because it
  equals `legacy.admin`.
- The 132 local `isAdmin()` definitions are first rewritten mechanically to one of six named wrappers
  (`GC.legacy.adminStrict()`, `.adminOrOffice()`, `.adminPeopleList()`, `.adminIncludingOffice()`, `.adminViewAs()`, `.other`)
  so each family keeps its exact answer; then call sites move to specific caps area by area.

### 2.5 Server: one helper

`netlify/functions/_lib/access.js`:

```js
const A = require('./_lib/access.js');
const who = await A.staff(event, { allowRestricted: false });   // replaces gcStaffAuth (same {ok,statusCode,error,email,name,role})
who.caps  // Set; who.tier; who.position; who.scope; who.companies
if (!A.can(who, 'payroll.prepare')) return A.deny(who, 'payroll.prepare');   // 403 + one log line
A.require(who, 'money.invoices');   // throws a 403-shaped error
A.scopeFilter(who, 'jobs', projects);   // the same rules as GC.scopeFilter (shared code, tested both sides)
A.guardGrant(actor, target, change)     // the anti-sabotage rules of 2.2 — used by positions.js and staff-admin.js
```

- Reads gc_staff + gc_positions with the service key once per invocation (memo 60 s); falls back to `legacyCaps(row)`
  while the table is missing; `OWNER_EMAILS` → owner tier.
- `gcStaffAuth` in the 43 files becomes `const gcStaffAuth = require('./_lib/access.js').staffCompat;` (same return
  shape, plus `caps`). `staff-role.isAdmin` → `can('legacy.admin')`; `isOfficeOrAdmin` → `can('legacy.fullaccess')`;
  `mm.orStaff` → `A.staff(event, { allowRestricted: true })`.
- New function `positions.js`: list / create / clone / edit / archive / assign / history / rollback; all writes go through
  `guardGrant` and write `gc_position_audit`.

### 2.6 SQL: `docs/positions.sql` (one new file, idempotent, OK check list like the others)

- Creates the tables of 2.3, seeds `gc_cap_catalog` and the 17 built-in presets, backfills `gc_staff.position_id` / `tier`
  from today's fields (dry-run select first: "who would get which position"), grants select to authenticated (staff),
  no insert / update / delete from the browser.
- `gc_my_caps()` → text[] (security definer, stable) and `gc_can(cap text)` → boolean.
- **Additive** redefinitions, so nothing loses access on day one:
  - `gc_is_admin()` := old rule **or** `gc_can('legacy.admin')`
  - `gc_can_payroll()` := old rule **or** `gc_can('payroll.prepare')`
  - `gc_is_office_full()` := old rule **or** `gc_can('legacy.fullaccess')`
  - `gc_is_marketing()` := old rule **or** (position audience 'restricted' and `gc_can('marketing.view')`)
  - Later (phase 8) the "old rule" halves are dropped once the backfill is verified.
- Key-class rules move from role names to caps: class `admin` → `gc_can('team.view')`/`money.accounting` by key list,
  `payroll` → `payroll.prepare`, office lists → the cap of the area. The `__GC_SEC2` client mirror is generated from the same list.
- Use `(select public.gc_can('x'))` in policies so Postgres evaluates it once per statement, not per row.
- `positions.sql` must be re-run after any older security file is re-run (same note pattern as `marketing-role.sql`).

### 2.7 UI: ⚙ Admin → 🧩 Positions

- **List:** title, department, company, reports-to, people in it, built-in badge, last change. Buttons: **+ New**, **Clone**, **Archive**.
- **Editor:**
  - title, department, companies, reports-to (pick a position), "behaves like in older screens" (acts_as);
  - **permission checklist grouped by area** (Leads, Estimating, Jobs, Field, Customers, Portal, Subs, Money, Payroll,
    Approvals, Marketing, Team & admin, Data). Owner-only items are shown greyed with a lock; items the editor does not hold
    are disabled. Each item has a one-line "what this lets them do";
  - **data scope** per area (own / team / company / all);
  - **slots** it may fill, **approval queues**, **notification defaults** (text / e-mail per kind);
  - **"Compare with…"** another position (diff of caps), and **"Preview as this position"** (View as);
  - Save shows the diff and the people affected; it writes a new version.
- **Org chart preview:** a tree by reports-to, with the people in each box and empty seats shown ("Senior PM — not set").
- **Employees → Role** becomes a position picker (the old free-text role becomes the display title).
- **💎 Team access → Profile** becomes the same position picker; per-person extras / removals (if D2 = yes) shown in red.
- **👥 Team roles** stays where it is, but each seat's pick-list only offers people whose position is eligible for it.
- **History tab:** every version, who / when / what changed, **Roll back**.

---

## 3. Built-in presets = today's behavior

Full cap lists are in `docs/positions-catalog.json` → `presets`. Summary:

| Preset | Caps | Scope (leads / jobs / money / people) | Slots | acts_as | Today's source |
|---|---|---|---|---|---|
| Owner (tier) | 84: every capability except `audit.purge` | all | owner1, owner2, owners, gm, LSA rater, every approval queue | Admin | gc_staff role admin + Owner 1/2 seat / payType owner / OWNER_EMAILS |
| Executive (locked) | 76: the 75 grantable caps + `legacy.admin` (no owner-only) | all | gm, owners group, LSA rater | Admin | claude/exec (Owners vs Executives) |
| Office Manager | 51 incl. `legacy.fullaccess`, `payroll.prepare` | all | office, customer + cost approvals | Office Manager | profile office / role Office*; OFFICEFULL; payroll flag |
| Office | 50 (no payroll) | all | office | Office | same, payroll flag off |
| Project Manager | 27 | own | Senior PM, LSA default PM | Project Manager | role / profile pm |
| Senior Project Manager | PM + reassign area + job team | team | Senior PM | Project Manager | gc_senior_pm seat |
| Assistant PM | 23 (no PM step unless `apmCanApprove`) | jobs: team (PMs assisted) | — | Project Manager | profile apm, assistsPm |
| Estimator | 20 | own | Senior Estimator | Estimator | profile estimator |
| Senior Estimator | 22 | leads: team | Senior Estimator | Estimator | estimator.js |
| Insurance Project Manager | 28 | own | Senior Insurance PM | Insurance | profile insurance |
| Senior Insurance PM | 29 | leads / jobs: team | Senior Insurance PM, Senior Roofing PM | Insurance | leadRoles.insurancePm |
| Mitigation Manager | 21 | jobs: company | Mitigation Manager, On call | Mitigation | profile mitigation; emergency.js |
| Superintendent | 15 | own (jobs where super = me) | On call | Superintendent | profile super |
| Field Supervisor / Crew Lead | 13 | own | On call | Field Supervisor | profile field |
| Field Technician / Laborer | 7 | own | On call | Field Supervisor | hiring packet roles |
| Environmental Technician | 7 | own; company environmental | — | Field Supervisor | hiring packet |
| Marketing Manager (restricted) | 8 | own (redacted) | LSA rater | Marketing Manager | profile marketing, active=false |

Not positions: **subs, customers, GCs, agencies** (their own portals and sign-ins). They stay as fixed audiences.

"Senior X" is modeled as **position + seat**: the Senior PM is a PM who holds the `senior_pm` seat; making a separate
"Senior PM" position is optional (it adds team scope). Either way the seat logic in `people.js` keeps working.

---

## 4. Phases (each shippable alone, each with tests)

| # | Phase | Behavior change | Files | Approx. checks touched |
|---|---|---|---|---|
| 0 ✅ | **Golden snapshot tests** (done 12/7: `tools/tests/test_POSITIONS0.mjs`, snapshot `tools/tests/fixtures/positions_snapshot.json`: 27 people × 17 server checks, 160 distinct client definitions). For each preset's fixture person, record the answer of every legacy check: the 6 client isAdmin families, `realAdmin`, `officeFull`, `isMM`, `_gcRoleHolders`, `_gcLeadRoles`; server `staff-role`, `office-access`, `mm`, `notifyprefs.roleOf/defaults`, `office-kinds`, `owners`, `people`, `estimator`, `lead-roles`, `callorder`; SQL functions on a scratch DB. | none | tools/tests (+3–4 new) | 0 |
| 1 ✅ | **Catalog + `can()` from legacy fields** (done 12/7: `_lib/positions-core.js`, `_lib/access.js`, `tools/patch_POSACCESS.py`, `tools/tests/test_POSACCESS.mjs`). `_lib/access.js` (legacyCaps, can, scopeFilter, guardGrant), client `GC.can` block, catalog JSON as the single list; parity test = every preset's caps equal the snapshot. | none | 1 new lib, 1 new index.html block (~300 lines), tests | 0 existing |
| 2 | **Server consolidation.** 43 copies of `gcStaffAuth` → `access.staffCompat`; `staff-role` / `office-access` / `mm.orStaff` delegate to access.js. | none | ~60 functions, 3 libs | ~100 calls + ~40 admin checks |
| 3 | **Data model.** `docs/positions.sql` (tables, catalog, presets, backfill with dry-run, `gc_can`, additive OR in gc_is_admin / gc_can_payroll / gc_is_office_full / gc_is_marketing); `positions.js` CRUD with guards + audit; `staff-admin.js` assigns positions; gc_staff.role / profile / payroll kept in sync by trigger. | none until a custom position is created | 1 SQL, 2 functions, tests | — |
| 4 | **🧩 Positions UI** + Employees / Team access pickers + View as any position + org chart + history / rollback. A new position works at once through `acts_as` + the caps already checked in phases 1–2. | new positions possible | 1 new index.html block (~1,200 lines), small hooks in RP / VAS / Employees | ~15 |
| 5 | **Routing slots & alerts.** `_lib/slots.js` read-through over today's seat keys; eligibility by cap; `notifyprefs.roleOf` → position.notify; approval duties → `approvals.*` caps (office-kinds lists stay as the kind→queue map); client `_gcRoleHolders` / `_gcLeadRoles` read the same. **Coordinate with claude/lsamm** (smsalert LSA rater / default PM) — land after it. | none for presets; custom positions can hold seats | owners, people, estimator, lead-roles, callorder, emergency, notifyprefs, office-kinds, smsalert, msgroute, apprping, auto-digest, approval-escalate, bid-role, claim-lead (~16 libs, ~10 functions), 4 client blocks | ~250 |
| 6 | **Client checks → caps, by area** (one PR per wave, each with its snapshot test): 6a mechanical rewrite of the 132 `isAdmin()` defs into the 6 family wrappers; 6b money + payroll (~210); 6c team / access / settings / automations (~350); 6d marketing (`isMM` + ~130); 6e leads / jobs / approvals / portal / subs (~150); 6f menus: `_gcRP` PROFILE_ROLE / TAILORED / MM_TABS become "tabs shown if cap" | none (each check keeps its answer for presets) | index.html only | ~850 isAdmin + ~400 other role checks |
| 7 | **Data scope: hide on screen** (Decisions 12/7). One `scopeFilter` in the Leads, Jobs, Schedule and Money lists, plus the server functions that already return records. The UI says it hides; it does not lock. | yes for custom scopes | ~10 list views, ~8 functions | ~60 |
| 7b | **Data scope: server-side lock**, its own project right after 7 (Decisions 12/7). Record reads for leads, jobs, estimates and money move behind redacting functions (the way the Marketing Manager already works). The browser no longer reads whole gc_kv collections for scoped positions, and the RLS key rules then refuse those keys to them. | yes | new read functions per collection, cache / realtime changes, the RLS key rules | large (sized at its own start) |
| 8 | **Cleanup.** Drop the "old rule" halves in SQL after the backfill is verified, drop `gc_staff_profile_known`, retire `legacy.*` caps once a test shows zero call sites, delete the family wrappers. | none | SQL + index.html | — |

Phase 9 (**Role workspaces**) is in section 4b below.

Phases 0–3 ship with zero visible change. Phase 4 is the first owner-visible step and is usable on its own because
`acts_as` lets a new position ride on the existing screens.

### 4a. What Phases 0–1 shipped (12/7)

- **`netlify/functions/_lib/positions-core.js`** holds the pure rules. The server and the page run the same file (the patch copies it in verbatim, and a test checks they match). `derive(input)` turns today's fields into `{ preset, tier, caps, scope, slots, acts_as, audience }`:
  - an admin gets the Owner preset. Its tier is `owner` when there is an owner signal (role "owner…", pay type owner, title "Owner 1/2", or `OWNER_EMAILS`), else `admin`. Today every admin has every power; `claude/exec` will split admins into Owners and Executives;
  - the Marketing shape gets `marketing_manager`, the restricted audience;
  - the office gets `office`, or `office_manager` when the payroll flag is set;
  - otherwise the gc_staff profile, else the people-list role;
  - seats upgrade a person to `senior_pm`, `senior_estimator` or `senior_insurance_pm`. The payroll flag adds `payroll.prepare`, and `apmCanApprove` adds `approvals.pmstep`.
- **`netlify/functions/_lib/access.js`**: `staff(event, { allowRestricted, seats })` gives the same answers as `gcStaffAuth` (401, 403, 503, the `STAFF_EMAILS` fallback) and adds the position, plus `can()` and `deny()`. No function uses it yet; Phase 2 does that once `claude/exec` has landed.
- **The page** (the "gc-patch-posaccess" block, inserted before the MULTICO block by `tools/patch_POSACCESS.py`) adds `GC.can`, `GC.caps`, `GC.position`, `GC.scope` and `GC.isOwnerTier`. It reads the same fields: the sign-in's admin answer, Marketing, `_gcIsOfficeFull`, the payroll answer from `gc_my_access`, the gc_staff profile, the people list, the seats and `apmCanApprove`. Nothing reads these yet. The page cannot see `OWNER_EMAILS` or the gc_staff role text, so its owner tier comes from the people list's pay type or title only. The capabilities are the same either way.
- **Tests:**
  - `test_POSITIONS0` holds the legacy snapshot. A changed answer fails the test; definitions added or removed are listed, and fail only with `STRICT=1`.
  - `test_POSACCESS` checks that the core matches the catalog, the owner-only rules, that `derive()` agrees with `staff-role`, `office-access`, `mm` and the payroll rule for all 27 people, the `access.staff` answers, that the patch is idempotent, that the page's `GC.can` equals the server's answer, and that nothing reads it yet.
- **What the snapshot shows** (useful for Phase 6): of the 74 distinct client `isAdmin()` definitions, 19 already answer **true for an office profile** and 24 for an office person known only from the people list. 8 to 11 definitions cannot run outside the page and are recorded as `ERR`.

### 4c. What POSTEAM shipped (12/9) — "we are hiring, give new people roles"

The Owner (12/9): *"We are hiring new people soon, we need more PMs, estimators etc. Make sure when we add people we can give them roles — what they get, what texts etc. We are growing fast, make sure my CRM has room for us to grow."* This is Phase 3 + Phase 4 + a first slice of Phase 5, built on the "works like" rule so **nothing changes for anyone already in the CRM**.

**How it stays safe.** A position writes **today's access fields** (gc_staff `role` / `admin_tier` / `profile` / `payroll`, the people-list `role` / `title` / `payType`). Every existing check (the 132 `isAdmin()` copies, `gcStaffAuth`, MYSCOPE, the RLS functions) keeps reading what it reads today. A built-in position nobody edited changes nothing (`test_POSITIONS0` still passes: 4780 / 0). The alert table feeds `notifyprefs` only for a position an Owner edited or created.

**Files**
- `netlify/functions/_lib/positions-team.js` — pure rules, run by the server and copied verbatim into the page (`window.__GC_POSTEAM__`): the 85 powers with plain-English labels (`CAP_INFO`), the "Add a person" picker (the Owner's 14 positions + Office, APM, Senior Insurance PM, Mitigation Manager, Field Supervisor, Environmental Tech), the legacy fields each position writes, the alert table (`ALERT_KINDS` = `notifyprefs.KINDS`; levels text / push / in-app / off), routing modes, tabs per "works like", `preview()`, `effective()` (built-in + Owner edits, or custom), the grant guards (`guardEdit` / `guardAssign`: Owner-only powers never leave the Owner tier; an Executive never grants what he lacks), `pickLeast()`.
- `netlify/functions/_lib/positions-store.js` — the tables (`gc_positions`, `gc_position_cfg`, `gc_position_audit`), `positionOf()`, `holders()`, `save` (version check + audit + re-sync of the legacy fields of everyone holding the position), `reset`, `create`, `archive` (refused while anyone holds it), `setRouting` (Owners only), `assign`, `addPerson`.
- `netlify/functions/positions.js` — GET list / history (Owners, Executives; the office can read); POST `add-person`, `assign`, `save`, `reset`, `create`, `archive`, `routing`.
- `netlify/functions/_lib/seats.js` — `loadOf` (open items per person, last 30 days), `bidPick`, `rolePick`, `ctx`.
- `docs/positions.sql` — the 3 tables (service-key writes only; staff read; the audit table is append-only even for the service key) + `gc_staff.position_id / cap_add / cap_remove / start_date / pay_kind`, with the OK check list. **Not run yet.** Until it is, ➕ Add a person still works on today's fields, and the editor / routing say "run docs/positions.sql first".
- `tools/patch_POSTEAM.py` → the `gc-patch-posteam` block (before MULTICO): ⚙ Admin → **🧩 Team & positions** with inline tabs ➕ Add a person · 🧩 Positions · 🔔 Alerts table · 🔀 Routing · 👥 People · 📜 History. Teal, no navy, no pop-ups, phone-first.
- `_lib/positions-core.js` + `docs/positions-catalog.json`: 3 new presets the Owner named — `roofing_manager` (works like a PM, Senior Roofing PM seat), `sales_canvasser` (base), `bookkeeper` (office-manager powers, money.bank).
- Changed: `bid-inbox.js routeLead` (bids via `seats.bidPick`, insurance / roofing via `seats.rolePick`), `_lib/notifyprefs.js` (position alert defaults + approval duties for edited / custom positions), `_lib/terminate.js` (N people per record).

**➕ Add a person** (Owners and Executives with the Team grant): name, title, cell, e-mail, position (picker + "Custom…"), start date, hourly / salary. The preview shows what the person gets **before** saving: desktop + phone tabs, data scope ("only his own bids" for an Estimator), approvals, texts / alerts by type, quiet hours (6 PM–7 AM; Owners until 9 PM), routing seats. Owners can tick per-person extra powers (`cap_add` / `cap_remove`, each logged). Save writes gc_staff + the people list and creates the sign-in through the same temp-password / must-change-password path Team access uses. An Executive is inserted as staff first and then raised with `exec.setTier('executive')`, so he is never an Owner for a moment.

**🧩 Positions editor** (Owners; an Executive only with an Owner-given `positions.manage`): checklist of powers grouped by area, data scope, alert table, "Works like"; **Save** applies to everyone in the position (their legacy fields are re-synced) and is logged; **Reset to default**; **➕ Custom position** (needs a "works like" base; Owner-only powers can't be ticked); archive (never purge; refused while held).

**🔔 Alert table**: position × alert type → Text / Push / In-app / Off (+ e-mail where the type has it). It becomes the `notifyprefs` default for that position; each person's own 🔔 settings (`gc_notify_prefs`) still win. Quiet hours unchanged.

**Many people per position — the single-seat audit** (every place one person was assumed):

| Spot | Where | Before | Now |
|---|---|---|---|
| Senior Estimator (bids, bid invitations) | `_lib/estimator.js` + `bid-inbox.js routeLead` | Seat holder; several estimators and no seat → **nobody** ("Pick a Senior Estimator") | Seat as before; no seat → the **least-busy estimator** (never a PM). Owner option "spread": always least-busy. Each estimator still sees only his own bids (MYSCOPE). |
| Senior Insurance PM | `_lib/lead-roles.js`, routeLead | Seat; no seat → nobody | Seat as before; no seat → nobody, unless an Owner sets "spread" → least-busy Insurance PM |
| Senior Roofing PM | `_lib/lead-roles.js`, routeLead | Seat; no seat → nobody | **Unchanged**: seat or nobody. Owner rule: the CRM suggests a roofing manager to an Owner, never auto-assigns, so no "spread" mode here. |
| Senior PM (approved jobs) | `people.js` route | Seat, else all PMs | Already N-safe — unchanged |
| Owner 1 / Owner 2 | `_lib/owners.js` | Seats; "the owners" = all Owners | Already N-safe — unchanged; any one Owner is enough for risky actions |
| Marketing Manager (LSA turn) | `mmmsg.managers` | A list | Already a group — unchanged |
| Office / Office Manager | To-Do by role, office-kinds | Role groups | Already groups — unchanged; new Bookkeeper / custom office positions join via "works like Office" |
| Mitigation / on-call | `emergency.js`, on-call rota | Lists / rota | Already lists — unchanged |
| Plan pickup / plan questions | `ppalert` | The bid's estimator; questions → office + all estimators | Already per-record / group — unchanged |
| Approval duties | `apprping`, `notifyprefs` duties | By job PM / role groups | Group lists; an edited / custom position's `approvals.*` powers now set the duty defaults |
| Call order | `callorder` slots | One person per slot by design + a "senior" kind | By design — unchanged |
| TERMINATE reassignment | `_lib/terminate.js` | A field holding "A, B" was cleared whole; lead `coAssignees` were not handled | Removes **only** the person leaving; the others keep the record; a record left with nobody goes to the Owners' **To assign** list; Undo puts him back in either case |
| LSA default PM | `smsalert` setting | One setting | **Not changed** (claude/lsamm area) — see "left" |
| Client `_gcDefEst` / `_gcRoleHolders` | index.html | Read the seat | **Not changed** — the page still shows the seat; the server routes the ambiguous case |
| Approved-job setup items | claude/setupto | — | Not touched (that branch's area) |
| Payroll, commission, scoreboard | — | Per person | Already N-safe |

**Deviations from section 2.3**
- `gc_positions` stores the position body as one `data jsonb` (caps, scope, alerts, works-like, label) instead of separate columns: the editor saves one diff and the audit row keeps before / after.
- The staff-admin "add a sign-in" steps are repeated in `positions-store.addPerson` (same temp-password + must-change path) rather than calling `staff-admin.js`, so Team access is untouched while other branches work there. Phase 2 folds them together.
- Alert levels **Push** and **In-app** are stored and shown, but today's paths only branch on text vs. no text (push follows the person's 🔔 settings). Push vs. in-app gating comes with Phase 5.

**What's left**
1. Run `docs/positions.sql` on Supabase (then the editor, alert table, routing and history go live).
2. Phase 2 server consolidation (43 `gcStaffAuth` copies → `access.staff`; one add-a-sign-in path).
3. Phase 5 rest: push / in-app levels gating; the client `_gcDefEst` / `_gcRoleHolders` copies showing the least-busy pick; the LSA default PM as a group (after claude/lsamm); a "suggest a Roofing Manager" card for Owners when roofing has no seat and there are several.
4. Phase 6: screens reading caps (today a custom position works through "works like").
5. Phase 7 data scope (hide on screen) for custom scopes, then **7b the server lock** — not started; today an Estimator's "only his own bids" is MYSCOPE's on-screen filter.
6. Per-person extras (`cap_add` / `cap_remove`) are stored, logged and shown in the preview, but today only `positions.manage` (an Owner letting one Executive edit positions) changes behavior; the rest take effect as Phase 6 moves screens onto caps. The payroll flag follows the position, not the per-person extras.

**Tests**: `test_POSTEAM_fn` (server: add a person + preview, editor guards, custom positions, the alert table into notifyprefs, N-people routing incl. routeLead with 3 estimators, TERMINATE with 2 PMs + undo), `test_POSTEAM` (page, phone + wide, screenshots), `test_POSACCESS` (updated for the new presets / readers), `test_POSITIONS0` unchanged.

### 4b. Phase 9 — Role workspaces (planned 12/7, not built)

The Owner wants a Superintendent, a Foreman and everyone else to have their own pages, in the CRM and in the app, for the work of their title. Each position gets:

- **(a) a desktop home page**, and
- **(b) a phone-app tab set** (GrayCo Field).

Both are built from a **module catalog** of screens that already exist. Owners pick the modules and their order per position in 🧩 Positions → Workspace. The Owner's phone rules stay:
- the phone is simple and the desk has everything;
- no duplicates: a module is one screen, reused, never a copy;
- less typing: pickers, voice and photos rather than forms;
- tabs, not pop-ups.

A module also needs the capability behind it, so a workspace can never show what the position may not do.

**Data:** `gc_positions.workspace = { desk: [moduleId…], phone: [moduleId…], home: moduleId }`. Modules live in a client registry, `GC.modules.register(id, { label, icon, cap, desk: render, phone: render })`. Today's role menus become the presets' default workspaces: the patch RP tables `PROFILE_ROLE` / `TAILORED` / `MM_TABS`, the GrayCo Field tab bar (`_gcAppTab`: Home, Jobs, Schedule, To-Do, Approvals, More) and the More sheet rows (`_gcRP.moreRows`).

**Module inventory: what exists today** (to confirm screen by screen at build start):

| Area | Existing modules (desk / phone) |
|---|---|
| Field day | GrayCo Field Home and job list; 📅 Schedule / My Schedule; time clock (own key); 📒 Site Book (plans, codes and permits, inspections, subs with COI badge, daily log, punch and QC, safety toolbox talks / incidents, RFIs, deliveries); Daily Log; voice log; 📷 GrayCo Photos / Add Photo; Post a Job Update / Update Progress; punch lists; inspections; 📟 On call |
| Materials | 📦 Order materials from the estimate + 🧱 material list (MATORDER); supplier orders; Product Library |
| Jobs and PM | Projects / Jobs; Job page (team, change orders, closeout, portal); change orders; 👷 PM approvals; Scopes; Subcontractors; Documents / Company Docs (PM Playbook) |
| Sales | Leads hub and 📥 Lead Inbox; 🧮 Estimate Builder; Estimates; Plan builder (planbuilder); bid boards / bid portal; Customers; 👥 Prospects (maintenance) |
| Restoration | 🛡️ Insurance claims home; 💧 Mitigation drying (equipment, readings) |
| Money | Invoices; accounting (simple); My Financials; My Pay / pay stubs; Payroll; commissions |
| Work queues | ✅ To-Do; 🗳 Approvals; 💬 Messages; 🔔 alerts |
| Marketing | 📣 Marketing (week plan, posts, ads, reviews, newsletter …), 📈 My leads (results), 💡 Ideas & experiments |
| Office / owners | Admin settings, Employees, Team roles, 💎 Team access, Companies, 📺 TV screens, 🛠 Maintenance (plans, schedule, snow events) |

**Default workspaces (presets):**

| Position | Desk home + modules | Phone tabs (≤ 5, rest under More) |
|---|---|---|
| Owner / Executive | everything, as today; home = company dashboard | Home, Approvals, Leads, Jobs, More |
| Office Manager / Office | as today (office board, approvals, invoices, accounting, payroll if the flag is set) | Approvals, To-Do, Messages, Jobs, More |
| Project Manager / Senior PM / APM | as today (my jobs, leads, estimates, approvals, To-Do) | Home (my jobs), Schedule, Approvals, To-Do, More |
| Estimator / Senior Estimator | as today (patch RP: Leads, 🧮 Estimate Builder, Estimates, plans, Products) | Leads, Estimates, Photos, To-Do, More |
| Insurance PM / Senior Insurance PM | 🛡️ Insurance home, Leads, Projects, Estimate Builder | Claims, Jobs, Photos, To-Do, More |
| Mitigation Manager | 💧 drying home, equipment, readings due, on call | Drying, Readings, Photos, On call, More |
| **Superintendent** | **multi-job board (new)**, crews and subs expected, daily-log review across jobs, inspections, materials and deliveries, safety | Today, Jobs, Daily logs, Inspections, More |
| **Foreman / Crew Lead** | today's job, crew list | **Today's job**, Crew clock-in, Daily log, Photos, More (punch list, material request) |
| **Field Technician / Laborer** | — (phone only) | **Clock**, Today's task, Photos |
| Environmental Technician | — (phone only) | Clock, Today's task, Photos, Readings |
| Marketing Manager | as today (MM_TABS) | My To-Do, Posts, Approvals, My leads, More |

**Gaps: pages a title needs that don't exist yet** (each a separate build item; sizes are new index.html lines):

| # | Build item | For | Size |
|---|---|---|---|
| W1 | Module registry + workspace renderer (desk home and phone tab bar from `position.workspace`), the 🧩 Positions → Workspace picker with drag-to-order, and preview | all | ~700 |
| W2 | **Superintendent multi-job board**: every job I supervise today and this week, crews and subs expected, deliveries, inspections, open punch, daily logs not yet signed. One screen on the desk; on the phone, a "Today" list | Superintendent | ~900 |
| W3 | **Daily-log review across jobs**: approve, send back or post to the portal, for logs from many jobs at once | Superintendent, PM | ~400 |
| W4 | **Crew clock-in**: a crew lead clocks the crew in and out on one phone (each person's own time-clock key; a payroll-flag check) | Foreman / Crew Lead | ~500 + server ~150 |
| W5 | **Today's job / Today's task** card: one job, the address with navigation, the scope lines for today, Done buttons, photo | Foreman, Field Tech | ~350 |
| W6 | **Material request from the field** to the PM's approval and supplier order (reuses MATORDER; a picker, not typing) | Foreman, Super | ~300 |
| W7 | Punch list as a phone tab (today it is inside the Site Book and the job) | Foreman, Super | ~150 |
| W8 | Field Tech phone shell: three big tabs only, no More menu | Field Tech, Env Tech | ~150 |

Phase 9 needs Phase 4 (positions exist). The renderer (W1) can ship with the presets reproducing today's menus exactly (snapshot test: the tab list per preset is unchanged). After that, W2–W8 ship one at a time.


---

## 5. Risks

1. **Owner lock-out.** A bad backfill or trigger removes `legacy.admin` from an Owner. Mitigation: additive SQL (old OR new)
   until phase 8; `OWNER_EMAILS` always owner tier; positions.sql check list must show every current admin still admin.
2. **"Admin" means four things today.** Merging the 132 local `isAdmin()` into one would silently give the office admin-only
   screens (family D includes `/office/i`) or take screens away (family B). Mitigation: family wrappers first, golden tests per family.
3. **Per-record scope is not enforceable by RLS** (gc_kv blobs). A "team" PM can still read every job through the API.
   Mitigation: be honest in the UI ("hides, does not lock" until D4), move sensitive reads behind redacting functions like mm.js.
4. **Escalation through the people list.** Old code trusts `users[].role` / `payType`. Mitigation: `_gcRoleOf` projects the
   position's acts_as; the existing trigger already keeps non-admins from editing roles; access comes only from gc_staff.
5. **Three copies of every rule** (client, server, SQL) drift. Mitigation: one catalog JSON; generated SQL seed and `__GC_SEC2`
   lists; a test fails when any copy differs (pattern of `test_APOFFICE4.mjs`).
6. **Compiled React bundle** (~30 role checks) can't be edited. Mitigation: it only reads `role` / `payType` → projected `acts_as`.
7. **Restricted audience (Marketing) regression.** It is "not staff by construction" (active=false). A position with
   audience `restricted` must keep that shape; a test asserts no restricted person ever passes `gc_is_staff()`.
8. **Routing silence or spam.** Changing who is "eligible" for a seat can empty a seat (alerts go to all admins) or add people
   to texts. Mitigation: slots keep today's keys and fallbacks; the Positions save dialog lists seats that would become empty.
9. **Concurrent branches.** claude/exec (owner tier, guards) and claude/lsamm (LSA routing in texts.js / smsalert) touch the same
   places. Mitigation: land exec first and reuse its guards as `guardGrant`; phase 5 after lsamm.
10. **RLS performance.** `gc_can()` per row on big tables. Mitigation: `(select gc_can(..))` initplan, tiny indexed tables, stable functions.
11. **Stale caps in the browser** (profile cached in localStorage today). Mitigation: version stamp + realtime ping; the server
    and SQL decide anyway.
12. **Audit tamper.** Mitigation: append-only table, no update / delete grants, `audit.purge` granted to nobody.
13. **Payroll check constraint** (`gc_staff_payroll_office_only`) would refuse a custom payroll position. Replace it in phase 3
    with "payroll iff position has payroll.prepare".

---

## 6. Decisions (12/7)

Made by the Owner:
- **Per-person extra / removed powers** on top of a position: **yes, Owners only.** Every change is logged and shown on the person's profile (`gc_staff.cap_add` / `cap_remove`).
- **Data scope:** **hide on screen now** (Phase 7). The full server-side lock is a follow-up project right after it (Phase 7b).
- **Risky owner actions need one Owner only** (no second-owner approval). They are always logged.

Coordinator defaults (recorded; the Owner can change them):
- Positions are stored in **Supabase tables** (`gc_positions`, `gc_position_audit`, `gc_staff.position_id`), not gc_kv.
- **Any number of Owners.** Owner 1 and Owner 2 stay as routing seats (call order, alerts); being an Owner is the tier.
- **Executives may manage positions only when an Owner grants them `positions.manage`**, and then only with powers they hold themselves: never owner-only ones, never their own position.
- **Owner-only list:** `owners.manage`, `secrets.view`, `security.manage`, `positions.owner_caps` (never grantable); `data.restore` (restoring backups), `payroll.view.owner` (owners' own pay / draws), `money.bank` (bank / ACH details) (Owners only, grantable by an Owner as a per-person extra); `audit.purge` (nobody).
- **A position can be limited to one company or cover all** (`gc_positions.companies`; the person's own `companies` can narrow it).
- **Subs and customers stay outside positions** (their own portals and sign-ins).

Still open:
- When Phase 3 makes `money.bank` owner-only, the office loses its current write of bank / ACH details. The Owner confirms that, or grants it to the office person as a per-person extra.
