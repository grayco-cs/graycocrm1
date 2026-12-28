require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first */
/* ── GrayCo staff check (security build) ──────────────────────────────────────
   A call from the CRM must carry the signed-in person's Supabase token:
       Authorization: Bearer <access token>
   The token is checked with Supabase (/auth/v1/user) and the email must be on
   the staff list: table gc_staff (read with the service key) once it exists —
   it is then the ONLY list, so removing someone there blocks them here at
   once — and the STAFF_EMAILS variable only before that table exists.
   No token / bad token → 401.  Signed in but not staff → 403.
   (Kept inline in every function on purpose: each function is bundled alone.) */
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

// netlify/functions/auto-emails.js — patch APPRSEND: "✉️ Auto e-mails" (the rules: _lib/autoemail.js; the sender: _lib/apprsend.js;
// docs/AUTO-EMAILS.md). Signed-in staff only, the role checked here on every call (never a name):
//   POST { op:'list' }                         → the auto e-mails (archived too), what this person may do, the choices for the form
//   POST { op:'save', rule }                   → make / change one (admins + office: every job; a PM: their own jobs)
//   POST { op:'pause' | 'resume' | 'archive', id } → admins, or the person who made it. Nothing is ever deleted.
//   POST { op:'preview', rule, pid }           → the e-mail as it would go for that job (nothing is saved or sent)
//   POST { op:'sendas_info', id }              → ✅ Approvals card: who it will send from + who may be picked
//   POST { op:'sendas', id, email }            → change it (admin / office / the item's PM); only active staff mailboxes or office@
//   POST { op:'status' }                       → admins: is "send as staff" working? (a dry Google check — nothing is sent)
'use strict';
const AE = require('./_lib/autoemail.js');
const AS = require('./_lib/apprsend.js');
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function core(){ return require('./portal.js')._core; }
async function whoIs(auth){
  const who = { email: low(auth.email), name: s(auth.name), role: s(auth.role) };
  who.admin = require('./_lib/staff-role.js').isAdmin({ role: auth.role, email: auth.email });
  let u = null, data = null;
  try { data = await core().crmData(false); u = arr(data.users).find(function(x){ return x && low(x.email) === who.email; }) || null; } catch (e) { data = null; }
  if (!who.name && u) who.name = s(u.name);
  const ur = require('./_lib/roles.js').gateText(u && u.role, data);   /* patch ROLEADMIN: a created role reads as its base */
  who.office = !who.admin && (/office/.test(low(auth.role)) || !!(u && u.active !== false && /office/i.test(ur)));
  who.pm = !!(u && u.active !== false && /project manager|(^|\W)pm(\W|$)|estimat/i.test(require('./_lib/apmrole.js').gateText(ur) + ' ' + s(u.payType)));
  if (!who.pm && data) { try { who.pm = require('./_lib/jobpm.js').insRole(who, data.users); } catch (e) {} }   /* patch INSDOORS: the Insurance PM; myJobs and pmOnly keep it to his own jobs */
  return { who: who, data: data };
}
function myJobs(data, who){
  const C = core();
  return arr(data && data.projects).filter(function(p){ if (!p || p.deleted === true || p.archived === true) return false; if (who.admin || who.office) return true; let pm = null; try { pm = C.pmOf(data, p); } catch (e) {} return !!(pm && low(pm.email) === who.email); })
    .map(function(p){ return { id: s(p.id), name: s(p.name || p.address).slice(0, 80), type: s(p.jobType || p.type || p.category), status: s(p.status) }; }).slice(0, 800);
}
async function itemOf(id){ const C = core(), cur = await C.kvListRead(C.AQ_KEY); return cur ? cur.list.find(function(x){ return x && s(x.id) === s(id); }) || null : null; }

exports.handler = async function(event){
  event = event || {};
  const headers = Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, gcCors(event, 'POST, OPTIONS'));
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers, body: '' };
  const J = function(code, o){ return { statusCode: code, headers, body: JSON.stringify(o) }; };
  const auth = await gcStaffAuth(event);
  if (!auth.ok) return J(auth.statusCode, { ok: false, error: auth.error });
  let body = {}; try { body = JSON.parse(event.body || '{}'); } catch (e) { return J(400, { ok: false, error: 'Bad request' }); }
  const op = s(body.op) || 'list';
  const W = await whoIs(auth), who = W.who;
  try {
    if (op === 'list') {
      const rules = (await AE.list()).filter(function(r){ return who.admin || who.office || low(r.createdBy && r.createdBy.email) === who.email || !r.pmOnly; });
      const jobs = myJobs(W.data, who);
      const uniq = function(l){ return l.filter(function(x, i, a){ return x && a.indexOf(x) === i; }).sort(); };
      let paused = false; try { paused = await require('./_lib/pause.js').isPaused(); } catch (e) {}
      let live = false; try { await require('./_lib/golive.js').loadCutoff(); live = require('./_lib/golive.js').live(); } catch (e) {}
      return J(200, { ok: true, rules: rules.map(function(r){ return Object.assign({}, r, { canManage: AE.canManage(r, who) }); }), me: { admin: who.admin, office: who.office, pm: who.pm, canMake: who.admin || who.office || who.pm, email: who.email },
        triggers: AE.TRIGGERS, fields: AE.FIELDS, to: AE.TO, merge: AE.MERGE, statuses: uniq(jobs.map(function(j){ return j.status; })), jobTypes: uniq(jobs.map(function(j){ return j.type; })), jobs: jobs,
        paused: paused, live: live, goLiveDay: (function(){ try { return require('./_lib/golive.js').cutoffDay(); } catch (e) { return ''; } })() });
    }
    if (op === 'save') { const r = await AE.save(body, who); return J(r.status, r.out); }
    if (op === 'pause' || op === 'resume' || op === 'archive') { const r = await AE.setStatus(body.id, op, who); return J(r.status, r.out); }
    if (op === 'preview') { if (!(who.admin || who.office || who.pm)) return J(403, { ok: false, error: 'Not allowed.' }); if (body.pid && !myJobs(W.data, who).some(function(j){ return j.id === s(body.pid); })) return J(403, { ok: false, error: 'Not one of your jobs.' }); const r = await AE.preview(body); return J(r.status, r.out); }
    if (op === 'status') { if (!who.admin) return J(403, { ok: false, error: 'Admins only.' }); return J(200, Object.assign({ ok: true }, { check: await AS.status(who.email) })); }
    if (op === 'sendas_info' || op === 'sendas') {
      const it = await itemOf(body.id); if (!it) return J(404, { ok: false, error: 'That approval is not on the list any more.' });
      if (s(it.kind) !== 'autoemail') return J(400, { ok: false, error: 'Only ✉️ Auto e-mails send from a person.' });
      const can = who.admin || who.office || (it.pmEmail && low(it.pmEmail) === who.email);
      if (op === 'sendas_info') return J(200, { ok: true, sender: await AS.senderFor(it), canChange: !!can && it.status === 'waiting', choices: can ? await AS.choices() : [] });
      if (!can) return J(403, { ok: false, error: 'Only an admin, the office or the job\'s PM can change who it is from.' });
      const want = low(body.email), pick = want ? await AS.validPick(want) : null;
      if (want && !pick) return J(400, { ok: false, error: 'Pick an active GrayCo staff member or office@.' });
      const C = core(), at = new Date().toISOString(), by = who.name || who.email;
      const r = await C.kvListUpdate(C.AQ_KEY, function(l){ const x = l.find(function(y){ return y && s(y.id) === s(body.id); }); if (!x || x.status !== 'waiting') return { list: null, result: x };
        if (pick) x.sendAs = { name: pick.name, email: pick.email, by: by, byEmail: who.email, at: at }; else delete x.sendAs;
        x.log = arr(x.log).concat([{ at: at, by: by, what: pick ? '✉️ Will send from ' + pick.name + ' <' + pick.email + '>' : '✉️ Back to the default sender' }]).slice(-30); x.updatedAt = at;
        return { list: l, check: function(l2){ const z = l2.find(function(y){ return y && s(y.id) === s(body.id); }); return !!(z && z.updatedAt === at); }, result: x }; });
      if (!r || !r.ok || !r.result || r.result.updatedAt !== at) return J(409, { ok: false, error: 'Could not save it — it may have been sent or changed. Look again.' });
      return J(200, { ok: true, item: r.result, sender: await AS.senderFor(r.result) });
    }
    return J(400, { ok: false, error: 'Bad request' });
  } catch (e) { return J(500, { ok: false, error: 'Something went wrong: ' + s(e && e.message).slice(0, 160) }); }
};
