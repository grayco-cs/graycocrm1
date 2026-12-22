// netlify/functions/jobarchive-drive.js — patch JOBARCHIVE: 🔌 the company Google Drive for the job archive (_lib/jobarchive-drive.js).
//   POST (signed-in staff) { op: 'status' }      → { connected, account } (Admins / the office)
//        { op: 'start' }                          → the Google sign-in address (Owners only: an Admin who is not an Executive)
//        { op: 'disconnect' }                     → Owners only
//   GET  ?code=…&state=…                          → Google comes back here; the signed state (10 minutes) names who pressed Connect.
'use strict';
require('./_lib/pause.js').install();   /* the one guard every text / e-mail passes (data-entry mode, quiet hours, limits) */
const DR = require('./_lib/jobarchive-drive.js');
function s(v){ return v == null ? '' : String(v).trim(); }
const ORIGINS = ['https://crm.grayco-cs.com', 'https://graycocrm1.netlify.app'];
function cors(event){ const h = (event && event.headers) || {}, o = s(h.origin || h.Origin).replace(/\/$/, '');
  return { 'Access-Control-Allow-Origin': ORIGINS.indexOf(o) > -1 ? o : ORIGINS[0], Vary: 'Origin', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' }; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function page(t, m){ return { statusCode: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }, body: '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(t) + '</title><body style="font:16px/1.5 Arial,sans-serif;max-width:520px;margin:40px auto;padding:0 16px;background:#fff;color:#14202e"><h2>' + esc(t) + '</h2><p>' + esc(m) + '</p><p><a href="/#jobarchive">Back to the CRM → 📦 Archive</a></p></body>' }; }
function owner(who){ const R = require('./_lib/staff-role.js'); return R.isAdmin(who) && !/executive/i.test(s(who.admin_tier || who.adminTier || who.tier)); }
exports.handler = async function(event){
  event = event || {};
  const headers = Object.assign(cors(event), { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers, body: '' };
  if (event.httpMethod === 'GET') {
    const q = event.queryStringParameters || {};
    if (q.error) return page('Google Drive not connected', 'Google said: ' + s(q.error) + '. Nothing was changed.');
    try { const r = await (exports._drive || DR).callback(s(q.code), s(q.state)); return page('✅ Google Drive connected', 'The job archive will file finished jobs into "GrayCo Job Archives" in ' + (r.email || 'this Google account') + '. You can close this tab.'); }
    catch (e) { return page('Google Drive not connected', s(e && e.message)); }
  }
  if (event.httpMethod !== 'POST') return { statusCode: 405, headers, body: JSON.stringify({ ok: false, error: 'Method not allowed' }) };
  let b = {}; try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return { statusCode: 400, headers, body: JSON.stringify({ ok: false }) }; }
  const who = await (exports._auth || require('./bid-inbox.js')._test.staffAuth)(event);
  if (!who.ok) return { statusCode: who.code || 401, headers, body: JSON.stringify({ ok: false, error: who.error || 'Sign in to the CRM.' }) };
  const R = require('./_lib/staff-role.js'), op = s(b.op), D = exports._drive || DR;
  try {
    if (op === 'status') { if (!R.isOfficeOrAdmin(who)) return { statusCode: 403, headers, body: JSON.stringify({ ok: false, error: 'Admins and the office only.' }) }; return { statusCode: 200, headers, body: JSON.stringify(Object.assign({ ok: true, owner: owner(who) }, await D.status())) }; }
    if (!owner(who)) return { statusCode: 403, headers, body: JSON.stringify({ ok: false, error: 'Only an Owner can connect or disconnect the company Google Drive.' }) };
    if (op === 'start') return { statusCode: 200, headers, body: JSON.stringify({ ok: true, url: D.authUrl(who) }) };
    if (op === 'disconnect') { await D.disconnect(who); return { statusCode: 200, headers, body: JSON.stringify({ ok: true }) }; }
    return { statusCode: 400, headers, body: JSON.stringify({ ok: false, error: 'Unknown op.' }) };
  } catch (e) { return { statusCode: 502, headers, body: JSON.stringify({ ok: false, error: s(e && e.message).slice(0, 200) }) }; }
};
