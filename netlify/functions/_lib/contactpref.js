/* ============================================================================
   GrayCo — "🔕 NO E-MAIL / NO TEXT" FOR ONE PERSON (patch OWNERDEC C).   netlify/functions/_lib/contactpref.js

   Owner 12/4: on a customer (and a lead or a job contact) admin or office can turn OFF all e-mail and / or all texts to that
   person — two separate switches. For after go-live; built now.
   STORE: gc_kv "gc_contact_prefs" (no secrets — names, addresses, phone numbers, who switched what and when):
     { people: { "<kind>:<id>": { kind, id, name, emails[], phones[], email: { off, by, byName, at }, text: { off, by, byName, at },
                                   history: [ { what, off, by, byName, at } ] } } }
     Written only here (contact-pref.js, admin / office), compare-and-set on updated_at. Turning a switch back on keeps the
     entry and its history (archive, never purge).
   ENFORCED AT THE ONE PLACE EVERY SEND PASSES: _lib/pause.js guardedFetch (the fetch wrapper every function installs) calls
     guard() for each Resend e-mail and Twilio text:
       • e-mail: an address whose person has e-mail off is taken off to / cc / bcc; nothing left → the send is skipped (the
         answer looks like the provider's, header x-gc-contact-off: 1, logged as "blocked"). Staff addresses are never touched.
       • text: a number whose person has texts off → skipped the same way.
     So approvals (portal.js aqSend refuses the item first, with a clear reason), reminders, invoices, statements, the portal,
     AUTOAPPROVE and every automatic text are blocked server-side.
   MANUAL ONE-OFF SENDS (send-email.js, texts.js ?send, lead-mail.js op send): gate() answers 409 { contactOff, ask: true } —
     the page shows an inline "this customer has e-mail off — send anyway?" (Yes / No, never a popup); Yes sends again with
     contactOffOk: true and the send runs inside allow() (the override is logged with who and when).
   FAIL OPEN: when the list cannot be read the sends go as before (one log line) — data-entry mode is the fail-closed switch.
   ========================================================================== */
'use strict';
const KEY = 'gc_contact_prefs', CACHE_MS = 30 * 1000;
const STAFF = /@([a-z0-9-]+\.)*grayco-cs\.com$/i;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return {}; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function ph10(v){ const d = s(v).replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? d.slice(1) : d.length === 10 ? d : ''; }
function okEmail(e){ return /^[^@\s,;<>"]+@[^@\s,;<>"]+\.[a-z]{2,}$/i.test(s(e)); }
function addrOf(x){ const m = /<([^>]+)>/.exec(s(x)); return low(m ? m[1] : x); }
function addrs(v){ const out = []; (Array.isArray(v) ? v : [v]).forEach(function(x){ if (x && typeof x === 'object') x = x.email || x.address || ''; s(x).split(/[,;]/).forEach(function(p){ const a = addrOf(p); if (okEmail(a)) out.push(a); }); }); return out; }

/* ── the override (a staff member said "send anyway"): carried through every await ── */
let als = null; try { als = new (require('async_hooks').AsyncLocalStorage)(); } catch (e) { als = null; }
function allow(fn, meta){ return als ? als.run({ allow: true, meta: meta || {} }, fn) : fn(); }
function allowed(){ const c = als && als.getStore(); return !!(c && c.allow); }

/* ── deps (tests swap these) ── */
function sbEnv(){ return { url: s(process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''), key: s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY) }; }
function H(extra){ const k = sbEnv().key; return Object.assign({ apikey: k, Authorization: 'Bearer ' + k }, extra || {}); }
const _D = {
  now: function(){ return Date.now(); },
  read: async function(){   /* → { v, at } (at '' = no row) */
    const e = sbEnv(); if (!e.key) throw new Error('no service key');
    const r = await fetch(e.url + '/rest/v1/gc_kv?select=value,updated_at&key=eq.' + encodeURIComponent(KEY), { headers: H() });
    if (!r.ok) throw new Error('read ' + r.status);
    const rows = await r.json(); const row = Array.isArray(rows) && rows[0];
    return { v: row ? obj(row.value) : {}, at: row ? s(row.updated_at) : '' };
  },
  cas: async function(value, at){   /* true = written (nobody changed it in between) */
    const e = sbEnv(), now = new Date(_D.now()).toISOString();
    if (!at) {
      const r = await fetch(e.url + '/rest/v1/gc_kv', { method: 'POST', headers: H({ 'Content-Type': 'application/json', Prefer: 'resolution=ignore-duplicates,return=representation' }), body: JSON.stringify({ key: KEY, value: value, updated_at: now }) });
      if (!r.ok) return false; const rows = await r.json().catch(function(){ return []; }); return Array.isArray(rows) && rows.length === 1;
    }
    const r = await fetch(e.url + '/rest/v1/gc_kv?key=eq.' + encodeURIComponent(KEY) + '&updated_at=eq.' + encodeURIComponent(at), { method: 'PATCH', headers: H({ 'Content-Type': 'application/json', Prefer: 'return=representation' }), body: JSON.stringify({ value: value, updated_at: now }) });
    if (!r.ok) return false; const rows = await r.json().catch(function(){ return []; }); return Array.isArray(rows) && rows.length === 1;
  }
};

/* ── the index: who is off ── */
let cache = { at: 0, idx: null };
function index(v){
  const idx = { email: {}, phone: {}, reach: {} };
  Object.keys(obj(v.people)).forEach(function(k){
    const p = obj(v.people[k]), who = { key: k, name: s(p.name) || 'this person', kind: s(p.kind) };
    if (p.reach && typeof p.reach === 'object') idx.reach[k] = { ch: arr(p.reach.ch).filter(function(c){ return c === 'text' || c === 'email' || c === 'portal'; }), by: s(p.reach.by), byName: s(p.reach.byName), at: s(p.reach.at), phones: arr(p.phones), emails: arr(p.emails) };   /* patch CUSTREACH: "how they want to hear from us" */
    if (obj(p.email).off === true) arr(p.emails).forEach(function(e){ const a = low(e); if (okEmail(a) && !STAFF.test(a)) idx.email[a] = who; });
    if (obj(p.text).off === true) arr(p.phones).forEach(function(x){ const d = ph10(x); if (d) idx.phone[d] = who; });
  });
  return idx;
}
async function load(force){
  if (!force && cache.idx && _D.now() - cache.at < CACHE_MS) return cache.idx;
  try { const r = await _D.read(); cache = { at: _D.now(), idx: index(r.v) }; }
  catch (e) { try { console.log('[contactpref] the no-e-mail / no-text list could not be read — sends go as usual'); } catch (e2) {} cache = { at: _D.now(), idx: { email: {}, phone: {}, reach: {} } }; }
  return cache.idx;
}
function reset(){ cache = { at: 0, idx: null }; }
/* which of these addresses / numbers are switched off → [{ what, to, name, key }] */
async function check(o){
  o = o || {}; const idx = await load(), out = [];
  addrs(o.emails).forEach(function(a){ const w = idx.email[a]; if (w) out.push({ what: 'email', to: a, name: w.name, key: w.key }); });
  arr(Array.isArray(o.phones) ? o.phones : [o.phones]).forEach(function(x){ const d = ph10(x), w = d && idx.phone[d]; if (w) out.push({ what: 'text', to: d, name: w.name, key: w.key }); });
  return out;
}
function sayOff(hits){
  const em = hits.filter(function(h){ return h.what === 'email'; }), tx = hits.filter(function(h){ return h.what === 'text'; });
  const names = function(l){ return Array.from(new Set(l.map(function(h){ return h.name; }))).join(', '); };
  return [em.length ? '🔕 E-mail is off for ' + names(em) : '', tx.length ? '🔕 Texts are off for ' + names(tx) : ''].filter(Boolean).join(' · ');
}

/* ── pause.js: every Resend e-mail / Twilio text ── */
function fake(kind, status, body){
  const b = Object.assign({}, body, { skipped: 'contact switched off', contactOff: kind });
  const headers = { 'Content-Type': 'application/json', 'x-gc-contact-off': '1' };
  if (typeof Response === 'function') return new Response(JSON.stringify(b), { status: status, headers: headers });
  return { ok: status < 300, status: status, headers: { get: function(k){ return headers[k] || headers[low(k)] || null; } }, json: async function(){ return b; }, text: async function(){ return JSON.stringify(b); } };
}
function bodyText(o){ const b = o && o.body; return typeof b === 'string' ? b : (b && typeof b.toString === 'function' && !(b instanceof ArrayBuffer) ? s(b) : ''); }
function strip(m, idx, gone){
  const keep = function(list){ if (list == null) return list; const one = !Array.isArray(list); const l = one ? [list] : list;
    const k = l.filter(function(x){ const a = addrOf(x); const w = idx.email[a]; if (w) { gone.push({ what: 'email', to: a, name: w.name }); return false; } return true; });
    return one ? (k.length ? k[0] : undefined) : k; };
  const n = Object.assign({}, m); ['to', 'cc', 'bcc'].forEach(function(f){ if (n[f] != null) { const v = keep(n[f]); if (v === undefined || (Array.isArray(v) && !v.length)) delete n[f]; else n[f] = v; } });
  return n;
}
/* → null (send as is) · { opts } (some addresses taken off) · { fake, hits } (nothing left to send) */
async function guard(kind, opts){
  if (allowed()) return null;
  const idx = await load(); if (!Object.keys(idx.email).length && !Object.keys(idx.phone).length) return null;
  if (kind === 'sms') {
    const p = {}; try { new URLSearchParams(bodyText(opts)).forEach(function(v, k){ p[k] = v; }); } catch (e) {}
    const d = ph10(p.To), w = d && idx.phone[d];
    if (!w) return null;
    try { console.log('[contactpref] text not sent — texts are switched off for this person'); } catch (e) {}
    return { fake: fake('text', 201, { sid: 'SMoff' + _D.now().toString(36), status: 'canceled' }), hits: [{ what: 'text', to: d, name: w.name }] };
  }
  let body; try { body = JSON.parse(bodyText(opts)); } catch (e) { return null; }
  const gone = [];
  if (kind === 'batch') {
    if (!Array.isArray(body)) return null;
    const out = body.map(function(m){ return strip(m, idx, gone); });
    if (!gone.length) return null;
    const live = out.filter(function(m){ return addrs(m.to).length; });
    try { console.log('[contactpref] ' + gone.length + ' address(es) taken off an e-mail batch — e-mail is switched off for them'); } catch (e) {}
    if (!live.length) return { fake: fake('email', 200, { data: body.map(function(_, i){ return { id: 'off-' + i }; }) }), hits: gone };
    return { opts: Object.assign({}, opts, { body: JSON.stringify(live) }), hits: gone };
  }
  if (!body || typeof body !== 'object') return null;
  const m = strip(body, idx, gone);
  if (!gone.length) return null;
  try { console.log('[contactpref] ' + gone.length + ' address(es) taken off an e-mail — e-mail is switched off for them'); } catch (e) {}
  if (!addrs(m.to).length) return { fake: fake('email', 200, { id: 'off-' + _D.now().toString(36) }), hits: gone };
  return { opts: Object.assign({}, opts, { body: JSON.stringify(m) }), hits: gone };
}
/* portal.js aqSend: an approved item to a person who is switched off → not sent, says why */
async function checkItem(item){
  if (!item || allowed()) return null;
  const sms = s(item.channel) === 'sms';
  const hits = await check(sms ? { phones: [item.to] } : { emails: addrs(item.to) });
  if (!hits.length) return null;
  return { contactOff: sms ? 'text' : 'email', hits: hits, error: sayOff(hits) + ' (switched off on the customer) — not sent.' };
}
function contactOffAnswer(r){ try { return !!(r && r.headers && typeof r.headers.get === 'function' && s(r.headers.get('x-gc-contact-off')) === '1'); } catch (e) { return false; } }

/* ── manual sends: ask first, then "send anyway" ── */
/* gate(event, handler, { auth(event) → who, collect(body, event) → { emails, phones } }) */
async function gate(event, handler, o){
  event = event || {};
  if (String(event.httpMethod).toUpperCase() !== 'POST') return handler(event);
  let body = {}; try { body = JSON.parse(event.body || '{}') || {}; } catch (e) { return handler(event); }
  let want = {}; try { want = o.collect(body, event) || {}; } catch (e) { want = {}; }
  if (!addrs(want.emails).length && !arr(want.phones).filter(ph10).length) return handler(event);
  const hits = await check(want);
  if (!hits.length) return handler(event);
  const who = await o.auth(event);
  if (!who || !who.ok) return handler(event);   /* the handler answers "sign in" itself */
  if (body.contactOffOk !== true) {
    return { statusCode: 409, headers: Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, o.headers ? o.headers(event) : {}),
      body: JSON.stringify({ ok: false, ask: true, contactOff: hits.some(function(h){ return h.what === 'email'; }) ? 'email' : 'text', people: Array.from(new Set(hits.map(function(h){ return h.name; }))),
        error: sayOff(hits) + ' — send anyway?' }) };
  }
  try { console.log('[contactpref] staff sent anyway to a person with ' + hits.map(function(h){ return h.what; }).join('/') + ' switched off'); } catch (e) {}
  await note(hits, who).catch(function(){});
  return allow(function(){ return handler(event); }, { by: who.email });
}
/* the override goes on that person's history (who, when — never the message) */
async function note(hits, who){
  const keys = Array.from(new Set(hits.map(function(h){ return h.key; }).filter(Boolean)));
  if (!keys.length) return;
  await update(function(v){ keys.forEach(function(k){ const p = v.people[k]; if (!p) return; p.history = arr(p.history).concat([{ what: 'sent-anyway', kinds: hits.filter(function(h){ return h.key === k; }).map(function(h){ return h.what; }), by: low(who.email), byName: s(who.name), at: new Date(_D.now()).toISOString() }]).slice(-200); }); return v; });
}

/* ── the switches (contact-pref.js, admin / office) ── */
async function update(fn){
  for (let i = 0; i < 4; i++) {
    const r = await _D.read(); const v = obj(r.v); v.people = obj(v.people);
    const next = fn(v); if (!next) return v;
    if (await _D.cas(next, r.at)) { reset(); return next; }
  }
  throw new Error('Someone else changed the list at the same moment — try again.');
}
function pkey(kind, id){ return (/^(customer|lead|contact|job)$/.test(s(kind)) ? s(kind) : 'customer') + ':' + s(id).replace(/[^A-Za-z0-9_:.@-]+/g, '_').slice(0, 120); }
/* o: { kind, id, name, emails[], phones[], what: 'email'|'text', off: bool }
   patch CUSTREACH: or { …, what: 'reach', ch: [] (not set) | ['portal'] | ['text'] | ['email'] | ['text','email'] } — "how they want to hear from us"
   ([] = Portal, the default). Same entry, same history (who / when), same compare-and-set. */
async function set(o, who){
  o = o || {};
  if (!s(o.id)) return { ok: false, error: 'Which person?' };
  if (o.what === 'reach') return setReach(o, who);
  if (o.what !== 'email' && o.what !== 'text') return { ok: false, error: 'E-mail or texts?' };
  if (typeof o.off !== 'boolean') return { ok: false, error: 'On or off?' };
  const k = pkey(o.kind, o.id), at = new Date(_D.now()).toISOString(), by = low(who && who.email), byName = s(who && who.name);
  const emails = addrs(o.emails).filter(function(a){ return !STAFF.test(a); }).slice(0, 10), phones = arr(o.phones).map(ph10).filter(Boolean).slice(0, 10);
  const v = await update(function(v){
    const p = obj(v.people[k]);
    p.kind = s(o.kind) || 'customer'; p.id = s(o.id); p.name = s(o.name).slice(0, 120) || s(p.name);
    p.emails = Array.from(new Set(arr(p.emails).concat(emails)));   /* addresses are only added: an old one stays switched off with the person */
    p.phones = Array.from(new Set(arr(p.phones).concat(phones)));
    p[o.what] = { off: o.off, by: by, byName: byName, at: at };
    p.history = arr(p.history).concat([{ what: o.what, off: o.off, by: by, byName: byName, at: at }]).slice(-200);
    v.people[k] = p; return v;
  });
  return { ok: true, key: k, person: v.people[k] };
}
async function setReach(o, who){
  if (!Array.isArray(o.ch) || o.ch.some(function(c){ return c !== 'text' && c !== 'email' && c !== 'portal'; })) return { ok: false, error: 'Portal, Text, E-mail, or Text + E-mail?' };
  let ch = ['text', 'email'].filter(function(c){ return o.ch.indexOf(c) >= 0; });
  if (!ch.length && o.ch.indexOf('portal') >= 0) ch = ['portal'];   /* Portal chosen ([] = not set: Portal, the default) */
  const k = pkey(o.kind, o.id), at = new Date(_D.now()).toISOString(), by = low(who && who.email), byName = s(who && who.name);
  const emails = addrs(o.emails).filter(function(a){ return !STAFF.test(a); }).slice(0, 10), phones = arr(o.phones).map(ph10).filter(Boolean).slice(0, 10);
  const v = await update(function(v){
    const p = obj(v.people[k]);
    p.kind = s(o.kind) || 'customer'; p.id = s(o.id); p.name = s(o.name).slice(0, 120) || s(p.name);
    p.emails = Array.from(new Set(arr(p.emails).concat(emails))); p.phones = Array.from(new Set(arr(p.phones).concat(phones)));
    p.reach = { ch: ch, by: by, byName: byName, at: at };
    p.history = arr(p.history).concat([{ what: 'reach', ch: ch, by: by, byName: byName, at: at }]).slice(-200);
    v.people[k] = p; return v;
  });
  return { ok: true, key: k, person: v.people[k] };
}
async function list(){ const r = await _D.read(); return obj(obj(r.v).people); }

module.exports = { KEY, load, reset, check, guard, checkItem, gate, allow, allowed, set, setReach, list, pkey, sayOff, contactOffAnswer, index, _D };
