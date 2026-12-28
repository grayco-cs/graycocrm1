/* netlify/functions/_lib/mktkeys.js — patch MKTTRENDS: the ad / social platform keys, SEALED, server side only.
   Owner (12/13): "approving in the CRM must APPLY the change automatically … keys stored server-side as sealed secrets like
   srv_sam_key in gc_admin_kv, never in the browser."

   Where they live: gc_admin_kv (service key only) — one row per platform:
     srv_gads    Google Ads: OAuth client id / secret when it is not the CRM's own Google client, login (manager) customer id, customer id
     srv_meta    Facebook Page id, Page token, Instagram Business user id
     srv_gbp     Google Business Profile account id, location id, refresh token (+ optional OAuth client id / secret)
     srv_tiktok  TikTok client key / secret (the existing 🔌 Connections sign-in then works)
   Each value is { sealed: '<aes-256-gcm>', last4: { field: '1234' }, at, by } — the key is derived from the service key, the
   same way as srv_sam_key (bid-watch.js). Only "set / not set" and the last 4 characters ever leave the server.
   The OAuth refresh tokens the platforms send back (gc_ads_tokens, _lib/mkt2.js) are sealed in place: sealTok / openTok.
   loadEnv(): before a function calls a platform, a key that is NOT already a Netlify environment variable is put into this
   function's own process.env from the sealed store (memory only, never logged, never returned) — so the existing
   posting / ads code (social.js, soc.js, mkt2.js) works with keys entered in the CRM, and Netlify variables still win. */
'use strict';
const crypto = require('crypto');
function s(v){ return v == null ? '' : String(v).trim(); }
function svc(){ return process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY || ''; }
function sealKey(){ return crypto.createHash('sha256').update('gc-mktkeys:' + svc()).digest(); }
function seal(txt){ const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', sealKey(), iv); const enc = Buffer.concat([c.update(String(txt), 'utf8'), c.final()]); return [iv.toString('base64'), c.getAuthTag().toString('base64'), enc.toString('base64')].join('.'); }
function unseal(v){ try { const p = s(v).split('.').map(function(x){ return Buffer.from(x, 'base64'); }); const d = crypto.createDecipheriv('aes-256-gcm', sealKey(), p[0]); d.setAuthTag(p[1]); return Buffer.concat([d.update(p[2]), d.final()]).toString('utf8'); } catch (e) { return ''; } }

/* platform → its fields: [field, env variable it stands in for, label, secret?] */
const PLATS = {
  gads: { key: 'srv_gads', label: 'Google Ads (Local Services budget + schedule)', fields: [
    ['devToken', 'GOOGLE_ADS_DEVELOPER_TOKEN', 'Developer token (Google does not use it any more) — optional', true], ['clientId', 'GOOGLE_ADS_CLIENT_ID', 'OAuth client ID — optional, else the CRM’s own Google client', false],
    ['clientSecret', 'GOOGLE_ADS_CLIENT_SECRET', 'OAuth client secret — optional', true], ['loginCustomerId', 'GOOGLE_ADS_LOGIN_CUSTOMER_ID', 'Manager (login) customer ID — optional', false],
    ['customerId', 'GOOGLE_ADS_CUSTOMER_ID', 'Customer ID of the LSA account — optional, found by itself', false]] },
  meta: { key: 'srv_meta', label: 'Facebook Page + Instagram Business', fields: [
    ['pageId', 'META_PAGE_ID', 'Facebook Page ID', false], ['pageToken', 'META_PAGE_TOKEN', 'Long-lived Page access token', true], ['igUserId', 'META_IG_USER_ID', 'Instagram Business user ID', false]] },
  gbp: { key: 'srv_gbp', label: 'Google Business Profile', fields: [
    ['accountId', 'GBP_ACCOUNT_ID', 'Account ID', false], ['locationId', 'GBP_LOCATION_ID', 'Location ID', false], ['refresh', 'GBP_REFRESH_TOKEN', 'Refresh token', true],
    ['clientId', 'GOOGLE_CLIENT_ID', 'OAuth client ID (if not on Netlify)', false], ['clientSecret', 'GOOGLE_CLIENT_SECRET', 'OAuth client secret (if not on Netlify)', true]] },
  tiktok: { key: 'srv_tiktok', label: 'TikTok (Content Posting API)', fields: [['clientKey', 'TIKTOK_CLIENT_KEY', 'Client key', false], ['clientSecret', 'TIKTOK_CLIENT_SECRET', 'Client secret', true]] },
  /* patch MKTCONNECT: the one-time app keys behind the "Connect" buttons (Marketing → Connect → First time only) */
  fbapp: { key: 'srv_fbapp', label: 'Facebook sign-in (Connect button)', fields: [['appId', 'META_APP_ID', 'App ID', false], ['appSecret', 'META_APP_SECRET', 'App secret', true]] },
  linkedin: { key: 'srv_linkedin', label: 'LinkedIn', fields: [['clientId', 'LINKEDIN_CLIENT_ID', 'Client ID', false], ['clientSecret', 'LINKEDIN_CLIENT_SECRET', 'Client secret', true]] }
};
let deps = null;   /* tests: { adminKv(key, value?) } */
function L(){ return require('../bid-inbox.js')._lib; }
async function adminKv(key, value){
  if (deps && deps.adminKv) return deps.adminKv(key, value);
  if (value === undefined) { const r = await L().sb('gc_admin_kv?select=value&key=eq.' + encodeURIComponent(key)); if (!r.ok) return null; const rows = await r.json(); let v = rows && rows[0] ? rows[0].value : null; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v; }
  const r = await L().sb('gc_admin_kv?on_conflict=key', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ key: key, value: value, updated_at: new Date().toISOString() }) });
  return r.ok;
}
async function read(plat){
  const P = PLATS[plat]; if (!P) return {};
  const row = await adminKv(P.key).catch(function(){ return null; });
  if (!row || !row.sealed) return {};
  try { return JSON.parse(unseal(row.sealed) || '{}') || {}; } catch (e) { return {}; }
}
/* what the screen may see: set / not set, last 4, and whether a Netlify variable already covers it */
async function status(){
  const out = {};
  for (const plat of Object.keys(PLATS)) {
    const P = PLATS[plat], row = (await adminKv(P.key).catch(function(){ return null; })) || {};
    const l4 = row.last4 || {};
    out[plat] = { label: P.label, at: s(row.at), by: s(row.by), info: row.info || null, fields: P.fields.map(function(f){ return { id: f[0], label: f[2], secret: !!f[3], set: !!l4[f[0]] || !!s(process.env[f[1]]), last4: s(l4[f[0]]), fromNetlify: !!s(process.env[f[1]]) }; }) };
    out[plat].ready = out[plat].fields.filter(function(f){ return !/optional|if not on/i.test(f.label); }).every(function(f){ return f.set; });
  }
  return out;
}
/* save: only the fields given (an empty string clears that field) */
async function save(plat, vals, by, info){
  const P = PLATS[plat]; if (!P) return { ok: false, error: 'Unknown platform.' };
  if (!svc()) return { ok: false, error: 'The server has no service key — keys cannot be sealed.' };
  const cur = await read(plat), row = (await adminKv(P.key).catch(function(){ return null; })) || {}, l4 = Object.assign({}, row.last4 || {});
  P.fields.forEach(function(f){
    if (!vals || !Object.prototype.hasOwnProperty.call(vals, f[0])) return;
    const v = s(vals[f[0]]).slice(0, 2000);
    if (v && /\s/.test(v)) return;
    if (v) { cur[f[0]] = v; l4[f[0]] = v.slice(-4); } else { delete cur[f[0]]; delete l4[f[0]]; }
  });
  if (Object.keys(l4).length) delete cur._off; else cur._off = '1';   /* patch MKTCONNECT: everything taken out → loadEnv drops the old keys too */
  const out = { sealed: seal(JSON.stringify(cur)), last4: l4, at: new Date().toISOString(), by: s(by) }, inf = info !== undefined ? info : row.info; if (inf) out.info = inf;   /* info: names for the screen, never a key */
  const ok = await adminKv(P.key, out);
  return ok ? { ok: true } : { ok: false, error: 'Could not save (gc_admin_kv).' };
}
/* put the sealed keys into this function's process.env (memory only) where Netlify has none */
let loaded = 0;
const mine = {};   /* patch FBLINK: what this function put in from the CRM, so a newer key replaces an older one (a Netlify value always wins) */
async function loadEnv(force){
  if (!force && Date.now() - loaded < 60e3) return;
  loaded = Date.now();
  for (const plat of Object.keys(PLATS)) {
    let v = {}; try { v = await read(plat); } catch (e) { v = {}; }
    PLATS[plat].fields.forEach(function(f){ const E = f[1], n = s(v[f[0]]), own = mine[E] && process.env[E] === mine[E]; if (s(process.env[E]) && !own) return; if (n) { process.env[E] = n; mine[E] = n; } else if (own && v && Object.keys(v).length) { delete process.env[E]; delete mine[E]; } });
  }
}
/* OAuth tokens kept in gc_ads_tokens: sealed in place ("enc:" + sealed) */
const TOK_FIELDS = ['refresh', 'access', 'token'];
function sealTok(t){ if (!t || typeof t !== 'object' || !svc()) return t; const o = Object.assign({}, t); TOK_FIELDS.forEach(function(k){ if (s(o[k]) && !/^enc:/.test(s(o[k]))) o[k] = 'enc:' + seal(o[k]); }); return o; }
function openTok(all){
  if (!all || typeof all !== 'object') return all;
  const out = {}; Object.keys(all).forEach(function(p){ const t = all[p]; if (!t || typeof t !== 'object') { out[p] = t; return; } const o = Object.assign({}, t); TOK_FIELDS.forEach(function(k){ if (/^enc:/.test(s(o[k]))) o[k] = unseal(s(o[k]).slice(4)); }); out[p] = o; });
  return out;
}
module.exports = { PLATS: PLATS, status: status, save: save, read: read, loadEnv: loadEnv, sealTok: sealTok, openTok: openTok, _seal: seal, _unseal: unseal, _deps: function(d){ deps = d; loaded = 0; } };
