// netlify/functions/bigupload.js — patch BIGUPLOAD: a short-lived signed upload token for ONE path, so the browser can send a plan set of
// any size straight to Supabase Storage (TUS, 6 MB pieces, resumable — /bigupload.js). GrayCo staff only (the CRM staff list); the
// service key stays here. The work is in _lib/bigupload.js.
//   POST { action: 'start', target: 'bid' | 'crm', name, type, size } · POST { action: 'renew', target, path }
'use strict';
require('./_lib/pause.js').install();   /* the one guard every text / e-mail passes (data-entry mode, quiet hours, limits) */
const L = require('./_lib/bigupload.js');
function s(v){ return v == null ? '' : String(v).trim(); }
const ORIGINS = ['https://crm.grayco-cs.com', 'https://bids.grayco-cs.com', 'https://graycocrm1.netlify.app'];
function cors(event){ const h = (event && event.headers) || {}, o = s(h.origin || h.Origin).replace(/\/$/, '');
  return { 'Access-Control-Allow-Origin': ORIGINS.indexOf(o) > -1 ? o : ORIGINS[0], Vary: 'Origin', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }; }
exports.handler = async function(event){
  event = event || {};
  const headers = Object.assign(cors(event), { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  const out = (code, b) => ({ statusCode: code, headers, body: JSON.stringify(b) });
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers, body: '' };
  if (event.httpMethod !== 'POST') return out(405, { ok: false, error: 'Method not allowed' });
  let body = {}; try { body = JSON.parse(event.body || '{}') || {}; } catch (e) { return out(400, { ok: false, error: 'Bad request' }); }
  const who = await (exports._auth || require('./bid-inbox.js')._test.staffAuth)(event);
  if (!who || !who.ok) return out((who && who.code) || 401, { ok: false, error: (who && who.error) || 'Sign in to the CRM.' });
  const D = exports._deps || L.realDeps();
  if (D.configured && !D.configured()) return out(500, { ok: false, error: 'SUPABASE_SERVICE_KEY not set.' });
  try {
    const r = await L.act(D, who, body);
    return out(r.code || 200, r);
  } catch (e) { return out(e && e.code || 502, { ok: false, error: s(e && e.message || e).slice(0, 200) }); }
};
