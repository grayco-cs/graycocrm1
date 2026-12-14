/* ============================================================================
   GrayCo — 📐 PLAN ROOM SESSIONS KEPT BETWEEN RUNS (patch PLANACCESS).   netlify/functions/_lib/ppsess.js

   Owner (12/14): "Make sure all PMs and estimators that need to get into our plan rooms ... can get in and stay signed in to those
   plan rooms." The CRM's own plan pickup (the ~5:15 AM run, the afternoon project list, a person's 🔄 Check for new plans) signed in
   from scratch every run. Now the site's session cookies are kept between runs, server-side only, and reused:
     · WHERE: the service-only table gc_lead_inbox_kv (RLS on, no browser grant — the same table as the logins), key
       "srv_planroom_sessions". NEVER gc_kv / gc_admin_kv.
     · LOCKED: each plan room's cookie jar is encrypted with the plan-room logins' key (_lib/pplogin.js sealWith: AES-256-GCM, HKDF from
       PLANROOM_ENC_KEY or the Supabase service key), bound to "planroom-session:<KEY>". A changed secret → the jar is simply not used.
     · REUSE: planpick.js session() starts signed in with the kept jar; when the site sends us back to its sign-in page (the session
       expired) it signs in again once with the stored login (planpick.js relogin). A refused re-login drops the jar and the plan room
       gets ONE "⚠ Sign-in failed for <site> — check the password" alert per day (_lib/ppalert.js, key site|KEY|day) and the Admin card.
     · Kept 14 days at most; only what a run that ended signed in had. Nothing here runs on its own: it rides on the existing scheduled
       server jobs (planpick-scheduled.js, bid-alerts' afternoon list) and on a person's own Check — no new timers, no browser.
   API: load() → { ok, jars: { KEY: { name: value } } } · save(sessions) → { ok, kept: [KEY], dropped: [KEY] } · _D (tests swap get / put / now)
   ========================================================================== */
'use strict';
const PL = require('./pplogin.js');

const TABLE = 'gc_lead_inbox_kv';
const KEY = 'srv_planroom_sessions';
const KEEP_MS = 14 * 864e5;

function s(v){ return v == null ? '' : String(v).trim(); }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function env(k){ return s(process.env[k]); }
function sbUrl(){ return (env('SUPABASE_URL') || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''); }
function svcKey(){ return env('SUPABASE_SERVICE_ROLE_KEY') || env('SUPABASE_SERVICE_KEY'); }
function aad(k){ return 'planroom-session:' + s(k).toUpperCase(); }

const _D = {
  now: () => Date.now(),
  fetch: (u, o) => fetch(u, o),
  async get(){
    const k = svcKey(); if (!k) return { ok: false };
    let r; try { r = await _D.fetch(sbUrl() + '/rest/v1/' + TABLE + '?select=value,updated_at&key=eq.' + encodeURIComponent(KEY), { headers: { apikey: k, Authorization: 'Bearer ' + k } }); } catch (e) { return { ok: false }; }
    if (!r.ok) return { ok: false };
    const rows = await r.json().catch(() => null); if (!Array.isArray(rows)) return { ok: false };
    if (!rows.length) return { ok: true, exists: false, v: null, at: '' };
    let v = rows[0].value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } }
    return { ok: true, exists: true, v, at: s(rows[0].updated_at) };
  },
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

function clean(v){ const o = obj(v); return { v: 1, sites: obj(o.sites) }; }
/* the kept jars, opened (a jar that is too old or cannot be opened is left out) */
async function load(){
  let g; try { g = await _D.get(); } catch (e) { g = { ok: false }; }
  if (!g || !g.ok) return { ok: false, jars: {} };
  const rec = clean(g.v), jars = {}, now = _D.now();
  Object.keys(rec.sites).forEach(k => { const x = obj(rec.sites[k]); if (now - Date.parse(s(x.at) || 0) > KEEP_MS) return; const j = PL.unsealWith(aad(k), x.enc); if (j && typeof j === 'object' && Object.keys(j).length) jars[k] = j; });
  return { ok: true, jars };
}
/* after a run: keep the jar of every plan room the run ended signed in to; drop the jar of one whose sign-in failed */
async function save(sessions){
  const keep = {}, drop = [];
  Object.keys(obj(sessions)).forEach(k => { const S = sessions[k]; if (!S || !S.site) return; const jar = obj(S.jar);
    if (S.loggedIn && (!S.state || S.state === 'ok') && Object.keys(jar).length) { const enc = PL.sealWith(aad(k), jar); if (enc) keep[k] = enc; }
    else if (S.state === 'badlogin' || S.dropJar) drop.push(k); });
  if (!Object.keys(keep).length && !drop.length) return { ok: true, kept: [], dropped: [] };
  for (let i = 0; i < 4; i++) {
    let g; try { g = await _D.get(); } catch (e) { g = { ok: false }; }
    if (!g || !g.ok) return { ok: false, kept: [], dropped: [] };
    const rec = clean(g.v), now = _D.now(), at = new Date(now).toISOString();
    Object.keys(rec.sites).forEach(k => { if (now - Date.parse(s(obj(rec.sites[k]).at) || 0) > KEEP_MS) delete rec.sites[k]; });
    Object.keys(keep).forEach(k => { rec.sites[k] = { enc: keep[k], at }; });
    drop.forEach(k => { delete rec.sites[k]; });
    if (await _D.put(rec, g)) return { ok: true, kept: Object.keys(keep), dropped: drop };
  }
  return { ok: false, kept: [], dropped: [] };
}

module.exports = { TABLE, KEY, KEEP_MS, _D, load, save };
