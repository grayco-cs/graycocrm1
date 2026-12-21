// netlify/functions/mailguard.js — patch MAILGUARD: ⚙ Admin → 🛡 Security (the mail & attack guard). _lib/mailguard.js has the rules.
//   GET ?digest=1                        → PUBLIC, read-only: the scrubbed incident digest + counts (patch WATCHQUIET)
//   GET                                  → ADMINS: quarantine, active blocks, paused addresses / automations, incidents, settings
//   POST { op: approve | release | archive | block-sender | unblock | resume | save | known-add, … }  → ADMINS (by role, never a name)
//   POST { op: 'unlock-start', email }   → PUBLIC: a locked STAFF account gets an unlock code at its own GrayCo e-mail (same answer always)
//   POST { op: 'unlock', email, code }   → PUBLIC: the code lifts that account's lock (the IP that failed stays blocked)
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first */
function s(v){ return v == null ? '' : String(v).trim(); }
function env(k){ return s(process.env[k]); }
function T(){ return require('./bid-inbox.js')._test; }
function MG(){ return require('./_lib/mailguard.js'); }
function J(code, body, extra){ return { statusCode: code, headers: Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, extra || {}), body: JSON.stringify(body) }; }
function cors(event){
  const allowed = (env('SITE_ORIGIN') || 'https://graycocrm1.netlify.app,https://crm.grayco-cs.com').split(',').map(x => x.trim().replace(/\/$/, '')).filter(Boolean);
  const h = (event && event.headers) || {}, k = Object.keys(h).find(x => x.toLowerCase() === 'origin'), origin = s(k ? h[k] : '').replace(/\/$/, '');
  return { 'Access-Control-Allow-Origin': allowed.indexOf(origin) > -1 ? origin : allowed[0], Vary: 'Origin', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
}
const D = { auth: event => T().staffAuth(event) };   /* tests swap it */
/* patch WATCHQUIET: GET ?digest=1 — no sign-in, read-only, scrubbed (_lib/mailguard.js digest(): incidents + counts only), so a scheduled
   chat check can see new 🛡 alerts (they no longer e-mail / push). 30 an hour per connection, cached 5 minutes (as fieldwatch?digest=1). */
const DIGEST_HOUR_MAX = 30, DIGEST_CACHE_MS = 5 * 60e3, DIG = new Map(); let CACHE = null;
function hdr(event, name){ const h = (event && event.headers) || {}; const k = Object.keys(h).find(x => x.toLowerCase() === name); return k ? s(h[k]) : ''; }
function ipKey(event){ const ip = (hdr(event, 'x-nf-client-connection-ip') || hdr(event, 'x-forwarded-for').split(',')[0] || hdr(event, 'client-ip') || '').trim().slice(0, 64) || 'unknown';
  return require('crypto').createHash('sha256').update('mgd|' + ip).digest('hex').slice(0, 16); }
async function digestGet(event){
  const now = Date.now(), plain = { 'X-Robots-Tag': 'noindex, nofollow, noarchive', 'X-Content-Type-Options': 'nosniff' };
  const k = ipKey(event), l = (DIG.get(k) || []).filter(t => now - t < 3600e3); DIG.set(k, l); if (DIG.size > 5000) DIG.clear();
  if (l.length >= DIGEST_HOUR_MAX) return J(429, { error: '30 an hour at most' }, plain);
  l.push(now);
  const cache = Object.assign({ 'Cache-Control': 'public, max-age=300' }, plain);
  if (CACHE && now - CACHE.at < DIGEST_CACHE_MS) return { statusCode: 200, headers: Object.assign({ 'Content-Type': 'application/json' }, cache), body: CACHE.body };
  const body = JSON.stringify(await MG().digest());
  CACHE = { at: now, body };
  return { statusCode: 200, headers: Object.assign({ 'Content-Type': 'application/json' }, cache), body };
}
async function handler(event){
  event = event || {};
  const C = cors(event), m = s(event.httpMethod).toUpperCase();
  if (m === 'OPTIONS') return J(200, {}, C);
  let b = {};
  if (m === 'POST') { try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, { ok: false, error: 'Not JSON.' }, C); } }
  if (m === 'GET' && s((event.queryStringParameters || {}).digest) === '1') { try { return await digestGet(event); } catch (e) { return J(503, { ok: false, error: 'Busy — try again.' }); } }   /* patch WATCHQUIET */
  if (b.op === 'unlock-start') return J(200, await MG().unlockStart(s(b.email)), C);
  if (b.op === 'unlock') { const r = await MG().unlockFinish(s(b.email), s(b.code)); return J(r.ok ? 200 : 400, r, C); }
  const who = await D.auth(event); if (!who.ok) return J(who.code || 401, { ok: false, error: who.error }, C);
  if (!who.admin) return J(403, { ok: false, adminOnly: true, error: 'Only an Admin can open 🛡 Security.' }, C);
  try {
    if (m === 'GET') return J(200, await MG().view(), C);
    if (m === 'POST') { const r = await MG().act(b, who); return J(r.ok ? 200 : 409, r, C); }
    return J(405, { ok: false, error: 'GET or POST.' }, C);
  } catch (e) { return J(503, { ok: false, error: 'Busy — try again (' + s(e && e.message).slice(0, 80) + ').' }, C); }
}
exports.handler = require('./_lib/pubguard.js').wrap('mailguard', handler, { preset: 'login' });
exports._t = { D, handler, resetCache: () => { CACHE = null; DIG.clear(); } };
