// netlify/functions/portalwatch.js — patch PORTALWATCH (owner 12/15: "Watch all subs entering it the next month and if anything fails for
// them notify crm and fix right away it's public it has to work").
//   The bid site / portal page (bids.grayco-cs.com = subportal/index.html, portal.grayco-cs.com = portal.html) loads /portalwatch.js. It sends
//   a small report ONLY when something failed for the person in front of it: a page error, the page that never drew, a failed call to our
//   functions, a sign-in / sign-up / password reset that failed, a plan file that did not open, a Drive plan link that asks for access.
//
//   POST (text/plain JSON; navigator.sendBeacon, or fetch keepalive with the person's sign-in token)
//        { v: 1, app: 'bids'|'portal', dev, kind, where, status, msg, build, path, job, t, on }  → stored, grouped, maybe a notice
//   POST { v: 1, app, dev, op: 'drive', type, id }   → a Drive link was tapped: checked from here (anyone with the link may open it?) — a
//        private file is stored as a 'drive' failure. Each file is checked at most once every 6 hours.
//   GET  ?op=list  (Owner / admin, by role)          → the last 30 days, grouped (🌐 Portal health in ⚙ Admin settings)
//   POST { op: 'fixed', sig } (Owner / admin)        → the group is marked ✓ Fixed (kept: archive, never purge)
//
// Storage (server key only; gc_kv is staff-only — a sub never reads it): gc_kv "gc_pw_g_<sig>" — one row per failure kind + where + build:
//   { sig, app, kind, where, build, status: [..], count, first, last, devs: [{ d: hash, at }], subs: [{ c: company, at }], ua: { 'iPhone Safari': n },
//     msgs: [..3], job: { id, title }, ref, resolved?: { at, by }, arch: [ earlier fixed rounds ] }
//   gc_kv "gc_pw_state" — { day, n, dev: { hash: n }, newG, notes: { 'app|kind|where': { newAt, multiAt } }, drive: { id: { at, open } } }.
//   Who: ONLY from a real sign-in token checked with Supabase (an e-mail in the body is never read); only the COMPANY name is kept
//   (sp_rows users → company), never the e-mail. Devices are a one-way hash.
// Guards (as bootwatch.js): 4 KB at most; known fields only, each typed and clipped; anything shaped like a password / token / key / e-mail /
//   phone / amount is removed; a browser call must come from our sites; 6 reports a device per 30 s (warm instance), 40 a device a day,
//   1500 a day in all, 150 new groups a day.
// The notice (🔔 For you in the CRM, to whom ⚙ 🔔 Who gets alerts → "Portal / bid site errors" names — Owner 1 by default; phone push): a failure seen for the FIRST time in 24 h (for that
//   kind + where) when it is a hard one (5xx, the page did not open, a plan file, a Drive link, a sign-in the server failed), or any failure
//   that ≥ 2 different devices hit in 24 h — each once a day. Quiet hours (_lib/staffquiet.js): employees from 6 PM, everyone until 7 AM
//   (a held push goes in the 7 AM bundle); "the portal is down" (the page did not open / sign-in failed for ≥ 2 devices) reaches the Owners
//   in the Owners' hours (until 9 PM). Never a text; never a sub or a customer.
//   patch WATCHQUIET (owner 12/21): the push is OFF by default (PORTALWATCH_PUSH=1 turns it on) — the chat reads GET ?digest=1 instead.
// Ends by itself: active through PORTALWATCH_UNTIL (YYYY-MM-DD, Central), default 2027-01-15; after that nothing is stored and the page is
//   told to stop sending (the list and ✓ Fixed keep working). PORTALWATCH_OFF=1 stops it at once.
// Env: SUPABASE_URL, SUPABASE_SERVICE_KEY (already set). Tests: tools/tests/test_PORTALWATCH_fn.mjs
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode (staff pushes only; tagged staff by staffpush) */
const crypto = require('crypto');
const GC_SB_DEFAULT_URL = 'https://ieeonhpfahmwwecizdut.supabase.co';
/* the PUBLIC anon key (it is already in index.html — not a secret): only used to check a sign-in token */
const GC_SB_DEFAULT_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImllZW9uaHBmYWhtd3dlY2l6ZHV0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzMyNTU2MDgsImV4cCI6MjA4ODgzMTYwOH0.imxBPB0xD4LKy40smBWSUq27iwpCy6fEOMtVx8Cu8ls';
const DEFAULT_UNTIL = '2027-01-15';
const MAX_BYTES = 4096, DEV_BURST = 6, DEV_WIN = 30e3, DEV_DAY = 40, ALL_DAY = 1500, NEW_G_DAY = 150, DAY_MS = 864e5, KEEP_DAYS = 30, DRIVE_MS = 6 * 3600e3;
const PRE = 'gc_pw_g_', STATE = 'gc_pw_state';
const KINDS = ['js', 'boot', 'call', 'signin', 'signin-denied', 'plan-file', 'drive'];
const KIND_LABEL = { js: 'Page error', boot: 'Page did not open', call: 'Failed call', signin: 'Sign-in failed', 'signin-denied': 'Wrong password / e-mail', 'plan-file': 'Plan file did not open', drive: 'Drive link asks for access' };

function s(v){ return v == null ? '' : String(v); }
function low(v){ return s(v).trim().toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function clip(v, n){ v = s(v).replace(/\s+/g, ' ').trim(); return v.length > n ? v.slice(0, Math.max(0, n - 1)) + '…' : v; }
function hash(t){ return crypto.createHash('sha256').update(s(t)).digest('hex'); }
function hdr(event, name){ const h = (event && event.headers) || {}; const k = Object.keys(h).find(x => x.toLowerCase() === name); return k ? s(h[k]) : ''; }
function sbUrl(){ return s(process.env.SUPABASE_URL || GC_SB_DEFAULT_URL).replace(/\/$/, ''); }
function svcKey(){ return s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY); }
function H(extra){ const k = svcKey(); return Object.assign({ apikey: k, Authorization: 'Bearer ' + k, 'Content-Type': 'application/json' }, extra || {}); }
function site(){ return s(process.env.CRM_URL || 'https://crm.grayco-cs.com').replace(/\/$/, ''); }
function centralDay(ms){ try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms)); } catch (e) { return new Date(ms - 6 * 3600e3).toISOString().slice(0, 10); } }
function until(){ const v = s(process.env.PORTALWATCH_UNTIL).trim(); return /^\d{4}-\d\d-\d\d$/.test(v) ? v : DEFAULT_UNTIL; }
function active(ms){ if (s(process.env.PORTALWATCH_OFF).trim() === '1') return false; return centralDay(ms) <= until(); }

/* ── where a call may come from: our CRM, the bid site, the portal (and deploy previews) ── */
const ORIGINS = ['https://graycocrm1.netlify.app', 'https://crm.grayco-cs.com', 'https://bids.grayco-cs.com', 'https://portal.grayco-cs.com'];
function originOk(event){
  const o = hdr(event, 'origin').replace(/\/$/, '');
  if (!o || o === 'null') return true;   /* sendBeacon from some browsers / a tool: allowed (the body is checked like any other) */
  if (ORIGINS.indexOf(o) > -1) return true;
  if (/^https:\/\/([a-z0-9-]+\.)*grayco-cs\.com$/i.test(o)) return true;
  if (/^https:\/\/[a-z0-9-]+--graycocrm1\.netlify\.app$/i.test(o)) return true;
  for (const k of ['URL', 'DEPLOY_URL', 'DEPLOY_PRIME_URL']) { const u = s(process.env[k]).replace(/\/$/, ''); if (u && u === o) return true; }
  return false;
}
function cors(event){
  const o = hdr(event, 'origin').replace(/\/$/, '');
  return { 'Access-Control-Allow-Origin': o && o !== 'null' && originOk(event) ? o : ORIGINS[1], Vary: 'Origin', 'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
}

/* ── cleaning: nothing that looks like a secret, a person or money ── */
function scrub(t, n){
  return s(t)
    .replace(/eyJ[\w-]{6,}\.[\w-]{6,}\.[\w-]*/g, '[removed]')
    .replace(/\bbearer\s+\S+/gi, 'bearer [removed]')
    .replace(/\b(token|apikey|api_key|access_token|refresh_token|password|passwd|pwd|pw|secret|code|sig|signature)\s*[:=]\s*\S+/gi, '$1=[removed]')
    .replace(/(https?:\/\/[^\s?#'"]+)[?#][^\s'"]*/g, '$1')                       /* a URL's query / hash (signed links carry their token there) */
    .replace(/[^\s@"'<>]+@[^\s@"'<>]+\.[a-z]{2,}/gi, '@')                          /* an e-mail address */
    .replace(/\$\s?\d[\d,]*(?:\.\d+)?/g, '$[n]')
    .replace(/\+?\d[\d ().-]{6,}\d/g, '[n]')                                        /* a phone number / long number */
    .replace(/[A-Za-z0-9+/_-]{32,}={0,2}/g, '[removed]')                            /* a long key-shaped string */
    .replace(/[\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n || 160);
}
function cleanWhere(v){ const w = s(v).replace(/[?#].*$/, '').replace(/[^A-Za-z0-9_.:\/-]/g, '').slice(0, 80); return w || 'page'; }
function cleanId(v){ v = s(v); return /^[A-Za-z0-9_-]{4,64}$/.test(v) ? v : ''; }
function uaLabel(ua){
  ua = s(ua);
  const dev = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Macintosh|Mac OS X/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /CrOS/.test(ua) ? 'Chromebook' : /Linux/.test(ua) ? 'Linux' : 'Other';
  const br = /SamsungBrowser/.test(ua) ? 'Samsung' : /Edg\//.test(ua) ? 'Edge' : /CriOS/.test(ua) ? 'Chrome' : /FxiOS|Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Other';
  return dev + ' ' + br;
}
/* the report, as kept — or null */
function cleanReport(b){
  if (!b || typeof b !== 'object' || Array.isArray(b)) return null;
  const kind = s(b.kind); if (KINDS.indexOf(kind) < 0) return null;
  const dev = s(b.dev); if (!/^[A-Za-z0-9_-]{6,40}$/.test(dev)) return null;
  const st = parseInt(b.status, 10);
  return {
    app: s(b.app) === 'portal' ? 'portal' : 'bids', dev, kind, where: cleanWhere(b.where), status: isFinite(st) ? Math.max(0, Math.min(999, st)) : 0,
    msg: scrub(b.msg, 160), build: s(b.build).replace(/[^\w.-]/g, '').slice(0, 40), path: cleanWhere(b.path).slice(0, 60), job: cleanId(b.job),
    on: b.on === false ? false : true
  };
}
function sigOf(r){ return hash([r.app, r.kind, r.where, r.build].join('|')).slice(0, 16); }
function noteKey(r){ return [r.app, r.kind, r.where].join('|'); }
/* patch PWQUIET (owner 12/21: "This cannot keep happening … don't let this happen again"): kept in the list, never an alert —
   the background "stay signed in" backup (staykeep: the person sees nothing, the next try works), the browser's detail-free
   "Script error." (another site's script) and the Android in-app browser bridge ("Error invoking postMessage: Java object is gone") */
function quiet(r){
  if (/^staykeep(:|$)/.test(s(r && r.where))) return true;
  if (r && r.kind === 'js' && (/^\s*(uncaught\s+)?script error\.?\s*$/i.test(s(r.msg)) || /error invoking postmessage: java object|java bridge|java object is gone/i.test(s(r.msg)))) return true;
  return false;
}
/* a hard failure: told the first time it is seen in 24 h (the rest only when ≥ 2 devices hit it) */
function hard(r){
  if (r.kind === 'signin-denied') return false;
  if (r.kind === 'boot' || r.kind === 'drive') return true;
  if (r.kind === 'plan-file') return r.status !== 0;
  if (r.kind === 'signin' || r.kind === 'call') return r.status >= 500;
  return false;
}
function devs24(g, now){ return arr(g.devs).filter(x => x && now - Date.parse(s(x.at)) < DAY_MS).length; }
function urgent(r, n){ return (r.kind === 'boot' || r.kind === 'signin') && n >= 2; }

/* ── the plain words ── */
function plural(n, one, many){ return n + ' ' + (n === 1 ? one : many); }
function summary(g, now){
  const n = Math.max(1, devs24(g, now) || arr(g.devs).length), who = g.app === 'portal' ? plural(n, 'person', 'people') : plural(n, 'sub', 'subs');
  const st = arr(g.status).length ? arr(g.status)[arr(g.status).length - 1] : 0, code = st ? st : 'no answer';
  const job = g.job && g.job.title ? ' on job “' + clip(g.job.title, 60) + '”' : '';
  const site = g.app === 'portal' ? 'the portal' : 'the bid site';
  const act = s(g.where).replace(/^[a-z-]+:/, '');
  let t;
  if (g.kind === 'plan-file') t = who + ' couldn’t open plans' + job + ' — ' + code + ' on the plan file';
  else if (g.kind === 'drive') t = who + ' tapped a Google Drive plan link that asks for access (“Request access”) — the file is not shared' + job;
  else if (g.kind === 'boot') t = site + ' did not open for ' + who + ' (' + (/^asset/.test(g.where) ? 'a page file did not load' : 'blank page') + ')';
  else if (g.kind === 'signin') t = who + ' couldn’t ' + (/signup|register/.test(g.where) ? 'sign up' : /recover|reset/.test(g.where) ? 'reset the password' : 'sign in') + ' — ' + code;
  else if (g.kind === 'signin-denied') t = who + ' typed a wrong e-mail / password';
  else if (g.kind === 'js') t = 'a page error on ' + site + ' for ' + who + (arr(g.msgs)[0] ? ': ' + clip(arr(g.msgs)[0], 80) : '');
  else t = who + ' got an error from ' + site + (act ? ' (' + clip(act, 30) + ')' : '') + job + ' — ' + code;
  const subs = arr(g.subs).map(x => s(x && x.c)).filter(Boolean).slice(0, 3);
  return t + (subs.length ? ' · ' + subs.join(', ') : '');
}

/* ── storage (server key) ── */
async function kvRead(key){
  const r = await D.fetch(sbUrl() + '/rest/v1/gc_kv?select=value,updated_at&key=eq.' + encodeURIComponent(key), { headers: H() });
  if (!r || !r.ok) throw new Error('gc_kv read ' + (r && r.status));
  const rows = await r.json(); const row = Array.isArray(rows) && rows[0];
  return { value: row ? obj(row.value) : null, at: row ? s(row.updated_at) : '', exists: !!row };
}
/* read → change → write only if nobody wrote in between (updated_at); change returns undefined = nothing to write */
async function kvCas(key, change){
  for (let i = 0; i < 4; i++) {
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
async function kvList(prefix, sinceIso){
  const r = await D.fetch(sbUrl() + '/rest/v1/gc_kv?select=key,value,updated_at&key=like.' + encodeURIComponent(prefix) + '*' + (sinceIso ? '&updated_at=gte.' + encodeURIComponent(sinceIso) : '') + '&order=updated_at.desc&limit=500', { headers: H() });
  if (!r || !r.ok) throw new Error('gc_kv list ' + (r && r.status));
  const rows = await r.json(); return arr(rows).map(x => obj(x && x.value)).filter(x => x.sig);
}

/* ── who: only a real sign-in token, checked with Supabase; only the company is kept ── */
async function signedEmail(event){
  const m = /^Bearer\s+(\S+)$/i.exec(hdr(event, 'authorization').trim());
  if (!m) return '';
  try {
    const r = await D.fetch(sbUrl() + '/auth/v1/user', { headers: { apikey: process.env.SUPABASE_ANON_KEY || GC_SB_DEFAULT_ANON, Authorization: 'Bearer ' + m[1] } });
    if (!r || !r.ok) return '';
    const u = await r.json(); return low(u && u.email).slice(0, 120);
  } catch (e) { return ''; }
}
async function companyOf(email){
  if (!email) return '';
  if (/@(in\.)?grayco-cs\.com$/.test(email)) return 'GrayCo staff';
  try {
    const r = await D.fetch(sbUrl() + '/rest/v1/sp_rows?select=data&collection=eq.users&email=eq.' + encodeURIComponent(email) + '&limit=1', { headers: H() });
    if (!r || !r.ok) return '';
    const rows = await r.json(); const d = obj(rows && rows[0] && rows[0].data);
    return clip(scrub(d.company || d.companyName, 80), 60) || 'a signed-in account';
  } catch (e) { return ''; }
}
async function jobTitle(id){
  if (!id) return '';
  try {
    const r = await D.fetch(sbUrl() + '/rest/v1/sp_rows?select=data&key=eq.' + encodeURIComponent('jobs/' + id) + '&limit=1', { headers: H() });
    if (!r || !r.ok) return '';
    const rows = await r.json(); const d = obj(rows && rows[0] && rows[0].data);
    return clip(scrub(d.title || d.name, 100), 80);
  } catch (e) { return ''; }
}

/* ── dependencies (tests swap these) ── */
const D = {
  now: () => Date.now(),
  fetch: (u, o) => globalThis.fetch(u, o),
  signedEmail, companyOf, jobTitle,
  staffAuth: event => require('./bid-inbox.js')._test.staffAuth(event),
  /* who hears: ⚙ Settings → 🔔 Who gets alerts → "Portal / bid site errors" (patch PWROUTE, owner 12/16: "just send them to me only";
     Owner 1 by default — by role slot, never a name) → [{ e, id, n }]; "In the CRM only" → nobody */
  recipients: async () => {
    const rt = await require('./_lib/route.js').routeNow('portal_problem', {});
    const want = arr(rt && rt.to).map(low).filter(Boolean);
    if (!want.length) return [];
    let ix = null; try { ix = await require('./_lib/jobassign.js').index(); } catch (e) { ix = null; }
    return want.map(e => ({ e, id: ix && ix.uid ? s(ix.uid[e]) : '', n: ix && ix.byEmail && ix.byEmail[e] ? s(ix.byEmail[e].name) : 'GrayCo' }));
  },
  post: async msg => { const core = require('./portal.js')._core; const has = l => l.some(m => m && s(m.id) === msg.id); const r = await core.kvListUpdate('gc_job_messages', l => has(l) ? null : { list: l.concat([msg]), check: has }); return !!(r && r.ok); },
  quiet: () => require('./_lib/staffquiet.js'),
  push: (to, payload) => require('./_lib/staffpush.js').send(to, payload, { noQuiet: true }),
  driveProbe: async (type, id) => {
    const url = type === 'folder' ? 'https://drive.google.com/drive/folders/' + id
      : /^(document|spreadsheets|presentation)$/.test(type) ? 'https://docs.google.com/' + type + '/d/' + id + '/edit' : 'https://drive.google.com/file/d/' + id + '/view';
    let r = null; try { r = await D.fetch(url, { method: 'GET', redirect: 'manual', headers: { 'User-Agent': 'Mozilla/5.0 (link check)' } }); } catch (e) { return { open: null }; }
    const loc = r && r.headers && r.headers.get ? s(r.headers.get('location')) : '';
    if (r && r.status >= 300 && r.status < 400) return { open: !/accounts\.google\.com|ServiceLogin|signin/i.test(loc), status: r.status };
    if (r && r.status === 200) return { open: true, status: 200 };
    if (r && (r.status === 401 || r.status === 403 || r.status === 404)) return { open: false, status: r.status };
    return { open: null, status: r ? r.status : 0 };
  }
};

/* ── the notice: 🔔 For you (admins + office) + a phone push by the quiet-hour rules ── */
async function notify(g, why, now){
  const out = { why, to: [] };
  let ppl = []; try { ppl = await D.recipients(); } catch (e) { ppl = []; }
  ppl = ppl.filter(p => p && /^[a-z0-9._%+-]+@(in\.)?grayco-cs\.com$/.test(low(p.e)));
  if (!ppl.length) return Object.assign(out, { none: true });
  const text = summary(g, now), n = devs24(g, now), urg = urgent(g, n), link = site() + '/#gc-adm-hub';
  const head = (urg ? '🚨 Portal down? ' : '🌐 Portal: ') + (why === 'multi' ? '' : 'new — ');
  const msg = { id: 'M_PW_' + hash(g.sig + '|' + why + '|' + centralDay(now)).slice(0, 14), pid: 'portalwatch', authorId: 'portalwatch', authorName: 'Portal watch',
    text: head + text + '. ⚙ Admin settings → 🌐 Portal health. ' + ppl.map(p => '@' + p.n).join(' '), tags: ppl.map(p => p.id || p.e), mentions: ppl.map(p => ({ id: p.id, e: p.e, n: p.n })),
    notify: ppl.map(p => ({ id: p.id, e: p.e, n: p.n, why: 'mention' })), at: new Date(now).toISOString(), source: 'portalwatch', link };
  out.to = ppl.map(p => p.e);
  out.urgent = urg;
  /* patch WATCHQUIET (owner 12/21: "I don't want these … alerts to my email or text. They should be made known and then fixed through
     this chat"): no phone push and nothing held for the 7 AM bundle. The problem stays in ⚙ Admin → 🌐 Portal health ;
     the chat reads the scrubbed GET portalwatch?digest=1. Netlify PORTALWATCH_PUSH=1 brings the push back. */
  /* patch QUIETCRM (owner 12/22: "i dont want error messages in my CRM"): no 🔔 message either */
  if (s(process.env.PORTALWATCH_PUSH).trim() !== '1') return Object.assign(out, { silent: true });
  try { out.notice = await D.post(msg); } catch (e) { out.notice = false; }
  /* the push: quiet hours by tier — an ordinary portal problem keeps the employees' hours (6 PM) for everyone; "portal down" reaches the
     Owners in the Owners' hours (9 PM). Held pushes go in the 7 AM bundle. */
  try {
    const SQ = D.quiet(); const set = await SQ.settings(); const ow = urg ? await SQ.owners() : {};
    const go = [], held = [];
    out.to.forEach(e => { const tier = urg ? SQ.tierOf(e, ow) : 'emp'; (SQ.quiet(now, set, tier) ? held : go).push(e); });
    const payload = { title: urg ? '🚨 Portal down?' : '🌐 Portal problem', body: clip(text, 220), url: link, tag: 'gc-portalwatch' };
    if (held.length) { await SQ.hold(held, { kind: 'push', title: payload.title + ' — ' + clip(text, 100), body: payload.body, url: link }); out.held = held; }
    if (go.length) { const r = await D.push(go, payload); out.pushed = go; out.push = r && { sent: r.sent, none: arr(r.none).length }; }
  } catch (e) { out.pushError = clip(e && e.message, 80); }
  return out;
}

const MEM = new Map();
/* patch WATCHQUIET: GET ?digest=1 — no sign-in, read-only, scrubbed (as fieldwatch?digest=1: 30 an hour per connection, cached 5 minutes).
   Per group: app, kind, where, status list, devices (all / 24 h), count, first / last, resolved flag, the scrubbed messages, the job id.
   Never a company / sub name, e-mail, phone, job title or the summary line (it names the sub and the job). */
const DIGEST_HOUR_MAX = 30, DIGEST_CACHE_MS = 5 * 60e3, DIG = new Map(); let DCACHE = null;
function digestView(g, now){
  return { sig: s(g.sig), app: g.app === 'portal' ? 'portal' : 'bids', kind: s(g.kind), label: KIND_LABEL[g.kind] || s(g.kind), where: cleanWhere(g.where), build: s(g.build).replace(/[^\w.-]/g, '').slice(0, 40),
    status: arr(g.status).map(x => +x || 0), count: +g.count || 0, devices: arr(g.devs).length, devices24: devs24(g, now), first: s(g.first), last: s(g.last),
    resolved: !!g.resolved, resolvedAt: g.resolved ? s(g.resolved.at) : '', msg: arr(g.msgs).map(m => scrub(m, 160)).filter(Boolean).join(' | ').slice(0, 400),
    job: g.job && cleanId(g.job.id) ? cleanId(g.job.id) : '', path: cleanWhere(g.path || '').slice(0, 60), offline: +g.offline || 0, rounds: arr(g.arch).length };
}
async function digest(event, headers, now){
  const plain = Object.assign({}, headers, { 'X-Robots-Tag': 'noindex, nofollow, noarchive', 'X-Content-Type-Options': 'nosniff' });
  const ip = (hdr(event, 'x-nf-client-connection-ip') || hdr(event, 'x-forwarded-for').split(',')[0] || hdr(event, 'client-ip') || '').trim().slice(0, 64) || 'unknown', k = hash('pwd|' + ip).slice(0, 16);
  const l = arr(DIG.get(k)).filter(t => now - t < 3600e3); DIG.set(k, l); if (DIG.size > 5000) DIG.clear();
  if (l.length >= DIGEST_HOUR_MAX) return J(plain, 429, { error: '30 an hour at most' });
  l.push(now);
  const cache = Object.assign({}, plain, { 'Cache-Control': 'public, max-age=300' });
  if (DCACHE && now - DCACHE.at < DIGEST_CACHE_MS) return { statusCode: 200, headers: cache, body: DCACHE.body };
  if (!svcKey()) return J(plain, 500, { ok: false, error: 'SUPABASE_SERVICE_KEY is not set on Netlify.' });
  const since = new Date(now - KEEP_DAYS * DAY_MS).toISOString();
  const groups = (await kvList(PRE, since)).filter(g => now - Date.parse(s(g.last)) <= KEEP_DAYS * DAY_MS || !g.resolved).map(g => digestView(g, now))
    .sort((x, y) => (x.resolved ? 1 : 0) - (y.resolved ? 1 : 0) || y.last.localeCompare(x.last));
  const body = JSON.stringify({ ok: true, at: new Date(now).toISOString(), active: active(now), until: until(), days: KEEP_DAYS, groups });
  DCACHE = { at: now, body };
  return { statusCode: 200, headers: cache, body };
}
function J(headers, code, body){ return { statusCode: code, headers, body: JSON.stringify(body) }; }

async function report(r, event, now){
  const today = centralDay(now), dh = hash('pw|' + r.dev).slice(0, 12);
  /* 1. the limits (in gc_pw_state: they hold across function instances) */
  let refused = '';
  const st1 = await kvCas(STATE, cur => {
    const v = obj(cur); if (v.day !== today) { v.day = today; v.n = 0; v.dev = {}; v.newG = 0; }
    v.dev = obj(v.dev);
    if ((+v.n || 0) >= ALL_DAY) { refused = 'Daily limit'; return undefined; }
    if ((+v.dev[dh] || 0) >= DEV_DAY) { refused = 'Daily limit for this device'; return undefined; }
    v.n = (+v.n || 0) + 1; v.dev[dh] = (+v.dev[dh] || 0) + 1; return v;
  });
  if (refused) return { code: 429, body: { error: refused } };
  if (!st1.ok) return { code: 502, body: { error: 'Could not save' } };
  /* 2. who (a real sign-in only) and the job's title */
  const email = await D.signedEmail(event);
  const company = email ? await D.companyOf(email) : '';
  const title = r.job ? await D.jobTitle(r.job) : '';
  const ua = uaLabel(hdr(event, 'user-agent')), sig = sigOf(r), at = new Date(now).toISOString();
  /* 3. the group */
  let isNewGroup = false, tooMany = false;
  const gw = await kvCas(PRE + sig, cur => {
    let g = cur && cur.sig ? cur : null;
    if (!g) { isNewGroup = true; g = { v: 1, sig, app: r.app, kind: r.kind, where: r.where, build: r.build, status: [], count: 0, first: at, last: at, devs: [], subs: [], ua: {}, msgs: [], arch: [] }; }
    if (g.resolved) {   /* it came back after ✓ Fixed: the fixed round is archived in the row (never purged), a new round starts */
      g.arch = arr(g.arch).concat([{ first: g.first, last: g.last, count: g.count, devs: arr(g.devs).length, subs: arr(g.subs).map(x => x.c), resolved: g.resolved }]).slice(-20);
      delete g.resolved; g.count = 0; g.first = at; g.devs = []; g.subs = []; g.ua = {}; g.msgs = []; g.status = [];
    }
    g.count = (+g.count || 0) + 1; g.last = at;
    if (arr(g.status).indexOf(r.status) < 0) g.status = arr(g.status).concat([r.status]).slice(-6);
    const ds = arr(g.devs).filter(x => x && x.d !== dh); ds.push({ d: dh, at }); g.devs = ds.slice(-50);
    if (company) { const ss = arr(g.subs).filter(x => x && x.c !== company); ss.push({ c: company, at }); g.subs = ss.slice(-20); }
    g.ua = obj(g.ua); g.ua[ua] = (+g.ua[ua] || 0) + 1;
    if (r.msg && arr(g.msgs).indexOf(r.msg) < 0) g.msgs = arr(g.msgs).concat([r.msg]).slice(-3);
    if (r.job && title) g.job = { id: r.job, title };
    if (r.ref) g.ref = r.ref;
    if (r.path) g.path = r.path;
    if (r.on === false) g.offline = (+g.offline || 0) + 1;
    return g;
  });
  if (!gw.ok) return { code: 502, body: { error: 'Could not save' } };
  const g = gw.value;
  if (isNewGroup) {   /* a cap on new groups a day (a flood of made-up "where"s) — counted after the write, refused next time */
    await kvCas(STATE, cur => { const v = obj(cur); v.newG = (+v.newG || 0) + 1; if (v.newG > NEW_G_DAY) tooMany = true; return v; }).catch(() => null);
  }
  /* 4. tell the CRM? (claimed in gc_pw_state first, so it goes once) */
  let why = '';
  if (r.kind !== 'signin-denied' && !tooMany && !quiet(r)) {   /* patch PWQUIET */
    const nk = noteKey(r), n = devs24(g, now);
    await kvCas(STATE, cur => {
      const v = obj(cur); v.notes = obj(v.notes); const nt = obj(v.notes[nk]);
      Object.keys(v.notes).forEach(k => { const x = obj(v.notes[k]); if (now - Math.max(Date.parse(s(x.newAt)) || 0, Date.parse(s(x.multiAt)) || 0) > 7 * DAY_MS) delete v.notes[k]; });
      const fresh = t => t && now - Date.parse(t) < DAY_MS;
      if (n >= 2 && !fresh(nt.multiAt)) { why = 'multi'; nt.multiAt = at; if (!fresh(nt.newAt)) nt.newAt = at; }
      else if (!fresh(nt.newAt) && hard(r)) { why = 'new'; nt.newAt = at; }
      else return undefined;
      v.notes[nk] = nt; return v;
    }).catch(() => { why = ''; });
  }
  let told = null;
  if (why) { try { told = await notify(g, why, now); } catch (e) { told = { error: clip(e && e.message, 80) }; } }
  return { code: 200, body: { ok: true, until: until(), told: told ? { why: told.why, n: arr(told.to).length } : undefined } };
}

async function driveCheck(b, event, now){
  const id = s(b.id), type = /^(file|folder|document|spreadsheets|presentation)$/.test(s(b.type)) ? s(b.type) : 'file';
  if (!/^[A-Za-z0-9_-]{10,100}$/.test(id)) return { code: 400, body: { error: 'Bad link' } };
  const key = hash('drive|' + id).slice(0, 16), mem = MEM.get('drive|' + key);
  if (mem && now - mem.at < DRIVE_MS) return { code: 200, body: { ok: true, open: mem.open, cached: true, until: until() } };
  let seen = null; try { seen = obj(obj((await kvRead(STATE)).value).drive)[key]; } catch (e) { seen = null; }
  if (seen && now - Date.parse(s(seen.at)) < DRIVE_MS) { MEM.set('drive|' + key, { at: Date.parse(s(seen.at)), open: seen.open }); return { code: 200, body: { ok: true, open: seen.open, cached: true, until: until() } }; }
  const p = await D.driveProbe(type, id);
  MEM.set('drive|' + key, { at: now, open: p.open });
  await kvCas(STATE, cur => { const v = obj(cur); v.drive = obj(v.drive); Object.keys(v.drive).forEach(k => { if (now - Date.parse(s(v.drive[k].at)) > DAY_MS) delete v.drive[k]; }); v.drive[key] = { at: new Date(now).toISOString(), open: p.open }; return v; }).catch(() => null);
  if (p.open === false) {
    const r = { app: s(b.app) === 'portal' ? 'portal' : 'bids', dev: s(b.dev), kind: 'drive', where: 'drive:' + type, status: +p.status || 0, msg: 'Google Drive asks for access', build: s(b.build).replace(/[^\w.-]/g, '').slice(0, 40), path: cleanWhere(b.path).slice(0, 60), job: cleanId(b.job), on: true, ref: type + ':' + id };
    const out = await report(r, event, now);
    return { code: out.code, body: Object.assign({}, out.body, { open: false }) };
  }
  return { code: 200, body: { ok: true, open: p.open, until: until() } };
}

/* ── the CRM's 🌐 Portal health (Owner / admin, by role) ── */
async function admin(event){
  const who = await D.staffAuth(event);
  if (!who || !who.ok) return { code: (who && who.code) || 401, body: { ok: false, error: (who && who.error) || 'Sign in to the GrayCo CRM first.' } };
  if (!who.admin && !/^owner$/i.test(s(who.role))) return { code: 403, body: { ok: false, error: 'Only an Owner or admin can see the portal health.' } };
  return { who };
}
function view(g, now){
  return { sig: g.sig, app: g.app, kind: g.kind, label: KIND_LABEL[g.kind] || g.kind, where: g.where, build: g.build, status: arr(g.status), count: +g.count || 0,
    devices: arr(g.devs).length, devices24: devs24(g, now), subs: arr(g.subs).map(x => x.c), ua: obj(g.ua), first: g.first, last: g.last, msgs: arr(g.msgs),
    job: g.job || null, ref: g.ref || '', path: g.path || '', offline: +g.offline || 0, resolved: g.resolved || null, arch: arr(g.arch), summary: summary(g, now) };
}

exports.handler = async function(event){
  event = event || {};
  const headers = cors(event);
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers, body: '' };
  const now = D.now();
  try {
    const q = event.queryStringParameters || {};
    if (event.httpMethod === 'GET') {
      if (q.ping === '1') return J(headers, 200, { ok: true, active: active(now), until: until() });
      if (s(q.digest) === '1') return await digest(event, headers, now);   /* patch WATCHQUIET */
      if (q.op !== 'list') return J(headers, 400, { ok: false, error: 'Unknown request.' });
      const a = await admin(event); if (!a.who) return J(headers, a.code, a.body);
      if (!svcKey()) return J(headers, 500, { ok: false, error: 'SUPABASE_SERVICE_KEY is not set on Netlify.' });
      const since = new Date(now - KEEP_DAYS * DAY_MS).toISOString();
      const groups = (await kvList(PRE, since)).filter(g => now - Date.parse(s(g.last)) <= KEEP_DAYS * DAY_MS || !g.resolved).map(g => view(g, now))
        .sort((x, y) => (x.resolved ? 1 : 0) - (y.resolved ? 1 : 0) || s(y.last).localeCompare(s(x.last)));
      return J(headers, 200, { ok: true, active: active(now), until: until(), days: KEEP_DAYS, groups });
    }
    if (event.httpMethod !== 'POST') return J(headers, 405, { error: 'POST only' });
    if (!originOk(event)) return J(headers, 403, { error: 'Not from our sites' });
    let raw = s(event.body);
    if (event.isBase64Encoded) { if (raw.length > MAX_BYTES * 1.4) return J(headers, 413, { error: 'Too big' }); try { raw = Buffer.from(raw, 'base64').toString('utf8'); } catch (e) { return J(headers, 400, { error: 'Bad body' }); } }
    if (Buffer.byteLength(raw, 'utf8') > MAX_BYTES) return J(headers, 413, { error: 'Too big (4 KB at most)' });
    let b; try { b = JSON.parse(raw); } catch (e) { return J(headers, 400, { error: 'Invalid JSON' }); }
    if (!b || typeof b !== 'object' || Array.isArray(b)) return J(headers, 400, { error: 'Invalid body' });
    if (b.op === 'fixed') {
      const a = await admin(event); if (!a.who) return J(headers, a.code, a.body);
      const sig = s(b.sig); if (!/^[0-9a-f]{16}$/.test(sig)) return J(headers, 400, { ok: false, error: 'Bad group' });
      let nk = '';
      const w = await kvCas(PRE + sig, cur => { if (!cur || !cur.sig) return undefined; if (cur.resolved) return undefined; nk = [cur.app, cur.kind, cur.where].join('|'); cur.resolved = { at: new Date(now).toISOString(), by: low(a.who.email) }; return cur; });
      if (!w.ok) return J(headers, 502, { ok: false, error: 'Could not save' });
      if (!w.value || !w.value.sig) return J(headers, 404, { ok: false, error: 'No such group' });
      /* a failure that comes back after the fix is "new" again */
      if (nk) await kvCas(STATE, cur => { const v = obj(cur); v.notes = obj(v.notes); if (!v.notes[nk]) return undefined; delete v.notes[nk]; return v; }).catch(() => null);
      return J(headers, 200, { ok: true, group: view(w.value, now) });
    }
    /* from the portal page */
    if (!active(now)) return J(headers, 200, { ok: false, off: true, until: until() });
    if (!svcKey()) return J(headers, 500, { error: 'SUPABASE_SERVICE_KEY is not set on Netlify.' });
    const dev = s(b.dev); if (!/^[A-Za-z0-9_-]{6,40}$/.test(dev)) return J(headers, 400, { error: 'Bad device id' });
    const m = arr(MEM.get(dev)).filter(t => now - t < DEV_WIN); if (m.length >= DEV_BURST) return J(headers, 429, { error: 'Too soon' });
    m.push(now); MEM.set(dev, m); if (MEM.size > 5000) MEM.clear();
    if (b.op === 'drive') { const out = await driveCheck(b, event, now); return J(headers, out.code, out.body); }
    const r = cleanReport(b); if (!r) return J(headers, 400, { error: 'Bad report' });
    const out = await report(r, event, now);
    return J(headers, out.code, out.body);
  } catch (e) { return J(headers, 500, { ok: false, error: 'Something went wrong: ' + clip(e && e.message, 100) }); }
};
exports._test = { D, MEM, DIG, resetDigest: () => { DCACHE = null; DIG.clear(); }, digestView, cleanReport, scrub, sigOf, hard, quiet, urgent, summary, originOk, until, active, uaLabel, notify, LIMITS: { MAX_BYTES, DEV_BURST, DEV_WIN, DEV_DAY, ALL_DAY, NEW_G_DAY, DEFAULT_UNTIL } };
