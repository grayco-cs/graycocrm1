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
    const env = (process.env.STAFF_EMAILS || '').split(',').map(function(s){ return s.trim().toLowerCase(); }).filter(Boolean);
    if (env.indexOf(email) > -1) role = 'staff';
  }
  if (!role) return { ok: false, statusCode: 403, error: 'This account (' + email + ') is not on the GrayCo staff list.' };
  return { ok: true, email: email, role: role, name: name, userId: user.id || '' };
}
/* ── end GrayCo staff check ────────────────────────────────────────────────── */

// netlify/functions/mkt-connect.js — patch MKTCONNECT: 📣 Marketing → YouTube and "Ready to post".
//   POST { op:'yt_get' }              admin / office / Marketing Manager → our channel and its newest videos (no key needed)
//   POST { op:'yt_set', link }        admin → our channel, from the link pasted once ('' forgets it)
//   POST { op:'ready' }               admin / office / Marketing Manager → the holiday pictures and videos with their words
// Signed-in people only; nothing is posted from here.
'use strict';
const M = require('./_lib/mkt.js'), MM = require('./_lib/mm.js'), YT = require('./_lib/ytube.js');
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function reply(code, headers, o){ return { statusCode: code, headers: headers, body: JSON.stringify(o) }; }
function channelOf(doc){ const y = M._cfg(doc).youtube || {}; return YT.CID.test(s(y.id)) ? y : null; }

async function ytGet(who){
  const doc = await M.readDoc(), ch = channelOf(doc); if (!ch) return { ok: true, channel: null, videos: [] };
  const f = await YT.feed(ch.id);
  return { ok: true, channel: { id: ch.id, name: s(f.name) || s(ch.name), url: 'https://www.youtube.com/channel/' + ch.id }, videos: f.ok ? f.videos : [], at: s(f.at), note: f.ok ? f.note : f.error };
}
async function ytSet(link, who){
  let row = null, r = { ok: true };
  if (s(link)) { r = await YT.resolve(link); if (!r.ok) return r; row = { id: r.id, name: r.name, by: s(who.name) || low(who.email), setAt: new Date().toISOString() }; }
  const w = await M.update(function(d){ const c = M._get(d, 'cfg', 'main') || { id: 'main' }; c.id = 'main'; c.youtube = row || { id: '' }; (d.cfg = d.cfg || {}).main = c; return [['cfg', 'main']]; });
  if (!w.ok) return { ok: false, error: 'Could not save just now. Try again.' };
  return row ? ytGet(who) : { ok: true, channel: null, videos: [] };
}
/* the holiday designs (both of each day), with the words the CRM already uses for them */
function ready(){
  const H = require('./_lib/holpost.js'), seen = {};
  return { ok: true, items: H.due(Date.now(), 380).filter(function(x){ const k = x.key + (x.b ? '_b' : ''); if (seen[k]) return false; seen[k] = 1; return true; })
    .map(function(x){ return { id: 'hol_' + x.key + (x.b ? '_b' : ''), group: 'Holidays', title: s(x.title), jpg: s(x.image).replace('https://crm.grayco-cs.com', ''), mp4: s(x.video).replace('https://crm.grayco-cs.com', ''), words: [s(x.caption)], day: s(x.day), computerPicture: true }; }) };
}

exports.handler = async function(event){
  event = event || {};
  const headers = Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, gcCors(event));
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: headers, body: '' };
  if (event.httpMethod !== 'POST') return reply(405, headers, { ok: false, error: 'POST only' });
  const who = await MM.orStaff(await gcStaffAuth(event), event);
  if (!who.ok) return reply(who.statusCode || who.code || 401, headers, { ok: false, error: who.error });
  let body = {}; try { body = JSON.parse(event.body || '{}') || {}; } catch (e) { return reply(400, headers, { ok: false, error: 'Bad request' }); }
  const op = s(body.op);
  let data = {}; try { data = await M.crmData(['users']); } catch (e) {}
  const role = M.roleOf(who, data), full = role === 'admin' || role === 'office' || role === 'marketing';
  try {
    if (!full) return reply(403, headers, { ok: false, error: 'Marketing is for the admins, the office and the Marketing Manager.' });
    if (op === 'yt_get') return reply(200, headers, Object.assign(await ytGet(who), { canSet: role === 'admin' }));
    if (op === 'yt_set') { if (role !== 'admin') return reply(403, headers, { ok: false, error: 'An admin sets our channel.' }); return reply(200, headers, Object.assign(await ytSet(body.link, who), { canSet: true })); }
    if (op === 'ready') return reply(200, headers, ready());
    return reply(400, headers, { ok: false, error: 'Unknown op' });
  } catch (e) { return reply(500, headers, { ok: false, error: 'That did not work just now. Try again.' }); }
};
exports.handler = require('./_lib/features.js').gate('marketing', exports.handler);
