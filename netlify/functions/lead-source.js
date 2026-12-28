/* ============================================================================
   GrayCo — LEAD SOURCE (GrayCo lead or the PM's own).   netlify/functions/lead-source.js   (patch SRC)
   The rule is in _lib/leadsource.js (earliest record at the street address wins; RoofScout leads count).
   GET  ?review=1                      → open jobs whose stored source differs from the rule (admins; read-only)
   GET  ?job=<id>                      → the rule's answer for one job, with the reason (staff)
   POST { action: 'check', job }       → the rule's answer for a NEW job the CRM is about to save (staff)
   POST { action: 'log', entry }       → add a line to the lead-source log (admins: Apply / Keep / Change)
   GET  ?log=1                         → the last 200 log lines (admins)
   patch LEADSRC (owner 12/10, the lead-source check — _lib/leadcheck.js):
   GET  ?cfg=1                         → the "Lead-source check" switch { on, since } (staff)
   POST { action: 'cfg', on }          → turn it on / off (the Owner / Admin role only)
   POST { action: 'propose', job, creator } → GrayCo lead (matched …) / <creator>'s own lead (proposed), every store + the company e-mail
   POST { action: 'matches', job }     → 🔎 Show matches with e-mail subjects / mailboxes (the Owner / Admin role; never a body)
   POST { action: 'decision', entry }  → the decision archive gc_leadsrc_decisions (archived, never purged)
   patch LEADORIGIN (owner 12/16, _lib/lead-origin.js):
   POST { action: 'origin-own', leadId, reason }      → a PM marks a lead as his own (refused 409 when it is GrayCo's for sure)
   POST { action: 'origin-decide', leadId, choice }   → approve / grayco (the Admin role only)
   GET  ?review=1 also returns ownerMapped: jobs credited as an Owner / Admin's own lead (role or Owner seat) → GrayCo, never reviewed
   Nothing here changes a job: the CRM saves what an admin chose, and new jobs only (see tail SRC).
   ========================================================================== */
/* ── GrayCo staff check (security build) ──────────────────────────────────────
   A call from the CRM must carry the signed-in person's Supabase token:
       Authorization: Bearer <access token>
   The token is checked with Supabase (/auth/v1/user) and the email must be on
   the staff list: table gc_staff (read with the service key) once it exists —
   it is then the ONLY list, so removing someone there blocks them here at
   once — and the STAFF_EMAILS variable only before that table exists.
   No token / bad token → 401.  Signed in but not staff → 403.
   (Kept inline in every function on purpose: each function is bundled alone.) */
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first */
const GC_SB_DEFAULT_URL = 'https://ieeonhpfahmwwecizdut.supabase.co';
/* the PUBLIC anon key (it is already in index.html — not a secret) */
const GC_SB_DEFAULT_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImllZW9uaHBmYWhtd3dlY2l6ZHV0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzMyNTU2MDgsImV4cCI6MjA4ODgzMTYwOH0.imxBPB0xD4LKy40smBWSUq27iwpCy6fEOMtVx8Cu8ls';
const GC_DEFAULT_ORIGINS = 'https://graycocrm1.netlify.app,https://crm.grayco-cs.com';
function gcHeader(event, name){
  const h = (event && event.headers) || {};
  const k = Object.keys(h).find(function(x){ return x.toLowerCase() === name; });
  return k ? String(h[k] == null ? '' : h[k]) : '';
}
/* CORS: only the CRM's own site may call from a browser (SITE_ORIGIN, comma list). */
function gcCors(event, methods, extraHeaders){
  const allowed = (process.env.SITE_ORIGIN || GC_DEFAULT_ORIGINS).split(',')
    .map(function(s){ return s.trim().replace(/\/$/, ''); }).filter(Boolean);
  const origin = gcHeader(event, 'origin').replace(/\/$/, '');
  return {
    'Access-Control-Allow-Origin': allowed.indexOf(origin) > -1 ? origin : allowed[0],
    'Vary': 'Origin',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization' + (extraHeaders ? ', ' + extraHeaders : ''),
    'Access-Control-Allow-Methods': methods || 'POST, OPTIONS'
  };
}
async function gcStaffAuth(event){
  const m = /^Bearer\s+(\S+)$/i.exec(gcHeader(event, 'authorization').trim());
  if (!m) return { ok: false, statusCode: 401, error: 'Sign in to the GrayCo CRM first (no sign-in token was sent).' };
  const token = m[1];
  const url = (process.env.SUPABASE_URL || GC_SB_DEFAULT_URL).replace(/\/$/, '');
  const anon = process.env.SUPABASE_ANON_KEY || GC_SB_DEFAULT_ANON;
  let user = null;
  try {
    const r = await fetch(url + '/auth/v1/user', { headers: { apikey: anon, Authorization: 'Bearer ' + token } });
    if (r.ok) user = await r.json();
  } catch (e) {
    return { ok: false, statusCode: 503, error: 'Could not reach the sign-in service. Try again.' };
  }
  const email = String((user && user.email) || '').trim().toLowerCase();
  if (!email) return { ok: false, statusCode: 401, error: 'Your sign-in has expired. Sign in again.' };
  const svc = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  let role = null, listed = false, name = '';
  if (svc) {
    try {
      const r = await fetch(url + '/rest/v1/gc_staff?select=email,name,role,active&email=eq.' + encodeURIComponent(email),
        { headers: { apikey: svc, Authorization: 'Bearer ' + svc } });
      if (r.ok) {
        listed = true;
        const rows = await r.json();
        const row = Array.isArray(rows) && rows[0];
        if (row && row.active !== false) { role = String(row.role || 'staff').toLowerCase(); name = row.name || ''; }
      }
    } catch (e) {}
  }
  if (!listed) {
    if (svc) return { ok: false, statusCode: 503, error: 'The staff list could not be read just now. Try again in a minute.' };   /* patch DOORGUARD: not readable = try again, never a yes */
    const env = (process.env.STAFF_EMAILS || '').split(',').map(function(s){ return s.trim().toLowerCase(); }).filter(Boolean);
    if (env.indexOf(email) > -1) role = 'staff';
  }
  if (!role) return { ok: false, statusCode: 403, error: 'This account (' + email + ') is not on the GrayCo staff list.' };
  return { ok: true, email: email, role: role, name: name, userId: user.id || '' };
}
/* ── end GrayCo staff check ────────────────────────────────────────────────── */
'use strict';
const SRC = require('./_lib/leadsource.js');
function J(event, code, b){ return { statusCode: code, headers: Object.assign(gcCors(event, 'GET, POST, OPTIONS'), { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }), body: JSON.stringify(b) }; }
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function parse(v){ if (typeof v === 'string' && /^\s*[\[{]/.test(v)) { try { return JSON.parse(v); } catch (e) {} } return v; }
const LOG_KEY = 'gc_leadsrc_log', LOG_MAX = 2000;

/* ── Supabase (service key) ── */
function sbEnv(){ return { url: s(process.env.SUPABASE_URL || GC_SB_DEFAULT_URL).replace(/\/$/, ''), key: s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY) }; }
function svcH(e, extra){ return Object.assign({ apikey: e.key, Authorization: 'Bearer ' + e.key }, extra || {}); }
async function kvRead(keys, table){
  const e = sbEnv();
  const r = await fetch(e.url + '/rest/v1/' + (table || 'gc_kv') + '?select=key,value&key=in.(' + keys.map(k => '"' + k + '"').join(',') + ')', { headers: svcH(e) });
  if (!r.ok) throw new Error((table || 'gc_kv') + ' read answered ' + r.status);
  const out = {}; arr(await r.json()).forEach(x => { if (x && x.key) out[x.key] = parse(x.value); });
  return out;
}
async function kvWrite(key, value){
  const e = sbEnv();
  const r = await fetch(e.url + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST',
    headers: svcH(e, { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }),
    body: JSON.stringify([{ key: key, value: value, updated_at: new Date().toISOString() }]) });
  if (!r.ok) throw new Error('gc_kv write answered ' + r.status);
}
/* the job list: one row "projects", or "projects__manifest" + "projects__chunkN" */
async function readProjects(){
  const m = await kvRead(['projects', 'projects__manifest']);
  const man = obj(m.projects__manifest);
  if (man.chunked && man.count > 0) {
    const keys = []; for (let i = 0; i < man.count; i++) keys.push('projects__chunk' + i);
    const c = await kvRead(keys);
    return [].concat.apply([], keys.map(k => arr(c[k])));
  }
  return arr(m.projects);
}
/* the Lead Inbox lives in its own table once docs/lead-inbox.sql has run (gc_kv before that) */
async function readInbox(kv){
  let v = null;
  try { v = (await kvRead(['gc_lead_inbox'], 'gc_lead_inbox_kv')).gc_lead_inbox; } catch (e) {}
  if (v == null) v = kv.gc_lead_inbox;
  return Array.isArray(v) ? v : arr(obj(v).items);
}
/* RoofScout leads (rs_leads), only the fields the rule needs, all pages */
async function readRoofScout(){
  const e = sbEnv(); const rows = [];
  for (let page = 0; page < 40; page++) {
    const r = await fetch(e.url + '/rest/v1/rs_leads?select=id,created_at,address:data->>address,name:data->>name,demo:data->>demo,dnc:data->>doNotContact,phone:data->>phone,email:data->>email&order=created_at.asc&limit=1000&offset=' + (page * 1000), { headers: svcH(e) });
    if (!r.ok) break;
    const got = arr(await r.json());
    got.forEach(x => rows.push({ id: x.id, created_at: x.created_at, data: { address: x.address, phone: x.phone, email: x.email, name: x.name, demo: x.demo === 'true' || x.demo === true, doNotContact: x.dnc === 'true' || x.dnc === true } }));
    if (got.length < 1000) break;
  }
  return SRC.roofscoutFrom(rows);
}
/* RoofScout leads at one address — or, patch LEADSRC2, with the same phone / e-mail (a single new job) */
async function rsNear(address, job){
  const a = SRC.normAddr(address), k = SRC.keysOf(job || {}), e = sbEnv(), out = [], seen = {};
  async function get(q){
    try {
      const r = await fetch(e.url + '/rest/v1/rs_leads?select=id,data,created_at&order=created_at.asc&limit=200&' + q, { headers: svcH(e) });
      if (r.ok) SRC.roofscoutFrom(arr(await r.json())).forEach(x => { if (!seen[x.id]) { seen[x.id] = 1; out.push(x); } });
    } catch (err) {}
  }
  const num = (/^\s*(\d+)/.exec(s(address)) || [])[1];
  if (a.length >= 6 && num) await get('data->>address=ilike.' + encodeURIComponent(num + ' *'));
  for (const p of k.phones.slice(0, 2)) await get('data->>phone=ilike.' + encodeURIComponent('*' + p.slice(-4)));
  for (const m of k.emails.slice(0, 2)) await get('data->>email=ilike.' + encodeURIComponent(m));
  return out.filter(x => SRC.sharedBy(a, k, x));
}
async function lists(){
  const kv = await kvRead(['leads', 'customers', 'users', 'gc_lead_inbox', 'gc_job_source', 'schedule', 'bids', 'gc_bid_board', 'gc_call_log', 'gc_mkt_calls', 'gc_text_log', 'gc_leads_archive', 'gc_leads_deleted',
    'gc_job_messages', 'gc_plan_projects', 'gc_deleted_projects', 'gc_email_log', 'gc_approval_queue', LC.KEY, 'gc_owner_roles']);   /* patch LEADSRC: + texts / voicemails / 📥 Unsorted, plan room, deleted jobs, sent mail, the switch */
  const L = { projects: await readProjects(), leads: arr(kv.leads), customers: arr(kv.customers), inbox: await readInbox(kv), jobSource: obj(kv.gc_job_source), admins: SRC.adminsFrom(kv.users) };
  /* patch LEADSRC2: "never in the CRM ever" — archived and deleted leads (the deleted-leads archive) count too */
  L.archivedLeads = SRC.archivedFrom(kv.gc_leads_archive).concat(SRC.archivedFrom(kv.gc_leads_deleted));
  /* patch PMTRACK: "never in the CRM before" reads everything (archived leads, bids, appointments, calls, texts; address variants, phone, e-mail, name) */
  L.users = arr(kv.users);
  L.kv = kv;   /* patch LEADSRC */
  try { L.seats = require('./_lib/owners.js').resolve(L.users, [], kv.gc_owner_roles); } catch (e) { L.seats = []; }   /* patch LEADSRC: Owner 1 / Owner 2 seats (by role) */
  L.pt = PT.recordsFrom({ projects: L.projects, leads: L.leads, archivedLeads: L.archivedLeads, inbox: L.inbox, customers: L.customers, schedule: kv.schedule,
    bids: arr(kv.bids).concat(arr(kv.gc_bid_board)), calls: arr(kv.gc_call_log).concat(arr(kv.gc_mkt_calls)), texts: kv.gc_text_log });
  return L;
}
const PT = require('./_lib/pmtrack.js');
const LC = require('./_lib/leadcheck.js');   /* patch LEADSRC (owner 12/10): the lead-source check */
/* patch LEADSRC: every store the CRM has, for the matcher (customers + contacts, leads open / lost / archived / deleted, Lead Inbox (web forms, LSA,
   leads@ / bids@, bid watch), calls / voicemails (CallRail, Twilio, LSA), texts, 📥 Unsorted, plan room / plan scan, bids, jobs (deleted ones too),
   appointments) */
function storesFrom(L){
  const kv = L.kv || {}, msgs = LC.listOf(kv.gc_job_messages);
  return { customers: L.customers, leads: L.leads, archivedLeads: L.archivedLeads, inbox: L.inbox, calls: arr(kv.gc_call_log).concat(LC.listOf(kv.gc_mkt_calls)),
    texts: LC.listOf(kv.gc_text_log).concat(msgs.filter(m => m && s(m.pid || m.jobId) && /sms|text|voice|call/i.test(s(m.channel || m.kind || m.via || m.src)))),
    unsorted: msgs.filter(m => m && !s(m.pid || m.jobId)), planroom: LC.listOf(kv.gc_plan_projects), bids: arr(kv.bids).concat(LC.listOf(kv.gc_bid_board)),
    jobs: L.projects.concat(LC.listOf(kv.gc_deleted_projects)), schedule: LC.listOf(kv.schedule) };
}
/* patch LEADSRC: the company e-mail the CRM already keeps — metadata only, never a body: the mail index of every synced mailbox
   (mail-all, gc_mail_index__<mailbox> + the CRM's own sends gc_mail_index__crm__<month>), the sent-mail log (gc_email_log) and the
   customer e-mails sent from ✅ Approvals. No new outside access: nothing here asks Gmail. */
async function mailRows(kv){
  const rows = [];
  try {
    const X = require('./_lib/mailidx.js'), T = await X.table(), e = sbEnv();
    const r = await fetch(e.url + '/rest/v1/' + T + '?select=key&key=like.gc_mail_index__*', { headers: svcH(e) });
    const keys = r.ok ? arr(await r.json()).map(x => s(x && x.key)).filter(k => /^gc_mail_index__/.test(k)).slice(0, 120) : [];
    for (const k of keys) { const v = arr(await X.get(k)); v.forEach(x => rows.push(x)); }
  } catch (err) {}
  arr(kv && kv.gc_email_log).forEach(x => { if (x && typeof x === 'object') rows.push(Object.assign({ src: 'crm', dir: 'out', mailbox: 'crm' }, x)); });
  LC.listOf(kv && kv.gc_approval_queue).forEach(x => { if (x && x.status === 'sent' && /@/.test(s(x.to)) && x.channel !== 'sms') rows.push({ id: 'aq_' + s(x.id), at: x.sentAt || x.updatedAt, from: 'crm@grayco-cs.com', to: [x.to].concat(arr(x.toMore)), subject: x.subject, dir: 'out', src: 'crm', mailbox: 'crm' }); });
  return rows;
}
async function proposeFor(job, creator, L, opt){
  opt = opt || {};
  const u = LC.userFor(L.users, creator);
  const mail = opt.noMail ? [] : LC.collectMail(await mailRows(L.kv));
  return LC.propose(job, { records: LC.collect(storesFrom(L)), mail: mail, mailChecked: !opt.noMail, users: L.users, seats: L.seats, creator: creator, creatorUser: u, at: opt.at });
}
const DEC_MAX = 4000;
async function appendDecision(line){
  const kv = await kvRead([LC.LOG_KEY]); let list = arr(kv[LC.LOG_KEY]).concat([line]);
  if (list.length > DEC_MAX) { await kvWrite(LC.LOG_KEY + '__a' + Date.now().toString(36), list.slice(0, list.length - DEC_MAX / 2)); list = list.slice(list.length - DEC_MAX / 2); }   /* archived, never purged */
  await kvWrite(LC.LOG_KEY, list);
}
/* patch PMTRACK (owner 12/4): a "PM's own" answer is checked again with the owner's rule — a PM-role user made it, and the customer / place
   was never in the CRM before; otherwise it is a GrayCo lead. An own lead is only ever "own lead — confirm" (needsConfirm). */
function thorough(j, L, c){
  /* patch LEADSRC (owner 12/10): an own-lead credit never goes to an Owner / Admin (role or Owner seat) — GrayCo lead */
  if (c && c.source === 'self' && LC.isOwnerPerson(c.pm, L.users, L.seats)) return Object.assign({}, c, { source: 'company', pm: '', reason: 'GrayCo lead — ' + c.pm + ' is an Owner / Admin (no own-lead commission)', ownerRule: true });
  if (!c || c.source !== 'self' || c.origin === 'override') return c;
  const cr = PT.creditRule(j, { users: L.users, records: L.pt, ccPm: PT.isCcJob(j) ? s(j.createdByPm || j.leadOwner || j.broughtInBy || j.pm) : '' });
  if (cr.source === 'company') return Object.assign({}, c, { source: 'company', pm: '', reason: cr.why, evidence: cr.prior || null, rule: cr.rule });
  return Object.assign({}, c, { needsConfirm: !cr.decided, decided: !!cr.decided, rule: cr.rule });
}
function isAdmin(who){ return require('./_lib/staff-role.js').isAdmin(who); }   /* patch AUTHFIX: the one admin rule */   /* patch OFFICEFIX: owner 11/01 — lead-source admin is for the admins only (the CRM page shows the review / Change to admins only; the office's own 'auto' log line still goes) */

/* patch PMMERGE (owner 12/24: "pms can merge duplicate leads if they make it to them but admin should fix those"): a PM's merge is
   written to the history when both records are his own; the office and admins as before */
async function ownMerge(who, en){
  const kv = await kvRead(['leads', 'projects', 'users']), em = s(who.email).toLowerCase();
  const u = arr(kv.users).find(x => x && em && s(x.email).toLowerCase() === em), n = s(u && u.name).toLowerCase(); if (!n) return false;
  const all = arr(kv.leads).concat(arr(kv.projects)), mine = id => { const r = s(id) && all.find(x => x && s(x.id) === s(id)); return !!r && ['pm', 'createdBy', 'addedBy', 'assignedTo'].some(f => s(r[f]).toLowerCase() === n); };
  return s(en.from) !== s(en.to) && mine(en.from) && mine(en.to);
}
async function handle(event){
  if (event.httpMethod === 'OPTIONS') return J(event, 200, {});
  const who = await require('./_lib/office-access.js').withOffice(await gcStaffAuth(event)); if (!who.ok) return J(event, who.statusCode, { ok: false, error: who.error });   /* patch OFFICEFULL: who.office */
  if (!sbEnv().key) return J(event, 200, { ok: false, error: 'SUPABASE_SERVICE_KEY is not set' });
  const q = event.queryStringParameters || {};
  if (event.httpMethod === 'GET') {
    if (q.review) {
      if (!isAdmin(who)) return J(event, 403, { ok: false, error: 'Only an admin can review lead sources.' });
      const L = await lists(), rs = await readRoofScout();
      /* patch LEADSRC (owner 12/10): a job credited as an Owner / Admin's own lead is a GrayCo lead — never a review card; the CRM maps it
         (ownerMapped) with no commission effect (owners and admins get no commission). The review keeps only real PM-vs-GrayCo questions. */
      const ownerMapped = L.projects.map(j => { const r = j && !j.deleted ? LC.ownerRule(j, L.users, L.seats) : null; return r ? { id: s(j.id), name: s(j.name), po: s(j.autoPO || j.po), person: r.person, why: r.why } : null; }).filter(Boolean);
      const skip = {}; ownerMapped.forEach(x => { skip[x.id] = 1; });
      const items = SRC.reviewList(L, rs, { jobSource: L.jobSource, admins: L.admins }).filter(x => !skip[x.id] && !(x.computed === 'self' && LC.isOwnerPerson(x.computedPm, L.users, L.seats))).map(x => {   /* patch PMTRACK */
        if (x.computed !== 'self') return x; const j = L.projects.find(p => p && s(p.id) === x.id); const c = thorough(j, L, { source: 'self', pm: x.computedPm, reason: x.reason });
        return c.source === 'self' ? x : Object.assign({}, x, { computed: 'company', computedPm: '', reason: c.reason, evidence: c.evidence });
      }).filter(x => x.stored !== x.computed && !(x.stored === '(none)' && x.computed === 'company'));
      return J(event, 200, { ok: true, items: items, ownerMapped: ownerMapped, checked: L.projects.length, roofscout: rs.length, at: new Date().toISOString() });
    }
    if (q.cfg) return J(event, 200, { ok: true, cfg: LC.cfgOf((await kvRead([LC.KEY]))[LC.KEY]), canChange: isAdmin(who) && !who.office });   /* patch LEADSRC */
    if (q.decisions) { if (!isAdmin(who)) return J(event, 403, { ok: false, error: 'Admins only.' }); const kv = await kvRead([LC.LOG_KEY]); return J(event, 200, { ok: true, log: arr(kv[LC.LOG_KEY]).slice(-300) }); }
    if (q.log) {
      if (!isAdmin(who)) return J(event, 403, { ok: false, error: 'Admins only.' });
      const kv = await kvRead([LOG_KEY]);
      return J(event, 200, { ok: true, log: arr(kv[LOG_KEY]).slice(-200) });
    }
    if (q.job) {
      const L = await lists(), j = L.projects.find(x => x && s(x.id) === s(q.job));
      if (!j) return J(event, 404, { ok: false, error: 'No such job.' });
      const c = thorough(j, L, SRC.classify(j, { records: SRC.recordsFrom(L), roofscout: await rsNear(j.address, j), admins: L.admins }));
      return J(event, 200, { ok: true, id: j.id, stored: SRC.storedOf(j, L.jobSource) || '', source: c.source, pm: c.pm, reason: c.reason, evidence: c.evidence });
    }
    return J(event, 400, { ok: false, error: 'Nothing asked.' });
  }
  if (event.httpMethod !== 'POST') return J(event, 405, { ok: false, error: 'GET or POST' });
  let b = {}; try { b = JSON.parse(event.body || '{}'); } catch (e) { return J(event, 400, { ok: false, error: 'Bad JSON' }); }
  if (b.action === 'check') {
    const j = obj(b.job); if (!j.id) return J(event, 400, { ok: false, error: 'No job.' });
    const L = await lists();
    const c = thorough(j, L, SRC.classify(j, { records: SRC.recordsFrom(L), roofscout: await rsNear(j.address, j), admins: L.admins }));
    return J(event, 200, { ok: true, id: j.id, needsConfirm: !!c.needsConfirm, source: c.source, pm: c.pm, reason: c.reason, evidence: c.evidence, fields: SRC.fieldsFor(c) });
  }
  /* ── patch LEADSRC (owner 12/10) ── */
  if (b.action === 'cfg') {   /* the "Lead-source check" switch: only the Owner / Admin role (gated by role, never a name) */
    if (!isAdmin(who) || who.office) return J(event, 403, { ok: false, error: 'Only the Owner / Admin role can change the lead-source check.' });
    const kv = await kvRead([LC.KEY]), r = LC.setSwitch(kv[LC.KEY], b.on === true, { name: who.name || who.email, email: who.email, role: 'admin', isAdmin: true }, Date.now());
    if (!r.ok) return J(event, 403, { ok: false, error: r.error });
    await kvWrite(LC.KEY, r.cfg);
    await appendDecision({ at: new Date().toISOString(), by: s(who.name) || who.email, action: 'switch', from: r.cfg.history.slice(-1)[0].from, to: r.cfg.history.slice(-1)[0].to });
    return J(event, 200, { ok: true, cfg: r.cfg });
  }
  if (b.action === 'cfg-init') {   /* the first page that finds no setting: ON from now (jobs made before keep their values) */
    const kv = await kvRead([LC.KEY]); if (kv[LC.KEY]) return J(event, 200, { ok: true, cfg: LC.cfgOf(kv[LC.KEY]) });
    const c = LC.initCfg(null, Date.now()); await kvWrite(LC.KEY, c); return J(event, 200, { ok: true, cfg: c, made: true });
  }
  if (b.action === 'propose' || b.action === 'matches') {   /* the rule's answer for a new job (with the company e-mail); 'matches' = 🔎 Show matches */
    const j = obj(b.job); if (!j.id) return J(event, 400, { ok: false, error: 'No job.' });
    const admin = isAdmin(who);
    if (b.action === 'matches' && !admin) return J(event, 403, { ok: false, error: 'Only the Owner / Admin role sees the matches.' });
    const L = await lists(), cur = L.projects.find(x => x && s(x.id) === s(j.id)) || {};
    const p = await proposeFor(Object.assign({}, cur, j), s(b.creator || j.createdBy || cur.createdBy), L, { at: b.at });
    const vis = LC.matchesFor(p, admin);   /* subjects / mailboxes only for the Owner / Admin role; bodies never */
    return J(event, 200, { ok: true, proposal: Object.assign({}, p, vis) });
  }
  if (b.action === 'decision') {   /* the archive of every lead-source decision (who, when, what matched, old → new) */
    const en = obj(b.entry), act = s(en.action);
    if (act !== 'proposed' && act !== 'card' && act !== 'auto' /* patch LEADSRC-AUTO: the rule's own answer, from any page */ && !isAdmin(who)) return J(event, 403, { ok: false, error: 'Only the Owner / Admin role decides a lead source.' });
    const line = { at: new Date().toISOString(), by: s(who.name) || who.email, email: who.email, job: s(en.job).slice(0, 80), name: s(en.name).slice(0, 160), action: act.slice(0, 20),
      from: s(en.from).slice(0, 20), to: s(en.to).slice(0, 20), owner: s(en.owner).slice(0, 80), matched: s(en.matched).slice(0, 400), note: s(en.note).slice(0, 300), adj: en.adj && typeof en.adj === 'object' ? en.adj : undefined };
    if (!line.job || !/^(proposed|card|decided|recheck|adjust|adjust-ok|adjust-no|recalc|owner|auto|override)$/.test(line.action)) return J(event, 400, { ok: false, error: 'A decision line needs a job and an action.' });
    await appendDecision(line);
    return J(event, 200, { ok: true, entry: line });
  }
  /* ── patch LEADORIGIN (owner 12/16): "PM's own lead" — the server refuses it on a lead that is GrayCo's for sure (a company channel,
     taken in / assigned by the office or an admin, or matching an earlier GrayCo lead / customer), and only the Admin role approves.
     The answer is archived on gc_kv "gc_lead_origin" (never purged); the CRM saves the lead itself. ── */
  /* ── patch LEADAUTO (owner 12/23): leads a PM typed in, decided by the records — already in our system (any store, any age) or through GrayCo =
     a GrayCo lead; the first entry, by a PM (role) = that PM's own. Only the answer and what kind of record matched goes back, never whose. ── */
  if (b.action === 'origin-auto') {
    const GO = require('./_lib/lead-origin.js'), ask = arr(b.leads).filter(l => l && s(l.id)).slice(0, 20); if (!ask.length) return J(event, 200, { ok: true, answers: {} });
    const L = await lists(), em = s(who.email).toLowerCase(), me = L.users.find(u => u && s(u.email).toLowerCase() === em) || null;
    const staffWide = isAdmin(who) || !!who.office, records = LC.collect(storesFrom(L)), mail = LC.collectMail(await mailRows(L.kv)), answers = {}, log = [];
    for (const x of ask) {
      const saved = L.leads.find(l => l && s(l.id) === s(x.id)), lead = Object.assign({}, x, saved || {});
      const maker = staffWide ? s(obj(lead.intakeBy).name || x.by || lead.createdByPm || lead.createdBy) : s(me && me.name), mu = LC.userFor(L.users, maker);
      let own = false, why = GO.autoLook(lead) || (x.intakeChannel ? GO.autoLook(Object.assign({}, lead, { intakeChannel: x.intakeChannel })) : '');
      if (!why && !PT.isPmRole(mu)) why = 'it was not entered by a PM';
      if (!why) {
        const at = Math.min(Date.parse(lead.createdAt) || Date.now(), Date.now()), clean = Object.assign({}, lead, { source: /^self-generated/i.test(s(lead.source)) ? '' : lead.source, leadSource: '', commissionSource: '' });
        const p = LC.propose(clean, { records: records, mail: mail, mailChecked: true, users: L.users, seats: L.seats, creator: maker, creatorUser: mu, at: at });
        if (p.proposed === 'self') { const rs = (await rsNear(lead.address, lead)).filter(r => (Date.parse(r.created_at || r.at) || 0) < at - 60000); if (rs.length) why = 'already in our system (RoofScout)'; else own = true; }
        else { const m = arr(p.matches)[0]; why = m ? 'already in our system — same ' + (arr(m.via)[0] || 'person') + (p.first && p.first.at ? ', since ' + new Date(p.first.at).toLocaleDateString('en-US', { timeZone: 'America/Chicago' }) : '') : s(p.why) || 'already in our system'; }
      }
      answers[s(x.id)] = { own: own, pm: own ? s(mu && mu.name || maker) : '', why: own ? 'first entry in our system' : why };
      log.push({ id: s(x.id), maker: maker, own: own, why: why });
    }
    const kv = await kvRead([GO.SIDE_KEY]), list = arr(kv[GO.SIDE_KEY]).filter(y => y && typeof y === 'object'), t = new Date().toISOString();
    log.forEach(z => { let row = list.find(y => s(y.id) === z.id); if (!row) { row = { id: z.id }; list.push(row); } row.own = arr(row.own).concat([{ at: t, by: 'the CRM', kind: 'auto', action: 'origin-auto', maker: z.maker, state: z.own ? 'approved' : 'grayco', reason: z.why }]).slice(-20); });
    await kvWrite(GO.SIDE_KEY, list);
    return J(event, 200, { ok: true, answers: answers });
  }
  if (b.action === 'origin-own' || b.action === 'origin-decide') {
    const GO = require('./_lib/lead-origin.js');
    const kv = await kvRead(['leads', 'customers', 'users', GO.SIDE_KEY]);
    const leads = arr(kv.leads), lead = leads.find(l => l && s(l.id) === s(b.leadId));
    if (!lead) return J(event, 404, { ok: false, error: 'No such lead.' });
    const em = s(who.email).toLowerCase(), u = arr(kv.users).find(x => x && s(x.email).toLowerCase() === em) || {};
    const actor = { name: s(u.name || who.name || who.email), email: em, kind: isAdmin(who) ? 'admin' : who.office ? 'office' : 'pm' };
    const r = b.action === 'origin-own' ? GO.claimOwn(lead, actor, b.reason, { leads: leads, customers: arr(kv.customers), now: Date.now() })
      : GO.decideOwn(lead, actor, b.choice === 'approve' ? 'approve' : 'grayco', Date.now());
    if (!r.ok) return J(event, r.locked ? 409 : 403, { ok: false, locked: !!r.locked, error: r.error });
    const list = arr(kv[GO.SIDE_KEY]).filter(x => x && typeof x === 'object'); let row = list.find(x => s(x.id) === s(lead.id)); if (!row) { row = { id: s(lead.id) }; list.push(row); }
    row.own = arr(row.own).concat([{ at: new Date().toISOString(), by: actor.name, kind: actor.kind, action: b.action, state: s(r.lead.pmOwn && r.lead.pmOwn.state), reason: s(b.reason).slice(0, 200) }]).slice(-20);
    await kvWrite(GO.SIDE_KEY, list);
    return J(event, 200, { ok: true, pmOwn: r.lead.pmOwn || null });
  }
  if (b.action === 'log') {
    const en = obj(b.entry);
    if (s(en.action) !== 'auto' && !isAdmin(who) && !(/^(office|merge)$/.test(s(en.action)) && who.office) && !(s(en.action) === 'merge' && await ownMerge(who, en))) return J(event, 403, { ok: false, error: 'Only an admin can change a lead source.' });   /* patch LEADSRC2: the office confirms a lead source / merges a duplicate (role, not a name) */   /* 'auto' = a new job the CRM set by the rule */
    const line = { at: new Date().toISOString(), by: s(who.name) || who.email, email: who.email, job: s(en.job).slice(0, 80), name: s(en.name).slice(0, 160),
      action: s(en.action).slice(0, 20), from: s(en.from).slice(0, 20), to: s(en.to).slice(0, 20), pm: s(en.pm).slice(0, 80), note: s(en.note).slice(0, 500), reason: s(en.reason).slice(0, 300) };
    if (!line.job || !/^(apply|keep|override|auto|office|merge|unmerge)$/.test(line.action)) return J(event, 400, { ok: false, error: 'A log line needs a job and an action.' });
    const kv = await kvRead([LOG_KEY]);
    await kvWrite(LOG_KEY, arr(kv[LOG_KEY]).concat([line]).slice(-LOG_MAX));
    return J(event, 200, { ok: true, entry: line });
  }
  return J(event, 400, { ok: false, error: 'Unknown action.' });
}
exports.handler = async function(event){
  try { return await handle(event || {}); }
  catch (e) { return J(event, 200, { ok: false, error: String(e && e.message || e) }); }
};
exports._t = { handle, readRoofScout, rsNear, lists, storesFrom, mailRows, proposeFor };
