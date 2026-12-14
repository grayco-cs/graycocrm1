/* ============================================================================
   GrayCo — 📐 PLAN ROOM LOGINS ENTERED IN THE CRM (patch PPLOGIN).   netlify/functions/_lib/pplogin.js

   Owner (12/8): "These should go in CRM same way everything else does, same alerts etc." (the plan-room logins were Netlify
   environment variables only, patch PLANPICK). Later the same day: PMs, Owners, executives and the office can ADD a plan room and its
   login from the Leads area too; changing / removing a saved login stays with Owners and executives; an estimator can ask for one.

   WHERE A LOGIN IS KEPT (server only)
     · the service-only table gc_lead_inbox_kv (docs/lead-inbox.sql / docs/google-tokens.sql: Row Level Security on, NO rules, no grant
       to anon / authenticated — only the server functions with the service key get in; the CRM page, a signed-in browser, the anon key
       never can), key "srv_planroom_logins". NEVER gc_kv, NEVER gc_admin_kv (Owners can read that one from a browser). Until that table
       exists nothing is saved: "Needs the SQL run: docs/lead-inbox.sql" (there is no fallback to a browser-readable table).
     · the login AND the password are encrypted together (AES-256-GCM, a fresh 12-byte IV each save, the plan room's key as associated
       data) with a key derived by HKDF-SHA256 from a server-only secret: PLANROOM_ENC_KEY when it is set on Netlify, else the Supabase
       service key (never sent anywhere else), info "grayco planroom logins v1". The key id (kid) is kept so a changed secret says
       "saved with a different key — enter the login again" instead of guessing.
     · what is NOT encrypted (shown in the CRM): the plan room's name and sign-in page, the login masked ("jo…@example.com"),
       "saved 12/8 by <title>", the last Test sign-in result. Never the password, never the whole login.
     · a log of who added / changed / tested / removed a login (their title and e-mail, the time, the plan room — never a value),
       the last 300 entries.
   Netlify PLANROOM_<KEY>_USER / _PASS stay as a fallback; a login saved in the CRM wins.
   Remove = the encrypted login is wiped (a secret is not archived); the plan room's entry is kept, marked removed, with who / when.

   API (no HTTP here — bid-inbox.js ?planpick=1 calls it):
     load() → { ok, rec, why }                    the stored record (encrypted)
     rooms(rec, { decrypt }) → { custom: [...], saved: { KEY: true }, meta: { KEY: {...} }, logins?: { KEY: { user, pass, src } } }
     save(key, site, user, pass, who) · remove(key, who) · noteTest(key, state, msg, who) · logOf(rec)
     mask(login) · keyFor(host, taken) · _D (tests swap get / put / now / secret)
   ========================================================================== */
'use strict';
const crypto = require('crypto');

const TABLE = 'gc_lead_inbox_kv';
const KEY = 'srv_planroom_logins';
const INFO = 'grayco planroom logins v1';
const SALT = 'gc-planroom-logins';

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function env(k){ return s(process.env[k]); }
function sbUrl(){ return (env('SUPABASE_URL') || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''); }
function svcKey(){ return env('SUPABASE_SERVICE_ROLE_KEY') || env('SUPABASE_SERVICE_KEY'); }

/* ── dependencies (tests swap these) ── */
const _D = {
  now: () => Date.now(),
  secret: () => env('PLANROOM_ENC_KEY') || svcKey(),
  fetch: (u, o) => fetch(u, o),
  /* → { ok, exists, v, at } | { ok: false, why: 'nosql' | 'db' } — the service-only table ONLY */
  async get(){
    const k = svcKey(); if (!k) return { ok: false, why: 'db' };
    let r; try { r = await _D.fetch(sbUrl() + '/rest/v1/' + TABLE + '?select=value,updated_at&key=eq.' + encodeURIComponent(KEY), { headers: { apikey: k, Authorization: 'Bearer ' + k } }); } catch (e) { return { ok: false, why: 'db' }; }
    if (!r.ok) { const t = await r.text().catch(() => ''); return { ok: false, why: r.status === 404 || /PGRST20[0-9]|does not exist|schema cache/i.test(t) ? 'nosql' : 'db' }; }
    const rows = await r.json().catch(() => null); if (!Array.isArray(rows)) return { ok: false, why: 'db' };
    if (!rows.length) return { ok: true, exists: false, v: null, at: '' };
    let v = rows[0].value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } }
    return { ok: true, exists: true, v, at: s(rows[0].updated_at) };
  },
  /* compare-and-set: only when the row is still what was read (at) — or did not exist */
  async put(value, cur){
    const k = svcKey(); if (!k) return false;
    const H = { apikey: k, Authorization: 'Bearer ' + k, 'Content-Type': 'application/json' }, now = new Date(_D.now()).toISOString();
    try {
      if (cur && cur.exists) {
        const r = await _D.fetch(sbUrl() + '/rest/v1/' + TABLE + '?key=eq.' + encodeURIComponent(KEY) + '&updated_at=eq.' + encodeURIComponent(cur.at), { method: 'PATCH', headers: Object.assign({ Prefer: 'return=representation' }, H), body: JSON.stringify({ value, updated_at: now }) });
        if (!r.ok) return false; const rows = await r.json().catch(() => []); return Array.isArray(rows) && rows.length === 1;
      }
      const r = await _D.fetch(sbUrl() + '/rest/v1/' + TABLE + '?on_conflict=key', { method: 'POST', headers: Object.assign({ Prefer: 'resolution=ignore-duplicates,return=minimal' }, H), body: JSON.stringify({ key: KEY, value, updated_at: now }) });
      return r.ok;
    } catch (e) { return false; }
  }
};

/* ── the key: HKDF-SHA256 from a server-only secret ── */
function encKey(){ const sec = s(_D.secret()); if (sec.length < 16) return null; return Buffer.from(crypto.hkdfSync('sha256', Buffer.from(sec, 'utf8'), Buffer.from(SALT, 'utf8'), Buffer.from(INFO, 'utf8'), 32)); }
function kidOf(k){ return crypto.createHash('sha256').update(k).update('kid').digest('hex').slice(0, 10); }
function seal(siteKey, cred){
  const k = encKey(); if (!k) return null;
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', k, iv); c.setAAD(Buffer.from('planroom:' + siteKey, 'utf8'));
  const ct = Buffer.concat([c.update(JSON.stringify({ u: cred.user, p: cred.pass }), 'utf8'), c.final()]);
  return { v: 1, alg: 'AES-256-GCM', kid: kidOf(k), iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), ct: ct.toString('base64') };
}
function unseal(siteKey, enc){
  try {
    const k = encKey(); if (!k || !enc || enc.v !== 1 || enc.kid !== kidOf(k)) return null;
    const d = crypto.createDecipheriv('aes-256-gcm', k, Buffer.from(enc.iv, 'base64')); d.setAAD(Buffer.from('planroom:' + siteKey, 'utf8')); d.setAuthTag(Buffer.from(enc.tag, 'base64'));
    const o = JSON.parse(Buffer.concat([d.update(Buffer.from(enc.ct, 'base64')), d.final()]).toString('utf8'));
    return s(o.u) && s(o.p) ? { user: s(o.u), pass: s(o.p) } : null;
  } catch (e) { return null; }
}

/* patch PLANACCESS: the same key for other server-only secrets (the plan rooms' session cookies) — bound to their own label */
function sealWith(aad, o){
  const k = encKey(); if (!k) return null;
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', k, iv); c.setAAD(Buffer.from(String(aad), 'utf8'));
  const ct = Buffer.concat([c.update(JSON.stringify(o), 'utf8'), c.final()]);
  return { v: 1, alg: 'AES-256-GCM', kid: kidOf(k), iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), ct: ct.toString('base64') };
}
function unsealWith(aad, enc){
  try {
    const k = encKey(); if (!k || !enc || enc.v !== 1 || enc.kid !== kidOf(k)) return null;
    const d = crypto.createDecipheriv('aes-256-gcm', k, Buffer.from(enc.iv, 'base64')); d.setAAD(Buffer.from(String(aad), 'utf8')); d.setAuthTag(Buffer.from(enc.tag, 'base64'));
    return JSON.parse(Buffer.concat([d.update(Buffer.from(enc.ct, 'base64')), d.final()]).toString('utf8'));
  } catch (e) { return null; }
}

/* "jo…@example.com" / "jo…" — the first 2 characters and the domain, nothing more */
function mask(login){ const l = s(login), at = l.indexOf('@'); const head = (at >= 0 ? l.slice(0, at) : l).slice(0, 2); return head + '…' + (at >= 0 ? l.slice(at) : ''); }
function hostOf(u){ try { return low(new URL(u).hostname).replace(/^www\./, ''); } catch (e) { return ''; } }
/* a new plan room's key: from its host (PLANS_ACME_COM → PLANSACME), never one already taken */
function keyFor(host, taken){
  const parts = low(host).replace(/^www\./, '').split('.').filter(Boolean);
  let base = (parts.length > 2 ? parts.slice(0, -1) : parts.slice(0, 1)).join('').replace(/[^a-z0-9]/g, '').toUpperCase().slice(0, 18) || 'ROOM';
  let k = base, n = 2; const t = (taken || []).map(x => s(x).toUpperCase());
  while (t.indexOf(k) >= 0) k = base.slice(0, 16) + (n++);
  return k;
}
function clean(v){ const o = obj(v); return { v: 1, sites: obj(o.sites), log: arr(o.log) }; }

async function load(){
  const g = await _D.get();
  if (!g.ok) return { ok: false, why: g.why === 'nosql' ? 'Needs the SQL run: docs/lead-inbox.sql (Supabase → SQL Editor). Until then logins can only be set on Netlify.' : 'Could not read the plan-room logins just now — try again.' };
  return { ok: true, rec: clean(g.v), cur: g };
}
/* change the record with a compare-and-set (5 tries) */
async function change(fn){
  for (let i = 0; i < 5; i++) {
    const L = await load(); if (!L.ok) return L;
    const rec = clean(JSON.parse(JSON.stringify(L.rec))), out = fn(rec);
    if (out && out.error) return { ok: false, why: out.error, code: out.code };
    if (await _D.put(rec, L.cur)) return Object.assign({ ok: true, rec }, out || {});
  }
  return { ok: false, why: 'Busy — try again.' };
}
function logLine(rec, op, key, who, extra){ rec.log = arr(rec.log).concat([Object.assign({ at: new Date(_D.now()).toISOString(), op, key, by: s(who && who.title) || 'Staff', byEmail: low(who && who.email) }, extra || {})]).slice(-300); }

/* the plan rooms the CRM knows (for planpick.js: env.rooms) — the logins decrypted only when asked (a sign-in) */
function rooms(rec, opt){
  rec = clean(rec); opt = opt || {};
  const out = { custom: [], saved: {}, meta: {}, bad: {} };
  if (opt.decrypt) out.logins = {};
  Object.keys(rec.sites).forEach(k => {
    const x = obj(rec.sites[k]);
    if (x.custom && !x.removedAt && /^https:\/\//i.test(s(x.login))) out.custom.push({ key: k, name: s(x.name) || hostOf(x.login) + ' plan room', login: s(x.login), hosts: arr(x.hosts).map(low).filter(Boolean), kind: s(x.kind) || 'generic' });
    if (x.enc) {
      out.saved[k] = true;
      if (opt.decrypt) { const c = unseal(k, x.enc); if (c) out.logins[k] = Object.assign(c, { src: 'crm' }); else out.bad[k] = true; }
      else if (opt.check && !unseal(k, x.enc)) out.bad[k] = true;
    }
    out.meta[k] = { userMask: s(x.userMask), savedAt: s(x.savedAt), savedBy: s(x.savedBy), addedBy: s(x.addedBy), custom: !!x.custom, test: x.test ? { state: s(x.test.state), msg: s(x.test.msg), at: s(x.test.at) } : null, removedAt: s(x.removedAt), removedBy: s(x.removedBy),
      team: arr(x.team).map(low).filter(Boolean), auto: x.auto && x.auto.state ? { state: s(x.auto.state), msg: s(x.auto.msg), at: s(x.auto.at) } : null };   /* patch PLANACCESS */
  });
  return out;
}
/* save a login (a new plan room when site.custom) — the caller checked who may */
async function save(key, site, user, pass, who){
  key = s(key).toUpperCase(); user = s(user); pass = String(pass == null ? '' : pass);
  if (!/^[A-Z0-9]{1,20}$/.test(key)) return { ok: false, why: 'Bad plan room.' };
  if (!user || user.length > 200 || !pass || pass.length > 300) return { ok: false, why: 'Enter the login and the password.' };
  const enc = seal(key, { user, pass }); if (!enc) return { ok: false, why: 'The server has no secret to lock the login with (PLANROOM_ENC_KEY or the Supabase service key).' };
  return change(rec => {
    const had = obj(rec.sites[key]), now = new Date(_D.now()).toISOString();
    const x = Object.assign({}, had, { enc, userMask: mask(user), savedAt: now, savedBy: s(who && who.title) || 'Staff', test: null });
    delete x.removedAt; delete x.removedBy;
    if (site && site.custom) Object.assign(x, { custom: true, name: s(site.name).slice(0, 80), login: s(site.login), hosts: arr(site.hosts).map(low).filter(Boolean).slice(0, 6), kind: s(site.kind) || 'generic' });
    if (!had.enc && !had.addedBy) x.addedBy = x.savedBy;
    rec.sites[key] = x;
    logLine(rec, had.enc ? 'changed' : (site && site.custom && !had.custom ? 'added plan room' : 'added'), key, who, site && site.custom ? { site: s(site.name).slice(0, 80) } : {});
    return { was: had.enc ? 'changed' : 'added' };
  });
}
async function remove(key, who){
  key = s(key).toUpperCase();
  return change(rec => {
    const x = obj(rec.sites[key]); if (!x.enc && !x.custom) return { error: 'No login saved in the CRM for that plan room.', code: 404 };
    delete x.enc; x.userMask = ''; x.test = null; x.removedAt = new Date(_D.now()).toISOString(); x.removedBy = s(who && who.title) || 'Staff';
    rec.sites[key] = x; logLine(rec, 'removed', key, who); return {};
  });
}
async function noteTest(key, state, msg, who){
  key = s(key).toUpperCase();
  return change(rec => { const x = obj(rec.sites[key]); if (!x.enc && !x.custom) { logLine(rec, 'tested', key, who, { result: s(state) }); return {}; } x.test = { state: s(state), msg: s(msg).slice(0, 200), at: new Date(_D.now()).toISOString(), by: s(who && who.title) || 'Staff' }; rec.sites[key] = x; logLine(rec, 'tested', key, who, { result: s(state) }); return {}; });
}
/* the log for the page: titles and times only (no e-mail, no value) */
function logOf(rec){ return arr(clean(rec).log).filter(l => !l.use).slice(-40).reverse().map(l => ({ at: s(l.at), op: s(l.op), key: s(l.key), by: s(l.by), site: s(l.site), result: s(l.result) })); }

/* ── patch PLANACCESS (owner 12/14: "Make sure all PMs and estimators that need to get into our plan rooms for plans or for sending bids in
   can get in and stay signed in"). A person's Copy login / Copy password is logged here BEFORE the value leaves the server (who: name +
   title, when, which plan room, login or password — never the value); the last 300 log lines are kept as before. ── */
function logUse(key, field, who){
  key = s(key).toUpperCase();
  return change(rec => { logLine(rec, field === 'pass' ? 'copied password' : 'copied login', key, who, { use: true, name: s(who && who.name).slice(0, 80) }); return {}; });
}
/* how many copies this person made in the last hour (a limit, so a stolen sign-in cannot drain every password) */
function useCount(rec, email, ms){ const t0 = _D.now() - (ms || 3600000), e = low(email); return arr(clean(rec).log).filter(l => l.use && low(l.byEmail) === e && Date.parse(s(l.at)) >= t0).length; }
/* the copies for an Admin: who / when / which plan room / what (never a value) */
function useLogOf(rec){ return arr(clean(rec).log).filter(l => l.use).slice(-60).reverse().map(l => ({ at: s(l.at), op: s(l.op), key: s(l.key), by: s(l.name) || s(l.by), title: s(l.by) })); }
/* "Team access": which staff have their own account on a per-person plan room (BuildingConnected, PlanHub, ConstructConnect …) */
async function setTeam(key, emails, who){
  key = s(key).toUpperCase(); if (!/^[A-Z0-9]{1,20}$/.test(key)) return { ok: false, why: 'Bad plan room.' };
  const list = arr(emails).map(low).filter(e => /^[^@\s]+@[^@\s]+$/.test(e)).filter((e, i, a) => a.indexOf(e) === i).slice(0, 60);
  return change(rec => { const x = obj(rec.sites[key]); x.team = list; x.teamAt = new Date(_D.now()).toISOString(); x.teamBy = s(who && who.title) || 'Staff'; rec.sites[key] = x; logLine(rec, 'team access', key, who, { result: list.length + ' with own account' }); return { team: list }; });
}
/* the CRM's own automatic sign-in failed (or works again): kept on the plan room for the Admin card — written only when it changes */
async function noteAuto(key, state, msg){
  key = s(key).toUpperCase(); if (!/^[A-Z0-9]{1,20}$/.test(key)) return { ok: false };
  const L = await load(); if (!L.ok) return L; const had = obj(obj(L.rec.sites[key]).auto);
  if (state === 'ok' ? !had.state : (had.state === s(state) && s(had.at).slice(0, 10) === new Date(_D.now()).toISOString().slice(0, 10))) return { ok: true, unchanged: true };
  return change(rec => { const x = obj(rec.sites[key]); if (state === 'ok') delete x.auto; else x.auto = { state: s(state), msg: s(msg).slice(0, 200), at: new Date(_D.now()).toISOString() }; rec.sites[key] = x; return {}; });
}

module.exports = { TABLE, KEY, _D, load, rooms, save, remove, noteTest, logOf, mask, keyFor, hostOf, logUse, useCount, useLogOf, setTeam, noteAuto, sealWith, unsealWith, _t: { seal, unseal, encKey, kidOf } };
