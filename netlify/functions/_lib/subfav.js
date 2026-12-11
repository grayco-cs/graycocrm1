/* ============================================================================
   GrayCo — ⭐ FAVORITE SUBS (patch SUGGESTINV, owner 12/10: "favorites can and we can star them").   netlify/functions/_lib/subfav.js

   A ⭐ favorite IS the CRM's existing "⭐ Preferred" flag (the vendor record's subFlag 'preferred' — never a second flag). Staff tap ☆ / ⭐
   on a 📨 Suggested invites row, a CRM 👷 Subs row / page or the bid site's approved subs; that tap lands here (bid-hub op substar /
   subportal action sub-star), so a star made on the bid site (or on a bid-site account not in the CRM yet) counts everywhere at once.

   STORE: gc_kv "gc_sub_favs" (written ONLY here, compare-and-set on updated_at):
     { v: 1, favs: { "<key>": { key, crmId, email, company, on, by, byName, at } }, log: [ { key, crmId, email, company, on, by, byName, at } ] }
     key = "c:<CRM sub id>" (a CRM Subs record) else "e:<e-mail>" (a bid-site account). The log keeps every change (who, when), last 2000.
   READ: a sub's ⭐ = the newest of (its CRM record's subFlag / subFlagAt) and (its entry here). ⛔ Do not use / ⛔ Blocked always win.
   WHO: an admin, an Executive, the office, an estimator, a PM or an APM (by role, never a name) — the same as inviting subs.
   patch BIDKINDS (owner 12/11: "for the private jobs for commercial have a preferred group … different stars for residential jobs as the
   private invites … different companies do different things"): TWO groups. "⭐ Commercial preferred" = everything above (the CRM's ⭐
   Preferred flag + favs here — so every existing ⭐ IS Commercial preferred, nothing rewritten). "🏠 Residential preferred" = its own map
   favsRes (same entry shape, same log with group:'residential'); the CRM flag never feeds it. ⛔ Do not use / ⛔ Blocked win over both.
   group: 'commercial' (default) | 'residential'. Staff only — a sub never reads either group.
   ========================================================================== */
'use strict';
const KEY = 'gc_sub_favs', CACHE_MS = 30 * 1000, LOG_MAX = 2000;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return {}; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function okEmail(e){ return /^[^@\s,;<>"]+@[^@\s,;<>"]+\.[a-z]{2,}$/i.test(s(e)); }
function keyOf(o){ o = o || {}; return s(o.crmId) ? 'c:' + s(o.crmId) : okEmail(o.email) ? 'e:' + low(o.email) : ''; }

/* ── deps (tests swap these) ── */
function sbEnv(){ return { url: s(process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''), key: s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY) }; }
function H(extra){ const k = sbEnv().key; return Object.assign({ apikey: k, Authorization: 'Bearer ' + k }, extra || {}); }
function rawFetch(){ const f = globalThis.fetch; return f && f.__gcRaw ? f.__gcRaw : f; }
const _D = {
  now: function(){ return Date.now(); },
  read: async function(){
    const e = sbEnv(); if (!e.key) throw new Error('no service key');
    const r = await rawFetch()(e.url + '/rest/v1/gc_kv?select=value,updated_at&key=eq.' + encodeURIComponent(KEY), { headers: H() });
    if (!r.ok) throw new Error('read ' + r.status);
    const rows = await r.json(); const row = Array.isArray(rows) && rows[0];
    return { v: obj(row ? row.value : null), at: row ? s(row.updated_at) : '' };
  },
  cas: async function(value, at){
    const e = sbEnv(), now = new Date(_D.now()).toISOString();
    if (!at) {
      const r = await rawFetch()(e.url + '/rest/v1/gc_kv', { method: 'POST', headers: H({ 'Content-Type': 'application/json', Prefer: 'resolution=ignore-duplicates,return=representation' }), body: JSON.stringify({ key: KEY, value: value, updated_at: now }) });
      if (!r.ok) return false; const rows = await r.json().catch(function(){ return []; }); return Array.isArray(rows) && rows.length === 1;
    }
    const r = await rawFetch()(e.url + '/rest/v1/gc_kv?key=eq.' + encodeURIComponent(KEY) + '&updated_at=eq.' + encodeURIComponent(at), { method: 'PATCH', headers: H({ 'Content-Type': 'application/json', Prefer: 'return=representation' }), body: JSON.stringify({ value: value, updated_at: now }) });
    if (!r.ok) return false; const rows = await r.json().catch(function(){ return []; }); return Array.isArray(rows) && rows.length === 1;
  }
};

/* ── the index ── */
let cache = { at: 0, idx: null };
function groupOf(g){ return low(g) === 'residential' ? 'residential' : 'commercial'; }
function mapKey(g){ return groupOf(g) === 'residential' ? 'favsRes' : 'favs'; }
function index1(m){
  const idx = { byKey: {}, byEmail: {} };
  Object.keys(obj(m)).forEach(function(k){ const f = obj(m[k]); if (!f.at) return; idx.byKey[k] = f; if (okEmail(f.email)) { const e = low(f.email), o = idx.byEmail[e]; if (!o || s(o.at) < s(f.at)) idx.byEmail[e] = f; } });
  return idx;
}
function index(v){ const idx = index1(obj(v).favs); idx.res = index1(obj(v).favsRes); return idx; }   /* patch BIDKINDS: + the 🏠 Residential group */
async function load(force){
  if (!force && cache.idx && _D.now() - cache.at < CACHE_MS) return cache.idx;
  try { const r = await _D.read(); cache = { at: _D.now(), idx: index(r.v) }; }
  catch (e) { console.log('[subfav] read failed: ' + (e && e.message)); if (!cache.idx) cache = { at: _D.now(), idx: index({}) }; }
  return cache.idx;
}
function reset(){ cache = { at: 0, idx: null }; }
/* the entry for a sub: its CRM id first, then each e-mail */
function entryIn(idx, o){
  o = o || {}; if (!idx) return null;
  if (s(o.crmId || o.id) && idx.byKey['c:' + s(o.crmId || o.id)]) return idx.byKey['c:' + s(o.crmId || o.id)];
  const ems = [o.email, o.contactEmail].concat(arr(o.emails)).map(low).filter(okEmail);
  for (const e of ems) { if (idx.byKey['e:' + e]) return idx.byKey['e:' + e]; }
  for (const e of ems) { if (idx.byEmail[e]) return idx.byEmail[e]; }
  return null;
}
/* the flag a sub reads with: 'dnu' stays; else the newest of the record's subFlag (subFlagAt) and the ⭐ entry */
function flagIn(idx, flag, rec, group){
  const f = low(flag); if (f === 'dnu') return 'dnu';
  if (groupOf(group) === 'residential') { const r = entryIn(idx && idx.res, rec); return r && r.on ? 'preferred' : ''; }   /* patch BIDKINDS: its own stars only */
  const e = entryIn(idx, rec); if (!e) return f === 'preferred' ? 'preferred' : '';
  const recAt = s(rec && rec.subFlagAt);
  if (recAt && recAt > s(e.at)) return f === 'preferred' ? 'preferred' : '';
  return e.on ? 'preferred' : '';
}
async function flagger(group){ const idx = await load(); return function(flag, rec){ return flagIn(idx, flag, rec, group); }; }

/* ── who may (by role — bid-hub whoIs canStar / subportal sgMay) ── */
async function update(fn){
  for (let i = 0; i < 4; i++) {
    const r = await _D.read(); const v = obj(r.v); v.v = 1; v.favs = obj(v.favs); v.log = arr(v.log); if (v.favsRes !== undefined) v.favsRes = obj(v.favsRes);
    const next = fn(v); if (!next) return v;
    if (await _D.cas(next, r.at)) { reset(); return next; }
  }
  throw new Error('Someone else changed the favorites at the same moment — try again.');
}
/* o: { crmId, email, company, on: true|false }, who: { email, name } (the caller checked the role) */
async function star(o, who){
  o = o || {};
  const k = keyOf(o); if (!k) return { ok: false, code: 400, error: 'Which sub? It needs a CRM record or an e-mail.' };
  const at = new Date(_D.now()).toISOString(), by = low(who && who.email), byName = s(who && (who.name || (who.profile && who.profile.name))) || by;
  const g = groupOf(o.group), mk = mapKey(g);
  const ent = Object.assign({ key: k, crmId: s(o.crmId), email: okEmail(o.email) ? low(o.email) : '', company: s(o.company).slice(0, 160), on: o.on !== false, by: by, byName: byName, at: at }, g === 'residential' ? { group: g } : {});
  await update(function(v){ v[mk] = obj(v[mk]); v[mk][k] = ent; if (!v.log.some(function(x){ return x && x.key === k && x.at === at && groupOf(x.group) === g; })) v.log = v.log.concat([ent]).slice(-LOG_MAX); return v; });   /* a retried write never logs twice (patch BIDKINDS: the key + time + group) */
  return { ok: true, fav: ent };
}
async function log(n){ try { return arr((await _D.read()).v.log).slice(-(n || 200)).reverse(); } catch (e) { return []; } }
async function list(group){ try { const v = (await _D.read()).v, m = obj(v[mapKey(group)]); return Object.keys(m).map(function(k){ return m[k]; }); } catch (e) { return []; } }

module.exports = { KEY, groupOf, keyOf, load, reset, entryIn, flagIn, flagger, star, log, list, _D };
