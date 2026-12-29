# Every automated message: texts, e-mails, push and bell (patch QUIETTEXT)

Owner 12/11: "I don't want to over-text and over-email subs, customers or employees — what isn't needed, what can I cool down,
what is needed and can't change."

Made from the list in netlify/functions/_lib/msgcatalog.js plus the staff-text kinds in _lib/stafftext.js (tools/build_messages_doc.js).
Switches: ⚙ Admin → Admin settings → 📱 Texts & e-mails (Owners / admins). Every row has one of three buckets:
**1 REQUIRED**: locked, cannot be turned off (legal, money, safety or security; the reason is given).
**2 USEFUL**: keep it, but cooled down (a digest, once only, or bell instead of a text).
**3 NOT NEEDED**: default Off.
"Wired" = the switch and the limits are enforced in the send path today. "Listed" = inventory only; its own ⚡ Automations switch
or settings card decides today.

## Owner text rules (12/11, patch TEXTRULES — _lib/textrules.js; these are the defaults)

1. **New-lead texts to the Owners** (Owner 1 / Owner 2, by role): only when that Owner is the lead's assigned person. Otherwise no
   text — the Owners see new leads in the CRM (Leads list / bell). Emergency leads still text (safety, locked).
2. **Auto-assign after 48 h**: a new lead nobody has 48 hours after it came in goes to the head estimator (the Senior Estimator, else
   the highest Estimator by the saved role order; no estimator → Owner 1, else an Admin), once, from the 10-minute server sweep.
   Logged on the lead ("Auto-assigned after 48 h — nobody had it"); the assignee gets a 🔔 and the normal assign notice.
3. **Approval pings**: 🔔 / ✅ Approvals only. Only an urgent approval with a time crunch (marked urgent / asap, an emergency kind,
   or a send-by / due / bid-due / customer-appointment deadline within 4 hours) reaches the phone, once. No 8 AM "still waiting" text.
4. **Bid reminders**: one text the morning (7 AM on) a Priority 10 bid is due, to the person assigned on it. Every other bid
   reminder (7 / 3 / 1 days, due tomorrow, due in 1 hour, pre-bid meetings, sub bids missing, below Priority 10) → 🔔 only.
5. **Job notices** (bid wins over the estimate pick, subs taken off a lost job, order materials): 🔔 Bell only (the owner is deciding).

Admin can still change every row that is not locked; "Text" on the bid-reminder row still means the Priority 10 due-day text only.

## Limits (server-side, required kinds never count)

| Audience | Limit (default) | Over the limit | Where |
|---|---|---|---|
| Employees | 6 automated texts / person / day; the same text once in 24 h | 🔔 bell | _lib/smsalert.js notify / staffDirect |
| Subs | 2 automated e-mails + texts / sub / day (what a person sends — invites, messages — does not count) | their portal only | _lib/subnotify.js send |
| Customers | 1 a day and 3 a week | a portal post | _lib/custreach.js deliver |

Quiet hours stay: employees 6 PM – 7 AM, Owners until 9 PM, weekends quiet (staff); subs 6 PM – 7 AM; customers 7 PM – 7 AM.
**Staff daily digest** (off by default): the notice kinds marked "digest" go into ONE summary text or e-mail a day (default 4 PM)
instead of one text each.

**Data-entry mode**: every customer send is held until **2027-01-08** (_lib/pause.js), except a reply the customer asked for
(sign-in code / reset, STOP / HELP), an emergency reply and the first-appointment welcome. On 2027-01-08 a customer kind starts
only if its ⚡ Automations switch is ON. ON by default today, so these start then: lead texts (qualify / "a PM will reach out"),
missed-call text-back, the 7 AM release of held items and approved scheduled posts. Everything else listed below for customers is OFF
in ⚡ Automations and stays off until someone turns it on.

**New customers only** (owner 12/24, _lib/newcust.js): from 2027-01-08, 9 AM, automatic texts and e-mails go only to people first added on
or after that day (by phone, e-mail or address, not by job; unknown = from before). Customers from before see things on their portal page only.
Nothing that was waiting, held or approved before then is sent; it is archived and the office gets one list. What a person sends by hand,
codes a customer asks for, STOP / HELP and emergencies always go.

## Employees

| Message | Channel | Trigger | How often | Who approves | Today | Bucket | Recommendation | Setting now | Wired |
|---|---|---|---|---|---|---|---|---|---|
| Job won / is active / no sub picked yet | Text (push first) | A job is won or made active and a trade has no sub | Was: on every device that saw the job (repeats) | Nobody (automatic) | Bell only (since 12/11) | 2 USEFUL (keep, cool down) | Bell only — the PM knows the job is won; one bell per job. | Bell only | yes |
| Job notices (bid wins over the estimate pick, subs taken off a lost job, order materials) | Text (push first) | Award / revert / materials on a job | A few a week per PM | Nobody (automatic) | Bell only (12/11; owner 12/16: texts only for urgent things) | 2 USEFUL (keep, cool down) | Bell only (owner 12/11; 12/16 texts only for urgent things). | Bell only | yes |
| Inspections (failed / partial, the day before) | Text (push first) | An inspection result or the day before | Per inspection | Nobody (automatic) | Bell only; a FAILED inspection still texts (12/16) | 2 USEFUL (keep, cool down) | Bell only; a FAILED inspection still texts (the job is stopped until it is fixed and re-inspected). | Bell only | yes |
| Job paperwork to-dos (push only, weekdays) | Text (push first) | A document is due | Push only — never a text | Nobody (automatic) | Bell only (since 12/16) | 2 USEFUL (keep, cool down) | Bell only (12/16). | Bell only | yes |
| Team job messages (💬 Job Messages, marketing manager messages) | Text (push first) | Someone messages them | Per message | Nobody (automatic) | Bell only (since 12/16) | 2 USEFUL (keep, cool down) | Bell only (12/16) — 💬 Job Messages; a person who needs someone now sends a nudge. | Bell only | yes |
| A lead / job assigned to you (PM, estimator, pre-bid, signed contract) | Text (push first) | Assigned | Per assignment | Nobody (automatic) | Bell only; a customer lead to call still texts (12/16) | 2 USEFUL (keep, cool down) | Bell only (12/16) — one 🔔 per assignment; a lead given to you with the customer's number to call still texts. | Bell only | yes |
| Lead notices from the CRM (new lead assigned, PM on a won bid, pick denied) | Text (push first) | A person assigns / decides | Per lead | Nobody (automatic) | Bell only (since 12/16) | 2 USEFUL (keep, cool down) | Bell only (12/16). | Bell only | yes |
| Leads (a new customer lead / an emergency texts; office notes, bid invitations and follow-ups 🔔) | Text (push first) | A new lead | Per lead (7 AM bundle overnight) | Nobody (automatic) | Bell only; an emergency or a new customer lead still texts (12/16) | 2 USEFUL (keep, cool down) | Bell only (12/16); an emergency or a new customer lead (a customer waiting on a call) still texts. | Bell only | yes |
| Bid reminders (a text only the morning a Priority 10 bid is due; every other step 🔔) | Text (push first) | The morning a Priority 10 bid is due (7 AM on) | Once per Priority 10 bid | Nobody (automatic) | Text: P10 bid-due morning only; the rest 🔔 (12/11) | 2 USEFUL (keep, cool down) | A text only the morning a Priority 10 bid is due (owner 12/11); every other bid reminder 🔔. | Text | yes |
| A GC invited us to bid (job, GC, city, due date + the lead's link; answered with a priority and a name) | Text (push first) | A GC's invitation becomes a lead | Once per job; more than 3 at once = one text | Nobody (automatic) | Text (12/23) | 2 USEFUL (keep, cool down) | Keep — answer with a priority and a name. | Text | yes |
| Approvals waiting on you — only urgent ones (marked urgent, emergency, or due within 4 h); tax deadlines | Text (push first) | An urgent approval with a time crunch (the rest: 🔔 / ✅ Approvals) | Rare — once per urgent approval | Nobody (automatic) | Text: urgent only; the rest 🔔 (12/11) | 2 USEFUL (keep, cool down) | Urgent with a time crunch only (owner 12/11); everything else 🔔 / ✅ Approvals. | Text | yes |
| Approval notices (sent back to you, price changes) | Text (push first) | An approval is sent back / a price changes | Per approval | Nobody (automatic) | Bell only (since 12/16) | 2 USEFUL (keep, cool down) | Bell only (12/16). | Bell only | yes |
| Customer texts to the GrayCo number | Text (push first) | A customer texts | Per text | Nobody (automatic) | Text | 2 USEFUL (keep, cool down) | Keep — a customer is waiting. | Text | yes |
| Sub texts | Text (push first) | A sub texts | Per text | Nobody (automatic) | Text | 2 USEFUL (keep, cool down) | Keep — a sub is waiting. | Text | yes |
| Missed calls (screened callers) | Text (push first) | A missed call | Per call | Nobody (automatic) | Text | 2 USEFUL (keep, cool down) | Keep — call back. | Text | yes |
| A customer answered an appointment text (to the person coming / the PM) | Text (push first) | A customer answers an appointment text | Per answer | Nobody (automatic) | Text — a customer is waiting (12/16) | 2 USEFUL (keep, cool down) | Keep — a customer answered an appointment and is waiting. | Text | yes |
| Problem reports (fixed / answered) | Text (push first) | An admin answers | Rare | Nobody (automatic) | Bell only (since 12/16) | 2 USEFUL (keep, cool down) | Bell only. | Bell only | yes |
| Info notices (other CRM screens) | Text (push first) | Varies | Rare | Nobody (automatic) | Bell only (since 12/16) | 2 USEFUL (keep, cool down) | Bell only. | Bell only | yes |
| Owner updates (stuck items, the Friday update) | Text (push first) | Daily stuck check / Friday | Once a day at most | Nobody (automatic) | Bell only (since 12/16) | 2 USEFUL (keep, cool down) | Bell only (12/16). | Bell only | yes |
| Admin / system alerts (backup / health failures, executive notes, problem reports) | Text (push first) | Something failed | Rare | Nobody (automatic) | Text | 2 USEFUL (keep, cool down) | Keep — a backup / health check failed. | Text | yes |
| Other automated staff texts | Text (push first) | Varies | Rare | Nobody (automatic) | Bell only (since 12/16) | 2 USEFUL (keep, cool down) | Bell only. | Bell only | yes |
| Emergencies and call-outs (water / fire / storm, sick / late) | Text (push first) | At once, any hour | Rare | Nobody (automatic) | Text | 1 REQUIRED (locked) | Locked: Safety — an emergency or a call-out must reach people at once, any hour. | Locked | yes |
| 📌 Follow-ups from an admin (the note they typed) | Text (push first) | An admin taps 📌 Follow up on a lead or job | By hand — rare | Nobody (automatic) | Text | 1 REQUIRED (locked) | Locked: An admin typed it by hand — always a text (held to 7 AM in the employee quiet hours). | Locked | yes |
| Staff sign-in codes / password resets | E-mail / text | The person asks | On request | Nobody (automatic) | Always | 1 REQUIRED (locked) | Locked: Security — the person asked for it; without it they cannot sign in. | Locked | listed |
| Serious safety incident alert (injury / death) | Text + e-mail | A serious incident is reported | Rare | Nobody (automatic) | Always | 1 REQUIRED (locked) | Locked: Safety / OSHA reporting clock (8 / 24 hours). | Locked | listed |
| 7 AM field dispatch (today's jobs) | E-mail + push | 7 AM weekdays | Daily per superintendent | Nobody (automatic) | On | 2 USEFUL (keep, cool down) | Keep — one a day. Fold into the staff daily digest when it is on. | - | listed |
| Approvals digest, owner scorecard, noon "not opened" push | E-mail + push | 7 AM / noon | Daily | Nobody (automatic) | On | 2 USEFUL (keep, cool down) | Keep the 7 AM digest; drop the noon push (bell only). | - | listed |
| Today's plan 6 AM e-mail (opt-in) | E-mail | 6 AM | Daily (opted-in people) | Nobody (automatic) | Opt-in | 2 USEFUL (keep, cool down) | Keep opt-in only. | - | listed |
| Bid-due / speed-to-lead e-mails ("bid due in 1 h / today / tomorrow", "reach out") | E-mail | Bid due, lead not contacted | Several a day | Nobody (automatic) | On | 2 USEFUL (keep, cool down) | Cool down: "due today" + "due in 1 h" only; drop "tomorrow" (bell). | - | listed |
| Estimator e-mails (batched) | E-mail | Estimate events | Batched | Nobody (automatic) | On | 2 USEFUL (keep, cool down) | Keep batched. | - | listed |
| Estimate price watch (material prices up 5 %+) | E-mail | Price change on an open estimate | Weekly-ish | Nobody (automatic) | On | 3 NOT NEEDED (Off) | Not needed by e-mail — bell / To-Do only. | - | listed |
| Company documents expiring (our COI / W-9 / license) | E-mail + To-Do | A company paper nears expiry | Rare | Nobody (automatic) | On | 2 USEFUL (keep, cool down) | Keep (admins only). | - | listed |
| Nightly data check 7 AM alert | E-mail + To-Do | 7 AM | Daily | Nobody (automatic) | On | 2 USEFUL (keep, cool down) | To-Do only; e-mail weekly. | - | listed |
| Tax deadline alerts | Text / e-mail | 7 days before, the day, overdue | Few a month | Nobody (automatic) | On | 2 USEFUL (keep, cool down) | Keep — money deadlines (penalties). | - | listed |
| Thursday payroll check | E-mail | Thursday | Weekly | Nobody (automatic) | On | 2 USEFUL (keep, cool down) | Keep — weekly. | - | listed |
| CRM health e-mail (1st of the month) + equipment reminders | E-mail + To-Do | Monthly / daily | Monthly | Nobody (automatic) | On | 2 USEFUL (keep, cool down) | Keep monthly. | - | listed |
| "My data" monthly e-mails | E-mail | Monthly | Monthly per person | Nobody (automatic) | On | 3 NOT NEEDED (Off) | Not needed — the numbers are in the CRM. Off. | - | listed |
| Marketing rank + monthly report (staff) | E-mail | Monday / monthly | Weekly | Nobody (automatic) | On | 2 USEFUL (keep, cool down) | Monthly only (drop the Monday rank e-mail). | - | listed |
| Vehicle reminders (oil, registration, insurance) | E-mail | Due dates | Rare | Nobody (automatic) | On | 2 USEFUL (keep, cool down) | Keep — once per due item. | - | listed |
| Mortgage-check / warranty-ticket nudges | E-mail | Stuck 48 h | Rare | Nobody (automatic) | On | 2 USEFUL (keep, cool down) | Bell / To-Do; e-mail once. | - | listed |
| "Sub hasn't confirmed tomorrow" to the PM | Push / text | Evening before a start | Per start | Nobody (automatic) | On | 2 USEFUL (keep, cool down) | Keep — one per start. | - | listed |

## Subs

| Message | Channel | Trigger | How often | Who approves | Today | Bucket | Recommendation | Setting now | Wired |
|---|---|---|---|---|---|---|---|---|---|
| Password reset link | E-mail | The sub asks | On request | Nobody (automatic) | Always | 1 REQUIRED (locked) | Locked: Security — the person asked for it. | Locked | yes |
| Sign-in / sign-up code | E-mail / text | The sub asks | On request | Nobody (automatic) | Always | 1 REQUIRED (locked) | Locked: Security — the person asked for it. | Locked | yes |
| "You are approved" / coworker join link | E-mail | GrayCo approves the account | Once | Nobody (automatic) | Always | 1 REQUIRED (locked) | Locked: Account access — they cannot start without it (once). | Locked | yes |
| Bid invite (a sub we picked) | E-mail (+ portal) | Staff invites to a bid | Per invite; held 6 PM–7 AM | Nobody (automatic) | Urgent → e-mail | 2 USEFUL (keep, cool down) | Keep — once per job; held to 7 AM. | As today | yes |
| New public bid posted | Portal | A public bid job | Many | Nobody (automatic) | Portal only | 3 NOT NEEDED (Off) | Not needed — the 📋 Jobs to bid list shows them. Off. | Off | yes |
| Plans / bid items posted | Portal | Plans added | Per job | Nobody (automatic) | Portal only | 3 NOT NEEDED (Off) | Not needed — they see the plans on the job. Off. | Off | yes |
| Bid due reminder (within 24 h, said "I'm bidding") | E-mail (+ portal) | 24 h before due | Once per bid | Nobody (automatic) | Urgent | 2 USEFUL (keep, cool down) | Keep — once. | As today | yes |
| Addendum / due date changed (bidders only) | E-mail (+ portal) | Scope / due date change | Per change | Nobody (automatic) | Urgent | 2 USEFUL (keep, cool down) | Keep — only when scope or due date changes. | As today | yes |
| Bid job update (details, open / closed) | Portal | Job edited | Many | Nobody (automatic) | Portal only | 3 NOT NEEDED (Off) | Not needed. Off. | Off | yes |
| Question answered | Portal | GrayCo answers | Per answer | Nobody (automatic) | Portal only | 2 USEFUL (keep, cool down) | Portal only (bell). | As today | yes |
| Note / question on their bid | Portal | GrayCo comments | Per note | Nobody (automatic) | Portal only | 2 USEFUL (keep, cool down) | Portal only (bell). | As today | yes |
| Award — you got the job | E-mail (+ portal) | Bid accepted | Once | Nobody (automatic) | Urgent | 2 USEFUL (keep, cool down) | Keep — once. | As today | yes |
| Not awarded / job lost (no not-selected notes — owner 12/14) | Portal | GrayCo lost the job (not when another bid is used) | Once | Nobody (automatic) | Portal only | 2 USEFUL (keep, cool down) | Portal only (bell). | As today | yes |
| Schedule change (work within 72 h) | E-mail / text | Start moved | Per change | Nobody (automatic) | Urgent | 2 USEFUL (keep, cool down) | Keep — within 72 h only. | As today | yes |
| Schedule reminder (evening before / first day) | Portal (text if on) | 6 PM day before / 1 h before | Per start | Nobody (automatic) | Portal only | 2 USEFUL (keep, cool down) | One reminder the day before (not also 1 h before). | As today | yes |
| Message / site note from GrayCo | Portal | Staff posts in their thread | Per message | Nobody (automatic) | Portal only | 2 USEFUL (keep, cool down) | Portal; one bundled e-mail a day at most. | As today | yes |
| Scope / PO / change order to review | Portal | Posted for them | Per paper | Nobody (automatic) | Portal only | 2 USEFUL (keep, cool down) | Portal only. | As today | yes |
| Paper to sign | Portal | ✍️ Needs signature | Per paper | Nobody (automatic) | Portal only | 2 USEFUL (keep, cool down) | Portal; one e-mail if unsigned after 3 days. | As today | yes |
| Materials request / answer | Portal | Request posted | Per request | Nobody (automatic) | Portal only | 2 USEFUL (keep, cool down) | Portal only. | As today | yes |
| Paper expired (COI / WC / license / W-9) | E-mail (+ portal) | It ran out | Once | Nobody (automatic) | Urgent | 1 REQUIRED (locked) | Locked: Legal / insurance — an uninsured or unlicensed sub cannot be scheduled or paid (once). | Locked | yes |
| Paper expiring soon (portal at 30 / 14 days) | Portal banner | Before expiry | Twice | Nobody (automatic) | Portal only | 2 USEFUL (keep, cool down) | Cool down: one notice at 30 days + the banner. | As today | yes |
| Paper not accepted | E-mail | GrayCo denies an upload | Per upload | Nobody (automatic) | Goes (passes data-entry mode) | 2 USEFUL (keep, cool down) | Keep — once per upload. | As today | yes |
| W-9 / COI request | Portal | A bid waits on papers | Per request | Nobody (automatic) | Portal only | 2 USEFUL (keep, cool down) | Portal; once. | As today | yes |
| Payment problem (invoice sent back, check problem) | E-mail | Something stops their pay | Rare | Nobody (automatic) | Urgent | 1 REQUIRED (locked) | Locked: Money — they are owed and something blocks the payment. | Locked | yes |
| Lien waiver to sign (needed to get paid) | E-mail | A payment needs a waiver | Per payment | Nobody (automatic) | Urgent | 1 REQUIRED (locked) | Locked: Legal / money — lien law; no waiver, no payment. | Locked | yes |
| STOP / HELP answers | Text | They text STOP / HELP | On request | Nobody (automatic) | Always | 1 REQUIRED (locked) | Locked: Carrier / TCPA rules — an opt-out must be confirmed. | Locked | listed |

## Suppliers

| Message | Channel | Trigger | How often | Who approves | Today | Bucket | Recommendation | Setting now | Wired |
|---|---|---|---|---|---|---|---|---|---|
| Purchase order e-mail | E-mail | A person approves the PO on ✅ Approvals | Per order | PM / office (✅ Approvals) | Approval-gated | 2 USEFUL (keep, cool down) | Keep — a person approves each one. | - | listed |
| Supplier paper expired (COI / W-9) | E-mail | It ran out | Once | Nobody (automatic) | On | 2 USEFUL (keep, cool down) | Keep — once. | - | listed |

## Customers

| Message | Channel | Trigger | How often | Who approves | Today | Bucket | Recommendation | Setting now | Wired |
|---|---|---|---|---|---|---|---|---|---|
| Portal sign-in code / password reset | Text / e-mail | The customer asks | On request | Nobody (automatic) | Always (passes data-entry mode) | 1 REQUIRED (locked) | Locked: Security — the person asked for it. | Locked | listed |
| E-signed contract copy | E-mail | The customer signs | Once per paper | Nobody (automatic) | Always | 1 REQUIRED (locked) | Locked: Legal — e-sign law (ESIGN / UETA) says the signer gets a copy. | Locked | listed |
| Right-to-cancel notice (3-day) | E-mail / paper | A home contract is signed | Once | Nobody (automatic) | With the contract | 1 REQUIRED (locked) | Locked: Legal — the cooling-off notice must be given. | Locked | listed |
| Payment receipt | E-mail | A payment is made | Per payment | Nobody (automatic) | Always | 1 REQUIRED (locked) | Locked: Money — proof of payment. | Locked | listed |
| Lien / pre-lien notices (deadlines) | Mail / e-mail | State deadline | Per job when needed | Office | Office sends | 1 REQUIRED (locked) | Locked: Legal — lien rights are lost if the notice deadline passes. | Locked | listed |
| Emergency / water-loss replies and dispatch | Text / call | Emergency words, press 1 | Per emergency | Nobody (automatic) | Always (any hour) | 1 REQUIRED (locked) | Locked: Safety — an active water / fire / storm loss. | Locked | listed |
| STOP / HELP answers | Text | They text STOP / HELP | On request | Nobody (automatic) | Always | 1 REQUIRED (locked) | Locked: Carrier / TCPA rules — an opt-out must be confirmed. | Locked | listed |
| Past-due FINAL notice (day 30, commercial day 90) | Text / e-mail (their setting) | Last past-due step | Once | Office (✅ Approvals) | By their setting (waits for 2027-01-08) | 1 REQUIRED (locked) | Locked: Money / legal — the last notice before collections or a lien. | Locked | yes |
| Missed-call text-back | Text | A missed call | Once per call | Nobody (automatic) | On (held by data-entry mode except emergencies) (waits for 2027-01-08) | 2 USEFUL (keep, cool down) | Keep — once per caller per day. | - | listed |
| Lead texts: thanks / what you need, then "a PM will reach out" | Text | New lead / marked GOOD | Twice per lead | Nobody (automatic) | On after 1/8/2027 (waits for 2027-01-08) | 2 USEFUL (keep, cool down) | Keep — once each. | - | listed |
| 🤝 Referred friend: "Hi Sam, your friend Pat Sample referred you to GrayCo Construction. We would love to hear about your project. Reply here or call 901-585-0944. Reply STOP to opt out." | Text | A customer adds a friend in the portal (Refer a friend), who said it is OK | Once, ever, per friend (5 a day per customer, 20 a day in all) | Nobody (automatic) | On after 1/8/2027 (waits for 2027-01-08) | 2 USEFUL (keep, cool down) | Keep — once. Off = the lead only. | As today | yes |
| 👋 Welcome text + e-mail (new customer) | Text + e-mail | First appointment / job | Once | Nobody (automatic) | On (allowed in data-entry mode) | 2 USEFUL (keep, cool down) | Keep — once. E-mail only when no cell. | - | listed |
| Appointment confirmation + 4 PM day-before reminder | Text | Schedule change / day before | Per appointment | Nobody (automatic) | Off (waits for 2027-01-08) | 2 USEFUL (keep, cool down) | Keep — one confirmation + one reminder. | - | listed |
| Text auto-answers (rules / hours) | Text | A customer texts | Per text | Nobody (automatic) | Off (waits for 2027-01-08) | 3 NOT NEEDED (Off) | Not needed — a person answers. Off (STOP / HELP still answer). | - | listed |
| Invoice | Portal; e-mail if not active | Invoice approved | Per invoice | Office (✅ Approvals) | Approval-gated (waits for 2027-01-08) | 2 USEFUL (keep, cool down) | Keep — portal first, e-mail only when not active. | As today | yes |
| Final invoice + reminders every 15 days | Portal / e-mail | Job complete, unpaid | Every 15 days | Nobody (automatic) | Off (waits for 2027-01-08) | 2 USEFUL (keep, cool down) | Cool down: reminders every 30 days, max 2. | As today | yes |
| Past-due reminders (before the final notice) | Portal / e-mail / text | Invoice late | Weekly steps | Office (✅ Approvals) | Off (waits for 2027-01-08) | 2 USEFUL (keep, cool down) | Cool down: 2 reminders, then the final notice. | As today | yes |
| Monthly statement (balance) | E-mail | 1st of the month | Monthly | Office (✅ Approvals) | Off (waits for 2027-01-08) | 2 USEFUL (keep, cool down) | Keep monthly, approved. | - | listed |
| Estimate follow-up texts (day 3 and day 7) | Text | Estimate sent, not signed | 2 per estimate | Nobody (automatic) | Off (waits for 2027-01-08) | 2 USEFUL (keep, cool down) | Cool down: one follow-up (day 5). | As today | yes |
| "We need from you" (insurance papers) reminder | Portal / text | Day 3 | Once | Office (✅ Approvals) | Off (waits for 2027-01-08) | 2 USEFUL (keep, cool down) | Keep — once. | As today | yes |
| Job-complete thank-you + Google review link | Text | Fully paid | Once | A person (✅ Approvals) | Off (waits for 2027-01-08) | 2 USEFUL (keep, cool down) | Keep — once, approved. | As today | yes |
| Portal invite / link (until they sign in) | E-mail / text | New job | Once | Nobody (automatic) | Off (waits for 2027-01-08) | 2 USEFUL (keep, cool down) | Keep — once. | As today | yes |
| Weekly update (portal post) | Portal | Friday, approved | Weekly | PM (✅ Approvals) | Off (waits for 2027-01-08) | 2 USEFUL (keep, cool down) | Portal only (bell). | Bell only | yes |
| Customer app pushes | Push | Portal news | Per item | Nobody (automatic) | Off (waits for 2027-01-08) | 2 USEFUL (keep, cool down) | Keep — held overnight. | As today | yes |
| "Something new in your portal" e-mails | E-mail | New papers | Per paper | Nobody (automatic) | Off (waits for 2027-01-08) | 3 NOT NEEDED (Off) | Not needed — the app push covers it. Off. | - | listed |
| One-year note | E-mail | 1 year after completion | Once | Nobody (automatic) | Off (waits for 2027-01-08) | 3 NOT NEEDED (Off) | Not needed. Off. | - | listed |
| Lost-lead win-back | E-mail / text | 6 / 12 months after lost | Twice | A person (✅ Approvals) | Off (waits for 2027-01-08) | 3 NOT NEEDED (Off) | Not needed. Off. | - | listed |
| Roof inspection / warranty check-up offers, event reminders, newsletter | E-mail | Seasonal / monthly | Monthly | A person (✅ Approvals) | Off (waits for 2027-01-08) | 3 NOT NEEDED (Off) | Not needed — Off (marketing, opt-in only). | - | listed |
| Depreciation follow-ups to the adjuster (every 7 days) | E-mail | Depreciation packet sent | Weekly | PM (✅ Approvals) — the first one per claim; the rest go by themselves until the adjuster replies | Off (waits for 2027-01-08) | 2 USEFUL (keep, cool down) | Cool down: every 14 days, max 3. | - | listed |
| Bid-result e-mail to the GC (7 days after due) | E-mail | 7 days after a bid | Once | Nobody (automatic) | Off (waits for 2027-01-08) | 2 USEFUL (keep, cool down) | Keep — once. | - | listed |

## Bucket lists (short)

### 1 REQUIRED (locked)

- **Employees:** Emergencies and call-outs (water / fire / storm, sick / late); 📌 Follow-ups from an admin (the note they typed); Staff sign-in codes / password resets; Serious safety incident alert (injury / death)
- **Subs:** Password reset link; Sign-in / sign-up code; "You are approved" / coworker join link; Paper expired (COI / WC / license / W-9); Payment problem (invoice sent back, check problem); Lien waiver to sign (needed to get paid); STOP / HELP answers
- **Customers:** Portal sign-in code / password reset; E-signed contract copy; Right-to-cancel notice (3-day); Payment receipt; Lien / pre-lien notices (deadlines); Emergency / water-loss replies and dispatch; STOP / HELP answers; Past-due FINAL notice (day 30, commercial day 90)

### 2 USEFUL (keep, cool down)

- **Employees:** Job won / is active / no sub picked yet (Bell only — the PM knows the job is won; one bell per job); Job notices (bid wins over the estimate pick, subs taken off a lost job, order materials) (Bell only (owner 12/11; 12/16 texts only for urgent things)); Inspections (failed / partial, the day before) (Bell only; a FAILED inspection still texts (the job is stopped until it is fixed and re-inspected)); Job paperwork to-dos (push only, weekdays) (Bell only (12/16)); Team job messages (💬 Job Messages, marketing manager messages) (Bell only (12/16) — 💬 Job Messages; a person who needs someone now sends a nudge); A lead / job assigned to you (PM, estimator, pre-bid, signed contract) (Bell only (12/16) — one 🔔 per assignment; a lead given to you with the customer's number to call still texts); Lead notices from the CRM (new lead assigned, PM on a won bid, pick denied) (Bell only (12/16)); Leads (a new customer lead / an emergency texts; office notes, bid invitations and follow-ups 🔔) (Bell only (12/16); an emergency or a new customer lead (a customer waiting on a call) still texts); Bid reminders (a text only the morning a Priority 10 bid is due; every other step 🔔) (A text only the morning a Priority 10 bid is due (owner 12/11); every other bid reminder 🔔); A GC invited us to bid (job, GC, city, due date + the lead's link; answered with a priority and a name) (Keep — answer with a priority and a name); Approvals waiting on you — only urgent ones (marked urgent, emergency, or due within 4 h); tax deadlines (Urgent with a time crunch only (owner 12/11); everything else 🔔 / ✅ Approvals); Approval notices (sent back to you, price changes) (Bell only (12/16)); Customer texts to the GrayCo number (Keep — a customer is waiting); Sub texts (Keep — a sub is waiting); Missed calls (screened callers) (Keep — call back); A customer answered an appointment text (to the person coming / the PM) (Keep — a customer answered an appointment and is waiting); Problem reports (fixed / answered) (Bell only); Info notices (other CRM screens) (Bell only); Owner updates (stuck items, the Friday update) (Bell only (12/16)); Admin / system alerts (backup / health failures, executive notes, problem reports) (Keep — a backup / health check failed); Other automated staff texts (Bell only); 7 AM field dispatch (today's jobs) (Keep — one a day. Fold into the staff daily digest when it is on); Approvals digest, owner scorecard, noon "not opened" push (Keep the 7 AM digest; drop the noon push (bell only)); Today's plan 6 AM e-mail (opt-in) (Keep opt-in only); Bid-due / speed-to-lead e-mails ("bid due in 1 h / today / tomorrow", "reach out") (Cool down: "due today" + "due in 1 h" only; drop "tomorrow" (bell)); Estimator e-mails (batched) (Keep batched); Company documents expiring (our COI / W-9 / license) (Keep (admins only)); Nightly data check 7 AM alert (To-Do only; e-mail weekly); Tax deadline alerts (Keep — money deadlines (penalties)); Thursday payroll check (Keep — weekly); CRM health e-mail (1st of the month) + equipment reminders (Keep monthly); Marketing rank + monthly report (staff) (Monthly only (drop the Monday rank e-mail)); Vehicle reminders (oil, registration, insurance) (Keep — once per due item); Mortgage-check / warranty-ticket nudges (Bell / To-Do; e-mail once); "Sub hasn't confirmed tomorrow" to the PM (Keep — one per start)
- **Subs:** Bid invite (a sub we picked) (Keep — once per job; held to 7 AM); Bid due reminder (within 24 h, said "I'm bidding") (Keep — once); Addendum / due date changed (bidders only) (Keep — only when scope or due date changes); Question answered (Portal only (bell)); Note / question on their bid (Portal only (bell)); Award — you got the job (Keep — once); Not awarded / job lost (no not-selected notes — owner 12/14) (Portal only (bell)); Schedule change (work within 72 h) (Keep — within 72 h only); Schedule reminder (evening before / first day) (One reminder the day before (not also 1 h before)); Message / site note from GrayCo (Portal; one bundled e-mail a day at most); Scope / PO / change order to review (Portal only); Paper to sign (Portal; one e-mail if unsigned after 3 days); Materials request / answer (Portal only); Paper expiring soon (portal at 30 / 14 days) (Cool down: one notice at 30 days + the banner); Paper not accepted (Keep — once per upload); W-9 / COI request (Portal; once)
- **Suppliers:** Purchase order e-mail (Keep — a person approves each one); Supplier paper expired (COI / W-9) (Keep — once)
- **Customers:** Missed-call text-back (Keep — once per caller per day); Lead texts: thanks / what you need, then "a PM will reach out" (Keep — once each); 🤝 Referred friend: "Hi Sam, your friend Pat Sample referred you to GrayCo Construction. We would love to hear about your project. Reply here or call 901-585-0944. Reply STOP to opt out." (Keep — once. Off = the lead only); 👋 Welcome text + e-mail (new customer) (Keep — once. E-mail only when no cell); Appointment confirmation + 4 PM day-before reminder (Keep — one confirmation + one reminder); Invoice (Keep — portal first, e-mail only when not active); Final invoice + reminders every 15 days (Cool down: reminders every 30 days, max 2); Past-due reminders (before the final notice) (Cool down: 2 reminders, then the final notice); Monthly statement (balance) (Keep monthly, approved); Estimate follow-up texts (day 3 and day 7) (Cool down: one follow-up (day 5)); "We need from you" (insurance papers) reminder (Keep — once); Job-complete thank-you + Google review link (Keep — once, approved); Portal invite / link (until they sign in) (Keep — once); Weekly update (portal post) (Portal only (bell)); Customer app pushes (Keep — held overnight); Depreciation follow-ups to the adjuster (every 7 days) (Cool down: every 14 days, max 3); Bid-result e-mail to the GC (7 days after due) (Keep — once)

### 3 NOT NEEDED (Off)

- **Employees:** Estimate price watch (material prices up 5 %+); "My data" monthly e-mails
- **Subs:** New public bid posted; Plans / bid items posted; Bid job update (details, open / closed)
- **Customers:** Text auto-answers (rules / hours); "Something new in your portal" e-mails; One-year note; Lost-lead win-back; Roof inspection / warranty check-up offers, event reminders, newsletter

