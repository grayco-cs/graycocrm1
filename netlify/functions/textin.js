// netlify/functions/textin.js — patch TEXTIN: the CRM's 📱 Texted in (files staff texted to the GrayCo number; _lib/textin.js).
//   GET  ?list=1[&pid=<job id>]  → staff: the newest 150 texted-in items (or only those on that job) + what they can be attached to
//   POST { op: 'attach', id, kind: job | bid | lead | general, targetId, title }  → staff: files it there (job: 🔒 staff only; bid: the
//        bid site's Plans & Documents, 🔒 GrayCo only until shared; lead: its Notes & activity) and closes its Office To-Do
//   POST { op: 'done', id }   → nothing to attach (kept, marked done)
//   POST { op: 'docs', id, docIds } → the CRM added its files to the job's Documents (still not shared — portalShare false)
// Signed-in GrayCo staff only (bid-inbox staffAuth). Nothing here texts or e-mails anyone.
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first */
const TI = require('./_lib/textin.js');
function s(v){ return v == null ? '' : String(v).trim(); }
function T(){ return require('./bid-inbox.js')._test; }
function J(code, body, extra){ return { statusCode: code, headers: Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, extra || {}), body: JSON.stringify(body) }; }
function cors(event){
  const allowed = (process.env.SITE_ORIGIN || 'https://graycocrm1.netlify.app,https://crm.grayco-cs.com').split(',').map(x => x.trim().replace(/\/$/, '')).filter(Boolean);
  const h = (event && event.headers) || {}, k = Object.keys(h).find(x => x.toLowerCase() === 'origin'), origin = s(k ? h[k] : '').replace(/\/$/, '');
  return { 'Access-Control-Allow-Origin': allowed.indexOf(origin) > -1 ? origin : allowed[0], Vary: 'Origin', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
}
exports.handler = async function(event){
  event = event || {};
  const C = cors(event), qs = event.queryStringParameters || {}, m = s(event.httpMethod).toUpperCase();
  if (m === 'OPTIONS') return J(200, {}, C);
  const who = await (exports._auth || (ev => T().staffAuth(ev)))(event);
  if (!who || !who.ok) return J((who && who.code) || 401, { ok: false, error: (who && who.error) || 'Sign in first.' }, C);
  try {
    if (m === 'GET') {
      const items = await TI.list({ pid: s(qs.pid).slice(0, 80) });
      const ch = qs.choices === '0' ? null : await TI.choices();
      return J(200, { ok: true, items, choices: ch, unfiled: items.filter(x => x && x.status === 'unfiled').length, limits: TI.LIMIT_TEXT }, C);
    }
    if (m !== 'POST') return J(405, { ok: false, error: 'Method not allowed' }, C);
    let b = {}; try { b = JSON.parse(event.isBase64Encoded ? Buffer.from(event.body || '', 'base64').toString('utf8') : (event.body || '{}')); } catch (e) { return J(400, { ok: false, error: 'Not JSON.' }, C); }
    const r = await TI.act(who, b);
    return J(r.code || 200, r.code ? { ok: false, error: r.error } : r, C);
  } catch (e) { return J(503, { ok: false, error: 'Texted in is busy — try again (' + s(e && e.message).slice(0, 120) + ').' }, C); }
};
