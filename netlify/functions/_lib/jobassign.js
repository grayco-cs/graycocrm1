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
       NO text and nothing is queued — the 🔔 notice is enough. A CRM lead keeps ASGTEXT's own text (smsalert asgText, unchanged) — this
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

/* ── words ── */
function fmtDue(d, t){
  d = s(d).slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return '';
  const x = new Date(d + 'T12:00:00Z'); if (isNaN(x)) return '';
  let out = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][x.getUTCDay()] + ' ' + (x.getUTCMonth() + 1) + '/' + x.getUTCDate() + '/' + x.getUTCFullYear();
  const m = /^(\d{1,2}):(\d{2})/.exec(s(t)); if (m) { const h = +m[1] % 24; out += ' ' + ((h % 12) || 12) + ':' + m[2] + (h < 12 ? ' AM' : ' PM'); }
  return out;
}
function dueOf(due){ due = s(due); const m = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{1,2}:\d{2}))?/.exec(due); return m ? fmtDue(m[1], m[2]) : ''; }
function noticeText(it, name){
  return '📌 @' + name + ' — you are the ' + ROLE[it.role] + ' on ' + (it.where ? it.where + ' ' : '') + '“' + clip(it.title || 'a job', 120) + '”'
    + ' · ' + (it.due ? 'bid due ' + it.due : 'no bid due date yet') + (it.byName ? ' · assigned by ' + clip(it.byName, 40) : '') + '. ' + (it.said ? 'They said: ' + it.said + ' ' : '') + 'Open: ' + it.link;   /* LEADINFO: a lead — what the customer said */
}
function textBody(it){
  const head = 'GrayCo: you are the ' + ROLE[it.role] + ' on ', tail = (it.due ? ' — bid due ' + it.due : '') + (it.byName ? ' (by ' + clip(it.byName.split(/\s+/)[0], 20) + ')' : '') + ' — open: ' + bare(it.link);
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
    const self = !!(it.by && (low(it.by) === e || who(ix, it.by) === e));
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
    if (it.bidJobId) msg.bidJobId = s(it.bidJobId);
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
    by: low(actor && actor.email), byName: s(actor && (actor.name || actor.email)), bidJobId: s(job.id) };
  const items = ['pm', 'est'].filter(r => ch[r]).map(r => Object.assign({}, base, { role: r, email: ch[r] }));
  const res = await announce(items, { ix, skip: opts.skip });   /* patch ADMINPOST: opts.skip = { email: true } — told in the admin-post notice */
  if (items.length) { try { res.preBidSchedule = await require('./prebid.js').scheduleJob(job, { ix }); } catch (e) {} }   /* patch PREBID (owner 12/10): its pre-bid meeting → the assignee's + Owner 2's schedule (no message) */
  return res;
}

/* ── a CRM lead (bid-alerts.js notifyAssigned, after its claim): the 🔔 notice only — ASGTEXT texts it ── */
async function leadNotice(lead, assigneeEmail, o){
  lead = obj(lead); o = o || {}; const id = s(lead.id); if (!id || !s(assigneeEmail)) return { told: 0 };
  const est = !!s(lead.estimator) && (low(lead.estimatorEmail) === low(assigneeEmail) || !s(lead.pm) || o.est === true);
  const link = site() + '/#leads&lead=' + encodeURIComponent(/^LI-/.test(id) ? 'LEADIN-' + id.slice(3) : id);
  const res = await announce([{ key: 'lead:' + id, role: est ? 'est' : 'pm', email: low(assigneeEmail), title: s(lead.name || lead.title), where: 'the lead', due: dueOf(lead.bidDue || lead.bidDueDate),
    link, pid: id, by: low(o.by), byName: s(o.byName || lead.assignedBy), noText: true, said: (() => { try { return require('./leadinfo.js').short(lead, 240); } catch (e) { return ''; } })() }]);   /* LEADINFO */
  try { res.preBidSchedule = await require('./prebid.js').scheduleLead(lead); } catch (e) {}   /* patch PREBID (owner 12/10): its pre-bid meeting → the assignee's + Owner 2's schedule (no message) */
  return res;
}

/* ── CRM jobs (gc_kv "projects"): the 10-minute alerts run compares each job's PM / estimator with what it saw last time ──
   The first run only takes note (nothing is sent for the PMs already on jobs). */
function lastBy(p, field, name){ const l = arr(p.assignLog).filter(x => x && x.field === field && low(x.to) === low(name)); const e = l[l.length - 1]; return e && !e.auto ? s(e.by) : ''; }
async function sweepCrm(projects, opts){
  opts = opts || {};
  if (!Array.isArray(projects)) { try { projects = arr((await core().kvRead(['projects'])).projects); } catch (e) { return { error: 'the CRM job list could not be read' }; } }
  const ix = opts.ix || await index(), cur = {}, meta = {};
  projects.forEach(p => { if (!p || !s(p.id) || p.deleted === true || p._deleted || CLOSED.test(s(p.status))) return;
    [['pm', 'pm'], ['est', 'estimator']].forEach(([r, f]) => { const k = 'crm:' + s(p.id) + '|' + r; cur[k] = who(ix, p[f + 'Email']) || who(ix, p[f]); meta[k] = { p, r, f }; }); });
  let boot = false, changed = [];
  await _D.kvCas(KEY, v => { const st = obj(v); st.seen = obj(st.seen); changed = []; boot = !st.boot;
    Object.keys(cur).forEach(k => { const was = st.seen[k]; if (!boot && was !== undefined && was !== cur[k] && cur[k]) changed.push(k); else if (!boot && was === undefined && cur[k]) changed.push(k); st.seen[k] = cur[k]; });
    Object.keys(st.seen).forEach(k => { if (!(k in cur)) delete st.seen[k]; });
    if (boot) st.boot = new Date(_D.now()).toISOString();
    return st; });
  if (boot) return { first: true, told: 0, texted: 0 };
  const items = changed.map(k => { const m = meta[k], p = m.p, byN = m.f === 'pm' ? (lastBy(p, 'pm', p.pm) || s(p.pmAssignedBy)) : '';
    return { key: 'crm:' + s(p.id), role: m.r, email: cur[k], title: s(p.name || p.title), where: 'the job', due: dueOf(p.bidDue || p.bidDueDate), link: site() + '/#job=' + encodeURIComponent(s(p.id)),
      pid: s(p.id), by: who(ix, byN), byName: byN }; });
  const r = await announce(items, { ix });
  return Object.assign({ changed: changed.length }, r);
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
  const byName = clip(s(actor.name) || (ix.byEmail[by] && ix.byEmail[by].name) || '', 40), due = dueOf(lead.bidDue || lead.bidDueDate);
  const msg = { id: msgId('M_INV_', id + '|' + e + '|' + at), pid: id, authorId: 'job-assign', authorName: 'Job assignments',
    text: '🙋 @' + p.name + ' — ' + (byName ? byName + ' invites you' : 'you are invited') + ' to estimate the lead “' + title + '” · ' + (due ? 'bid due ' + due : 'no bid due date yet') + '. Open the lead and tap ✅ Accept to be its estimator: ' + link,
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
  const msg = { id: msgId('M_PICK_', id + '|' + by + '|' + at), pid: id, authorId: 'job-assign', authorName: 'Job assignments',
    text: '🙋 ' + name + ' picked up the lead “' + clip(lead.name || lead.title || 'a lead', 120) + '” as its estimator (nobody was assigned in time). ' + ppl.map(x => '@' + x.n).join(' ') + ' · Open: ' + link,
    tags: ppl.map(x => x.id || x.e), mentions: ppl, notify: ppl.map(x => Object.assign({}, x, { why: 'mention' })), at, source: 'job-assign', link, role: ROLE.est };
  try { if (await _D.post(msg)) out.told = ppl.length; } catch (er) {}
  return Object.assign(out, { to: admins });
}

module.exports = { KEY, ROLE, announce, bidJob, bidChanges, leadNotice, sweepCrm, index, who, fmtDue, textBody, noticeText, threadOf, staffId, leadInvite, leadPickup, EST_ROLE, canEst, _D };   /* PICKROLES: + canEst */   /* PORTALSTAGE: + leadInvite, leadPickup */
