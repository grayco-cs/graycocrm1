// netlify/functions/contact-pref.js — patch OWNERDEC C: the per-person "🔕 E-mail off / 🔕 Texts off" switches (owner 12/4).
//   GET            → any signed-in staff: { ok, people: { "<kind>:<id>": { name, emails, phones, email:{off,by,at}, text:{off,by,at}, history } },
//                    canEdit }  (the badges on a customer, a lead, a job contact)
//   POST { kind, id, name, emails[], phones[], what: 'email'|'text', off: true|false }
//                  → admins and the office only (by role, never by name): turns one switch on / off; who and when are kept
//                    (history — turning it back on never removes anything)
// The rule itself is enforced where every send passes (_lib/pause.js → _lib/contactpref.js). Nothing is sent from here.
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first */
const CP = require('./_lib/contactpref.js');
function s(v){ return v == null ? '' : String(v).trim(); }
function env(k){ return s(process.env[k]); }
function J(code, body, extra){ return { statusCode: code, headers: Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, extra || {}), body: JSON.stringify(body) }; }
function cors(event){
  const allowed = (env('SITE_ORIGIN') || 'https://graycocrm1.netlify.app,https://crm.grayco-cs.com').split(',').map(x => x.trim().replace(/\/$/, '')).filter(Boolean);
  const h = (event && event.headers) || {}, k = Object.keys(h).find(x => x.toLowerCase() === 'origin'), origin = s(k ? h[k] : '').replace(/\/$/, '');
  return { 'Access-Control-Allow-Origin': allowed.indexOf(origin) > -1 ? origin : allowed[0], Vary: 'Origin', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
}
const NOT_STAFF = /^(sub|subcontractor|vendor|supplier|customer|client|portal|guest)$/;
exports.handler = async function(event){
  event = event || {};
  const C = cors(event), m = s(event.httpMethod).toUpperCase();
  if (m === 'OPTIONS') return J(200, {}, C);
  const who = await (exports._auth || require('./bid-inbox.js')._test.staffAuth)(event);
  if (!who || !who.ok) return J((who && who.code) || 401, { ok: false, error: (who && who.error) || 'Sign in first.' }, C);
  if (NOT_STAFF.test(s(who.role).toLowerCase())) return J(403, { ok: false, error: 'For GrayCo staff.' }, C);
  const canEdit = !!(who.admin || who.office);
  try {
    if (m === 'GET') return J(200, { ok: true, people: await CP.list(), canEdit }, C);
    if (m !== 'POST') return J(405, { ok: false, error: 'Method not allowed.' }, C);
    if (!canEdit) return J(403, { ok: false, error: 'Only an admin or the office can turn a customer’s e-mail or texts off.' }, C);
    let b = {}; try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, { ok: false, error: 'Not JSON.' }, C); }
    const r = await CP.set(b, who);
    if (r.ok) { try { console.log('[contact-pref] ' + s(b.what) + ' ' + (b.off ? 'OFF' : 'on') + ' for one ' + s(b.kind || 'customer') + ' by ' + s(who.email)); } catch (e) {} }
    return J(r.ok ? 200 : 400, Object.assign(r, { canEdit }), C);
  } catch (e) { return J(503, { ok: false, error: 'Could not reach the list just now — try again.' }, C); }
};
