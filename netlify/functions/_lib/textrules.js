/* ============================================================================
   GrayCo — OWNER TEXT RULES (patch TEXTRULES, owner 12/11).   netlify/functions/_lib/textrules.js

   1. NEW-LEAD TEXTS TO THE OWNERS (Owner 1 / Owner 2, by role): only when that Owner is the lead's assigned person. Otherwise no
      text — the Owners see new leads in the CRM (the Leads list / bell). Emergencies stay a text (safety, locked).
      → ownerLeadFilter(want, owners, assignees, emergency), used by smsalert.notify() for every o.newLead text.
   2. AUTO-ASSIGN AFTER 48 H: a new lead (a customer lead or a bid; not a sub / supplier looking for work) that nobody has 48 hours
      after it came in goes to the head estimator — the Senior Estimator (_lib/estimator.js: the one Estimator, else the Leads ⚙
      setting), else the highest Estimator / Senior Estimator by the saved role order (_lib/roles.js sortPeople), else Owner 1, else
      an Admin. Once per lead (item.auto48). Logged on the lead ("Auto-assigned after 48 h — nobody had it"); the assignee gets a 🔔
      and the normal assign notice (their own text rules decide the text). Runs in the 10-minute bid-alerts sweep (bid-inbox
      releaseHolds → auto48) — no browser timer. Leads older than 7 days are left alone (no backlog burst on the first run).
      → autoDue(items, crmLeads, now), headEstimator(...), auto48Fields(...)
   3. APPROVAL PINGS: the 5-minute approval pings no longer text or push — each new approval is ONE 🔔 item (and the CRM's ✅ Approvals
      list). Only an URGENT approval with a time crunch still reaches the phone, once: marked urgent (urgent / asap / emergency), an
      emergency kind, or a deadline (send-by / due / bid due / a customer waiting with an appointment) within the next 4 hours.
      The 8 AM "Still waiting on you" text / push is gone.   → apprUrgent(it, now), apprDeadline(raw)
   4. BID REMINDERS: a text only on the day a Priority 10 bid is due — ONE text the morning of (7 AM Central or later) to the person
      assigned on it (its estimator, else whoever has it — an Owner when an Owner has it). Every other bid reminder (the 7 / 3 / 1-day
      steps, "due tomorrow", "due in 1 hour", pre-bid meetings, sub bids missing, any priority below 10) → 🔔 only.
      → bidDayText({ prio, due, step, now })
   5. JOB NOTICES (n_job): 🔔 Bell only by default (stafftext.js KINDS).
   Pure: no I/O. Tests: tools/tests/test_TEXTRULES.mjs
   ========================================================================== */
'use strict';
const H = 3600e3;
const AUTO_H = 48, AUTO_MAX_DAYS = 7, URGENT_H = 4, BID_TEXT_H = 7;
const LOG = 'Auto-assigned after 48 h — nobody had it';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function uniq(l){ return l.map(low).filter((e, i, a) => e && a.indexOf(e) === i); }

/* ── Central time ── */
function ct(ms){
  const o = {};
  try { new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms)).forEach(p => { o[p.type] = p.value; }); }
  catch (e) { const d = new Date(ms - 6 * H); return { ymd: d.toISOString().slice(0, 10), h: d.getUTCHours(), mi: d.getUTCMinutes() }; }
  return { ymd: o.year + '-' + o.month + '-' + o.day, h: (+o.hour) % 24, mi: +o.minute };
}
/* Central wall time "YYYY-MM-DDTHH:MM" (or a date: 5:00 PM) → epoch ms */
function wallMs(v){
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(s(v)); if (!m) return NaN;
  const y = +m[1], mo = +m[2], d = +m[3], h = m[4] != null ? +m[4] : 17, mi = m[5] != null ? +m[5] : 0;
  let g = Date.UTC(y, mo - 1, d, h, mi);
  for (let i = 0; i < 2; i++) { const w = ct(g), wm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(w.ymd); g += Date.UTC(y, mo - 1, d, h, mi) - Date.UTC(+wm[1], +wm[2] - 1, +wm[3], w.h, w.mi); }
  return g;
}
/* any time value → epoch ms: a number, an ISO stamp with a zone, or a Central wall time / date */
function timeOf(v){
  if (v == null || v === '') return NaN;
  if (typeof v === 'number') return isFinite(v) && v > 0 ? (v < 1e12 ? v * 1000 : v) : NaN;
  const t = s(v);
  if (/[zZ]$|[+-]\d{2}:?\d{2}$/.test(t)) { const x = Date.parse(t); return isFinite(x) ? x : NaN; }
  if (/^\d{4}-\d{2}-\d{2}/.test(t)) return wallMs(t);
  const x = Date.parse(t); return isFinite(x) ? x : NaN;
}

/* ── 1. new-lead texts to the Owners ── */
/* want: the e-mails a lead text would go to; owners: Owner 1 / Owner 2 e-mails (by role); assignees: who the lead is assigned to */
function ownerLeadFilter(want, owners, assignees, emergency){
  const own = uniq(arr(owners)), asg = uniq(arr(assignees)), keep = [], dropped = [];
  arr(want).forEach(e => { const x = low(e); if (!emergency && own.indexOf(x) >= 0 && asg.indexOf(x) < 0) dropped.push(e); else keep.push(e); });
  return { keep, dropped };
}
/* who a lead is assigned to (any of its person fields; names are not e-mails and are ignored) */
function assigneesOf(){
  const out = [];
  Array.prototype.slice.call(arguments).forEach(l => { l = obj(l);
    [l.assigneeEmail, l.pmEmail, l.estimatorEmail, l.apmEmail].concat(arr(l.coEmails), arr(l.coAssignees).map(c => obj(c).email)).forEach(e => { if (/@/.test(s(e))) out.push(low(e)); }); });
  return uniq(out);
}

/* ── 2. auto-assign after 48 h ── */
const BAD_STATUS = /^(dismissed|merged|deleted|archived|closed|lost|won|converted|not ?a ?lead|spam|junk)$/i;
/* the Lead Inbox items to give to the head estimator now. LW = lead-watch.js (kindOf / isCustomer / closed / bornAt / assignee) */
function autoDue(items, crmLeads, now, LW, LH){
  const t = typeof now === 'number' ? now : Date.now(), byInbox = {};
  arr(crmLeads).forEach(l => { if (l && l.inboxId) byInbox[s(l.inboxId)] = l; });
  return arr(items).filter(it => {
    if (!it || !it.id || it.stub || it.auto48 || BAD_STATUS.test(s(it.status))) return false;
    if (LH && LH.isAutoHold && LH.isAutoHold(it.hold)) return false;   /* the lead estimator's own clock (AUTOASG: 24 h, then 5 PM) has it */
    const l = Object.assign({}, obj(it.leadExtra), it);
    if (LW.assignee(it) || LW.closed(l)) return false;
    const k = LW.kindOf(l); if (!(k === 'bid' || LW.isCustomer(l))) return false;   /* a sub / supplier looking for work, a soft lead, a job copy: not a lead */
    const born = LW.bornAt(l); if (!isFinite(born) || t - born < AUTO_H * H || t - born > AUTO_MAX_DAYS * 864e5) return false;
    const c = byInbox[s(it.id)];
    if (c && (LW.assignee(c) || LW.closed(Object.assign({}, obj(c.leadExtra), c)) || c.deleted || c._deleted)) return false;   /* a person has it in the CRM / closed it */
    if (c && LH && LH.giveWait && LH.giveWait(c)) return false;   /* the office asked an admin to give it to someone: that answer first */
    return true;
  });
}
function active(u){ return !!u && u.active !== false && u.departed !== true && u.fired !== true && u.deleted !== true && u._deleted !== true && !/^(terminated|inactive|former|departed|fired)$/i.test(s(u.status)); }
/* the head estimator: est = estimator.js resolve() result; users = the people list; R = roles.js (sortPeople, gateText) and rdoc its doc;
   owner1 = { name, email } | null; admins = [{ name, email }] → { name, email, how } | null */
function headEstimator(est, users, R, rdoc, owner1, admins){
  est = obj(est);
  if ((est.found || est.source === 'setting') && !est.ambiguous && !est.none && est.source !== 'admins' && /@/.test(s(est.email))) return { name: s(est.name) || low(est.email), email: low(est.email), how: 'Senior Estimator' };
  const txt = u => [R && R.gateText ? R.gateText(u.role, rdoc) : u.role, u.title, u.profile, u.jobTitle, u.position].map(low).join(' | ');
  let l = arr(users).filter(u => u && active(u) && /@/.test(s(u.email)) && /estimat/.test(txt(u)) && !/office|bookkeep|reception/.test(txt(u)));
  if (R && R.sortPeople) l = R.sortPeople(l, rdoc) || l;
  if (!(R && R.ordered && R.ordered(rdoc))) l = l.slice().sort((a, b) => (/senior|lead|chief|head/.test(txt(b)) ? 1 : 0) - (/senior|lead|chief|head/.test(txt(a)) ? 1 : 0));   /* no saved order: a Senior / Lead Estimator first */
  if (l[0]) return { name: s(l[0].name) || low(l[0].email), email: low(l[0].email), how: 'Estimator (role order)' };
  if (owner1 && /@/.test(s(owner1.email))) return { name: s(owner1.name) || low(owner1.email), email: low(owner1.email), how: 'Owner 1 (no estimator)' };
  const a = arr(admins).find(x => x && /@/.test(s(x.email)));
  return a ? { name: s(a.name) || low(a.email), email: low(a.email), how: 'Admin (no estimator)' } : null;
}
/* the fields that assign item x to the head estimator (h) — the CRM copies them onto its lead (LEADHOLD fromItem: hold 'auto') */
function auto48Fields(x, h, now){
  const at = new Date(typeof now === 'number' ? now : Date.now()).toISOString(), own = /^(Owner|Admin)/.test(s(h.how));
  const field = own && !/^(commercial|government)$/i.test(s(x.type)) ? 'pm' : 'estimator';
  const o = { assignedBy: LOG, assignedAt: at, autoAssignedAt: at, auto48: { at, to: h.email, name: h.name, how: h.how } };
  o[field] = h.name; o[field + 'Email'] = h.email;
  o.hold = Object.assign({}, obj(x.hold), { state: 'auto', name: h.name, email: h.email, field, label: h.how, k: s(obj(x.hold).k) || 'auto48', until: at, at: s(obj(x.hold).at) || at, doneAt: at, doneBy: 'auto' });
  o.notes = arr(x.notes).concat(['🤖 ' + LOG + ' → ' + h.name + ' (' + h.how + ')']).slice(-8);
  if (s(x.status) === 'new') o.status = 'imported';
  return o;
}

/* ── 3. approval pings: urgent with a time crunch only ── */
const DL_KEYS = ['sendBy', 'send_by', 'sendAt', 'sendOn', 'dueAt', 'due', 'dueDate', 'due_date', 'deadline', 'bidDue', 'apptAt', 'appointmentAt', 'appointment', 'appt'];
function apprDeadline(raw){
  raw = obj(raw); const m = obj(raw.meta), cands = [];
  [raw, m].forEach(o => DL_KEYS.forEach(k => { const v = o[k]; if (v && typeof v === 'object') return; const t = timeOf(v); if (isFinite(t)) cands.push(t); }));
  /* a customer waiting on an appointment */
  [raw, m].forEach(o => { const w = obj(o.customerWaiting); [w.apptAt, w.at, w.appointment].forEach(v => { const t = timeOf(v); if (isFinite(t)) cands.push(t); }); });
  return cands.length ? Math.min.apply(null, cands) : NaN;
}
/* '' (not urgent) | 'emergency' | 'urgent' | 'deadline' */
function apprUrgent(it, now){
  const r = obj(it && it.raw), m = obj(r.meta), t = typeof now === 'number' ? now : Date.now();
  if (r.emergency === true || m.emergency === true || /emergenc|call-?out/i.test(s(r.kind) + ' ' + s(r.type))) return 'emergency';
  /* a customer's portal request marked Emergency carries it in urgency (a 24 to 48 hour service call is calm: it waits like the rest) */
  if (/^emergency$/i.test(s(r.urgency) || s(m.urgency)) && !(r.calm === true || m.calm === true || r.notAsap === true || m.notAsap === true)) return 'emergency';
  if (r.urgent === true || m.urgent === true || /^(urgent|asap|emergency|critical)$/i.test(s(r.urgency) || s(m.urgency))) return 'urgent';
  const d = apprDeadline(r);
  if (isFinite(d) && d <= t + URGENT_H * H && d >= t - 12 * H) return 'deadline';
  return '';
}

/* ── 4. bid reminders: the morning a Priority 10 bid is due ── */
/* o = { prio, due (the bid due: date / wall time / ISO), step ('day' | 'today' | anything else), now } */
function bidDayText(o){
  o = obj(o); const t = typeof o.now === 'number' ? o.now : Date.now();
  if (+o.prio !== 10) return false;
  if (!/^(day|today)$/.test(s(o.step))) return false;
  const d = s(o.due).slice(0, 10), c = ct(t);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d !== c.ymd) return false;
  return c.h >= BID_TEXT_H;
}

module.exports = { AUTO_H, AUTO_MAX_DAYS, URGENT_H, BID_TEXT_H, LOG, ct, wallMs, timeOf, ownerLeadFilter, assigneesOf, autoDue, headEstimator, auto48Fields, apprDeadline, apprUrgent, bidDayText };
