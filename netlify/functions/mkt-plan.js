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

// netlify/functions/mkt-plan.js — GrayCo 📣 Marketing → 📅 Monthly plan + 📸 Jobs & LSA leads (patch MKTPLAN, _lib/mktplan.js).
//   POST { op:'view', month }                        admin + the Marketing Manager → the plan (signed thumbnails), ad cards (admins only)
//   POST { op:'pool' }                               same → the marketing photos: ready (eligible), to look at (finished, no quality read), before photos
//   POST { op:'pick'|'edit'|'swap'|'delete'|'restore'|'del_option'|'add'|'time'|'pick_all', month, date, … }  same → review edits
//   POST { op:'send', month }                        same → picks done: the admins' ✅ To-Do + 🔔
//   POST { op:'approve', month }                     admin + the Marketing Manager → picked days become approved Facebook posts (posted at their time)
//   POST { op:'draft', month, replace }              admin → draft that month now (the hourly job does it on the 1st)
//   POST { op:'star', id, on }                       admin + the Marketing Manager → ⭐ Use for marketing
//   POST { op:'job_ok', pid, on }                    admin / office → on: false = "this customer asked us not to post their job" (no OK is needed)
//   POST { op:'mm_view' }                            admin + the Marketing Manager → every job (no money) with its newest photos + Google LSA leads (no name / phone / charge)
//   POST { op:'ad_apply'|'ad_dismiss'|'ad_stop', id } ADMIN only → the day-of-week budget card
//   POST { op:'export', month }                      admin + the Marketing Manager → the month as CSV (for posting by hand)
//   POST { op:'task', label, note }                  admin + the Marketing Manager → a marketing To-Do (the Marketing Manager first, admins after 3 days)
// Nothing here posts, sends or spends by itself: posts go out only once an admin or the Marketing Manager approved them; budgets only after an admin's ✅ Apply.
'use strict';
const P = require('./_lib/mktplan.js');
function mk(){ return require('./_lib/mkt.js'); }
function reply(code, headers, o){ return { statusCode: code, headers: headers, body: JSON.stringify(o) }; }
function s(v){ return v == null ? '' : String(v).trim(); }
exports.handler = async function(event){
  const headers = Object.assign(gcCors(event, 'POST, OPTIONS'), { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers: headers, body: '' };
  if (event.httpMethod !== 'POST') return reply(405, headers, { ok: false, error: 'Method not allowed' });
  const who = await require('./_lib/mm.js').orStaff(await gcStaffAuth(event), event);
  if (!who.ok) return reply(who.statusCode, headers, { ok: false, error: who.error });
  let body = {}; try { body = JSON.parse(event.body || '{}') || {}; } catch (e) { return reply(400, headers, { ok: false, error: 'Bad request' }); }
  const op = s(body.op);
  let data = {}; try { data = await mk().crmData(['users']); } catch (e) {}
  let role = mk().roleOf(who, data); if (role === 'staff' && await require('./_lib/mm.js').isPosition(who, data.users)) role = 'marketing';   /* patch MKTEITHER: an employee whose position is Marketing Manager */
  const me = { by: who.name || who.email, email: who.email, role: role };
  const out = function(r){ return reply(r.ok ? 200 : (r.status || 400), headers, r); };
  try {
    if (op === 'job_ok') return out(await P.jobOk(s(body.pid), body.on === true, me));
    if (role !== 'admin' && role !== 'marketing') return reply(403, headers, { ok: false, error: 'Marketing plans are for the Marketing Manager and admins.' });
    if (op === 'view') return out(await P.view(s(body.month), me));
    if (op === 'pool') return out(await P.poolView());
    if (op === 'star') return out(await P.star(s(body.id), body.on === true, me));
    if (op === 'mm_view') return out(await mmView(role));
    if (op === 'export') { const v = await P.store(), pl = v.months[s(body.month)]; return pl ? reply(200, headers, { ok: true, csv: P.exportCsv(pl), name: 'grayco-posts-' + s(body.month) + '.csv' }) : reply(404, headers, { ok: false, error: 'No plan for that month.' }); }
    if (op === 'task') { const l = s(body.label).slice(0, 200); if (!l) return reply(400, headers, { ok: false, error: 'What is the task?' }); return out(Object.assign({ ok: true }, await P.addTask({ id: 'mkttask_' + Date.now().toString(36), label: '📣 ' + l, note: s(body.note).slice(0, 600) + ' (added by ' + me.by + ')' }))); }
    if (/^ad_(apply|dismiss|stop)$/.test(op)) return out(await P.adDecide(op.slice(3), s(body.id), me));
    if (op === 'draft') { if (role !== 'admin') return reply(403, headers, { ok: false, error: 'Admins only.' }); return out(Object.assign({ ok: true }, await P.draftNext({ month: /^\d{4}-\d{2}$/.test(s(body.month)) ? s(body.month) : '', replace: body.replace === true }))); }
    return out(await P.act(op, body, me));
  } catch (e) { return reply(500, headers, { ok: false, error: 'The plan hit a problem: ' + s(e && e.message).slice(0, 200) }); }
};
/* every job + photos + Google LSA leads, with no money (checked again before it leaves) */
async function mmView(role){
  const M = mk(), [d, doc, inbox] = await Promise.all([M.crmData(['projects', 'gc_photos', 'gc_deleted_projects', 'users']), M.readDoc(), P._D.inbox().catch(function(){ return []; })]);
  let pool = { byId: {} }; try { pool = (await P.loadPool()).pool; } catch (e) {}
  const v = P.mmView({ projects: d.projects, deleted: d.gc_deleted_projects, photos: d.gc_photos, users: d.users, doc: doc, inbox: Array.isArray(inbox) ? inbox : [], pool: pool });
  let cc = {}; try { const sum = await P._D.kvGet('ccidx'); cc = (sum && sum.p) || {}; } catch (e) {}
  const CC = require('./_lib/cc-photos.js'), refs = {};
  v.jobs.forEach(function(j){ const p = (d.projects || []).find(function(x){ return x && String(x.id) === j.id; }); let ids = []; try { ids = CC.ccIdsOf(p); } catch (e) {}
    ids.forEach(function(id){ const r = cc[id]; if (Array.isArray(r)) { j.ccCount = (j.ccCount || 0) + (+r[0] || 0); if (!j.ccCover && /^https:\/\//.test(String(r[2] || ''))) j.ccCover = String(r[2]); } });
    j.photos.forEach(function(p){ refs[p.thumbRef] = 1; }); });
  const urls = await P._D.signMany(Object.keys(refs).slice(0, 300));
  const res = { ok: true, role: role, jobs: v.jobs, leads: v.leads, urls: urls };
  const bad = P.hasMoney({ jobs: v.jobs, leads: v.leads });
  if (bad) return { ok: false, status: 500, error: 'Held back: a money field (' + bad + ') would have shown.' };
  return res;
}
