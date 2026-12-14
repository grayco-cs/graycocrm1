// netlify/functions/drive-time.js — patch DRIVETIMES (owner 12/14). POST { legs: [{ id, o: {addr, lat, lng}, d: {addr, lat, lng} }] } (≤ 12)
// from the CRM's Schedule page (👤 My Schedule only) with the person's sign-in (staff only) → { ok, results: [{ id, min, mi, src }], road }.
// src 'road' = real road drive time (Google Routes API, server key); 'estimate' = no road service yet (≈ straight line, shown as "≈ estimate").
// Each origin/destination pair is cached (_lib/drivetimes.js: hashed key, no addresses stored). The CRM asks only for pairs it has
// not seen — never on a browser timer.
require('./_lib/pause').install();   /* data-entry mode — every outbound send is checked first */
const portal = require('./portal.js');
let DT = null;
function lib(){
  if (DT) return DT;
  const BI = () => require('./bid-inbox.js')._lib;
  DT = require('./_lib/drivetimes.js').make({ kvGet: function(k){ return BI().kvGet(k); }, kvCas: function(k, f){ return BI().kvCas(k, f); } });
  return DT;
}
exports._lib = lib;
exports._set = function(x){ DT = x; };
exports.handler = async function(event){
  event = event || {};
  const C = portal._core, cors = C.gcCors(event, 'POST, OPTIONS');
  const headers = Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, cors);
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers: cors, body: '' };
  if (event.httpMethod !== 'POST') return { statusCode: 405, headers, body: JSON.stringify({ ok: false, error: 'POST only' }) };
  const who = await C.gcStaffAuth(event);
  if (!who.ok) return { statusCode: who.statusCode || 401, headers, body: JSON.stringify({ ok: false, error: who.error }) };
  let body = {}; try { body = JSON.parse(event.body || '{}') || {}; } catch (e) { return { statusCode: 400, headers, body: JSON.stringify({ ok: false, error: 'Bad request' }) }; }
  try { return { statusCode: 200, headers, body: JSON.stringify(await lib().legs(body.legs)) }; }
  catch (e) { return { statusCode: 502, headers, body: JSON.stringify({ ok: false, error: 'Drive times are unavailable right now.' }) }; }
};
