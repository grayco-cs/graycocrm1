// netlify/functions/portal-pm.js
// GrayCo — 🏢 the PROPERTY MANAGER mode of the customer portal (patch PROPMGR): Home with every project grouped by property,
// the profile (properties, billing / PO, 📅 yearly budget items), the 💬 message board per property; and the CRM's side of it
// (👤 Customer 360 → 🏢 Property manager, 💬 Messages → 🏢 Property boards). The rules and the stores are in _lib/propmgr.js.
// Work requests and unit turns go through portal-req.js (action 'project' with { pm: {...} }).
//
// PUBLIC (the customer's link code in x-portal-token or a signed-in session in x-portal-session — exactly like portal-req.js):
//   POST {action:'home'}                         → { pm:false } for everyone else; a property manager: profile, jobs (by property),
//                                                  requests and their status, unread board posts, the form choices
//   POST {action:'profile-save', profile}        → their profile saved (plain text only)
//   POST {action:'board', propId}                → one board thread ('gen' = General)
//   POST {action:'board-post', propId, text, file?:{data,name}} → a post (one photo / PDF, 4 MB)
// STAFF (CRM sign-in + gc_staff):
//   staff-list · staff-pm {cid} · staff-profile-save {cid, profile} · staff-board {cid, propId} · staff-board-reply {cid, propId, text}
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first */
const PM = require('./_lib/propmgr.js');
let CORE = null;
function core(){ if (!CORE) CORE = require('./portal.js')._core; return CORE; }
function reply(code, headers, obj){ return { statusCode: code, headers: headers, body: JSON.stringify(obj) }; }
function sleep(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }

exports.handler = async function(event){
  event = event || {};
  const C = core(), t0 = Date.now();
  const headers = Object.assign(C.gcCors(event, 'POST, OPTIONS', 'x-portal-token, x-portal-session'), { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer' });
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers: headers, body: '' };
  if (event.httpMethod !== 'POST') return reply(405, headers, { ok: false, error: 'Method not allowed' });
  if (String(event.body || '').length > 6 * 1024 * 1024) return reply(413, headers, { ok: false, error: 'That photo is too big — send a smaller one.' });
  let body = {}; try { body = JSON.parse(event.body || '{}') || {}; } catch (e) { return reply(400, headers, { ok: false, error: 'Bad request' }); }
  if (!C.svcKey()) return reply(500, headers, { ok: false, error: 'Server setting missing: SUPABASE_SERVICE_KEY.' });
  const action = String(body.action || 'home');
  try {
    if (/^staff-/.test(action)) {
      const who = await C.gcStaffAuth(event);
      if (!who.ok) return reply(who.statusCode || 401, headers, { ok: false, error: who.error });
      const r = await PM.staffAction(body, who);
      return reply(r.code, headers, r.body);
    }
    const r = await PM.publicAction(event, body);
    if (r.code === 404) { const wait = 250 - (Date.now() - t0); if (wait > 0) await sleep(wait); }   /* a wrong code answers no faster than a right one */
    return reply(r.code, headers, r.body);
  } catch (e) {
    return reply(500, headers, { ok: false, error: 'Something went wrong — please call GrayCo 901-585-0944.' });
  }
};
exports._PM = PM;
/* patch MAILGUARD: 🛡 the public-endpoint guard — blocked IPs, size / honeypot / disposable checks, per-IP limits, login lockout (_lib/pubguard.js) */
exports.handler = require('./_lib/pubguard.js').wrap('portal-pm', exports.handler, { preset: 'portal' });
