/* ============================================================================
   automations.js: ONE list of everything the CRM does by itself, and ONE switch per item (patch AUTOPANEL)

   Owner (11/02): "make sure nothing is automatic in my CRM until I tell it to be auto, I have a lot of stuff to add,
   fix and test this week."

   1. THE LIST (LIST below). Every automation, server or page, with a key, a plain name, what it does, its effect
      (A = sends to customers / subs / GCs / the public, B = staff only, C = creates or changes records,
      D = read-only, sync or housekeeping), `critical` (safety, lead intake, backups: shown with a lock, a confirm to
      turn off) and `defaultOn`.
        ON by default: safety (missed-call text-back, call chain / emergency line, on-call paging + escalation, staff
        text alerts), lead intake (website, lead-intake, partner API, CallRail, bids@ / leads@ / claims@, money intake),
        sync and backups (backups, CompanyCam read / link / photos, mail indexing), staff-only alerts, CUSTQUIET's 7 AM
        release of items people already approved, and posting already-approved scheduled posts.
        Everything else that sends to customers / subs / GCs (A) or creates / changes records (C) is OFF by default.
   2. THE SWITCHES: gc_kv "gc_automations" = { <key>: true | false, _log: [{ key, on, by, at }] }. A key that is not
      there uses its default. Only admins change it (netlify/functions/automations.js checks; docs/automation-pause.sql
      makes the row admin-write in the database too).
   3. ONE CHECK. Server: `await isOn(key)` at the top of each part (cached 30 s per function instance; when the row
      cannot be read every key uses its default, so A / C items stay OFF). Page: `window._gcAutoOn(key)` (same rule,
      the row is read through the automations function). When OFF the part does nothing and records
      "held: would have done N" (count + a short sample) in gc_kv "gc_auto_held" — nothing is queued to go later.
   4. "Turn on everything I had before" = every key ON (how the CRM ran before this panel).

   This file is copied word for word into index.html (window._gcAutoReg); the server-only part below is never called
   on the page.
   ============================================================================ */
(function(root){
'use strict';
var KEY = 'gc_automations', HELD_KEY = 'gc_auto_held';
var GROUPS = [
  ['cust', 'Customer sends', 'E-mails, texts, portal posts and pushes to customers, GCs, adjusters or the public'],
  ['sub', 'Sub sends', 'Texts and e-mails to subcontractors'],
  ['rec', 'Record changes', 'Creates or changes jobs, invoices, expenses, prices, leads or approvals by itself'],
  ['staff', 'Staff alerts', 'Only tells GrayCo staff (e-mail, push, text, To-Do)'],
  ['safety', 'Safety', 'Missed calls, emergencies, on-call — kept ON'],
  ['sync', 'Sync / backups / lead intake', 'Brings leads and data in, keeps copies safe']
];
/* [key, group, effect, critical, defaultOn, where, name, what it does] */
var ROWS = [
  /* ── safety ── */
  ['missed_call_textback', 'safety', 'A', 1, 1, 'server', 'Missed-call text-back', 'First text to website, Google and missed-call leads (homes only: never commercial or multi-family). A missed call becomes a lead and gets one text: what do you need done, and what is the address? They write back = a real person. No reply in 24 hours = Bad by itself (not an emergency, not after a voicemail, not when the text did not arrive). Commercial and multi-family callers get no text: call them.'],
  ['call_chain', 'safety', 'B', 1, 1, 'server', 'Call menu / call chain', 'Rings staff in the 📞 Call order, screens robocalls, blocks blocked numbers.'],
  ['emergency_line', 'safety', 'B', 1, 1, 'server', 'Emergency line', 'Emergency words or "press 1" phone and text staff until someone answers.'],
  ['oncall_paging', 'safety', 'B', 1, 1, 'server', 'On-call paging + escalation', 'An after-hours emergency pages the on-call person; nobody accepts → the next person, then all admins.'],
  ['staff_text_alerts', 'safety', 'B', 1, 1, 'server', 'Staff text alerts', 'Text alerts to staff cells (new lead, emergency, missed call); replies relayed.'],
  ['call_recording', 'cust', 'A', 0, 0, 'server', 'Record office-line calls', 'Calls through the GrayCo Twilio number are recorded once someone answers (the caller first hears “This call may be recorded”). Staff play them on the lead. Never part of “turn on everything”.', 0, 1],
  ['call_voicemail', 'cust', 'A', 0, 1, 'server', 'Voicemail on missed calls', 'When nobody answers, or the person rung presses 2, the caller can leave a message (2 min). It is saved in the CRM: on the lead, or on the customer’s job in Messages. Staff only.'],   /* patch VMCRM (owner 12/23) */
  /* ── lead intake, sync, backups ── */
  ['website_intake', 'sync', 'C', 1, 1, 'server', 'Website leads', 'Website forms and the roof price widget go into the Lead Inbox.'],
  ['lead_intake', 'sync', 'C', 1, 1, 'server', 'Partner lead intake (lead companies)', 'Leads posted by lead partners come into the CRM.'],
  ['partner_api', 'sync', 'C', 1, 1, 'server', 'Partner API', 'Partners post leads, bids and jobs.'],
  ['callrail', 'sync', 'C', 1, 1, 'server', 'CallRail calls', 'Logs tracking-number calls; a first-time caller becomes a lead.'],
  ['bids_inbox', 'sync', 'C', 1, 1, 'server', 'bids@ / leads@ inbox', 'Bid invites and lead e-mails become leads; GC replies and sub bids are filed.'],
  ['claims_inbox', 'sync', 'C', 1, 1, 'server', 'claims@ inbox', 'Claim e-mails are filed on the claim; a new claim becomes an Insurance lead.'],
  ['money_intake', 'sync', 'C', 1, 1, 'server', 'Money intake (bills@, invoices@, receipts@)', 'Money e-mails go into the review list (nothing is booked by this). QuickBooks events are no longer taken (QuickBooks sync retired — owner 12/13).'],
  /* patch POPAPER (QBRETIRE): retired — owner 12/13. Always OFF; never part of “turn on everything”; the switch cannot be turned on. */
  ['quickbooks_sync', 'sync', 'D', 0, 0, 'server', 'QuickBooks sync', 'Retired — owner 12/13 ("QuickBooks sync we won\'t need from now on, it\'s just old"). QuickBooks connect, sync, webhook events, checks and to-dos are off for good. Old QuickBooks numbers already on records stay visible. Never part of “turn on everything”.', 0, 1, 1],
  ['backups', 'sync', 'D', 1, 1, 'both', 'Backups', 'Nightly cloud backup (30 nights) and the CRM’s own snapshots.'],
  ['cloud_sync', 'sync', 'D', 1, 1, 'page', 'Cloud sync', 'Keeps every open CRM in step with the cloud. Always on: the CRM cannot work without it.', 1],
  ['companycam_read', 'sync', 'D', 0, 1, 'server', 'CompanyCam read / link', 'Reads changed CompanyCam projects and ties them to existing jobs; review list.'],
  ['companycam_photos', 'sync', 'D', 0, 1, 'server', 'CompanyCam photo copy / indexing', 'Indexes every CompanyCam photo and copies it into GrayCo storage.'],
  ['mail_index', 'sync', 'D', 0, 1, 'server', 'Mail indexing', 'Gmail metadata into the admins’ e-mail index.'],
  ['gdocs_sync', 'sync', 'D', 0, 1, 'server', 'Google Docs list', 'The team’s new Google Docs show in the CRM (no e-mail).'],
  ['photo_tags', 'sync', 'D', 0, 1, 'server', 'Photo AI tags', 'AI tags on new photos (read-only).'],
  ['ads_insights', 'sync', 'D', 0, 1, 'server', 'Ads and social numbers', 'Google Ads, Meta and social likes / reach / clicks are read in.'],
  ['permit_watch', 'sync', 'D', 0, 1, 'server', 'Building permit scan', 'Once a day the public permit feeds (Nashville, Memphis / Shelby, Little Rock, Collierville; Shovels only when its daily pull is on) are read into Leads → 🏗 Permits. Nothing is sent and no lead is made. "↻ Run now" still works while OFF.'],   /* WKSTALE: the daily scan had no switch */
  ['planning_scan', 'sync', 'D', 0, 1, 'server', 'Planning commission scan', 'Sunday early morning the public planning commission / zoning / council agendas within 150 miles of Memphis, Little Rock and Nashville are read into Leads → 🏛 Planning pipeline, with one 🔔 notice in the CRM. Nobody outside is contacted and no lead is made by itself.'],   /* patch PLANSCAN */
  ['lsa_sync', 'sync', 'C', 1, 1, 'server', 'Google LSA calls → leads', 'Every 10 min: Google Local Services calls get the caller’s number, job type, length and recording (Google Ads API, the office call log, the LSA mailbox — Owner 1’s by role); a call that is not a lead yet becomes one.'],
  ['lsa_hold_7am', 'sync', 'C', 0, 1, 'server', 'LSA after-hours: hold to 7 AM', 'Outside the 📞 Call order open hours a Google LSA text (and every other non-emergency lead text) to Owner 1 and Owner 2 waits and goes out at 7:00 AM Central on the next open day — one bundled text when there are several. OFF: Google LSA texts go at once, day or night. Emergencies always go at once.'],
  ['call_transcribe', 'sync', 'D', 0, 1, 'server', 'Transcribe call recordings', 'A new call recording or voicemail is turned into text with a short summary on the lead (needs a transcription key).'],
  ['text_thread_copy', 'sync', 'D', 0, 1, 'server', 'Texted lead → job conversation copy', 'A texted lead that became a job gets its text conversation and notes copied onto the job.'],
  /* ── staff alerts ── */
  ['lead_queue', 'staff', 'B', 0, 1, 'server', 'Lead ladder: office, then 🙋 Unclaimed leads', 'Owner 12/16 (LEADQUEUE): a new lead nobody has after 2 business hours (7 AM – 6 PM Central, weekdays) → a 🔔 + To-Do for the office to assign it; after 4 more business hours → "🙋 Unclaimed leads": every PM, APM and estimator gets a 🔔 and the first to press 🙋 Take this lead gets it (still a GrayCo lead). An admin who logs a call / note or presses 🙋 I\'m qualifying this gets the lead and the ladder stops. Bells only, never texts. The times are set below (admins).'],   /* patch LEADQUEUE */
  ['portal_pm_remind', 'staff', 'B', 0, 1, 'server', 'Remind the PM about a customer’s portal message', 'Owner 12/23: a customer wrote in the portal and nobody answered. The job’s PM gets one reminder after 3 hours and one more after 24 hours, by text (or a phone push when his texts are off). Never more than two, never to the customer, not in quiet hours. Any answer stops it: the portal, a text, an e-mail, a logged call, or “No reply needed”. The first text to the PM always goes. An Insurance PM gets no reminder: it is one line in his 7 AM list in the app (owner 12/24).'],   /* patch PORTALREPLY */
  ['bid_alerts_staff', 'staff', 'B', 0, 1, 'server', 'Bid-due and speed-to-lead alerts', '"Bid due in 1 h / today / tomorrow", "assign this lead", "reach out", RoofScout lead mail.'],
  ['data_check', 'staff', 'B', 0, 1, 'server', 'Nightly data check', 'Keeps ONE Office To-Do of missing data; 7 AM alert to admins and office.'],
  ['onesource_check', 'staff', 'B', 0, 1, 'server', 'Daily 🧮 Data check (portal ↔ CRM, accounting)', 'Once a day: portal vs CRM invoices, totals that do not add up, duplicate bills, unpaid approved bills, payroll hours vs time clock … ONE Office To-Do + ⚙ Admin → 🧮 Data check. Never changes a record.'],   /* patch ONESOURCE */
  ['company_docs_expiry', 'staff', 'B', 0, 1, 'server', 'Company documents expiring', 'COI, W-9 or license expiring: admins e-mailed and an Office To-Do.'],
  ['field_dispatch', 'staff', 'B', 0, 1, 'server', '7 AM field dispatch', 'E-mail and push to each superintendent with today’s jobs.'],
  ['field_staff_nudges', 'staff', 'B', 0, 1, 'server', 'Mortgage-check and warranty-ticket nudges', 'The PM is nudged about a stuck mortgage check; admins about a ticket unanswered 48 h.'],
  ['x10_vehicle', 'staff', 'B', 0, 1, 'server', 'Vehicle reminders', 'Oil, registration and insurance reminders to the driver.'],
  ['x10_mydata', 'staff', 'B', 0, 1, 'server', '"My data" monthly e-mails', 'Each person’s own monthly numbers.'],
  ['crm_health', 'staff', 'B', 0, 1, 'server', 'CRM health + equipment reminders', 'Mitigation equipment-on-site To-Do; health e-mail on the 1st.'],
  ['price_check_monthly', 'staff', 'B', 0, 1, 'server', 'Monthly price check (To-Do)', 'patch PRICEUPD (owner 12/17): on the 2nd builds the 💲 Price check for the tracked build materials (and in January the yearly consumables check) from the real supplier prices read on the 1st, and puts ONE shared To-Do on the estimators\', PMs\' and office\'s lists. It never changes a price: each line waits for ✅ Use / ✖ Keep old. No texts.'],
  ['est_price_watch', 'staff', 'B', 0, 1, 'server', 'Estimate price watch', 'E-mail to the estimator when material prices on open estimates went up more than 5 %.'],
  ['daily_plan', 'staff', 'B', 0, 1, 'server', 'Today’s plan', '"📅 Today’s plan" To-Do per person; 6 AM e-mail for those who opted in.'],
  ['sub_unconfirmed_pm', 'staff', 'B', 0, 1, 'server', '"Sub hasn’t confirmed" to the PM', 'Tells the PM a sub has not confirmed tomorrow’s start.'],
  ['mail_followup', 'staff', 'B', 0, 1, 'server', '"No reply — follow up" To-Dos', 'Office To-Dos for sent mail nobody answered.'],
  ['payroll_check', 'staff', 'B', 0, 1, 'server', 'Payroll check on the approval day', 'Is the payroll draft of the next payday there? → staff.'],
  ['approvals_digest', 'staff', 'B', 0, 1, 'server', 'Approvals digest, scorecard, noon nudge', 'Approvals digest, owner scorecard, noon "not opened" push.'],
  ['approval_pings', 'staff', 'B', 0, 1, 'server', 'Approval notifications on the phone', 'Each new approval waiting on a person reaches their phone (push, else a staff text, else a staff e-mail), bundled; one 8 AM "still waiting" reminder; held in the staff quiet hours. An admin\'s "Send now" still works while OFF.'],   /* WKSTALE: the 5-minute approval pings (AWAY) had no switch */
  ['lien_notice', 'staff', 'B', 0, 1, 'server', '📜 Lien notice drafts (31+ days past due)', 'Owner 12/17 (LIENNOTICE): every morning a customer invoice MORE than 30 days past due gets ONE lien notice draft from the job\'s state template (TN / MS / AR — ⚙ Admin → 📜 Lien templates) for the job\'s PM: a To-Do, a 🔔 and a ✅ Approvals card. Nothing is sent by itself: only the PM\'s (or an admin\'s) ✅ Approve and send puts it in the customer\'s portal, sends ONE text and makes the PDF for certified mail. "Not now" comes back on its date; paid invoices drop off; a 🔔 7 days before a deadline an admin entered. OFF: no new drafts.'],   /* patch LIENNOTICE */
  ['tax_alerts', 'staff', 'B', 0, 1, 'server', 'Tax deadline alerts', 'Tax deadlines 7 days before, on the day and when overdue.'],
  ['f941_quarter_prep', 'staff', 'B', 0, 1, 'page', 'Form 941 quarter prep', 'After each quarter ends: ONE ✅ Approvals item for the owners and the office with the Form 941 numbers, warnings and the filled PDF (approve optional, Mark filed). Nothing is sent to the IRS.'],   /* patch F941: owner asked for it ON */
  ['mkt_internal_reports', 'staff', 'B', 0, 1, 'server', 'Marketing rank + report (staff)', 'Google ranking (Mon) and the monthly marketing report to admins.'],
  ['office_todos', 'staff', 'B', 0, 1, 'both', 'Office To-Do builders', 'Friday check task, supplier-bills task, lien-deadline and unsigned-CO To-Dos; the Monday "download the Develop 901 permits" To-Do (only while the Memphis permit feed is down).'],
  ['pm_my_day', 'staff', 'B', 0, 1, 'page', '📋 PM "My day" card', 'Owner 12/4: a PM-role user who opens the CRM between 6 and 9 AM Central (hours: ⚙ Admin → 📋 My day) on a weekday sees ONE card at the top, once a day: today’s appointments, estimates unsigned 3+ days, overdue draws on their jobs, active jobs with no photos in 7 days. Dismissible, never a pop-up, no texts. After the window it is under 💎 → 📋 My day. OFF: no card.'],   /* patch AUTOIDEAS A */
  ['cash_forecast', 'staff', 'D', 0, 1, 'page', '💵 Cash forecast card (owners / admins)', 'Owner 12/4: ⚙ Admin → 💵 Cash forecast — draws coming due in the next 14 days, past-due amounts and the signed contract backlog left to bill. Signed contracts (green jobs) only: no bids, no estimates. Owners and admins only; nothing is e-mailed. OFF: the card is hidden.'],   /* patch AUTOIDEAS D */
  ['todo_extras', 'staff', 'D', 0, 0, 'page', 'Extra To-Do reminders for everyone', 'Owner 12/22: OFF for everyone. ON: “Update progress”, “No scope written”, old estimates, “Follow up on bid”, training and backup reminders show on every To-Do. A person can turn them on or off for themselves in ⚙ My automations; that choice wins.'],   /* patch TODOEXTRAS */
  ['photo_nudge', 'staff', 'D', 0, 1, 'page', '📷 "No photos in N days" nudge', 'Owner 12/4: an active job with no photos in 7 days shows "📷 No photos in N days" on the job and in the PM’s 📋 My day. A nudge only — nothing ever blocks closing a job. OFF: no chip.'],   /* patch AUTOIDEAS E */
  /* ── customer sends (A) ── */
  ['cust_release', 'cust', 'A', 0, 1, 'server', 'CUSTQUIET 9 AM release', 'From 9 AM, one at a time a few minutes apart, sends what was held (customers: 9 AM–5 PM only) — only items a person already approved or sent.'],
  ['scheduled_posts', 'cust', 'A', 0, 1, 'server', 'Approved scheduled posts', 'Posts approved social posts and approved news@ campaigns at their scheduled time.'],
  ['invoice_email_queue', 'cust', 'C', 0, 0, 'server', 'Invoice e-mail queueing', 'Every new client invoice gets an "Invoice … to customer" item on ✅ Approvals. Owner 12/17 (CUSTTEXT3): off — owner: only the main 5 (welcome with the portal link, unsigned paper at 7 days, invoice sent, due in 3 / 1 days, thank-you + review on paid completion). An admin may switch it on.'],
  ['final_invoice_reminders', 'cust', 'A', 0, 0, 'server', 'Final-invoice e-mail + 15-day reminders', 'Final invoice e-mail, then a reminder every 15 days while unpaid (later ones go by themselves). Owner 12/17 (CUSTTEXT3): off — owner: only the main 5 (welcome with the portal link, unsigned paper at 7 days, invoice sent, due in 3 / 1 days, thank-you + review on paid completion). An admin may switch it on.'],
  ['portal_docs_notice', 'cust', 'A', 0, 0, 'server', '"Something new in your portal" e-mails', 'Tells the customer new papers are in the portal. Owner 12/13 (PORTALREVIEW): OFF — the PM tells the customer; go-live keeps it off. Owner 12/17 (CUSTTEXT3): off — owner: only the main 5 (welcome with the portal link, unsigned paper at 7 days, invoice sent, due in 3 / 1 days, thank-you + review on paid completion). An admin may switch it on.'],
  ['estimate_followups', 'cust', 'A', 0, 0, 'server', 'Estimate follow-up texts', 'Owner 12/4 (GOLIVE2): a short TEXT from the GrayCo / local number 3 and 7 days after an estimate or contract was sent while it is still unsigned, with the portal link and the PM’s work phone. Owner 12/13: EVERY one is a ✅ Approvals card (never sent by itself, never by the Feb 1 24-hour rule). Only estimates sent on / after the go-live cutoff; STOP, 🔕, consent, customer hours (9 AM–5 PM) and weekends (Monday 9 AM) apply. The old e-mail nudges are gone. Owner 12/17 (CUSTTEXT3): off — owner: only the main 5 (welcome with the portal link, unsigned paper at 7 days, invoice sent, due in 3 / 1 days, thank-you + review on paid completion). An admin may switch it on.'],
  ['sign_kickoff_cards', 'cust', 'A', 0, 1, 'server', 'Signed estimate → kickoff cards', 'Owner 12/13: when a customer signs an estimate / contract in the portal, three ✅ Approvals cards for the PM — deposit invoice draft (then the normal invoice approval), welcome note, draft schedule from the job type’s template. Nothing is sent or scheduled until approved; made in data-entry mode too (nothing leaves).'],
  ['customer_app_push', 'cust', 'A', 0, 0, 'server', 'Customer app pushes (held overnight)', 'Portal-app push notifications held overnight go out.'],
  ['weekly_update', 'cust', 'C', 0, 0, 'server', 'Weekly customer update queueing', 'Friday: a drafted weekly update per active portal job goes on ✅ Approvals; approved, it is posted in the customer portal only (GOLIVE2: never e-mailed). Owner 12/13 (PORTALREVIEW): OFF — the go-live no longer turns it on.'],
  ['bid_result_emails', 'cust', 'A', 0, 0, 'server', 'Bid-result e-mails to GCs', '7 days after a bid is due, e-mails the GC asking for the result.'],
  ['winback', 'cust', 'C', 0, 0, 'server', 'Lost-lead win-back', 'Leads lost 6 / 12 months ago get an approval item; 30–90 days get a draft. Owner 12/17 (CUSTTEXT3): off — owner: only the main 5 (welcome with the portal link, unsigned paper at 7 days, invoice sent, due in 3 / 1 days, thank-you + review on paid completion). An admin may switch it on.'],
  ['inspection_offer', 'cust', 'C', 0, 0, 'server', 'Free roof inspection offer', 'From 15 Mar and 15 Sep: one approval item listing past customers. Owner 12/17 (CUSTTEXT3): off — owner: only the main 5 (welcome with the portal link, unsigned paper at 7 days, invoice sent, due in 3 / 1 days, thank-you + review on paid completion). An admin may switch it on.'],
  ['social_drafts', 'cust', 'C', 0, 0, 'server', 'Before / after social drafts', 'Daily before/after social post drafts for ✅ Approvals.'],
  ['mkt_autopilot', 'staff', 'B', 0, 1, 'server', 'Auto marketing (drafts)', 'Owner 12/25: ON. Every Sunday next week\'s three posts (with the Google Business post and a thank-you after a 5-star review) go on ✅ Approvals as ONE card; replies to reviews are drafted. Nothing posts until a person approves it. The monthly customer e-mail and the door-hanger lists stay OFF until an admin ticks them in Marketing → Auto marketing.'],   /* patch MKTCONNECT */
  ['mkt_trends', 'staff', 'B', 0, 1, 'server', 'Marketing trends + spend suggestions', 'Monday morning: the 📈 Trends snapshot, the best posting times for the Week plan / Autopilot, and ad spend suggestions on ✅ Approvals (Owner / Admin). Nothing changes and nothing posts until a person approves.'],   /* patch MKTTRENDS */
  ['mkt_holposts', 'staff', 'B', 0, 1, 'server', '🎄 Holiday posts (drafts)', 'Owner 12/23: 10 days before each holiday, one post with a picture for GrayCo\'s own pages goes on ✅ Approvals for the admins and the office. Nothing posts until one of them approves it.'],   /* patch HOLPOST */
  ['mkt_dailyposts', 'staff', 'B', 0, 1, 'server', 'Daily posts (drafts)', 'Owner 12/23: a ready post with words and a picture for every day, two weeks ahead, in Marketing → Content calendar. Drafts only: a post goes out only after a person drops it on a day (an admin or the office) or approves it.'],   /* patch POSTCAL */
  ['mkt_monthplan', 'staff', 'B', 0, 1, 'server', 'Monthly post plan (drafts)', 'The 1st: next month\'s 30 days of Facebook post drafts (2–3 options a day, best finished photos only) for the Marketing Manager to pick and an admin to approve; marketing To-Dos go to the Marketing Manager, then admins after 3 days. Nothing posts until an admin approves.'],   /* patch MKTPLAN */
  ['mkt_ad_days', 'staff', 'B', 0, 1, 'server', 'Ad budget by weekday (suggestions)', 'Mondays: suggested daily budgets per weekday for Google LSA / Google Ads from lead and won-job data. Nothing changes until an admin taps ✅ Apply; an applied LSA plan then sets each morning\'s budget through Google Ads.'],   /* patch MKTPLAN */
  ['adjuster_followups', 'cust', 'A', 0, 0, 'server', 'Depreciation follow-ups to the adjuster', 'Follow-up to the adjuster every 7 days after the depreciation packet went out (a supplement is different: no answer in 14 days = a card for the PM, nothing by itself): the FIRST one per claim is an Approvals card for the PM; after a person approves it, the next ones go by themselves while the adjuster has not answered (they stop when the adjuster replies or the claim moves). Keep OFF until data-entry mode ends (January 8).'],
  ['one_year_note', 'cust', 'A', 0, 0, 'server', 'One-year notes', 'A note one year after completion (approved once, then by itself). Owner 12/17 (CUSTTEXT3): off — owner: only the main 5 (welcome with the portal link, unsigned paper at 7 days, invoice sent, due in 3 / 1 days, thank-you + review on paid completion). An admin may switch it on.'],
  ['maint_plans', 'cust', 'C', 0, 0, 'server', 'Maintenance plan queueing', 'Visit To-Dos, the yearly plan invoice on ✅ Approvals, "Offer a plan" To-Dos.'],
  ['newsletter_drafts', 'cust', 'C', 0, 0, 'server', 'Newsletter drafts + thank-you To-Dos', 'Monthly newsletter draft; December and milestone thank-you To-Dos.'],
  ['event_reminders', 'cust', 'A', 0, 0, 'server', 'Free roof check event reminders', 'Reminder the day before an event. Owner 12/17 (CUSTTEXT3): off — owner: only the main 5 (welcome with the portal link, unsigned paper at 7 days, invoice sent, due in 3 / 1 days, thank-you + review on paid completion). An admin may switch it on.'],
  ['monthly_statements', 'cust', 'C', 0, 0, 'server', 'Monthly statement queueing', 'On the 1st every customer with a balance gets a statement on ✅ Approvals. Owner 12/17 (CUSTTEXT3): off — owner: only the main 5 (welcome with the portal link, unsigned paper at 7 days, invoice sent, due in 3 / 1 days, thank-you + review on paid completion). An admin may switch it on.'],
  ['warranty_checkup_offer', 'cust', 'C', 0, 0, 'server', 'Warranty check-up offer', 'One approval item per day offering a check-up. Owner 12/17 (CUSTTEXT3): off — owner: only the main 5 (welcome with the portal link, unsigned paper at 7 days, invoice sent, due in 3 / 1 days, thank-you + review on paid completion). An admin may switch it on.'],
  ['we_need_reminders', 'cust', 'A', 0, 0, 'server', '"We need from you" reminders', 'Insurance / adjuster paperwork only (claim papers, adjuster info, insurance papers, codes) — day 3 reminder on Approvals; day 7 sent by itself. Colors / photos / selections stay in the portal only. Only requests opened on / after the go-live cutoff. Owner 12/17 (CUSTTEXT3): off — owner: only the main 5 (welcome with the portal link, unsigned paper at 7 days, invoice sent, due in 3 / 1 days, thank-you + review on paid completion). An admin may switch it on.'],
  ['mkt_report_external', 'cust', 'A', 0, 0, 'server', 'Marketing report to the agency', 'Monthly marketing report to the outside agency and the report list.'],
  ['referral_credits', 'cust', 'C', 0, 1, 'server', 'Referral credit by itself', 'Owner 12/24: a referred job with a signed contract that is an active project: the credit goes on by itself when it is certain, else a card on ✅ Approvals. Shows in the member’s portal; no text or e-mail goes out from it.'],   /* patch REFON: on as it comes */
  ['referral_credit_mail', 'cust', 'A', 0, 0, 'server', 'E-mail about a referral credit that went on by itself', 'OFF: the member sees the credit in their portal. ON: they also get one e-mail (customer rules: 9–5, new customers only).'],   /* patch REFON */
  ['past_due_31', 'cust', 'C', 0, 1, 'server', '💰 31 days unpaid: ask for payment', 'Owner 12/22: an invoice still unpaid on day 31 → ONE card for the office on ✅ Approvals: an e-mail with the invoice + a text with the portal link. Nothing goes until it is approved. No answer 3 hours later → ONE To-Do for the office to call. Only invoices made after the go-live.'],   /* patch DUE31 */
  ['ar_reminders', 'cust', 'C', 0, 0, 'server', 'Past-due reminders (AUTO-AR)', 'Past-due reminders. Owner 12/14 (MONEYREVIEW): OFF until data-entry mode ends January 8 (the go-live turns it on). Then the office approves the FIRST reminder of each invoice on ✅ Approvals; the later ones for that invoice go by themselves (customer quiet hours apply) while it stays unpaid. Owner 12/16 (GOLIVESCOPE): the go-live now leaves this OFF — customer updates go in the portal, or staff send them by hand. Owner 12/17 (CUSTTEXT3): off — owner: only the main 5 (welcome with the portal link, unsigned paper at 7 days, invoice sent, due in 3 / 1 days, thank-you + review on paid completion). An admin may switch it on.'],
  ['text_auto_answers', 'cust', 'A', 0, 0, 'server', 'Text auto-answers', 'Automatic replies to customers’ texts (rules, hours). STOP / HELP always answer.'],
  /* patch CUSTTEXT3 (owner 12/17): THE complete list of automatic customer TEXTS — _lib/custtext3.js, run hourly by portal-reminders.js.
     OFF until automation is turned on (the go-live switches them on; in January each is an ✅ Approvals card first). */
  ['ctext_sign7', 'cust', 'A', 0, 1, 'server', '✍️ Text: paper unsigned 7 days', 'ONE text when a paper waiting for the customer’s signature in their portal is still unsigned 7 days after it was sent (once per paper; never once signed or archived). Text: “GrayCo: a reminder — "Estimate #1042 — Kitchen remodel" is still waiting for your signature in your GrayCo Portal: portal.grayco-cs.com/#t=… Questions? Call Dana at 901-555-0142. Reply STOP to opt out.” 9 AM–5 PM only, one automatic message a day at most (3 a week); mobile number + STOP / caps apply. Owner 12/17 (“the main 5”): ON by default now — no wait for the go-live, no January card.'],
  ['ctext_invoice', 'cust', 'A', 0, 1, 'server', '🧾 Text: invoice sent', 'ONE text when an invoice is sent to the customer (staff sent it, or it was approved). Text: “GrayCo: your invoice #1002 for $19,300.00 is ready, due Mon, Dec 14. See it and pay in your GrayCo Portal: portal.grayco-cs.com/#t=… Reply STOP to opt out.” 9 AM–5 PM only, one automatic message a day at most (3 a week); mobile number + STOP / caps apply. Owner 12/17 (“the main 5”): ON by default now — no wait for the go-live, no January card.'],
  ['ctext_due', 'cust', 'A', 0, 1, 'server', '📅 Text: invoice due in 3 days / 1 day', 'A text 3 days and 1 day before the invoice’s own due date (net 15 / net 30 / pay on completion), only while it still has a balance — checked right before sending; never a paid, void or archived invoice. Text: “GrayCo: a friendly reminder — invoice #1002 ($19,300.00 left) is due in 3 days (Mon, Dec 14). Your GrayCo Portal: portal.grayco-cs.com/#t=… Already paid? Thank you! Reply STOP to opt out.” 9 AM–5 PM only, one automatic message a day at most (3 a week). Owner 12/17 (“the main 5”): ON by default now — no wait for the go-live, no January card.'],
  ['portal_gate_queue', 'cust', 'C', 0, 1, 'server', 'New portal items → Approvals', 'Owner 12/13 (PORTALREVIEW): papers the CRM MAKES (a proposal once its send is approved, invoices, signed papers, the schedule, change orders to sign, generated papers) show by themselves; files people UPLOAD for the customer wait for the PM on ✅ Approvals (a card per file — nothing is sent to the customer). OFF: uploads stay hidden, no card.'],
  ['portal_invite_email', 'cust', 'A', 0, 0, 'both', 'New-job portal link e-mail', 'Owner 12/13 (PORTALREVIEW): automatic — each new job’s portal link e-mail goes by itself (no approval), only from the go-live (January 8, when data-entry mode ends; the go-live turns this on). Outside 9 AM–5 PM it waits for 9 AM; STOP / consent / the job’s switches and the customer welcome (one portal e-mail, never two) apply. Owner 12/16 (GOLIVESCOPE): the go-live now leaves this OFF — customer updates go in the portal, or staff send them by hand. (The welcome text already carries the portal link.) Owner 12/17 (CUSTTEXT3): off — owner: only the main 5 (welcome with the portal link, unsigned paper at 7 days, invoice sent, due in 3 / 1 days, thank-you + review on paid completion). An admin may switch it on. The new-job portal link is never sent by itself — the ONE welcome (first appointment / first photos / signing) carries it.'],
  ['customer_welcome', 'cust', 'A', 0, 1, 'server', '👋 Customer welcome + appointment notices', 'Owner 12/4 (approved): ONE welcome text + e-mail to a NEW customer (a lead or appointment our staff put in, owner 12/23; first appointment, a job in Estimating, or a signed job with no welcome) with the portal link and their PM; appointment notices, updated time / cancelled, the 1-hour reminder; the short "new project" text for repeat homeowner / insurance customers. Quiet hours, weekends, STOP and data-entry mode apply. Owner 12/10: while data-entry mode is on, ONLY the welcome for a new customer\'s FIRST appointment set from a lead (welcome + the appointment + the portal link, one message) is on — appointments set from now on only, never imported / data-entry records; everything else here stays held until January 8 (APPT_WELCOME_OFF=1 turns that one off). GC / commercial customers (owner 12/10): never a text and no separate welcome e-mail — their portal link goes only with our bid e-mail to the company e-mail on file. OFF: nothing goes (staff can still send it by hand on the customer).'],   /* patch WELCOME, APPTWELCOME */
  ['welcome_profile', 'staff', 'B', 0, 1, 'server', '👋 New-hire profile link in the welcome text', 'Owner 12/10 (preview): the staff welcome text (📱 Send welcome text, admins and the office) carries “Finish your profile (2 min): <link>” — a signed link for that one person, 7 days, the newest only. Not done in 3 days → one Office To-Do (no text). Never SSN, bank, tax or W-4.', 0, 1],   /* patch WELCOMEPROFILE: owner 12/10 wants to send it now — ON by default */
  ['appt_confirmations', 'cust', 'A', 0, 0, 'server', 'Appointment confirmations', 'SCHEDREVIEW (owner 12/13, approved): a customer appointment made or moved (14 days out or less) gets a confirmation, and a reminder at 4 PM the day before. OFF until data-entry mode ends January 8, 2027 (the go-live turns it on), then automatic — 9 AM–5 PM only (else it waits for 9 AM), never a sub / crew name or a price, never a sub work day, commercial jobs only when turned on for the job. Owner 12/16 (GOLIVESCOPE): the go-live now leaves this OFF — customer updates go in the portal, or staff send them by hand.'],   /* patch SCHEDREVIEW */
  ['thank_you_queue', 'cust', 'A', 0, 1, 'server', '🙏 Text: thank-you + Google review (paid completion)', 'ONE text when a job becomes Completed (a job can only be Completed once every customer invoice is paid and the contract is fully billed): thank you + the Google review link (the review-link setting). Text: “Hi Sample, thank you for choosing GrayCo for Roof & Kitchen! It was a pleasure working with you. If you have a minute, a Google review helps us a lot: https://g.page/… — Dana. Reply STOP to opt out.” Once per job (never again on a re-open / re-complete); 9 AM–5 PM only, one automatic message a day at most (3 a week); mobile number + STOP / caps apply; none for a commercial job, a customer with an open warranty claim, or when no review link is set. Before 12/17 it was an ✅ Approvals card when a job was paid off (OFF; go-live kept it off). Owner 12/17 (“the main 5”): ON by default now — no wait for the go-live, no January card.'],   /* patch CUSTTEXT3 (was: page, a card when paid off) */
  ['proposal_maker', 'cust', 'C', 0, 1, 'page', 'Proposal maker', 'In the background (after load, every 5 minutes, after an estimate is saved) makes the GrayCo proposal PDF for each finished estimate, stores it on the job (a bidding job if it has none). A save never posts it or sends it (owner 12/18: "sometimes we save and still have to edit") — 📋 Post to portal, 📲 Text customer, ✉️ E-mail customer or 📤 Send on the estimate do. Sends nothing by itself. OFF: nothing runs in the background; "📨 Send for approval now" (ONE "Put proposal in customer portal + send" item on ✅ Approvals), uploads and 📤 Send estimate still make it.'],
  ['expense_job_autofill', 'rec', 'C', 0, 1, 'server', 'Put card charges on a job by PO in the memo', 'Owner 12/17 (CLOSEOUT2): ON — the server sweep (every 15 min, no browser timer) puts a card charge on no job whose memo carries exactly ONE job\'s PO on that job. Never twice, never a charge someone already put on a job by hand. Two POs or none → it waits in 🔗 Unmatched expenses.'],   /* patch CLOSEOUT2 */
  ['supplier_po_drafts', 'rec', 'C', 0, 1, 'server', 'Supplier order drafts', 'Owner 12/17 (CLOSEOUT2): ON, no approval. When an estimate is finished or its job is signed, the server drafts the supplier material list — one DRAFT purchase order per supplier — from the material lines wherever they are (estimate items, the job\'s takeoff, plan builder materials). The drafts sit on the job\'s 🚚 Supplier orders. Nothing is e-mailed to a supplier until a person taps 📨 Send on the draft; that tap e-mails the supplier right away with the PO PDF (no ✅ Approvals card; 7 PM–7 AM it goes at 7 AM) and the PO records who sent it.'],   /* patch CLOSEOUT2, CLOSEOUT2b */
  /* ── sub sends (A) ── */
  ['sub_schedule_texts', 'sub', 'A', 0, 1, 'server', 'Sub schedule texts', 'SCHEDREVIEW (owner 12/13): about 1 h before each start — ONLY to a sub who turned “Text me schedule reminders” on in their portal, and only once texting (Twilio) is set up; never 6 PM–7 AM, never in data-entry mode, STOP always wins. No evening text any more: the sub portal shows “📅 Tomorrow” instead.'],   /* patch SCHEDREVIEW */
  ['sub_firstday_text', 'sub', 'A', 0, 0, 'server', 'Sub first-day text', 'A sub’s first-day text with the portal link. SUBQUIET (owner 12/9): through 📬 Urgent for subs — portal-only unless “Schedule reminder” is ticked there.'],
  ['lien_waiver_requests', 'sub', 'A', 0, 1, 'both', 'Lien waiver requests', 'Owner 12/14: OFF for every job unless the PM or an admin turns it on for that job (meant for commercial jobs). On such a job each approved sub invoice puts a lien waiver in the sub’s portal to sign (subsign / lien.js; the first e-mail to a sub waits on ✅ Approvals) and the check waits until it is signed. Nothing happens on a job that is not turned on.'],   /* patch SUBREVIEW */
  ['coi_requests', 'sub', 'A', 0, 0, 'server', 'Paper expiry reminders — old run (replaced)', 'Owner 12/14: replaced by “Sub document expiry reminders” (one system). This older run no longer sends anything.'],   /* patch SUBREVIEW (was PAPERS1 / AUTOIDEAS B) */
  ['w9_requests', 'sub', 'C', 0, 0, 'server', 'W-9 requests', 'W-9 requests put on ✅ Approvals.'],
  ['bid_intent_nudge', 'sub', 'A', 0, 1, 'server', 'Bid intent nudge ("Are you bidding?")', 'patch INVONCE (owner 12/14): ONE e-mail per sub per bid job asking "Are you bidding this?" with three one-tap answer links (no sign-in) — to a sub who downloaded the plans and has not answered, 2 days after the first download or 5 days before the due date, whichever comes first; a sub who only viewed it, only when the bid is due within 7 days. A text too only when Twilio is set up and the sub opted in to texts. Quiet hours: it waits for 7 AM. Stops at the due date or once they answer / bid. Never shows anyone else\'s answer.'],
  ['sub_doc_expiry', 'sub', 'A', 0, 1, 'server', 'Sub document expiry reminders (COI / WC / license / W-9)', 'Owner 12/14 — the ONE reminder system: 30 and 14 days before a paper runs out the sub sees a notice in their portal (no e-mail); 7 days before and on the day an e-mail plus a text (the text only when Twilio is set up; STOP honoured); then once a week while it stays expired. E-mails weekdays 8 AM–5 PM, texts never in quiet hours (6 PM–7 AM, they wait for 7 AM). Stops when a new paper is uploaded / approved. An expired COI while on an active job: no new schedule dates and pay held until a current one is on file (an admin can override, logged). Sub send: goes in data-entry mode. Staff: never texted — a To-Do for the PM and office.'],   /* patch SUBAUTO · SUBREVIEW */
  ['davis_saturday', 'sub', 'C', 0, 1, 'server', 'Davis-Bacon payroll every Saturday', 'Owner 12/23: Saturday 9 AM, on public jobs with Davis-Bacon on, the week’s certified payroll opens in the portal of each sub on the job (once). Portal only — no text, no e-mail. OFF: nothing opens by itself; the office can still open a week on the job page.'],   /* patch DAVIS */
  /* ── record changes (C) ── */
  ['price_index_monthly', 'rec', 'C', 0, 0, 'server', 'Monthly price update (PPI) — retired, replaced by 💲 Price check', 'Stays OFF (owner 12/17: not the whole catalog by an index). It would move every Products price by the national Producer Price Index change; the 💲 Price check proposes real supplier prices for the tracked materials instead, and a person accepts each one.'],
  ['code_watch_monthly', 'rec', 'C', 0, 1, 'server', 'Monthly building-code check', 'On the 2nd, reads each county / city / state code page once; a clearly adopted new edition switches on its start date (one info card), anything unclear waits in Approvals (owner 12/15: always update new codes).'],
  ['store_prices_monthly', 'rec', 'C', 0, 1, 'server', 'Monthly supplier prices (Home Depot, Lowe\'s …)', 'On the 1st, reads each linked supplier product page once; changes over 10% wait in Approvals, smaller ones apply and are logged (owner 12/15: yes).'],
  ['companycam_new_jobs', 'rec', 'C', 0, 1, 'both', 'New photo projects → PM jobs (GrayCo Photos + CompanyCam)', 'Owner 12/17 (CLOSEOUT2): a new GrayCo Photos project or a new 2026+ CompanyCam project that is not in the CRM becomes a Bidding job counted as that PM\'s own job (lead origin rules: own lead only when it was never in the CRM before) and goes to review — a ✅ Approvals card for the admins; if no admin acts in 24 hours the office can approve it too. Approve = own lead confirmed; Not approved = a GrayCo lead. A project with no customer phone / e-mail still waits on the review list.'],   /* patch CLOSEOUT2 */
  ['approval_escalation', 'rec', 'C', 0, 1, 'server', 'Approval escalation', 'Cards that wait move up the ladder: a super’s card at the end of the day → the APM / PM; an APM’s after 1 business day → the PM; a PM’s after 1 business day → 👀 the admins’ watch list (no text); an office card after 24 h → the admins; a Marketing Manager’s after 3 days → the admins too. An admin-step approval waiting 24 h becomes approvable by the office.'],
  /* CUSTTEXT2 (owner 11/19, later the same day — replaces NOCUSTTEXT's one OFF switch "lead_customer_autotext"): "if the lead is good, a PM will
     reach out shortly" from the GrayCo number, and the qualify texts ("they'll vet our calls better"). Both still wait for data-entry mode to
     end and for the customer quiet hours. */
  ['lead_qualify_text', 'cust', 'A', 0, 1, 'server', 'Lead: welcome, tell us what you need (first text)', 'First text to website, Google and missed-call leads (homes only: never commercial or multi-family). They get one text from the GrayCo number: welcome, what do you need done and what is the address? They write back = a real person, and gets one "Thank you, GrayCo got your message". No reply in 24 hours = Bad by itself. Waits for the customer quiet hours; nothing in data-entry mode.'],
  ['lead_good_text', 'cust', 'A', 0, 1, 'server', 'Lead: PM will reach out shortly (on GOOD)', 'When a Google LSA / website lead is marked GOOD (or given to a PM): "a GrayCo project manager will reach out to you shortly" — and how they want to hear from us (PORTAL, TEXT or EMAIL); no PM name or number unless the switch below is on. Once per lead; customer quiet hours; nothing in data-entry mode.'],
  ['lead_good_text_pm', 'cust', 'A', 0, 0, 'server', 'Lead: name the PM and their number in the GOOD text', 'OFF: the GOOD text only says a project manager will reach out. ON: it names the PM and gives their cell (and a new PM later is texted once more).'],
  ['lead_auto_assign', 'rec', 'C', 0, 0, 'both', '5 PM lead auto-assign — retired', 'Assignments are always made by a person. Retired (owner 12/17, patch NOAUTO2): no lead is ever given to anyone by the clock; it stays in the 🙋 Unclaimed leads queue until a PM / APM / estimator claims it or an admin assigns it. The stored switch is kept, not deleted.', 0, 0, 1],   /* LEADAUTO (owner 11/9: ON) → PMJAN NOAUTOASSIGN (owner 12/17): leads are not auto-assigned by default — OFF, a switch an admin can turn on */
  ['lead_auto48', 'rec', 'C', 0, 0, 'server', '48-hour auto-assign to the head estimator — retired', 'Assignments are always made by a person. Retired (owner 12/17, patch NOAUTO2): a lead nobody has after 48 hours stays in the 🙋 Unclaimed leads queue; the office lead ladder keeps trying to send it to someone. The stored switch is kept, not deleted.', 0, 0, 1],   /* PMJAN NOAUTOASSIGN (owner 12/17): was TEXTRULES 2, always on (Netlify LEAD_AUTO48=0 only) */
  ['bid_watch', 'rec', 'C', 0, 1, 'server', 'Public bid watch', 'Reads public bid listings; makes CRM leads and draft bid-portal jobs.'],   /* BIDWATCHON (owner 11/9: are we scanning all public bid websites) */
  ['bid_portal_drafts', 'rec', 'C', 0, 1, 'server', 'Bid-portal drafts', 'Creates the draft bid-portal jobs that waited for the portal.'],   /* BPDRAFTSON (owner 11/9: yes turn on bid portal drafts) */
  ['x10_code_wipe', 'rec', 'C', 0, 0, 'server', 'Access-code wipe', 'Deletes the stored door / gate codes of closed jobs.'],
  ['auto_clockout', 'rec', 'C', 0, 1, 'server', 'Auto clock-out after 5 PM', 'An hourly person still clocked in after 5 PM Central with no CRM activity after 5 PM (checked 30 minutes after, Payroll → Settings) is clocked out AT 5:00 PM, marked "auto clock-out (left after 5 PM)", and a ⏱ Check clock-out card goes to the office; a To-Do of their own the next morning. Someone who clocked in at / after 5 PM (or worked late) is never clocked out — flagged only. Never texts or e-mails.'],   /* STAYIN (owner 12/9); PAYREVIEW (owner 12/14): 5:00 PM + office card */
  ['payroll_server_draft', 'rec', 'C', 0, 1, 'server', 'Payroll draft by the server (1st and 15th)', 'At 6 AM Central of the approval Wednesday before each payday the server figures the payroll draft (hours, overtime per work week, salary, commission of a confirmed contract — gross pay and hours only; ADP does taxes) and puts ONE card on ✅ Approvals for the office / an owner. Nothing is paid or sent.'],   /* PAYREVIEW (owner 12/14) */
  ['invoice_autopost', 'rec', 'C', 0, 0, 'page', 'Invoice 1-day auto-post — retired', 'Stays OFF: it wrote “Sent” on a draft after a day while nothing went to the customer. A draft waits for a person’s Send; from Feb 1 the invoices the CRM makes go out by themselves. Never part of “turn on everything”.', 0, 1, 1],
  ['expense_autopost', 'rec', 'C', 0, 0, 'page', 'Expense 5-day auto-post', 'Matched expenses are posted to the job P&L after 5 days; unmatched ones escalated.'],
  ['progress_autodraw', 'rec', 'C', 0, 1, 'page', 'Progress-slider auto-draw', 'A person dragging a job\'s progress past a draw milestone makes that draw\'s invoice (several at once: one invoice). Pay on completion or no schedule: only 100% makes the final invoice, due on completion + the job\'s 15 / 30 days. It reaches the customer portal 2 minutes later (Undo until then). No e-mail or text; a past job and automatic % changes are never billed this way.'],   /* patch PAYTERMS2 (owner 12/17): ON by default */
  /* patch CLOSEOUT2 (owner 12/17: "take it off"): 'cc_pct_sync' (CompanyCam % -> job %) is retired — removed from this list; the page's code path is archived (tools/archive/cc_pct_sync_page.js). */
  ['auto_mark_paid', 'rec', 'C', 0, 1, 'server', 'Invoice auto-mark-paid (smart match)', 'Owner 12/17 (CLOSEOUT2): the server sweep (every 15 min) matches each recorded payment to an open customer invoice by customer name, address, job name, PO, the invoice number in the memo / reference, the amount (exact or the remaining balance) and the date. A strong match with the amount agreeing and no other candidate → marked paid (a part payment lowers the balance), with a note of how it matched. Anything less certain → an office card "Which invoice is this payment for?" with the top 3. Never on the amount alone when 2+ open invoices have that amount.'],   /* patch CLOSEOUT2 */
  ['legacy_progress_billing', 'rec', 'C', 0, 0, 'page', 'Legacy progress-billing timer', 'Schedule milestone passed + % reached → a draft client invoice.'],
  ['legacy_autoflag_notes', 'rec', 'C', 0, 0, 'page', 'AUTO-FLAG job notes', 'Writes "⚠️ AUTO-FLAG …", "[PM] …", "🔴 CRITICAL …" lines into job notes.'],
  ['legacy_po_route', 'rec', 'C', 0, 0, 'page', 'Invoice PO auto-route', 'An invoice with a PO and no job gets its job set.'],
  ['job_stages', 'rec', 'C', 0, 0, 'page', 'AUT3 job stages', 'Kickoff (deposit draft, welcome), stage changes, schedule shifts and the % from the schedule, the final invoice at Complete, Certificate of Completion, check-ups. A draw because the % moved also needs "Progress-slider auto-draw" ON.'],
  ['auto_100', 'rec', 'C', 0, 0, 'page', 'Auto-100 %', 'A completed job or a sent final invoice sets progress to 100 %.'],
  ['closeout_autopilot', 'staff', 'B', 0, 1, 'server', 'Closeout checklist notice', 'Owner 12/17 (CLOSEOUT2): when a job\'s work is done (100 %, the final invoice sent, or the PM marks the work complete) the job\'s PM gets a 🔔 + To-Do with the closeout papers checklist (warranty certificate, certificate of completion, final photos, lien waivers, permit final, the closeout list). The papers are encouraged, not required. The PM taps ✅ Close out job once the job is fully paid: that completes the job, starts the PM\'s commission and sends the "job closed out" event the customer portal hooks for its thank-you. It never completes or archives a job by itself.'],   /* patch CLOSEOUT2 */
  ['commission_sweep', 'rec', 'C', 0, 0, 'page', 'Commission sweep (timer)', 'Keep OFF (owner 12/17): a PM\'s commission starts only when the PM taps ✅ Close out job on a fully paid job — that works it out and queues it on the pay run. This switch is only the old background sweep.'],
  ['mailed_invoice_booking', 'rec', 'C', 0, 0, 'page', 'E-mailed invoice auto-booking', 'E-mailed sub invoices, supplier bills, receipts and QuickBooks copies are booked by themselves. OFF: they wait in 📥 Needs a job / review.'],
  ['dup_invoice_delete', 'rec', 'C', 0, 0, 'page', 'Duplicate sub invoice / $0 row delete', 'Deletes duplicate sub invoices and $0 rows. OFF: they are only flagged.'],
  ['ms_tax_add', 'rec', 'C', 0, 1, 'page', 'Mississippi tax auto-add', 'Owner 12/17 (CLOSEOUT2): adds the 3.5 % MS contractor\'s tax to a Mississippi estimate ONLY when it does not have it already (a tax line or tax percent of 3.5 %, a line named like "MS contractor tax", "3.5%" or "Mississippi tax"). Never twice; never on a non-Mississippi estimate.']   /* patch CLOSEOUT2 */
];
var LIST = ROWS.map(function(r){ return { key: r[0], group: r[1], effect: r[2], critical: !!r[3], defaultOn: !!r[4], where: r[5], name: r[6], desc: r[7], fixed: !!r[8], optIn: !!r[9], retired: !!r[10] }; });   /* LSAREC: optIn — only ever turned on by hand (call recording / voicemail) */
var BY = {}; LIST.forEach(function(a){ BY[a.key] = a; });

function parse(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
/* the switch for one key, from the stored row (missing key = its default; an unknown key = OFF) */
function valueOf(row, key){
  var a = BY[key]; if (!a) return false;
  if (a.retired) return false;   /* patch POPAPER: retired — always OFF */
  if (a.fixed) return true;
  var r = parse(row), v = r[key];
  if (v && typeof v === 'object' && typeof v.on === 'boolean') v = v.on;
  return typeof v === 'boolean' ? v : a.defaultOn;
}
function defaults(){ var o = {}; LIST.forEach(function(a){ o[a.key] = a.defaultOn; }); return o; }
/* "Turn on everything I had before": every automation ran before the panel existed */
function before(){ var o = {}; LIST.forEach(function(a){ o[a.key] = !a.optIn && !a.retired; }); return o; }
function all(row){ var o = {}; LIST.forEach(function(a){ o[a.key] = valueOf(row, a.key); }); return o; }
/* a held record, merged into the gc_auto_held row: { n: times held, since, last, would: last count, sample } */
function heldMerge(heldRow, key, n, sample, nowIso){
  var h = parse(heldRow), e = parse(h[key]);
  var out = Object.assign({}, h);
  out[key] = { n: (+e.n || 0) + 1, since: e.since || nowIso, last: nowIso, would: n == null ? null : +n || 0, total: (+e.total || 0) + (+n || 0),
    sample: (Array.isArray(sample) ? sample : sample == null ? [] : [sample]).slice(0, 3).map(function(x){ return String(x == null ? '' : x).slice(0, 120); }), ran: e.ran || null };
  return out;
}
function ranMerge(heldRow, key, nowIso){
  var h = parse(heldRow), out = Object.assign({}, h);
  out[key] = Object.assign({}, parse(h[key]), { ran: nowIso });
  return out;
}

/* patch CLOSEOUT2b: one-time, versioned owner-default changes applied to the STORED switches (a stored value beats a default, so a new
   default alone changes nothing for a CRM that already saved its switches). Each runs exactly once: its flag (row[id]) is written with
   it, and from then on whatever a person switches is kept — the pass never runs again. Add a new entry (new id) for a later decision. */
var MIGRATIONS = [
  { id: '_gcAutoMig_closeout1', why: 'Owner 12/17 (CLOSEOUT2): MS tax add, new photo projects → jobs, smart mark-paid, supplier PO drafts and expense job autofill ON; CompanyCam % sync removed',
    set: { ms_tax_add: true, companycam_new_jobs: true, auto_mark_paid: true, supplier_po_drafts: true, expense_job_autofill: true }, drop: ['cc_pct_sync'] },
  /* patch PORTALFIRST */
  { id: '_gcAutoMig_portalfirst1', why: 'Owner 12/22 (PORTALFIRST): very few e-mails and texts — updates, reminders and offers live in the customer portal; the welcome, papers to sign, invoices and the thank-you stay; the portal app’s own notifications (only phones that turned them on) are ON',
    set: { portal_docs_notice: false, weekly_update: false, customer_app_push: true, monthly_statements: false, one_year_note: false, warranty_checkup_offer: false, estimate_followups: false, invoice_email_queue: false,
      final_invoice_reminders: false, ar_reminders: false, we_need_reminders: false, portal_invite_email: false, appt_confirmations: false, winback: false, inspection_offer: false, event_reminders: false } },
  /* patch MKTCONNECT: a saved "off" that was only the old default becomes on; one a person switched off by hand (_log, op "set") stays off */
  { id: '_gcAutoMig_automkt1', why: 'Owner 12/25 (MKTCONNECT): auto marketing drafts ON', set: { mkt_autopilot: true }, keepChosen: true }
];
/* → { row (a copy, the pending passes applied), applied: [ids] }; a row that already has every flag comes back unchanged (applied []) */
function migrate(row, nowIso){
  var r = Object.assign({}, parse(row)), applied = [], at = nowIso || new Date().toISOString();
  MIGRATIONS.forEach(function(m){
    if (r[m.id]) return;
    var log = Array.isArray(r._log) ? r._log.slice() : [];
    Object.keys(m.set || {}).forEach(function(k){ if (!BY[k]) return; if (m.keepChosen) { var last = log.filter(function(e){ return e && e.key === k; })[0]; if (last && last.on === false && last.op === 'set') return; } var was = valueOf(r, k); r[k] = m.set[k]; if (was !== m.set[k]) log.unshift({ key: k, on: m.set[k], by: 'owner defaults', byName: m.why, at: at, op: m.id }); });
    (m.drop || []).forEach(function(k){ if (k in r) delete r[k]; });
    r._log = log.slice(0, 200);
    r[m.id] = { at: at, set: Object.keys(m.set || {}), drop: (m.drop || []).slice() };
    applied.push(m.id);
  });
  return { row: r, applied: applied };
}

var API = { V: 1, KEY: KEY, HELD_KEY: HELD_KEY, GROUPS: GROUPS, LIST: LIST, BY: BY, valueOf: valueOf, defaults: defaults, before: before, all: all, heldMerge: heldMerge, ranMerge: ranMerge, parse: parse, MIGRATIONS: MIGRATIONS, migrate: migrate };

/* ── server only (Netlify functions): read the switches, record "held" / "ran" ── */
if (typeof module !== 'undefined' && module.exports) {
  var CACHE_MS = 30 * 1000, RAN_MS = 10 * 60 * 1000;
  var cache = { at: 0, row: null, ok: false }, ranAt = {}, store = null, chain = Promise.resolve();
  /* one read-modify-write of gc_auto_held at a time in this instance (a held and a ran record never overwrite each other) */
  var serial = function(fn){ var p = chain.then(fn, fn); chain = p.catch(function(){}); return p; };
  var sbUrl = function(){ return String(process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''); };
  var svc = function(){ return String(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || ''); };
  var hdr = function(extra){ var k = svc(); return Object.assign({ apikey: k, Authorization: 'Bearer ' + k, 'Content-Type': 'application/json' }, extra || {}); };
  var kv = {
    get: async function(key){
      if (store) return store.get(key);
      if (!svc()) throw new Error('no SUPABASE_SERVICE_KEY');
      var r = await globalThis.fetch(sbUrl() + '/rest/v1/gc_kv?select=value&key=eq.' + encodeURIComponent(key), { headers: hdr() });
      if (!r || !r.ok) throw new Error('gc_kv answered ' + (r && r.status));
      var rows = await r.json(); return Array.isArray(rows) && rows[0] ? rows[0].value : null;
    },
    put: async function(key, value){
      if (store) return store.put(key, value);
      if (!svc()) throw new Error('no SUPABASE_SERVICE_KEY');
      var r = await globalThis.fetch(sbUrl() + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: hdr({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
        body: JSON.stringify({ key: key, value: value, updated_at: new Date().toISOString() }) });
      if (!r || !r.ok) throw new Error('gc_kv write answered ' + (r && r.status));
      return true;
    }
  };
  var readRow = async function(fresh){
    if (!fresh && cache.ok && Date.now() - cache.at < CACHE_MS) return cache.row;
    try { var v = await kv.get(KEY); cache = { at: Date.now(), row: parse(v), ok: true }; }
    catch (e) { cache = { at: Date.now(), row: {}, ok: false }; }   /* unreadable → every key uses its default (A / C stay OFF) */
    return cache.row;
  };
  API.isOn = async function(key, opts){
    var on = valueOf(await readRow(opts && opts.fresh), key);
    if (on && !(opts && opts.noRan)) API.ran(key).catch(function(){});
    return on;
  };
  API.row = function(fresh){ return readRow(fresh); };
  /* patch CLOSEOUT2b: write the pending one-time passes (MIGRATIONS) to the stored row — once; called by the server sweep and the
     automations function. Unreadable row → nothing written (tried again next time). */
  API.migrateNow = async function(nowIso){
    var cur; try { cur = await kv.get(KEY); } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
    var m = migrate(cur, nowIso); if (!m.applied.length) return { ok: true, applied: [] };
    try { await kv.put(KEY, m.row); } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
    cache = { at: Date.now(), row: m.row, ok: true };
    try { console.log('[automations] one-time owner defaults applied: ' + m.applied.join(', ')); } catch (e) {}
    return { ok: true, applied: m.applied, row: m.row };
  };
  /* "held: would have done N" — n = how many it would have done (null when unknown), sample = a few short labels */
  API.held = async function(key, n, sample){
    var now = new Date().toISOString();
    try { console.log('[automations] held ' + key + ': would have done ' + (n == null ? '?' : n) + (sample && sample.length ? ' (' + [].concat(sample).slice(0, 3).join('; ').slice(0, 200) + ')' : '')); } catch (e) {}
    try { await serial(async function(){ var cur = await kv.get(HELD_KEY); await kv.put(HELD_KEY, heldMerge(cur, key, n, sample, now)); }); } catch (e) {}
    return { held: key, would: n == null ? null : n };
  };
  API.ran = async function(key){
    if (ranAt[key] && Date.now() - ranAt[key] < RAN_MS) return;
    ranAt[key] = Date.now();
    try { await serial(async function(){ var cur = await kv.get(HELD_KEY); await kv.put(HELD_KEY, ranMerge(cur, key, new Date().toISOString())); }); } catch (e) {}
  };
  /* a part that is OFF: record it and say so in one line — `if (await AUTO.off('key', () => count)) return …` style */
  API.gate = async function(key, count){
    if (await API.isOn(key)) return null;
    var n = null, sample = [];
    if (typeof count === 'function') { try { var c = await count(); if (c && typeof c === 'object') { n = c.n; sample = c.sample || []; } else n = c; } catch (e) {} }
    else if (count != null) n = count;
    return API.held(key, n, sample);
  };
  API._t = { reset: function(){ cache = { at: 0, row: null, ok: false }; ranAt = {}; }, setStore: function(s){ store = s; cache = { at: 0, row: null, ok: false }; ranAt = {}; } };
  module.exports = API;
} else root._gcAutoReg = API;
})(this);
