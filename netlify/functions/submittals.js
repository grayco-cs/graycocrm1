// netlify/functions/submittals.js
// GrayCo — THE SUBMITTAL LOG (patch SUBMITTALS), the CRM's side. The rules: netlify/functions/_lib/submittals.js + /submittal-core.js.
// STAFF (CRM sign-in, gc_staff — the same check as gc-portal):
//   POST { op:'list', projectId }      → the job's submittals, its schedule entries (for "required by"), the subs to pick, canEdit
//   POST { op:'pins', projectId }      → the pinned submittals (sheet + x / y, element id) — for the plan sheet viewer and PlanBuilder
//   POST { op:'mine', scope }          → the PM list: overdue / ball in court (my jobs; admins and the office: every job)
//   POST { op:'save', projectId, id?, spec, title, type, subId, requiredBy, scheduleId, reviewer, reviewDue, notes }
//   POST { op:'status', projectId, id, status, comments, note, reviewDue }
//   POST { op:'attach', projectId, id, files:[{ ref, name, type }], shareSub } · { op:'file-flags', projectId, id, fileId, shareSub, removed }
//   POST { op:'pin', projectId, id, pin:{ sheetId, sheetLabel, x, y, elementId, room } | null }
//   POST { op:'archive' | 'restore', projectId, id } · { op:'file', projectId, id, fileId } → a short-lived link
// The sub's side is in subportal.js (action 'submittals'), with the portal's own sign-in. Nothing here contacts a customer.
'use strict';
require('./_lib/pause.js').install();   /* the one guard every text / e-mail passes (data-entry mode, quiet hours, limits) */
const L = require('./_lib/submittals.js');
function s(v){ return v == null ? '' : String(v).trim(); }
const ORIGINS = ['https://crm.grayco-cs.com', 'https://graycocrm1.netlify.app'];
function cors(event){ const h = (event && event.headers) || {}, o = s(h.origin || h.Origin).replace(/\/$/, '');
  return { 'Access-Control-Allow-Origin': ORIGINS.indexOf(o) > -1 ? o : ORIGINS[0], Vary: 'Origin', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }; }
exports.handler = async function(event){
  event = event || {};
  const headers = Object.assign(cors(event), { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' });
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers, body: '' };
  if (event.httpMethod !== 'POST') return { statusCode: 405, headers, body: JSON.stringify({ ok: false, error: 'Method not allowed' }) };
  let b = {}; try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return { statusCode: 400, headers, body: JSON.stringify({ ok: false, error: 'Bad request' }) }; }
  try {
    const who = await (exports._auth || require('./portal.js')._core.gcStaffAuth)(event);
    if (!who || !who.ok) return { statusCode: (who && who.statusCode) || 401, headers, body: JSON.stringify({ ok: false, error: (who && who.error) || 'Sign in to the CRM.' }) };
    const out = await L.staffAct(exports._deps || L.realDeps(), who, b);
    const code = out.code || 200; delete out.code;
    return { statusCode: code, headers, body: JSON.stringify(out) };
  } catch (e) {
    const m = s(e && e.message || e);
    return { statusCode: 502, headers, body: JSON.stringify({ ok: false, error: /busy/i.test(m) ? 'The log was busy — try again.' : 'Could not reach the submittal log (' + m.slice(0, 120) + ').' }) };
  }
};
exports.handler = require('./_lib/mailguard.js').seen(exports.handler);   /* patch PERSONWALL: a signed-in staff member's own click is not an automatic message */
