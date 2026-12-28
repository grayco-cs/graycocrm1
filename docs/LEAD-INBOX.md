# 📥 The Lead Inbox: every bid opportunity in the CRM and in the bid portal (patch LD2)

> Owner, 10/20: "Can my bid portal scrub websites like other plan rooms (BuildingConnected, PlanHub, aandbplanroom.com, etc.), and every time a new job is added it goes to our bid portal and our leads in the CRM, so we never miss anything? Also alert admins about new bid opportunities."

The owner's setup steps (exact clicks) are in the scratchpad's `wLD2/SETUP.md`, handed over with this build. This page says what the Lead Inbox does and how it is built.

## The rule for websites

GrayCo never signs in to someone else's site with a robot. Every source is reached one of these ways:

- **E-mail.** Sites behind a login send their notices to **leads@grayco-cs.com** (patch EST4; every bid site, plan room, bid board and GC invitation list signs up with leads@, never with bids@, which is only for our own bids going out and GCs' replies to them): BuildingConnected, PlanHub, A&B Planroom, RKA Planroom, Central Bidding, Ion Wave, OpenGov, Beacon, MLGW, Edison, Arkansas Ariba (was ARBuy), MAGIC, Collierville BuySpeed and the WT Plan Room.
- **Public pages and RSS.** Public bid lists and public plan rooms are read on a schedule (`netlify/functions/bid-watch.js`, `SOURCES`). robots.txt is asked first, one page per source, our own user agent, a pause between pages, and "has it changed?" headers (ETag / Last-Modified):
  - Plan rooms: Barge Design, A2H, Memphis Reprographics (MR / Midsouth Planroom), RKA
  - Shelby County, City of Memphis, MSCS, Memphis airport (MSCAA), Memphis Housing Authority
  - Cities and towns: Bartlett, Millington, **Arlington**, **Lakeland**, **Munford**, Olive Branch, Southaven, **Jonesboro AR**
  - Counties: DeSoto County MS (RSS / Bids page), **Fayette County TN public notices** (the county's and its towns' bids)
  - Schools: Collierville, Bartlett, Millington and Fayette County schools
  - Higher ed and public bodies: **University of Memphis bid openings**, **Arkansas State University**, **MATA**
  - States: TN STREAM (West TN projects), TN CPO, Arkansas OSP, Arkansas Building Authority, Mississippi Bureau of Building
- **The official APIs (optional).** SAM.gov (federal: USACE Memphis District, VA Memphis, NSA Mid-South and other notices in TN / MS / AR with construction NAICS) is **off until a free api.data.gov key is entered** in the CRM (🔎 Bid boards) or set as `SAM_API_KEY` on Netlify; no key is stored in the code. BuildingConnected's API, only if Autodesk grants access.

### Added 12/4 (patch PLANSCAN2) — "a lot more public and other planrooms … as a prime GC"

Checked from the build on 2026-12-04 (robots.txt, the page itself, the site's terms):

| Source | Page | How it is read |
|---|---|---|
| Town of Arlington | townofarlington.org/page/bids-and-rfqs | `apptegy` — each accordion panel is one bid |
| City of Lakeland | lakelandtn.gov/bids.aspx | `civic` (CivicPlus Bid Postings) |
| City of Munford | munford.com/current-sealed-submission-solicitations-and-requests-for-quotes/ | `blocks` — document teasers; a post older than 120 days counts as closed |
| Fayette County TN | fayettetn.us/contact/public-notices/ | `blocks` — notice cards that say "bid" |
| City of Jonesboro AR | jonesboroar.gov/bids.aspx | `civic` (yearly "Bid Tabulations" posts are skipped) |
| University of Memphis | umwa.memphis.edu/bid_openings/index.php/main/report | `blocks` — one list per bid opening; the buyer's name and phone are not kept |
| MATA | matatransit.com/doing-business/ | `links` (old bids left in an HTML comment are skipped) |
| Arkansas State University | kb.astate.edu/books/current-bids-legal-notice-bid-results/page/bids-rfp-and-results | `links` |

A list that says it is empty ("There are no open bid postings at this time") shows **no open bids posted right now** in the CRM instead of "page changed".

By e-mail sign-up since 12/27 (patch LEADSTEP): Lakeland schools TN (browser check; the address read before was a New York district), Williamson County TN (moved to Vendor Registry, whose terms forbid readers). Arlington town, Bartlett schools and Lafayette County schools ask for a browser check: still tried each morning, and "Watched boards" says they need an e-mail sign-up. Arkansas Building Authority: its table is asked for page by page, which data-entry mode holds until it ends; until then only its oldest lines are read. A bid counts as known only when it is a lead (or was set aside), not because it was seen once.

Not read, and why: Germantown and Collierville town sites, Germantown and Arlington schools, Marion AR and Hernando answer robots with "Access Denied" / a browser check; Ole Miss's bid list asks robots not to read it; the Mississippi State plan room's terms forbid systematic collecting; MLGW's bid list, Beacon (City of Memphis), Central Bidding, WT Plan Room and Ion Wave need a sign-in or refuse robots; Mississippi's state procurement search (where Horn Lake, Hernando, DeSoto County Schools, Marshall and Tate counties and Northwest MS CC post) blocks automated readers; Tipton County, West Memphis, Covington and Crittenden County have no bid list on their sites; Southwest TN CC's page only lists goods and services (its building work is on STREAM). The Port of Memphis is a City of Memphis division (its bids are on the City's pages).

### Sign-ups the owner should do (all with **leads@grayco-cs.com**)

1. **Arkansas (state) — SAP Ariba.** Arkansas replaced ARBuy with Ariba in July 2026 and old ARBuy registrations were not carried over. sas.arkansas.gov/procurement/vendor-registration-resources/ → "Arkansas Vendor Registration Portal" (Ariba self-registration, free: https://745308655.sourcing3.ariba.com/ad/selfRegistration); pick building construction / roofing / repair commodity codes.
2. **City of Memphis.** memphistn.gov/become-a-supplier/ → supplier registration, and "Register for Beacon Bids" on the same page (the City now shares solicitations on Beacon).
3. **Memphis airport (MSCAA).** flymemphis.com/rfps-rfqs says its listings are moving to OpenGov: procurement.opengov.com/signup (free), follow the Memphis-Shelby County Airport Authority.
4. **MLGW.** mlgw.com/purchasingcontracting → Current Bid Solicitations → MLGW Bid Notification Service (public.mlgw.org/bidtracker/) → New Users; also the iSupplier Portal (New Suppliers) to bid.
5. **Mississippi (MAGIC).** dfa.ms.gov/vendors → Vendor Registration / Self Service; covers the Mississippi cities, counties, schools and colleges that post on the state search. Keep Central Bidding for DeSoto County, Southaven, Olive Branch and DeSoto County Schools.
6. **Town of Collierville.** tocpurchasing.colliervilletn.gov/bso/ → Create a Vendor Account; categories "Public Works, Park Equipment, and Construction Services" and "The Trades …".
7. **City of Germantown.** germantown-tn.gov → Services → Procurement → Bid/RFP Opportunities → its vendor registration / eNotices sign-up (the site blocks robots, so it could not be checked from the build).
8. **University of Memphis.** memphis.edu/procurement/oracle/ → New Supplier Registration (sealed bids go to registered vendors; its bid openings are read here).
9. **City of Munford.** munford.com/bid-and-rfp-vendor-registration/ → the vendor form.
10. **Ole Miss.** olemiss.edu/procurement/purchasing/ has the current bids list (not read here); its construction bids also come through MAGIC (step 5).
11. **Germantown and Arlington schools, Tipton County.** Ask each purchasing office to add leads@ to its bidders list (their sites block robots or have no bid page).
12. **Shelby County.** No online registration page was found: call Shelby County Purchasing, 160 N Main St, Suite 500, to keep the vendor registration current.
13. **TN Edison** (unchanged): register in Edison with the roofing / building repair codes. (The state's supplier-information page refused the build's check on 12/4.)
14. **SAM.gov key** (optional): get a free api.data.gov key for SAM.gov and enter it in the CRM (🔎 Bid boards) or as `SAM_API_KEY` on Netlify.

### Added 12/10 (patch OXFORD) — "the City of Oxford, MS and Mississippi state work near Oxford"

Checked from the build on 2026-12-10 (robots.txt, then one read of each site's home / purchasing page):

- **Read automatically:** Lafayette County School District — gocommodores.org/page/finance-department/ (`apptegy` with `docLinks`: a PDF / Word link under its "Request for Proposals" heading is a bid; staff names, phones and "questions to …" sentences are never kept). Nothing was posted on 12/10.
- **Not read, and why:** oxfordms.net (no bid list; Public Notices holds commission hearings only), lafayettems.com, oxfordutilities.com, hollyspringsms.gov, batesvillems.gov, iccms.edu, nemcc.edu, holmescc.edu (no bid page); New Albany (no city site found); oxfordsd.org and northwestms.edu (a "Just a moment…" browser check); Tupelo's Plan House room tupelomsbids.com ("Access Denied", terms forbid systematic collecting); Mississippi's procurement search ms.gov/dfa/contract_bid_search (a Cloudflare challenge) — where almost all of these post their bids.
- **Planning (weekly, plan-scan.js, no new timer):** the MS PPRB agenda now also keeps Ole Miss items located "University, Mississippi", by county, or by the agency alone; the IHL board books (mississippi.edu/about/board-meetings: Ole Miss project initiations, design approvals, "approved to advertise"); the Bureau of Building current-projects lists (current-projects.dfa.ms.gov) for Ole Miss, Northwest MS CC, Itawamba CC, Northeast MS CC, Coahoma CC and Holmes CC (Grenada work): a GS number with a designer and no contractor is "in design". The Community College Board's minutes were checked and not used (no building approvals; latest posted June 2026).

Sign-ups (all with **leads@grayco-cs.com**):

15. **City of Oxford (and Oxford Utilities).** oxfordms.net → E-mail Notifications → "Board of Aldermen meeting agendas"; ask the City Clerk / Purchasing to add leads@ to the bidders list.
16. **Lafayette County.** Ask the Board of Supervisors' office (Chancery Building, 300 N. Lamar Blvd., Oxford) for the bidders list; county bids run in the Oxford Eagle's public notices (marketplace.oxfordeagle.com → Public Notices) — a person checks them weekly.
17. **Oxford School District.** Ask the Business Office for the bidders list; its construction bids come through MAGIC (step 5).
18. **City of Tupelo.** tupelomsbids.com → Register / Login → Get Started (free account); follow the City of Tupelo on Central Bidding too.
19. **Holly Springs, Batesville, New Albany.** Ask each City Clerk to add leads@ to the bidders list (Batesville also advertises in The Panolian).
20. **Northwest MS CC, Itawamba CC, Northeast MS CC, Holmes CC.** Follow each on Central Bidding; their bids are also on the state search (MAGIC, step 5).


## What happens to every new opportunity

1. **One item in the Lead Inbox.**
   - Claude reads each e-mail: board, project, GC/owner, address, bid due, pre-bid, trades, type and plan links.
   - Plans, specs and addenda attached to the e-mail are kept in `crm-files`.
   - Duplicates merge into one item: the same project from two boards ("also on PlanHub"), a reminder, an addendum ("Addendum #2 received — bid date changed"), or a public listing whose e-mail also arrives.
   - A project marked **Not interested** never comes back.
2. **A CRM lead.** The CRM turns the item into a lead on **Leads → Lead Pipeline** the next time someone opens it.
   - The lead is written through the CRM's own synced setter, with real save stamps (SYNC-A).
   - If a lead with the same name is already on the pipeline (typed in by hand), that lead gets the details instead of a second lead.
3. **A draft bid job in the bid portal** (bids.grayco-cs.com) **for an admin to review.** The draft has:
   - the title, location, bid due date and time, description and notes;
   - the source link;
   - the plans and specs that came by e-mail, copied to `subportal-files`.

   It is saved with status **draft** and visibility **private**, and nobody is invited, so subcontractors never see it. An addendum updates the same draft.
4. **The admins are told** (every active `admin` on `gc_staff`, plus `OWNER_EMAILS`, by default Wesley and Nick):
   - **One e-mail per new lead, the moment it arrives** (patch LA). The subject has the title and **"Bid due Tue Oct 28 2:00 PM"**, or **"Bid due date: NOT FOUND — add it"**. One e-mail that brings several bids (a planroom digest) gives **one** message listing them all. The same goes for the public bid watchers (one per new bid), RoofScout → GrayCo leads (every 10 minutes; a scan that saved more than 3 at once is one message) and website / lead-source leads (`lead-intake.js`). Leads typed into the CRM by hand are not e-mailed. **There is no hourly digest.**
   - **"⏰ Bid due in 1 hour: …"** — one e-mail when the bid is 50–70 minutes away (`bid-alerts.js`, every 10 minutes, America/Chicago). A lead with a date and no time gets **"⏰ Bid due TODAY: …"** at 8:00 AM Central that day. Never twice for the same due date. Not for leads that are won, lost, deleted, converted, marked not bidding, or dismissed in the inbox. The due date typed on the lead in the CRM is the one used.
   - **Phone push** with each of these, once the To-Do tab's push (patch TD) is set up.
   - **In the CRM** (patch LA): a red number on the **Leads** menu — the new leads this person has not seen yet (kept per person); opening Leads clears it, and the new rows say **NEW** until then. A toast "New lead: …" when the sync brings one in. Every lead shows a **Bid due** chip (red within 24 h, amber within 3 days, "Add due date" when missing) that edits the date and time on the spot; the list is sorted by the soonest bid due.
   - **Who it is due to** (patch LA): every lead records the GC / company / agency the bid goes to, the contact, e-mail, phone and how to submit (e-mail, portal, sealed bid) — from the AI and the e-mail text ("submit via BuildingConnected", "e-mail bids to …", "sealed bids … at City Hall"). Every alert says when **and to whom**. In the CRM the "+ Add" / ✏️ lead form and the Bid due chip require the date/time and the "due to" company, unless **Unknown yet** is chosen (amber "Missing due info" chip; the assigned person gets "⚠️ Missing due info" every morning).
   - **The assigned estimator / PM** gets the new-lead e-mail, "Assigned to you" (`bid-inbox ?notify=1` from the CRM, and the 10-minute sweep), "⏰ Bid due tomorrow" at 8 AM the day before, and the 1-hour / due-today reminders, by e-mail + push; in the CRM a toast and the red Leads badge. **Commercial, government and bid-board leads go to the Senior Estimator** — Leads ⚙ "Commercial bids go to: Glenn Miller" (`gmiller@grayco-cs.com`; admins change it, `bid-inbox ?settings=1` `{estimator:{name,email}}`; found on `gc_staff` by e-mail, and routed to the e-mail even when he is not there) — unless an admin assigns someone else. Admins can enter a bid by hand (+ Add) and assign it; it is on the estimator's list at once.
   - **Estimator dashboard**: Glenn (role Estimator, or anyone with bids assigned) sees "📐 What I'm estimating" on his Dashboard — open bids by due date with countdowns, who each is due to, a status (Reviewing / Estimating / Submitted / Won / Lost / No bid), Open lead · Plans · Estimate · Submitted — and his stats (bids this month / year, on time vs late, win rate in count and $, $ bid, $ won, average days received → submitted, due this week). Admins pick any estimator there. The Estimator role gets the Leads tab; Payroll / Admin stay off its list.
   - **The bid due date is always looked for**: the AI's answer, then the e-mail text itself (`_lib/bid-due.js`: "Bids due", "Due Date", "Bid Date", "Bid Opening", "Proposals due", "Submission Deadline", "Closing Date", "sealed bids will be received until …", BuildingConnected / PlanHub / ConstructConnect formats, with times and time zones — stored as Central time). Pre-bid and questions deadlines are never taken for it.

Nothing goes to subs on its own. **Publish to bid portal** (admins) on the lead's card is the only thing that makes the job public, so approved subs can see it and bid.

**RoofScout** leads come into the CRM through patch RSL as `LEAD_RS_<id>`. The inbox only **shows** them (source "RoofScout") with Assign PM and Not interested. It does not collect them again, and they do not become bid-portal drafts.

## The buttons on a lead card

- **Assign PM** (admins). You pick; nothing is assigned automatically. The PM gets a notification, and a to-do 3 days and 1 day before the bid is due.
- **Publish to bid portal** (admins). The tag on the card shows where the job is:
  - "Draft in the bid portal";
  - "✓ On the bid portal";
  - "waiting (portal not set up)".
- **Create bid job.** Makes a CRM job at Bidding, with the plans in its Plans & Bidding tab.
- **Merge with…**, **Not interested** (admins).
- **📐 Takeoff** on each plan.

## Before the bid portal is set up

The functions check whether the portal's table (`sp_rows`) is there. Until it is, each draft **waits in a queue**. Within the hour after `docs/subportal-setup.sql` has run, the queued drafts are created (the 10-minute `bid-alerts` run also empties the queue). Dismissed or merged leads are left out. Publish answers "not set up yet" until then.

---

## For whoever maintains it

### Netlify functions

| File | What |
|---|---|
| `bid-inbox.js` (+ `bid-inbox-background.js`) | The Resend inbound webhook. It checks the Svix signature (`BID_INBOUND_SECRET` or `RESEND_INBOUND_SECRET`) and the CRM doors: `GET ?list=1`, `POST ?act=1` (imported / assigned / job / dismissed / merged / restore / **publish**), `?settings=1`, `?watch=1`, `?ping=1`. `afterStore()` makes the bid-portal draft and queues the alert for every item that is added, merged or has an addendum. |
| `bid-watch.js` | The public bid watcher. Schedule: `17 12,15,18,21,23 * * 1-5` UTC. Optional BuildingConnected API adapter. |
| `bid-alerts.js` | Runs every 10 minutes. The 1-hour / due-today reminders, new RoofScout leads, a new-lead e-mail that failed, and the drafts waiting in the queue. |
| `_lib/bid-portal.js` | The adapter to the bid portal: `status()`, `draft(item)`, `publish(item, who)`, `flush()`, `jobIdFor(item)`. The job id is `j_ld<sha256(inbox id)>`, the same every time. The draft is written as `jobs/<id>` and `plans/<id>` rows in `sp_rows`, with files copied from crm-files to subportal-files under `staff/lead-inbox/…`. `_lib/` is bundled into the functions and is not a function itself. |
| `_lib/bid-alerts.js` | Recipients, the new-lead e-mail, the bid-due reminders and the phone push (patch LA). |
| `_lib/bid-due.js` | Reads the bid due date (time, time zone) from e-mail and listing text; Central-time helpers (patch LA). |

### Storage

- **Records:** table `gc_lead_inbox_kv` (`docs/lead-inbox.sql`). It is read and written with the service key only; RLS is on with no rules. Before that SQL has run, the same keys live in `gc_kv`, and the SQL copies them over. The keys:
  - `gc_lead_inbox`
  - `gc_lead_inbox_settings`
  - `gc_lead_inbox_notices`
  - `gc_bid_watch_seen`
  - `gc_bid_watch_status`
  - `gc_lead_inbox_alerts`
  - `gc_bidportal_queue`
- **Every write** is a compare-and-set on `updated_at`.

### Environment

| Name | |
|---|---|
| `RESEND_INBOUND_SECRET` (or `BID_INBOUND_SECRET`) | The bids@ webhook's signing secret. **Required.** |
| `RESEND_API_KEY` | Full access. Reads the received mail and sends the admins' alert. |
| `ANTHROPIC_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Already set. |
| `OWNER_EMAILS` | Admins who always get the alert. Default: `wjohnson@grayco-cs.com,nthomas@grayco-cs.com`. |
| `BID_ALERT_TO`, `BID_ALERTS_OFF=1`, `BID_ALERT_FROM`, `CRM_URL`, `LEAD_INTAKE_ALERTS=0` | Optional. |
| `BID_PORTAL_DRAFTS=0` | Optional: no bid-portal drafts. |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` (+ `web-push` in `netlify/functions/package.json`) | Phone push (patch TD). Optional. |
| `BC_CLIENT_ID`, `BC_CLIENT_SECRET`, `BC_REFRESH_TOKEN` | BuildingConnected API. Optional. |
| `SAM_API_KEY` | SAM.gov (federal) opportunities. Optional; the watcher does not call SAM.gov without it (or a key entered in the CRM). |

**Check:** open `https://crm.grayco-cs.com/.netlify/functions/bid-inbox?ping=1`. It should show `signed`, `resendApi`, `ai`, `database`, `bidPortal` and `adminAlerts` all `true`.

### In the page (`tail_LD2.js`, `<script id="gc-patch-ld2">`, marker `__GC_PATCH_LD2__`)

`window._gcLeadInbox` has:

- `list({unassigned})` and `assignList()`, the admins' list (commercial and insurance first);
- `assign(id, pm)`, `publish(id)`, `dismiss`, `merge`, `createJob`, `reminders({pm})`, `refresh()` and `status()`.

It fires the event `gc:leads-changed`.

- **Admin** is decided by `gc_staff` only (`__GC_AUTH__.isAdmin()` or the server's answer). Never from the people list (SEC2).
- **No menu label is changed.** Badges are numbers.
- **Dialogs** have a ✕ in the header, so NAV's Back closes them.
- **The page never polls.**

## Lead scan repair (12/26, owner: "I should be getting a lot more leads in")
- The morning look runs in `bid-inbox-background` (15 minutes); the scheduled `bid-watch` only hands it over (a scheduled function is cut off at 30 seconds).
- Plan rooms (MR, A2H, RKA, Barge): only their open jobs (`?status=bidding`), up to 4 pages, 6 seconds between requests, two more tries when they answer 403.
- A bid the filter leaves out is not remembered as "seen": when the filter, a reader, the words or the miles change, every page is looked at once more. Leads already there (also dismissed ones) are not touched.
- City of Memphis is on Beacon and Shelby County's page refuses robots: only their e-mail notices to leads@ bring those bids.
- `localsafe?digest=1` → `leads`: did the look run, seconds, quiet sites, rough counts of new leads and of mail to leads@ / bids@. Test: tools/tests/test_LEADSCAN_fn.mjs.

## More public buyers, permits and planned projects (12/28, owner: "cover Bartlett Tipton and Fayette county permits too and planned projects … all the public bids around me")

- **Bids.** `netlify/functions/_lib/bidsites.js` holds the added sites; one reader (`kind: 'rows'`) reads tables, cards and notice lists, each site gives only
  its few lines of rules. A site with a new `rev` is looked at quietly the first time: leads yes, alerts no. A bid that is not clearly building
  work is kept with "Check" on it; vehicles, food and software stay out. After any change to the list run `python3 tools/patch_LEADSTEP.py --list`.
- **The Daily News.** The first look reads 16 papers back (three weeks), after that the day's paper, the one before and last Friday's. The City of Memphis
  weekly notice holds many bids: each building one becomes its own lead (`cityLot`). MLGW, Shelby County and City jobs come in this way before any sign-up.
- **Dates.** The day the work must be finished, or a pre-bid meeting alone, is never shown as the bid date (`firstDue`): no bid date printed = blank.
- **Planned projects.** `_lib/planscan-sources.json` (a place may have more than one page: `also`; `rev` = quiet first look; `ocr` = scanned agendas) and
  `_lib/planscan-near.js` (city project maps, Downtown Memphis, EDGE, airport, Board of Regents). Same Sunday run, same list.
- **Permits.** `_lib/permits-near.js`: state construction stormwater permits (Fayette, Tipton, Shelby; DeSoto), State Fire Marshal plan review, Germantown
  grading. They are not building permits and each line says so. Bartlett, Tipton and Fayette publish no building-permit list a program may
  read: ask them for the monthly list by e-mail.
- **A site that refuses programs** (robots.txt, 401/403, a browser check, its terms) is not read: it is on the sites list with its sign-up steps, and its alert
  e-mails to leads@ become leads (`tools/tests/test_ALERTMAIL_fn.mjs`).
- Tests: `test_BIDSCAN2_fn.mjs`, `test_PLANNEAR_fn.mjs`, `test_ALERTMAIL_fn.mjs` (all made-up pages).

### 12/28 — new bids are seen when Leads opens (SCANLIVE, SCANTOP)
- Leads opens on priority 8–10, then the new leads nobody has yet (first 3 days, newest first), then the rest. A bid shows "from <site>" next to its place.
- The first look of a new version of the reader (`LOOK` in bid-watch.js) is quiet for every site: on the list, no text, no e-mail. Raise `LOOK` when the filter gets wider.
- Tests: tools/tests/test_SCANLIVE_fn.mjs (words, the first morning, the next day) and tools/tests/test_SCANLIVE.mjs (the page, computer and phone).
