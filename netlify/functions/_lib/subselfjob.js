/* ============================================================================
   GrayCo — "➕ I'm working at a job not listed" (patch SUBSCHED, part 2).   netlify/functions/_lib/subselfjob.js

   Owner (12/17): "Let subs schedule when they are going to do jobs on the portal so we all have a good idea what's going on
   at the job. If they aren't on a job, let them write the address in and then schedule themselves, and it automatically puts
   them on the job."

   The sub types the job's address (house number, street, ZIP) and their days. The address is reduced the USPS way
   (cc-match.js: number + street name, "Street" = "St", unit dropped) and compared with the ACTIVE GrayCo jobs:
     · exactly one job with the same number, street and ZIP → the sub is put on that job (a self-added sub, kept here — never on
       the CRM's job record by this code), their days go in as a normal "📅 When I'm working here" entry (_lib/subsched.js: it
       waits for the PM like every sub pick), and the job's PM / APM get a 🔔 "🧰 <Sub> added themselves to <job> and
       scheduled <date>". The PM can ✖ remove them (s-selfjob remove): off the job and off the schedule (archived, never deleted).
     · no job, or more than one → held as "Pending — office / PM to place" with an Approvals card listing the candidate jobs.
       Nothing is attached until a person picks (s-selfjob place).
   Privacy (strict): the sub's answer is only { result: 'added' | 'sent' } — never a job name, a customer, another sub, a price,
   or whether a typed address is a GrayCo job beyond those two words. A self-added sub sees the job as its ADDRESS only (no
   customer name or phone, no other subs) until GrayCo puts them on the job for real. At most 10 addresses a day per sub.
   Only APPROVED subs (the same rule as the CRM's window._gcSubOk, patch SUBFILTER): blocked, not approved, pending, archived,
   inactive or deleted subs are refused. No texts, no e-mails: the 🔔 bell and the Approvals card only.
   Store: server-only 'gc_sub_selfjob' (bid-inbox _lib kvCas) = { v: 1, list: { <id>: request }, day: { <subId>: { d, n } } }.
   ========================================================================== */
'use strict';
const KEY = 'gc_sub_selfjob';
const DAY_MAX = 10, KEEP = 600;
const CC = require('./cc-match.js');

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x != null; }) : []; }
function clip(v, n){ const t = s(v).replace(/[\u0000-\u001F\u007F]/g, ' '); return t.length > n ? t.slice(0, n) : t; }
function newId(){ return 'SJ' + Date.now().toString(36) + require('crypto').randomBytes(4).toString('hex'); }

/* ── the shared sub rule (index.html patch SUBFILTER window._gcSubOk.why — the same words) ── */
const NOT_OK_STATUS = /\b(pending|blocked|suspend(ed)?|denied|declined?|rejected?|unapproved|not approved|awaiting approval|on hold|banned|do not use)\b/i;
function subWhy(r){
  if (!r || typeof r !== 'object') return 'deleted';
  if (r.deleted === true || r._deleted === true || s(r.mergedInto)) return 'deleted';
  if (r.subBlocked && typeof r.subBlocked === 'object' && !r.subBlocked.unblockedAt) return 'blocked';
  if (low(r.subFlag) === 'dnu') return 'blocked';
  if (r.portalHold === true) return 'not approved';
  const ps = low(r.portal && typeof r.portal === 'object' ? r.portal.status : '');
  if (ps && ps !== 'approved') return 'not approved';
  if (r.approved === false) return 'not approved';
  const st = low(r.status);
  if (st && /archiv/.test(st)) return 'archived';
  if (r.archived === true || (r.archived && typeof r.archived === 'object')) return 'archived';
  if (st && NOT_OK_STATUS.test(st)) return 'not approved';
  if (r.active === false || (st && /\binactive\b/.test(st))) return 'inactive';
  return '';
}

/* ── the address: { num, name, suffix, zip } — a house number, a street and a 5-digit ZIP are all needed ── */
function addrOf(a){ const p = CC.addrParts(a); return p && p.num && p.name && p.zip ? p : null; }
function addrLine(p){ return p ? (p.num + ' ' + p.name + (p.suffix ? ' ' + p.suffix : '')).replace(/\b[a-z]/g, function(c){ return c.toUpperCase(); }) + ' ' + p.zip : ''; }
function jobAddr(p){ const loc = p && p.location && typeof p.location === 'object' ? p.location.address : ''; return s(p && (p.address || p.jobAddress || p.siteAddress)) || s(loc); }
/* an ACTIVE job (not a lead / estimate / bid, not done, lost, on hold, archived or off the portal) */
function activeJob(p){
  if (!p || !s(p.id) || p.deleted === true || p.archived === true || (p.portalOff && s(p.portalOff.at))) return false;
  return !/lost|dead|cancel|declin|complete|closed|done|archiv|void|hold|warrant|lead|estimat|prospect|\bbid/i.test(s(p.status) + ' ' + s(p.stage));
}
/* exact = same number + street + ZIP (street type the same when both say one); loose = same number + street (a ZIP missing / different) */
function match(addr, projects){
  const want = addr && addr.num ? addr : addrOf(addr), out = { exact: [], loose: [] };
  if (!want) return out;
  arr(projects).forEach(function(p){
    if (!activeJob(p)) return;
    const q = CC.addrParts(jobAddr(p)); if (!q || q.num !== want.num || q.name !== want.name) return;
    if (q.suffix && want.suffix && q.suffix !== want.suffix) { out.loose.push(s(p.id)); return; }
    if (q.zip && q.zip === want.zip) out.exact.push(s(p.id)); else out.loose.push(s(p.id));
  });
  return out;
}

function listOf(v){ return v && typeof v === 'object' && v.list && typeof v.list === 'object' && !Array.isArray(v.list) ? v.list : {}; }
/* the jobs a sub is on by adding themselves (attached by the match, or placed by GrayCo; removed ones never) */
function attachedPids(v, subIds){
  const ids = arr(subIds).map(s), out = new Set(), list = listOf(v);
  Object.keys(list).forEach(function(k){ const r = list[k]; if (r && (r.status === 'attached' || r.status === 'placed') && s(r.pid) && ids.indexOf(s(r.subId)) > -1) out.add(s(r.pid)); });
  return out;
}
/* what a self-added sub sees of the job: its address as its name, its PO, dates and people fields (for their PM) — no customer, no other
   subs, no money (a whitelist copy, so nothing new on the job record can slip through) */
const VIEW_KEYS = ['id', 'address', 'jobAddress', 'siteAddress', 'status', 'pm', 'projectManager', 'apm', 'assistantPm', 'super', 'superintendent', 'autoPO', 'poNumber', 'po', 'companyId', 'startDate', 'endDate', 'portalOff'];
function subView(p, sub){
  const o = {}; VIEW_KEYS.forEach(function(k){ if (p[k] !== undefined) o[k] = p[k]; });
  o.name = jobAddr(p) || 'Job';
  o.subs = [{ id: 'self_' + s(sub.id), subId: s(sub.id), name: s(sub.company || sub.name), trade: s(sub.trade || sub.cat), status: 'Scheduled' }];
  o.selfAdded = true;
  return o;
}

const MSG = {
  en: { notOk: 'Your account is not approved for this yet. Call GrayCo.', addr: 'Type the job\'s full address with the house number, street and 5-digit ZIP (like 123 Main St, Memphis, TN 38117).',
    many: 'That is ' + DAY_MAX + ' addresses today — try again tomorrow, or message your PM.', busy: 'GrayCo was busy — try again.' },
  es: { notOk: 'Su cuenta todavía no está aprobada para esto. Llame a GrayCo.', addr: 'Escriba la dirección completa del trabajo con el número, la calle y el código postal de 5 dígitos (como 123 Main St, Memphis, TN 38117).',
    many: 'Ya son ' + DAY_MAX + ' direcciones hoy — intente mañana o escríbale a su PM.', busy: 'GrayCo estaba ocupado — intente otra vez.' }
};
function msg(L, k){ return MSG[L === 'es' ? 'es' : 'en'][k] || MSG.en[k]; }
function mineOut(r){ return { id: r.id, address: r.addrLine, start: r.f && r.f.start, end: r.f && r.f.end, at: r.at, state: r.status === 'pending' ? 'sent' : r.status === 'declined' ? 'declined' : r.status === 'removed' ? 'removed' : 'added', pid: r.status === 'attached' || r.status === 'placed' ? s(r.pid) : '' }; }

/* the job's PM / APM (/ super) e-mails, by the job's own fields */
function crewEmails(data, p, roles){
  const users = arr(data && data.users), out = [];
  const pick = { pm: [p.pm || p.projectManager, p.pmEmail], apm: [p.apm || p.assistantPm || p.apmName, p.apmEmail], super: [p.super || p.superintendent, p.superEmail] };
  (roles || ['pm', 'apm', 'super']).forEach(function(k){ const r = pick[k]; if (!r) return; const n = low(r[0]); const u = n ? users.find(function(x){ return x && low(x.name) === n && x.active !== false; }) : null; const e = low(r[1]) || low(u && u.email); if (/@/.test(e) && out.indexOf(e) < 0) out.push(e); });
  return out;
}
function dayLine(f){ const d = function(x){ const t = new Date(x + 'T12:00:00Z'); return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][t.getUTCDay()] + ' ' + (t.getUTCMonth() + 1) + '/' + t.getUTCDate(); }; return f && f.start ? d(f.start) + (f.end && f.end !== f.start ? '–' + d(f.end) : '') : ''; }

/* ── the sub: p-selfjob { op: list | add, address, start, end | days, weekends, time, crew, notes, task } ──
   deps: { today(), kv, Fail, projects(), data, schedSave(ctx, pid, fields, p) → entry, bell(emails, o), card(o), addEvent, ctxAddJob(ctx, p) } */
async function partner(ctx, body, deps){
  body = body || {};
  const sub = ctx.sub, L = body.lang === 'es' ? 'es' : 'en', op = s(body.op) || 'list', sid = s(sub.id), today = deps.today();
  if (op === 'list') { const l = listOf(await deps.kv.kvGet(KEY)); return { ok: true, requests: Object.keys(l).map(function(k){ return l[k]; }).filter(function(r){ return r && s(r.subId) === sid; }).sort(function(a, b){ return s(b.at).localeCompare(s(a.at)); }).slice(0, 20).map(mineOut) }; }
  if (op !== 'add') throw deps.Fail(400, 'Bad request');
  if (subWhy(sub) || sub.staff1099 === true) throw deps.Fail(403, msg(L, 'notOk'));
  const a = addrOf(clip(body.address, 200)); if (!a) throw deps.Fail(400, msg(L, 'addr'));
  const SS = require('./subsched.js');
  const task = clip(body.task, 120) || clip(sub.trade || sub.cat, 120) || 'Work';
  const f = SS.clean(Object.assign({}, body, { task: task }), { today: today, lang: L }); if (f.error) throw deps.Fail(400, f.error);
  const fields = { start: f.start, end: f.end, weekends: f.weekends, time: f.time, task: f.task, crew: f.crew, notes: f.notes };
  /* the daily limit is counted before anything is matched (a refused try still counts) */
  let over = false;
  const rl = await deps.kv.kvCas(KEY, function(v){ v = v && typeof v === 'object' && !Array.isArray(v) ? v : { v: 1, list: {} }; v.list = listOf(v); v.day = v.day && typeof v.day === 'object' ? v.day : {};
    const d = v.day[sid] && v.day[sid].d === today ? v.day[sid] : { d: today, n: 0 }; if (d.n >= DAY_MAX) { over = true; return undefined; } d.n++; v.day[sid] = d;
    Object.keys(v.day).forEach(function(k){ if (!v.day[k] || v.day[k].d !== today) delete v.day[k]; }); return v; }).catch(function(){ return null; });
  if (over) throw deps.Fail(429, msg(L, 'many'));
  if (!rl) throw deps.Fail(503, msg(L, 'busy'));
  const projects = arr(deps.projects()), m = match(a, projects);
  const rec = { id: newId(), subId: sid, subName: s(sub.company || sub.name), addr: clip(body.address, 200), addrLine: addrLine(a), f: fields, at: new Date().toISOString(), lang: L };
  let entry = null, p = null;
  if (m.exact.length === 1 && !m.loose.length) {
    p = projects.find(function(x){ return s(x.id) === m.exact[0]; });
    rec.status = 'attached'; rec.pid = s(p.id); rec.job = clip(p.name, 120);
  } else { rec.status = 'pending'; rec.cand = m.exact.concat(m.loose).slice(0, 6); }
  await save(deps, rec);
  if (p) {
    deps.ctxAddJob(ctx, p);
    try { entry = await deps.schedSave(ctx, s(p.id), fields); } catch (e) { entry = null; }
    if (entry && entry.id) { rec.entryId = s(entry.id); await save(deps, rec); }
    try { await deps.bell(crewEmails(deps.data, p, ['pm', 'apm']), { kind: 'sub_selfjob', key: 'selfjob:' + rec.id, title: '🧰 ' + rec.subName + ' added themselves to ' + clip(p.name, 60) + ' and scheduled ' + dayLine(fields),
      body: 'From the sub portal (the address they typed matched this job). Not texted. ✖ Remove: Schedule → 📅 Sub schedules → 🧰 Self-added.', link: '#job=' + encodeURIComponent(s(p.id)) }); } catch (e) {}
  } else {
    try { await deps.card(cardOf(rec, projects, deps.data)); } catch (e) {}
  }
  try { await deps.addEvent('selfjob', sub, rec.pid || null, { op: rec.status, reqId: rec.id, address: rec.addrLine, start: fields.start, end: fields.end }); } catch (e) {}
  /* the same shape either way — only the word differs */
  return { ok: true, result: p ? 'added' : 'sent', request: mineOut(rec) };
}
async function save(deps, rec){
  let ok = false;
  await deps.kv.kvCas(KEY, function(v){ v = v && typeof v === 'object' && !Array.isArray(v) ? v : { v: 1, list: {} }; v.list = listOf(v); v.list[rec.id] = Object.assign({}, rec, { f: Object.assign({}, rec.f), cand: arr(rec.cand).slice() });
    const ks = Object.keys(v.list).sort(function(a, b){ return s(v.list[a].at).localeCompare(s(v.list[b].at)); }); while (ks.length > KEEP) { const k = ks.shift(); if (v.list[k].status !== 'attached' && v.list[k].status !== 'placed' && v.list[k].status !== 'pending') delete v.list[k]; else break; }
    ok = true; return v; });
  return ok;
}
function cardKey(rec){ return 'selfjob:' + s(rec.id); }
function cardOf(rec, projects, data){
  const cs = arr(rec.cand).map(function(pid){ return arr(projects).find(function(p){ return s(p.id) === pid; }); }).filter(Boolean);
  const pms = cs.map(function(p){ return crewEmails(data, p, ['pm'])[0] || ''; }).filter(function(e, i, a){ return e && a.indexOf(e) === i; });
  return { key: cardKey(rec), kind: 'sub_selfjob_place', title: clip('🧰 ' + rec.subName + ' is working at ' + rec.addrLine + ' (' + dayLine(rec.f) + ') — pick the job', 160),
    sub: clip(cs.length ? 'Could be: ' + cs.map(function(p){ return s(p.name) + ' · ' + jobAddr(p); }).join(' | ') : 'No active job has that address', 120),
    roles: pms.length === 1 ? ['pm', 'office', 'admin'] : ['office', 'admin'], pmEmail: pms.length === 1 ? pms[0] : '', link: '', where: 'Schedule → 📅 Sub schedules → 🧰 Self-added',
    onApprove: cs.length === 1 ? 'Puts the sub on ' + clip(cs[0].name, 60) + ' with their days (they still wait for the PM)' : 'Pick the job in Schedule → 📅 Sub schedules → 🧰 Self-added',
    handler: 'subselfjob.js', meta: { what: 'selfjob', reqId: s(rec.id), cand: arr(rec.cand) } };
}

/* ── staff: s-selfjob { op: list | place | remove | decline, id, pid, note }
   deps: { kv, Fail, today(), projects(), data, subOf(id), placeSave(sub, p, fields) → entry, cancelEntry(entryId, me), resolveCard(key, status, why, me), bell, addEvent } ── */
async function staff(body, who, me, deps){
  body = body || {};
  const op = s(body.op) || 'list';
  const projects = arr(deps.projects()), name = function(pid){ const p = projects.find(function(x){ return s(x.id) === s(pid); }); return p ? { pid: s(p.id), name: s(p.name), address: jobAddr(p), po: s(p.autoPO || p.poNumber || p.po) } : { pid: s(pid), name: '(job not found)', address: '' }; };
  if (op === 'list') {
    const l = listOf(await deps.kv.kvGet(KEY));
    return { ok: true, requests: Object.keys(l).map(function(k){ return l[k]; }).filter(function(r){ return !!r && ((r.status !== 'removed' && r.status !== 'declined') || (Date.now() - Date.parse(r.doneAt || r.at || 0) < 14 * 864e5)); })
      .sort(function(a, b){ return s(b.at).localeCompare(s(a.at)); }).slice(0, 200)
      .map(function(r){ return { id: r.id, status: r.status, subId: r.subId, subName: r.subName, typed: r.addr, address: r.addrLine, f: r.f, at: r.at, job: r.pid ? name(r.pid) : null, cand: arr(r.cand).map(name), entryId: s(r.entryId), doneBy: s(r.doneBy), doneAt: s(r.doneAt) }; }) };
  }
  const id = s(body.id); if (!/^SJ[a-z0-9]{6,40}$/.test(id)) throw deps.Fail(400, 'Bad request');
  const cur = listOf(await deps.kv.kvGet(KEY))[id];
  if (!cur) throw deps.Fail(404, 'That request is gone.');
  const now = new Date().toISOString();
  if (op === 'place') {
    if (cur.status !== 'pending') throw deps.Fail(409, 'That one is not waiting any more.');
    const p = projects.find(function(x){ return s(x.id) === s(body.pid); });
    if (!p || !activeJob(p)) throw deps.Fail(400, 'Pick an active job.');
    const sub = deps.subOf(cur.subId);
    if (!sub || subWhy(sub)) throw deps.Fail(409, 'That sub is not approved (blocked, pending or archived) — nothing was placed.');
    const rec = Object.assign({}, cur, { status: 'placed', pid: s(p.id), job: clip(p.name, 120), doneBy: me, doneAt: now });
    await save(deps, rec);
    let entry = null; try { entry = await deps.placeSave(sub, p, rec.f); } catch (e) { entry = null; }
    if (entry && entry.id) { rec.entryId = s(entry.id); await save(deps, rec); }
    try { await deps.resolveCard(cardKey(rec), 'approved', 'placed on ' + clip(p.name, 60), me); } catch (e) {}
    try { await deps.addEvent('selfjob', sub, s(p.id), { op: 'placed', reqId: rec.id, by: me }); } catch (e) {}
    return { ok: true, request: { id: rec.id, status: rec.status, job: name(p.id), entryId: s(rec.entryId) } };
  }
  if (op === 'remove' || op === 'decline') {
    if (op === 'remove' && cur.status !== 'attached' && cur.status !== 'placed') throw deps.Fail(409, 'That sub is not on a job from this request.');
    if (op === 'decline' && cur.status !== 'pending') throw deps.Fail(409, 'That one is not waiting any more.');
    const rec = Object.assign({}, cur, { status: op === 'remove' ? 'removed' : 'declined', doneBy: me, doneAt: now, note: clip(body.note, 300) });
    await save(deps, rec);
    if (op === 'remove' && rec.entryId) { try { await deps.cancelEntry(rec.entryId, me); } catch (e) {} }
    if (op === 'decline') { try { await deps.resolveCard(cardKey(rec), 'rejected', 'not placed', me); } catch (e) {} }
    try { const sub = deps.subOf(cur.subId) || { id: cur.subId, name: cur.subName }; await deps.addEvent('selfjob', sub, rec.pid || null, { op: rec.status, reqId: rec.id, by: me }); } catch (e) {}
    return { ok: true, request: { id: rec.id, status: rec.status } };
  }
  throw deps.Fail(400, 'Bad request');
}

/* the Approvals card's own code (apprinbox act → handler): ✖ Reject = decline; ✅ Approve = place when there is exactly one candidate */
async function onInboxDecision(card, dec, who){
  const meta = (card && card.meta) || {}, PA = require('../portal-access.js');
  if (!PA._selfjobStaff) return { ok: false, error: 'not ready' };
  const me = s(who && who.name) || low(who && who.email);
  if (dec === 'rejected') return PA._selfjobStaff({ op: 'decline', id: s(meta.reqId), note: 'Rejected in Approvals' }, who, me).catch(function(e){ return { ok: false, error: s(e && e.message) }; });
  if (dec === 'approved' && arr(meta.cand).length === 1) return PA._selfjobStaff({ op: 'place', id: s(meta.reqId), pid: s(meta.cand[0]) }, who, me).catch(function(e){ return { ok: false, error: s(e && e.message) }; });
  return { ok: false, error: 'Pick the job in Schedule → 📅 Sub schedules → 🧰 Self-added.' };
}

module.exports = { KEY, DAY_MAX, subWhy, addrOf, addrLine, activeJob, match, attachedPids, subView, crewEmails, partner, staff, onInboxDecision, cardOf, mineOut };
