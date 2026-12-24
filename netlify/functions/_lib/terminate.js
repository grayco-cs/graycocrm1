/* ── GrayCo — TERMINATE an employee by text (patch TERMINATE) ──────────────────────────────────────────────────────────
   Owner (12/8): "If [an Owner] says to terminate employee in the GrayCo text it means to archive their account; all jobs and stuff
   they are working on gets sent directly to admin for them to assign, and the employee is locked out of his accounts immediately."
   ("admin" = the Owners.) Gated by ROLE, never by a name: only a text from the cell of an Owner (gc_staff Owner tier, exec.js).

     TERMINATE <first name | full name>   (also "terminate employee <name>"; any case)
       · one active employee must match (else: "which one?" with title + first name + last initial — nothing done);
         never an Owner, never the Owner who texted.
       · at once: the full lock (exec.js lockOut — Team access off, sign-in banned, every session ended, their API codes / portal
         sessions / Google connection off; before docs/executive-role.sql what cannot be done is skipped and named);
         the people-list record ARCHIVED (status terminated, inactive, departed — kept with its history, never deleted);
         every OPEN thing assigned to them is taken off them and put on the Owners' "To assign" list (gc_kv gc_owner_assign;
         ⚙ Admin → 📥 To assign; one Owner To-Do on the phone): open jobs (PM / APM / super / foreman / estimator), open leads
         (the Leads list and the lead inbox), open to-dos, estimates in progress, approvals waiting on them (→ the Owners' step),
         scheduled items from today on. Each record keeps who it was (termAssign.was) for history and UNDO. Closed / finished
         items are not touched.
       · the Owner gets the summary + "Reply UNDO <code> within 24 h"; the other Owner(s) one text. Never a customer or a sub.
     UNDO <code>   (an Owner, within 24 h) → unlocked (Team access + sign-in; codes / portal / Google stay off — an Owner
                   re-issues), the record active again, and every item nobody has reassigned since given back.
   Everything is written to the Executive audit log (gc_exec_audit) when that table exists.

   API: smsTerminate(phone, body, send, sid) → null (not this text / not an Owner's cell) | { handled, … }
        terminate(ownerEmail, query, opt) · undo(ownerEmail, code) · list() · assign(byEmail, id, personEmail) · KINDS */
'use strict';
const crypto = require('crypto');
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function norm(v){ return low(v).replace(/[^a-z0-9]/g, ''); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } if (v && !Array.isArray(v) && Array.isArray(v.v)) v = v.v; return Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function phone10(v){ const d = s(v).replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? d.slice(1) : d.slice(-10); }
function clip(v, n){ v = s(v).replace(/\s+/g, ' '); return v.length > n ? v.slice(0, n - 1) + '…' : v; }
function namesOf(v){ return (Array.isArray(v) ? v : s(v).split(/\s*[,;&]\s*/)).map(s).filter(Boolean); }
function E(){ return require('./exec.js'); }

const Q_KEY = 'gc_owner_assign', T_KEY = 'gc_terminations', TASKS = 'gc_office_tasks', APPR = 'gc_approval_queue', INBOX = 'gc_lead_inbox';
const UNDO_MS = 24 * 3600e3;
const WHERE = 'CRM → ⚙ Admin → 📥 To assign';

/* the seams a test replaces (the rest goes through exec.js's: Supabase, the people list, the Owners' texts) */
const _D = {
  now: () => E()._D.now(),
  sleep: ms => new Promise(r => setTimeout(r, ms)),
  inboxCas: (fn) => require('../bid-inbox.js')._lib.kvCas(INBOX, fn)
};
function nowIso(){ return new Date(_D.now()).toISOString(); }
function sb(path, opts){ return E()._D.sb(path, opts); }

/* ── gc_kv lists: read → change → write only if nobody wrote in between (compare-and-set on updated_at). A big list kept in
   pieces (<key>__manifest + <key>__chunkN, the CRM's format) is changed piece by piece; a list kept as JSON text stays text. ── */
function parse(v){ if (typeof v === 'string') { try { return { v: JSON.parse(v), str: true }; } catch (e) { return { v: null, str: true }; } } return { v, str: false }; }
async function kvRows(keys){
  const r = await sb('gc_kv?select=key,value,updated_at&key=in.(' + keys.map(k => '"' + k + '"').join(',') + ')');
  if (!r.ok) throw new Error('gc_kv read ' + r.status);
  const out = {}; arr(await r.json()).forEach(x => { if (x && x.key) out[x.key] = x; }); return out;
}
async function readParts(key){
  const m = await kvRows([key, key + '__manifest']), mr = m[key + '__manifest'], man = obj(mr && parse(mr.value).v);
  let names = [key];
  if (man.chunked && +man.count > 0 && (!m[key] || s(mr.updated_at) >= s(m[key].updated_at))) { names = []; for (let i = 0; i < Math.min(+man.count, 60); i++) names.push(key + '__chunk' + i); }
  const rows = names.length === 1 && names[0] === key ? m : await kvRows(names);
  return names.map(k => { const row = rows[k]; if (!row) return { key: k, exists: false, list: [], at: '', str: false };
    const p = parse(row.value); if (p.v != null && !Array.isArray(p.v)) throw new Error(k + ' is not a list');
    return { key: k, exists: true, list: Array.isArray(p.v) ? p.v : [], at: s(row.updated_at), str: p.str }; });
}
async function writePart(part, list){
  const value = part.str ? JSON.stringify(list) : list, at = nowIso();
  if (!part.exists) { const r = await sb('gc_kv', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ key: part.key, value, updated_at: at }) }); return r.ok; }
  const r = await sb('gc_kv?key=eq.' + encodeURIComponent(part.key) + '&updated_at=eq.' + encodeURIComponent(part.at), { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ value, updated_at: at }) });
  if (!r.ok) return false; const rows = await r.json().catch(() => []); return Array.isArray(rows) && rows.length === 1;
}
/* a piece was changed: the manifest gets its new fingerprint (else every computer takes the list for a half-saved one and keeps its own copy) */
async function refitMan(key, i, was, next){
  for (let t = 0; t < 4; t++) {
    const row = (await kvRows([key + '__manifest']))[key + '__manifest']; if (!row) return; const p = parse(row.value), b = [], a = []; b[i] = was; a[i] = next;
    if (await writePart({ key: key + '__manifest', exists: true, at: s(row.updated_at), str: p.str }, require('./kvpieces.js').refit(obj(p.v), b, a))) return; await _D.sleep(100);
  }
}
/* per record: fn(rec) → { rec, info } (changed) | { info } (already done, no write) | null. Idempotent, so a retry after a
   half-written set of pieces finds what it already did (its termAssign mark) and carries on. */
async function updateRecs(key, fn){
  for (let tries = 0; tries < 5; tries++) {
    const parts = await readParts(key), infos = []; let ok = true, any = false;
    for (const part of parts) {
      let hit = false;
      const next = part.list.map(r => { if (!r || typeof r !== 'object') return r; const x = fn(r); if (!x) return r; if (x.info) infos.push(x.info); if (x.rec) { hit = true; return x.rec; } return r; });
      if (hit) { any = true; if (!(await writePart(part, next))) { ok = false; break; } const n = /__chunk(\d+)$/.exec(part.key); if (n) await refitMan(key, +n[1], part.list, next); }
    }
    if (ok) return { ok: true, infos, changed: any };
    await _D.sleep(120 + 200 * tries);
  }
  return { ok: false, infos: [], error: 'busy' };
}
/* the whole (small, one-row) list: fn(list) → new list | null (nothing to write) */
async function updateWhole(key, fn){
  for (let tries = 0; tries < 5; tries++) {
    const part = (await readParts(key))[0], next = fn(part.list.slice());
    if (!next) return { ok: true, list: part.list, unchanged: true };
    if (part.key !== key) return { ok: false, error: key + ' is kept in pieces' };
    if (await writePart(part, next)) return { ok: true, list: next };
    await _D.sleep(120 + 200 * tries);
  }
  return { ok: false, error: 'busy' };
}
async function readList(key){ try { const p = await readParts(key); return [].concat.apply([], p.map(x => x.list)).filter(x => x && typeof x === 'object'); } catch (e) { return []; } }

/* ── who ── */
function isActiveUser(u){ try { if (!require('./people.js').isActive(u)) return false; } catch (e) { if (!u || u.active === false) return false; } return !E().letGo(u) && u.deleted !== true; }
function titleOf(u, row){
  const t = s(u && (u.title || u.jobTitle || u.position)) || s(row && row.exec_title) || s(u && u.role) || 'Employee';
  return clip(t.replace(/\b\w/g, c => c.toUpperCase()), 40);
}
function firstOf(u){ return s(u && u.name).split(/\s+/)[0] || low(u && u.email).split('@')[0]; }
function lastInitial(u){ const p = s(u && u.name).split(/\s+/); return p.length > 1 ? p[p.length - 1].charAt(0).toUpperCase() + '.' : ''; }
function samePerson(v, P){ const n = norm(v); if (!n) return false; return (!!P.n && n === P.n) || (!!P.email && low(v) === P.email); }
/* the Owners (by tier, exec.js) — their e-mails and cells */
async function ownersNow(pp){
  const rows = await E().staffRows(), users = arr(pp.users);
  const emails = rows.map(E().tierOf).filter(t => t.owner && t.active).map(t => t.email)
    .filter(e => !E().letGo(users.find(u => low(u.email) === e)));
  return { emails, rows };
}
function cellsOf(u){ return [u.phone, u.cell, u.mobile, u.cellPhone].map(phone10).filter(p => p.length === 10); }
/* is this person an Owner? (the gc_staff tier; the people list's admin / owner role or "Owner 1 / 2" title, an Executive excepted) */
function isOwnerPerson(u, rows, ownerEmails){
  const e = low(u.email), row = rows.find(r => low(r.email) === e);
  if (e && ownerEmails.indexOf(e) >= 0) return true;
  if (row && E().tierOf(row).owner) return true;
  if (low(u.adminTier) === 'executive' || (row && low(row.admin_tier) === 'executive')) return false;
  return /^(admin|owner)$/i.test(s(u.role)) || low(u.payType) === 'owner' || /\bowner\s*[12]?\b/i.test(s(u.title) + ' ' + s(u.jobTitle));
}
/* "TERMINATE <name>": the full name first, then the first name, then the last name — one active person or none */
function findPeople(users, q){
  q = low(q).replace(/[^a-z0-9@.\s'-]/g, ' ').replace(/\s+/g, ' ').trim(); if (!q) return [];
  const act = arr(users).filter(u => s(u.name) && isActiveUser(u));
  const tries = [u => low(u.name) === q, u => low(u.email) === q || low(u.email).split('@')[0] === q, u => low(u.name).split(' ')[0] === q,
    u => low(u.name).split(' ').slice(-1)[0] === q, u => { const p = low(u.name).split(' '); return p.length > 1 && (p[0] + ' ' + p[p.length - 1].charAt(0)) === q.replace(/\.$/, ''); }];
  for (const f of tries) { const hit = act.filter(f); if (hit.length) return hit; }
  return [];
}

/* ── what is "theirs" and still open ── */
const CLOSED_JOB = /\b(lost|dead|cancel+ed|cancel|void|declined?|archived?|deleted|duplicate|test)\b|complet|closed|paid\s*in\s*full|^paid$|warranty|finished|^done$/i;
const CLOSED_LEAD = /won|lost|dead|converted|declined|archived|closed|junk|spam|deleted/i;
const CLOSED_EST = /sent|signed|accepted|approved|won|lost|declined|void|rejected|archived|deleted|presented|delivered|superseded/i;
function today(){ return new Date(_D.now() - 6 * 3600e3).toISOString().slice(0, 10); }   /* Central (close enough for "from today on") */
const KINDS = {
  job: { key: 'projects', names: ['pm', 'projectManager', 'pmName', 'superintendent', 'super', 'foreman', 'estimator'], lists: ['apm'],
    emails: { pm: 'pmEmail', projectManager: 'pmEmail', pmName: 'pmEmail', superintendent: 'superintendentEmail', super: 'superEmail', foreman: 'foremanEmail', estimator: 'estimatorEmail' },
    open: r => !(r.deleted === true || r._deleted || r.tombstoned || r.recordOnly) && !CLOSED_JOB.test(s(r.status || r.stage)) && low(r.jobStage) !== 'complete',
    label: r => clip([s(r.autoPO || r.po || r.poNumber), s(r.name || r.address)].filter(Boolean).join(' '), 70), fe: true },
  lead: { key: 'leads', names: ['pm', 'estimator', 'assignedTo', 'owner'], lists: [], emails: { pm: 'pmEmail', estimator: 'estimatorEmail', assignedTo: 'assignedToEmail' },
    open: r => !(r.deleted === true || r._deleted) && !CLOSED_LEAD.test(s(r.stage) + ' ' + s(r.status)),
    label: r => clip(s(r.name || r.client || r.title || r.address), 70), fe: true },
  estimate: { key: 'estimates', names: ['estimator', 'pm', 'assignedTo'], lists: [], emails: { estimator: 'estimatorEmail', pm: 'pmEmail', assignedTo: 'assignedToEmail' },
    open: r => !(r.deleted === true || r._deleted) && !CLOSED_EST.test(s(r.status)) && !s(r.sentAt) && !r.signedAt,
    label: r => clip(s(r.name || r.title || r.client || r.id), 70) },
  schedule: { key: 'schedule', names: ['assignee', 'assignedTo', 'superintendent', 'foreman', 'crewLead', 'pm'], lists: [], emails: { assignee: 'assigneeEmail', assignedTo: 'assignedToEmail' },
    open: r => !(r.deleted === true || r._deleted || r.done === true || r.completed === true || /done|complete|cancel/i.test(s(r.status))) && (!s(r.date || r.start) || s(r.date || r.start).slice(0, 10) >= today()),
    label: r => clip(s(r.title || r.name || 'Scheduled item') + (s(r.date || r.start) ? ' · ' + s(r.date || r.start).slice(0, 10) : ''), 70) }
};
/* take them off one record of a kind → { rec, info } | null */
function clearRec(kind, r, P, code, at){
  const K = KINDS[kind]; if (!s(r.id)) return null;
  if (r.termAssign && r.termAssign.code === code) return { info: infoOf(kind, r, r.termAssign.was) };   /* done on an earlier try */
  if (!K.open(r)) return null;
  const was = {}, out = Object.assign({}, r);
  K.names.forEach(f => { const em = K.emails[f];
    /* POSTEAM: a field naming several people ("PM A, PM B" — two PMs on one job) loses only this person; the others stay on it */
    const many = namesOf(r[f]); if (many.length > 1 && many.some(n => samePerson(n, P))) { was[f] = r[f]; out[f] = many.filter(n => !samePerson(n, P)).join(', '); if (em && P.email && low(r[em]) === P.email) { was[em] = r[em]; out[em] = ''; } return; }
    if ((s(r[f]) && samePerson(r[f], P)) || (em && P.email && low(r[em]) === P.email && s(r[f]))) { was[f] = r[f]; out[f] = ''; if (em && em in r) { was[em] = r[em]; out[em] = ''; } } });
  /* POSTEAM: a lead's second people (coAssignees: [{ name, email }]) — only this person comes off */
  if (Array.isArray(r.coAssignees) && r.coAssignees.some(c => c && (samePerson(c.name, P) || (P.email && low(c.email) === P.email)))) { was.coAssignees = r.coAssignees; out.coAssignees = r.coAssignees.filter(c => !(c && (samePerson(c.name, P) || (P.email && low(c.email) === P.email)))); }
  Object.keys(K.emails).forEach(f => { const em = K.emails[f]; if (P.email && low(r[em]) === P.email && !(em in was)) { was[em] = r[em]; out[em] = ''; } });
  K.lists.forEach(f => { const l = namesOf(r[f]); if (l.some(n => samePerson(n, P))) { was[f] = r[f]; out[f] = l.filter(n => !samePerson(n, P)).join(', '); } });
  if (!Object.keys(was).length) return null;
  out.termAssign = { code, at, was, wasName: P.name, wasEmail: P.email };
  out.updatedAt = at; if ('savedAt' in r || kind === 'job') out.savedAt = at;
  if (K.fe) { const fe = Object.assign({}, obj(r._fe)); Object.keys(was).forEach(f => { if (K.lists.indexOf(f) < 0 && f !== 'coAssignees') fe[f] = { v: s(out[f]), at, by: 'Owner (text): terminated', was: [s(was[f])].filter(Boolean) }; }); out._fe = fe; }
  return { rec: out, info: infoOf(kind, r, was) };
}
const ROLE_LABEL = { pm: 'PM', projectManager: 'PM', pmName: 'PM', superintendent: 'Superintendent', super: 'Superintendent', foreman: 'Foreman', estimator: 'Estimator', apm: 'APM',
  assignedTo: 'Assigned', owner: 'Lead owner', coAssignees: 'Second person', assignee: 'Assigned', crewLead: 'Crew lead', assignees: 'To-do', step: 'Approver' };
function infoOf(kind, r, was){
  const store = kind === 'inbox' ? INBOX : kind === 'todo' ? TASKS : kind === 'approval' ? APPR : KINDS[kind].key;
  const label = kind === 'todo' ? clip(r.label, 70) : kind === 'approval' ? clip((s(r.title) || s(r.kind).replace(/_/g, ' ')) + (s(r.jobName) ? ' — ' + s(r.jobName) : ''), 70) : kind === 'inbox' ? clip(s(r.title || r.address), 70) : KINDS[kind].label(r);
  const roles = []; Object.keys(was).forEach(f => { const l = ROLE_LABEL[f]; if (l && roles.indexOf(l) < 0) roles.push(l); });
  return { kind, store, recId: s(r.id), label, roles, fields: Object.keys(was), pid: s(r.pid || r.projectId || r.jobId || (kind === 'job' ? r.id : '')) };
}

/* ── the Owners' "To assign" list (gc_kv gc_owner_assign) and the termination record (gc_kv gc_terminations) ── */
function qid(code, i){ return 'OA_' + code + '_' + i.kind + '_' + i.recId.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60); }
async function audit(actor, action, target, detail){
  try { await sb('gc_exec_audit', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ actor_email: low(actor) || 'owner-sms', action: s(action).slice(0, 40), target: s(target).slice(0, 200), cnt: +((detail && detail.n) || 0) || 0, detail: detail || {} }) }); } catch (e) {}
}
function newCode(taken){ const abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; for (let i = 0; i < 50; i++) { const b = crypto.randomBytes(4); let c = 'T'; for (let j = 0; j < 4; j++) c += abc[b[j] % abc.length]; if (taken.indexOf(c) < 0) return c; } return 'T' + Date.now().toString(36).slice(-4).toUpperCase(); }
function counts(items){ const c = { job: 0, lead: 0, todo: 0, estimate: 0, approval: 0, schedule: 0 }; items.forEach(i => { const k = i.kind === 'inbox' ? 'lead' : i.kind; c[k] = (c[k] || 0) + 1; }); return c; }
function plural(n, one, many){ return n + ' ' + (n === 1 ? one : (many || one + 's')); }
function countText(c){   /* "2 jobs / 1 lead / 0 to-dos" + any estimate / approval / scheduled item there was */
  const parts = [plural(c.job, 'job'), plural(c.lead, 'lead'), plural(c.todo, 'to-do')];
  if (c.estimate) parts.push(plural(c.estimate, 'estimate')); if (c.approval) parts.push(plural(c.approval, 'approval')); if (c.schedule) parts.push(plural(c.schedule, 'scheduled item'));
  return parts.join(' / ');
}

/* ── TERMINATE ── */
async function terminate(ownerEmail, query, opt){
  opt = opt || {}; ownerEmail = low(ownerEmail);
  const pp = await E()._D.people(), users = arr(pp.users), { emails: ownerEmails, rows } = await ownersNow(pp);
  if (ownerEmails.indexOf(ownerEmail) < 0) return { ok: false, status: 403, error: 'Only an Owner can terminate an employee.' };
  const hit = findPeople(users, query);
  if (!hit.length) return { ok: false, status: 404, reply: 'GrayCo: no active employee matches "' + clip(query, 40) + '". Nothing was done.' };
  if (hit.length > 1) return { ok: false, status: 409, many: hit.length, reply: 'GrayCo: which one? ' + hit.slice(0, 6).map(u => titleOf(u, rows.find(r => low(r.email) === low(u.email))) + ' ' + firstOf(u) + (lastInitial(u) ? ' ' + lastInitial(u) : '')).join(' · ') + '. Reply TERMINATE <full name>. Nothing was done.' };
  const u = hit[0], email = low(u.email), row = rows.find(r => low(r.email) === email) || null;
  const title = titleOf(u, row), first = firstOf(u);
  if (email && email === ownerEmail) return { ok: false, status: 400, reply: 'GrayCo: you cannot terminate yourself. Nothing was done.' };
  if (isOwnerPerson(u, rows, ownerEmails)) return { ok: false, status: 403, reply: 'GrayCo: ' + first + ' is an Owner — an Owner cannot be terminated by text. Nothing was done.' };
  const at = nowIso(), notDone = [];
  const past = await readList(T_KEY), code = newCode(past.map(x => s(x.code)));
  const P = { name: s(u.name), n: norm(u.name), email: (email && /@/.test(email)) ? email : '' };

  /* 1. locked out — at once */
  let lock = null;
  if (P.email) { try { lock = await E().lockOut(P.email, 'terminated'); (lock.notDone || []).forEach(x => notDone.push(x)); } catch (e) { notDone.push('the lock-out did not finish (' + s(e && e.message).slice(0, 60) + ')'); } }
  else notDone.push('no e-mail on file: no sign-in to lock');
  let mkt = null;
  if (lock && lock.row && lock.row.mkt_active === true) { try { const r = await sb('gc_staff?email=eq.' + encodeURIComponent(P.email), { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ mkt_active: false }) }); mkt = r.ok; } catch (e) { mkt = false; } }

  /* 2. the people-list record archived (kept, never deleted) */
  let archived = false;
  try { const w = await updateRecs('users', r => {
      if (!((s(u.id) && s(r.id) === s(u.id)) || (P.email && low(r.email) === P.email))) return null;
      if (r.termArchive && r.termArchive.code === code) return { info: 1 };
      return { rec: Object.assign({}, r, { status: 'terminated', active: false, departed: true, terminated: true, terminatedAt: at, terminatedBy: 'Owner (text)', departedAt: r.departedAt || at, updatedAt: at,
        termArchive: { code, at, by: ownerEmail, was: { status: r.status == null ? '' : r.status, active: r.active !== false, departed: !!r.departed, terminated: !!r.terminated } } }), info: 1 }; });
    archived = w.ok && w.infos.length > 0; } catch (e) {}
  if (!archived) notDone.push('the employee record could not be archived (try again in the CRM)');

  /* 3. everything open that is theirs → off them, onto the Owners' list */
  const items = [];
  for (const kind of Object.keys(KINDS)) {
    try { const w = await updateRecs(KINDS[kind].key, r => clearRec(kind, r, P, code, at)); if (w.ok) w.infos.forEach(i => items.push(i)); else notDone.push(kind + 's could not be moved (busy — try again)'); }
    catch (e) { notDone.push(kind + 's could not be read'); }
  }
  /* the lead inbox (open leads not yet in the Leads list) */
  try { const got = []; await _D.inboxCas(v => { const l = arr(v); let ch = false; got.length = 0;
      l.forEach((x, k) => { if (!x || !s(x.id)) return;
        if (x.termAssign && x.termAssign.code === code) { got.push(infoOf('inbox', x, x.termAssign.was)); return; }
        if (!(x.status === 'new' || x.status === 'imported')) return;
        const was = {};
        if ((s(x.pm) && samePerson(x.pm, P)) || (P.email && low(x.pmEmail) === P.email)) { was.pm = x.pm; was.pmEmail = x.pmEmail; }
        if ((s(x.estimator) && samePerson(x.estimator, P)) || (P.email && low(x.estimatorEmail) === P.email)) { was.estimator = x.estimator; was.estimatorEmail = x.estimatorEmail; }
        if (!Object.keys(was).length) return;
        const y = Object.assign({}, x); Object.keys(was).forEach(f => { y[f] = ''; }); y.termAssign = { code, at, was, wasName: P.name, wasEmail: P.email }; y.rev = (+x.rev || 1) + 1; y.updatedAt = at;
        l[k] = y; ch = true; got.push(infoOf('inbox', x, was)); });
      return ch ? l : undefined; });
    got.forEach(i => items.push(i)); } catch (e) {}
  /* approvals waiting on them (the PM step) → the Owners' step */
  try { const w = await updateRecs(APPR, x => {
      if (x.termAssign && x.termAssign.code === code) return { info: infoOf('approval', x, x.termAssign.was) };
      if (x.status !== 'waiting' || x.step !== 'pm' || !((s(x.pm) && samePerson(x.pm, P)) || (P.email && low(x.pmEmail) === P.email))) return null;
      const was = { pm: x.pm, pmEmail: x.pmEmail, step: x.step, steps: x.steps };
      const steps = arr0(x.steps).filter(z => z !== 'pm'); if (!steps.length) steps.push('admin');
      return { rec: Object.assign({}, x, { pm: '', pmEmail: '', steps, step: steps[0], updatedAt: at, termAssign: { code, at, was, wasName: P.name, wasEmail: P.email } }), info: infoOf('approval', x, was) }; });
    if (w.ok) w.infos.forEach(i => items.push(i)); } catch (e) {}
  /* to-dos: off them; one left with nobody → the Owners'. + ONE Owner To-Do for the whole list (that is what the phone shows) */
  const todoId = 'TERM_' + code;
  try {
    const got = [];
    const w = await updateWhole(TASKS, l => {
      got.length = 0; let ch = false;
      const out = l.map(t => {
        if (!t || typeof t !== 'object' || t.done || !s(t.id)) return t;
        if (t.termAssign && t.termAssign.code === code) { if (t.termAssign.moved) got.push(infoOf('todo', t, t.termAssign.was)); return t; }
        const as = Array.isArray(t.assignees) ? t.assignees.map(low) : [];
        const mine = (P.email && as.indexOf(P.email) >= 0) || (P.email && low(t.assigneeEmail) === P.email) || (s(t.assignee) && samePerson(t.assignee, P));
        if (!mine) return t;
        const was = { assignees: t.assignees, assignee: t.assignee, assigneeEmail: t.assigneeEmail }, rest = as.filter(e => e !== P.email);
        const moved = !rest.length;
        const y = Object.assign({}, t, { assignees: moved ? ownerEmails.slice() : rest, assignee: moved ? 'Owners — to assign' : (samePerson(t.assignee, P) ? '' : t.assignee), assigneeEmail: moved || low(t.assigneeEmail) === P.email ? '' : t.assigneeEmail,
          updatedAt: at, termAssign: { code, at, was, moved, wasName: P.name, wasEmail: P.email } });
        ch = true; if (moved) got.push(infoOf('todo', t, was)); return y; });
      const n = items.length + got.length;
      if (n && !out.some(t => t && t.id === todoId)) {
        out.push({ id: todoId, label: '👤 Pick who takes over ' + title + ' ' + first + '’s work (' + plural(n, 'item') + ')', note: title + ' ' + first + ' was terminated by text. Their open work waits for an Owner: ' + WHERE + ' (one tap per item). UNDO ' + code + ' within 24 h reverses it.',
          addedBy: 'GrayCo text', addedAt: at, updatedAt: at, done: false, assignees: ownerEmails.slice(), assignee: 'Owners', shared: true, personal: false, kind: 'term_assign', termCode: code });
        ch = true;
      }
      return ch ? out : null;
    });
    if (w.ok) got.forEach(i => items.push(i)); else notDone.push('to-dos could not be moved (busy — try again)');
  } catch (e) { notDone.push('to-dos could not be read'); }

  /* 4. the list and the record */
  const qItems = items.map(i => Object.assign({ id: qid(code, i), code, at, status: 'open', wasName: P.name, wasEmail: P.email, wasTitle: title, wasFirst: first }, i));
  try { const w = await updateWhole(Q_KEY, l => { const have = {}; l.forEach(x => { if (x && x.id) have[x.id] = 1; }); const add = qItems.filter(x => !have[x.id]); return add.length ? l.concat(add) : null; }); if (!w.ok) notDone.push('the To assign list could not be saved'); } catch (e) { notDone.push('the To assign list could not be saved'); }
  const c = counts(items);
  const rec = { code, at, by: ownerEmail, sid: s(opt.sid), email: P.email, userId: s(u.id), name: P.name, first, title, counts: c, n: items.length, todoId,
    lock: lock ? { staffOff: lock.staffOff, banned: lock.banned, sessions: lock.cut && lock.cut.sessions, codes: lock.cut && lock.cut.codes, portal: lock.cut && lock.cut.portal, google: lock.cut && lock.cut.google, wasActive: !!(lock.row && lock.row.active !== false), wasMkt: !!(lock.row && lock.row.mkt_active === true) } : null,
    mktOff: mkt, archived, notDone, status: 'done' };
  try { await updateWhole(T_KEY, l => l.concat([rec]).slice(-200)); } catch (e) {}
  await audit(ownerEmail, 'terminate', P.email || P.name, { n: items.length, code, counts: c, notDone, archived, lock: rec.lock });

  const what = 'locked out, account archived, ' + countText(c) + ' moved to you to assign (' + WHERE + ').';
  const reply = clip('GrayCo: ' + title + ' ' + first + ' terminated: ' + what + (notDone.length ? ' Not done: ' + notDone.join('; ') + '.' : '') + ' Reply UNDO ' + code + ' within 24 h to reverse.', 600);
  const others = ownerEmails.filter(e => e !== ownerEmail);
  if (others.length) { try { await E()._D.text(others, 'GrayCo OWNER ALERT — ' + title + ' ' + first + ' was terminated by an Owner (text): ' + what + ' UNDO ' + code + ' within 24 h reverses it.'); } catch (e) {} }
  return { ok: true, code, email: P.email, name: P.name, title, first, counts: c, items: qItems, archived, lock: rec.lock, notDone, reply };
}
function arr0(v){ return Array.isArray(v) ? v.slice() : []; }

/* ── UNDO <code> (24 h) ── */
function restoreFields(r, was){ const out = Object.assign({}, r); Object.keys(was).forEach(f => { out[f] = was[f] == null ? '' : was[f]; }); return out; }
async function undo(ownerEmail, code){
  ownerEmail = low(ownerEmail); code = s(code).toUpperCase();
  const pp = await E()._D.people(), { emails: ownerEmails } = await ownersNow(pp);
  if (ownerEmails.indexOf(ownerEmail) < 0) return { ok: false, status: 403, error: 'Only an Owner can undo a termination.' };
  const recs = await readList(T_KEY), rec = recs.filter(x => s(x.code) === code).pop();
  if (!rec) return { ok: false, status: 404, reply: 'GrayCo: no termination with the code ' + code + '. Nothing changed.' };
  if (rec.status === 'undone') return { ok: false, status: 409, reply: 'GrayCo: ' + code + ' was already undone.' };
  if (_D.now() - Date.parse(rec.at) > UNDO_MS) return { ok: false, status: 410, reply: 'GrayCo: ' + code + ' is more than 24 h old — undo it in the CRM (Employees, 💎 Team access, 👑 Owners & Executives). Nothing changed.' };
  const at = nowIso(), notDone = [];
  /* the record back first (an Executive's unlock refuses while the people list says terminated) */
  try { const w = await updateRecs('users', r => { if (!(r.termArchive && r.termArchive.code === code)) return null; if (r.termArchive.undoneAt) return { info: 1 };
      const was = obj(r.termArchive.was);
      return { rec: Object.assign({}, r, { status: s(was.status) || 'active', active: was.active !== false, departed: !!was.departed, terminated: !!was.terminated, terminatedAt: '', updatedAt: at, termArchive: Object.assign({}, r.termArchive, { undoneAt: at, undoneBy: ownerEmail }) }), info: 1 }; });
    if (!(w.ok && w.infos.length)) notDone.push('the employee record could not be restored'); } catch (e) { notDone.push('the employee record could not be restored'); }
  let un = null;
  if (rec.email && rec.lock) {
    try { un = await E().unlockOut(rec.email); (un.notDone || []).filter(x => rec.lock.staffOff || !/Team access/.test(x)).forEach(x => notDone.push(x)); } catch (e) { notDone.push('the sign-in could not be turned back on'); }
    /* they had no Team access before (e.g. the Marketing Manager profile): put the row back as it was */
    if (rec.lock.staffOff && !rec.lock.wasActive) { try { await sb('gc_staff?email=eq.' + encodeURIComponent(rec.email), { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(rec.lock.wasMkt ? { active: false, mkt_active: true } : { active: false }) }); } catch (e) {} }
  }
  /* the items nobody has reassigned since */
  const q = await readList(Q_KEY), mine = q.filter(x => x.code === code && x.status === 'open');
  const back = {}, kept = q.filter(x => x.code === code && x.status === 'assigned').length;
  const give = (store, f) => updateRecs(store, r => { if (!(r.termAssign && r.termAssign.code === code)) return null; if (r.termAssign.undoneAt) return { info: { id: s(r.id), back: !!r.termAssign.back } };
    const e = mine.find(x => x.store === store && x.recId === s(r.id)); if (!e) return null; const y = f(r); if (!y) return { rec: Object.assign({}, r, { termAssign: Object.assign({}, r.termAssign, { undoneAt: at, back: false }) }), info: { id: s(r.id), back: false } };
    y.termAssign = Object.assign({}, r.termAssign, { undoneAt: at, back: true }); y.updatedAt = at; return { rec: y, info: { id: s(r.id), back: true } }; });
  const stillEmpty = (r, was) => { const ta = obj(r.termAssign), P = { n: norm(ta.wasName), email: low(ta.wasEmail) };
    return Object.keys(was).every(f => f === 'apm' || /Email$/.test(f) || f === 'steps' || f === 'step' || f === 'coAssignees' || !s(r[f])
      || (namesOf(was[f]).length > 1 && s(r[f]) === namesOf(was[f]).filter(n => !samePerson(n, P)).join(', ')));   /* POSTEAM: the other people on it stayed */ };
  for (const kind of Object.keys(KINDS)) {
    const K = KINDS[kind];
    try { const w = await give(K.key, r => { const was = obj(r.termAssign.was); if (!stillEmpty(r, was)) return null;
        const y = restoreFields(r, was); if (K.fe) { const fe = Object.assign({}, obj(r._fe)); Object.keys(was).forEach(f => { if (K.lists.indexOf(f) < 0) fe[f] = { v: was[f] == null ? '' : was[f], at, by: 'Owner (text): undo' }; }); y._fe = fe; }
        if (was.savedAt === undefined && (kind === 'job' || 'savedAt' in r)) y.savedAt = at; return y; });
      w.infos.forEach(i => { back[K.key + '|' + i.id] = i.back; }); } catch (e) {}
  }
  try { await _D.inboxCas(v => { const l = arr(v); let ch = false; l.forEach((x, k) => { if (!(x && x.termAssign && x.termAssign.code === code) || x.termAssign.undoneAt) return; if (!mine.find(m => m.store === INBOX && m.recId === s(x.id))) return;
      const was = obj(x.termAssign.was), ok = stillEmpty(x, was); const y = ok ? restoreFields(x, was) : Object.assign({}, x); y.termAssign = Object.assign({}, x.termAssign, { undoneAt: at, back: ok }); y.rev = (+x.rev || 1) + 1; y.updatedAt = at; l[k] = y; ch = true; back[INBOX + '|' + s(x.id)] = ok; });
    return ch ? l : undefined; }); } catch (e) {}
  try { const w = await give(APPR, r => (r.status === 'waiting' && !s(r.pm)) ? restoreFields(r, obj(r.termAssign.was)) : null); w.infos.forEach(i => { back[APPR + '|' + i.id] = i.back; }); } catch (e) {}
  try { await updateWhole(TASKS, l => { let ch = false; const out = l.map(t => {
      if (t && t.id === rec.todoId && !t.done) { ch = true; return Object.assign({}, t, { done: true, doneAt: at, doneBy: 'UNDO by text', decidedBy: 'UNDO by text', updatedAt: at }); }
      if (!(t && t.termAssign && t.termAssign.code === code) || t.termAssign.undoneAt) return t;
      const was = obj(t.termAssign.was), cur = (Array.isArray(t.assignees) ? t.assignees : []).map(low).sort().join(','), untouched = !t.termAssign.moved || cur === ownerEmails.slice().sort().join(',');
      const ok = untouched && !t.done && (!t.termAssign.moved || !!mine.find(m => m.store === TASKS && m.recId === s(t.id)));
      ch = true; back[TASKS + '|' + s(t.id)] = ok;
      return ok ? Object.assign(restoreFields(t, was), { updatedAt: at, termAssign: Object.assign({}, t.termAssign, { undoneAt: at, back: true }) }) : Object.assign({}, t, { termAssign: Object.assign({}, t.termAssign, { undoneAt: at, back: false }) }); });
    return ch ? out : null; }); } catch (e) {}
  let given = 0;
  try { await updateWhole(Q_KEY, l => { let ch = false; const out = l.map(x => { if (!(x && x.code === code && x.status === 'open')) return x; ch = true; const b = back[x.store + '|' + x.recId] === true; if (b) given++; return Object.assign({}, x, { status: b ? 'undone' : 'kept', decidedAt: at, decidedBy: ownerEmail }); }); return ch ? out : null; }); } catch (e) {}
  try { await updateWhole(T_KEY, l => l.map(x => x && x.code === code ? Object.assign({}, x, { status: 'undone', undoneAt: at, undoneBy: ownerEmail, givenBack: given }) : x)); } catch (e) {}
  await audit(ownerEmail, 'terminate-undo', rec.email || rec.name, { n: given, code, notDone });
  const what = 'unlocked, account active again, ' + plural(given, 'item') + ' given back' + (kept || mine.length - given > 0 ? ' (' + plural(kept + (mine.length - given), 'item') + ' already reassigned stay)' : '') + '. API codes, portal and Google stay off — an Owner re-issues them.';
  const reply = clip('GrayCo: ' + code + ' undone — ' + rec.title + ' ' + rec.first + ' ' + what + (notDone.length ? ' Not done: ' + notDone.join('; ') + '.' : ''), 600);
  const others = ownerEmails.filter(e => e !== ownerEmail);
  if (others.length) { try { await E()._D.text(others, 'GrayCo OWNER ALERT — an Owner undid the termination of ' + rec.title + ' ' + rec.first + ' (' + code + '): ' + what); } catch (e) {} }
  return { ok: true, code, given, kept, unlocked: !!(un && un.ok), notDone, reply };
}

/* ── the text in (missed-call.js, right after "LOCK <code>"): null = not ours; the normal path goes on ── */
const TERM = /^\s*terminate\s+(?:employee\s+)?(.{2,60}?)\s*[.!]*\s*$/i, UNDO = /^\s*undo\s+#?(t[a-z0-9]{4})\s*[.!]*\s*$/i;
async function smsTerminate(ph, body, send, sid){
  const tm = TERM.exec(s(body)), um = tm ? null : UNDO.exec(s(body)); if (!tm && !um) return null;
  ph = phone10(ph); if (ph.length !== 10) return null;
  const pp = await E()._D.people(), users = arr(pp.users), { emails } = await ownersNow(pp);
  const owner = users.find(u => emails.indexOf(low(u.email)) >= 0 && cellsOf(u).indexOf(ph) >= 0);
  if (!owner) return null;   /* only an Owner's cell — anyone else's text goes on as a normal text */
  const reply = async t => { try { if (typeof send === 'function') await send(ph, t); } catch (e) {} };
  if (sid) { const past = await readList(T_KEY); if (past.some(x => s(x.sid) === s(sid))) return { handled: true, skipped: 'already handled' }; }
  if (um) { const r = await undo(owner.email, um[1]); await reply(r.reply || ('GrayCo: ' + s(r.error))); return { handled: true, undo: !!r.ok, code: um[1].toUpperCase() }; }
  const r = await terminate(owner.email, tm[1], { sid });
  await reply(r.reply || ('GrayCo: could not terminate — ' + s(r.error) + ' Nothing was done.'));
  return { handled: true, terminated: !!r.ok, code: r.code || '', many: r.many || 0 };
}

/* ── the CRM (exec-admin.js, Owners): the list, and "assign to …" ── */
async function list(){
  const q = await readList(Q_KEY), recs = await readList(T_KEY), pp = await E()._D.people();
  const people = arr(pp.users).filter(u => s(u.name) && isActiveUser(u)).map(u => ({ name: s(u.name), email: low(u.email), title: titleOf(u, null) })).sort((a, b) => a.name < b.name ? -1 : 1);
  return { open: q.filter(x => x.status === 'open'), recent: q.filter(x => x.status !== 'open').slice(-50), terminations: recs.slice(-20).map(x => ({ code: x.code, at: x.at, title: x.title, first: x.first, n: x.n, counts: x.counts, status: x.status, notDone: x.notDone || [] })), people };
}
async function assign(byEmail, id, personEmail){
  byEmail = low(byEmail); personEmail = low(personEmail);
  const q = await readList(Q_KEY), e = q.find(x => x.id === s(id));
  if (!e) return { ok: false, status: 404, error: 'Not on the list any more.' };
  if (e.status !== 'open') return { ok: false, status: 409, error: 'Already ' + (e.status === 'assigned' ? 'assigned' : 'given back') + '.' };
  const pp = await E()._D.people(), P = arr(pp.users).find(u => low(u.email) === personEmail && isActiveUser(u));
  if (!P) return { ok: false, status: 400, error: 'Pick an active person.' };
  const at = nowIso(), name = s(P.name);
  let w;
  const K = KINDS[e.kind];
  if (K) w = await updateRecs(K.key, r => { if (s(r.id) !== e.recId) return null; const y = Object.assign({}, r), was = obj(r.termAssign && r.termAssign.was);
    e.fields.forEach(f => { if (K.lists.indexOf(f) >= 0) { const l = namesOf(r[f]); if (!l.some(n => norm(n) === norm(name))) l.push(name); y[f] = l.join(', '); } else if (/Email$/.test(f)) y[f] = low(P.email); else y[f] = name; });
    if (K.fe) { const fe = Object.assign({}, obj(r._fe)); e.fields.forEach(f => { if (K.lists.indexOf(f) < 0) fe[f] = { v: /Email$/.test(f) ? low(P.email) : name, at, by: 'Owner: assigned (was terminated staff)' }; }); y._fe = fe; }
    y.termAssign = Object.assign({}, r.termAssign || {}, { assignedTo: name, assignedEmail: low(P.email), assignedAt: at, assignedBy: byEmail, was }); y.updatedAt = at; if (e.kind === 'job' || 'savedAt' in r) y.savedAt = at;
    return { rec: y, info: 1 }; });
  else if (e.kind === 'inbox') { let hit = 0; await _D.inboxCas(v => { const l = arr(v); l.forEach((x, k) => { if (x && s(x.id) === e.recId) { const y = Object.assign({}, x); if (e.fields.indexOf('pm') >= 0) { y.pm = name; y.pmEmail = low(P.email); } if (e.fields.indexOf('estimator') >= 0) { y.estimator = name; y.estimatorEmail = low(P.email); } y.assignedBy = 'Owner'; y.assignedAt = at; y.rev = (+x.rev || 1) + 1; y.updatedAt = at; l[k] = y; hit++; } }); return hit ? l : undefined; }); w = { ok: true, infos: hit ? [1] : [] }; }
  else if (e.kind === 'approval') w = await updateRecs(APPR, r => { if (s(r.id) !== e.recId) return null; const was = obj(r.termAssign && r.termAssign.was), steps = Array.isArray(was.steps) && was.steps.length ? was.steps.slice() : ['pm'];
    if (r.status !== 'waiting') return { info: 1 };
    return { rec: Object.assign({}, r, { pm: name, pmEmail: low(P.email), steps, step: steps[0], updatedAt: at, termAssign: Object.assign({}, r.termAssign || {}, { assignedTo: name, assignedAt: at, assignedBy: byEmail }) }), info: 1 }; });
  else if (e.kind === 'todo') w = await updateWhole(TASKS, l => { let hit = false; const out = l.map(t => { if (!(t && s(t.id) === e.recId)) return t; hit = true; return Object.assign({}, t, { assignees: [low(P.email)], assignee: name, assigneeEmail: low(P.email), updatedAt: at, termAssign: Object.assign({}, t.termAssign || {}, { assignedTo: name, assignedAt: at, assignedBy: byEmail }) }); }); return hit ? out : null; }), w = { ok: w.ok, infos: w.unchanged ? [] : [1] };
  if (!w || !w.ok) return { ok: false, status: 503, error: 'Busy — try again.' };
  if (!w.infos.length) return { ok: false, status: 404, error: 'That item is not there any more (deleted or archived).' };
  let left = 0;
  await updateWhole(Q_KEY, l => l.map(x => { if (x && x.id === e.id) return Object.assign({}, x, { status: 'assigned', assignedTo: name, assignedEmail: low(P.email), assignedAt: at, assignedBy: byEmail }); if (x && x.code === e.code && x.status === 'open') left++; return x; }));
  if (!left) { try { await updateWhole(TASKS, l => { let ch = false; const out = l.map(t => { if (t && t.id === 'TERM_' + e.code && !t.done) { ch = true; return Object.assign({}, t, { done: true, doneAt: at, doneBy: 'every item assigned', decidedBy: 'every item assigned', updatedAt: at }); } return t; }); return ch ? out : null; }); } catch (x) {} }
  await audit(byEmail, 'terminate-assign', e.store + ':' + e.recId, { code: e.code, to: low(P.email), kind: e.kind });
  return { ok: true, id: e.id, assignedTo: name, left };
}

module.exports = { smsTerminate, terminate, undo, list, assign, findPeople, clearRec, KINDS, Q_KEY, T_KEY, _D, _t: { updateRecs, updateWhole, readParts } };
