# Staff texts — every automated text the CRM sends to staff (patch QUIETTEXT)

Owner 12/11: "We don't need to be texted job is won, we know. Don't over text us."

Each kind: **Text** (phone push, else a text), **Bell only** (in-CRM To-Do / bell, no text, no push) or **Off** — switch in ⚙ Admin → Admin settings → 📱 Staff texts (Owners / admins). Emergencies and call-outs always text.

Global guard (server, netlify/functions/_lib/smsalert.js + _lib/stafftext.js): the same person + the same message (or the same kind + job) at most once in 24 h; at most 6 automated texts per person per day (over → bell; leads, emergencies and customer / sub conversations not capped); quiet hours unchanged (employees 6 PM–7 AM, Owners until 9 PM, weekends quiet — held to 7 AM). Every suppressed text is logged (gc_sms_alerts_state guard.log).

| Kind | Group | Text | Who gets it | Trigger | How often | Default | Chatty? |
|---|---|---|---|---|---|---|---|
| jobstatus | Jobs | Job won / is active / no sub picked yet | The job's PM | A job is won or made active and a trade has no sub | Was: on every device that saw the job (repeats) | Bell only | yes — ask the owner |
| n_job | Jobs | Job notices (bid wins over the estimate pick, subs taken off a lost job, order materials) | The job's PM | Award / revert / materials on a job | A few a week per PM | Text | yes — ask the owner |
| n_inspection | Jobs | Inspections (failed / partial, the day before) | The PM / superintendent | An inspection result or the day before | Per inspection | Text |  |
| n_doc | Jobs | Job paperwork to-dos (push only, weekdays) | The job's PM | A document is due | Push only — never a text | Text |  |
| a_jobmsg | Jobs | Team job messages (💬 Job Messages, marketing manager messages) | The people tagged | Someone messages them | Per message | Text |  |
| a_assigned | Leads | A lead / job assigned to you (PM, estimator, pre-bid, signed contract) | The person assigned | Assigned | Per assignment | Text |  |
| n_lead | Leads | Lead notices from the CRM (new lead assigned, PM on a won bid, pick denied) | The PM / estimator | A person assigns / decides | Per lead | Text |  |
| a_lead | Leads | New leads (Owners: every new lead; Google LSA) | Owners + whoever turned it on | A new lead | Every lead (7 AM bundle overnight) | Text | yes — ask the owner |
| a_bidreq | Leads | Bid reminders (sub bids still missing) | The estimator | Before a bid is due | Per bid step | Text | yes — ask the owner |
| a_approvals | Approvals | Approvals waiting on you (bundled) and tax deadlines | The approver | A new approval (checked every 5 min) | Up to several a day | Text | yes — ask the owner |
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

## Where they come from

- smsalert.notify() types: lead, assigned, cust, subs, missed, approvals, system, jobmsg, bidreq, stuck / friday (OWNWEEK).
- smsalert.staffDirect(): jobassign.js (job assigned by the bid portal), prebid.js, welcome.js (a customer answered an appointment text).
- window._gcNotify (appr-away op notify): kinds job, jobstatus, approval, lead, assign, doc (push only), info, inspection, problem, callout.

## Root cause of the repeated "won — no sub picked yet" text

The once-memory (awardSubNotes nosel:<trade>) lived on the job record. Every staff device sweeps won jobs and the job is saved whole (last writer wins), so a device with an older copy did not see the memory and sent again (live text log 12/11: 13:30, 14:01, 15:40, 21:10 for one job). "Scope of work" / "Other work" counted as trades. Now: kind jobstatus is Bell only by default, one bell item per person + job on the server, generic scopes never count.

> Step B: the full list (texts, e-mails, push and bell to employees, subs, suppliers and customers), with buckets and limits, is in docs/MESSAGES.md; the panel is now ⚙ Admin → 📱 Texts & e-mails.
