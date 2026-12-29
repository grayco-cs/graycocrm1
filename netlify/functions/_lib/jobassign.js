/* ============================================================================
   GrayCo — "YOU WERE ASSIGNED TO A JOB" (patch ASSIGNNOTE).   netlify/functions/_lib/jobassign.js

   Owner 12/10 (on the bid portal's job cards, "Project Manager" / "Estimator"): "when we get assigned to jobs we get notified in crm
   and text if during work hours".

   Whenever a staff member becomes the Project Manager or the Estimator of a job — a bid portal job (📢 Put on the bid portal, 📂 Manage
   → 📝 Details contacts, the Owner's PM approval, the bid site's own ✎ Edit Job), a CRM job (its PM / estimator, any screen — the
   10-minute alerts run compares) or a CRM lead (the existing "Assigned to you" path, bid-alerts.js notifyAssigned) — that person gets:
     • a 🔔 For you notice in the CRM, EVERY time (a 💬 Job Messages post naming them: the job, their role, the bid due date, a link);
     • a TEXT to their cell (the CRM people record / 📱 text-alerts cell, the GrayCo alerts number) ONLY in work hours: the staff quiet
       rule (_lib/staffquiet.js — employees 6 PM–7 AM Central, Owners 9 PM–7 AM, the Saturday / Sunday rule). Outside work hours there is
       NO text and nothing is queued — the 🔔 notice is enough. (patch ASSIGNTEXT, owner 12/11: a BID PORTAL job's new PM / Estimator gets the CRM's
       "new lead" text instead — held to 7 AM in quiet hours — see assignTexts below.) A CRM lead keeps ASGTEXT's own text (smsalert asgText, unchanged) — this
       adds only its 🔔 notice there, never a second text.
   Never: the person who made the assignment about their own self-assignment (no notice, no text); a second notice / text for the same
   person in the same role on the same job (a re-save, a stale page, a second computer — the ledger gc_kv "gc_job_assign_state");
   anyone who is not active GrayCo staff (never a customer, never a sub); an e-mail. ⚙ 🔔 Who gets alerts → "job_assigned"
   (_lib/route.js): "The person assigned" (default: 🔔 + text in work hours) or "In the CRM only" (🔔, no text).
   State (gc_kv "gc_job_assign_state"): { told: { <thread key>|<role>: { e, at } }, seen: { crm:<project id>|<role>: email }, boot }
     thread key = crm:<CRM job id> | lead:<CRM lead id> | bid:<bid job id> (a bid job linked to a CRM job / lead shares its key, so the
     same assignment made on both sides is ONE notice).
   Tests: tools/tests/test_ASSIGNNOTE_fn.mjs (swaps _D.now; the I/O is the real smsalert / staffquiet / route on a mocked cloud).
   ========================================================================== */
'use strict';
const KEY = 'gc_job_assign_state', MSGS = 'gc_job_messages';
const ROLE = { pm: 'Project Manager', est: 'Estimator' };
const CLOSED = /^(lost|dead|cancell?ed|declined|archived|deleted|closed|complete|completed|done|paid)$/i;
const MAX = 300;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function clip(v, n){ v = s(v).replace(/\s+/g, ' '); return v.length > n ? v.slice(0, Math.max(0, n - 1)) + '…' : v; }
function site(){ return (s(process.env.CRM_URL) || 'https://crm.grayco-cs.com').replace(/\/$/, ''); }
function bare(u){ return s(u).replace(/^https?:\/\//, ''); }
function staffId(email){ return 'st_' + low(email).split('@')[0].replace(/[^a-z0-9]+/g, '_').slice(0, 40); }   /* the bid site's staff profile id (subportal.js) */
function SA(){ return require('./smsalert.js'); }
function core(){ return require('../portal.js')._core; }

const _D = {
  now: () => Date.now(),
  kvCas: (k, f) => SA()._D.kvCas(k, f),
  kvGet: k => SA()._D.kvGet(k),
  people: () => SA()._D.people(),
  /* the 🔔 notice: one 💬 Job Messages post naming them (the CRM shows it in 🔔 For you) */
  post: async msg => { const has = l => l.some(m => m && s(m.id) === msg.id); const r = await core().kvListUpdate(MSGS, l => has(l) ? null : { list: l.concat([msg]), check: has }); return !!(r && r.ok); },
  target: async () => { const R = require('./route.js'); return R.targetOf('job_assigned', await R.settings()); },
  quiet: async (email, ms) => require('./staffquiet.js').isQuietFor(email, ms),
  textsOn: async () => { if (s(process.env.SMS_ALERTS_OFF) === '1') return false; try { return await require('./automations.js').isOn('staff_text_alerts'); } catch (e) { return false; } },
  /* one staff text, now (the caller checked work hours): the person's own cell, the alerts number, tagged 'staff', in the text log */
  text: async (email, body, link) => {
    const S = SA(); let set = {}; try { set = await S.load(); } catch (e) { set = {}; }
    const row = obj(set.people)[email]; if (row && row.on === false) return { sent: 0, why: 'their texts are switched off' };
    const ph = await S.cellOf(email); if (!ph) return { sent: 0, why: 'no cell on their CRM record' };
    let opt = {}; try { opt = await S._D.optouts(); } catch (e) { opt = {}; } if (opt[ph]) return { sent: 0, why: 'texted STOP' };
    const r = await S.staffDirect(ph, body, { email, link, ctx: { type: 'job_assigned' } });
    return r && r.ok && !r.held ? { sent: 1 } : { sent: 0, why: r && r.held ? 'quiet hours' : s(r && (r.why || r.error)) || 'not sent' };
  }
};

/* ── the people: active GrayCo staff only (smsalert staffList: @grayco-cs.com, active) ── */
async function index(){
  let pp = {}; try { pp = await _D.people(); } catch (e) { pp = {}; }
  const list = SA().staffList(pp), ix = { byEmail: {}, byId: {}, byName: {}, byUid: {}, uid: {}, role: {}, admin: {} };   /* PORTALSTAGE: + role, admin */
  ix.user = {}; ix.staff = {}; arr(pp.users).forEach(u => { const e = low(u && u.email); if (e && !ix.user[e]) ix.user[e] = u; }); arr(pp.staff).forEach(x => { const e = low(x && x.email); if (e) ix.staff[e] = x; });   /* patch PICKROLES */
  list.forEach(x => { const e = low(x.email); if (!e) return; ix.byEmail[e] = { email: e, name: s(x.name) || e.split('@')[0] }; ix.role[e] = s(x.role) + ' ' + arr(pp.users).filter(u => u && low(u.email) === e).map(u => [u.role, u.profile, u.title].map(s).join(' ')).join(' '); ix.admin[e] = !!x.admin; ix.byId[staffId(e)] = e; if (s(x.name)) ix.byName[low(x.name)] = e; });
  arr(pp.users).forEach(u => { const e = low(u && u.email); if (u && ix.byEmail[e]) { if (s(u.id)) { ix.byUid[s(u.id)] = e; if (!ix.uid[e]) ix.uid[e] = s(u.id); } if (s(u.name) && !ix.byName[low(u.name)]) ix.byName[low(u.name)] = e; } });
  return ix;
}
function who(ix, v){ v = low(v); if (!v) return ''; if (ix.byEmail[v]) return v; if (ix.byId[v]) return ix.byId[v]; if (ix.byUid[s(v)]) return ix.byUid[s(v)]; return ix.byName[v] || ''; }

/* patch NOTMINE (owner 12/23: "if the assigner assigns himself he doesn't get a message for it"): who did it — the sign-in e-mail; when the save only
   has a name ("Pat Smith", "Pat Smith (text)", "GOOD by text — Pat Smith"), that name */
function doer(ix, by, name){
  const e = who(ix, by); if (e) return e; if (/@/.test(s(by))) return low(by);
  const t = x => s(x).replace(/\s*\((?:by )?(?:text|phone|voice|himself|herself|themselves)[^)]*\)\s*$/i, '').trim();
  for (const v of [by, name]) { const n = t(v); if (!n) continue; const h = who(ix, n) || who(ix, n.split(/\s+[—–-]\s+/).pop()); if (h) return h; }
  return '';
}

/* ── words ── */
function fmtDue(d, t){
  d = s(d).slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return '';
  const x = new Date(d + 'T12:00:00Z'); if (isNaN(x)) return '';
  let out = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][x.getUTCDay()] + ' ' + (x.getUTCMonth() + 1) + '/' + x.getUTCDate() + '/' + x.getUTCFullYear();
  const m = /^(\d{1,2}):(\d{2})/.exec(s(t)); if (m) { const h = +m[1] % 24; out += ' ' + ((h % 12) || 12) + ':' + m[2] + (h < 12 ? ' AM' : ' PM'); }
  return out;
}
/* patch BIDDATE: a machine-read date that looks wrong (past when read, a weekend / holiday, no year, unlabelled, documents disagree) is not stated as fact */
function dueDoubt(rec){ try { return require('../../../biddate-core.js').check(rec, { now: _D.now() }).flag; } catch (e) { return false; } }
function dueOf(due){ due = s(due); const m = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{1,2}:\d{2}))?/.exec(due); return m ? fmtDue(m[1], m[2]) : ''; }
function noticeText(it, name){
  return '📌 @' + name + ' — you are the ' + ROLE[it.role] + ' on ' + (it.where ? it.where + ' ' : '') + '“' + clip(it.title || 'a job', 120) + '”'
    + ' · ' + (it.dueCheck ? '⚠ bid date needs checking' : it.due ? 'bid due ' + it.due : 'no bid due date yet') + (it.byName ? ' · assigned by ' + clip(it.byName, 40) : '') + '. ' + (it.said ? 'They said: ' + it.said + ' ' : '') + 'Open: ' + it.link;   /* LEADINFO: a lead — what the customer said */
}
function textBody(it){
  const head = 'GrayCo: you are the ' + ROLE[it.role] + ' on ', tail = (it.dueCheck ? ' — bid date needs checking' : it.due ? ' — bid due ' + it.due : '') + (it.byName ? ' (by ' + clip(it.byName.split(/\s+/)[0], 20) + ')' : '') + ' — open: ' + bare(it.link);
  return head + clip(it.title || 'a job', Math.max(20, Math.min(90, MAX - head.length - tail.length))) + tail;
}

/* ── announce: items = [{ key, role: 'pm' | 'est', email, title, where, due, link, pid, by, byName, noText, bidJobId }] ── */
async function announce(items, opts){
  opts = opts || {}; const out = { told: 0, texted: 0, list: [] };
  items = arr(items).filter(it => it && it.key && ROLE[it.role]); if (!items.length) return out;
  const ix = opts.ix || await index(), t = _D.now(), at = new Date(t).toISOString();
  let target = 'assignee'; try { target = (await _D.target()) || 'assignee'; } catch (e) {}
  for (const it of items) {
    const e = who(ix, it.email), rec = { key: it.key, role: it.role, email: e };
    if (!e) { rec.why = 'not active GrayCo staff'; out.list.push(rec); continue; }
    const by = doer(ix, it.by, it.byName), self = !!it.self || by === e;   /* patch NOTMINE */
    /* the ledger: the same person in the same role on the same job → nothing (a re-save, a stale page, a second computer) */
    let claim = false;
    try { await _D.kvCas(KEY, v => { const st = obj(v); st.told = obj(st.told); const k = it.key + '|' + it.role, last = obj(st.told[k]);
      claim = false; if (low(last.e) === e) return undefined;
      st.told[k] = { e, at }; claim = true;
      const ks = Object.keys(st.told); if (ks.length > 4000) ks.sort((a, b) => s(st.told[a].at).localeCompare(s(st.told[b].at))).slice(0, ks.length - 4000).forEach(x => { delete st.told[x]; });
      return st; }); } catch (er) { claim = false; rec.why = 'the ledger could not be written'; }
    if (!claim) { rec.why = rec.why || 'already told'; out.list.push(rec); continue; }
    if (self) { rec.why = 'assigned themselves'; out.list.push(rec); continue; }
    if (opts.skip && opts.skip[e]) { rec.why = 'in the same save\'s admin-post notice'; out.list.push(rec); continue; }   /* patch ADMINPOST: one combined notice */
    const p = ix.byEmail[e], name = p.name, uid = s(ix.uid[e]);   /* the CRM people id (the 🔔 For you list matches it, else the e-mail) */
    const msg = { id: 'M_ASG_' + require('crypto').createHash('sha256').update(it.key + '|' + it.role + '|' + e + '|' + at).digest('hex').slice(0, 14),
      pid: s(it.pid) || it.key, authorId: 'job-assign', authorName: 'Job assignments', text: noticeText(it, name), tags: [uid || e],
      mentions: [{ id: uid, e, n: name }], notify: [{ id: uid, e, n: name, why: 'mention' }], at, source: 'job-assign', link: it.link, role: ROLE[it.role] };
    if (by) msg.by = by;   /* patch NOTMINE: the person who assigned it never gets it */
    if (it.bidJobId) msg.bidJobId = s(it.bidJobId);
    if (s(it.leadId)) { msg.leadId = s(it.leadId); msg.onLead = s(it.leadId); }   /* patch BIDDATE: a lead's notice files on the lead's thread (not "Unsorted — pick a job") */
    if (it.dueCheck) msg.dueCheck = true;
    try { rec.notice = await _D.post(msg); } catch (er) { rec.notice = false; }
    if (rec.notice) out.told++;
    /* the text: work hours only — outside them nothing is sent and nothing is held */
    if (it.noText) rec.text = 'its own path';
    else if (target === 'crm') rec.text = 'in the CRM only (⚙ 🔔 Who gets alerts)';
    else if (!(await _D.textsOn())) rec.text = 'staff texts are off';
    else if (await _D.quiet(e, t)) rec.text = 'outside work hours — the 🔔 notice only';
    else { let r = null; try { r = await _D.text(e, textBody(it), it.link); } catch (er) { r = { sent: 0, why: s(er && er.message) }; } rec.text = r && r.sent ? 'sent' : (r && r.why) || 'not sent'; if (r && r.sent) out.texted++; }
    out.list.push(rec);
  }
  return out;
}

/* ── a bid portal job: what changed between the copy before and after a save ──
   PM: pmEmail, else the bid site's pmId (st_<name> / a bid-site user), else the contacts shown to subs; Estimator: estimatorId, else the
   contacts. With a copy before, only the field that CHANGED names the new person (the CRM sets pmEmail, the bid site pmId). */
function threadOf(job){ return s(job.crmProjectId) ? 'crm:' + s(job.crmProjectId) : s(job.crmLeadId) ? 'lead:' + s(job.crmLeadId) : 'bid:' + s(job.id); }
async function bidChanges(old, job, ix, opts){
  opts = opts || {};
  const idE = async id => { id = s(id); if (!id) return ''; const e = who(ix, id); if (e) return e; if (opts.rowEmail && !/^st_/.test(id)) { try { return who(ix, await opts.rowEmail(id)); } catch (er) {} } return ''; };
  const c0 = obj(old && old.contacts), c1 = obj(job.contacts), cE = (c, k) => who(ix, c[k + 'Email']) || who(ix, c[k + 'Name']);
  const out = {};
  if (!old) {
    out.pm = who(ix, job.pmEmail) || await idE(job.pmId) || cE(c1, 'pm');
    out.est = await idE(job.estimatorId) || cE(c1, 'est');
  } else {
    if (low(old.pmEmail) !== low(job.pmEmail) && s(job.pmEmail)) out.pm = who(ix, job.pmEmail);
    else if (s(old.pmId) !== s(job.pmId) && s(job.pmId)) out.pm = await idE(job.pmId);
    else if ((low(c0.pmEmail) !== low(c1.pmEmail) || low(c0.pmName) !== low(c1.pmName)) && (s(c1.pmEmail) || s(c1.pmName))) out.pm = cE(c1, 'pm');
    if (s(old.estimatorId) !== s(job.estimatorId) && s(job.estimatorId)) out.est = await idE(job.estimatorId);
    else if ((low(c0.estEmail) !== low(c1.estEmail) || low(c0.estName) !== low(c1.estName)) && (s(c1.estEmail) || s(c1.estName))) out.est = cE(c1, 'est');
  }
  return out;
}
/* bidJob(old, job, actor, opts) — after a bid job is saved (old = the copy before, null for a new job). actor = { email, name }.
   opts.rowEmail(id) → the e-mail of a bid-site user id (subportal getRow) */
async function bidJob(old, job, actor, opts){
  opts = opts || {}; job = obj(job); if (!s(job.id)) return { told: 0, texted: 0, list: [] };
  if (low(job.status) === 'archived' || job.archivedAt || job.draft === true) return { told: 0, texted: 0, list: [], why: 'not live' };
  const ix = opts.ix || await index(), ch = await bidChanges(old && typeof old === 'object' ? old : null, job, ix, opts);
  const due = s(job.ourDue) ? fmtDue(job.ourDue, job.ourDueTime) : fmtDue(job.bidDueDate, job.bidDueTime);
  let link = 'https://bids.grayco-cs.com/?open=' + encodeURIComponent(s(job.id)); try { link = require('../subportal.js')._hub.PORTAL_ORIGIN + '/?open=' + encodeURIComponent(s(job.id)); } catch (e) {}
  const base = { key: threadOf(job), title: s(job.title), where: 'the bid portal job', due, link, pid: s(job.crmProjectId) || s(job.crmLeadId) || ('bidjob:' + s(job.id)),
    by: low(actor && actor.email), byName: s(actor && (actor.name || actor.email)), bidJobId: s(job.id), leadId: !s(job.crmProjectId) && s(job.crmLeadId) ? s(job.crmLeadId) : '' };   /* patch BIDDATE */
  const items = ['pm', 'est'].filter(r => ch[r]).map(r => Object.assign({}, base, { role: r, email: ch[r], noText: true }));   /* patch ASSIGNTEXT: the text is the "new lead" text below, not textBody */
  const res = await announce(items, { ix, skip: opts.skip });
  try { res.assignText = await assignTexts(old && typeof old === 'object' ? old : null, job, actor, Object.assign({}, opts, { ix, link, due })); } catch (e) { res.assignText = { error: s(e && e.message) }; }   /* patch ASSIGNTEXT */   /* patch ADMINPOST: opts.skip = { email: true } — told in the admin-post notice */
  if (items.length) { try { res.preBidSchedule = await require('./prebid.js').scheduleJob(job, { ix }); } catch (e) {} }   /* patch PREBID (owner 12/10): its pre-bid meeting → the assignee's + Owner 2's schedule (no message) */
  return res;
}

/* ── a CRM lead (bid-alerts.js notifyAssigned, after its claim): the 🔔 notice only — ASGTEXT texts it ── */
async function leadNotice(lead, assigneeEmail, o){
  lead = obj(lead); o = o || {}; const id = s(lead.id); if (!id || !s(assigneeEmail)) return { told: 0 };
  const est = !!s(lead.estimator) && (low(lead.estimatorEmail) === low(assigneeEmail) || !s(lead.pm) || o.est === true);
  const link = site() + '/#leads&lead=' + encodeURIComponent(/^LI-/.test(id) ? 'LEADIN-' + id.slice(3) : id);
  const pa = obj(lead.pmAssign), self = pa.role === 'self' && low(pa.email) === low(assigneeEmail) && (!s(o.by) || low(o.by) === low(assigneeEmail));   /* patch NOTMINE: he took it himself */
  const res = await announce([{ self, key: 'lead:' + id, role: est ? 'est' : 'pm', email: low(assigneeEmail), title: s(lead.name || lead.title), where: 'the lead', due: dueOf(lead.bidDue || lead.bidDueDate), dueCheck: dueDoubt(lead), leadId: id,
    link, pid: id, by: low(o.by), byName: s(o.byName || lead.assignedBy), noText: true, said: (() => { try { return require('./leadinfo.js').short(lead, 240); } catch (e) { return ''; } })() }]);   /* LEADINFO */
  try { res.preBidSchedule = await require('./prebid.js').scheduleLead(lead); } catch (e) {}   /* patch PREBID (owner 12/10): its pre-bid meeting → the assignee's + Owner 2's schedule (no message) */
  return res;
}

/* ── CRM jobs (gc_kv "projects"): the 10-minute alerts run compares each job's PM / estimator with what it saw last time ──
   The first run only takes note (nothing is sent for the PMs already on jobs). */
function lastBy(p, field, name){ const l = arr(p.assignLog).filter(x => x && x.field === field && low(x.to) === low(name)); const e = l[l.length - 1]; return e && !e.auto ? s(e.by) : ''; }
/* patch PMTEXTFIX (owner 12/14: texted "you are the Project Manager on …" for jobs he has run for months): only a REAL new assignment
   is announced. Old rule: any job whose key was missing from `seen` (it re-entered the run after a status / archive / merge change,
   or a run that could not read the people list wrote '' for everyone) or whose PM newly resolved to a staff e-mail was told.
   New rule, per job and role:
     • the resolved person changed from a DIFFERENT, non-empty person → announce;
     • from empty / never seen → announce ONLY if the job's assignLog has a person-made (not auto) entry for that field naming this
       person in the last 60 minutes, or the job itself was made in the last 24 hours;
     • anything else (a job back from Closed / archived / merged, an id change, a name that now resolves, a backfill) → `seen` is
       updated silently. An unresolved person ('') never overwrites a known one; a job still in the list (closed or archived) keeps its
       `seen` entry; a run with no staff list changes nothing. Self-assignment and the told ledger (announce) are unchanged. */
const RECENT_MS = 60 * 60 * 1000, NEWJOB_MS = 24 * 60 * 60 * 1000;
function tms(v){ if (v == null || v === '') return 0; if (typeof v === 'number') return v < 1e12 ? v * 1000 : v; const d = Date.parse(v); return isNaN(d) ? 0 : d; }
function recentLog(ix, p, field, email, now){
  const c = tms(p.createdAt || p.created); if (c && now - c <= NEWJOB_MS && require('./newcust.js').oldWork(p)) return false;   /* patch YEARBACK */
  return arr(p.assignLog).some(x => x && x.field === field && !x.auto && !/^auto:/i.test(s(x.by)) && who(ix, x.to) === email && now - tms(x.at) <= RECENT_MS && tms(x.at) <= now + 5 * 60 * 1000);
}
function newJob(p, now){ if (require('./newcust.js').oldWork(p)) return false; /* patch YEARBACK: old work, only added in */ const c = tms(p.createdAt || p.created || p.dateCreated); return !!c && now - c <= NEWJOB_MS && c <= now + 5 * 60 * 1000; }
async function sweepCrm(projects, opts){
  opts = opts || {};
  if (!Array.isArray(projects)) { try { projects = arr((await core().kvRead(['projects'])).projects); } catch (e) { return { error: 'the CRM job list could not be read' }; } }
  const ix = opts.ix || await index(), cur = {}, meta = {}, ids = {}, now = _D.now();
  if (!Object.keys(ix.byEmail || {}).length) return { error: 'the staff list could not be read — nothing changed', told: 0, texted: 0 };
  projects.forEach(p => { if (!p || !s(p.id)) return; ids['crm:' + s(p.id)] = 1;
    if (p.deleted === true || p._deleted || p.archived === true || s(p.mergedInto) || CLOSED.test(s(p.status))) return;
    [['pm', 'pm'], ['est', 'estimator']].forEach(([r, f]) => { const k = 'crm:' + s(p.id) + '|' + r; cur[k] = who(ix, p[f + 'Email']) || who(ix, p[f]); meta[k] = { p, r, f }; }); });
  let boot = false, changed = [], quiet = 0;
  await _D.kvCas(KEY, v => { const st = obj(v); st.seen = obj(st.seen); changed = []; quiet = 0; boot = !st.boot;
    Object.keys(cur).forEach(k => { const was = s(st.seen[k]), c = cur[k]; if (!c) return;   /* unresolved: keep what we knew */
      if (was === c) return;
      if (!boot) { const m = meta[k];
        if (was) changed.push(k);   /* a different person before */
        else if (recentLog(ix, m.p, m.f === 'pm' ? 'pm' : 'estimator', c, now) || newJob(m.p, now)) changed.push(k);
        else quiet++; }
      st.seen[k] = c; });
    Object.keys(st.seen).forEach(k => { if (!ids[k.split('|')[0]]) delete st.seen[k]; });   /* only a job gone from the list entirely */
    if (boot) st.boot = new Date(now).toISOString();
    return st; });
  if (boot) return { first: true, told: 0, texted: 0 };
  const items = changed.map(k => { const m = meta[k], p = m.p, byN = m.f === 'pm' ? (lastBy(p, 'pm', p.pm) || s(p.pmAssignedBy)) : '';
    return { key: 'crm:' + s(p.id), role: m.r, email: cur[k], title: s(p.name || p.title), where: 'the job', due: dueOf(p.bidDue || p.bidDueDate), link: site() + '/#job=' + encodeURIComponent(s(p.id)),
      pid: s(p.id), by: who(ix, byN), byName: byN }; });
  const r = await announce(items, { ix });
  return Object.assign({ changed: changed.length, quiet }, r);
}

/* ── patch PORTALSTAGE (owner 12/10): a lead's 👤 estimator invite and 🙋 self pick-up ──
   leadInvite(lead, email, actor): the invited person (active GrayCo staff with an estimator / PM / APM role, or an admin) gets a 🔔 For you
     notice "… invites you to estimate the lead …, tap ✅ Accept" and a text ONLY in work hours (the job_assigned route: "In the CRM only" =
     no text; staffquiet.js; nothing is held). Once per lead and person (the ledger). Never to the person who sent it.
   leadPickup(lead, actor): "🙋 <person> picked up the lead … as its estimator" — a 🔔 notice to the admins (not the person, if an admin);
     no text. Once per lead and person. */
const EST_ROLE = /estimat|project manager|\bpm\b|\bapm\b|assistant (pm|project)/i;
/* patch PICKROLES (owner 12/10: "All APMs can estimate, so can PMs … a superintendent that also can estimate"): the estimator pickers'
   rule (_lib/pickroles.js — role or second role Estimator / PM / APM, an Owner, or the person's "Can estimate"), from the CRM's people
   record and the sign-in row; the old role-text test still counts for someone with no people record */
function canEst(ix, e){
  const PR = require('./pickroles.js'), u = ix.user && ix.user[e], st = ix.staff && ix.staff[e];
  if (u || st) return PR.canEstimate(PR.person(u || null, st || null));
  return EST_ROLE.test(s(ix.role[e]));
}
function leadLink(id){ return site() + '/#leads&lead=' + encodeURIComponent(/^LI-/.test(id) ? 'LEADIN-' + id.slice(3) : id); }
async function onceFor(k, e){ let claim = false; await _D.kvCas(KEY, v => { const st = obj(v); st.told = obj(st.told); claim = false; if (st.told[k]) return undefined; st.told[k] = { e, at: new Date(_D.now()).toISOString() }; claim = true; return st; }); return claim; }
function msgId(p, k){ return p + require('crypto').createHash('sha256').update(k).digest('hex').slice(0, 14); }
async function leadInvite(lead, email, actor, opts){
  lead = obj(lead); actor = obj(actor); opts = opts || {}; const id = s(lead.id), out = { told: 0, texted: 0 };
  if (!id) return Object.assign(out, { why: 'no lead' });
  const ix = opts.ix || await index(), e = who(ix, email), by = who(ix, actor.email) || low(actor.email);
  if (!e) return Object.assign(out, { why: 'not active GrayCo staff' });
  if (!(ix.admin[e] || canEst(ix, e))) return Object.assign(out, { why: 'not an estimator, PM or APM' });   /* patch PICKROLES: + a second role, "Can estimate" */
  if (by && by === e) return Object.assign(out, { why: 'invited themselves' });
  let first = false; try { first = await onceFor('lead:' + id + '|invite|' + e, e); } catch (er) { return Object.assign(out, { why: 'the ledger could not be written' }); }
  if (!first) return Object.assign(out, { why: 'already invited' });
  const t = _D.now(), at = new Date(t).toISOString(), p = ix.byEmail[e], uid = s(ix.uid[e]), link = leadLink(id), title = clip(lead.name || lead.title || 'a lead', 120);
  const byName = clip(s(actor.name) || (ix.byEmail[by] && ix.byEmail[by].name) || '', 40), due = dueOf(lead.bidDue || lead.bidDueDate), dueCheck = dueDoubt(lead);   /* patch BIDDATE */
  const msg = { id: msgId('M_INV_', id + '|' + e + '|' + at), pid: id, leadId: id, onLead: id, authorId: 'job-assign', authorName: 'Job assignments',
    text: '🙋 @' + p.name + ' — ' + (byName ? byName + ' invites you' : 'you are invited') + ' to estimate the lead “' + title + '” · ' + (dueCheck && due ? '⚠ bid date needs checking' : due ? 'bid due ' + due : 'no bid due date yet') + '. Open the lead and tap ✅ Accept to be its estimator: ' + link,
    tags: [uid || e], mentions: [{ id: uid, e, n: p.name }], notify: [{ id: uid, e, n: p.name, why: 'mention' }], at, source: 'job-assign', link, role: ROLE.est };
  try { if (await _D.post(msg)) out.told = 1; } catch (er) {}
  let target = 'assignee'; try { target = (await _D.target()) || 'assignee'; } catch (er) {}
  if (target === 'crm') out.text = 'in the CRM only (⚙ 🔔 Who gets alerts)';
  else if (!(await _D.textsOn())) out.text = 'staff texts are off';
  else if (await _D.quiet(e, t)) out.text = 'outside work hours — the 🔔 notice only';
  else { const head = 'GrayCo: ' + (byName ? byName.split(/\s+/)[0] + ' invites you' : 'you are invited') + ' to estimate ', tail = ' — accept on the lead: ' + bare(link);
    let r = null; try { r = await _D.text(e, head + clip(title, Math.max(20, Math.min(90, MAX - head.length - tail.length))) + tail, link); } catch (er) { r = { sent: 0, why: s(er && er.message) }; }
    out.text = r && r.sent ? 'sent' : (r && r.why) || 'not sent'; if (r && r.sent) out.texted = 1; }
  return Object.assign(out, { email: e });
}
async function leadPickup(lead, actor, opts){
  lead = obj(lead); actor = obj(actor); opts = opts || {}; const id = s(lead.id), out = { told: 0 };
  if (!id) return Object.assign(out, { why: 'no lead' });
  const ix = opts.ix || await index(), by = who(ix, actor.email) || low(actor.email);
  const admins = Object.keys(ix.admin).filter(e => ix.admin[e] && e !== by);
  if (!admins.length) return Object.assign(out, { why: 'no admin to tell' });
  let first = false; try { first = await onceFor('lead:' + id + '|pickup|' + by, by); } catch (er) { return Object.assign(out, { why: 'the ledger could not be written' }); }
  if (!first) return Object.assign(out, { why: 'already told' });
  const at = new Date(_D.now()).toISOString(), link = leadLink(id), name = clip(s(actor.name) || (ix.byEmail[by] && ix.byEmail[by].name) || by || 'Someone', 40);
  const ppl = admins.map(e => ({ id: s(ix.uid[e]), e, n: ix.byEmail[e].name }));
  const msg = { id: msgId('M_PICK_', id + '|' + by + '|' + at), pid: id, leadId: id, onLead: id,   /* patch BIDDATE: on the lead's thread */ authorId: 'job-assign', authorName: 'Job assignments',
    text: '🙋 ' + name + ' picked up the lead “' + clip(lead.name || lead.title || 'a lead', 120) + '” as its estimator (nobody was assigned in time). ' + ppl.map(x => '@' + x.n).join(' ') + ' · Open: ' + link,
    tags: ppl.map(x => x.id || x.e), mentions: ppl, notify: ppl.map(x => Object.assign({}, x, { why: 'mention' })), at, source: 'job-assign', link, role: ROLE.est };
  try { if (await _D.post(msg)) out.told = ppl.length; } catch (er) {}
  return Object.assign(out, { to: admins });
}

/* ── patch ASSIGNTEXT (owner 12/11: "if I move someone to estimator or PM in the bid portal and make a change it should send them the text
   for new lead") ──
   A bid portal job save (the bid site's ✎ Edit Job Details pickers, 📂 Manage → Details contacts, the CRM's 📢 Put on the bid portal / the
   Owner's PM pick through bid-hub) that makes a DIFFERENT person its PM or its Estimator → that new person gets the CRM's "new lead" text
   (smsalert asgLine — ASGTEXT's wording: "GrayCo: new lead assigned to you — You're the PM — <job>, <city> — bid due <date/time> — open:
   <the job's link>"). Rules:
     • GrayCo STAFF only: someone on the staff directory the lead texts use (smsalert staffList: the CRM people list + gc_staff, their cell by
       smsalert cellOf — the 📱 text-alerts cell, then the people record); not on it → only a bid-site user with role admin AND an
       @grayco-cs.com e-mail (e.g. an Assistant PM not on gc_staff yet), by that user's profile phone. Never a customer, never a sub.
     • never to the person who made the change; once per person per job per role (job.assignTexted { 'pm:<email>': iso } + the ledger);
     • quiet hours: smsalert staffDirect — employees 6 PM–7 AM Central, Owners until 9 PM: the text waits and goes at 7 AM (flushHeld);
       data-entry mode does not stop it (a 'staff' text); ⚡ staff_text_alerts off → no text;
     • no phone → "No phone on file for <name> — text not sent" on the job's 🗂 Activity + a 🔔 notice to the admins (once);
     • every send on the job's 🗂 Activity: "📱 Texted <name> — new lead (PM)".
   Tests: tools/tests/test_ASSIGNTEXT.mjs */
const GC_MAIL = /^[a-z0-9._%+-]+@(in\.)?grayco-cs\.com$/;
const ROLE_SHORT = { pm: 'PM', est: 'estimator' };
function SPH(){ return require('../subportal.js')._hub; }
Object.assign(_D, {
  bidUsers: async () => (await SPH().listRows([SPH().eq('collection', 'users')])).map(r => r && r.data).filter(u => u && low(u.role) === 'admin' && GC_MAIL.test(low(u.email))),
  jobGet: async id => { const r = await SPH().getRow('jobs', s(id)); return r && r.data ? Object.assign({}, r.data) : null; },
  jobPut: async (job, by) => SPH().upsertRows([SPH().rowFor('jobs', job)], s(by) || 'job-assign'),
  cell: email => SA().cellOf(email),
  textRow: async email => { let set = {}; try { set = await SA().load(); } catch (e) { set = {}; } return obj(obj(set.people)[low(email)]); },
  optouts: async () => { try { return obj(await SA()._D.optouts()); } catch (e) { return {}; } },
  send: (ph, body, o) => SA().staffDirect(ph, body, o)
});
/* a reference { email, id, name } → { email, name, phone?, staff } | null — the staff directory first, else a GrayCo bid-site admin user */
async function personOf(ix, ref, users, opts){
  ref = obj(ref); const em = low(ref.email), id = s(ref.id), nm = low(ref.name);
  let e = who(ix, em) || who(ix, id) || (!em && !id ? who(ix, nm) : '');
  if (!e && id && opts && opts.rowEmail && !/^st_/.test(id)) { try { e = who(ix, await opts.rowEmail(id)); } catch (er) {} }
  if (e) return { email: e, name: ix.byEmail[e].name, staff: true };
  const u = arr(users).find(x => x && ((em && low(x.email) === em) || (id && (s(x.id) === id || staffId(low(x.email)) === id)) || (!em && !id && nm && low(x.name) === nm)));
  if (u) return { email: low(u.email), name: s(u.name) || low(u.email).split('@')[0], staff: false, phone: require('./staffphone.js').of(u) };
  return null;
}
/* which field names the role's person now, and the same field before (only a field that CHANGED counts, as bidChanges) */
function refsOf(old, job, role){
  const c0 = obj(old && old.contacts), c1 = obj(job.contacts);
  const pick = (o, c) => role === 'pm'
    ? [{ k: 'pmEmail', r: { email: o.pmEmail, name: o.pmName } }, { k: 'pmId', r: { id: o.pmId } }, { k: 'c', r: { email: c.pmEmail, name: c.pmName } }]
    : [{ k: 'estimatorId', r: { id: o.estimatorId } }, { k: 'estimatorEmail', r: { email: o.estimatorEmail } }, { k: 'c', r: { email: c.estEmail, name: c.estName } }];
  const now = pick(job, c1), was = old ? pick(old, c0) : null, has = r => !!(s(r.email) || s(r.id) || s(r.name)), key = r => [low(r.email), s(r.id), low(r.name)].join('|');
  for (let i = 0; i < now.length; i++) {
    if (!has(now[i].r)) continue;
    if (!was) return { now: now[i].r, was: null };
    if (key(now[i].r) !== key(was[i].r)) return { now: now[i].r, was: has(was[i].r) ? was[i].r : null };
  }
  return null;
}
async function assignTexts(old, job, actor, opts){
  opts = opts || {}; job = obj(job); const out = { texted: 0, held: 0, list: [] }, jid = s(job.id);
  if (!jid) return out;
  const ix = opts.ix || await index(); let users = null;
  const usersOf = async () => { if (users) return users; try { users = arr(await _D.bidUsers()); } catch (e) { users = []; } return users; };
  const by = low(actor && actor.email), logs = [], stamps = {}, admins = [];
  for (const role of ['pm', 'est']) {
    const rf = refsOf(old, job, role); if (!rf) continue;
    const p = await personOf(ix, rf.now, await usersOf(), opts), rec = { role };
    if (!p) { rec.why = 'not GrayCo staff'; out.list.push(rec); continue; }
    rec.email = p.email;
    if (rf.was) { const q = await personOf(ix, rf.was, await usersOf(), opts); if (q && q.email === p.email) { rec.why = 'the same person'; out.list.push(rec); continue; } }
    if (by && (by === p.email || who(ix, by) === p.email)) { rec.why = 'made the change themselves'; out.list.push(rec); continue; }
    if (opts.skip && opts.skip[p.email] === 'texted') { rec.why = 'texted by the same save\'s admin-post text'; out.list.push(rec); continue; }   /* patch ADMINPOST: one text */
    const k = role + ':' + p.email, roleTxt = role === 'pm' ? "You're the PM" : "You're the estimator";
    /* PMTEXTONLY (owner 12/18: "No PMs get leads unless it says 'admin with my name - assigned you lead …'"): a PM / APM / estimator (by
       position) is texted only when the person who made the change has the ADMIN or OFFICE role — and the text is the one assignment text */
    let pto = null; if (p.staff) { try { const PT = require('./pmtextonly.js'), PL = require('./pmlsa.js'), pp = await SA()._D.people(); try { await SA().loadOwners(pp); } catch (e) {}
      if (PT.isTeam(pp, SA().ownerEmails(), p.email)) { const c = await PL.ctx(pp), r = by ? PL.roleOfEmail(c, by) : ''; pto = { role: r, first: PT.firstOf(c, s(c.nameOf[by]) || s(actor && actor.name)) }; } } catch (e) { pto = null; } }
    if (pto && !(pto.role === 'admin' || pto.role === 'office')) { rec.why = 'not texted — a PM / estimator gets a lead text only when the office or an admin assigns it (owner 12/18); the 🔔 notice is in the CRM'; out.list.push(rec); continue; }
    if (obj(job.assignTexted)[k]) { rec.why = 'already texted'; out.list.push(rec); continue; }
    if (s(job.crmLeadId) && await leadAsgTexted(job.crmLeadId, role, p.email)) { rec.why = 'already texted the new-lead text for the linked CRM lead'; out.list.push(rec); continue; }   /* ASSIGNTEXT2: one text */
    let ph = '';
    if (p.staff) { try { ph = s(await _D.cell(p.email)); } catch (e) { ph = ''; } }
    else ph = s(p.phone);
    if (ph.replace(/\D/g, '').length < 10) {
      let first = false; try { first = await onceFor('bid:' + jid + '|nophone|' + k, p.email); } catch (e) { first = false; }
      rec.why = 'no phone'; if (first) { logs.push('No phone on file for ' + p.name + ' — text not sent (' + ROLE_SHORT[role] + ')'); admins.push({ p, role }); }
      out.list.push(rec); continue;
    }
    const row = await _D.textRow(p.email); if (row.on === false) { rec.why = 'their texts are switched off'; out.list.push(rec); continue; }
    if ((await _D.optouts())[ph.replace(/\D/g, '').slice(-10)]) { rec.why = 'texted STOP'; out.list.push(rec); continue; }
    if (!(await _D.textsOn())) { rec.why = 'staff texts are off'; out.list.push(rec); continue; }
    let tg = 'assignee'; try { tg = (await _D.target()) || 'assignee'; } catch (e) {} if (tg === 'crm') { rec.why = 'in the CRM only (⚙ 🔔 Who gets alerts)'; out.list.push(rec); continue; }
    let claim = false; try { claim = await onceFor('bid:' + jid + '|asgtext|' + k, p.email); } catch (e) { claim = false; rec.why = 'the ledger could not be written'; }
    if (!claim) { rec.why = rec.why || 'already texted'; out.list.push(rec); continue; }
    const body = pto ? require('./pmtextonly.js').line({ first: pto.first, role: pto.role, name: s(job.title) || 'Bid portal job', phone: s(job.phone || job.contactPhone || obj(job.contacts).phone), link: s(job.crmLeadId) ? require('./pmtextonly.js').crmLink(s(job.crmLeadId)) : bare(opts.link), src: s(job.crmLeadId) ? s(opts.link) : '', rec: {} })   /* PMTEXTONLY */
      : SA().asgLine({ title: s(job.title) || 'Bid portal job', city: s(job.city), bidDue: opts.dueIso || dueIsoOf(job), key: jid, link: bare(opts.link), roleTxt }, { address: s(job.address || job.location) });
    let r = null; try { r = await _D.send(ph.replace(/\D/g, '').slice(-10), body, { email: p.email, link: s(opts.link), ctx: { type: 'job_assigned', bidJobId: jid, role } }); } catch (e) { r = { ok: false, why: s(e && e.message) }; }
    const at = new Date(_D.now()).toISOString();
    if (r && r.ok) {
      stamps[k] = at; rec.text = r.held ? 'held until 7 AM' : 'sent';
      if (s(job.crmLeadId)) { try { await onceFor(leadTxtKey(job.crmLeadId, role, p.email), p.email); } catch (e) {} }   /* ASSIGNTEXT2: the linked lead's ASGTEXT skips them */
      if (r.held) out.held++; else out.texted++;
      logs.push('📱 Texted ' + p.name + ' — new lead (' + ROLE_SHORT[role] + ')' + (r.held ? ' · quiet hours: it goes at 7 AM' : ''));
    } else { rec.text = 'failed'; rec.why = s(r && (r.why || r.error)) || 'not sent'; logs.push('📱 Text to ' + p.name + ' — new lead (' + ROLE_SHORT[role] + ') could not be sent'); }
    out.list.push(rec);
  }
  /* the admins hear about a missing phone (🔔 For you), once per person / job / role */
  if (admins.length) {
    const to = Object.keys(ix.admin).filter(e => ix.admin[e] && e !== by), ppl = to.map(e => ({ id: s(ix.uid[e]), e, n: ix.byEmail[e].name }));
    if (ppl.length) for (const a of admins) {
      const at = new Date(_D.now()).toISOString();
      try { await _D.post({ id: msgId('M_NOPH_', jid + '|' + a.role + '|' + a.p.email), pid: s(job.crmProjectId) || s(job.crmLeadId) || ('bidjob:' + jid), authorId: 'job-assign', authorName: 'Job assignments',
        text: '📵 No phone on file for ' + a.p.name + ' — the new-lead text (' + ROLE_SHORT[a.role] + ' on “' + clip(job.title || 'a bid job', 100) + '”) was not sent. Add their cell in ⚙ Admin → Employees (or their bid-site profile). ' + ppl.map(x => '@' + x.n).join(' ') + ' · Open: ' + s(opts.link),
        tags: ppl.map(x => x.id || x.e), mentions: ppl, notify: ppl.map(x => Object.assign({}, x, { why: 'mention' })), at, source: 'job-assign', link: s(opts.link), bidJobId: jid }); out.adminNotice = (out.adminNotice || 0) + 1; } catch (e) {}
    }
  }
  /* on the job: assignTexted + the 🗂 Activity lines (the saved copy, read fresh) */
  if (logs.length || Object.keys(stamps).length) {
    try { const cur = await _D.jobGet(jid);
      if (cur) { const at = new Date(_D.now()).toISOString();
        if (Object.keys(stamps).length) cur.assignTexted = Object.assign({}, obj(cur.assignTexted), stamps);
        cur.log = arr(cur.log).concat(logs.map(w => ({ at, by: 'GrayCo CRM', what: w.slice(0, 300) }))).slice(-300);
        await _D.jobPut(cur, 'job-assign'); out.saved = true; } } catch (e) { out.saveError = s(e && e.message); }
  }
  out.logs = logs;
  return out;
}
/* ASSIGNTEXT2 (one new-lead text per person per role across a CRM lead and its linked bid portal job):
   the lead's ASGTEXT record (bid-alerts gc_lead_inbox_alerts asgText[<lead>] = { e, texted, role }) ↔ this ledger's
   told['lead:<LEADIN-…|id>|asgtext|<role>:<email>'] written when the bid job's text went (sent or held). */
function leadCanon(id){ id = s(id); return /^LI-/.test(id) ? 'LEADIN-' + id.slice(3) : id; }
function leadVariants(id){ const c = leadCanon(id); return /^LEADIN-/.test(c) ? [c, 'LI-' + c.slice(7)] : [c]; }
function leadTxtKey(id, role, email){ return 'lead:' + leadCanon(id) + '|asgtext|' + role + ':' + low(email); }
async function leadAsgTexted(leadId, role, email){
  let st = {}; try { st = obj(await _D.kvGet(require('./bid-alerts.js').KA)); } catch (e) { st = {}; }
  const a = obj(st.asgText);
  return leadVariants(leadId).some(id => { const r = obj(a[id]); return low(r.e) === low(email) && r.texted === true && (!r.role || r.role === role); });
}
/* bid-alerts notifyAssigned asks: did the linked bid job's new-lead text already reach this person in this role? (role '' = either) */
async function bidTextedLead(leadId, role, email){
  if (!s(leadId) || !s(email)) return false;
  let st = {}; try { st = obj(await _D.kvGet(KEY)); } catch (e) { return false; }
  const told = obj(st.told);
  return (role ? [role] : ['pm', 'est']).some(r => !!told[leadTxtKey(leadId, r, email)]);
}
function dueIsoOf(job){ const d = s(job.ourDue || job.bidDueDate).slice(0, 10), t = s(job.ourDue ? job.ourDueTime : job.bidDueTime); return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d + (/^\d{2}:\d{2}$/.test(t) ? 'T' + t : '') : ''; }

module.exports = { KEY, ROLE, announce, bidJob, bidChanges, leadNotice, sweepCrm, index, who, fmtDue, textBody, noticeText, threadOf, staffId, leadInvite, leadPickup, EST_ROLE, canEst, assignTexts, refsOf, bidTextedLead, leadAsgTexted, leadTxtKey, newJob, _D };   /* PICKROLES: + canEst */   /* PORTALSTAGE: + leadInvite, leadPickup */
