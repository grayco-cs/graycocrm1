/* planmake.js — patch PLANHASJOB: PlanBuilder's "Not sold yet" / "Already our job" (rules in _lib/planmake.js). Signed-in GrayCo staff only. */
'use strict';
require('./_lib/pause.js').install();   /* every function file: the send guard first */
const L = require('./_lib/planmake.js');
const s = v => v == null ? '' : String(v).trim();
exports.handler = async function(event){
  const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, J = (statusCode, b) => ({ statusCode, headers, body: JSON.stringify(b) });
  if (!event || event.httpMethod !== 'POST') return J(405, { ok: false, error: 'Method not allowed' });
  let body; try { body = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, { ok: false, error: 'Bad request' }); }
  const who = await (exports._auth || require('./bid-inbox.js')._test.staffAuth)(event); if (!who.ok) return J(who.code || 401, { ok: false, error: who.error || 'Sign in to the CRM.' });
  try { const r = await L.make(who, body); return J(r.ok ? 200 : r.code || 400, r); } catch (e) { console.error('[planmake]', s(e && e.message).slice(0, 200)); return J(502, { ok: false, error: 'It could not be saved just now. Your plan is safe. Try again.' }); }
};
