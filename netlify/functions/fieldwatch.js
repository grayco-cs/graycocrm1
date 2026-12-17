// netlify/functions/fieldwatch.js — patch FIELDWATCH: 📡 Field watch, the server side (docs/FIELDWATCH.md).
//   POST (text/plain JSON from navigator.sendBeacon; /fieldwatch.js on the CRM, the portal and the bid site)
//        { v: 1, app, role, dt, br, os, b, d? | p?, hello?, items: [ { k, m, f?, l?, c?, s, n, ms?, fl? } ≤ 20 ] }
//     → gc_kv "gc_fieldwatch": the problems AGGREGATED by signature (scrubbed message + file:line + app + kind): count, roles, apps,
//       devices, browsers, OS, builds, first / last seen, per-day counts and people (opaque ids, 20 a day at most), up to 3 screen
//       names. 30 days are kept; older days and signatures not seen for 30 days move to gc_kv "gc_fieldwatch_archive_<YYYY-MM>"
//       (archive, never purge).
//   GET ?digest=1   (no sign-in — the nightly engineer reads it) → ONLY the scrubbed signature list: message (≤ 160), file:line
//       (our own files; anyone else's = "external"), screens, roles, app, device families, builds, counts, first / last seen
//       dates, status. Never a device id, an IP, a URL with a query string or a user agent. 30 a hour per IP; cached 5 minutes;
//       X-Robots-Tag noindex; plain JSON with no CORS header (other sites' pages cannot read it).
//   GET ?op=list    (a signed-in admin, by ROLE — the CRM's ⚙ Admin → 📡 What broke for people) → the same list.
// Status, by itself (no buttons): "new" = first seen on the newest build of its app; "fixed in rNNN" = not seen for 3 days after a
// newer build of its app went live (the build is known from the once-per-build note the pages send); "came back" = seen again
// after it was marked fixed.
// Guarded like BOOTWATCH: a browser call must come from our own sites (crm / portal / bids and deploy previews); 8 KB at most;
// per IP 30 sends in 10 minutes and 600 a day (kept in the row, by a salted hash of the IP — never the IP itself); every text is
// scrubbed again here with the very same code the page uses (fieldwatch.js at the site root).
// Env: SUPABASE_URL, SUPABASE_SERVICE_KEY (or SUPABASE_SERVICE_ROLE_KEY) — the ones the other functions already use; nothing new.
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: this function sends nothing out; Supabase only */
const crypto = require('crypto');
const CORE = require('../../fieldwatch.js');
const GC_SB_DEFAULT_URL = 'https://ieeonhpfahmwwecizdut.supabase.co';
const KEY = 'gc_fieldwatch', ARCH = 'gc_fieldwatch_archive_';
const MAX_BYTES = 8192, MAX_ITEMS = 20, KEEP_DAYS = 30, MAX_SIGS = 300, DAY_PEOPLE = 20, FIX_DAYS = 3;
const IP_WIN = 10 * 60e3, IP_WIN_MAX = 30, IP_DAY_MAX = 600, DIGEST_HOUR_MAX = 30, DIGEST_CACHE_MS = 5 * 60e3;
const DAY_MS = 864e5;

function s(v){ return v == null ? '' : String(v); }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : null; }
function hdr(event, name){ const h = (event && event.headers) || {}; const k = Object.keys(h).find(x => x.toLowerCase() === name); return k ? s(h[k]) : ''; }
function sbUrl(){ return s(process.env.SUPABASE_URL || GC_SB_DEFAULT_URL).replace(/\/$/, ''); }
function svcKey(){ return s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY); }
function H(extra){ const k = svcKey(); return Object.assign({ apikey: k, Authorization: 'Bearer ' + k, 'Content-Type': 'application/json' }, extra || {}); }
function day(ms){ try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms)); } catch (e) { return new Date(ms - 6 * 3600e3).toISOString().slice(0, 10); } }
function ipOf(event){ return (hdr(event, 'x-nf-client-connection-ip') || hdr(event, 'x-forwarded-for').split(',')[0] || hdr(event, 'client-ip') || '').trim().slice(0, 64) || 'unknown'; }
function ipHash(ip, ms){ return crypto.createHash('sha256').update('fw|' + day(ms) + '|' + svcKey().slice(-12) + '|' + ip).digest('hex').slice(0, 16); }

/* ── where a call may come from: our CRM, the portal, the bid site (and deploy previews) ── */
const ORIGINS = ['https://graycocrm1.netlify.app', 'https://crm.grayco-cs.com', 'https://portal.grayco-cs.com', 'https://bids.grayco-cs.com'];
function originOk(event){
  const o = hdr(event, 'origin').replace(/\/$/, '');
  const ours = x => ORIGINS.indexOf(x) > -1 || /^https:\/\/([a-z0-9-]+\.)*grayco-cs\.com$/i.test(x) || /^https:\/\/[a-z0-9-]+--graycocrm1\.netlify\.app$/i.test(x)
    || s(process.env.SITE_ORIGIN).split(',').map(y => y.trim().replace(/\/$/, '')).filter(Boolean).indexOf(x) > -1
    || ['URL', 'DEPLOY_URL', 'DEPLOY_PRIME_URL'].some(k => { const u = s(process.env[k]).replace(/\/$/, ''); return u && u === x; });
  if (o && o !== 'null') return ours(o);
  const ref = /^(https?:\/\/[^\/]+)/i.exec(hdr(event, 'referer'));
  if (ref) return ours(ref[1]);
  return /^(same-origin|same-site)$/i.test(hdr(event, 'sec-fetch-site'));   /* no Origin and no Referer: only the browser's own word that it is our site */
}

/* ── the report, cleaned (again — the same scrubber the page used) ── */
function cleanBody(b){
  if (!b || typeof b !== 'object' || Array.isArray(b)) return null;
  const meta = {
    app: CORE.pick(b.app, CORE.APPS, ''), role: CORE.role(b.role), dt: CORE.pick(b.dt, CORE.DEVS, 'pc'), br: CORE.pick(b.br, CORE.BRS, 'other'), os: CORE.pick(b.os, CORE.OSS, 'other'),
    b: CORE.build(b.b), who: /^f[a-z0-9]{8,16}$/.test(s(b.d)) ? 'd:' + s(b.d) : /^p[a-z0-9]{8,20}$/.test(s(b.p)) ? 'p:' + s(b.p) : '', hello: b.hello === 1 || b.hello === true
  };
  if (!meta.app) return null;
  if (meta.app !== 'crm' && meta.app !== 'desk-app' && liveBuild()) meta.b = liveBuild();   /* portal / bid site: the deploy's build (rNNN), so "fixed in rNNN" works there too */
  const items = (Array.isArray(b.items) ? b.items : []).slice(0, MAX_ITEMS).map(cleanItem).filter(Boolean);
  if (!items.length && !meta.hello) return null;
  return { meta, items };
}
function cleanItem(it){
  if (!it || typeof it !== 'object') return null;
  const k = CORE.pick(it.k, CORE.KINDS, ''); if (!k) return null;
  const m = CORE.scrub(it.m, 160); if (!m) return null;
  const f = CORE.fileOk(it.f);
  const int = (v, max) => { const x = Math.round(+v); return isFinite(x) && x >= 0 ? Math.min(x, max) : 0; };
  return { k, m, f, l: f && f !== 'external' ? int(it.l, 1e7) : 0, c: f && f !== 'external' ? int(it.c, 1e5) : 0, s: CORE.screen(it.s) || 'other', n: Math.max(1, int(it.n, 1000)), ms: int(it.ms, 6e5), fl: int(it.fl, 6e5) };
}
/* the build this deploy serves (version.txt ships with the function: netlify.toml included_files) — the portal pages have none */
let LIVE = null;
function liveBuild(){
  if (LIVE != null) return LIVE;
  LIVE = '';
  const fs = require('fs'), path = require('path');
  for (const p of [path.join(__dirname, '..', '..', 'version.txt'), path.join(process.cwd(), 'version.txt'), path.join(__dirname, 'version.txt')]) {
    try { const v = CORE.build(fs.readFileSync(p, 'utf8').trim().split(/\s/)[0]); if (/^\d+\.\d+-\d{4}-\d\d-\d\d-r\d+/.test(v)) { LIVE = v; break; } } catch (e) {}
  }
  return LIVE;
}
function sigOf(app, it){ return crypto.createHash('sha256').update([app, it.k, it.m, it.f, it.f === 'external' ? '' : it.l].join('|')).digest('hex').slice(0, 16); }

/* ── releases: which builds of each app are live (first seen), newest last ── */
function bkey(b){ const m = /^(\d+)\.(\d+)-(\d{4}-\d\d-\d\d)-r(\d+)/.exec(s(b)); return m ? m[3] + '|' + ('00000' + m[4]).slice(-6) : ''; }
function releases(agg, app){
  const r = (agg.rel && agg.rel[app]) || {};
  return Object.keys(r).map(b => ({ b, at: +r[b].at || 0 })).sort((x, y) => { const a = bkey(x.b), c = bkey(y.b); return a && c ? (a < c ? -1 : a > c ? 1 : 0) : x.at - y.at; });
}
function seeBuild(agg, app, b, now){
  if (!b) return;
  agg.rel = agg.rel || {}; const r = agg.rel[app] = agg.rel[app] || {};
  if (!r[b]) r[b] = { at: now };
  r[b].last = now;
  const keys = Object.keys(r); if (keys.length > 40) keys.sort((x, y) => (r[x].last || 0) - (r[y].last || 0)).slice(0, keys.length - 40).forEach(k => { delete r[k]; });
}
/* status (no buttons): new · open · fixed (in <build>) · came back */
function statusOf(g, agg, now){
  const rs = releases(agg, g.app), newest = rs[rs.length - 1];
  if (g.fixed && g.fixed.in) return { st: 'fixed', fixedIn: g.fixed.in };
  const i = rs.findIndex(x => x.b === g.lastBuild);
  const newer = i > -1 ? rs.slice(i + 1) : [];
  if (newer.length) {
    const nb = newer[0];
    if (now - Math.max(Date.parse(g.last) || 0, nb.at) >= FIX_DAYS * DAY_MS) return { st: 'fixed', fixedIn: nb.b };
  }
  if (g.back) return { st: 'back', was: g.back.was };
  if (newest && g.firstBuild === newest.b && (Date.parse(g.first) || 0) >= newest.at && rs.length > 1) return { st: 'new' };
  return { st: 'open' };
}

/* ── the aggregate ── */
function add(agg, meta, it, now){
  const id = sigOf(meta.app, it), iso = new Date(now).toISOString(), today = day(now);
  agg.sigs = agg.sigs || {};
  let g = agg.sigs[id];
  if (!g) g = agg.sigs[id] = { id, k: it.k, m: it.m, f: it.f, l: it.l, c: it.c, app: meta.app, first: iso, n: 0, days: {}, roles: {}, devs: {}, brs: {}, oss: {}, builds: {}, screens: [], firstBuild: meta.b };
  /* it was marked fixed and it is here again: came back */
  const was = statusOf(g, agg, now);
  if (was.st === 'fixed') { g.back = { at: iso, was: was.fixedIn }; delete g.fixed; }
  g.n += it.n; g.last = iso; if (meta.b) g.lastBuild = meta.b; if (it.c) g.c = it.c;
  const dd = g.days[today] = g.days[today] || { n: 0, p: [], pa: 0 };
  dd.n += it.n;
  if (meta.who) { if (dd.p.indexOf(meta.who) < 0) { if (dd.p.length < DAY_PEOPLE) dd.p.push(meta.who); else dd.pa++; } } else dd.pa++;
  const bump = (o, k) => { if (!k) return; o[k] = (o[k] || 0) + it.n; const ks = Object.keys(o); if (ks.length > 12) { const low = ks.sort((a, b) => o[a] - o[b])[0]; if (low !== k) delete o[low]; } };
  bump(g.roles, meta.role); bump(g.devs, meta.dt); bump(g.brs, meta.br); bump(g.oss, meta.os); bump(g.builds, meta.b);
  if (it.s && g.screens.indexOf(it.s) < 0 && g.screens.length < 3) g.screens.push(it.s);
  if (it.ms) { g.ms = g.ms || { max: 0, sum: 0, c: 0 }; g.ms.max = Math.max(g.ms.max, it.ms); g.ms.sum += it.ms; g.ms.c++; }
  if (it.fl) { g.fl = g.fl || { max: 0, sum: 0, c: 0 }; g.fl.max = Math.max(g.fl.max, it.fl); g.fl.sum += it.fl; g.fl.c++; }
  return g;
}
/* the fixed marks are written down (so "came back" can be told), old days / signatures go to the archive */
function settle(agg, now){
  const out = {};   /* month → { sigs: [...], days: { id: { day: {...} } } } */
  const cut = day(now - KEEP_DAYS * DAY_MS);
  const mon = d => s(d).slice(0, 7);
  const put = (m) => out[m] = out[m] || { sigs: [], days: {} };
  Object.keys(agg.sigs || {}).forEach(id => {
    const g = agg.sigs[id];
    const st = statusOf(g, agg, now);
    if (st.st === 'fixed' && !(g.fixed && g.fixed.in)) { g.fixed = { in: st.fixedIn, at: new Date(now).toISOString() }; delete g.back; }
    Object.keys(g.days || {}).forEach(d => { if (d < cut) { const a = put(mon(d)); (a.days[id] = a.days[id] || {})[d] = { n: g.days[d].n, people: (g.days[d].p || []).length + (g.days[d].pa || 0) }; delete g.days[d]; } });
    if (day(Date.parse(g.last) || now) < cut) { put(mon(day(Date.parse(g.last) || now))).sigs.push(g); delete agg.sigs[id]; }
  });
  const ids = Object.keys(agg.sigs || {});
  if (ids.length > MAX_SIGS) ids.sort((a, b) => s(agg.sigs[a].last).localeCompare(s(agg.sigs[b].last))).slice(0, ids.length - MAX_SIGS).forEach(id => { const g = agg.sigs[id]; put(mon(day(Date.parse(g.last) || now))).sigs.push(g); delete agg.sigs[id]; });
  return out;
}

/* ── what is shown (admin card) and given out (digest): counts and scrubbed words only ── */
function people(g, since){ const ids = {}; let extra = 0; Object.keys(g.days || {}).forEach(d => { if (d < since) return; (g.days[d].p || []).forEach(x => { ids[x] = 1; }); extra += g.days[d].pa || 0; }); return Object.keys(ids).length + extra; }
function count(g, since){ let n = 0; Object.keys(g.days || {}).forEach(d => { if (d >= since) n += g.days[d].n || 0; }); return n; }
function viewOf(agg, now){
  const d1 = day(now), d7 = day(now - 6 * DAY_MS), d30 = day(now - 29 * DAY_MS);
  const top = o => Object.keys(o || {}).sort((a, b) => o[b] - o[a]).slice(0, 6).reduce((r, k) => { r[k] = o[k]; return r; }, {});
  const sigs = Object.keys(agg.sigs || {}).map(id => {
    const g = agg.sigs[id], st = statusOf(g, agg, now);
    const v = { id, kind: g.k, message: CORE.scrub(g.m, 160), file: g.f ? (g.f === 'external' ? 'external' : g.f + ':' + (g.l || 0)) : '', app: g.app, screens: (g.screens || []).slice(0, 3).map(x => CORE.screen(x)),
      roles: top(g.roles), devices: top(g.devs), browsers: top(g.brs), os: top(g.oss), builds: Object.keys(top(g.builds)).map(CORE.rel),
      count: { today: count(g, d1), d7: count(g, d7), d30: count(g, d30), all: g.n }, people: { today: people(g, d1), d7: people(g, d7), d30: people(g, d30) },
      first: s(g.first).slice(0, 10), last: s(g.last).slice(0, 10), lastAt: s(g.last), status: st.st };
    if (st.fixedIn) v.fixedIn = CORE.rel(st.fixedIn);
    if (st.was) v.cameBackAfter = CORE.rel(st.was);
    if (g.ms && g.ms.c) v.slow = { worstS: Math.round(g.ms.max / 100) / 10, avgS: Math.round(g.ms.sum / g.ms.c / 100) / 10, fullLoadS: g.fl && g.fl.c ? Math.round(g.fl.sum / g.fl.c / 100) / 10 : undefined };
    return v;
  }).sort((a, b) => b.people.d30 - a.people.d30 || b.count.d30 - a.count.d30);
  const latest = {}; Object.keys(agg.rel || {}).forEach(a => { const r = releases(agg, a); if (r.length) latest[a] = CORE.rel(r[r.length - 1].b); });
  return { ok: true, at: new Date(now).toISOString(), days: { today: d1, d7, d30 }, latest, sigs };
}

/* ── storage (server key): read → change → write only if nobody wrote in between (updated_at) ── */
const D = { now: () => Date.now(), fetch: (u, o) => globalThis.fetch(u, o), staffAuth: event => require('./bid-inbox.js')._test.staffAuth(event) };
async function kvRead(key){
  const r = await D.fetch(sbUrl() + '/rest/v1/gc_kv?select=value,updated_at&key=eq.' + encodeURIComponent(key), { headers: H() });
  if (!r || !r.ok) throw new Error('gc_kv read ' + (r && r.status));
  const rows = await r.json(); const row = Array.isArray(rows) && rows[0];
  return { value: row ? obj(row.value) : null, at: row ? s(row.updated_at) : '', exists: !!row };
}
async function kvCas(key, change){
  for (let i = 0; i < 5; i++) {
    const cur = await kvRead(key);
    const next = change(cur.value ? JSON.parse(JSON.stringify(cur.value)) : null);
    if (next === undefined) return { ok: true, value: cur.value, same: true };
    const at = new Date(D.now()).toISOString();
    const w = cur.exists
      ? await D.fetch(sbUrl() + '/rest/v1/gc_kv?key=eq.' + encodeURIComponent(key) + '&updated_at=eq.' + encodeURIComponent(cur.at), { method: 'PATCH', headers: H({ Prefer: 'return=representation' }), body: JSON.stringify({ value: next, updated_at: at }) })
      : await D.fetch(sbUrl() + '/rest/v1/gc_kv', { method: 'POST', headers: H({ Prefer: 'return=representation' }), body: JSON.stringify({ key, value: next, updated_at: at }) });
    if (w && w.ok) { let back = []; try { back = await w.json(); } catch (e) { back = []; } if (!cur.exists || (Array.isArray(back) && back.length)) return { ok: true, value: next }; }
  }
  return { ok: false };
}
async function archive(out){
  for (const m of Object.keys(out)) {
    const a = out[m]; if (!a.sigs.length && !Object.keys(a.days).length) continue;
    await kvCas(ARCH + m, cur => {
      const v = cur || { month: m, sigs: {}, days: {} };
      a.sigs.forEach(g => { const old = v.sigs[g.id]; v.sigs[g.id] = old ? Object.assign({}, g, { n: (old.n || 0) + g.n, first: old.first < g.first ? old.first : g.first, days: Object.assign({}, old.days, g.days) }) : g; });
      Object.keys(a.days).forEach(id => { v.days[id] = Object.assign(v.days[id] || {}, a.days[id]); });
      return v;
    });
  }
}

const MEM = new Map();     /* ip hash → [send times] (this warm instance): a flood is refused before any database call */
const DIG = new Map();     /* ip hash → [digest times] */
let CACHE = null;          /* { at, body } — the digest, 5 minutes */
function recent(map, k, now, win){ const l = (map.get(k) || []).filter(t => now - t < win); map.set(k, l); if (map.size > 5000) map.clear(); return l; }

async function ingest(event, headers, now){
  const J = (code, body) => ({ statusCode: code, headers, body: JSON.stringify(body) });
  if (!originOk(event)) return J(403, { error: 'Not from a GrayCo site' });
  let raw = s(event.body);
  if (event.isBase64Encoded) { if (raw.length > MAX_BYTES * 1.4) return J(413, { error: 'Too big' }); try { raw = Buffer.from(raw, 'base64').toString('utf8'); } catch (e) { return J(400, { error: 'Bad body' }); } }
  if (Buffer.byteLength(raw, 'utf8') > MAX_BYTES) return J(413, { error: 'Too big (8 KB at most)' });
  let body; try { body = JSON.parse(raw); } catch (e) { return J(400, { error: 'Invalid JSON' }); }
  const c = cleanBody(body); if (!c) return J(400, { error: 'Nothing to keep' });
  if (!svcKey()) return J(500, { error: 'SUPABASE_SERVICE_KEY is not set on Netlify.' });
  const ih = ipHash(ipOf(event), now);
  if (recent(MEM, ih, now, IP_WIN).length >= IP_WIN_MAX) return J(429, { error: 'Too many reports from here — later.' });
  let limited = false;
  let arch = {};
  const r = await kvCas(KEY, cur => {
    const agg = cur || { v: 1, sigs: {}, rel: {} };
    const today = day(now);
    const rl = agg._rl && agg._rl.day === today ? agg._rl : { day: today, ip: {} };
    const me = rl.ip[ih] = rl.ip[ih] || { n: 0, w: now, wn: 0 };
    if (now - me.w >= IP_WIN) { me.w = now; me.wn = 0; }
    if (me.n >= IP_DAY_MAX || me.wn >= IP_WIN_MAX) { limited = true; return undefined; }
    me.n++; me.wn++; agg._rl = rl;
    if (Object.keys(rl.ip).length > 3000) rl.ip = { [ih]: me };
    seeBuild(agg, c.meta.app, c.meta.b, now);
    c.items.forEach(it => add(agg, c.meta, it, now));
    arch = settle(agg, now);
    agg.updated = new Date(now).toISOString();
    return agg;
  });
  if (limited) return J(429, { error: 'Too many reports from here today.' });
  if (!r.ok) return J(503, { error: 'Busy — try later.' });
  MEM.get(ih).push(now);
  try { await archive(arch); } catch (e) { /* the archive write is retried with the next report (the old days are still counted in the row's totals) */ }
  CACHE = null;
  return J(200, { ok: true, kept: c.items.length });
}

exports.handler = async function(event){
  const now = D.now();
  const method = s(event && event.httpMethod).toUpperCase();
  const q = (event && event.queryStringParameters) || {};
  const plain = { 'Content-Type': 'application/json; charset=utf-8', 'X-Robots-Tag': 'noindex, nofollow, noarchive', 'X-Content-Type-Options': 'nosniff' };
  try {
    if (method === 'POST') return await ingest(event, Object.assign({ 'Cache-Control': 'no-store' }, plain), now);
    if (method !== 'GET') return { statusCode: 405, headers: plain, body: JSON.stringify({ error: 'GET or POST' }) };
    if (s(q.digest) === '1') {
      const ih = ipHash(ipOf(event), now);
      if (recent(DIG, ih, now, 3600e3).length >= DIGEST_HOUR_MAX) return { statusCode: 429, headers: Object.assign({ 'Cache-Control': 'no-store' }, plain), body: JSON.stringify({ error: '30 a hour at most' }) };
      DIG.get(ih).push(now);
      const cache = Object.assign({ 'Cache-Control': 'public, max-age=300' }, plain);
      if (CACHE && now - CACHE.at < DIGEST_CACHE_MS) return { statusCode: 200, headers: cache, body: CACHE.body };
      if (!svcKey()) return { statusCode: 500, headers: plain, body: JSON.stringify({ error: 'SUPABASE_SERVICE_KEY is not set on Netlify.' }) };
      const cur = await kvRead(KEY);
      const v = viewOf(cur.value || { sigs: {}, rel: {} }, now);
      v.sigs.forEach(x => { delete x.id; delete x.lastAt; });
      const body = JSON.stringify(v);
      CACHE = { at: now, body };
      return { statusCode: 200, headers: cache, body };
    }
    if (s(q.op) === 'list') {
      const who = await D.staffAuth(event);
      if (!who || !who.ok) return { statusCode: (who && who.code) || 401, headers: Object.assign({ 'Cache-Control': 'no-store' }, plain), body: JSON.stringify({ ok: false, error: (who && who.error) || 'Sign in to the GrayCo CRM first.' }) };
      if (!who.admin) return { statusCode: 403, headers: Object.assign({ 'Cache-Control': 'no-store' }, plain), body: JSON.stringify({ ok: false, error: 'Only an admin can see this.' }) };
      const cur = await kvRead(KEY);
      return { statusCode: 200, headers: Object.assign({ 'Cache-Control': 'no-store' }, plain), body: JSON.stringify(viewOf(cur.value || { sigs: {}, rel: {} }, now)) };
    }
    return { statusCode: 400, headers: plain, body: JSON.stringify({ error: 'Ask for ?digest=1' }) };
  } catch (e) {
    return { statusCode: 502, headers: Object.assign({ 'Cache-Control': 'no-store' }, plain), body: JSON.stringify({ error: 'Could not reach storage: ' + CORE.scrub(e && e.message, 80) }) };
  }
};
exports._test = { D, MEM, DIG, liveBuild, cleanBody, cleanItem, sigOf, add, settle, statusOf, viewOf, releases, originOk, ipHash, resetCache: () => { CACHE = null; }, CORE,
  LIMITS: { MAX_BYTES, MAX_ITEMS, KEEP_DAYS, MAX_SIGS, IP_WIN, IP_WIN_MAX, IP_DAY_MAX, DIGEST_HOUR_MAX, DIGEST_CACHE_MS, FIX_DAYS } };
