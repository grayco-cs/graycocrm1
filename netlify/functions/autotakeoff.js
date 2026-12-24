// netlify/functions/autotakeoff.js — patch AUTOTAKEOFF: the CRM's door to ⚡ Auto takeoff records, the internal material lists,
// their approvals, the Assembly rules, the accuracy score and the auto 3D model (the work is in _lib/autotakeoff.js; the shared
// rules in /autotakeoff-core.js). Signed-in GrayCo staff with estimate work only (never a sub, a customer or the bid site);
// approve: an Admin or an estimator. Roles, never names. Keys come only from Netlify's environment. Nothing is ever sent.
//   POST { action: 'get', jobId } · { action: 'save', jobId, record } · { action: 'manual', jobId, trade, tradeRecord }
//   POST { action: 'approve' | 'unapprove', jobId, trade, sig } · { action: 'rules-get' } · { action: 'rules-save', rules }
//   POST { action: 'accuracy', jobId } · { action: 'model-save', jobId, project, model3d } · { action: 'model-get', jobId }
'use strict';
require('./_lib/pause.js').install();   /* the one guard every text / e-mail passes (data-entry mode, quiet hours, limits) */
const L = require('./_lib/autotakeoff.js');
function s(v){ return v == null ? '' : String(v).trim(); }
const ORIGINS = ['https://crm.grayco-cs.com', 'https://graycocrm1.netlify.app'];
function cors(event){ const h = (event && event.headers) || {}, o = s(h.origin || h.Origin).replace(/\/$/, '');
  return { 'Access-Control-Allow-Origin': ORIGINS.indexOf(o) > -1 ? o : ORIGINS[0], Vary: 'Origin', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }; }
const staffNameOf = {};   /* + AUTOTAKEOFF round 3: the person's name from the staff list (marks / library show it, never the e-mail) */
async function profileOf(email){
  const key = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '', base = (process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, '');
  if (!key || !email) return '';
  try { const r = await fetch(base + '/rest/v1/gc_staff?select=profile,name&email=eq.' + encodeURIComponent(s(email).toLowerCase()), { headers: { apikey: key, Authorization: 'Bearer ' + key } }); const rows = r.ok ? await r.json() : []; staffNameOf[s(email).toLowerCase()] = s(rows && rows[0] && rows[0].name); return s(rows && rows[0] && rows[0].profile); } catch (e) { return ''; }
}
exports.handler = async function(event){
  event = event || {};
  const headers = Object.assign(cors(event), { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers, body: '' };
  if (event.httpMethod !== 'POST') return { statusCode: 405, headers, body: JSON.stringify({ ok: false, error: 'Method not allowed' }) };
  let body = {}; try { body = JSON.parse(event.body || '{}') || {}; } catch (e) { return { statusCode: 400, headers, body: JSON.stringify({ ok: false, error: 'Bad request' }) }; }
  const who = await (exports._auth || require('./bid-inbox.js')._test.staffAuth)(event);
  if (!who.ok) return { statusCode: who.code || 401, headers, body: JSON.stringify({ ok: false, error: who.error || 'Sign in to the CRM.' }) };
  if (!exports._auth) who.profile = await profileOf(who.email);   /* an estimator may be one by profile (gc_staff.profile), not only by role */
  if (!exports._auth) who.name = staffNameOf[s(who.email).toLowerCase()] || s(who.name);
  if (!(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY) && !exports._deps) return { statusCode: 500, headers, body: JSON.stringify({ ok: false, error: 'SUPABASE_SERVICE_KEY not set.' }) };
  try {
    const D = exports._deps || L.realDeps(); let users = null;   /* patch TKNOMONEY: prices by the role in the people list; the list cannot be read = no prices (admins and the office stay) */
    try { users = await (D.users ? D.users() : require('./portal.js')._core.kvRead(['users']).then(function(x){ return x && x.users; })); } catch (e) { users = null; }
    if (Array.isArray(users) && require('./_lib/nomoney.js').switchedOff(who, { users: users })) return { statusCode: 403, headers, body: JSON.stringify({ ok: false, error: 'This account is switched off in the CRM.' }) };
    who.seesPrices = require('./_lib/nomoney.js').seesPrices(who, Array.isArray(users) ? { users: users } : null);
    const out = await L.act(D, who, body);
    return { statusCode: out.code || 200, headers, body: JSON.stringify(out) };
  } catch (e) {
    return { statusCode: 500, headers, body: JSON.stringify({ ok: false, error: 'The auto takeoff could not be saved just now. Try again.' }) };
  }
};
