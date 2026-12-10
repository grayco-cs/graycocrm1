/* ============================================================================
   GrayCo — ONLY PRIORITY 10 LEADS GO ON THE BID PORTAL (patch PRIO10).   netlify/functions/_lib/prio10.js

   Owner 12/10: "only priority 10 jobs go on the portal" — asked, he chose BOTH meanings:

   A. THE GATE — a lead whose priority is below 10 (or not set) is never put ON the bid portal:
        bid-hub.js op postjob (📢 Put on bid portal, 📢 Put selected on bid portal, 📢 Ready to post — all the same op) answers 409
        "Only priority 10 leads go on the bid portal — set it to 10 first".
      · an Owner / admin / executive (by ROLE — _lib/adminpost.js posterOf, the same check) may post any lead: ADMINPOST makes
        that post priority 10 itself;
      · a job ALREADY on the portal stays there and can still be edited / saved (the gate is only for putting it on);
      · a post for a CRM job (pid) or a bid site job with no lead is not a lead post — unchanged.
      The lead's priority lives in two places — the lead (priority 1–10, prioritySetAt, prioritySetBy) and the pages' person-set
      record (gc_kv gc_lead_keep, f.prio = { v, at, by }, patch LEADKEEP). Both are read; the newest time wins.

   B. AUTOMATIC — a PERSON sets a lead to priority 10 (the Leads page's 1–10, its only setter: setPriority) → the page calls
      bid-hub op "prio10" once → the lead goes on the bid portal through the SAME postjob (its plans copied, 🔒 private) when it is
      not on it already, not archived / Lost / Won, and no person ever took its bid job off. Never: a sub invite or e-mail (invites
      stay manual), a customer, a re-post of a job a person took off (job.personOff, set by bid-hub unpost / archive).
      The lead's history gets "Auto: priority 10 → posted on bid portal" (the page writes it: the pages own the lead list).
      Told: the job's ESTIMATOR only — the same 🔔 notice ADMINPOST sends ("📢 … on the bid portal — priority 10") + a text in
      work hours (staffquiet.js), once per person, never the person who set the priority. Nobody is the estimator → nobody is told
      (owner 12/10: "if there's no estimator then it's free for all to estimate, don't notify the team") and the lead's history
      gets "No estimator — open to all".
   Tests: tools/tests/test_PRIO10_fn.mjs
   ========================================================================== */
'use strict';
const crypto = require('crypto');
const PRIO = 10, KEEP = 'gc_lead_keep';
const MSG = 'Only priority 10 leads go on the bid portal — set it to 10 first';
const LOG_POSTED = 'Auto: priority 10 → posted on bid portal', LOG_OPEN = 'No estimator — open to all';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function tms(v){ const t = Date.parse(s(v)); return isFinite(t) ? t : 0; }
function clip(v, n){ v = s(v).replace(/\s+/g, ' '); return v.length > n ? v.slice(0, Math.max(0, n - 1)) + '…' : v; }
function bare(u){ return s(u).replace(/^https?:\/\//, ''); }
function AP(){ return require('./adminpost.js'); }
function JA(){ return require('./jobassign.js'); }
function RT(){ return require('./route.js'); }

const _D = {
  now: () => Date.now(),
  kv: keys => require('../portal.js')._core.kvRead(keys),   /* gc_kv: the CRM's leads + the pages' person-set record */
  gcKvCas: (k, f) => AP().gcKvCas(k, f),
  post: msg => JA()._D.post(msg),
  quiet: (e, ms) => JA()._D.quiet(e, ms),
  textsOn: () => JA()._D.textsOn(),
  text: (e, body, link) => JA()._D.text(e, body, link),
  target: async () => { const R = RT(); return R.targetOf('admin_post', await R.settings()); },
  once: k => RT().once(k)
};

/* ── priority ── */
function prioN(v){ const n = +v; return n >= 1 && n <= 10 && Math.round(n) === n ? n : 0; }
/* the identity keys the pages use for a lead (patch LEADKEEP keys(): ids, merged ids, the inbox item) */
function keysOf(l, id){
  const out = []; l = l || {}; id = s(id) || s(l.id);
  if (id) { out.push('id:' + id); if (/^LI-/.test(id)) out.push('id:LEADIN-' + id.slice(3), 'ib:' + id); if (/^LEADIN-/.test(id)) out.push('ib:LI-' + id.slice(7)); }
  arr(l.mergedFrom).forEach(x => { if (s(x)) out.push('id:' + s(x)); });
  if (s(l.inboxId)) out.push('ib:' + s(l.inboxId), 'id:LEADIN-' + s(l.inboxId).replace(/^LI-/, ''));
  if (s(l.inboxLinked)) out.push('ib:' + s(l.inboxLinked));
  return out.filter((k, i, a) => a.indexOf(k) === i);
}
function keepRec(db, ks){
  const recs = arr(obj(db).recs);
  for (const pre of ['id:', 'ib:']) for (const k of ks) if (k.indexOf(pre) === 0) { const r = recs.find(x => x && arr(x.k).indexOf(k) > -1); if (r) return r; }
  return null;
}
/* the lead's priority → { v, at, by, from } — the newest time wins (the lead's own stamp, or the person-set record) */
function prioOf(l, db, id){
  l = l || {}; const own = prioN(l.priority) ? { v: prioN(l.priority), at: s(l.prioritySetAt), by: s(l.prioritySetBy), from: 'lead' } : null;
  const r = keepRec(db, keysOf(l, id)), x = r && obj(r.f).prio, kp = x && prioN(x.v) ? { v: prioN(x.v), at: s(x.at), by: s(x.by), from: 'keep' } : null;
  if (own && kp) return tms(kp.at) > tms(own.at) ? kp : own;
  return own || kp || { v: 0, at: '', by: '', from: '' };
}
function findLead(leads, id){
  id = s(id); if (!id) return null; const L = arr(leads).filter(l => l && !l.deleted && !l._deleted);
  const alt = /^LI-/.test(id) ? 'LEADIN-' + id.slice(3) : /^LEADIN-/.test(id) ? 'LI-' + id.slice(7) : '';
  return L.find(l => s(l.id) === id) || (alt && L.find(l => s(l.id) === alt)) || L.find(l => s(l.inboxId) === id || (alt && s(l.inboxId) === alt)) || L.find(l => arr(l.mergedFrom).map(s).indexOf(id) > -1) || null;
}
async function leadNow(id){
  const d = obj(await _D.kv(['leads', KEEP])), l = findLead(d.leads, id);
  return { lead: l, prio: prioOf(l, d[KEEP], id), db: d[KEEP] };
}
/* closed: archived, Lost, Won (or not bidding / converted to a job), deleted / merged */
const SHUT = /^(won|lost|dead|deleted|declined|not\s*bidding|no\s*bid|archived|cancell?ed|closed|converted)$/i;
function closed(l){
  if (!l) return false;
  if (l.deleted || l._deleted || s(l.mergedInto) || l.archived === true || s(l.archivedAt) || l.converted || l.notBidding || l.noBid) return true;
  return [l.stage, l.status, l.inboxState, l.bidStatus].some(v => SHUT.test(s(v))) || /\b(won|lost)\b/i.test(s(l.stage));
}

/* ── A. the gate ── who: bid-hub's whoIs; ref = { leadId, pid, job (the bid job before this post, or null), inboxItem }
   → null (may post) or { code: 409, error: MSG, prio10: { priority } } ── */
async function gate(who, ref){
  ref = ref || {}; const leadId = s(ref.leadId) || s(ref.inboxItem);
  if (!leadId || s(ref.pid)) return null;                 /* not a lead post */
  if (AP().onPortal(ref.job)) return null;                 /* already on the portal: it stays, edits are fine */
  let p = null; try { p = await AP().posterOf(who, { admin: who && who.admin === true, exec: who && who.exec === true }); } catch (e) { p = null; }
  if (p) return null;                                      /* an Owner / admin / executive: ADMINPOST makes it 10 */
  let n; try { n = await leadNow(leadId); } catch (e) { return { code: 503, error: 'The lead\'s priority could not be read — try again.' }; }
  if (n.prio.v >= PRIO) return null;
  return { code: 409, error: MSG, prio10: { priority: n.prio.v || 0 } };
}

/* ── B. the automatic post ── */
/* a bid job a PERSON took off the portal (unpost / delete — bid-hub stamps job.personOff; older ones: archived "taken off" by an e-mail) */
function personOff(j){
  if (!j) return false; if (j.personOff && s(j.personOff.by)) return true;
  return /^(archived|deleted)$/i.test(s(j.status)) && /@/.test(s(j.archivedBy)) && s(j.archivedReason) !== 'auto';
}
/* the post body: the lead's own details, the CRM's way (bsfill fill), its plan files and links; 🔒 private (invites stay manual) */
function bodyOf(l, data){
  const B = require('./bsfill.js'), c = { kind: 'lead', id: s(l.id), rec: l };
  let F = {}; try { F = B.fill(c, data); } catch (e) { F = {}; }
  let PP = null; try { PP = require('./planpick.js'); } catch (e) { PP = null; }
  const files = arr(B.filesOf(c, data)).filter(f => !(PP ? PP.isStaffOnly(f) : (f.vis === 'staff' || low(f.category) === 'bidform')))
    .map(f => ({ ref: f.ref, name: f.name, type: f.type, size: f.size, category: f.category || 'Plans' }));
  const pm = obj(F.pm);
  return { title: s(F.title || l.name || l.title || 'Bid job').slice(0, 200), address: s(F.address).slice(0, 240), visibility: 'private',
    due: s(F.bidDueDate), dueTime: s(F.bidDueTime), ourDue: s(F.ourDue), ourDueTime: s(F.ourDueTime), scope: s(F.scope).slice(0, 20000), specs: s(F.specifications).slice(0, 20000),
    trades: arr(F.tradesSuggested).slice(0, 20), leadId: s(l.id), pmName: s(pm.name), pmEmail: low(pm.email), files, links: arr(B.linksOf(c, data)) };
}

/* op prio10 { leadId, at } — the person who just set it. deps = { jobs(): every bid job, postjob(who, body) }
   → { ok, posted, why, jobId, visibility, files, notCopied, told, noEstimator, log: [history lines] } */
async function auto(who, b, deps){
  b = obj(b); const leadId = s(b.leadId).slice(0, 120);
  if (!leadId) return { code: 400, error: 'Which lead?' };
  if (!who || !(who.admin || who.estimator || who.exec)) return { code: 403, error: 'Only an admin or an estimator sets a lead\'s priority.' };
  const now = _D.now(), nowIso = new Date(now).toISOString();
  let at = s(b.at); if (!tms(at) || Math.abs(tms(at) - now) > 10 * 60e3) at = nowIso;   /* the person's own click time (else now) */
  const by = s(who.name) || low(who.email);
  /* the person's 10 goes into the pages' person-set record now (the same value the page keeps — newest time wins), so the gate
     and every page read it at once, whatever the lead list's cloud copy says yet */
  let n = await leadNow(leadId);
  const ks = keysOf(n.lead, leadId);
  await _D.gcKvCas(KEEP, v => {
    const st = obj(v); st.recs = arr(st.recs);
    let r = keepRec(st, ks); if (!r) { r = { k: [], f: {} }; st.recs.push(r); }
    r.k = arr(r.k); ks.forEach(k => { if (k.indexOf('id:') === 0 && r.k.indexOf(k) < 0) r.k.push(k); });
    r.f = obj(r.f); const o = obj(r.f.prio);
    if (s(o.at) && tms(o.at) >= tms(at)) return undefined;
    r.f.prio = { v: PRIO, at, by }; st.updatedAt = nowIso; if (st.recs.length > 4000) st.recs = st.recs.slice(-4000);
    return st;
  });
  n = await leadNow(leadId);
  if (n.prio.v !== PRIO) return { ok: true, posted: false, why: 'the lead\'s priority is ' + (n.prio.v || 'not set') + ' now' };
  if (/^auto/i.test(n.prio.by)) return { ok: true, posted: false, why: 'not set by a person' };
  const l = n.lead; if (!l) return { ok: true, posted: false, why: 'the lead is not in the CRM\'s cloud copy yet' };
  if (closed(l)) return { ok: true, posted: false, why: 'the lead is archived, Lost or Won' };
  const ids = [s(l.id)].concat(keysOf(l).filter(k => k.indexOf('id:') === 0).map(k => k.slice(3)));
  const linked = arr(await deps.jobs()).filter(j => j && ids.indexOf(s(j.crmLeadId)) > -1);
  if (linked.some(j => AP().onPortal(j))) return { ok: true, posted: false, why: 'already on the bid portal' };
  if (linked.some(personOff)) return { ok: true, posted: false, why: 'a person took its bid job off the portal — never put back by itself' };
  let data = {}; try { data = obj(await _D.kv(['users', 'projects', 'projectDocs'])); } catch (e) { data = {}; }
  data.leads = [l];
  const body = Object.assign({ op: 'postjob', auto: 'prio10', autoAt: at, autoBy: by }, bodyOf(l, data));
  const r = await deps.postjob(who, body);
  if (r && r.code) return r;
  const out = { ok: true, posted: true, jobId: s(r && r.jobId), visibility: s(r && r.visibility) || 'private', files: (r && r.files) || 0, notCopied: arr(r && r.notCopied), told: 0, noEstimator: false, log: [LOG_POSTED] };
  const pr = obj(r && r.prio10);
  out.told = +pr.told || 0; out.noEstimator = !!pr.noEstimator; if (out.noEstimator) out.log.push(LOG_OPEN);
  return out;
}

/* postjob, auto path: the stamp on the bid job (job.prio10) — mutates job; '' when it is not going on now */
function stamp(old, job, who, at, setAt){
  if (!job || AP().onPortal(old) || !AP().onPortal(job)) return '';
  job.prio10 = { at, setAt: s(setAt) || at, by: low(who && who.email), name: s(who && who.name), auto: true };
  job.log = arr(job.log).concat([{ at, by: 'Auto: priority 10', what: '📢 ' + LOG_POSTED + ' (set by ' + (s(who && who.name) || low(who && who.email)) + ')' }]).slice(-300);
  return at;
}

/* ── the words: ADMINPOST's notice ("📢 … on the bid portal — priority 10"), for a priority a person set ── */
function noticeText(it){
  return '📢 “' + clip(it.job || 'a job', 120) + '” is on the bid portal — priority ' + PRIO + ' (set by ' + (it.by || 'a person') + ', posted automatically) · ' + (it.due ? 'bid due ' + it.due : 'no bid due date yet')
    + (it.roles.length ? ' · you are the ' + it.roles.map(r => ({ est: 'Estimator', pm: 'Project Manager' })[r]).join(' and ') : '') + '. Open: ' + it.link;
}
function textBody(it){
  const head = 'GrayCo: 📢 ', tail = ' is on the bid portal — priority ' + PRIO + (it.due ? ' · bid due ' + it.due : '') + ' — open: ' + bare(it.link);
  return head + clip(it.job || 'a job', Math.max(20, Math.min(90, 300 - head.length - tail.length))) + tail;
}

/* after(old, job, setter, opts) — the job's ESTIMATOR only (never the setter); none → nobody (open to all).
   → { told, texted, to, skip: { email: true } (jobassign opts.skip), noEstimator, list } */
async function after(old, job, setter, opts){
  opts = opts || {}; job = obj(job); const st = obj(job.prio10), out = { told: 0, texted: 0, to: [], skip: {}, noEstimator: false, list: [] };
  if (!s(st.at) || !s(job.id)) return out;
  const ix = opts.ix || await JA().index(), me = low(setter && setter.email);
  let est = ''; try { est = low(await AP().estimatorOf(job, ix, opts)); } catch (e) { est = ''; }
  if (!est) { out.noEstimator = true;                                      /* free for all to estimate — nobody told (as ADMINPOST r192) */
    try { out.logged = await AP()._D.logJob(s(job.id), { at: st.at, by: 'Auto: priority 10', what: LOG_OPEN }); } catch (e) { out.logged = false; }
    return out; }
  if (est === me || !ix.byEmail[est]) return out;                          /* never the person who set it; active GrayCo staff only */
  out.to = [est];
  let ch = {}; try { ch = await JA().bidChanges(old && typeof old === 'object' ? old : null, job, ix, opts); } catch (e) { ch = {}; }
  const due = s(job.ourDue) ? JA().fmtDue(job.ourDue, job.ourDueTime) : JA().fmtDue(job.bidDueDate, job.bidDueTime);
  let link = 'https://bids.grayco-cs.com/?open=' + encodeURIComponent(s(job.id)); try { link = require('../subportal.js')._hub.PORTAL_ORIGIN + '/?open=' + encodeURIComponent(s(job.id)); } catch (e) {}
  let target = 'estimator'; try { target = (await _D.target()) || 'estimator'; } catch (e) {}
  const t = _D.now(), e = est, roles = ['est', 'pm'].filter(r => low(ch[r]) === e), name = ix.byEmail[e].name, uid = s(ix.uid[e]);
  const it = { job: s(job.title), due, link, roles, by: s(st.name) || me };
  const rec = { email: e, roles };
  const msg = { id: 'M_P10_' + crypto.createHash('sha256').update(s(job.id) + '|' + st.at + '|' + e).digest('hex').slice(0, 14),
    pid: s(job.crmProjectId) || s(job.crmLeadId) || ('bidjob:' + s(job.id)), authorId: 'prio10-post', authorName: 'Bid portal', text: '@' + name + ' ' + noticeText(it), tags: [uid || e],
    mentions: [{ id: uid, e, n: name }], notify: [{ id: uid, e, n: name, why: 'mention' }], at: new Date(t).toISOString(), source: 'prio10-post', link, bidJobId: s(job.id), priority: PRIO };
  try { rec.notice = await _D.post(msg); } catch (er) { rec.notice = false; }
  if (rec.notice) { out.told++; out.skip[e] = true; }
  if (target === 'crm') rec.text = 'in the CRM only (⚙ 🔔 Who gets alerts)';
  else if (!(await _D.textsOn())) rec.text = 'staff texts are off';
  else if (await _D.quiet(e, t)) rec.text = 'outside work hours — the 🔔 notice only';
  else if (!(await _D.once('prio10|' + s(job.id) + '|' + e))) rec.text = 'already texted';
  else { let r = null; try { r = await _D.text(e, textBody(it), link); } catch (er) { r = { sent: 0, why: s(er && er.message) }; } rec.text = r && r.sent ? 'sent' : (r && r.why) || 'not sent'; if (r && r.sent) out.texted++; }
  out.list.push(rec);
  return out;
}

module.exports = { PRIO, MSG, LOG_POSTED, LOG_OPEN, prioN, keysOf, keepRec, prioOf, findLead, leadNow, closed, gate, personOff, bodyOf, auto, stamp, noticeText, textBody, after, _D };
