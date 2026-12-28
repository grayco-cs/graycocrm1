// netlify/functions/aiwork.js — patch AIWORK (owner 12/28): the CRM's door to "Add takeoff / AI work" (the work is in _lib/aiwork.js, the shared
// rules in /aiwork-core.js). Signed-in GrayCo staff whose role sees takeoffs and prices; never a sub, a customer or the bid site.
//   POST { action: 'list', since } · { action: 'save', items } · { action: 'archive', id, on }
'use strict';
require('./_lib/pause.js').install();   /* the one guard every text / e-mail passes; this function sends nothing */
const L = require('./_lib/aiwork.js');
function s(v){ return v == null ? '' : String(v).trim(); }
const ORIGINS = ['https://crm.grayco-cs.com', 'https://graycocrm1.netlify.app'];
function cors(event){ const h = (event && event.headers) || {}, o = s(h.origin || h.Origin).replace(/\/$/, '');
  return { 'Access-Control-Allow-Origin': ORIGINS.indexOf(o) > -1 ? o : ORIGINS[0], Vary: 'Origin', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }; }
exports.handler = async function(event){
  event = event || {};
  const headers = Object.assign(cors(event), { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  const say = (code, o) => ({ statusCode: code, headers, body: JSON.stringify(o) });
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers, body: '' };
  if (event.httpMethod !== 'POST') return say(405, { ok: false, error: 'Method not allowed' });
  let body = null; try { body = JSON.parse(event.body || '{}'); } catch (e) {}
  if (!body || typeof body !== 'object') return say(400, { ok: false, error: 'Bad request' });
  try {
    const who = await (exports._auth || require('./bid-inbox.js')._test.staffAuth)(event);
    if (!who.ok) return say(who.code || 401, { ok: false, error: who.error || 'Sign in to the CRM.' });
    if (!exports._deps && !(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY)) return say(500, { ok: false, error: 'The CRM storage is not set up here.' });
    const D = exports._deps || L.realDeps(), N = require('./_lib/nomoney.js'); let users = null;
    try { users = await (D.users ? D.users() : require('./portal.js')._core.kvRead(['users']).then(x => x && x.users)); } catch (e) { users = null; }
    const data = Array.isArray(users) ? { users } : null;
    if (data && N.switchedOff(who, data)) return say(403, { ok: false, error: 'This account is switched off in the CRM.' });
    const me = (data ? users : []).find(u => u && u.active !== false && s(u.email).toLowerCase() === s(who.email).toLowerCase());
    if (me) { who.name = s(me.name) || s(who.name); who.id = s(me.id); }
    who.seesPrices = N.seesPrices(who, data);
    who.takeoffs = who.admin || who.office || (who.seesPrices && !/market/i.test(s(me && me.role) + ' ' + s(who.role)));
    const out = await L.act(D, who, body, users);
    return say(out.code || 200, out);
  } catch (e) { return say(500, { ok: false, error: 'It could not be saved just now. Try again.' }); }
};
