// netlify/functions/msg-route.js — patch MSGROUTE: 💬 Messages → ➡ Send to… and ↩ Reply (the rules: _lib/msgroute.js).
//   POST { op: 'route', msgId, to, note }        → admins and the office: hand a message to a person (🔔 For you + their notification settings)
//   POST { op: 'reply', msgId, text, mode }      → staff: answer the sender where the message came from (bid site / sub portal through
//                                                   bid-hub; a customer's text / e-mail waits on ✅ Approvals — never sent from here)
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked first */
const MR = require('./_lib/msgroute.js');
function s(v){ return v == null ? '' : String(v).trim(); }
function env(k){ return s(process.env[k]); }
function J(code, body, extra){ return { statusCode: code, headers: Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, extra || {}), body: JSON.stringify(body) }; }
function cors(event){
  const allowed = (env('SITE_ORIGIN') || 'https://graycocrm1.netlify.app,https://crm.grayco-cs.com').split(',').map(x => x.trim().replace(/\/$/, '')).filter(Boolean);
  const h = (event && event.headers) || {}, k = Object.keys(h).find(x => x.toLowerCase() === 'origin'), origin = s(k ? h[k] : '').replace(/\/$/, '');
  return { 'Access-Control-Allow-Origin': allowed.indexOf(origin) > -1 ? origin : allowed[0], Vary: 'Origin', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
}
const _A = { auth: event => require('./bid-inbox.js')._test.staffAuth(event) };   /* tests swap it */
exports.handler = async function(event){
  event = event || {};
  const C = cors(event), m = s(event.httpMethod).toUpperCase();
  if (m === 'OPTIONS') return J(200, {}, C);
  if (m !== 'POST') return J(405, { ok: false, error: 'Method not allowed' }, C);
  const who = await _A.auth(event); if (!who || !who.ok) return J((who && who.code) || 401, { ok: false, error: (who && who.error) || 'Sign in first.' }, C);
  let b = {}; try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, { ok: false, error: 'Not JSON.' }, C); }
  try {
    let r;
    if (b.op === 'route') r = await MR.route(who, b);
    else if (b.op === 'reply') r = await MR.reply(who, b, event);
    else r = { code: 400, error: 'What do you want?' };
    if (r && r.code) return J(r.code, { ok: false, error: r.error }, C);
    return J(200, r, C);
  } catch (e) { console.warn('[msg-route]', e && e.message); return J(500, { ok: false, error: 'Something went wrong — try again.' }, C); }
};
exports._A = _A;
