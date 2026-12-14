// netlify/functions/sched-review.js — patch SCHEDREVIEW (owner 12/13). POST { op } from the CRM with the person's sign-in (staff only).
//   weather {points: [{lat, lon}], force?}   the 7-day forecast for the jobs' map points (Open-Meteo, free, no key) — read server side,
//                                            cached 3 h per point (_lib/schedreview.js). The CRM asks only when someone opens the
//                                            Schedule or taps ↻ — never on a browser timer.
//   wxnote {day, jobs: [{pid, moves}]}       after a 🌧 Weather day is saved: ONE note card on the Approvals inbox for the PM (the
//                                            affected subs + customers, built from the CRM's own records). Nothing is sent here.
require('./_lib/pause').install();   /* data-entry mode — every outbound send is checked first */
const portal = require('./portal.js');
const SR = () => require('./_lib/schedreview.js');
function s(v){ return v == null ? '' : String(v).trim(); }

async function act(body, who){
  const op = s(body.op);
  if (op === 'weather') return { status: 200, out: await SR().forecast(Array.isArray(body.points) ? body.points.slice(0, 20) : [], { force: body.force === true }) };
  if (op === 'wxnote') return { status: 200, out: await SR().wxCard(body, who) };
  return { status: 400, out: { ok: false, error: 'Bad request' } };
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
