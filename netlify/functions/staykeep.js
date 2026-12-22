// netlify/functions/staykeep.js — patch STAYSIGNEDIN (owner 12/15: "Make sure everyone that signs in once stays signed in";
// for the CRM: "For all non hourly employees of CRM let them stay signed in. Hourly this is how they sign in").
//
// The CRM (crm.grayco-cs.com) and the bid site (bids.grayco-cs.com) sign in with the company's Supabase sign-in, kept in the
// browser's storage (gc_auth_v1). This function keeps a sealed BACKUP of that device's sign-in in an HttpOnly cookie
// (_lib/staykeep.js), so a phone or browser that erased its storage (iPhone Safari after 7 days without a visit, a full phone)
// is signed in again on its next open instead of meeting the sign-in screen. POST only, same site only:
//   keep    {app, refresh_token} + Authorization: Bearer <access token>  → the backup is (re)written after each sign-in / renewal
//   restore {app}                                                          → renews the backup's sign-in with Supabase ITSELF
//                                                                            (so a revoked / signed-out / banned sign-in comes back
//                                                                            as nothing) and hands the fresh one to the page
//   forget  {app}                                                          → removes the backup (Sign out)
// WHO: anyone on the bid site who is not GrayCo staff (subs, suppliers). GrayCo staff (gc_staff) — on the CRM, and on the bid
// site — only when NOT hourly: the pay record decides (payrollProfiles payType, else the people list's payType — the same
// rule as the auto clock-out, _lib/autoclockout.js isHourly), never a name. No pay type on file, hourly, inactive or off the
// staff list → no backup (and an old one is removed): their sign-in works exactly as before. keep answers { long } so the
// CRM page knows which it is.
// Env: SUPABASE_URL, SUPABASE_SERVICE_KEY (already set). Nothing is stored in the database.
require('./_lib/pause.js').install();   /* the one guard every text / e-mail passes (data-entry mode, quiet hours, limits) */
const SK = require('./_lib/staykeep.js');
const AC = require('./_lib/autoclockout.js');

const SB_DEFAULT = 'https://ieeonhpfahmwwecizdut.supabase.co';
/* the PUBLIC anon key (it is already in index.html — not a secret) */
const ANON_DEFAULT = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImllZW9uaHBmYWhtd3dlY2l6ZHV0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzMyNTU2MDgsImV4cCI6MjA4ODgzMTYwOH0.imxBPB0xD4LKy40smBWSUq27iwpCy6fEOMtVx8Cu8ls';
const ORIGINS = ['https://crm.grayco-cs.com', 'https://graycocrm1.netlify.app', 'https://bids.grayco-cs.com', 'https://portal.grayco-cs.com'];
const APPS = { crm: 'gc_skeep_crm', bids: 'gc_skeep_bids' };
const PATH = '/.netlify/functions/staykeep';

function s(v){ return v == null ? '' : String(v); }
function low(v){ return s(v).trim().toLowerCase(); }
function sbUrl(){ return (process.env.SUPABASE_URL || SB_DEFAULT).replace(/\/$/, ''); }
function svcKey(){ return process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || ''; }
function anon(){ return process.env.SUPABASE_ANON_KEY || ANON_DEFAULT; }
function isJwt(k){ return /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(s(k)); }
function svcH(){ const k = svcKey(); return Object.assign(isJwt(k) ? { apikey: k, Authorization: 'Bearer ' + k } : { apikey: k }, { 'Content-Type': 'application/json' }); }
function origins(){ return ORIGINS.concat(s(process.env.SITE_ORIGIN).split(',').map(function(x){ return x.trim().replace(/\/$/, ''); }).filter(Boolean)); }
function arrOf(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v : []; }
function reply(code, obj, cookies){
  const out = { statusCode: code, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(obj) };
  if (cookies && cookies.length) out.multiValueHeaders = { 'Set-Cookie': cookies };
  return out;
}

/* the signed-in person behind an access token, or null (Supabase says it is no good) / 'down' (could not ask) */
async function userOf(access){
  try {
    const r = await fetch(sbUrl() + '/auth/v1/user', { headers: { apikey: anon(), Authorization: 'Bearer ' + access } });
    if (r.status >= 500 || r.status === 429) return 'down';
    if (!r.ok) return null;
    const u = await r.json().catch(function(){ return null; });
    return u && u.id && u.email ? u : null;
  } catch (e) { return 'down'; }
}
/* may this person's device keep a backup?  'yes' | 'no' | 'down' (could not read the lists: change nothing) */
async function mayKeep(app, email){
  try {
    const r = await fetch(sbUrl() + '/rest/v1/gc_staff?select=email,active,profile,mkt_active,role&email=eq.' + encodeURIComponent(low(email)), { headers: svcH() });
    if (r.status >= 500 || r.status === 429) return 'down';
    const rows = r.ok ? await r.json().catch(function(){ return []; }) : [];
    const row = Array.isArray(rows) ? rows[0] : null;
    if (!row) return app === 'bids' ? 'yes' : 'no';   /* bid site: a sub / supplier. CRM: off the staff list */
    if (row.active === false) return 'no';
    const k = await fetch(sbUrl() + '/rest/v1/gc_kv?select=key,value&key=in.(%22users%22,%22payrollProfiles%22)', { headers: svcH() });
    if (!k.ok) return 'down';
    const kv = await k.json().catch(function(){ return null; }); if (!Array.isArray(kv)) return 'down';
    const by = {}; kv.forEach(function(x){ if (x && x.key) by[x.key] = x.value; });
    const users = arrOf(by.users), profiles = arrOf(by.payrollProfiles);
    const u = users.find(function(x){ return x && low(x.email) === low(email) && x.active !== false; });
    if (!u) return 'no';
    const prof = profiles.filter(function(p){ return p && ((s(u.id) && s(p.userId) === s(u.id)) || (low(u.email) && low(p.email) === low(u.email))); })[0];
    if (!low(prof && prof.payType) && !low(u.payType)) return 'no';   /* no pay type on file: as before (not long-lived) */
    return AC.isHourly(u, profiles) ? 'no' : 'yes';
  } catch (e) { return 'down'; }
}

exports.handler = async function(event){
  event = event || {};
  if (event.httpMethod !== 'POST') return reply(405, { ok: false, error: 'Method not allowed' });
  if (!SK.sameSite(event, origins())) return reply(403, { ok: false });
  if (s(event.body).length > 8000) return reply(413, { ok: false });
  let body = {}; try { body = JSON.parse(event.body || '{}') || {}; } catch (e) { return reply(400, { ok: false }); }
  const app = s(body.app), name = APPS[app];
  if (!name) return reply(400, { ok: false });
  const clear = SK.clearCookies(name, PATH);
  if (body.action === 'forget') return reply(200, { ok: true }, clear);
  if (!svcKey()) return reply(200, { ok: false });

  if (body.action === 'keep') {
    const m = /^Bearer\s+(\S{10,4000})$/.exec(SK.header(event, 'authorization')), rt = s(body.refresh_token);
    if (!m || !/^[A-Za-z0-9_.-]{6,2000}$/.test(rt)) return reply(400, { ok: false });
    const u = await userOf(m[1]);
    if (u === 'down') return reply(503, { ok: false });
    if (!u) return reply(401, { ok: false }, clear);
    const may = await mayKeep(app, u.email);
    if (may === 'down') return reply(503, { ok: false });
    if (may !== 'yes') return reply(200, { ok: true, long: false }, clear);   /* hourly / no pay type / not staff: as before, old backup gone */
    const v = SK.seal({ rt: rt, uid: s(u.id), app: app, at: Date.now() });
    return v ? reply(200, { ok: true, long: true }, SK.setCookies(name, PATH, v)) : reply(200, { ok: false });
  }

  if (body.action === 'restore') {
    const raw = SK.cookieOf(event, name), got = SK.unseal(raw);
    if (!got || got.app !== app || !s(got.rt)) return reply(200, { ok: false }, raw ? clear : null);
    let r, j = {};
    try {
      r = await fetch(sbUrl() + '/auth/v1/token?grant_type=refresh_token', { method: 'POST', headers: { apikey: anon(), 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: got.rt }) });
      j = await r.json().catch(function(){ return {}; }) || {};
    } catch (e) { return reply(503, { ok: false }); }
    if (r.status >= 500 || r.status === 429) return reply(503, { ok: false });
    if (!r.ok || !j.access_token || !j.refresh_token || !j.user || s(j.user.id) !== s(got.uid)) return reply(200, { ok: false }, clear);   /* signed out / revoked / banned / used */
    const may = await mayKeep(app, j.user.email);
    if (may === 'down') { const v0 = SK.seal({ rt: j.refresh_token, uid: s(j.user.id), app: app, at: Date.now() }); return reply(503, { ok: false }, v0 ? SK.setCookies(name, PATH, v0) : null); }   /* the lists could not be read: nothing handed back now, the backup kept for the next open */
    if (may !== 'yes') {   /* became hourly / taken off the staff list since: the sign-in this made is ended at once, nothing handed back */
      fetch(sbUrl() + '/auth/v1/logout?scope=local', { method: 'POST', headers: { apikey: anon(), Authorization: 'Bearer ' + j.access_token } }).catch(function(){});
      return reply(200, { ok: false }, clear);
    }
    const v = SK.seal({ rt: j.refresh_token, uid: s(j.user.id), app: app, at: Date.now() });
    return reply(200, { ok: true, long: true, session: { access_token: j.access_token, refresh_token: j.refresh_token, expires_in: j.expires_in, expires_at: j.expires_at, token_type: j.token_type,
      user: { id: s(j.user.id), email: low(j.user.email) } } }, v ? SK.setCookies(name, PATH, v) : clear);
  }
  return reply(400, { ok: false });
};
