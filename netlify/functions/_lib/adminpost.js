/* ============================================================================
   GrayCo — AN OWNER / ADMIN PUTS A JOB ON THE BID PORTAL (patch ADMINPOST).   netlify/functions/_lib/adminpost.js

   Owner 12/10: "if admin post a job in portal it is auto priority 10 and notified to estimator".

   WHEN: a person whose ROLE is admin / owner / executive (gc_staff role + admin tier, the OWNER_EMAILS setting, the CRM people list's
   role / title / pay type — never a name) puts a bid job ON the bid portal:
     · bid-hub.js op postjob (📢 Put on the bid portal, 📢 Put selected on bid portal — the same op per lead, 📢 Ready to post);
     · the bid site's own staff save (subportal.js: a new live job, ▶ Publish of a draft, a job brought back from archived).
   Only the FIRST post, or a re-post after it was taken off (archived / a draft / an automatic copy nobody opened) — a re-save, an edit,
   a second 📢 on a job that is already on the portal changes nothing. Anyone else's post (a PM, an estimator, the office): unchanged.

   WHAT:
     1. the linked CRM lead's priority → 10 (the Leads table's 1–10 "⭐ P" / "SET" chip; 10 = most important), stamped
        { v: 10, at, by: "Auto: posted by an Owner/admin" }. The server never writes the CRM's lead list itself (the pages own it):
        it writes the person-set-values record the pages already keep for every lead (gc_kv "gc_lead_keep", patch LEADKEEP), and
        every CRM page puts the value on the lead (newest time wins, field by field). So a LATER manual priority by a person (a newer
        time) wins and is never forced back. The bid job keeps the stamp (job.adminPost) — the bid portal has no priority of its own;
        a job record that does carry one (job.priority) gets 10 too.
     2. a 🔔 For you notice to the job's ESTIMATOR (the bid job's estimator / contacts, else the linked CRM lead's / job's estimator):
          "📢 <Owner | the executive's title> put “<job>” on the bid portal — priority 10 · bid due <date>"
        + a TEXT in work hours only (staffquiet.js; outside them nothing is sent or held). Nobody is the estimator (the bid job, the
        linked lead, the CRM job) → NOBODY is told (owner 12/10: the job is open to all); the priority 10 still goes on and the job's
        log says "No estimator — open to all". ⚙ 🔔 Who gets alerts → "admin_post" (_lib/route.js): default "the job's estimator",
        or "In the CRM only" (the notice, no text). Never e-mail; never a sub or a customer (active @grayco-cs.com staff only); never the poster.
        The same save also made them the estimator / PM → ONE combined notice ("· you are the Estimator") — jobassign.js is told
        to skip them (its ledger still notes the assignment, so it is never sent later either).
   Tests: tools/tests/test_ADMINPOST_fn.mjs
   ========================================================================== */
'use strict';
const crypto = require('crypto');
const PRIO = 10, BY = 'Auto: posted by an Owner/admin', KEEP = 'gc_lead_keep', NOEST = 'No estimator — open to all';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function clip(v, n){ v = s(v).replace(/\s+/g, ' '); return v.length > n ? v.slice(0, Math.max(0, n - 1)) + '…' : v; }
function bare(u){ return s(u).replace(/^https?:\/\//, ''); }
function JA(){ return require('./jobassign.js'); }
function SA(){ return require('./smsalert.js'); }
function RT(){ return require('./route.js'); }

const _D = {
  now: () => Date.now(),
  gcKvCas: (k, f) => gcKvCas(k, f),   /* gc_kv itself — the CRM's table, where the pages read gc_lead_keep */
  people: () => SA()._D.people(),
  tier: email => require('./exec.js').tierFor(email),
  crm: async () => require('../portal.js')._core.kvRead(['leads', 'projects']),
  post: msg => JA()._D.post(msg),
  /* one line on the bid job's 🗂 Activity log (the row is saved again; the save that stamped it is already done) */
  logJob: async (id, line) => { const SP = require('../subportal.js')._hub, r = await SP.getRow('jobs', id); if (!r || !r.data) return false;
    const job = Object.assign({}, r.data); job.log = arr(job.log).concat([line]).slice(-300); job.updatedAt = new Date(_D.now()).toISOString();
    await SP.upsertRows([SP.rowFor('jobs', job)], 'admin-post'); return true; },
  quiet: (e, ms) => JA()._D.quiet(e, ms),
  textsOn: () => JA()._D.textsOn(),
  text: (e, body, link) => JA()._D.text(e, body, link),
  target: async () => { const R = RT(); return R.targetOf('admin_post', await R.settings()); },
  once: k => RT().once(k),
  start: id => require('./autotakeoff.js').startNow(null, { id })
};

/* gc_kv (the CRM's own table): read → change → write only if nobody wrote in between (compare-and-set on updated_at), retried.
   change(value) → the new value, or undefined (nothing to write) */
async function gcKvCas(key, change){
  const L = require('../bid-inbox.js')._lib, enc = encodeURIComponent(key);
  for (let i = 0; i < 6; i++) {
    const r = await L.sb('gc_kv?select=value,updated_at&key=eq.' + enc); if (!r.ok) throw new Error('gc_kv read ' + r.status);
    const rows = await r.json().catch(() => []), row = Array.isArray(rows) && rows[0];
    const cur = row ? obj(row.value) : null, next = change(cur ? JSON.parse(JSON.stringify(cur)) : null);
    if (next === undefined) return { ok: true, unchanged: true };
    const now = new Date().toISOString();
    if (row) { const w = await L.sb('gc_kv?key=eq.' + enc + '&updated_at=eq.' + encodeURIComponent(s(row.updated_at)), { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ value: next, updated_at: now }) });
      if (w.ok) { const got = await w.json().catch(() => []); if (Array.isArray(got) && got.length === 1) return { ok: true, value: next }; } }
    else { const w = await L.sb('gc_kv', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ key, value: next, updated_at: now }) }); if (w.ok) return { ok: true, value: next }; }
    await new Promise(res => setTimeout(res, 120 + 150 * i));
  }
  throw new Error('gc_kv busy');
}

/* ── on the portal? (live: not archived, not a draft, not an automatic copy nobody opened) ── */
function onPortal(j){
  if (!j || typeof j !== 'object') return false;
  if (/^(archived|deleted)$/i.test(s(j.status)) || s(j.archivedAt) || j.deleted === true) return false;
  if (j.draft === true || low(j.status) === 'draft') return false;
  try { if (require('./bid-portal.js').autoOpened(j)) return false; } catch (e) {}
  return true;
}

/* ── is this person an Owner / admin / executive (by role)? → { email, name, exec, title } or null ──
   hint: what the caller already knows from the same sign-in check ({ admin, exec } — bid-hub's staffAuth; never the bid site's
   "isAdmin", which every GrayCo person has there) */
async function posterOf(who, hint){
  const e = low(who && who.email); if (!e) return null;
  let t = null; try { t = await _D.tier(e); } catch (er) { t = null; }
  let admin = !!(t && t.admin && t.active !== false), exec = !!(t && t.exec), title = s(t && t.title);
  if (hint && hint.exec === true) { admin = true; exec = true; }
  if (!admin && hint && hint.admin === true) admin = true;
  if (!admin) { try { if (require('./staff-role.js').ownerEmails().indexOf(e) > -1) admin = true; } catch (er) {} }
  if (!admin) {
    let pp = {}; try { pp = await _D.people(); } catch (er) { pp = {}; }
    const u = arr(pp.users).find(x => x && low(x.email) === e && x.active !== false);
    const g = arr(pp.staff).find(x => x && low(x.email) === e);
    if (g && g.active === false) return null;
    if (u || g) { let r = {}; try { r = require('./bidform.js').rolesOf(s(g && g.role), u || {}); } catch (er) { r = {}; }
      if (r.admin || r.exec) { admin = true; exec = !r.admin && !!r.exec; } }
  }
  if (!admin) return null;
  return { email: e, name: s(who && who.name), exec, title: exec ? (title || 'Executive') : 'Owner' };
}

/* ── stamp(old, job, poster, at) — the job goes on the portal now (it was not before) and an Owner / admin did it → job.adminPost,
   job.priority (only when the record has one) → the stamp's time ('' = not this rule). Mutates job. ── */
function stamp(old, job, poster, at){
  if (!poster || !job || onPortal(old) || !onPortal(job)) return '';
  at = s(at) || new Date(_D.now()).toISOString();
  job.adminPost = { at, by: BY, prio: PRIO, tier: poster.exec ? 'executive' : 'owner', who: poster.email };
  if ('priority' in job) job.priority = PRIO;
  job.log = arr(job.log).concat([{ at, by: BY, what: '⭐ Priority ' + PRIO + ' — put on the bid portal by ' + (poster.exec ? 'an Executive' : 'an Owner / admin') }]).slice(-300);
  return at;
}
/* a page that saves the job it loaded never drops the stamp */
function keep(old, rec){ if (old && old.adminPost && rec && !rec.adminPost) rec.adminPost = old.adminPost; }

/* ── the lead's priority → 10, through the pages' person-set record (gc_kv gc_lead_keep, patch LEADKEEP) ── */
function leadKeys(id){ id = s(id); if (!id) return []; const out = ['id:' + id]; if (/^LI-/.test(id)) out.push('id:LEADIN-' + id.slice(3), 'ib:' + id); return out; }
async function leadPrio(leadId, at){
  const ks = leadKeys(leadId); if (!ks.length) return { ok: false, why: 'no CRM lead on the job' };
  let did = false;
  await _D.gcKvCas(KEEP, v => {
    const st = obj(v); st.recs = arr(st.recs); did = false;
    let r = st.recs.find(x => x && arr(x.k).some(k => ks.indexOf(k) > -1));
    if (!r) { r = { k: ks.slice(), f: {} }; st.recs.push(r); }
    r.k = arr(r.k); ks.forEach(k => { if (r.k.indexOf(k) < 0) r.k.push(k); });
    r.f = obj(r.f); const o = obj(r.f.prio);
    if (s(o.at) && (Date.parse(o.at) || 0) >= (Date.parse(at) || 0)) return undefined;   /* a person's newer priority stays */
    r.f.prio = { v: PRIO, at, by: BY }; did = true;
    if (st.recs.length > 4000) st.recs = st.recs.slice(-4000);
    st.updatedAt = at;
    return st;
  });
  return { ok: did, why: did ? '' : 'a newer priority is already set' };
}

/* ── who hears: the job's estimator only (none on the bid job, the lead or the CRM job → nobody) — never the poster ── */
async function estimatorOf(job, ix, opts){
  let e = ''; try { e = s((await JA().bidChanges(null, job, ix, opts || {})).est); } catch (er) { e = ''; }
  if (e) return e;
  if (!s(job.crmLeadId) && !s(job.crmProjectId)) return '';
  let d = {}; try { d = obj(await _D.crm()); } catch (er) { d = {}; }
  const W = JA().who, lid = s(job.crmLeadId), lid2 = /^LI-/.test(lid) ? 'LEADIN-' + lid.slice(3) : lid;
  const l = lid ? arr(d.leads).find(x => x && (s(x.id) === lid || s(x.id) === lid2)) : null;
  if (l) { e = W(ix, l.estimatorEmail) || W(ix, l.estimator); if (e) return e; }
  const p = s(job.crmProjectId) ? arr(d.projects).find(x => x && s(x.id) === s(job.crmProjectId)) : null;
  if (p) e = W(ix, p.estimatorEmail) || W(ix, p.estimator);
  return e || '';
}
/* ── words ── */
const ROLE = { est: 'Estimator', pm: 'Project Manager' };
function noticeText(it){
  return '📢 ' + it.title + ' put “' + clip(it.job || 'a job', 120) + '” on the bid portal — priority ' + PRIO + ' · ' + (it.due ? 'bid due ' + it.due : 'no bid due date yet')
    + (it.roles.length ? ' · you are the ' + it.roles.map(r => ROLE[r]).join(' and ') : '') + '. Open: ' + it.link;
}
function textBody(it){
  const head = 'GrayCo: 📢 ' + it.title + ' put ', tail = ' on the bid portal — priority ' + PRIO + (it.due ? ' · bid due ' + it.due : '') + (it.roles.length ? ' · you are the ' + it.roles.map(r => ROLE[r]).join(' and ') : '') + ' — open: ' + bare(it.link);
  return head + clip(it.job || 'a job', Math.max(20, Math.min(90, 300 - head.length - tail.length))) + tail;
}

/* ── after(old, job, poster, opts) — after the save: the lead's priority, the estimator's notice / text.
   → { lead, to: [emails], told, texted, skip: { email: true } (for jobassign.bidJob opts.skip), list } ── */
async function after(old, job, poster, opts){
  opts = opts || {}; job = obj(job); const ap = obj(job.adminPost), out = { told: 0, texted: 0, to: [], skip: {}, list: [] };
  if (!poster || !s(ap.at) || !s(job.id)) return out;
  try { out.lead = s(job.crmLeadId) ? await leadPrio(job.crmLeadId, ap.at) : { ok: false, why: 'no CRM lead on the job' }; } catch (e) { out.lead = { ok: false, why: s(e && e.message) }; }
  if (out.lead && out.lead.ok) { try { out.takeoff = await _D.start(s(job.crmLeadId)); } catch (e) { out.takeoff = { error: s(e && e.message) }; } }   /* patch GCINVITE: priority 10 → its plans are read now */
  const ix = opts.ix || await JA().index(), me = low(poster.email);
  const est = await estimatorOf(job, ix, opts);
  if (!est) {   /* owner 12/10: no estimator → nobody is told; the job is open to all (the priority 10 above still stands) */
    out.noEstimator = true;
    try { out.logged = await _D.logJob(s(job.id), { at: ap.at, by: BY, what: NOEST }); } catch (e) { out.logged = false; }
    return out;
  }
  let list = [est];
  list = list.map(low).filter((e, i, a) => e && e !== me && a.indexOf(e) === i && ix.byEmail[e]);   /* active GrayCo staff only; never the poster */
  out.to = list; if (!list.length) return out;
  /* the same save made them the estimator / PM → one combined notice (jobassign skips them) */
  let ch = {}; try { ch = await JA().bidChanges(old && typeof old === 'object' ? old : null, job, ix, opts); } catch (e) { ch = {}; }
  const due = s(job.ourDue) ? JA().fmtDue(job.ourDue, job.ourDueTime) : JA().fmtDue(job.bidDueDate, job.bidDueTime);
  let link = 'https://bids.grayco-cs.com/?open=' + encodeURIComponent(s(job.id)); try { link = require('../subportal.js')._hub.PORTAL_ORIGIN + '/?open=' + encodeURIComponent(s(job.id)); } catch (e) {}
  let target = 'estimator'; try { target = (await _D.target()) || 'estimator'; } catch (e) {}
  const t = _D.now();
  for (const e of list) {
    const roles = ['est', 'pm'].filter(r => low(ch[r]) === e), name = ix.byEmail[e].name, uid = s(ix.uid[e]);
    const it = { title: poster.title, job: s(job.title), due, link, roles };
    const rec = { email: e, roles };
    const msg = { id: 'M_APOST_' + crypto.createHash('sha256').update(s(job.id) + '|' + ap.at + '|' + e).digest('hex').slice(0, 14),
      pid: s(job.crmProjectId) || s(job.crmLeadId) || ('bidjob:' + s(job.id)), authorId: 'admin-post', authorName: 'Bid portal', text: '@' + name + ' ' + noticeText(it), tags: [uid || e],
      mentions: [{ id: uid, e, n: name }], notify: [{ id: uid, e, n: name, why: 'mention' }], at: new Date(t).toISOString(), source: 'admin-post', link, bidJobId: s(job.id), priority: PRIO };
    if (opts.group) { try { await opts.group(e, { n: s(job.title), j: s(job.id), id: s(job.crmLeadId), due, roles }); rec.notice = true; } catch (er) { rec.notice = false; }   /* patch BPREADY: posted by itself → one grouped notice (bidready.js tellAuto), not one per job, and no text */
      if (rec.notice) { out.told++; out.skip[e] = 'texted'; rec.text = 'in the grouped notice'; out.list.push(rec); continue; } }
    try { rec.notice = await _D.post(msg); } catch (er) { rec.notice = false; }
    if (rec.notice) { out.told++; out.skip[e] = true; }
    /* PMTEXTONLY (owner 12/18): a PM / APM / estimator (by position) gets no lead text but his assignment text — the 🔔 notice above only;
       made the estimator / PM in the same save → jobassign.js sends the one assignment text ("<first> (Admin) assigned you a lead: …") */
    let team = false; try { const SA = require('./smsalert.js'), pp = await SA._D.people(); try { await SA.loadOwners(pp); } catch (er) {} team = require('./pmtextonly.js').isTeam(pp, SA.ownerEmails(), e); } catch (er) { team = false; }
    if (team) rec.text = 'in the CRM only — a PM / estimator is texted only for his assignment (owner 12/18)';
    else if (target === 'crm') rec.text = 'in the CRM only (⚙ 🔔 Who gets alerts)';
    else if (!(await _D.textsOn())) rec.text = 'staff texts are off';
    else if (await _D.quiet(e, t)) rec.text = 'outside work hours — the 🔔 notice only';
    else if (!(await _D.once('adminpost|' + s(job.id) + '|' + ap.at + '|' + e))) rec.text = 'already texted';
    else { let r = null; try { r = await _D.text(e, textBody(it), link); } catch (er) { r = { sent: 0, why: s(er && er.message) }; } rec.text = r && r.sent ? 'sent' : (r && r.why) || 'not sent'; if (r && r.sent) { out.texted++; if (out.skip[e]) out.skip[e] = 'texted'; } }   /* patch ASSIGNTEXT: texted here → no second (new-lead) text */
    out.list.push(rec);
  }
  return out;
}

module.exports = { PRIO, BY, KEEP, NOEST, gcKvCas, onPortal, posterOf, stamp, keep, leadKeys, leadPrio, estimatorOf, noticeText, textBody, after, _D };
