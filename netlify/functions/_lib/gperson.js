/* netlify/functions/_lib/gperson.js — patch MKTCONNECT: a person's OWN Google connection (gcal-oauth.js "Connect Google"), by what they allowed.
   Owner (12/25): "Make sure I can connect my Facebook Gmail YouTube etc very easily in my CRM".
   · tokenFor(who, need) → { ok, token } | { ok:false, why:'not_connected' | 'missing' | 'reconnect' | 'busy' }. `who` comes from the checked
     sign-in only. A saved connection whose e-mail is not this person's is never used: nobody reaches another person's mailbox, an admin either.
   · Tokens stay in the service-only store (_lib/gtok.js); they never go to the browser, a log or an error line. */
'use strict';
const TOKEN_URL = 'https://oauth2.googleapis.com/token', G = 'https://www.googleapis.com/auth/';
const NEED = { mail: [G + 'gmail.readonly', G + 'gmail.send'], youtube: [G + 'youtube.readonly'], business: [G + 'business.manage'], drive: [G + 'drive.readonly', G + 'drive.file'], away: [G + 'gmail.settings.basic'] };   /* each button asks only for its own part (Google Docs = drive, the away reply = away) */
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
const _D = { fetch: function(u, o){ return fetch(u, o); }, gtok: function(){ return require('./gtok.js'); }, now: function(){ return Date.now(); }, keys: function(){ return require('./mktkeys.js'); } };
function granted(rec, need){ const have = ' ' + s(rec && rec.scope).replace(/\s+/g, ' ') + ' '; return (NEED[need] || []).every(function(x){ return have.indexOf(' ' + x + ' ') >= 0; }); }
async function configured(){ try { await _D.keys().loadEnv(); } catch (e) {} return !!(s(process.env.GOOGLE_CLIENT_ID) && s(process.env.GOOGLE_CLIENT_SECRET)); }
/* the saved row of this e-mail (kept under the CRM name; two people with one name → the second one is kept under the e-mail) */
async function find(who){
  const em = low(who && who.email); if (!em) return null;
  for (const k of [s(who.name), em]) { if (!k) continue; const v = await _D.gtok().get(k); if (v && !v.revoked && low(v.email) === em) return { user: k, value: v }; }
  const hit = (await _D.gtok().list()).filter(function(x){ return x && x.value && !x.value.revoked && low(x.value.email) === em; })[0];
  return hit ? { user: hit.user, value: hit.value } : null;
}
async function save(name, email, tok){
  const cur = await _D.gtok().get(name); const key = cur && !cur.revoked && s(cur.email) && low(cur.email) !== low(email) ? low(email) : name;
  return _D.gtok().set(key, tok);
}
async function put(row, patch){   /* a connection made again in the meantime is not written over */
  const cur = await _D.gtok().get(row.user); if (cur && s(cur.refresh_token) !== s(row.value.refresh_token)) return;
  await _D.gtok().set(row.user, Object.assign({}, row.value, patch));
}
async function tokenFor(who, need){
  const row = await find(who); if (!row) return { ok: false, why: 'not_connected' };
  const v = row.value; if (!granted(v, need)) return { ok: false, why: 'missing' };
  if (v.lost) return { ok: false, why: 'reconnect' };
  if (s(v.access_token) && +v.expiry > _D.now() + 60e3) return { ok: true, token: s(v.access_token), email: low(v.email) };
  if (!s(v.refresh_token)) return { ok: false, why: 'reconnect' };
  if (!(await configured())) return { ok: false, why: 'busy' };
  let r, j = {};
  try { r = await _D.fetch(TOKEN_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: s(process.env.GOOGLE_CLIENT_ID), client_secret: s(process.env.GOOGLE_CLIENT_SECRET), refresh_token: s(v.refresh_token), grant_type: 'refresh_token' }).toString(), signal: AbortSignal.timeout(9000) }); j = await r.json(); } catch (e) { return { ok: false, why: 'busy' }; }
  if (!j || !j.access_token) { if (j && j.error === 'invalid_grant') { try { await put(row, { lost: true, access_token: '', expiry: 0 }); } catch (e) {} return { ok: false, why: 'reconnect' }; } return { ok: false, why: 'busy' }; }
  try { await put(row, { access_token: j.access_token, expiry: _D.now() + (+j.expires_in || 3600) * 1000, scope: s(j.scope) || s(v.scope) }); } catch (e) {}
  if (s(j.scope) && !granted({ scope: j.scope }, need)) return { ok: false, why: 'missing' };
  return { ok: true, token: j.access_token, email: low(v.email) };
}
/* what the screen may know: yes / no and the person's own address */
async function state(who){
  const row = await find(who), v = row && row.value, on = !!(v && !v.lost && (s(v.refresh_token) || s(v.access_token)));
  return { can: await configured(), connected: on, lost: !!(v && v.lost), as: on ? low(v.email) : '', mail: on && granted(v, 'mail'), youtube: on && granted(v, 'youtube'), drive: on && (!s(v.scope) || /\/auth\/drive/.test(v.scope)), away: on && (!s(v.scope) || granted(v, 'away')) };
}
async function off(who){ const row = await find(who); if (!row) return true; return _D.gtok().set(row.user, { revoked: true, revokedAt: new Date(_D.now()).toISOString(), why: 'person' }); }
module.exports = { NEED: NEED, granted: granted, configured: configured, find: find, save: save, tokenFor: tokenFor, state: state, off: off, _D: _D };
