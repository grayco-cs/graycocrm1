// netlify/functions/_lib/staykeep.js — patch STAYSIGNEDIN (owner 12/15: "Make sure everyone that signs in once stays signed in").
//
// A device's sign-in lives in the browser's own storage (localStorage). iPhone Safari (not a home-screen app) erases a site's
// storage after 7 days of Safari use without a visit to that site, and a phone short of space can do the same — the person
// then finds the sign-in screen although nobody signed them out. This keeps a BACKUP of that device's sign-in in a cookie the
// page cannot read (HttpOnly, Secure, SameSite=Strict, sent only to the one function that set it), sealed with AES-256-GCM
// under a key derived from the server's own service key (never stored anywhere). When the page finds its storage empty it
// asks that function once ("restore"); the function checks the sign-in is still good EXACTLY as every other call does
// (revoked / signed out / archived / off the staff list → nothing comes back and the cookie is removed) and hands it back.
// Sign out removes it. Nothing here makes any sign-in last longer than the server already allows.
const crypto = require('crypto');

const MAX_AGE = 400 * 86400;   // seconds: the longest a browser keeps a cookie (Chrome caps at 400 days); renewed on use

function key(){
  const k = String(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '');
  if (!k) return null;
  return crypto.createHash('sha256').update('gc-staykeep-v1:' + k).digest();
}
function b64u(b){ return Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function unb64u(s){ return Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64'); }

/* obj → sealed text (or '' when the server has no key) */
function seal(obj){
  const k = key(); if (!k) return '';
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', k, iv);
  const body = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
  return b64u(Buffer.concat([iv, c.getAuthTag(), body]));
}
/* sealed text → obj, or null (tampered, another server's key, not ours) */
function unseal(txt){
  try {
    const k = key(); if (!k || !txt || txt.length > 3000) return null;
    const raw = unb64u(txt); if (raw.length < 29) return null;
    const d = crypto.createDecipheriv('aes-256-gcm', k, raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    const out = Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString('utf8');
    const j = JSON.parse(out);
    return j && typeof j === 'object' ? j : null;
  } catch (e) { return null; }
}
function header(event, name){
  const h = (event && event.headers) || {};
  const f = Object.keys(h).find(function(x){ return x.toLowerCase() === name; });
  return f ? String(h[f] == null ? '' : h[f]) : '';
}
function cookieOf(event, name){
  const all = [header(event, 'cookie')].concat(Array.isArray(event && event.cookies) ? event.cookies : []).join(';');
  const parts = all.split(';');
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i].trim(), at = p.indexOf('=');
    if (at > 0 && p.slice(0, at) === name) return p.slice(at + 1);
  }
  return '';
}
/* two cookies: the sealed backup (HttpOnly, only sent to the function that set it) and a plain "<name>_on=1" flag the page can see,
   so a page with empty storage asks for the backup only when there is one (no call at all for someone never signed in there) */
function setCookies(name, path, value){
  return [name + '=' + value + '; Path=' + path + '; Max-Age=' + MAX_AGE + '; HttpOnly; Secure; SameSite=Strict',
    name + '_on=1; Path=/; Max-Age=' + MAX_AGE + '; Secure; SameSite=Strict'];
}
function clearCookies(name, path){
  return [name + '=; Path=' + path + '; Max-Age=0; HttpOnly; Secure; SameSite=Strict', name + '_on=; Path=/; Max-Age=0; Secure; SameSite=Strict'];
}
/* a request from another site never gets a sign-in back (SameSite=Strict already keeps the cookie away; this is the second lock) */
function sameSite(event, allowed){
  const o = header(event, 'origin').replace(/\/$/, '');
  if (!o) return true;   // same-origin fetches from older Safari can leave Origin off on POST: SameSite=Strict still applies
  return allowed.indexOf(o) > -1;
}

module.exports = { MAX_AGE, seal, unseal, cookieOf, setCookies, clearCookies, sameSite, header };
