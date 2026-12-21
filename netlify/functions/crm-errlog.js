// netlify/functions/crm-errlog.js — patch CRMWATCH: 🩺 App problems, the server side (rules: _lib/crmwatch.js).
// Owner 12/18: "Make sure [the testing PM's] app is being tested and shows us the issues and fixes them automatically … he is the most
// active on the app." Built for the PM ROLE (and APMs) and every other staff role — never a person's name or e-mail.
//   POST (text/plain JSON from navigator.sendBeacon, or fetch keepalive; crmwatch.js in the CRM, fed by the field watch's own hooks)
//        { v: 1, tk?: '<the Supabase sign-in token>', b?, dt?, items: [ { kind, view, call?, status?, msg, btn? } ≤ 20 ],
//          use?: { view: n }, btn?: { 'view|label': n } }      (a beacon cannot carry headers: the token may ride in the body)
//     → only a REAL sign-in of ACTIVE staff (the token checked with Supabase, then gc_staff — as bootwatch / problem-report do)
//     → the ROLE (gc_staff role / profile + the CRM people list's role / title) and a salted hash of the user id; never the name / e-mail
//     → gc_kv 'gc_crm_errlog' (the full log, newest first, ≤ 300) and 'gc_crm_errdigest' (groups by sig + usage[role][view], 7 days)
//     → a group a PM / APM hits for the first time → ONE staff notice to the Owner 1 role (_lib/staffpush.js: staff quiet hours and
//       Away apply there), at most one per group per day
//   GET ?op=list (a signed-in ADMIN, by role — ⚙ Admin → 🩺 App problems) → { groups, usage, buttons, recent } (all scrubbed)
// Guarded like BOOTWATCH: a browser call must come from the CRM's own site; 8 KB at most; per person (by the hash) one send every 3 s
// and 200 a day; 3000 sends a day in all. Every text is scrubbed (errdigest.js) before it is stored. Sends only when something failed
// and once when the page is left — the page has no timer that calls here.
// Env: SUPABASE_URL, SUPABASE_SERVICE_KEY (or SUPABASE_SERVICE_ROLE_KEY), SUPABASE_ANON_KEY, SITE_ORIGIN — nothing new.
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: staff notices only (pushes are tagged staff); Supabase otherwise */
const CW = require('./_lib/crmwatch.js');
const GC_SB_DEFAULT_URL = 'https://ieeonhpfahmwwecizdut.supabase.co';
/* the PUBLIC anon key (already in index.html — not a secret): only used to check a sign-in token */
const GC_SB_DEFAULT_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImllZW9uaHBmYWhtd3dlY2l6ZHV0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzMyNTU2MDgsImV4cCI6MjA4ODgzMTYwOH0.imxBPB0xD4LKy40smBWSUq27iwpCy6fEOMtVx8Cu8ls';
const GC_DEFAULT_ORIGINS = 'https://graycocrm1.netlify.app,https://crm.grayco-cs.com';
const MAX_BYTES = 8192, MAX_ITEMS = 20, MIN_GAP = 3e3, DAY_MAX = 200, ALL_DAY_MAX = 3000;

function s(v){ return v == null ? '' : String(v); }
function low(v){ return s(v).trim().toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } if (v && !Array.isArray(v) && Array.isArray(v.v)) v = v.v; return Array.isArray(v) ? v : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function hdr(event, name){ const h = (event && event.headers) || {}; const k = Object.keys(h).find(x => x.toLowerCase() === name); return k ? s(h[k]) : ''; }
function origins(){ return (process.env.SITE_ORIGIN || GC_DEFAULT_ORIGINS).split(',').concat(GC_DEFAULT_ORIGINS.split(',')).map(x => x.trim().replace(/\/$/, '')).filter(Boolean); }
function originOk(event){
  const o = hdr(event, 'origin').replace(/\/$/, '');
  if (!o || o === 'null') return true;   /* a call with no Origin (a tool, a same-site beacon in some browsers) */
  if (origins().indexOf(o) > -1) return true;
  if (/^https:\/\/[a-z0-9-]+--graycocrm1\.netlify\.app$/i.test(o)) return true;
  if (/^https:\/\/([a-z0-9-]+\.)*grayco-cs\.com$/i.test(o)) return true;
  for (const k of ['URL', 'DEPLOY_URL', 'DEPLOY_PRIME_URL']) { const u = s(process.env[k]).replace(/\/$/, ''); if (u && u === o) return true; }
  return false;
}
function cors(event){
  const o = hdr(event, 'origin').replace(/\/$/, ''), list = origins();
  return { 'Access-Control-Allow-Origin': o && o !== 'null' && originOk(event) ? o : list[0], Vary: 'Origin', 'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
}
function sbUrl(){ return s(process.env.SUPABASE_URL || GC_SB_DEFAULT_URL).replace(/\/$/, ''); }
function svcKey(){ return s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY); }
function svcHeaders(extra){ const k = svcKey(); return Object.assign({ apikey: k, Authorization: 'Bearer ' + k, 'Content-Type': 'application/json' }, extra || {}); }

/* ── the I/O (tests swap D) ── */
const D = {
  fetch: (u, o) => globalThis.fetch(u, o),
  now: () => Date.now(),
  /* the Owner 1 role (⚙ Team roles / an "Owner 1" title / OWNER_EMAILS) — never a name; not set → every active admin (owners.js NONAMES) */
  owner1: async () => {
    try { const R = require('./_lib/route.js'); const e = R.slotEmail(await R._D.owners(), 1); if (e) return [e]; } catch (e) {}
    try { return (await require('./_lib/owners.js').emails()).slice(0, 3); } catch (e) { return []; }
  },
  /* the existing staff notice path: a phone push, held through the staff quiet hours (QUIET6, by tier), an Away person's goes to cover */
  push: (to, payload) => require('./_lib/staffpush.js').send(to, payload)
};
async function kvGet(key){
  const r = await D.fetch(sbUrl() + '/rest/v1/gc_kv?select=value,updated_at&key=eq.' + encodeURIComponent(key), { headers: svcHeaders() });
  if (!r || !r.ok) throw new Error('gc_kv read answered ' + (r && r.status));
  const rows = await r.json(); return rows && rows[0] ? rows[0].value : null;
}
async function kvPut(key, value){
  const r = await D.fetch(sbUrl() + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: svcHeaders({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
    body: JSON.stringify({ key: key, value: value, updated_at: new Date(D.now()).toISOString() }) });
  if (!r || !r.ok) throw new Error('gc_kv write answered ' + (r && r.status));
}

/* ── who: a real sign-in token (header or body), checked with Supabase; then active staff in gc_staff ── */
async function signedUser(token){
  if (!/^[\w.~+/=-]{4,4096}$/.test(s(token)) || token === svcKey()) return null;
  try {
    const r = await D.fetch(sbUrl() + '/auth/v1/user', { headers: { apikey: process.env.SUPABASE_ANON_KEY || GC_SB_DEFAULT_ANON, Authorization: 'Bearer ' + token } });
    if (!r || !r.ok) return null;
    const u = await r.json();
    const email = low(u && u.email), id = s(u && u.id);
    return email && id ? { email, id } : null;
  } catch (e) { return null; }
}
async function peopleRole(email){
  let row = null;
  try { const r = await D.fetch(sbUrl() + '/rest/v1/gc_staff?select=*&email=eq.' + encodeURIComponent(email), { headers: svcHeaders() }); if (r && r.ok) { const rows = await r.json(); row = Array.isArray(rows) ? rows[0] || null : null; } } catch (e) {}
  if (!row || row.active === false) return null;
  const texts = [s(row.role), s(row.profile), s(row.admin_tier) === 'executive' ? 'admin' : ''];
  try {   /* the CRM people list (gc_kv users): the role / title the admins set (e.g. "Project Manager") */
    let v = await kvGet('users');
    if (!arr(v).length) { const man = obj(await kvGet('users__manifest')); if (man.chunked) { v = []; for (let i = 0; i < Math.min(+man.count || 0, 20); i++) v = v.concat(arr(await kvGet('users__chunk' + i))); } }
    const u = arr(v).find(x => x && low(x.email) === email && x.active !== false);
    if (u) texts.push(s(u.role), s(u.title), s(u.jobTitle), s(u.profile));
  } catch (e) {}
  return CW.roleBucket(texts.filter(Boolean));
}

const MEM = new Map();   /* user hash → last send (this warm instance): a flood is refused before any database write */
function J(headers){ return (code, body) => ({ statusCode: code, headers, body: JSON.stringify(body) }); }

exports.handler = async function(event){
  event = event || {};
  const headers = cors(event), out = J(headers);
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers, body: '' };
  if (!originOk(event)) return out(403, { error: 'Not from the CRM' });
  if (!svcKey()) return out(500, { error: 'SUPABASE_SERVICE_KEY is not set on Netlify.' });
  const q = event.queryStringParameters || {};
  const bearer = (/^Bearer\s+(\S+)$/i.exec(hdr(event, 'authorization').trim()) || [])[1] || '';

  /* ── ⚙ Admin → 🩺 App problems: the admin role only ── */
  if (event.httpMethod === 'GET') {
    if (q.op !== 'list') return out(400, { error: 'Unknown request.' });
    const who = await signedUser(bearer); if (!who) return out(401, { error: 'Please sign in again.' });
    const role = await peopleRole(who.email);
    if (role !== 'admin') return out(403, { error: 'Only an admin can see App problems.' });
    let d = {}, l = {};
    try { d = obj(await kvGet(CW.DIG)); l = obj(await kvGet(CW.LOG)); } catch (e) { return out(502, { error: 'Could not read: ' + s(e && e.message).slice(0, 80) }); }
    const recent = arr(l.entries).slice(0, 50).map(e => ({ at: s(e.at), role: CW.roleOk(e.role), kind: s(e.kind), view: CW.cleanView(e.view), call: CW.cleanCall(e.call), status: +e.status || 0, msg: s(e.msg).slice(0, 140), btn: CW.cleanBtn(e.btn) }));
    return out(200, { ok: true, updatedAt: s(d.updatedAt), groups: arr(d.groups), usage: obj(d.usage), buttons: obj(d.buttons), recent, roles: CW.ROLE_LABEL });
  }
  if (event.httpMethod !== 'POST') return out(405, { error: 'POST only' });

  let raw = s(event.body);
  if (event.isBase64Encoded) { if (raw.length > MAX_BYTES * 1.4) return out(413, { error: 'Too big' }); try { raw = Buffer.from(raw, 'base64').toString('utf8'); } catch (e) { return out(400, { error: 'Bad body' }); } }
  if (Buffer.byteLength(raw, 'utf8') > MAX_BYTES) return out(413, { error: 'Too big (8 KB at most)' });
  let body; try { body = JSON.parse(raw); } catch (e) { return out(400, { error: 'Invalid JSON' }); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return out(400, { error: 'Invalid body' });

  const who = await signedUser(bearer || s(body.tk));
  if (!who) return out(401, { error: 'A sign-in is needed.' });
  const role = await peopleRole(who.email);
  if (!role) return out(403, { error: 'Staff only.' });
  const now = D.now(), u = CW.userHash(who.id, svcKey()), day = CW.centralDay(now);
  const mem = MEM.get(u);
  if (mem && now - mem < MIN_GAP) return out(429, { error: 'Too soon', retryMs: MIN_GAP - (now - mem) });

  const entries = arr(body.items).slice(0, MAX_ITEMS).map(CW.itemOf).filter(Boolean);
  const use = obj(body.use), btn = obj(body.btn);
  if (!entries.length && !Object.keys(use).length && !Object.keys(btn).length) return out(200, { ok: true, n: 0 });

  let log, dig;
  try { log = obj(await kvGet(CW.LOG)); dig = obj(await kvGet(CW.DIG)); } catch (e) { return out(502, { error: 'Could not read: ' + s(e && e.message).slice(0, 80) }); }
  /* the limits, kept in the log row itself (they hold across function instances) */
  const rl = obj(log.rl), users = rl.day === day ? obj(rl.users) : {}, mine = obj(users[u]), all = rl.day === day ? (+rl.n || 0) : 0;
  if (mine.last && now - mine.last < MIN_GAP) return out(429, { error: 'Too soon' });
  if ((+mine.n || 0) >= DAY_MAX) return out(429, { error: 'Daily limit for this person' });
  if (all >= ALL_DAY_MAX) return out(429, { error: 'Daily limit' });
  users[u] = { n: (+mine.n || 0) + 1, last: now };
  const at = new Date(now).toISOString(), b = s(body.b).replace(/[^\w.-]/g, '').slice(0, 40), dt = /^(phone|tablet|pc)$/.test(s(body.dt)) ? s(body.dt) : '';
  const rows = entries.map(e => { const r = { at, role, u, kind: e.kind, view: e.view, call: e.call, status: e.status, msg: e.msg }; if (e.btn) r.btn = e.btn; if (b) r.b = b; if (dt) r.dt = dt; return r; });
  log = CW.foldLog(log, rows); log.updatedAt = at; log.rl = { day, n: all + 1, users };
  const f = CW.foldDigest(dig, entries, role, now);
  dig = f.digest;
  if (Object.keys(use).length || Object.keys(btn).length) dig = CW.foldUsage(dig, use, btn, role, now);
  /* the Owner 1 notice: a group a PM / APM hit for the first time; at most one per group per day */
  const tell = f.fresh.filter(g => CW.noticeDue(dig, g.sig, now));
  tell.forEach(g => CW.markTold(dig, g.sig, now));
  try { await kvPut(CW.LOG, log); await kvPut(CW.DIG, dig); } catch (e) { return out(502, { error: 'Could not save: ' + s(e && e.message).slice(0, 80) }); }
  MEM.set(u, now); if (MEM.size > 5000) MEM.clear();
  let told = 0;
  /* patch WATCHQUIET (owner 12/21: alerts are "made known and then fixed through this chat", not e-mail / text): the push is OFF by
     default — the group stays in ⚙ Admin → 🩺 App problems (and the chat's app watch). Netlify CRM_ERRLOG_PUSH=1 brings it back. */
  if (tell.length && s(process.env.CRM_ERRLOG_PUSH).trim() === '1') {
    try {
      const to = (await D.owner1()).map(low).filter(Boolean);
      if (to.length) for (const g of tell.slice(0, 3)) { const t = CW.noticeText(g); await D.push(to, { title: t.title, body: t.body, url: '/?view=admin', tag: 'gc-crmwatch-' + g.sig }); told++; }
    } catch (e) {}
  }
  return out(200, { ok: true, n: rows.length, told });
};
exports._test = { D, MEM, originOk, signedUser, peopleRole, LIMITS: { MAX_BYTES, MAX_ITEMS, MIN_GAP, DAY_MAX, ALL_DAY_MAX } };
