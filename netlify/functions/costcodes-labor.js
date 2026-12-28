// netlify/functions/costcodes-labor.js — patch COSTCODES (labor): time-clock labor $ per job and cost code.
// Pay rates are read HERE ONLY (payrollProfiles, users_private: admin / payroll keys, service key) and never sent back:
// the answer is $ totals per job / code and hours per time segment. Read-only: nothing is written, nobody is contacted.
//   POST { pids?: [job ids], map?: { pid: { 'lab:…': code } } } → { ok, jobs: { pid: { cost, hours, notCostedHours, byCode, segs } }, noJobHours?, all }
//   Admins / owners / the office: every job (+ the company's hours on no job). A PM, APM or estimator: their own jobs only.
//   Anyone else (crew, subs, customers, no sign-in): 401 / 403.
/* ── GrayCo staff check (security build) ──────────────────────────────────────
   A call from the CRM must carry the signed-in person's Supabase token:
       Authorization: Bearer <access token>
   The token is checked with Supabase (/auth/v1/user) and the email must be on
   the staff list: table gc_staff (read with the service key) once it exists —
   it is then the ONLY list, so removing someone there blocks them here at
   once — and the STAFF_EMAILS variable only before that table exists.
   No token / bad token → 401.  Signed in but not staff → 403.
   (Kept inline in every function on purpose: each function is bundled alone.) */
require('./_lib/pause.js').install();   /* the one guard every text / e-mail passes (data-entry mode, quiet hours, limits) */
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

const L = require('./_lib/costlabor.js');
function s(v){ return v == null ? '' : String(v).trim(); }
function sbUrl(){ return (process.env.SUPABASE_URL || GC_SB_DEFAULT_URL).replace(/\/$/, ''); }
function svcKey(){ return process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || ''; }
function H(){ const k = svcKey(); return { apikey: k, Authorization: 'Bearer ' + k }; }
function parse(v){ if (typeof v === 'string') { try { return JSON.parse(v); } catch (e) { return null; } } return v; }
/* a big list may be kept in pieces: <key>__manifest + <key>__chunkN (the _lib/mkt.js reader) */
async function kv(keys){
  const want = []; keys.forEach(function(k){ want.push(k, k + '__manifest'); });
  const r = await fetch(sbUrl() + '/rest/v1/gc_kv?select=key,value,updated_at&key=in.(' + want.map(function(k){ return '"' + k + '"'; }).join(',') + ')', { headers: H() });
  if (!r.ok) throw new Error('gc_kv read ' + r.status);
  const rows = await r.json(), by = {}; (Array.isArray(rows) ? rows : []).forEach(function(x){ by[x.key] = x; });
  const out = {};
  for (const k of keys) {
    let val = by[k] ? parse(by[k].value) : null; const man = by[k + '__manifest'], mv = man && parse(man.value);
    if (mv && mv.chunked && mv.count > 0 && (!by[k] || s(man.updated_at) >= s(by[k].updated_at))) {
      const names = []; for (let i = 0; i < Math.min(mv.count, 60); i++) names.push('"' + k + '__chunk' + i + '"');
      const rr = await fetch(sbUrl() + '/rest/v1/gc_kv?select=key,value&key=in.(' + names.join(',') + ')', { headers: H() });
      if (rr.ok) { const parts = await rr.json(), b = {}; (parts || []).forEach(function(x){ b[x.key] = parse(x.value); }); let all = []; for (let i = 0; i < mv.count; i++) all = all.concat(Array.isArray(b[k + '__chunk' + i]) ? b[k + '__chunk' + i] : []); if (all.length) val = all; }
    }
    out[k] = val;
  }
  return out;
}
async function ownLists(){
  const r = await fetch(sbUrl() + '/rest/v1/gc_kv?select=key,value&key=like.' + encodeURIComponent('gc_timeclock_*'), { headers: H() });
  if (!r.ok) return [];
  const rows = await r.json(); return (Array.isArray(rows) ? rows : []).map(function(x){ return parse(x.value); }).filter(Array.isArray);
}
/* the work, with the data handed in (the test calls this with made-up records) */
function answer(who, body, d){
  const sc = L.scope(who, d.users, d.projects);
  if (sc.denied) return { statusCode: 403, body: { ok: false, error: 'Labor costs are for PMs, APMs, estimators, the office and admins.' } };
  let pids = Array.isArray(body && body.pids) ? body.pids.map(s).filter(Boolean).slice(0, 2000) : null;
  if (!sc.all) pids = (pids || sc.pids).filter(function(p){ return sc.pids.indexOf(p) > -1; });
  /* the PM's code picks for labor that are on their screen but may not have reached the cloud yet (only 'lab:' keys, only their jobs) */
  const over = body && body.map && typeof body.map === 'object' ? body.map : null;
  if (over) d = Object.assign({}, d, { projects: (Array.isArray(d.projects) ? d.projects : []).map(function(p){
    const m = p && over[s(p.id)]; if (!m || typeof m !== 'object' || (!sc.all && sc.pids.indexOf(s(p.id)) < 0)) return p;
    const cc = Object.assign({}, p.ccMap && typeof p.ccMap === 'object' ? p.ccMap : {});
    Object.keys(m).slice(0, 5000).forEach(function(k){ if (/^lab:/.test(k)) cc[k] = s(m[k]).slice(0, 12); });
    return Object.assign({}, p, { ccMap: cc });
  }) });
  const out = L.strip(L.compute(d, { pids: pids }), !!sc.all);
  if (!sc.all) delete out.noJobHours;
  out.ok = true; out.all = !!sc.all;
  return { statusCode: 200, body: out };
}
exports._answer = answer;
exports.handler = async function(event){
  const cors = gcCors(event, 'POST, OPTIONS');
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: cors, body: '' };
  const send = function(code, o){ return { statusCode: code, headers: Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, cors), body: JSON.stringify(o) }; };
  if (event.httpMethod !== 'POST') return send(405, { ok: false, error: 'POST only' });
  const who = await gcStaffAuth(event);
  if (!who.ok) return send(who.statusCode, { ok: false, error: who.error });
  if (!svcKey()) return send(503, { ok: false, error: 'The server is not set up yet (no service key).' });
  let body = {}; try { body = JSON.parse(event.body || '{}') || {}; } catch (e) {}
  try {
    const d = await kv(['users', 'users_private', 'payrollProfiles', 'payrollSettings', 'timesheets', 'projects', 'gc_cost_codes']);
    const a = answer(who, body, { users: d.users, usersPrivate: d.users_private, payrollProfiles: d.payrollProfiles, payrollSettings: d.payrollSettings || {},   /* PAYBIWEEKLY: payroll's work weeks for overtime */ timesheets: d.timesheets, ownLists: await ownLists(), projects: d.projects, costCodes: d.gc_cost_codes });
    return send(a.statusCode, a.body);
  } catch (e) {
    return send(500, { ok: false, error: 'Could not work out the labor costs right now. Try again.' });
  }
};
