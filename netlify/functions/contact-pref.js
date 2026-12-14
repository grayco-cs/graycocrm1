// netlify/functions/contact-pref.js — patch OWNERDEC C: the per-person "🔕 E-mail off / 🔕 Texts off" switches (owner 12/4).
//   GET            → any signed-in staff: { ok, people: { "<kind>:<id>": { name, emails, phones, email:{off,by,at}, text:{off,by,at}, history } },
//                    canEdit }  (the badges on a customer, a lead, a job contact)
//   POST { kind, id, name, emails[], phones[], what: 'email'|'text', off: true|false }
//                  → admins and the office only (by role, never by name): turns one switch on / off; who and when are kept
//                    (history — turning it back on never removes anything)
//   patch CUSTREACH: POST { kind, id, name, emails[], phones[], what: 'reach', ch: [] | ['text'] | ['email'] | ['text','email'], pid? }
//                  → "how they want to hear from us" (Portal = [] is the default): admins / owners, the office, and the PM of that
//                    customer's job (pid, or any job of that customer). Who and when go on the person's history. GET adds canReach.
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
/* patch CUSTREACH: is this person the PM (or APM) of the job named (pid), or of any job of that customer (id / name)? */
async function isJobPm(who, b){
  try {
    const core = require('./portal.js')._core, data = await core.crmData(false), me = s(who && who.email).toLowerCase();
    if (!me) return false;
    const nm = s(b.name).toLowerCase(), cid = s(b.id);
    const jobs = (Array.isArray(data.projects) ? data.projects : []).filter(function(p){ return p && p.deleted !== true && (s(b.pid) ? s(p.id) === s(b.pid) : ((cid && (s(p.customerId) === cid || s(p.client).toLowerCase() === cid.toLowerCase())) || (nm && s(p.client).toLowerCase() === nm))); });
    return jobs.some(function(p){ const pm = core.pmOf(data, p); if (pm && s(pm.email).toLowerCase() === me) return true; const apm = s(p.apmEmail || p.apm_email).toLowerCase(); return !!apm && apm === me; });
  } catch (e) { return false; }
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
  const pmRole = /\b(pm|project\s*manager|apm|senior\s*pm)\b/i.test(s(who.role) + ' ' + s(who.title));   /* patch CUSTREACH: a PM may change "how they want to hear from us" on their own customer */
  try {
    if (m === 'GET') return J(200, { ok: true, people: await CP.list(), canEdit, canReach: canEdit || pmRole }, C);
    if (m !== 'POST') return J(405, { ok: false, error: 'Method not allowed.' }, C);
    let b = {}; try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, { ok: false, error: 'Not JSON.' }, C); }
    if (b.what === 'reach') {
      if (!canEdit && !(await (exports._isPm || isJobPm)(who, b))) return J(403, { ok: false, error: 'Only an owner, the office or this customer’s PM can change how they hear from us.' }, C);
      const r = await CP.set(b, who);
      if (r.ok) { try { console.log('[contact-pref] how-they-hear-from-us set to ' + (r.person.reach.ch.join('+') || 'portal') + ' for one ' + s(b.kind || 'customer') + ' by ' + s(who.email)); } catch (e) {} }
      return J(r.ok ? 200 : 400, Object.assign(r, { canEdit, canReach: true }), C);
    }
    if (!canEdit) return J(403, { ok: false, error: 'Only an admin or the office can turn a customer’s e-mail or texts off.' }, C);
    const r = await CP.set(b, who);
    if (r.ok) { try { console.log('[contact-pref] ' + s(b.what) + ' ' + (b.off ? 'OFF' : 'on') + ' for one ' + s(b.kind || 'customer') + ' by ' + s(who.email)); } catch (e) {} }
    return J(r.ok ? 200 : 400, Object.assign(r, { canEdit }), C);
  } catch (e) { return J(503, { ok: false, error: 'Could not reach the list just now — try again.' }, C); }
};
/* patch MAILGUARD: 🛡 the public-endpoint guard — blocked IPs, size / honeypot / disposable checks, per-IP limits, login lockout (_lib/pubguard.js) */
exports.handler = require('./_lib/pubguard.js').wrap('contact-pref', exports.handler, { preset: 'form' });
