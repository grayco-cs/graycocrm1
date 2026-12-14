// netlify/functions/_lib/paperwait.js — patch DENYNOTE part 2 (owner 12/3: "make sure when something is refused, a bid etc, for no COI or
// insurance, notify that they need to put that in and be valid for bids to go through").
//
// The bid site refuses a bid when the sub has no VALID W-9 / general liability COI / workers' comp on file (missing; expired; a COI that
// runs out before the bid is due; denied by GrayCo and not replaced). Then:
//   · the refusal says which paper and why, and how to fix it (My Documents, or ✍ enter it by hand);
//   · what they typed is KEPT as a draft (sp_rows collection 'paperwait', one per sub per job — never a bid, GrayCo's bid lists never
//     read it) and they send it with one tap (📨 Send my bid) once the papers are valid — the same save, the same papers check again,
//     so nothing ever goes without a valid paper;
//   · the sub is told once per job per day (e-mail + text, tagged 'subdoc' like every sub-paper notice: data-entry mode lets it through,
//     a STOP'd number is never texted, 7 PM – 7 AM the text waits for 7 AM);
//   · GrayCo's Activity card for the job shows "⏳ Bid waiting on papers (COI expired)" for that sub (an activity row, kind 'paperwait').
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function clip(v, n){ const t = s(v); return t.length > n ? t.slice(0, n - 1) + '…' : t; }
function num(v){ const n = Number(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function Fail(status, message, extra){ const e = new Error(message); e.status = status; if (extra) e.extra = extra; return e; }
const REQ = [['w9', 'W-9', 'w9'], ['insurance_general', 'COI', 'coi'], ['insurance_workers_comp', 'workers\' comp', 'wc']];
/* patch BIDBLOCK: a date typed or read as 12/31/2026 (or 12-31-26) is read too — it was taken as "no expiry" */
function day10(v){ const x = s(v), m = /^(\d{4}-\d{2}-\d{2})/.exec(x); if (m) return m[1];
  const u = /^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2}|\d{4})$/.exec(x); if (!u) return '';
  const y = u[3].length === 2 ? '20' + u[3] : u[3], mo = +u[1], d = +u[2]; if (mo < 1 || mo > 12 || d < 1 || d > 31) return '';
  return y + '-' + (mo < 10 ? '0' : '') + mo + '-' + (d < 10 ? '0' : '') + d; }
function us(d){ const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s(d)); return m ? (+m[2]) + '/' + (+m[3]) + '/' + m[1] : s(d); }
function central(){ try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); } catch (e) { return new Date().toISOString().slice(0, 10); } }

/* the papers a bid needs and what is wrong with each: [{ key: w9|coi|wc, paper, state: missing|expired|expires|denied, exp, reason, warn }]
   patch BIDBLOCK (owner 12/4: "some people said they can't enter bids and just e-mailed them"): workers' comp was required from everyone,
   and most small subs are exempt or have none. Now an exemption counts (an uploaded exemption, the CRM's "WC Exemption on file", or the
   sub's own "I'm exempt / sole proprietor, no employees" tick — opts.wcClaim), and WC blocks a bid only where the CRM marks it required
   for that sub (sub record wcRequired) or the job does (job.wcRequired); otherwise a WC problem comes back with warn: true (said, never
   blocks). A COI with no readable expiry is on file (flags() tells GrayCo to check it). */
function isWcExempt(d){ return !!d && (d.wcExempt === true || d.type === 'wc_exempt' || ((d.type === 'insurance_workers_comp' || d.type === 'other') && /exempt|exemption/i.test(s(d.label) + ' ' + s(d.fileName)))); }
function ofType(d, t){ return !!d && (d.type === t || (t === 'insurance_workers_comp' && isWcExempt(d))); }
function problems(items, due, opts){
  const today = central(), out = [], o = opts || {};
  due = day10(due);
  REQ.forEach(function(q){
    const warn = q[2] === 'wc' && o.wcRequired !== true;
    if (q[2] === 'wc' && o.wcClaim === true) return;   /* "I'm exempt / sole proprietor, no employees" */
    const all = arr(items).filter(function(d){ return ofType(d, q[0]); }), ok = all.filter(function(d){ return !d.rejected; });
    if (q[2] === 'wc' && ok.some(isWcExempt)) return;
    const W = function(x){ if (warn) x.warn = true; out.push(x); };
    if (!ok.length) { const rj = all.filter(function(d){ return d.rejected; }).sort(function(a, b){ return s(b.rejected.at).localeCompare(s(a.rejected.at)); })[0];
      W(rj ? { key: q[2], paper: q[1], state: 'denied', reason: clip(rj.rejected.reason, 160) } : { key: q[2], paper: q[1], state: 'missing' }); return; }
    const exps = ok.map(function(d){ return day10(d.expirationDate); });
    if (exps.some(function(e){ return !e; })) return;   /* no readable expiry (a W-9, a COI with no date read — flagged for GrayCo) */
    const best = exps.sort().slice(-1)[0];
    if (best < today) W({ key: q[2], paper: q[1], state: 'expired', exp: best });
    else if (due && q[2] !== 'w9' && best < due) W({ key: q[2], paper: q[1], state: 'expires', exp: best, due: due });
  });
  return out;
}
/* only what stops a bid (a WC warning never does) */
function blockers(P){ return arr(P).filter(function(p){ return !p.warn; }); }
/* for GrayCo (kept on the bid as papersCheck): what was let through and should be looked at */
function flags(items, P, opts){
  const o = opts || {}, out = [];
  const coi = arr(items).filter(function(d){ return d && d.type === 'insurance_general' && !d.rejected; });
  if (coi.length && !coi.some(function(d){ return day10(d.expirationDate); })) out.push('COI on file with no readable expiry date — check it');
  if (o.wcClaim === true) out.push('Sub says they are exempt from workers\' comp (sole proprietor, no employees)' + (arr(items).some(function(d){ return d && !d.rejected && isWcExempt(d); }) ? '' : ' — no exemption uploaded'));
  arr(P).filter(function(p){ return p.warn; }).forEach(function(p){ out.push('Workers\' comp ' + (p.state === 'expires' ? 'runs out before the due date' : p.state === 'denied' ? 'not accepted' : p.state) + ' (not required — let through)'); });
  if (arr(items).some(function(d){ return d && d.fromCrm && d.crmMatch && d.crmMatch !== 'link'; })) out.push('Papers counted from the CRM sub matched by ' + arr(items).filter(function(d){ return d && d.fromCrm && d.crmMatch; })[0].crmMatch + ' — confirm it is the same sub');
  return out;
}
function what(p){
  return p.state === 'missing' ? 'your ' + p.paper + ' is missing'
    : p.state === 'expired' ? 'your ' + p.paper + ' expired ' + us(p.exp)
    : p.state === 'expires' ? 'your ' + p.paper + ' runs out ' + us(p.exp) + ', before the bid is due ' + us(p.due)
    : 'GrayCo could not accept your ' + p.paper + (p.reason ? ' (' + p.reason + ')' : '');
}
function papersList(P){ const n = P.map(function(p){ return p.paper; }).filter(function(x, i, a){ return a.indexOf(x) === i; }); return n.length > 1 ? n.slice(0, -1).join(', ') + ' and ' + n.slice(-1) : n[0] || ''; }
/* the refusal (the form and the banner say the same) */
function message(P){
  return 'Your bid can\'t go through until GrayCo has a valid ' + papersList(P) + ' on file — ' + P.map(what).join('; ') + '. Upload it in My Documents (or ✍ enter it by hand). '
    + 'Your bid is kept as a draft — once your papers are on file, send it with one tap (📨 Send my bid at the top of the page).';
}
/* "COI expired", "W-9 missing" — for GrayCo's Activity card */
function short(P){ return P.map(function(p){ return p.paper + ' ' + (p.state === 'expires' ? 'runs out before the due date' : p.state === 'denied' ? 'not accepted' : p.state); }).join(', '); }

function draftOf(x){
  const d = { id: clip(x.id, 80), amount: num(x.amount), scope: clip(x.scope, 20000), notes: clip(x.notes, 20000), docs: arr(x.docs).slice(0, 20) };
  ['trade', 'inclusions', 'exclusions', 'notesOwn'].forEach(function(k){ if (x[k] !== undefined) d[k] = clip(x[k], k === 'trade' ? 80 : 4000); });
  if (Array.isArray(x.lines)) d.lines = x.lines.slice(0, 80);
  if (x.attachTakeoff === true || x.attachTakeoff === false) d.attachTakeoff = x.attachTakeoff;
  if (x.wcExempt === true) d.wcExempt = true;   /* patch BIDBLOCK */
  return d;
}
const rowId = function(me, jobId){ return clip(me, 80) + '--' + clip(jobId, 80); };

/* d = { items(), getRow, upsertRows, sendMail, mailHtml, bidsUrl, wcRequired(jobId)? } — throws the refusal when a paper is not valid (after
   keeping the draft); else → { jobId: [notes for GrayCo] } (patch BIDBLOCK) */
async function gate(who, p, upsert, sc, d){
  const items = await d.items();
  const byJob = {};
  upsert.forEach(function(x){ const j = s(x && x.jobId); if (j) byJob[j] = x; });
  const jobs = Object.keys(byJob); if (!jobs.length) jobs.push('');
  let first = null; const notes = {};
  for (const jobId of jobs) {
    const job = (sc && sc.jobs && sc.jobs[jobId] && sc.jobs[jobId].data) || {};
    const opts = { wcRequired: job.wcRequired === true || (d.wcRequired ? (await d.wcRequired().catch(function(){ return false; })) === true : false), wcClaim: !!(byJob[jobId] && byJob[jobId].wcExempt === true) };
    const all = problems(items, job.bidDueDate, opts), P = blockers(all);
    if (jobId) notes[jobId] = flags(items, all, opts);
    if (!P.length) continue;
    if (d.soft) { if (jobId) notes[jobId] = ['⚠ Paperwork missing: ' + short(P) + ' — the bid cannot be approved until it is on file'].concat(notes[jobId] || []); continue; }   /* patch PLANDLHOT: the bid goes in; GrayCo's approval waits */
    if (!first) first = P;
    if (jobId && byJob[jobId] && sc && sc.biddable && sc.biddable[jobId]) { try { await keep(who, p, jobId, job, byJob[jobId], P, d); } catch (e) { console.warn('[paperwait] keep', e && e.message); } }
  }
  if (first) throw Fail(403, message(first), { papers: first });
  return notes;
}
async function keep(who, p, jobId, job, x, P, d){
  const me = s(p.id), id = rowId(me, jobId), now = new Date().toISOString(), today = central();
  const old = await d.getRow('paperwait', id), prev = old && old.data || {};
  const data = Object.assign({}, prev, { id: id, jobId: jobId, userId: me, company: clip(p.company, 120), name: clip(p.name, 80), jobTitle: clip(job.title, 160), papers: P, why: short(P),
    status: 'waiting', at: now, draft: draftOf(x) });
  const tell = prev.notifiedDay !== today;
  if (tell) data.notifiedDay = today;
  await d.upsertRows([{ collection: 'paperwait', id: id, user_id: me, job_id: jobId, email: s(p.email).toLowerCase() || null, data: data },
    { collection: 'activity', id: 'pw_' + id, user_id: me, job_id: jobId, data: { id: 'pw_' + id, jobId: jobId, userId: me, userName: s(p.name), userCompany: s(p.company), kind: 'paperwait', why: short(P), at: now } }], who.email || 'bid site');
  if (tell) { try { await notify(p, job, P, d); } catch (e) { console.warn('[paperwait] notify', e && e.message); } }
}
async function notify(p, job, P, d, o){   /* o.ask (patch PLANDLHOT): GrayCo pressed 📨 Request papers → also the sub's portal notice */
  const CQ = require('./custquiet.js'), link = s(d.bidsUrl) || 'https://bids.grayco-cs.com';
  const line = 'GrayCo can\'t approve your bid for ' + (s(job.title) || 'the job') + ' — we need a valid ' + papersList(P) + ' on file (' + P.map(what).join('; ') + '). Upload it here: ' + link;
  const out = { mailed: false, texted: false };
  if (s(p.email) && d.sendMail) {
    const html = d.mailHtml ? d.mailHtml('Your bid needs your papers to be approved', [line.replace(/ Upload it here: \S+$/, '.'), 'Your bid is in — GrayCo can approve it as soon as your papers are on file.'], { href: link, label: 'Upload my papers' })
      : '<p>' + line + '</p>';
    /* patch SUBQUIET: through the sub-notice gate — the bid site shows the refusal and the waiting draft (portal); e-mail only when urgent */
    const g = await require('./subnotify.js').send({ kind: 'paper_request', to: s(p.email), subject: 'GrayCo: your bid needs a valid ' + papersList(P), html: html, portalDone: !(o && o.ask), jobId: s(job.id), userId: s(p.id), ref: 'paperwait|' + s(job.id),
      send: function(to, sj, h){ return CQ.run('subdoc', function(){ return d.sendMail(to, sj, h); }); } });
    out.mailed = g.mail === 'sent'; out.gate = g.mail;
  }
  const ph = s(p.phone).replace(/\D/g, '').replace(/^1(\d{10})$/, '$1');
  let textUrgent = false; try { const SN = require('./subnotify.js'), st = await SN.settings(); textUrgent = SN.urgent('paper_request', {}, st) && !SN.quiet(Date.now(), st); } catch (e) {}   /* patch SUBQUIET */
  if (ph.length === 10 && textUrgent) {
    const MC = require('../missed-call.js')._test;
    let stop = null; try { stop = (await MC.stateGet()).optout || {}; } catch (e) { stop = null; }
    if (stop && !stop[ph]) { try { const r = await CQ.run('subdoc', function(){ return MC.sendSms(ph, line + ' — GrayCo'); }); out.texted = !!(r && r.ok); } catch (e) {} }
  }
  return out;
}
/* the sub's own waiting bids (for the banner) — canSend when their papers are valid for that job now */
async function waitingFor(p, items, d){
  const rows = await d.listRows([d.eq('collection', 'paperwait'), d.eq('user_id', s(p.id))]);
  const out = [];
  for (const r of rows) {
    const w = r.data || {}; if (w.status !== 'waiting') continue;
    let job = null; try { const jr = await d.getRow('jobs', w.jobId); job = jr && jr.data; } catch (e) { job = null; }
    let req = false; try { req = (job && job.wcRequired === true) || (d.wcRequired ? (await d.wcRequired()) === true : false); } catch (e) { req = false; }
    const P = blockers(problems(items, job && job.bidDueDate, { wcRequired: req, wcClaim: !!(w.draft && w.draft.wcExempt === true) }));   /* patch BIDBLOCK: a draft kept under the old rule is ready to send when it passes now */
    out.push({ jobId: s(w.jobId), job: s(w.jobTitle || (job && job.title)), amount: num(w.draft && w.draft.amount), papers: P, canSend: !P.length, at: s(w.at) });
  }
  return out.slice(0, 10);
}
/* 📨 Send my bid: the kept draft through the same save (and the same papers check) */
async function send(who, p, jobId, d){
  const id = rowId(s(p.id), s(jobId)), r = await d.getRow('paperwait', id), w = r && r.data;
  if (!w || w.status !== 'waiting' || !w.draft) throw Fail(404, 'There is no bid waiting for this job.');
  const x = Object.assign({}, w.draft, { jobId: w.jobId, submittedAt: new Date().toISOString() });
  await d.save([x]);   /* refused again (403, the same words) while a paper is still not valid */
  const now = new Date().toISOString();
  await d.upsertRows([{ collection: 'paperwait', id: id, user_id: s(p.id), job_id: s(w.jobId), email: s(p.email).toLowerCase() || null, data: Object.assign({}, w, { status: 'sent', sentAt: now }) },
    { collection: 'activity', id: 'pw_' + id, user_id: s(p.id), job_id: s(w.jobId), data: { id: 'pw_' + id, jobId: s(w.jobId), userId: s(p.id), userName: s(p.name), userCompany: s(p.company), kind: 'paperwait', done: true, why: s(w.why), at: now } }], who.email || 'bid site');
  return { ok: true, bidId: x.id, jobId: s(w.jobId) };
}
/* patch PLANDLHOT (owner 12/14: "They just can't be approved for their bid without paperwork but they can still bid"): what still stops GrayCo
   from approving / awarding this sub's bid — the papers valid for the job (the same rules as before: W-9, COI, WC when required) and, for a sub
   approved from SUBTRADES on, the unfinished profile. d = pwDeps-like { items(), wcRequired() }, extra = { profileMissing: [] }. → ['W-9 missing', …] */
async function approvalHold(job, d, extra){
  const items = await d.items();
  let req = false; try { req = (job && job.wcRequired === true) || (d.wcRequired ? (await d.wcRequired()) === true : false); } catch (e) { req = false; }
  const P = blockers(problems(items, job && job.bidDueDate, { wcRequired: req, wcClaim: false }));
  const out = P.map(function(p){ return p.paper + ' ' + (p.state === 'expires' ? 'runs out before the due date' : p.state === 'denied' ? 'not accepted' : p.state); });
  arr(extra && extra.profileMissing).forEach(function(m){ out.push(m === 'description' ? 'profile: what the company does' : m === 'serviceArea' ? 'profile: service area' : 'profile: ' + m); });
  return { list: out, papers: P };
}
module.exports = { approvalHold: approvalHold, problems: problems, blockers: blockers, flags: flags, day10: day10, isWcExempt: isWcExempt, message: message, short: short, gate: gate, waitingFor: waitingFor, send: send, notify: notify, what: what };
