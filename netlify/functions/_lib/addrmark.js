/* _lib/addrmark.js — patch ADDRSIGN (owner's list 12/24): the portal sessions that were opened with only the job address + the last 4 digits, before
   that sign-in asked for a code. They stay signed in and can look at the job; a password, a team change and a SIGNATURE need a sign-in with a code.
   The mark is a row 'av:<session id>' in gc_portal_lock (fails 1 = last 4, 2 = code); older ones are known by a "last4 · ok" line in the address log
   at the very moment they were made. A link (x-portal-token) is not a session: it works as before. */
'use strict';
const crypto = require('crypto');
const s = function(v){ return v == null ? '' : String(v).trim(); };
const SAY = 'To keep your project safe, we need a 6-digit code first. Sign out, sign in again, and type the code we send you.';
function core(){ return require('../portal.js')._core; }   /* on use, not on load: portal.js → … → this file */
async function get(table, qs){
  const C = core(), r = await fetch(C.sbUrl() + '/rest/v1/' + table + '?' + qs, { headers: C.H() });
  if (!r.ok) throw new Error('database ' + r.status);
  const j = await r.json(); return Array.isArray(j) ? j : [];
}
async function how(sid){ const r = (await get('gc_portal_lock', 'select=fails&id=eq.' + encodeURIComponent('av:' + sid)))[0]; return r ? Number(r.fails) || 1 : 0; }
async function needsCode(sid){
  const h = await how(sid); if (h) return h === 1;
  const row = (await get('gc_portal_session', 'select=created_at&id=eq.' + encodeURIComponent(sid)))[0], at = row ? Date.parse(row.created_at) : 0; if (!at) return false;
  const cur = (await get('gc_lead_inbox_kv', 'select=value&key=eq.gc_portal_addr_log'))[0];
  let l = cur ? cur.value : []; if (typeof l === 'string') { try { l = JSON.parse(l); } catch (e) { l = []; } }
  return (Array.isArray(l) ? l : []).some(function(x){ const d = Date.parse(x && x.at) - at; return x && x.ok === true && x.how === 'last4' && d >= -1000 && d < 5000; });
}
/* before a signature is taken: → null (go on) or { status, out } to answer. Not readable just now = not signed (try again), never waved through */
async function signStop(event){
  const C = core(); if (C.TOKEN_RE.test(s(C.gcHeader(event, 'x-portal-token')))) return null;   /* the very same test the signing pages use */
  const sess = s(C.gcHeader(event, 'x-portal-session')); if (!sess) return null;
  try { return (await needsCode(crypto.createHash('sha256').update(sess).digest('hex'))) ? { status: 403, out: { ok: false, needCode: true, error: SAY } } : null; }
  catch (e) { return { status: 503, out: { ok: false, error: 'We could not check your sign-in just now. Please try again in a minute.' } }; }
}
module.exports = { SAY: SAY, how: how, needsCode: needsCode, signStop: signStop };
