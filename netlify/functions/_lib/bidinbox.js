/* netlify/functions/_lib/bidinbox.js — patch BIDINBOX (owner 12/28): 💬 Messages at the top of the bid site's staff pages — everything subs and
   suppliers wrote on the bid jobs, answered in one place; and the project a message is about, next to it (bid site and CRM).
   GrayCo staff only (subportal.js checks the role first: DOORGUARD). Admins, the office and estimators: every bid job; a PM, an APM or a
   superintendent: the jobs that are theirs (view().jobs). Every answer is saved by the same code as before (d.saveCollection, d.planReqAct):
   the same numbers, approvals and notices — this file only adds: one person's answer never replaces a colleague's, one tap is one answer,
   and "No answer needed" (kept in its own row, collection 'bidinbox'; it can be brought back; nothing on the message changes).
     view(d, who)       → { all, jobs, off, crm }          (load key 'bidinbox', in the page's own load — no call of its own)
     act(d, who, body)  → op answer · message · planreq · off · on · job
   deps d: { getRow, listRows, eq, inList, upsertRows, saveCollection, planReqAct, everyJob(), onJob(job, email), contacts(job), crmData(), subOf(prof),
             gcReplies(pids, parties), plansOf(jobId), sheetsOf(jobId), sign(v), same(a, b), now(), putNew(row), putOver(col, id, token, data) } */
'use strict';
const C = require('../../../bidinbox-core.js');
const COL = 'bidinbox', NOW = 'bidinboxnow', crypto = require('crypto');
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x != null; }) : []; }
function okId(v){ return /^[A-Za-z0-9_.:|-]{1,160}$/.test(s(v)); }
function me(who){ return s(who.profile && who.profile.name) || s(who.name) || low(who.email); }
const NO_JOB = 'Only an admin, the office, an estimator or this job\'s own people answer here.';

/* is this bid job this person's? (the CRM job's PM / APM / estimator too) */
function theirs(d, who, job, crm){
  if (!job) return false;
  const id = s(who.profile && who.profile.id), e = low(who.email), n = low(me(who));
  if (d.onJob(job, e) || (id && [s(job.pmId), s(job.estimatorId)].indexOf(id) > -1)) return true;
  const rec = arr(crm && crm.projects).find(function(p){ return s(job.crmProjectId) && s(p.id) === s(job.crmProjectId); }) || arr(crm && crm.leads).find(function(l){ return s(job.crmLeadId) && s(l.id) === s(job.crmLeadId); });
  return !!rec && ([rec.pmEmail, rec.apmEmail, rec.estimatorEmail].some(function(x){ return low(x) === e; }) || [rec.pm, rec.apm, rec.assistantPm, rec.estimator].some(function(x){ return s(x) && low(x) === n; }));
}
async function mayAnswer(d, who, job){
  if (await d.everyJob()) return true;
  if (!job) return false;
  let crm = null; try { crm = await d.crmData(); } catch (e) { crm = null; }
  if (theirs(d, who, job, crm)) return true;
  try { return arr(await d.contacts(job)).some(function(c){ return low(c.email) === low(who.email); }); } catch (e) { return false; }   /* whoever it was sent to */
}

let KEPT = { key: '', at: 0, crm: {} };
async function view(d, who){
  const all = await d.everyJob(), out = { all: all, jobs: null, off: [], crm: {} };
  const rows = await d.listRows([d.eq('collection', 'jobs')]), jobs = {}; rows.forEach(function(r){ if (r.data) jobs[r.id] = r.data; });
  if (!all) { let crm = null; try { crm = await d.crmData(); } catch (e) { crm = null; } out.jobs = Object.keys(jobs).filter(function(id){ return theirs(d, who, jobs[id], crm); }); }
  out.off = (await d.listRows([d.eq('collection', COL)])).map(function(r){ return r.data || {}; }).filter(function(x){ return x.on === true; }).map(function(x){ return { k: s(x.k), by: s(x.byName), at: s(x.at) }; });
  /* a bid job that is a CRM job too: GrayCo may have answered the sub on that job's messages — read only for threads that still look open */
  try {
    const T = {}; (await d.listRows([d.eq('collection', 'messages')])).forEach(function(r){ const m = r.data || {}, sub = s(m.senderRole === 'sub' ? m.senderId : m.recipientSubId), j = jobs[m.jobId]; if (sub && j && s(j.crmProjectId)) (T[m.jobId + '|' + sub] = T[m.jobId + '|' + sub] || []).push(m); });
    const open = Object.keys(T).filter(function(k){ const t = C.thread(T[k]); return t && !t.answer; });
    const key = open.map(function(k){ return k + ':' + T[k].length; }).sort().join(), now = d.now();
    if (KEPT.key === key && now - KEPT.at < 60e3) out.crm = KEPT.crm;   /* the page reads its lists every minute: this answer is kept a minute */
    else if (open.length) {
      const ids = Array.from(new Set(open.map(function(k){ return k.split('|')[1]; }))), sub = {}, want = {};
      for (const r of await d.listRows([d.eq('collection', 'users'), d.inList('id', ids)])) { const x = await d.subOf(r.data || {}); if (x) sub[r.id] = 's:' + s(x.id); }
      open.forEach(function(k){ const a = k.split('|'); if (sub[a[1]]) want[s(jobs[a[0]].crmProjectId) + '|' + sub[a[1]]] = k; });
      const L = Object.keys(want).length ? await d.gcReplies(Array.from(new Set(Object.keys(want).map(function(x){ return x.split('|')[0]; })))) : [];
      arr(L).forEach(function(m){ const k = want[s(m.project_id) + '|' + s(m.party)]; if (!k || !s(m.author) || /^grayco( construction.*)?$/i.test(s(m.author))) return;   /* a person wrote it */
        const at = new Date(m.created_at).toISOString(); if (!out.crm[k] || at > out.crm[k].at) out.crm[k] = { at: at, by: s(m.author), text: s(m.text) }; });
      KEPT = { key: key, at: now, crm: out.crm };
    }
  } catch (e) { console.warn('[bidinbox] crm replies', e && e.message); }
  return out;
}

/* one person at a time on the same question / thread / plan request: the next one waits a moment, then reads what was just answered.
   A turn that was never given back (the server stopped) ends by itself. */
const TURN = 30e3, wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
async function turn(d, who, key, run){
  const id = s(key).replace(/[^A-Za-z0-9_.-]/g, '_').slice(0, 160), token = crypto.randomBytes(9).toString('hex');
  const rec = function(until){ return { id: id, token: token, until: until, by: low(who.email) }; };
  for (let i = 0; i < 20; i++) {
    let mine = await d.putNew({ collection: NOW, id: id, data: rec(d.now() + TURN) });
    if (!mine) { const r = await d.getRow(NOW, id), x = (r && r.data) || {}; if (!(x.until > d.now())) mine = await d.putOver(NOW, id, s(x.token), rec(d.now() + TURN)); }
    if (mine) { try { return await run(); } finally { await d.putOver(NOW, id, token, rec(0)).catch(function(){}); } }
    await wait(300);
  }
  return { code: 409, error: 'Somebody at GrayCo is answering this right now. Your words are kept. Tap again in a moment.' };
}
function taken(by, at, text, more){ return Object.assign({ code: 409, error: (s(by) || 'Somebody at GrayCo') + ' already answered this.', answered: { by: s(by), at: s(at), text: s(text) } }, more || {}); }

async function act(d, who, b){
  const op = s(b.op), id = s(b.id); if (!okId(id) || ['answer', 'message', 'planreq'].indexOf(op) < 0) return act1(d, who, b);
  let key = op + '_' + id; if (op === 'message' && !s(b.of)) { const r = await d.getRow('messages', id), m = r && r.data; if (m) key = 'message_' + s(m.jobId) + '_' + s(m.senderId); }
  return turn(d, who, key, function(){ return act1(d, who, b); });
}
async function act1(d, who, b){
  const op = s(b.op), id = s(b.id), text = s(b.text).slice(0, 8000);
  if (op === 'job') return project(d, who, b);
  if (op === 'off' || op === 'on') {
    const m = /^([qmp]):(.+)$/.exec(s(b.k)); if (!m || !okId(m[2])) return { code: 400, error: 'Which one?' };
    const src = await d.getRow({ q: 'questions', m: 'messages', p: 'planreqs' }[m[1]], m[2]); if (!src) return { code: 404, error: 'That one is gone.' };
    const jr = await d.getRow('jobs', s(src.data && src.data.jobId)); if (!(await mayAnswer(d, who, jr && jr.data))) return { code: 403, error: NO_JOB };
    const key = m[1] + '_' + m[2], old = await d.getRow(COL, key), at = new Date(d.now()).toISOString();
    const rec = { id: key, k: s(b.k), jobId: s(src.data.jobId), on: op === 'off', by: low(who.email), byName: me(who), at: at, log: arr(old && old.data && old.data.log).concat([{ at: at, by: low(who.email), on: op === 'off' }]).slice(-20) };
    await d.upsertRows([{ collection: COL, id: key, job_id: rec.jobId, data: rec }], who.email);
    return { ok: true, off: { k: rec.k, by: rec.byName, at: at }, on: rec.on };
  }
  if (!okId(id)) return { code: 400, error: 'Which one?' };
  if (op === 'answer') {   /* a question: to that sub only, or to everybody bidding (its e-mail still waits for "Approve & e-mail all bidders") */
    const r = await d.getRow('questions', id), q = r && r.data; if (!q) return { code: 404, error: 'That question is gone.' };
    const jr = await d.getRow('jobs', s(q.jobId)); if (!(await mayAnswer(d, who, jr && jr.data))) return { code: 403, error: NO_JOB };
    if (b.approve === true) { if (q.noticeStatus === 'waiting' && s(q.answer)) await d.saveCollection('questions', [{ id: id, noticeStatus: 'approve' }]); return { ok: true, record: (await d.getRow('questions', id)).data }; }
    if (!text) return { code: 400, error: 'Write the answer first.' };
    const vis = b.all === true ? 'public' : 'private';
    if (s(q.answer)) { if (s(q.answer) === text && q.visibility === vis) return { ok: true, record: q, already: true }; return taken(q.answeredBy, q.answeredAt, q.answer, { record: q }); }
    await d.saveCollection('questions', [{ id: id, answer: text, visibility: vis }]);
    return { ok: true, record: (await d.getRow('questions', id)).data };
  }
  if (op === 'message') {   /* id = the sub's last message this answers; mid = made by the page once per answer, so a second try is the same message.
      of 'question' | 'planreq': id is that one instead — a message to whoever asked, when a colleague's answer was there first */
    const col = { question: 'questions', planreq: 'planreqs' }[s(b.of)], r = await d.getRow(col || 'messages', id), m = col ? (r && r.data && s(r.data.userId) ? { jobId: r.data.jobId, senderId: r.data.userId } : null) : r && r.data;
    if (!m || (!col && m.senderRole !== 'sub')) return { code: 404, error: 'That message is gone.' };
    const jr = await d.getRow('jobs', s(m.jobId)); if (!(await mayAnswer(d, who, jr && jr.data))) return { code: 403, error: NO_JOB };
    if (!text) return { code: 400, error: 'Write the answer first.' };
    const mid = s(b.mid); if (!/^msg_[A-Za-z0-9]{8,60}$/.test(mid)) return { code: 400, error: 'Try again.' };
    const had = await d.getRow('messages', mid); if (had) return had.data && had.data.replyTo && s(had.data.jobId) === s(m.jobId) && s(had.data.recipientSubId) === s(m.senderId) ? { ok: true, record: had.data, already: true } : { code: 400, error: 'Try again.' };
    const sub = s(m.senderId), L = col ? [] : (await d.listRows([d.eq('collection', 'messages'), d.eq('job_id', s(m.jobId))])).map(function(x){ return x.data || {}; }).filter(function(x){ return s(x.senderRole === 'sub' ? x.senderId : x.recipientSubId) === sub; });
    const t = C.thread(L.filter(function(x){ return x.senderRole !== 'sub' || s(x.at) <= s(m.at); }));
    if (t && t.answer && b.also !== true) return taken(t.answer.by, t.answer.at, t.answer.text, { record: L.find(function(x){ return x.id === t.answer.id; }) || null });
    const rec = { id: mid, jobId: s(m.jobId), senderId: s(who.profile && who.profile.id), senderName: me(who), senderCompany: s(who.profile && who.profile.company) || 'GrayCo Construction Services', senderRole: 'admin', recipientSubId: sub,
      body: text.slice(0, 5000), at: new Date(d.now()).toISOString(), readBy: [s(who.profile && who.profile.id)], graycoRecipients: null, replyTo: id };
    if (col) rec.re = s(b.of);
    await d.saveCollection('messages', [rec]);
    return { ok: true, record: (await d.getRow('messages', mid)).data };
  }
  if (op === 'planreq') {
    const r = await d.getRow('planreqs', id), q = r && r.data; if (!q) return { code: 404, error: 'That request is gone.' };
    const jr = await d.getRow('jobs', s(q.jobId)); if (!(await mayAnswer(d, who, jr && jr.data))) return { code: 403, error: NO_JOB };
    const how = s(b.act) === 'sent' ? 'sent' : 'reply'; if (how === 'reply' && !text) return { code: 400, error: 'Write the answer first.' };
    if (!C.reqOpen(q)) {
      if (low(q.closedBy) === low(who.email) && (how === 'sent' ? s(q.closedHow) === 'sent' : s(q.reply) === text.slice(0, 4000))) return { ok: true, record: q, already: true };
      return taken(s(q.repliedByName) || s(q.sentByName) || (s(q.closedHow) === 'plans' ? 'The plans were posted. Somebody' : ''), s(q.closedAt) || s(q.notifiedAt), s(q.reply) || s(q.sentNote), { record: q });
    }
    const x = await d.planReqAct({ email: who.email, name: me(who) }, { id: id, act: how, text: text });
    return { ok: true, record: x.request, mail: x.mail || '' };
  }
  return { code: 400, error: 'What to do?' };
}

/* the project a message is about: what is needed to answer it, nothing about other subs, no amounts */
async function project(d, who, b){
  const col = { question: 'questions', message: 'messages', planreq: 'planreqs', bid: 'bids', mquote: 'mquotes' }[s(b.kind)];   /* the CRM's line names the question itself: its job, its sub, its words */
  if (col && okId(b.id)) { const r = await d.getRow(col, s(b.id)), x = r && r.data; if (x) b = { jobId: s(x.jobId), subId: s(x.senderRole ? (x.senderRole === 'sub' ? x.senderId : x.recipientSubId) : x.userId), text: s(x.body || x.note), company: s(b.company) }; }
  const jr = okId(b.jobId) ? await d.getRow('jobs', s(b.jobId)) : null, j = jr && jr.data; if (!j) return { code: 404, error: 'This bid job is not on the bid portal any more.' };
  let trades = [], company = s(b.company);
  const ur = okId(b.subId) ? await d.getRow('users', s(b.subId)) : null;
  if (ur && ur.data && /^(sub|supplier)$/.test(s(ur.data.role))) { trades = arr(ur.data.trades); company = s(ur.data.company) || company;
    (await d.listRows([d.eq('collection', 'invites'), d.eq('job_id', s(b.jobId))])).forEach(function(r){ if (low(r.data && r.data.email) === low(ur.data.email)) trades = trades.concat(arr(r.data.trades)); }); }
  const plans = arr(await d.plansOf(s(b.jobId))).filter(function(p){ return s(p.fileRef); }).slice(0, 200).map(function(p){ return { name: s(p.name), type: s(p.type), fileRef: s(p.fileRef), category: s(p.category) }; });
  let sheets = []; if (C.sheets(s(b.text)).length) { try { sheets = C.pagesFor(s(b.text), await d.sheetsOf(s(b.jobId)), plans); } catch (e) { sheets = []; } }
  await d.sign(plans);
  const w = j.siteWalk && s(j.siteWalk.date) ? j.siteWalk : null;
  return { ok: true, job: { id: s(j.id) || jr.id, title: s(j.title), address: s(j.address), po: s(j.poNumber), due: s(j.bidDueDate).slice(0, 10), dueTime: s(j.bidDueTime), questionsDue: s(j.questionsDue).slice(0, 10),
      siteWalk: w ? { date: s(w.date), time: s(w.time), mandatory: !!w.mandatory, location: s(w.location) } : null, closed: /^(closed|won|lost|awarded|archived)$/i.test(s(j.status)) || !!j.archivedAt },
    company: company, scopes: C.scopesFor(j, trades, d.same), scope: s(j.scope).slice(0, 4000), plans: plans.map(function(p){ return { name: p.name, category: p.category, fileRef: p.fileRef, url: s(p.dataUrl) }; }), first: C.plansFor(s(b.text), plans).map(function(p){ return p.fileRef; }),
    pages: sheets.map(function(x){ const p = plans.find(function(y){ return y.fileRef === x.fileRef; }) || {}; return Object.assign({}, x, { url: s(p.dataUrl) }); }) };
}
module.exports = { act: act, view: view, theirs: theirs };
