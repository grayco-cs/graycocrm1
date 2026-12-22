// netlify/functions/owner-weekly.js — patch OWNWEEK: the Owner's desktop Home "📅 Friday update" card (GET → the latest Friday update,
// read-only). Owners only: the Owner tier by ROLE (owners.js admins() — an active admin who is not an Executive; exec.js tierOf owner),
// never a name. Anyone else → 403 (the card is not shown to them). Nothing is written; nothing goes to a customer.
'use strict';
require('./_lib/pause.js').install();   /* the one guard every text / e-mail passes (data-entry mode, quiet hours, limits) */
const GC_DEFAULT_ORIGINS = 'https://graycocrm1.netlify.app,https://crm.grayco-cs.com';
function hdr(event, name){ const h = (event && event.headers) || {}; const k = Object.keys(h).find(x => x.toLowerCase() === name); return k ? String(h[k] == null ? '' : h[k]) : ''; }
function cors(event){
  const allowed = (process.env.SITE_ORIGIN || GC_DEFAULT_ORIGINS).split(',').map(x => x.trim().replace(/\/$/, '')).filter(Boolean);
  const origin = hdr(event, 'origin').replace(/\/$/, '');
  return { 'Access-Control-Allow-Origin': allowed.indexOf(origin) > -1 ? origin : allowed[0], Vary: 'Origin', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET, OPTIONS', 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
}
function low(v){ return String(v == null ? '' : v).trim().toLowerCase(); }
const _D = {
  auth: event => require('./_lib/access.js').staff(event),
  isOwner: async email => { try { const X = require('./_lib/exec.js'), t = X.tierOf((await X.rowOf(email)) || { email }); if (t && t.exec) return false; if (t && t.owner) return true; } catch (e) {}
    try { const OW = require('./_lib/ownweek.js'), pp = await OW._D.people(); return OW.ownerTier(pp.users, pp.staff).indexOf(low(email)) >= 0; } catch (e) { return false; } },
  latest: () => require('./_lib/ownweek.js').latest()
};
exports._D = _D;
exports.handler = async function(event){
  const headers = cors(event);
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers, body: '' };
  if (event.httpMethod !== 'GET') return { statusCode: 405, headers, body: JSON.stringify({ ok: false, error: 'Method not allowed' }) };
  const who = await _D.auth(event);
  if (!who || !who.ok) return { statusCode: (who && who.statusCode) || 401, headers, body: JSON.stringify({ ok: false, error: (who && who.error) || 'Sign in first.' }) };
  if (!(await _D.isOwner(who.email))) return { statusCode: 403, headers, body: JSON.stringify({ ok: false, owner: false, error: 'The Friday update is for the Owners.' }) };
  const m = await _D.latest();
  const card = m ? require('./_lib/ownweek.js').card(m) : null;
  return { statusCode: 200, headers, body: JSON.stringify({ ok: true, owner: true, card }) };
};
