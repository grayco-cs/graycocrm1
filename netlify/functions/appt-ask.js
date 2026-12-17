// netlify/functions/appt-ask.js — patch APPTREPLY (owner 12/17, item 10): a customer asked by text to move an appointment.
//   GET  ?id=<request>                         → the request + the appointment as it is now (the 🔔 / 💬 link opens this in the CRM)
//   POST { id, op: 'move' }                    → "✅ Move it to <the time they asked for>" (only when a clear time was read)
//   POST { id, op: 'move', date, time }        → "📅 Pick a new time"
// Only the appointment's person, the job's PM / APM, the office or an admin (by role / assignment, never by name). The move is that
// person's own action: the schedule row gets the new day / time, and the normal "updated time" text goes to the customer
// (_lib/welcome.js sees the move — nudged right away, else the 10-minute run). Nothing is ever cancelled or deleted from here.
'use strict';
require('./_lib/pause').install();
function s(v){ return v == null ? '' : String(v).trim(); }
function J(code, body){ return { statusCode: code, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(body) }; }
const NOT_STAFF = /^(sub|subcontractor|vendor|supplier|customer|client|portal|guest)$/;
exports.handler = async function(event){
  event = event || {};
  const m = s(event.httpMethod).toUpperCase();
  if (m === 'OPTIONS') return J(200, {});
  const who = await (exports._auth || require('./bid-inbox.js')._test.staffAuth)(event);
  if (!who || !who.ok) return J((who && who.code) || 401, { ok: false, error: (who && who.error) || 'Sign in first.' });
  if (NOT_STAFF.test(s(who.role).toLowerCase())) return J(403, { ok: false, error: 'For GrayCo staff.' });
  const W = require('./_lib/welcome.js');
  try {
    if (m === 'GET') { const r = await W.askMove({ id: s((event.queryStringParameters || {}).id), op: 'view' }, who); return J(r.ok ? 200 : r.code || 400, r); }
    if (m !== 'POST') return J(405, { ok: false, error: 'Method not allowed.' });
    let b = {}; try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, { ok: false, error: 'Not JSON.' }); }
    const r = await W.askMove({ id: s(b.id), op: 'move', date: b.date, time: b.time }, who);
    if (r.ok) { try { const n = await W.tick({}); r.notice = { sent: n && Array.isArray(n.sent) ? n.sent.filter(x => x && x.ok).length : 0, paused: !!(n && n.paused) }; } catch (e) {} }   /* the updated-time text, now (quiet hours still hold it) */
    return J(r.ok ? 200 : r.code || 400, r);
  } catch (e) { return J(503, { ok: false, error: 'Could not reach the schedule just now — try again.' }); }
};
exports.handler = require('./_lib/pubguard.js').wrap('appt-ask', exports.handler, { preset: 'form' });
