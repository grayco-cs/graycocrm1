// netlify/functions/photo-share.js — patch PHOTOSHARE (owner 12/17): a job's 📷 Photos → "📱 Share link (text it)".
// "The text link we make is for people that are bidding on it, or when we don't have a sub locked in. We're just sending pics to a sub,
//  customer, etc." — one view-only link with the photos and notes staff picked; nothing is sent by this function (staff copy the link or
//  open their own texting app with it), nothing is awarded, no portal changes.
//
// PUBLIC (no sign-in; per-address limit + the public-endpoint guard):
//   GET /ps/<code>  (netlify.toml → ?t=<code>)            → the view-only page: "<street> · <scope>", the chosen photos (signed links
//                                                            that run out in 1 hour, made fresh on every visit), the chosen notes.
//   GET ?t=<code>&f=json                                  → the same as JSON.
//   An unknown / turned-off / expired code → the SAME "not active" answer every time (404), after the same short wait.
//   Never on the page: a price or amount, the customer's name or e-mail, the carrier / claim #, any other job, any sub (_lib/photoshare.js).
// STAFF (Authorization: Bearer <CRM sign-in>; admins, the office, PMs / APMs — by role, never a name):
//   POST {action:'notes', jobId, photoIds}                → the notes that may be ticked (already cleaned) + the refused ones (why)
//   POST {action:'create', jobId, photoIds, notes:[{id, text?}], days?} → { url, id, expiresAt } — the code is shown once and never stored
//                                                            (only its SHA-256); default 30 days, at most 90
//   POST {action:'list', jobId}                           → the job's links (date, who, runs out, on / off / expired) — never the code
//   POST {action:'off', id}                               → "Turn off link": offAt / offBy (archived, never deleted)
// Store: gc_kv "gc_photo_shares" (a list; only this function writes it). Photos: GrayCo Photos (gc_kv gc_photos) through
// sub-photos.js's own rule + signer (subs' view: not "Hidden from subs"), CompanyCam photos the same way.
// Env: SUPABASE_URL, SUPABASE_SERVICE_KEY (already set), optional SHARE_BASE_URL (default https://crm.grayco-cs.com).
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first (this function sends nothing) */
const PS = require('./_lib/photoshare.js');
const GC_SB_DEFAULT_URL = 'https://ieeonhpfahmwwecizdut.supabase.co';
const GC_DEFAULT_ORIGINS = 'https://graycocrm1.netlify.app,https://crm.grayco-cs.com';
const OFFICE_PHONE = '901-585-0944';
const MIN_FAIL_MS = 250;
const STAFF_PRESETS = ['owner', 'executive', 'office', 'office_manager', 'pm', 'senior_pm', 'apm'];

function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function sleep(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
function sbUrl(){ return (process.env.SUPABASE_URL || GC_SB_DEFAULT_URL).replace(/\/$/, ''); }
function svcKey(){ return process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || ''; }
function H(extra){ const k = svcKey(); return Object.assign({ apikey: k, Authorization: 'Bearer ' + k, 'Content-Type': 'application/json' }, extra || {}); }
function hdr(event, name){ const h = (event && event.headers) || {}; const k = Object.keys(h).find(function(x){ return x.toLowerCase() === name; }); return k ? String(h[k] == null ? '' : h[k]) : ''; }
function base(){ const v = s(process.env.SHARE_BASE_URL).replace(/\/$/, ''); return /^https:\/\//.test(v) ? v : 'https://crm.grayco-cs.com'; }
function cors(event){
  const allowed = (process.env.SITE_ORIGIN || GC_DEFAULT_ORIGINS).split(',').map(function(x){ return x.trim().replace(/\/$/, ''); }).filter(Boolean);
  const origin = hdr(event, 'origin').replace(/\/$/, '');
  return { 'Access-Control-Allow-Origin': allowed.indexOf(origin) > -1 ? origin : allowed[0], 'Vary': 'Origin', 'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
}
function J(code, headers, obj){ return { statusCode: code, headers: headers, body: JSON.stringify(obj) }; }
const PAGE_HEADERS = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow, noarchive', 'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "default-src 'none'; img-src https: data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" };

/* ── rate limit per address (per warm instance) ── */
const hits = new Map();
function ipOf(event){ return s(hdr(event, 'x-nf-client-connection-ip') || hdr(event, 'x-forwarded-for').split(',')[0] || 'unknown'); }
function limited(ip){ const now = Date.now(); let h = hits.get(ip); if (!h || now - h.start > 600e3) { h = { start: now, req: 0, bad: 0 }; hits.set(ip, h); } h.req++; if (hits.size > 5000) hits.delete(hits.keys().next().value); return h.req > 300 || h.bad >= 12; }
function noteBad(ip){ const h = hits.get(ip); if (h) h.bad++; }

/* ── gc_kv (a big list may be in pieces: <key>__manifest + <key>__chunkN) ── */
async function kvRead(keys){
  const want = []; keys.forEach(function(k){ want.push(k, k + '__manifest'); });
  const r = await fetch(sbUrl() + '/rest/v1/gc_kv?select=key,value,updated_at&key=in.(' + want.map(function(k){ return '"' + k + '"'; }).join(',') + ')', { headers: H() });
  if (!r.ok) throw new Error('gc_kv read ' + r.status);
  const rows = await r.json(), by = {};
  (Array.isArray(rows) ? rows : []).forEach(function(x){ if (x && x.key) by[x.key] = x; });
  const out = {};
  for (const k of keys) {
    let val = by[k] ? by[k].value : null;
    const man = by[k + '__manifest']; let mv = man && man.value; if (typeof mv === 'string') { try { mv = JSON.parse(mv); } catch (e) { mv = null; } }
    if (mv && mv.chunked && mv.count > 0 && (!by[k] || s(man.updated_at) >= s(by[k].updated_at))) {
      const names = []; for (let i = 0; i < Math.min(mv.count, 60); i++) names.push('"' + k + '__chunk' + i + '"');
      const rr = await fetch(sbUrl() + '/rest/v1/gc_kv?select=key,value&key=in.(' + names.join(',') + ')', { headers: H() });
      if (rr.ok) { const parts = await rr.json(), b2 = {}; (Array.isArray(parts) ? parts : []).forEach(function(x){ b2[x.key] = x.value; }); let all = []; for (let i = 0; i < mv.count; i++) all = all.concat(arr(b2[k + '__chunk' + i])); if (all.length) val = all; }
    }
    out[k] = typeof val === 'string' ? (function(){ try { return JSON.parse(val); } catch (e) { return val; } })() : val;
  }
  return out;
}
async function kvPut(key, value){
  const r = await fetch(sbUrl() + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: H({ Prefer: 'resolution=merge-duplicates,return=minimal' }), body: JSON.stringify({ key: key, value: value, updated_at: new Date().toISOString() }) });
  if (!r.ok) throw new Error('gc_kv write ' + r.status);
}
async function shares(){ return arr((await kvRead([PS.KEY]))[PS.KEY]); }
function liveProject(data, pid){
  const del = Array.isArray(data.gc_deleted_projects) ? data.gc_deleted_projects.map(String) : [];
  if (del.indexOf(String(pid)) >= 0) return null;
  const p = arr(data.projects).find(function(x){ return s(x.id) === String(pid); });
  if (!p || p.deleted === true) return null;
  return p;
}
function SPH(){ return require('./sub-photos.js')._core; }

/* ── the link's content: only what was picked, through the sub view's rules again ── */
async function content(rec){
  const data = await kvRead(['projects', 'gc_photos', 'gc_deleted_projects']);
  const p = liveProject(data, rec.jobId); if (!p) return null;
  const want = {}; (rec.photoIds || []).forEach(function(id, i){ want[s(id)] = i + 1; });
  const recs = arr(data.gc_photos), byId = {}; recs.forEach(function(r){ byId[s(r.id)] = r; });
  let list = [];
  try { list = await SPH().jobPhotos(data, p, 'sub', null); } catch (e) { list = []; }
  const photos = list.filter(function(x){ if (!want[s(x.id)]) return false; const r = byId[s(x.id)]; return /^cc_/.test(s(x.id)) || PS.photoOk(r, p.id); })
    .sort(function(a, b){ return want[s(a.id)] - want[s(b.id)]; })
    .map(function(x){ return { t: x.t, f: x.f, at: s(x.at), tag: s(x.tag) }; });
  const notes = (rec.notes || []).map(function(n){ const t = PS.safeNote(n && n.text, p); return t ? { label: s(n.label).replace(/[^\w ()'-]/g, '').slice(0, 40), text: t } : null; }).filter(Boolean);
  return { job: { title: PS.title(p), place: PS.place(p) }, photos: photos, notes: notes, expiresAt: s(rec.expiresAt).slice(0, 10) };
}

function page(c){
  const ph = c.photos.map(function(x){ return '<a class="t" href="' + esc(x.f) + '" target="_blank" rel="noopener noreferrer"><img src="' + esc(x.t) + '" alt="Job photo' + (x.tag ? ' — ' + esc(x.tag) : '') + '" loading="lazy">' + (x.tag || x.at ? '<span>' + esc([x.tag, x.at].filter(Boolean).join(' · ')) + '</span>' : '') + '</a>'; }).join('');
  const nt = c.notes.map(function(n){ return '<div class="n">' + (n.label ? '<b>' + esc(n.label) + '</b>' : '') + '<p>' + esc(n.text).replace(/\n/g, '<br>') + '</p></div>'; }).join('');
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">'
    + '<title>Job photos — GrayCo</title><style>'
    + ':root{--bg:#F6F7F9;--card:#fff;--ink:#1F2937;--mut:#4B5563;--line:#E5E7EB;--gold:#D4A017}*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif}'
    + '.w{max-width:960px;margin:0 auto;padding:16px}.hd{display:flex;align-items:center;gap:10px;border-bottom:3px solid var(--gold);padding-bottom:10px;margin-bottom:14px}.hd .b{font-weight:800;letter-spacing:.02em}'
    + 'h1{font-size:20px;margin:0 0 2px}.pl{color:var(--mut);font-size:14px;margin:0 0 14px}.g{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}'
    + '.t{display:block;position:relative;border-radius:10px;overflow:hidden;background:#E5E7EB;aspect-ratio:1/1}.t img{width:100%;height:100%;object-fit:cover;display:block}'
    + '.t span{position:absolute;left:6px;bottom:6px;background:rgba(17,24,39,.72);color:#fff;font-size:11px;padding:2px 6px;border-radius:6px}'
    + '.n{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:12px 14px;margin:0 0 10px}.n b{display:block;font-size:13px;color:var(--mut);margin-bottom:4px}.n p{margin:0;white-space:normal;overflow-wrap:anywhere}'
    + 'h2{font-size:16px;margin:18px 0 8px}.ft{color:var(--mut);font-size:12px;margin-top:22px}@media(max-width:480px){.g{grid-template-columns:repeat(2,minmax(0,1fr))}}'
    + '</style></head><body><div class="w" data-ps-page="1"><div class="hd"><span class="b">GrayCo</span><span style="color:var(--mut)">Job photos</span></div>'
    + '<h1>' + esc(c.job.title) + '</h1>' + (c.job.place ? '<p class="pl">📍 ' + esc(c.job.place) + '</p>' : '')
    + (nt ? '<h2>Notes</h2>' + nt : '')
    + '<h2>Photos (' + c.photos.length + ')</h2>' + (ph ? '<div class="g">' + ph + '</div>' : '<p class="pl">No photos on this link.</p>')
    + '<p class="ft">View only. This link runs out on ' + esc(c.expiresAt) + '. Questions? Call GrayCo ' + OFFICE_PHONE + '.</p></div></body></html>';
}
function deadPage(){
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Link not active — GrayCo</title>'
    + '<style>body{margin:0;background:#F6F7F9;color:#1F2937;font:16px/1.5 -apple-system,Segoe UI,Roboto,Arial,sans-serif}.w{max-width:520px;margin:12vh auto;padding:24px;background:#fff;border:1px solid #E5E7EB;border-radius:14px}</style>'
    + '</head><body><div class="w" data-ps-dead="1"><b>This link is not active.</b><p>It was turned off or it ran out. Call GrayCo ' + OFFICE_PHONE + ' for a new one.</p></div></body></html>';
}

/* ── staff ── */
async function staffWho(event){
  const who = await require('./_lib/access.js').staff(event);
  if (!who.ok) return who;
  const ok = who.admin || who.office || STAFF_PRESETS.indexOf(s(who.preset)) > -1 || STAFF_PRESETS.indexOf(s(who.position && who.position.preset)) > -1;
  if (!ok) return { ok: false, statusCode: 403, error: 'Sharing job photos is for PMs, APMs, the office and admins.' };
  return who;
}
async function staffAct(event, headers, b){
  const who = await staffWho(event);
  if (!who.ok) return J(who.statusCode || 403, headers, { ok: false, error: who.error });
  const action = s(b.action), by = s(who.name) || s(who.email);
  if (action === 'list') {
    const pid = s(b.jobId); if (!PS.okId(pid)) return J(400, headers, { ok: false, error: 'Which job?' });
    const now = Date.now();
    return J(200, headers, { ok: true, links: (await shares()).filter(function(r){ return s(r.jobId) === pid; }).map(function(r){ return PS.view(r, now); }).sort(function(a, b){ return a.createdAt < b.createdAt ? 1 : -1; }) });
  }
  if (action === 'off') {
    const id = s(b.id); if (!/^PS[A-Za-z0-9]{4,40}$/.test(id)) return J(400, headers, { ok: false, error: 'Which link?' });
    const L = await shares(), i = L.findIndex(function(r){ return s(r.id) === id; });
    if (i < 0) return J(404, headers, { ok: false, error: 'That link is not on file.' });
    if (!s(L[i].offAt)) { L[i] = Object.assign({}, L[i], { offAt: new Date().toISOString(), offBy: by }); await kvPut(PS.KEY, L); }
    return J(200, headers, { ok: true, link: PS.view(L[i]) });
  }
  if (action !== 'notes' && action !== 'create') return J(400, headers, { ok: false, error: 'Bad request' });
  const pid = s(b.jobId); if (!PS.okId(pid)) return J(400, headers, { ok: false, error: 'Which job?' });
  const data = await kvRead(['projects', 'gc_photos', 'gc_deleted_projects']);
  const p = liveProject(data, pid); if (!p) return J(404, headers, { ok: false, error: 'That job is not on file.' });
  const recs = arr(data.gc_photos), byId = {}; recs.forEach(function(r){ byId[s(r.id)] = r; });
  const ids = Array.from(new Set((Array.isArray(b.photoIds) ? b.photoIds : []).map(s).filter(PS.okId))).slice(0, PS.MAX_PHOTOS);
  const photoIds = ids.filter(function(id){ return /^cc_\d{1,20}$/.test(id) || PS.photoOk(byId[id], pid); });
  const cands = PS.notes(p, recs, photoIds);
  if (action === 'notes') return J(200, headers, { ok: true, notes: cands, photos: photoIds.length, skipped: ids.length - photoIds.length });
  if (!photoIds.length) return J(400, headers, { ok: false, error: 'Pick at least one photo that can be shared.' });
  const picked = [], refused = [];
  (Array.isArray(b.notes) ? b.notes : []).slice(0, PS.MAX_NOTES).forEach(function(n){
    const id = s(n && n.id);
    if (id === 'custom') { const t = PS.safeNote(n.text, p); if (t) picked.push({ id: 'custom', label: 'Note', text: t }); else if (s(n.text)) refused.push('custom'); return; }
    const c = cands.find(function(x){ return x.id === id; });   /* the server's own copy of the note, never the text the page sent */
    if (c && c.ok) picked.push({ id: c.id, label: c.label, text: c.text }); else if (id) refused.push(id);
  });
  const days = Math.max(1, Math.min(PS.MAX_DAYS, parseInt(b.days, 10) || PS.DAYS));
  const tok = PS.token(), now = new Date();
  const rec = { id: 'PS' + now.getTime().toString(36) + require('crypto').randomBytes(3).toString('hex'), h: PS.hash(tok), jobId: pid, photoIds: photoIds, notes: picked,
    createdAt: now.toISOString(), createdBy: by, createdByEmail: s(who.email), expiresAt: new Date(now.getTime() + days * 864e5).toISOString(), offAt: '', offBy: '' };
  const L = await shares(); L.push(rec); await kvPut(PS.KEY, L);
  return J(200, headers, { ok: true, id: rec.id, url: base() + '/ps/' + tok, expiresAt: rec.expiresAt, photos: photoIds.length, notes: picked.length, refused: refused, skipped: ids.length - photoIds.length });
}

exports.handler = async function(event){
  event = event || {};
  const t0 = Date.now(), headers = cors(event), m = s(event.httpMethod).toUpperCase();
  if (m === 'OPTIONS') return { statusCode: 204, headers: headers, body: '' };
  const q = event.queryStringParameters || {};
  if (m === 'GET') {
    const json = s(q.f) === 'json';
    const dead = async function(){ const w = MIN_FAIL_MS + Math.floor(Math.random() * 60) - (Date.now() - t0); if (w > 0) await sleep(w); return json ? J(404, headers, { ok: false, error: 'This link is not active.' }) : { statusCode: 404, headers: PAGE_HEADERS, body: deadPage() }; };
    let tok = s(q.t); if (!tok) { const mm = /\/ps\/([^/?#]+)/.exec(s(event.path || event.rawUrl)); if (mm) tok = decodeURIComponent(mm[1]); }
    const ip = ipOf(event);
    if (limited(ip)) { await sleep(MIN_FAIL_MS); return { statusCode: 429, headers: PAGE_HEADERS, body: deadPage() }; }
    if (!PS.TOKEN_RE.test(tok) || !svcKey()) { noteBad(ip); return dead(); }
    let c = null;
    try {
      const h = PS.hash(tok), rec = (await shares()).find(function(r){ return s(r.h) === h; });
      if (!rec || !PS.live(rec)) { noteBad(ip); return dead(); }
      c = await content(rec);
    } catch (e) { return { statusCode: 503, headers: PAGE_HEADERS, body: deadPage().replace('This link is not active.', 'We could not load this just now. Try again in a minute.') }; }
    if (!c) return dead();
    return json ? J(200, headers, Object.assign({ ok: true }, c)) : { statusCode: 200, headers: PAGE_HEADERS, body: page(c) };
  }
  if (m !== 'POST') return J(405, headers, { ok: false, error: 'GET or POST only' });
  let b = {}; try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, headers, { ok: false, error: 'Bad request' }); }
  try { return await staffAct(event, headers, b); }
  catch (e) { return J(503, headers, { ok: false, error: 'Could not do that just now — try again in a minute.' }); }
};
exports._core = { content: content, page: page, PS: PS, _reset: function(){ hits.clear(); } };
/* patch MAILGUARD: 🛡 the public-endpoint guard — blocked IPs, size / honeypot / disposable checks, per-IP limits (_lib/pubguard.js) */
exports.handler = require('./_lib/pubguard.js').wrap('photo-share', exports.handler, { preset: 'open' });
