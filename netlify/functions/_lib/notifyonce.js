/* ============================================================================
   GrayCo — ONE PLACE PER NOTIFICATION (patch NOTIFYONCE).   netlify/functions/_lib/notifyonce.js

   Owner 12/10: "check places where i'd get double notifications for text or email and limit those i dont want to email and text
   too much just when needed and i only need to see notifications in one place typically unless ive already stated i need it in
   one of those no matter what".

   The rule (staff notifications only — customers, subs and GCs are never touched here), one channel per event per person:
     1. the CRM is the default place: a ✅ Approvals card or a ✅ To-Do when someone must act, otherwise the 🔔 bell;
     2. a phone push / a text only when it is urgent or time-critical (an emergency, on call, a customer waiting live, a same-day
        schedule change, or a phone notification the owner asked for) — the push first, a text only when no push reached them;
     3. an e-mail only for a document / record (a report) or for someone who does not use the CRM (no phone push saved);
     4. every combination the owner explicitly asked for stays (KEEP below, with the owner's words);
     5. an urgent safety / emergency alert is never dropped or thinned (emergency() — the sender's own flags);
     6. quiet hours stay where they are (staffquiet.js: employees 6 PM–7 AM, Owners until 9 PM) — the senders keep calling them.
   The routing table of WHO gets each alert stays in route.js (patch NOTIFYROUTE); this file only decides HOW MANY CHANNELS one
   person gets for one event, and never sends anything itself.

   ⚡ Automations → "notify_once" (staff, default ON): "One place per notification (owner 12/10)". OFF = every sender does what it did
   before this patch (on() → false).

   claim(email, key, opts) — the same event to the same person within a window (default 12 h) goes ONCE: the first caller wins, a
   second code path (another channel, or the same channel twice) gets false. Ledger: gc_lead_inbox_kv "gc_notify_once" (service-only,
   ≤ 3000 keys, 3 days). The ledger cannot be read → true (a missed alert is worse than a second one).
   Tests: tools/tests/test_NOTIFYONCE_fn.mjs (swaps _D).
   ========================================================================== */
'use strict';
const KEY = 'gc_notify_once', AUTO = 'notify_once';
const WINDOW_MS = 12 * 3600e3, KEEP_MS = 3 * 864e5, MAXK = 3000;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function arr(v){ return Array.isArray(v) ? v : []; }

/* event → the ONE channel a person gets (documentation + tests; the senders apply it) */
const POLICY = {
  jobmsg:          { ch: 'phone', why: 'a team / sub / portal message on a job: ONE phone notification — the push, else a text (owner 11/19 asked for a real notification)' },
  mmmsg:           { ch: 'phone', why: 'the Marketing Manager → admins thread: the push, else a text' },
  friday_update:   { ch: 'email', why: 'the Friday owner update is a report (a record) — e-mail; the Home card is in the CRM' },
  owner_digest:    { ch: 'email', why: 'approvals waiting on an Owner: the ONE 7 AM digest by e-mail (owner 12/9: "No approval texts or pushes to Owners")' },
  appr_digest:     { ch: 'phone|email', why: 'the 7 AM approval digest: nobody the 8 AM reminder reaches by phone gets it again; otherwise the push, else the e-mail' },
  tax_deadline:    { ch: 'phone|email', why: 'tax deadline (a To-Do is in the CRM): a text if they chose it, else the push, else the e-mail' },
  data_check:      { ch: 'crm', why: 'the morning job-data check: the in-CRM alert only, unless the person set their own e-mail / push choice' },
  warranty_48h:    { ch: 'phone|email', why: 'a customer has waited 48 h: the PM gets the push, else the e-mail (the office has the To-Do)' },
  lead_alert:      { ch: 'phone|email', why: 'new lead / bid due / speed-to-lead / assigned: the text, else the push, else the e-mail (owner 11/10 TEXTFIRST: "one or the other")' },
  morning_bundle:  { ch: 'phone|email', why: 'the 7 AM overnight bundle: the push, else ONE e-mail' },
  cust_text:       { ch: 'phone', why: 'a customer text (a customer waiting live): the staff text alert, else the push — an urgent one keeps both' },
  plan_request:    { ch: 'crm+phone', why: 'a sub asked for plans: the ✅ To-Do + the job-message notification; the e-mail only when the To-Do could not be written' }
};
/* combinations the owner asked for — kept as they are (each with the owner's words; file:line in the report) */
const KEEP = [
  { event: 'emergency lead (water / fire / storm)', ch: 'e-mail + push + text + To-Do + on-call page / calls', quote: 'Owner 10/24 (EMERG): "an emergency lead from ANY source → the on-call PM … every time: a 🚨 e-mail + phone push, a 🔴 ASAP to-do"', where: 'netlify/functions/_lib/bid-alerts.js (emergency, notifyNew)' },
  { event: 'on-call paging', ch: 'e-mail + push + text, until accepted', quote: 'safety switch oncall_paging (⚡ Automations, critical): "An after-hours emergency pages the on-call person; nobody accepts → the next person, then all admins."', where: 'netlify/functions/_lib/oncall.js' },
  { event: 'serious safety incident (OSHA)', ch: '🔔 + To-Do', quote: 'Owner 12/10, final: "no texts at all" — the 🔔 notice + one To-Do line, never dropped', where: 'netlify/functions/_lib/safetyalert.js' },
  { event: 'you were assigned to a job / lead', ch: '🔔 + a text in work hours', quote: 'Owner 12/10: "when we get assigned to jobs we get notified in crm and text if during work hours"', where: 'netlify/functions/_lib/jobassign.js' },
  { event: 'admin put a job on the bid portal', ch: '🔔 + a text in work hours (its estimator)', quote: 'Owner 12/10: "if admin post a job in portal it is auto priority 10 and notified to estimator"', where: 'netlify/functions/_lib/adminpost.js' },
  { event: 'mandatory pre-bid meeting', ch: '🔔 + a work-hours text (+ the estimator\'s To-Do)', quote: 'Owner: "if there\'s mandatory pre bid meetings make sure that\'s an alert we see — admins, estimator or PM on the job"', where: 'netlify/functions/_lib/prebid.js' },
  { event: 'approval waiting (non-Owner)', ch: '✅ Approvals card + ONE phone ping', quote: 'Owner 11/16: "I want approval notifications on my phone"', where: 'netlify/functions/_lib/apprping.js' },
  { event: 'call-out (sick / late)', ch: 'push, else a text', quote: 'Owner 11/16: "From 9 [PM] – 6 [AM] only call-outs and emergency notifications go through"', where: 'netlify/functions/appr-away.js (op callout)' }
];

const _D = {
  now: () => Date.now(),
  isOn: () => require('./automations.js').isOn(AUTO, { noRan: true }),
  kvCas: (k, f) => require('./smsalert.js')._D.kvCas(k, f),
  /* a phone push can reach this person (keys set + a saved phone) */
  pushable: async email => { const SP = require('./staffpush.js'); if (!SP.keys()) return false; return (await SP.subsOf(low(email))).length > 0; }
};
/* ⚡ Automations "notify_once" (default ON). Unreadable → its default (ON). */
async function on(){ try { return !!(await _D.isOn()); } catch (e) { return true; } }
/* urgent / safety: never thinned (the sender's own emergency flags, a 🚨 title, an emergency kind) */
function emergency(o){
  o = o || {};
  if (o.emergency === true || o.urgent === true) return true;
  if (/^(emerg|emergency|callout|call-out|oncall|safety)$/i.test(s(o.kind))) return true;
  return /^\s*🚨/.test(s(o.title) + s(o.subject) + s(o.text));
}
/* who still needs the text after the push: everyone the push did not reach (sent, or held for the 7 AM bundle by staffpush) */
function notPushed(want, pushRes){
  const got = {}; arr(pushRes && pushRes.to).concat(arr(pushRes && pushRes.held)).forEach(e => { got[low(e)] = 1; });
  return arr(want).map(low).filter(e => e && !got[e]);
}
async function pushable(email){ try { return !!(await _D.pushable(email)); } catch (e) { return false; } }
/* claim(email, key, { windowMs }) → true the first time this person is told about this event in the window */
async function claim(email, key, o){
  o = o || {}; email = low(email); key = s(key); if (!email || !key) return true;
  const now = o.now != null ? o.now : _D.now(), win = o.windowMs > 0 ? o.windowMs : WINDOW_MS, k = email + '|' + key, at = new Date(now).toISOString();
  let mine = false;
  try {
    await _D.kvCas(KEY, v => {
      const st = obj(v), l = obj(st.keys); mine = false;
      Object.keys(l).forEach(x => { if (now - (Date.parse(obj(l[x]).at) || 0) > KEEP_MS) delete l[x]; });
      const was = obj(l[k]);
      if (was.at && now - (Date.parse(was.at) || 0) < win) return undefined;
      l[k] = { at, ch: s(o.ch) || undefined }; mine = true;
      const ks = Object.keys(l); if (ks.length > MAXK) ks.sort((a, b) => (Date.parse(obj(l[a]).at) || 0) - (Date.parse(obj(l[b]).at) || 0)).slice(0, ks.length - MAXK).forEach(x => { delete l[x]; });
      st.keys = l; return st;
    });
  } catch (e) { return true; }
  return mine;
}
/* the YYYY-MM-DD in Central time (event keys per day) */
function ymd(ms){ try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms)); } catch (e) { return new Date(ms).toISOString().slice(0, 10); } }
module.exports = { KEY, AUTO, WINDOW_MS, POLICY, KEEP, _D, on, emergency, notPushed, pushable, claim, ymd };
