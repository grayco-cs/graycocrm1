// netlify/functions/lead-nudge.js — patch NUDGEPM: 🔔 Nudge the PM about a lead at risk (owner 12/14: "need to be able to nudge the PM a
// notification"). POST with the person's CRM sign-in (staff only — portal._core.gcStaffAuth). The rules live in _lib/leadnudge.js.
//   { op: 'send', leadId, note?, lead? }        one lead → the PM's push (held in staff quiet hours) + inbox card (+ a text only if opted in)
//   { op: 'all', items: [{ leadId, lead? }], note? }   "Nudge all" → one push per PM listing their leads
//   { op: 'status', leadIds: [] }               the last nudge per lead ("Nudged 2h ago"; one per lead every 4 hours)
require('./_lib/pause').install();   /* data-entry mode — every outbound send is checked first (staff pushes pass) */
const portal = require('./portal.js');
const NG = () => require('./_lib/leadnudge.js');
function s(v){ return v == null ? '' : String(v).trim(); }
async function act(body, who){
  const op = s(body.op) || 'status';
  let r;
  if ((op === 'send' || op === 'all') && !who.admin) return { status: 403, out: { ok: false, error: 'Only an admin can send a follow-up.' } };   /* NUDGETEXT (owner 12/16: "only admin can nudge") — by role */
  if (op === 'send') r = await NG().send(body, who);
  else if (op === 'all') r = await NG().sendAll(body, who);
  else if (op === 'status') r = await NG().status(body);
  else return { status: 400, out: { ok: false, error: 'Bad request' } };
  return { status: r.ok ? 200 : (r.code || 400), out: r };
}
exports._act = act;
exports.handler = async function(event){
  event = event || {};
  const C = portal._core, cors = C.gcCors(event, 'POST, OPTIONS');
  const headers = Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, cors);
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers: cors, body: '' };
  if (event.httpMethod !== 'POST') return { statusCode: 405, headers, body: JSON.stringify({ ok: false, error: 'POST only' }) };
  const who = await C.gcStaffAuth(event);
  if (!who.ok) return { statusCode: who.statusCode || 401, headers, body: JSON.stringify({ ok: false, error: who.error }) };
  let body = {}; try { body = JSON.parse(event.body || '{}'); } catch (e) { return { statusCode: 400, headers, body: JSON.stringify({ ok: false, error: 'Bad request' }) }; }
  try { const a = await act(body, who); return { statusCode: a.status, headers, body: JSON.stringify(a.out) }; }
  catch (e) { return { statusCode: 502, headers, body: JSON.stringify({ ok: false, error: 'Something went wrong: ' + s(e && e.message).slice(0, 120) }) }; }
};
