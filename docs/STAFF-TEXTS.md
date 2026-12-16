# Staff texts — every automated text the CRM sends to staff (patch QUIETTEXT)

Owner 12/11: "We don't need to be texted job is won, we know. Don't over text us."

Each kind: **Text** (phone push, else a text), **Bell only** (in-CRM To-Do / bell, no text, no push) or **Off** — switch in ⚙ Admin → Admin settings → 📱 Staff texts (Owners / admins). Emergencies and call-outs always text.

Global guard (server, netlify/functions/_lib/smsalert.js + _lib/stafftext.js): the same person + the same message (or the same kind + job) at most once in 24 h; at most 6 automated texts per person per day (over → bell; leads, emergencies and customer / sub conversations not capped); quiet hours unchanged (employees 6 PM–7 AM, Owners until 9 PM, weekends quiet — held to 7 AM). Every suppressed text is logged (gc_sms_alerts_state guard.log).

| Kind | Group | Text | Who gets it | Trigger | How often | Default | Chatty? |
|---|---|---|---|---|---|---|---|
| jobstatus | Jobs | Job won / is active / no sub picked yet | The job's PM | A job is won or made active and a trade has no sub | Was: on every device that saw the job (repeats) | Bell only | yes — ask the owner |
| n_job | Jobs | Job notices (bid wins over the estimate pick, subs taken off a lost job, order materials) | The job's PM | Award / revert / materials on a job | A few a week per PM | Bell only (12/11 — owner deciding) | yes — ask the owner |
| n_inspection | Jobs | Inspections (failed / partial, the day before) | The PM / superintendent | An inspection result or the day before | Per inspection | Text |  |
| n_doc | Jobs | Job paperwork to-dos (push only, weekdays) | The job's PM | A document is due | Push only — never a text | Text |  |
| a_jobmsg | Jobs | Team job messages (💬 Job Messages, marketing manager messages) | The people tagged | Someone messages them | Per message | Text |  |
| a_assigned | Leads | A lead / job assigned to you (PM, estimator, pre-bid, signed contract) | The person assigned | Assigned | Per assignment | Text |  |
| n_lead | Leads | Lead notices from the CRM (new lead assigned, PM on a won bid, pick denied) | The PM / estimator | A person assigns / decides | Per lead | Text |  |
| a_lead | Leads | New leads (Owners: only a lead assigned to them — the rest in the CRM; emergencies always) | The lead's assigned person (an Owner only when it is theirs) + whoever turned it on | A new lead | Per lead (7 AM bundle overnight) | Text (Owners: only when assigned) | yes — ask the owner |
| a_bidreq | Leads | Bid reminders (a text only the morning a Priority 10 bid is due; every other step 🔔) | The person assigned on the bid | The morning a Priority 10 bid is due (7 AM on) | Once per Priority 10 bid | Text (P10 due-day only; rest 🔔) | yes — ask the owner |
| a_approvals | Approvals | Approvals waiting on you — only urgent ones (marked urgent, emergency, or due within 4 h); tax deadlines | The approver | An urgent approval with a time crunch (the rest: 🔔 / ✅ Approvals) | Rare — once per urgent approval | Text (urgent only; rest 🔔) | yes — ask the owner |
| n_approval | Approvals | Approval notices (sent back to you, price changes) | The person | An approval is sent back / a price changes | Per approval | Text |  |
| a_cust | Conversations | Customer texts to the GrayCo number | Per the 📱 Text alerts card | A customer texts | Per text | Text |  |
| a_subs | Conversations | Sub texts | Per the 📱 Text alerts card | A sub texts | Per text | Text |  |
| a_missed | Conversations | Missed calls (screened callers) | Per the 📱 Text alerts card | A missed call | Per call | Text |  |
| a_direct | Conversations | Answers / welcome texts to one staff cell (appointment replies, job assigned by the bid portal) | That person | A customer answers / an assignment | Per event | Text |  |
| n_problem | Office & admin | Problem reports (fixed / answered) | The person who reported it | An admin answers | Rare | Text |  |
| n_info | Office & admin | Info notices (other CRM screens) | The person named | Varies | Rare | Text |  |
| a_owner | Office & admin | Owner updates (stuck items, the Friday update) | Owners | Daily stuck check / Friday | Once a day at most | Text |  |
| a_system | Office & admin | Admin / system alerts (backup / health failures, executive notes, problem reports) | Admins | Something failed | Rare | Text |  |
| a_other | Office & admin | Other automated staff texts | Varies | Varies | Rare | Text |  |
| emergency | Safety | Emergencies and call-outs (water / fire / storm, sick / late) | On call, admins, the PM | At once, any hour | Rare | Text (locked) |  |
| nudge | Jobs | 📌 Follow-ups from an admin (the note they typed) | The PM / APM / superintendent / estimator followed up (never an admin — To-Do only) | An admin taps 📌 Follow up on a lead or job | By hand — rare | Text (locked; held 6 PM – 7 AM, sent 7 AM; no cap / de-dupe) |  |

## Owner rules 12/11 (patch TEXTRULES — netlify/functions/_lib/textrules.js)

1. **New-lead texts to the Owners** (Owner 1 / Owner 2, by role) only when that Owner is the lead's assigned person (smsalert.notify
   `newLead`: leads(), the office's LSA hand-offs, the vetted / "YES" LSA texts). Otherwise nothing — the Owners see new leads in the
   CRM. An emergency lead still texts. An Owner who is assigned a lead later gets the normal "assigned to you" text.
2. **Auto-assign after 48 h** (bid-inbox.js auto48, inside the 10-minute bid-alerts sweep — no browser timer): a Lead Inbox lead
   (customer lead or bid; not a sub / supplier looking for work) that nobody has 48 h after it came in (up to 7 days old), and whose CRM
   copy nobody has, goes to the head estimator — the Senior Estimator (estimator.js), else the highest Estimator by the saved role order
   (roles.js), else Owner 1, else an Admin. Once per lead (`auto48` on the item), logged on the lead (assignedBy + note "Auto-assigned
   after 48 h — nobody had it"); a 🔔 to the assignee + the normal assign notice (bid-alerts notifyAssigned). Netlify LEAD_AUTO48=0 = off.
3. **Approval pings** (apprping.js, every 5 min): no text / push — each new approval is one 🔔 item (+ ✅ Approvals). Urgent with a time
   crunch only (marked urgent / asap, an emergency kind, or a send-by / due / bid due / customer-appointment deadline within 4 h) →
   push, else text, once (seen.u + the guard). Only an emergency goes inside quiet hours. The 8 AM "Still waiting on you" text is gone.
4. **Bid reminders**: the text only on the morning (7 AM on) a Priority 10 bid is due, to the person assigned on it (bidremind.js
   morning-of step, bid-alerts "today" / a timed bid's `p10day`; one text a bid a day via the guard key `biddue:<lead>:<day>`).
   7 / 3 / 1-day steps, "due tomorrow", "due in 1 hour", pre-bid meetings (prebid.js), sub bids missing (planscope) → 🔔 only.
5. **Job notices** (n_job) default 🔔 Bell only. A panel saved before 12/11 stored "Text" for every row; that old default is read as
   "not chosen" (stafftext.js REDEF / dv), so the new default applies until an Admin chooses again.

## Where they come from

- smsalert.notify() types: lead, assigned, cust, subs, missed, approvals, system, jobmsg, bidreq, stuck / friday (OWNWEEK).
- smsalert.staffDirect(): jobassign.js (job assigned by the bid portal), prebid.js, welcome.js (a customer answered an appointment text).
- window._gcNotify (appr-away op notify): kinds job, jobstatus, approval, lead, assign, doc (push only), info, inspection, problem, callout.

## Root cause of the repeated "won — no sub picked yet" text

The once-memory (awardSubNotes nosel:<trade>) lived on the job record. Every staff device sweeps won jobs and the job is saved whole (last writer wins), so a device with an older copy did not see the memory and sent again (live text log 12/11: 13:30, 14:01, 15:40, 21:10 for one job). "Scope of work" / "Other work" counted as trades. Now: kind jobstatus is Bell only by default, one bell item per person + job on the server, generic scopes never count.

> Step B: the full list (texts, e-mails, push and bell to employees, subs, suppliers and customers), with buckets and limits, is in docs/MESSAGES.md; the panel is now ⚙ Admin → 📱 Texts & e-mails.
