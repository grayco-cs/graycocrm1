// netlify/functions/exec-admin.js — patch EXEC: ⚙ Admin → 👑 Owners & Executives and 🧾 Executive activity.
// The rules are in _lib/exec.js (Owners: every power; Executives: every admin power except the owner-only switches).
//
//   GET  ?action=me        (any staff)  → { tier: { owner, exec, title, grants, code }, executives: [e-mails] }
//   GET  ?action=list      (admins)     → { ready, owners: [...], executives: [{ email, name, title, grants, code, locked }], grants }
//   GET  ?action=activity  (Owners)     → { audit: [...], holds: [...] }   — what Executives did, and what is held for an Owner
//   POST { action:'tier', email, tier:'executive'|'owner'|'staff', title?, grants? }   (Owners; an Executive with the
//        Team access switch may make / remove Executives — never an Owner, never the switches)
//   POST { action:'lock' | 'unlock', email }   (Owners) — 🔒 Team access off + every session revoked + sign-in banned + their API codes,
//        portal sessions and Google connection off / Unlock: Team access and sign-in back (codes stay off: an Owner re-issues)
//   POST { action:'terminated' }               (admins) — lock every Executive the people list marks terminated / offboarded
//   POST { action:'decide', id, approve }       (Owners) — a held bulk change / mass send: approve (the Executive may do it
//        within the hour) or turn it down
//   POST { action:'export', what }              (any staff) — the CRM asks before an export: Owners yes; an Executive only
//        with the Export switch (and the Owners get a text); others as before (the screen decides)
//   GET  ?action=toassign  (Owners)     → patch TERMINATE: { open: [...], recent, terminations, people } — work of staff terminated by text
//   POST { action:'term-assign', id, email }   (Owners) — give one item on the 📥 To assign list to that active person
// Needs docs/executive-role.sql for anything to change; before it, every admin is an Owner and the list says so.
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first */
const crypto = require('crypto');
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
      const r = await fetch(url + '/rest/v1/gc_staff?select=*&email=eq.' + encodeURIComponent(email),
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
const X = () => require('./_lib/exec.js');
function low(v){ return String(v == null ? '' : v).trim().toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
exports.handler = async function(event){
  const headers = Object.assign(gcCors(event, 'GET, POST, OPTIONS'), { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  const J = function(code, body){ return { statusCode: code, headers, body: JSON.stringify(body) }; };
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers, body: '' };
  const who = await gcStaffAuth(event);
  if (!who.ok) return J(who.statusCode, { ok: false, error: who.error });
  const q = event.queryStringParameters || {}, E = X();
  const me = await E.tierFor(who.email);
  try {
    if (event.httpMethod === 'GET') {
      const a = q.action || 'me';
      if (a === 'me') { let execs = []; try { execs = (await E.list()).executives.filter(x => !x.locked).map(x => x.email); } catch (e) {}
        return J(200, { ok: true, tier: { owner: me.owner, exec: me.exec, admin: me.admin, title: me.title, grants: me.grants, code: me.code, ready: me.ready }, executives: execs }); }
      if (a === 'list') { if (!me.admin) return J(403, { ok: false, error: 'Only an admin can see this.' }); if (me.owner) { try { await E.lockTerminated(); } catch (e) {} }   /* an Executive marked terminated: locked before the list is shown */
        return J(200, Object.assign({ ok: true, me: { owner: me.owner, exec: me.exec } }, await E.list())); }
      if (a === 'activity') {
        if (!me.owner) return J(403, { ok: false, error: 'Only an Owner sees the Executive activity.' });
        const days = Math.min(90, Math.max(1, +q.days || 14)), since = new Date(E._D.now() - days * 864e5).toISOString();
        let audit = [], holds = [];
        try { const r = await E._D.sb('gc_exec_audit?select=id,at,actor_email,actor_code,actor_title,action,target,cnt,held&at=gte.' + encodeURIComponent(since) + '&order=at.desc&limit=500'); if (r.ok) audit = arr(await r.json()); } catch (e) {}
        try { const r = await E._D.sb('gc_exec_holds?select=id,at,actor_email,actor_code,actor_title,kind,target,cnt,status,decided_by,decided_at&order=at.desc&limit=200'); if (r.ok) holds = arr(await r.json()); } catch (e) {}
        return J(200, { ok: true, audit, holds });
      }
      if (a === 'toassign') { if (!me.owner) return J(403, { ok: false, error: 'Only an Owner sees the To assign list.' }); return J(200, Object.assign({ ok: true }, await require('./_lib/terminate.js').list())); }   /* patch TERMINATE */
      return J(400, { ok: false, error: 'Unknown action.' });
    }
    if (event.httpMethod !== 'POST') return J(405, { ok: false, error: 'Method not allowed' });
    let b = {}; try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, { ok: false, error: 'Invalid JSON' }); }
    if (b.action === 'export') { const g = await E.exportGate(who, String(b.what || 'an export').slice(0, 80)); return g ? J(g.status, { ok: false, error: g.error }) : J(200, { ok: true }); }
    if (b.action === 'tier') { const r = await E.setTier(who, b); return J(r.ok ? 200 : (r.status || 400), r); }
    if (b.action === 'lock') { const r = await E.lock(b.email, who, 'admin'); return J(r.ok ? 200 : (r.status || 400), r); }
    /* the people list was saved with someone's status changed: lock any Executive it marks terminated (the server reads the list itself — nothing in the request decides who) */
    if (b.action === 'terminated') { if (!me.admin) return J(403, { ok: false, error: 'Only an admin can do this.' }); const r = await E.lockTerminated(); return J(200, Object.assign({ ok: true }, r)); }
    if (b.action === 'term-assign') { if (!me.owner) return J(403, { ok: false, error: 'Only an Owner assigns this work.' }); const r = await require('./_lib/terminate.js').assign(who.email, String(b.id || ''), String(b.email || '')); return J(r.ok ? 200 : (r.status || 400), r); }   /* patch TERMINATE */
    if (b.action === 'unlock') { const r = await E.unlock(b.email, who); return J(r.ok ? 200 : (r.status || 400), r); }
    if (b.action === 'decide') {
      if (!me.owner) return J(403, { ok: false, error: 'Only an Owner decides a held change.' });
      const id = String(b.id || '').replace(/[^0-9a-zA-Z-]/g, ''); if (!id) return J(400, { ok: false, error: 'Which one?' });
      const r = await E._D.sb('gc_exec_holds?id=eq.' + encodeURIComponent(id) + '&status=eq.held', { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ status: b.approve === true ? 'approved' : 'declined', decided_by: who.email, decided_at: new Date(E._D.now()).toISOString() }) });
      let rows = []; try { rows = await r.json(); } catch (e) {}
      if (!r.ok || !arr(rows).length) return J(404, { ok: false, error: 'Not found, or already decided.' });
      return J(200, { ok: true, hold: rows[0] });
    }
    return J(400, { ok: false, error: 'Unknown action.' });
  } catch (e) { return J(500, { ok: false, error: String(e && e.message || e) }); }
};
