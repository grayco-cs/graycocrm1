// netlify/functions/billmethods.js — patch BILLMETHODS: billing setups (signed-in staff only; admin / office / PM by role).
//   POST { action: 'suggest', projectId, found, setup, file, docId, text? }
//        A contract / document was read and states billing requirements → ONE "💳 Suggested billing setup" card on ✅ Approvals
//        (record_fix: a person approves; the CRM page applies it). With `text`, the server reads the words itself (its reading wins).
//   POST { action: 'detect', text }   what the words state (nothing is saved).
// Nothing here sends anything to a customer, a sub or a GC.
'use strict';
require('./_lib/pause').install();   /* data-entry mode — every outbound send is checked first */
const portal = require('./portal.js');
const BM = () => require('./_lib/billmethods.js');
function s(v){ return v == null ? '' : String(v).trim(); }
exports.handler = async function(event){
  event = event || {};
  const C = portal._core, cors = C.gcCors(event, 'POST, OPTIONS');
  const headers = Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, cors);
  const J = function(code, o){ return { statusCode: code, headers: headers, body: JSON.stringify(o) }; };
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers: cors, body: '' };
  if (event.httpMethod !== 'POST') return J(405, { ok: false, error: 'POST only' });
  if (String(event.body || '').length > 200000) return J(413, { ok: false, error: 'Too big' });
  const who = await C.gcStaffAuth(event);
  if (!who.ok) return J(who.statusCode || 401, { ok: false, error: who.error });
  let body = {}; try { body = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, { ok: false, error: 'Bad request' }); }
  try {
    const a = s(body.action);
    if (a === 'detect') { if (!(await BM().mayBillNow(who))) return J(403, { ok: false, error: 'Only an admin, the office or a PM sets up billing.' }); return J(200, Object.assign({ ok: true }, require('../../billmethods-core.js').detect(String(body.text || '').slice(0, 60000)))); }
    if (a === 'suggest') { const r = await BM().suggest(body, who); return J(r.status, r.out); }
    return J(400, { ok: false, error: 'Unknown action.' });
  } catch (e) { return J(500, { ok: false, error: 'Something went wrong: ' + s(e && e.message).slice(0, 120) }); }
};
