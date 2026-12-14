/* netlify/functions/_lib/drivetimes.js — patch DRIVETIMES (owner 12/14: "what is straight line 1.4 x 35" → real road drive times).
   One leg = an origin and a destination (an address and / or a map point). Answer: { min, mi, src } with src
     'road'     — Google Routes API (routes.googleapis.com computeRoutes, DRIVE, traffic-unaware) with the server's Google key
                  (GOOGLE_ROUTES_KEY, else GOOGLE_MAPS_KEY, else the existing GOOGLE_MAPS_TILES_KEY / GOOGLE_SOLAR_API_KEY — the Routes API
                  must be enabled on that key's Google Cloud project);
     'estimate' — no key, or the Routes API refused it: the free US Census geocoder for missing map points, then straight-line
                  distance × 1.4 at 35 mph. The CRM shows it as "≈ estimate".
   CACHE: each leg is kept per origin/destination pair — in memory and in the server-only store (bid-inbox kv, key gc_drive_cache) under
   a SHA-256 of the pair, so no address (a home address included) is ever stored, only { min, mi, src, at }. A road answer is kept 60 days,
   an estimate 1 day (so it upgrades once a key is set up). A failed look-up is never cached. Nothing here runs on a timer. */
'use strict';
const crypto = require('crypto');
const KEY = 'gc_drive_cache';
const ROAD_DAYS = 60, EST_DAYS = 1, MAX_KEEP = 4000, MAX_LEGS = 12;
const ROUTES = 'https://routes.googleapis.com/directions/v2:computeRoutes';
const CENSUS = 'https://geocoding.geo.census.gov/geocoder/locations/onelineaddress';
function s(v){ return v == null ? '' : String(v).trim(); }
function env(k){ return s(process.env[k]); }
function roadKey(){ return env('GOOGLE_ROUTES_KEY') || env('GOOGLE_MAPS_KEY') || env('GOOGLE_MAPS_TILES_KEY') || env('GOOGLE_SOLAR_API_KEY'); }
function ll(p){ if (!p) return null; const la = +p.lat, ln = +p.lng; return isFinite(la) && isFinite(ln) && la && ln && Math.abs(la) <= 90 && Math.abs(ln) <= 180 ? { lat: la, lng: ln } : null; }
function normAddr(a){ return s(a).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 200); }
function place(p){ p = p || {}; const a = s(p.addr).replace(/\s+/g, ' ').slice(0, 200), g = ll(p); return { addr: a, ll: g }; }
function placeKey(p){ return p.addr ? 'a:' + normAddr(p.addr) : p.ll ? 'l:' + p.ll.lat.toFixed(4) + ',' + p.ll.lng.toFixed(4) : ''; }
function pairKey(o, d){ const a = placeKey(o), b = placeKey(d); return a && b ? crypto.createHash('sha256').update('drive|' + a + '|' + b).digest('hex').slice(0, 32) : ''; }
function fresh(x, now){ if (!x || !isFinite(+x.min)) return false; const age = now - Date.parse(x.at || 0); return age >= 0 && age < (x.src === 'road' ? ROAD_DAYS : EST_DAYS) * 864e5; }
function miles(a, b){ const R = 3958.8, r = Math.PI / 180, dLa = (b.lat - a.lat) * r, dLn = (b.lng - a.lng) * r, x = Math.sin(dLa / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLn / 2) ** 2; return 2 * R * Math.asin(Math.min(1, Math.sqrt(x))); }
function estimate(a, b){ const mi = miles(a, b) * 1.4; return { min: mi < 0.2 ? 0 : Math.max(1, Math.round(mi / 35 * 60)), mi: Math.round(mi * 10) / 10, src: 'estimate' }; }

function make(deps){
  deps = deps || {};
  const F = deps.fetch || function(u, o){ return fetch(u, o); };
  const kvGet = deps.kvGet, kvCas = deps.kvCas, now = deps.now || Date.now;
  const mem = new Map(), geo = new Map();
  let roadOff = 0, roadWhy = '';
  async function geocode(p){
    if (p.ll) return p.ll;
    if (!p.addr || p.addr.length < 6) return null;
    const k = normAddr(p.addr); if (geo.has(k)) return geo.get(k);
    try {
      const r = await F(CENSUS + '?benchmark=Public_AR_Current&format=json&address=' + encodeURIComponent(p.addr), { headers: { Accept: 'application/json' } });
      if (!r.ok) return null;
      const j = await r.json(), m = j && j.result && Array.isArray(j.result.addressMatches) && j.result.addressMatches[0];
      const g = m && m.coordinates ? ll({ lat: m.coordinates.y, lng: m.coordinates.x }) : null;
      geo.set(k, g); if (geo.size > 2000) geo.delete(geo.keys().next().value);
      return g;
    } catch (e) { return null; }
  }
  function wp(p){ return p.ll ? { location: { latLng: { latitude: p.ll.lat, longitude: p.ll.lng } } } : { address: p.addr }; }
  async function road(o, d){
    const key = roadKey();
    if (!key) { roadWhy = 'no-key'; return null; }
    if (roadOff && now() - roadOff < 3600e3) return null;
    try {
      const r = await F(ROUTES, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': 'routes.duration,routes.distanceMeters' },
        body: JSON.stringify({ origin: wp(o), destination: wp(d), travelMode: 'DRIVE', routingPreference: 'TRAFFIC_UNAWARE', units: 'IMPERIAL' }) });
      if (r.status === 401 || r.status === 403) { roadOff = now(); roadWhy = 'api-off'; return null; }   /* the Routes API is not enabled for that key */
      if (!r.ok) return null;
      const j = await r.json(), rt = j && Array.isArray(j.routes) && j.routes[0];
      if (!rt) return { none: true };
      const sec = parseFloat(s(rt.duration).replace(/s$/, '')), m = +rt.distanceMeters;
      if (!isFinite(sec)) return null;
      roadWhy = '';
      return { min: Math.max(0, Math.round(sec / 60)), mi: isFinite(m) ? Math.round(m / 1609.344 * 10) / 10 : null, src: 'road' };
    } catch (e) { return null; }
  }
  async function one(o, d){
    let x = await road(o, d);
    if (x && !x.none) return x;
    const a = await geocode(o), b = await geocode(d);
    return a && b ? estimate(a, b) : null;
  }
  async function legs(list){
    const t = now(), L = (Array.isArray(list) ? list : []).slice(0, MAX_LEGS).map(function(x){ const o = place(x && x.o), d = place(x && x.d); return { id: s(x && x.id).slice(0, 80), o, d, k: pairKey(o, d) }; });
    let store = null;
    const need = L.filter(function(x){ return x.k && !fresh(mem.get(x.k), t); });
    if (need.length && kvGet) { try { store = await kvGet(KEY); } catch (e) { store = null; } const m = store && store.m || {}; need.forEach(function(x){ if (fresh(m[x.k], t)) mem.set(x.k, m[x.k]); }); }
    const add = {};
    for (const x of L) {
      if (!x.k || fresh(mem.get(x.k), t)) continue;
      const r = await one(x.o, x.d);
      if (r) { const v = { min: r.min, mi: r.mi, src: r.src, at: new Date(t).toISOString() }; mem.set(x.k, v); add[x.k] = v; }
    }
    if (mem.size > MAX_KEEP) { const drop = mem.size - MAX_KEEP; let i = 0; for (const k of mem.keys()) { if (i++ >= drop) break; mem.delete(k); } }
    if (Object.keys(add).length && kvCas) {
      try { await kvCas(KEY, function(v){ const m = Object.assign({}, v && v.m || {}, add), ks = Object.keys(m); ks.filter(function(k){ return !fresh(m[k], t); }).forEach(function(k){ delete m[k]; });
        const keep = Object.keys(m).sort(function(a, b){ return s(m[b].at) < s(m[a].at) ? -1 : 1; }).slice(0, MAX_KEEP), out = {}; keep.forEach(function(k){ out[k] = m[k]; }); return { v: 1, m: out }; }); } catch (e) {}
    }
    const results = L.map(function(x){ const v = x.k ? mem.get(x.k) : null; return { id: x.id, min: v ? v.min : null, mi: v ? v.mi : null, src: v ? v.src : null }; });
    return { ok: true, results, road: !!roadKey() && !(roadOff && now() - roadOff < 3600e3), roadWhy: roadKey() ? roadWhy : 'no-key' };
  }
  return { legs, pairKey, place, _mem: mem, _reset: function(){ mem.clear(); geo.clear(); roadOff = 0; roadWhy = ''; } };
}
module.exports = { make, pairKey, place, estimate, KEY, MAX_LEGS };
