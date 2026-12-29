/* ── _lib/bidask.js — BIDASK part 2 (owner 12/28): "this isn't an approval and it shouldn't go to the PM assigned … these are questions and
   requests, those go to estimators." ─────────────────────────────────────────────────────────────────────────────────────────────────
   What a sub or supplier ASKS on a bid (a plan / info request, a question, a message, more material on a job they were not awarded) is not
   an approval. It goes to the ESTIMATOR on that bid, by role:
     1. the job's (else the lead's) assigned estimator   2. nobody assigned → everybody with the Estimator role   3. nobody has it → the admins.
   One To-Do per question ("Question from <sub> - <bid>"), closed by itself when it is answered. A sub who was AWARDED the job is working on
   it: their messages and material requests stay with the job's PM (owner 12/16), as before.
   sync(): the open ones that were made for somebody else (or before this rule, or before the estimator changed) move to the right person; a
   question with no To-Do gets one; an answered one is closed. Nothing is ever deleted, nothing is sent. */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v : []; }
const okEmail = e => /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(s(e));
const FAM = /^(planreq_|sf_(question|message|matreq)_)/;
const GONE = /^(closed|deleted|archived|awarded|cancel+ed|lost)$/i;
const NEEDS = { plans: 'Plans', specs: 'Specs', sitewalk: 'Site walk / access', other: 'Other' };
const HOW = 'Answer: 🏗 Bid portal → 📂 Manage → 💬 Q&A. It clears itself when it is answered.';

function idOf(kind, id){ return (kind === 'planreq' ? 'planreq_' : 'sf_' + kind + '_') + s(id); }
function label(company, title){ return 'Question from ' + (s(company) || 'a sub') + ' - ' + (s(title) || 'a bid job').slice(0, 90); }
function words(kind, d){
  const q = s(d.note || d.body || d.reason).replace(/\s+/g, ' ').slice(0, 300);
  const head = kind === 'planreq' ? 'Needs: ' + (arr(d.needs).length ? arr(d.needs) : ['plans']).map(k => NEEDS[k] || k).join(', ') : kind === 'matreq' ? 'Asks for material: ' + [s(d.qty), s(d.unit), s(d.item)].filter(Boolean).join(' ') : '';
  return [head, q ? '“' + q + '”' : ''].filter(Boolean).join(' — ');
}
function whoFields(contacts){ return { assignees: contacts.map(c => c.email), assignee: contacts.map(c => c.name).join(', '), personal: contacts.length === 1, shared: contacts.length > 1 }; }
/* the To-Do. o = { kind, id, job, company, userId, data, contacts, at, pid, msgId } */
function task(o){
  const at = s(o.at) || new Date().toISOString();
  return Object.assign({ id: idOf(o.kind, o.id), kind: 'bidask', askKind: o.kind, askId: s(o.id), askUser: s(o.userId), company: s(o.company), text: s(o.data.note || o.data.body || o.data.reason).slice(0, 2000),
    label: label(o.company, o.job.title), note: [words(o.kind, o.data), HOW].filter(Boolean).join(' · '), pid: s(o.job.crmProjectId), msgPid: s(o.pid), msgId: s(o.msgId), bidJobId: s(o.job.id),
    planReqId: o.kind === 'planreq' ? s(o.id) : undefined, prio: 'high', due: at.slice(0, 10), addedBy: 'Bid site', addedAt: at, updatedAt: at, done: false }, whoFields(o.contacts));
}
function key(t){ return [s(t.kind), s(t.label), arr(t.assignees).map(low).sort().join()].join('|'); }

/* D = { subPlanContact(job), people() → { ests: [{email,name}], admins: [email] }, crmUsers(), listRows, eq, kvListUpd, kvRead, prOpen, officeEmail } */
function make(D){
  let AT = 0;
  async function contacts(job, memo){
    memo = memo || {};
    const users = memo.users || (memo.users = arr(await D.crmUsers().catch(() => [])).filter(u => u && u.active !== false));
    const mk = (email, name, role) => { email = low(email); const u = users.find(x => low(x.email) === email); return { email, name: (s(name) || s(u && u.name) || email.split('@')[0]).replace(/\s+/g, ' '), roles: [role], crmId: s(u && u.id) }; };
    let c = null; try { c = await D.subPlanContact(job || {}); } catch (e) { c = null; }
    if (c && c.role !== 'office' && okEmail(c.email)) return [mk(c.email, c.name, 'Estimator')];
    const p = memo.people || (memo.people = await D.people().catch(() => ({ ests: [], admins: [] })));
    const ests = arr(p.ests).filter(x => okEmail(x.email)); if (ests.length) return ests.map(x => mk(x.email, x.name, 'Every estimator'));
    const ad = arr(p.admins).filter(okEmail); if (ad.length) return ad.map(e => mk(e, '', 'Admin'));
    return okEmail(D.officeEmail()) ? [{ email: low(D.officeEmail()), name: 'Office', roles: ['Office'], crmId: '' }] : [];
  }
  async function awarded(userId, jobId){
    try { return (await D.listRows([D.eq('collection', 'bids'), D.eq('job_id', s(jobId))])).some(r => r && r.data && r.data.accepted === true && s(r.data.userId || r.user_id) === s(userId)); } catch (e) { return false; }
  }
  async function add(o){
    const t = task(o), has = l => l.some(x => x && s(x.id) === t.id); let id = t.id;
    try { const r = await D.kvListUpd('gc_office_tasks', l => {
      /* a second message from the same sub on the same bid while the first still waits: one row, with the newest words */
      const same = o.kind === 'message' ? l.find(x => x && !x.done && x.askKind === 'message' && s(x.askUser) === t.askUser && s(x.bidJobId) === t.bidJobId) : null;
      if (same) { if (s(same.askId) === t.askId) return null; id = s(same.id);
        Object.assign(same, { askId: t.askId, text: (s(same.text) + '\n' + t.text).slice(-2000), note: t.note, msgId: t.msgId, msgPid: t.msgPid, updatedAt: t.updatedAt }, whoFields(o.contacts)); return { list: l, check: l2 => l2.some(x => x && s(x.id) === id && s(x.askId) === t.askId) }; }
      return has(l) ? null : { list: l.concat([t]), check: has };
    }); return r && r.ok ? id : ''; } catch (e) { return ''; }
  }
  async function done(match, by, why){
    const at = new Date().toISOString();
    try { return await D.kvListUpd('gc_office_tasks', l => { let ch = false; l.forEach(t => { if (t && !t.done && match(t)) { Object.assign(t, { done: true, doneAt: at, doneBy: s(by) || 'Bid site', doneWhy: s(why) || 'answered', updatedAt: at }); ch = true; } }); return ch ? { list: l, check: l2 => l2.every(t => !t || t.done || !match(t)) } : null; }); } catch (e) { return { ok: false }; }
  }
  /* GrayCo wrote to that sub on that bid job → their waiting message is answered */
  function replied(userId, jobId, by){ return done(t => t.askKind === 'message' && s(t.askUser) === s(userId) && s(t.bidJobId) === s(jobId), by, 'answered'); }

  async function sync(force){
    if (!force && Date.now() - AT < 300e3) return 0;
    AT = Date.now();
    const rd = c => D.listRows([D.eq('collection', c)]);
    const [jobs, qs, prs, mrs] = await Promise.all([rd('jobs'), rd('questions'), rd('planreqs'), rd('matreqs')]);
    const J = {}; jobs.forEach(r => { if (r && r.data) J[s(r.id || r.data.id)] = r.data; });
    const asks = {}, put = (kind, d, open, x) => { if (d && s(d.id)) asks[idOf(kind, d.id)] = Object.assign({ kind, d, open }, x); };
    qs.forEach(r => { const d = r.data || {}; put('question', d, !s(d.answer), { company: s(d.userCompany) || s(d.userName), userId: d.userId }); });
    prs.forEach(r => { const d = r.data || {}; put('planreq', d, !!D.prOpen(d), { company: s(d.company) || s(d.name), userId: d.userId }); });
    mrs.forEach(r => { const d = r.data || {}; if (!d.awarded) put('matreq', d, d.status === 'pending', { company: s(d.userCompany) || s(d.userName), userId: d.userId }); });
    const tasks = arr((await D.kvRead(['gc_office_tasks'])).gc_office_tasks), by = {}; tasks.forEach(t => { if (t && FAM.test(s(t.id))) by[s(t.id)] = t; });
    const memo = {}, CJ = {}, who = async j => CJ[s(j.id)] || (CJ[s(j.id)] = await contacts(j, memo));
    const set = {}, close = {}, make1 = [], old = Date.now() - 60 * 864e5;
    for (const id of Object.keys(asks)) {
      const a = asks[id], t = by[id], j = J[s(a.d.jobId)];
      if (!a.open) { if (t && !t.done) close[id] = 1; continue; }
      if (!j || (t && t.done)) continue;   /* a job that is not on the bid site (a request from the sub portal), or somebody ticked it off: as it is */
      if (!t && (GONE.test(s(j.status)) || !(Date.parse(a.d.at) > old))) continue;
      const c = await who(j); if (!c.length) continue;
      const n = task({ kind: a.kind, id: a.d.id, job: j, company: a.company, userId: a.userId, data: a.d, contacts: c, at: a.d.at });
      if (!t) make1.push(n);
      else if (key(t) !== key(n)) { set[id] = {}; ['kind', 'askKind', 'askId', 'askUser', 'company', 'text', 'label', 'note', 'bidJobId', 'assignees', 'assignee', 'personal', 'shared'].forEach(k => { set[id][k] = n[k]; }); }
    }
    for (const t of tasks) if (t && !t.done && t.askKind === 'message' && J[s(t.bidJobId)]) { const c = await who(J[s(t.bidJobId)]), w = whoFields(c); if (c.length && w.assignees.slice().sort().join() !== arr(t.assignees).map(low).sort().join()) set[s(t.id)] = w; }
    const n = Object.keys(set).length + Object.keys(close).length + make1.length; if (!n) return 0;
    const at = new Date().toISOString();
    await D.kvListUpd('gc_office_tasks', l => {
      const have = {}; l.forEach(t => { if (!t) return; const id = s(t.id); have[id] = 1; if (t.done) return;
        if (set[id]) Object.assign(t, set[id], { updatedAt: at }); if (close[id]) Object.assign(t, { done: true, doneAt: at, doneBy: 'Bid site', doneWhy: 'answered', updatedAt: at }); });
      return { list: l.concat(make1.filter(t => !have[t.id])), check: l2 => make1.every(t => l2.some(x => x && s(x.id) === t.id)) };
    });
    return n;
  }
  return { contacts, awarded, add, done, replied, sync, reset(){ AT = 0; } };
}
module.exports = { make, task, label, words, idOf, FAM };
