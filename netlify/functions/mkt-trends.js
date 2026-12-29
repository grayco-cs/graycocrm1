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

// netlify/functions/mkt-trends.js — GrayCo 📣 Marketing → 📈 Trends & timing (patch MKTTRENDS, _lib/mkttrends.js).
//   POST { op:'view', fresh }                     Owner / Admin + the Marketing Manager → trends, suggestions + outcomes, change log, posting times
//   POST { op:'posts' }                           same → the timed posts (waiting / approved / failed / ready to post), video OK per job
//   POST { op:'consent', pid, on }        admin / office → the job's "customer OK'd marketing use" (Marketing → 🗂 Media library uses the same record)
//   POST { op:'settings', … }             admin → safety (max %, weekly cap), thresholds, "use the best posting times"
//   POST { op:'run' }                     admin → this week's run now (the Monday job does it by itself)
//   POST { op:'undo', logId }             admin → put an applied Google Ads change back (through the API)
//   POST { op:'keys' } / { op:'keys_save', plat, vals }   admin → the sealed platform keys (only set / last 4 ever come back)
//   POST { op:'gads_connect' }            admin → the Google sign-in link for Google Ads (after the keys are saved)
// Nothing here spends, posts or messages anyone: spend changes and posts happen only after an Owner approves on ✅ Approvals.
'use strict';
const T = require('./_lib/mkttrends.js');
function mk(){ return require('./_lib/mkt.js'); }
function reply(code, headers, o){ return { statusCode: code, headers: headers, body: JSON.stringify(o) }; }
function s(v){ return v == null ? '' : String(v).trim(); }
/* the admins' switch "Marketing Manager sees sold values" is off: no sold amount leaves (the counts stay) */
function noSold(o){ if (!o || typeof o !== 'object') return; Object.keys(o).forEach(function(k){ if (typeof o[k] === 'number' && (k === 'revenue' || (k === 'r' && 'l' in o))) o[k] = 0; else noSold(o[k]); }); }
exports.handler = async function(event){
  const headers = Object.assign(gcCors(event, 'POST, OPTIONS'), { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers: headers, body: '' };
  if (event.httpMethod !== 'POST') return reply(405, headers, { ok: false, error: 'Method not allowed' });
  const who = await require('./_lib/mm.js').orStaff(await gcStaffAuth(event), event);
  if (!who.ok) return reply(who.statusCode, headers, { ok: false, error: who.error });
  let body = {}; try { body = JSON.parse(event.body || '{}') || {}; } catch (e) { return reply(400, headers, { ok: false, error: 'Bad request' }); }
  const op = s(body.op);
  let data = {}; try { data = await mk().crmData(['users']); } catch (e) {}
  const role = mk().roleOf(who, data), admin = role === 'admin', mm = role === 'marketing';
  const me = { by: who.name || who.email, email: who.email };
  try {
    if (op === 'consent') {
      if (!admin && role !== 'office') return reply(403, headers, { ok: false, error: 'Only the office or an Owner records a customer\'s OK.' });
      const pid = s(body.pid); if (!pid) return reply(400, headers, { ok: false, error: 'No job.' });
      const r = await mk().update(function(d){ return [mk()._put(d, 'perms', Object.assign({}, mk()._get(d, 'perms', 'job_' + pid) || {}, { id: 'job_' + pid, pid: pid, marketing: body.on === true, by: me.by, setAt: new Date().toISOString() }))]; });
      return reply(r.ok ? 200 : 503, headers, { ok: r.ok, error: r.ok ? '' : 'Busy — try again.' });
    }
    if (!admin && !mm) return reply(403, headers, { ok: false, error: 'Trends are for Owner 1, Owner 2 and the Marketing Manager.' });
    if (op === 'view') { const v = await T.view({ fresh: body.fresh === true }); if (v.ok) { v.role = role; if (!admin) v.log = v.log.map(function(x){ return Object.assign({}, x, { email: '' }); }); if (v.ok && mm && !(await require('./_lib/mm.js').settings()).soldValues) noSold(v); } return reply(v.ok ? 200 : 500, headers, v); }
    if (op === 'posts') return reply(200, headers, await posts());
    if (!admin) return reply(403, headers, { ok: false, error: 'Only Owner 1 or Owner 2 can do that.' });
    if (op === 'settings') {
      const c = T.cleanSettings(body);
      await T.change(function(v){ v.settings = Object.assign({}, v.settings || {}, c); (v.settingsLog = v.settingsLog || []).push({ at: new Date().toISOString(), by: me.by, set: c }); if (v.settingsLog.length > 100) v.settingsLog = v.settingsLog.slice(-100); });
      if (c.trendTimesOn != null) await mk().update(function(d){ const m0 = mk()._get(d, 'cfg', 'main'); if (!m0 || !m0.trendTimes) return null; m0.trendTimes.on = c.trendTimesOn; return [['cfg', 'main']]; });
      return reply(200, headers, { ok: true, settings: T.settingsOf({ settings: Object.assign({}, (await T.store()).settings || {}) }) });
    }
    if (op === 'run') return reply(200, headers, Object.assign({ ok: true }, await T.weekly({})));
    if (op === 'undo') return reply(200, headers, await T.undo(s(body.logId), me));
    if (op === 'keys') return reply(200, headers, { ok: true, keys: await require('./_lib/mktkeys.js').status(), connections: await T.connections() });
    if (op === 'keys_save') { const r = await require('./_lib/mktkeys.js').save(s(body.plat), body.vals || {}, me.by); return reply(r.ok ? 200 : 400, headers, r); }
    if (op === 'gads_connect') {
      await require('./_lib/mktkeys.js').loadEnv(true);
      const u = require('./_lib/mkt2.js').authUrl('google', who.email);
      return u ? reply(200, headers, { ok: true, url: u }) : reply(400, headers, { ok: false, error: 'Save the developer token, client ID and client secret first.' });
    }
    return reply(400, headers, { ok: false, error: 'Unknown op' });
  } catch (e) { return reply(500, headers, { ok: false, error: 'Trends hit a problem: ' + s(e && e.message).slice(0, 200) }); }
};
/* the timed posts: what waits, what is approved for when, what failed, what must be posted by hand (copy-paste text) */
async function posts(){
  const M = mk(), doc = await M.readDoc(); let projects = []; try { projects = (await M.crmData(['projects'])).projects || []; } catch (e) {}
  const now = Date.now();
  const list = M._recs(doc, 'posts').filter(function(p){ return /^(draft|waiting|approved|posting|failed)$/.test(s(p.status)) && (!p.scheduleAt || Date.parse(p.scheduleAt) > now - 7 * 864e5) || (p.needsManual && p.status !== 'posted'); })
    .sort(function(a, b){ return s(a.scheduleAt) < s(b.scheduleAt) ? -1 : 1; }).slice(0, 60)
    .map(function(p){ return { id: p.id, title: s(p.title), status: s(p.status), scheduleAt: s(p.scheduleAt), networks: p.networks || [], trendTimed: !!p.trendTimed, video: !!s(p.videoRef), jobId: s(p.jobId), jobName: s(p.jobName),
      consent: p.jobId ? T.permOk(doc, projects, p.jobId) : null, needsConsent: !!(s(p.videoRef) && s(p.jobId) && !T.permOk(doc, projects, p.jobId)), lastError: s(p.lastError), retryAppr: s(p.retryAppr), held: !!p.heldPause,
      ready: !!(p.needsManual || Object.keys(p.results || {}).some(function(k){ return p.results[k] && p.results[k].manual; })), caption: s(p.caption).slice(0, 3000),
      links: Object.keys(p.results || {}).filter(function(k){ return p.results[k] && p.results[k].ok && p.results[k].url; }).map(function(k){ return { net: k, url: p.results[k].url }; }) }; });
  const tt = ((doc.cfg && doc.cfg.main) || {}).trendTimes || null;
  let soc = {}; try { soc = await require('./_lib/soc.js').status(); } catch (e) {}
  return { ok: true, posts: list, trendTimes: tt, social: { facebook: !!soc.facebook, instagram: !!soc.instagram, gbp: !!soc.gbp, tiktok: !!soc.tiktok } };
}
