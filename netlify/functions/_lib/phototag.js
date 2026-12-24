/* ============================================================================
   GrayCo — AI PHOTO TAGS.   netlify/functions/_lib/phototag.js   (patch X12)

   New job photos — GrayCo Photos records in gc_kv "gc_photos" (their files in crm-files) and the recent CompanyCam
   photos of the CRM's CompanyCam jobs — get a stage (before / tear-off / decking / underlayment / dry-in / install /
   final / punch), damage words, materials and the area, read by the vision model from a small thumbnail.
   The tags live in their own store, gc_kv "gc_photo_ai" ({ map: { photoKey: tags }, day, count }), never inside the
   photo records (so the photo list's own sync is never touched). Photo keys: the GrayCo Photos record id, or
   "cc:<CompanyCam photo id>". A photo is tagged once. At most PHOTO_TAG_DAILY_MAX a day (default 300).
   By itself only photos of the last 14 days (NEW_DAYS): an old backlog is never read (and paid) by itself. Older ones only when an admin
   asks for one job (ai-assist 'tag-now' with its jobId), inside the same daily maximum.
   No ANTHROPIC_API_KEY → nothing happens (dormant).
   ========================================================================== */
'use strict';
const X = require('./x12.js');
const KV = 'gc_photo_ai', BATCH = 12, NEW_DAYS = 14;
function isNew(at){ const n = typeof at === 'number' || /^\d{9,11}$/.test(s(at)) ? Number(at) * 1000 : Date.parse(s(at)); return isFinite(n) && n > 0 && Date.now() - n < NEW_DAYS * 864e5 && n - Date.now() < 2 * 864e5; }   /* a photo without a date, or from the future, is not new */
const GC_SB = 'https://ieeonhpfahmwwecizdut.supabase.co';
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v : []; }
function num(v){ const n = Number(v); return isFinite(n) ? n : 0; }
function env(k){ return String(process.env[k] == null ? '' : process.env[k]).trim(); }
function sbUrl(){ return (env('SUPABASE_URL') || GC_SB).replace(/\/$/, ''); }
function sbKey(){ return env('SUPABASE_SERVICE_ROLE_KEY') || env('SUPABASE_SERVICE_KEY'); }
function H(extra){ const k = sbKey(); return Object.assign({ apikey: k, Authorization: 'Bearer ' + k }, extra || {}); }
function day(){ return new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10); }   /* Central-ish */

async function kvGet(key, f){ f = f || fetch; try { const r = await f(sbUrl() + '/rest/v1/gc_kv?select=value&key=eq.' + encodeURIComponent(key), { headers: H() }); if (!r.ok) return null; const rows = await r.json(); let v = rows && rows[0] && rows[0].value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) {} } return v; } catch (e) { return null; } }
/* the tag store: { map, hold, day, count, total, last }. Read or say so (an empty answer is not "no tags"), and written only over what was read. */
async function store(f){ const r = await (f || fetch)(sbUrl() + '/rest/v1/gc_kv?select=value,updated_at&key=eq.' + KV, { headers: H() }); if (!r.ok) throw new Error('gc_photo_ai read ' + r.status); const rows = await r.json(); if (!Array.isArray(rows)) throw new Error('gc_photo_ai read'); let v = rows[0] ? rows[0].value : null; if (typeof v === 'string') v = JSON.parse(v); if (rows[0] && (!v || typeof v !== 'object' || Array.isArray(v))) throw new Error('gc_photo_ai unreadable'); return { v: v, at: rows[0] ? rows[0].updated_at : null, is: !!rows[0] }; }
async function change(fn, f){   /* fn(store) → false = nothing to write. One record, not a list, so not kvlist's update(); the same rule: written only if nobody wrote since we read */
  let why = 'busy';
  for (let i = 0; i < 25; i++) {
    try {
      const cur = await store(f), st = Object.assign({ map: {}, day: '', count: 0, total: 0 }, cur.v || {}); st.map = st.map || {}; st.hold = st.hold || {}; if (st.day !== day()) { st.day = day(); st.count = 0; }
      if (fn(st) === false) return { ok: true, st };
      const at = require('./kvlist.js').newStamp(cur.at);
      const base = sbUrl() + '/rest/v1/gc_kv', r = cur.is ? await (f || fetch)(base + '?key=eq.' + KV + '&updated_at=' + (cur.at ? 'eq.' + encodeURIComponent(cur.at) : 'is.null'), { method: 'PATCH', headers: H({ 'Content-Type': 'application/json', Prefer: 'return=representation' }), body: JSON.stringify({ value: st, updated_at: at }) }) : await (f || fetch)(base, { method: 'POST', headers: H({ 'Content-Type': 'application/json', Prefer: 'return=minimal' }), body: JSON.stringify({ key: KV, value: st, updated_at: at }) });
      if (r.ok) { if (!cur.is) return { ok: true, st }; const w = await r.json().catch(() => []); if (Array.isArray(w) && w.length === 1) return { ok: true, st }; } else if (r.status !== 409) why = 'write ' + r.status;
    } catch (e) { why = s(e && e.message); if (i > 3) break; }
    await _D.wait(30 + Math.floor(Math.random() * Math.min(1500, 80 * (i + 1))));
  }
  return { ok: false, why };
}
const _D = { wait: ms => new Promise(r => setTimeout(r, ms)) }, HOLD_MS = 10 * 60e3;   /* a photo taken by one run is not taken by another; after ten minutes (a run that died) it is free again */
/* gc_photos may be one value or chunked (__manifest + __chunkN) — read either */
async function photoRecords(f){
  let v = await kvGet('gc_photos', f);
  if (v && !Array.isArray(v) && Array.isArray(v.recs)) v = v.recs;
  else v = await require('./kvpieces.js').list('gc_photos', f);   /* the one shared reader; not whole right now = an error, the next run reads it again */
  return arr(v).filter(function(r){ return r && r.id && r.deleted !== true && r.source !== 'ccflag' && (r.thumbRef || r.ref); });
}
/* a small picture: the storage's resize when it has one, else the thumbnail file itself (under 4 MB) */
async function imageB64(ref, f){
  f = f || fetch; const path = s(ref).replace(/^sb:crm-files\//, ''); if (!path || /\.(pdf|esx|zip)$/i.test(path)) return null;
  const tries = [sbUrl() + '/storage/v1/render/image/authenticated/crm-files/' + path + '?width=640&quality=60', sbUrl() + '/storage/v1/object/crm-files/' + path];
  for (const u of tries) { try { const r = await f(u, { headers: H() }); if (!r.ok) continue; const ct = s(r.headers.get('content-type')).split(';')[0] || 'image/jpeg'; if (!/^image\/(jpeg|png|webp|gif)$/.test(ct)) continue; const b = Buffer.from(await r.arrayBuffer()); if (!b.length || b.length > 4.5e6) continue; return { media: ct, data: b.toString('base64') }; } catch (e) {} }
  return null;
}
async function urlB64(url, f){ f = f || fetch; try { const r = await f(url); if (!r.ok) return null; const ct = s(r.headers.get('content-type')).split(';')[0] || 'image/jpeg'; if (!/^image\//.test(ct)) return null; const b = Buffer.from(await r.arrayBuffer()); if (!b.length || b.length > 4.5e6) return null; return { media: ct === 'image/jpg' ? 'image/jpeg' : ct, data: b.toString('base64') }; } catch (e) { return null; } }
/* recent CompanyCam photos of the CRM's CompanyCam jobs (thumbnails) */
async function ccPhotos(projects, f, jobId){
  const token = env('COMPANYCAM_TOKEN'); if (!token) return [];
  f = f || fetch; const out = [];
  const jobs = arr(projects).filter(function(p){ return p && !p.deleted && (p.ccProjectId || p.ccamId) && (jobId ? s(p.id) === jobId : !/complete|closed|archiv/i.test(s(p.status))); }).slice(0, 25);
  for (const p of jobs) {
    try {
      const r = await f('https://api.companycam.com/v2/projects/' + encodeURIComponent(s(p.ccProjectId || p.ccamId)) + '/photos?per_page=30', { headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' } });
      if (!r.ok) continue; const list = await r.json();
      arr(list).forEach(function(ph){ if (!ph || ph.id == null || !Array.isArray(ph.uris)) return; const by = {}; ph.uris.forEach(function(u){ if (u && u.type) by[u.type] = s(u.uri || u.url); }); const t = by.thumbnail || by.web; if (t && /^https:\/\//.test(t)) out.push({ key: 'cc:' + ph.id, at: ph.captured_at || ph.created_at, jobId: s(p.id), url: t, note: s(ph.description) }); });
    } catch (e) {}
  }
  return out;
}

const PROMPT = 'A photo from a GrayCo Construction Services job site (roofing, water/fire restoration, remodeling). Tag it with tag_photo: the stage it shows, any damage, visible materials, the area. If unsure, stage "other". Also rate it as a marketing photo: view, sharp, well_lit, faces, house_number_or_plate, showcase.';   /* patch MKTPLAN */
/* tag up to `limit` new photos; returns { tagged, skipped, left, why } */
async function run(opts){
  opts = opts || {}; const f = opts.fetch || fetch;
  if (!env('ANTHROPIC_API_KEY') && !opts.ai) return { tagged: 0, why: 'dormant: ANTHROPIC_API_KEY is not set' };
  if (!sbKey()) return { tagged: 0, why: 'database not configured' };
  const cap = X.dailyMax(), full = n => ({ tagged: 0, why: 'daily limit reached (' + cap + ')', count: n, cap }); let st;
  try { st = Object.assign({ map: {} }, (await store(f)).v || {}); } catch (e) { return { tagged: 0, why: 'the photo tags could not be read; the next run tries again' }; }
  if (st.day === day() && num(st.count) >= cap) return full(st.count);
  let all; try { all = await photoRecords(f); } catch (e) { return { tagged: 0, why: 'the photo list could not be read; the next run reads it again' }; }
  const one = s(opts.jobId), mine = function(jobId, at){ return one ? s(jobId) === one : isNew(at); };
  const recs = all.filter(function(r){ return !st.map[r.id] && mine(r.jobId, r.at || r.addedAt); }).sort(function(a, b){ return s(b.at || b.addedAt) < s(a.at || a.addedAt) ? -1 : 1; });
  let todo = recs.map(function(r){ return { key: r.id, jobId: s(r.jobId), ref: r.thumbRef || r.ref, note: [r.note, r.caption, r.tag].map(s).join(' ') }; });
  if (todo.length < BATCH) { const cc = await ccPhotos(await require('./kvpieces.js').list('projects', f).catch(() => []), f, one); todo = todo.concat(cc.filter(function(x){ return !st.map[x.key] && mine(x.jobId, x.at); })); }
  const open = Math.max(recs.length, todo.length), want = todo; todo = [];
  /* the room in the daily limit is taken BEFORE the paid reading, and the photos with it: two runs at once never read the same photo or pass the limit */
  const now = Date.now(), took = want.length ? await change(function(x){ Object.keys(x.hold).forEach(k => { if (!(now - Date.parse(x.hold[k]) < HOLD_MS)) delete x.hold[k]; }); todo = want.filter(it => !x.map[it.key] && !x.hold[it.key]).slice(0, Math.max(0, Math.min(cap - num(x.count), opts.limit || BATCH))); if (!todo.length) return false; todo.forEach(it => { x.hold[it.key] = new Date(now).toISOString(); }); x.count = num(x.count) + todo.length; }, f) : { ok: true, st: st };
  if (!took.ok) return { tagged: 0, why: 'the photo tags could not be saved; the next run tries again' };
  if (!todo.length) return want.length && num(took.st.count) >= cap ? full(took.st.count) : { tagged: 0, failed: 0, count: num(took.st.count), cap, left: open };
  const taken = todo.map(it => it.key), onDay = took.st.day, tags = {};
  let tagged = 0, failed = 0, paid = 0;
  for (const it of todo) {
    const img = it.ref ? await imageB64(it.ref, f) : await urlB64(it.url, f);
    if (!img) { tags[it.key] = { skip: 'no picture', at: new Date().toISOString() }; failed++; continue; }
    const call = opts.ai ? await opts.ai(it, img) : await X.aiTool(X.PHOTO_TOOL, [{ type: 'image', source: { type: 'base64', media_type: img.media, data: img.data } }, { type: 'text', text: PROMPT + (it.note ? '\nThe photo\'s own note: ' + it.note.slice(0, 200) : '') }], { max: 300, fetch: opts.aiFetch });
    if (!call || !call.ok) { failed++; if (call && !/limit|answered \d|429|5\d\d|timed out|unreachable|not set/.test(call.why || '')) { paid++; tags[it.key] = { skip: 'not readable', at: new Date().toISOString() }; } else if (call && /answered 40[13]|not set/.test(call.why || '')) break;   /* read and paid, but no tags in the answer: not again. An error answer is not paid and says nothing about the photo. */ if (call && /limit|429|5\d\d|timed out|unreachable/.test(call.why || '')) break; continue; }
    const t = X.cleanTag(call.input); t.jobId = it.jobId; t.at = new Date().toISOString(); t.words = X.tagWords(Object.assign({}, call.input, { stage: t.stage }));
    tags[it.key] = t; paid++; tagged++;
  }
  const end = await change(function(x){
    const first = taken.some(k => x.hold[k]);   /* false: this very save went through before and only its answer was lost → the room is not given back twice */
    taken.forEach(k => { delete x.hold[k]; }); Object.assign(x.map, tags); if (first && x.day === onDay) x.count = Math.max(0, num(x.count) - (taken.length - paid)); if (first) x.total = num(x.total) + tagged;
    /* keep the store small: the newest 6000 tags */
    const keys = Object.keys(x.map); if (keys.length > 6000) keys.sort(function(a, b){ return s(x.map[a].at) < s(x.map[b].at) ? -1 : 1; }).slice(0, keys.length - 6000).forEach(function(k){ delete x.map[k]; });
    x.last = { at: new Date().toISOString(), tagged, failed };
  }, f);
  st = end.ok ? end.st : took.st; if (!end.ok) return { tagged: 0, failed: taken.length, why: 'the tags could not be saved: ' + end.why, count: num(st.count), cap, left: open };
  return { tagged, failed, count: st.count, cap, left: Math.max(0, open - tagged - failed) };
}
async function usage(f){ const st = (await kvGet(KV, f)) || {}; return { day: st.day === day() ? st.day : day(), today: st.day === day() ? st.count || 0 : 0, cap: X.dailyMax(), total: st.total || Object.keys(st.map || {}).length, last: st.last || null, ai: !!env('ANTHROPIC_API_KEY') }; }
module.exports = { NEW_DAYS, run, usage, KV, photoRecords, _D };
