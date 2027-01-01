/* ============================================================================
   GrayCo — BID-DUE REMINDERS AND LEAD ALERTS, EVERY 10 MINUTES.   netlify/functions/bid-alerts.js
   (patch LD2, changed by patch LA: there is no hourly digest any more)

   A Netlify SCHEDULED function (netlify.toml: every 10 minutes). Each run:
     1. "⏰ Bid due in 1 hour: …" — one e-mail (+ phone push) for every lead whose bid is due 50–70
        minutes from now, and "⏰ Bid due TODAY: …" at 8:00 AM Central for a lead with a date and no
        time. It reads the CRM's own lead list (gc_kv "leads": the due date someone typed on the lead,
        won / lost / deleted / converted / not bidding) and the Lead Inbox (bids no CRM has collected
        yet). Recorded, so each is sent once (_lib/bid-alerts.js remind);
        The assigned estimator / PM gets these too, and "⏰ Bid due tomorrow" at 8 AM the day before;
        "⚠️ Missing due info" once a day for bids assigned to them marked "Unknown yet" (patch LA);
        "Assigned to you" for a lead given to someone in the CRM that no page reported yet;
     2. RoofScout → GrayCo lead: new RoofScout leads since the last run — one e-mail each (a scan that
        saved more than 3 at once: one e-mail listing them);
     3. a new-lead e-mail that could not be sent (Resend down) is tried again, for 24 hours;
     4. creates the bid-portal drafts that waited because the portal was not set up yet (_lib/bid-portal.js).
     6. patch LEADHOLD: a held new lead (Suggested: … — assigns at 5:00 PM) whose deadline passed is assigned to the
        suggested person and they get the normal "assigned to you" notice (_lib/lead-hold.js, bid-inbox releaseHolds).
     5. speed to lead (patch STL): "👤 Assign this lead" to the admins 4 h / 24 h after a website / leads@ / lead-source
        lead came in with no PM; "⏰ Reach out" to its PM 4 h after it was assigned with nobody in touch, and to the PM
        and the admins at 24 h (_lib/bid-alerts.js speedToLead; quiet 9 PM – 7 AM Central).
     7. patch PREBID: pre-bid meetings (_lib/prebid.js sweep) — 🔔 notices to the admins + the estimator / PM; a MANDATORY one also a
        work-hours text, reminders the work day before (8 AM) and 7 AM that day, and the estimator's To-Do.
        + the meeting on the assignee's (PM, else estimator) and Owner 2's 📅 schedule (one row each, by role; nothing sent).
   New leads from bids@, the bid watchers and the website are e-mailed the moment they arrive, by
   bid-inbox.js / bid-watch.js / lead-intake.js — not here. Nothing due → nothing sent.
   A scheduled function cannot be called by its URL in production.
   ========================================================================== */
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first */
const L = require('./bid-inbox.js')._lib;

function parse(v){ if (typeof v === 'string' && /^\s*[\[{]/.test(v)) { try { return JSON.parse(v); } catch (e) {} } return v; }
/* the CRM's lead list and its delete marks (gc_kv, written by the CRM's sync) */
async function crmLeads(){
  try {
    const r = await L.sb('gc_kv?select=key,value&key=in.(leads,gc_tombstones,users,gc_bid_bidders)');
    if (!r.ok) return { leads: [], tombs: {}, why: 'gc_kv answered ' + r.status };
    const rows = await r.json(); const o = {};
    (Array.isArray(rows) ? rows : []).forEach(x => { o[x.key] = parse(x.value); });
    let leads = o.leads; if (leads && !Array.isArray(leads) && Array.isArray(leads.v)) leads = leads.v;
    let users = o.users; if (users && !Array.isArray(users) && Array.isArray(users.v)) users = users.v;
    return { leads: Array.isArray(leads) ? leads : [], tombs: o.gc_tombstones && typeof o.gc_tombstones === 'object' ? o.gc_tombstones : {}, users: Array.isArray(users) ? users : [], bidders: o.gc_bid_bidders && typeof o.gc_bid_bidders === 'object' ? o.gc_bid_bidders : {} };   /* patch BIDSEND */
  } catch (e) { return { leads: [], tombs: {}, why: 'gc_kv unreachable' }; }
}
function dueHour(at){ const h = +new Date(at || Date.now()).toLocaleString('en-US', { timeZone: 'America/Chicago', hour: 'numeric', hour12: false }) % 24; return h >= 8 && h < 12; }   /* patch BIDREMIND2 */
async function run(){
  const out = { at: L.nowIso() };
  const A = L.alertsApi(), AUTO = require('./_lib/automations.js');   /* patch AUTOPANEL */
  const staffOn = await AUTO.isOn('bid_alerts_staff');
  let crm0 = null;
  try {
    const crm = crm0 = await crmLeads(), items = await L.kvGet(L.KV);
    out.remind = !staffOn ? await AUTO.held('bid_alerts_staff', null, []) : await A.remind({ leads: crm.leads, items: Array.isArray(items) ? items : [], tombs: crm.tombs, users: crm.users, bidders: crm.bidders });
    if (crm.why) out.remind.crmWhy = crm.why;
  } catch (e) { out.remind = { error: L.s(e && e.message) }; }
  /* patch LEADHOLD: held new leads whose 5 PM deadline passed go to the suggested person (+ the normal notice) */
  try { const crm = crm0 || await crmLeads(); out.holds = crm.why ? { skipped: 'the CRM lead list could not be read (' + crm.why + ')' } : await L.releaseHolds(crm.leads); } catch (e) { out.holds = { error: L.s(e && e.message) }; }
  if (staffOn) {
    try { out.roofscout = await A.sweepRoofScout(); } catch (e) { out.roofscout = { error: L.s(e && e.message) }; }
    try { out.retry = await A.retry(); } catch (e) { out.retry = { error: L.s(e && e.message) }; }
    /* patch ASSIGNNOTE (owner 12/10): a CRM job's PM / estimator changed (any screen) → that person's 🔔 notice + a work-hours text, once */
    try { out.jobAssign = await require('./_lib/jobassign.js').sweepCrm(); } catch (e) { out.jobAssign = { error: L.s(e && e.message) }; }
  }
  out.portalQueue = (await AUTO.gate('bid_portal_drafts')) || await L.flushPortal();
  /* patch BIDSITE3 I: the bid requirement reminders (bond, pre-bid, sealed delivery, prequal, questions, bid due) — 7 / 3 / 1 days, the morning-of */
  try { const crm = crm0 || await crmLeads(), items = await L.kvGet(L.KV); out.bidReq = crm.why ? { skipped: crm.why } : await require('./_lib/bidremind.js').run({ leads: crm.leads, items: Array.isArray(items) ? items : [], skipMandatoryPreBid: staffOn, prebidMin: await require('./_lib/route.js').prebidMin() }); } catch (e) { out.bidReq = { error: L.s(e && e.message) }; }   /* patch PREBID: a MANDATORY pre-bid's reminders / To-Do come from _lib/prebid.js (one set, never two) */
  /* patch PREBID (owner: "if there's mandatory pre bid meetings make sure that's an alert we see — admins, estimator or PM on the job"): the
     pre-bid meetings on open leads, Lead Inbox items and bid portal jobs — 🔔 notices, the MANDATORY ones' work-hours texts, the work-day-before
     and 7 AM reminders and the estimator's To-Do (_lib/prebid.js). Off with the staff alerts. */
  /* + patch PREBID (owner 12/10: "put that in Owner 2's and the PM's schedule"): the meeting on the assignee's and Owner 2's 📅 schedule —
     every run, whatever the staff alerts switch says (it sends nothing; _lib/prebid.js schedule) */
  { let crm = null, items = [], jobs = [];
    try { crm = crm0 || await crmLeads(); items = await L.kvGet(L.KV); try { const SP = require('./subportal.js')._hub; jobs = (await SP.listRows([SP.eq('collection', 'jobs')])).map(r => r && r.data).filter(Boolean); } catch (e) { jobs = []; } } catch (e) { crm = { why: L.s(e && e.message) || 'unreadable' }; }
    if (staffOn) { try { out.preBid = crm.why ? { skipped: crm.why } : await require('./_lib/prebid.js').sweep({ leads: crm.leads, items: Array.isArray(items) ? items : [], jobs }); } catch (e) { out.preBid = { error: L.s(e && e.message) }; } }
    try { out.preBidSchedule = crm.why ? { skipped: crm.why } : await require('./_lib/prebid.js').schedule({ leads: crm.leads, items: Array.isArray(items) ? items : [], jobs, tombs: crm.tombs }); } catch (e) { out.preBidSchedule = { error: L.s(e && e.message) }; } }
  /* patch BIDREMIND2: "Bid due in 3 days" / "Bid due today" to the subs / suppliers who said they are bidding or opened the job (the bid site's
     📧 Bid site e-mails → dueSoon, ON). The runs from 8 to 11:59 AM Central: the first one sends; the later ones find each reminder already
     recorded (one per step / person / job / due date), so a missed 8 AM run is made up the same morning. */
  try { out.heldQuotes = await require('./_lib/bidmail.js').heldQuotes(); } catch (e) { out.heldQuotes = { error: L.s(e && e.message) }; }   /* patch AWARDWON */
  try { if (dueHour()) out.dueReminders = await require('./_lib/bidmail.js').dueReminders(); } catch (e) { out.dueReminders = { error: L.s(e && e.message) }; }
  /* patch INVONCE: the ONE "Are you bidding?" nudge per sub per bid job (automation bid_intent_nudge, ON; _lib/bidintent.js — quiet hours: the queue holds it for 7 AM) */
  try { out.intentNudge = await require('./_lib/bidintent.js').nudgeSweep(); } catch (e) { out.intentNudge = { error: L.s(e && e.message) }; }
  /* patch BPREADY (owner 12/28): priority 10 set by an admin goes on the bid portal by itself · every commercial bid gets its filled-in card for
     the admins · open jobs without working plans → the admins hear (_lib/bidready.js; never a word to a sub or a customer) */
  try { out.bidReady = await require('./_lib/bidready.js').run({}); } catch (e) { out.bidReady = { error: L.s(e && e.message) }; }
  /* patch PPLOGIN (owner 12/8): the daytime look at GrayCo's signed-in plan rooms' project lists (new bid leads the BuildingConnected
     way) — once a day, the first run in the 1 PM Central hour; the ~5:15 AM plan-room run does the other one */
  try { if (L.planRoomLeadsDaily) out.planRoomLeads = await L.planRoomLeadsDaily(); } catch (e) { out.planRoomLeads = { error: L.s(e && e.message) }; }
  /* patch PLANSCOPE: bid coverage alerts (sub bids due passed · 2 days before our due) to the job's estimator (else Owner 1), the auto estimate
     draft "Ready for review" 3 days before our due + the 📋 Review bid row on that person's schedule — once each (_lib/planscope-io.js sweep) */
  if (staffOn) { try { const crm = crm0 || await crmLeads(); out.planScope = await require('./_lib/planscope-io.js').sweep({ leads: crm.leads }); } catch (e) { out.planScope = { error: L.s(e && e.message) }; } }
  /* patch AUTOP8 (owner 12/22): plans on a Priority 8–10 lead, however they came → the automatic takeoff, scope and 3D model; its PM reviews it
     7 days and 3 days before the bid is due (one ✅ To-Do each; no text, no e-mail — _lib/pmbidreview.js) */
  try { const crm = crm0 || await crmLeads(), items = await L.kvGet(L.KV); if (!crm.why) { out.autoPlans = await require('./_lib/autotakeoff.js').sweepLeads(null, { leads: crm.leads, items: Array.isArray(items) ? items : [] }); out.autoRead = await require('./_lib/autoread.js').watch({ leads: crm.leads, staffOn: !!staffOn });   /* patch SERVERREAD: the server reads them */ if (staffOn) out.bidReview = await require('./_lib/pmbidreview.js').sweep({ leads: crm.leads }); } } catch (e) { out.bidReview = { error: L.s(e && e.message) }; }
  /* patch SPECMATS: a bid job's plans / addenda changed → the plans are read again in the background, so the subs see the current specified
     materials (≤ 2 reads a run, 30 minutes apart per job; ⚙ specAuto off stops it — _lib/planscope-io.js specAuto). Sends nothing. */
  try { out.specMats = await require('./_lib/planscope-io.js').specAuto(); } catch (e) { out.specMats = { error: L.s(e && e.message) }; }
  return out;
}
exports.handler = async function(){
  if (!L.dbReady()) return { statusCode: 500, body: JSON.stringify({ error: 'Supabase is not configured on Netlify.' }) };
  let mail = null; try { mail = await L.pickUp(); } catch (e) { mail = { error: String(e && e.message || e).slice(0, 100) }; }   /* e-mails that were not filed yet (_lib/mailkeep.js): tried again */
  if (mail && (mail.due || mail.error)) console.log('[bid-alerts] ' + JSON.stringify({ mailNotFiled: mail }));
  const out = await run();
  console.log('[bid-alerts] ' + JSON.stringify({ reminders: out.remind && out.remind.sent, roofscout: out.roofscout && out.roofscout.sent, retried: out.retry && out.retry.sent,
    drafts: out.portalQueue && out.portalQueue.created, waiting: out.portalQueue && out.portalQueue.left, held: out.holds && out.holds.assigned && out.holds.assigned.length }));
  return { statusCode: 200, body: JSON.stringify(out) };
};
exports.run = run;
exports._crmLeads = crmLeads;
exports._dueHour = dueHour;
