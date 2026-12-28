# GrayCo CRM — memory for Claude sessions

Read this first. It is the owner's standing instructions; they hold in every session. Never put secrets, keys, e-mails, phone numbers,
tax IDs, bank/card numbers or live amounts in this file.

## The business and the sites
- GrayCo Construction Services (Memphis area; also GrayCo Mitigation and GrayCo Environmental). Owner: Wesley (Admin). Owner 2: Nick (Admin).
- crm.grayco-cs.com: the staff CRM (index.html). portal.grayco-cs.com: customers and subs (portal.html, portal-app.js).
  bids.grayco-cs.com: the sub bid site (built from subportal-app/ into subportal/).
- Server code: netlify/functions/ (Netlify, publish = "."; every repo file is public unless netlify.toml answers 404 for it).
- Database: Supabase. Never read or write live data from a session; tests use made-up data only.

## How the owner wants to work
- "Everything automated; PMs are the faces who talk to people and approve." Do the busy work; ask the owner only real decisions,
  short and plain (yes/no or one line). Fix errors quietly; talk about features and decisions.
- Usage must stay low: few, meaningful checks. Each new test runs once, plus one rerun on failure.
- Say "live" only when it is live and checked. Screenshots before anything goes live.
- Finished, fully tested updates he asked for go live by themselves (push to main = live); tell him after (owner 12/25). Stop and ask first
  for: possible data loss, spending money, SQL, changing live records, messages to real people or a new automatic customer message.
  Show pictures first: the Design Studio going public, changes to accounting numbers, anything he asked to see.
- He wants it fast and short: do it, then say what changed, whether it works, and what is needed from him.

## Product rules (never break)
- Gate by ROLE, never by a person's name. Archive, never purge or delete.
- Never contact customers automatically or in a new way unless the owner approved it. Data-entry mode pauses customer
  automations until Monday 2027-01-04, 9 AM Central (then only customers first added on or after that day), except the welcome text with the portal link, which sends automatically while the portal is
  live (owner 12/21); portal invites by other means stay admin/office approval cards.
- Quiet hours: employees 6 PM–7 AM, owners until 9 PM. Manual texts are exempt.
- Prices, margins and all takeoff data are staff-only. Never show sub data to customers or to other subs.
  Bid info is for the company only (never how or where we bid).
- Never invent labor, prices or quantities: unknown = "Needs info", labor = "Sub needed", prices only from the Rate Book /
  Products (else "price needed"). Past job prices are NOT our prices.
- PMs see only their own jobs and leads, and get a lead only when an admin or the office gives it to them (owner 12/22): no Unclaimed list, no
  automatic hand-offs. Texts to a PM: an assignment, an admin's follow-up, an emergency that names them; all else is a 🔔. APMs see every job.
  Before any change to leads, jobs lists or texts, run test_PMONLYMINE, test_PMSTRICT_fn, test_PMDAYONE and test_MYSCOPE.
- Supers see no money (contract, invoices, COs). Admins and office close out any job; PMs close their own.
- Licensed trades (Electrical, HVAC, new-construction Plumbing): never block sign-up; block the AWARD until the license is on file.
- Staff UI: the left menu and the top bar are navy, the pages are light (owner 12/28, patch NAVYBACK); no navy elsewhere, no alert()/confirm()/prompt(). No new browser timers that call the cloud (server scheduled functions are fine).
- No model names in code, UI or commits. No secrets in files; never print keys. Never ask the owner to paste tokens in chat.

## How code changes are made
- index.html is changed only by idempotent `tools/patch_X.py` scripts (a second run says "already patched"). If a block has a
  `tools/*.js` word-for-word copy, update both. `index.html` must carry `netlify/functions/_lib/automations.js` word for word
  (tools/patch_AUTOREGSYNC.py).
- Bid site: edit subportal-app/src, build to a temp folder, copy only new `assets/index-*.js` into subportal/assets (old bundles stay),
  then point subportal/index.html at it with tools/patch_PLANMEASURE.py (update its NEW name).
- Checks before a push: the syntax checker on index.html (0 bad), `node --check` on changed JS, a secret scan, the relevant tests
  (NODE_PATH=/opt/node22/lib/node_modules, TZ=America/Chicago). Never run tools/tests/test_SUBINV.mjs.
- Release: version `33.554-<date>-rNNN` in index.html (every place) and version.txt; push HEAD:main only when origin/main is an
  ancestor; then wait for crm.grayco-cs.com/version.txt to show it and run one live check (CRM desktop + phone, portal, bids).
- Git: work on claude/* branches; no bare `git stash`; no PRs; GitHub only via `gh api` (REST).

## Owner decisions worth remembering
- Drive links open for anyone automatically; sub scopes are materials only; staff see subs' takeoffs silently; subs keep 50 MB uploads.
- All receipts go into the CRM (unsure → office notification); no double counting; retainage per job, default 0.
- Non-hourly staff, subs and customers stay signed in; hourly staff sign in as today.
- Septic is its own trade. Pre-bid alerts for priority 10 only. Hide QuickBooks wording. No bug-report button.
- Store prices (Home Depot, Lowe's and listed suppliers) are checked monthly; changes over 10% wait in Approvals.
- Electrical calculator defaults OK'd: 20 A general receptacles, a 20 A circuit per bathroom, smoke alarms on their own circuit.
- The manual estimate builder looks like a normal CRM page (white/light, purple main buttons, no dark bar or frame) and keeps its layout;
  the plan builder's look stays as it is (owner 12/22).
- Few buttons (owner 12/22): a page shows the two or three buttons people need, the rest sit in ⋯ More or a closed line; nothing is
  removed. Never say that something saves by itself or was saved; speak up only when a save did not land.
- Plan builder "Send to Estimate Builder": one estimate with a section per trade.
- Property manager portal (12/22): colors & options are kept per complex; every request is a lead. Only the portal's own 🚨 Emergency
  button starts the emergency chain and texts + e-mails the complex's maintenance contact (a sub or our tech, set on the CRM's 🏢 card);
  the manager never sees who, a sub never sees the customer. Rules: _lib/pmcare.js; run test_PMCARE + test_PROPMGR.
- Marketing tab tools are for the Marketing Manager and admins; nothing posts by itself.
- Message limits are per customer only (3 automatic a day each), never a total across customers. Staff are not bulk-texted either.
- A new Google lead texts nobody until an admin or the office gives it to someone; that person gets the text (emergencies at once).
- Maintenance plans are off on portals by default; a plan quoted on a job, or that job's own switch, adds them to that job.
- A paper dropped on a job goes on the portal without an e-mail; only invoices e-mail.
- Estimate page: long sections are closed drop-downs with a one-line summary; the defaults always apply.
- Setup list (owner to-dos) lives in the claude.ai artifact the owner uses each morning; one-time CRM clicks become ✅ Approvals cards.

- 24/7 emergency texts and calls ONLY for water damage / big leaks, tree damage, tarps and fire (owner 12/22). Everything else
  (no heat, a new unit, clogs …) is a 🔧 service call: 24–48 hours, a lead, no emergency texts to us.
- Property manager portal: Home lists the properties; tap one → its plan, documents, colors and jobs. GrayCo Care offers are off for
  property managers; a plan or document staff add to their customer card or their job shows under that property.
- A signed copy (signed in the portal, or a signed paper we put in) replaces its unsigned one everywhere (archived), estimates included.
  An unsigned estimate can be edited any time after saving; a signed one is locked and additions are a change order.
- Never ask staff to pick the job's state: it comes from the address (job, lead, plan); not known = say nothing. No notice may cover
  another page or the phone's bottom menu.

## Testing that catches real problems
- Every problem a real person hits (a screenshot, a portal-watch report, an owner complaint) gets a test that does exactly what
  they did, BEFORE the fix; the fix is done when that test passes. Keep those tests in tools/tests and run them in the nightly job.
- Test the way people actually use it, not only the way we built it: the other box on the form, a phone, a slow signal, an old
  page left open, someone with no papers yet.
