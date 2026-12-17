// netlify/functions/arch90.js — patch ARCH90: the CRM's door to 📦 90-day archive file (the Owner only — by role). The work is in
// _lib/arch90.js, the rules in /arch90-core.js. The ZIP itself is built and verified in the Owner's browser; this function answers
// small JSON only (state, make, scope, report, downloaded, confirm, cancel, find, restore).
'use strict';
require('./_lib/pause').install();   /* data-entry mode: every outbound send is checked here first */
const L = require('./_lib/arch90.js');
function s(v){ return v == null ? '' : String(v).trim(); }
const ORIGINS = ['https://crm.grayco-cs.com', 'https://graycocrm1.netlify.app'];
function cors(event){ const h = (event && event.headers) || {}, o = s(h.origin || h.Origin).replace(/\/$/, '');
  return { 'Access-Control-Allow-Origin': ORIGINS.indexOf(o) > -1 ? o : ORIGINS[0], Vary: 'Origin', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }; }
exports.handler = async function(event){
  event = event || {};
  const headers = Object.assign(cors(event), { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers, body: '' };
  if (event.httpMethod !== 'POST') return { statusCode: 405, headers, body: JSON.stringify({ ok: false, error: 'Method not allowed' }) };
  let body = {}; try { body = JSON.parse(event.body || '{}') || {}; } catch (e) { return { statusCode: 400, headers, body: JSON.stringify({ ok: false, error: 'Bad request' }) }; }
  const who = await (exports._auth || require('./bid-inbox.js')._test.staffAuth)(event);
  if (!who.ok) return { statusCode: who.code || 401, headers, body: JSON.stringify({ ok: false, error: who.error || 'Sign in to the CRM.' }) };
  if (!(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY) && !exports._deps) return { statusCode: 500, headers, body: JSON.stringify({ ok: false, error: 'SUPABASE_SERVICE_KEY not set.' }) };
  const D = exports._deps || L.realDeps();
  try { const out = await L.act(D, who, body); return { statusCode: out.code || 200, headers, body: JSON.stringify(out) }; }
  catch (e) { return { statusCode: 502, headers, body: JSON.stringify({ ok: false, error: s(e && e.message || e).slice(0, 200) }) }; }
};
