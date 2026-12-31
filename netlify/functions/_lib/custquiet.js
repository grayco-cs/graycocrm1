/* ============================================================================
   GrayCo — CUSTOMER QUIET HOURS (patch CUSTQUIET).   netlify/functions/_lib/custquiet.js

   Owner (Wesley): "I do work after 9pm and approvals etc all the time never post to portal or send texts anything
   after 7pm -7am".

   ONE RULE, one clock, used everywhere (the CRM page has the same rule in index.html, patch CUSTQUIET):
     TWO clocks (patch CUST95, owner 12/23: customers "9-5 max", never a burst), both Central, daylight saving handled:
       customers — texts and e-mails 9 AM – 5 PM: quiet(ms) = hour >= 17 || hour < 9 · nextRelease(ms) = the next 9:00 AM
       portal posts by themselves, subs / suppliers, and what a person sends by hand — 7 AM – 7 PM: postQuiet, nextPost, heldNow
   Staff keep working and approving at night. Anything sent in the window is HELD (queued) and released by cust-release.js
   (every 10 minutes; appr-ping-scheduled.js every 5): customer messages ONE AT A TIME, at least GAP_MS apart, each item once
   (claimed before it is sent). Right before it goes custstale.js looks again: paid / signed / passed → dropped, never sent late.
   ONE overall limit for everything automatic (the ledger "pace" in the same doc): DAY_MAX 1 a day and WEEK_MAX 3 a week per
   customer (phone, e-mail or job); the text and the e-mail of the same message count as one. Over it → it waits for its turn.

   Where the hold happens:
     · every text (Twilio Messages) and every e-mail marked "customer" passes _lib/pause.js's fetch guard, which asks
       guard() here: held → stored in the queue (service-only gc_lead_inbox_kv "gc_cust_quiet") and a provider-like
       "queued" answer goes back (x-gc-held: 1, held: { id, releaseAt }) — nothing reaches the customer;
     · approvals (portal.js) are kept as status "scheduled" with releaseAt; portal posts / photos stamped inside the
       night window are hidden until 7 AM; the portal's notice / reminder e-mails wait for the customer hours.

   What goes through at any hour (run(tag, fn) marks a send; AsyncLocalStorage carries it through every await):
     staff      — alerts / texts to staff cells (smsalert, on-call, emergency escalation): staff are not customers
     emergency  — a reply to an EMERGENCY the customer started (after-hours "press 1" / emergency words in their call or
                  text, the 5 = emergency menu answer, a staff reply to an emergency alert)
     reply      — what the customer asked for that moment: a sign-in code, the HELP answer the carriers require
     override   — an admin's "Send now (emergency)" for one item
     release    — the release itself
     manual     — a text a staff member typed and sent by hand from the CRM (patch OWNERANS, owner 12/15); still logged
   CUST_QUIET_OFF=1 on Netlify turns the hold off (everything then sends at once, as before).

   patch CUST95 (owner 12/23: "We do not want mass text messages as soon as 7 am hits for customers at all. Those need to be reasonable
   times 9-5 max. … I don't want to do it too many times"). What changed, for CUSTOMERS:
     · the window: automatic customer texts AND e-mails go 9:00 AM – 4:59 PM Central only (quiet / textQuiet / nextRelease = the customer
       rule). Portal posts and everything for SUBS (tag 'trade') keep 7 AM – 7 PM (postQuiet / nextPost / windowStart / heldNow);
     · never a burst: at least GAP_MS between two sends — the automatic ones as they are made, and everything that was held (the release
       sends ONE customer message per run). A text and its e-mail with the same key are one message and go together;
     · ONE limit over every automatic customer message, whatever makes it: at most 1 a day and 3 a week per customer (known by phone,
       e-mail, customer and job). Over it → it waits for the next day; still waiting after 3 days → dropped, staff are told. A message a
       person sent or approved is never stopped by the limit, but it counts for that day (automation then stays quiet);
     · what is not true any more is dropped, never sent late (_lib/custstale.js: paid, signed, appointment passed …).
   What the customer started (missed-call text-back, the first questions to a lead, their signed copy) is not counted. The ledger is in
   the same document as the queue (pace: { last, log }), changed compare-and-set, so two computers never take the same slot.
   ========================================================================== */
'use strict';
const TZ = 'America/Chicago';
const START_H = 17, END_H = 9;             /* patch CUST95: customers 9 AM–5 PM */
const POST_START_H = 19, POST_END_H = 7;   /* portal posts, subs: 7 AM–7 PM as before */
const GAP_MS = 4.5 * 60000, DAY_MAX = 1, WEEK_MAX = 3, DROP_MS = 3 * 86400000, PAIR_MS = 30 * 60000;
const TEXT_START_H = START_H;   /* TEXTWINDOW's separate 6 PM text rule is gone: texts and e-mails have the one 9–5 rule */
const TEXT_SAY = '⏰ Scheduled — automatic customer texts and e-mails go 9 AM–5 PM, a few minutes apart';
const KEY = 'gc_cust_quiet';
const POST_RUN = 10;   /* patch NOMASS: subs / a person's own held sends: at most 10 a run (never a burst at 7 AM) */
const KEEP_MS = 4 * 86400000, STALE_MS = 10 * 60000, MAX_TRIES = 3, MAX_ITEMS = 2000;
const SAY = '⏰ Scheduled — customers get texts and e-mails 9 AM–5 PM only';
const POST_SAY = '⏰ Scheduled for 7:00 AM — nothing is posted or sent 7 PM–7 AM';
const ALLOW = { staff: 1, emergency: 1, reply: 1, override: 1, release: 1, manual: 1 };   /* patch OWNERANS (owner 12/15: "Manual texts can go after 7, yes, but we do most auto"): a text a person typed and sent by hand (texts.js send) goes now — a "schedule for 8 AM" (holdUntil) still waits; every automated send keeps the 9 AM–5 PM rule */
const STAFF_DOMAIN = /(^|\.)grayco-cs\.com$/i;

function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []; }
let nowFn = null;
function now(){ return typeof nowFn === 'function' ? nowFn() : Date.now(); }

/* ── the Central clock ── */
function parts(ms){
  const o = {};
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
      .formatToParts(new Date(ms)).forEach(p => { o[p.type] = p.value; });
    return { y: +o.year, mo: +o.month, d: +o.day, h: (+o.hour) % 24, mi: +o.minute, se: +o.second };
  } catch (e) {   /* no time-zone data: Central standard time (fails toward "quiet" by an hour in summer, never toward sending) */
    const d = new Date(ms - 6 * 3600000);
    return { y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes(), se: d.getUTCSeconds() };
  }
}
function hour(ms){ return parts(ms == null ? now() : ms).h; }
function quiet(ms){ const h = hour(ms); return h >= START_H || h < END_H; }
function textQuiet(ms){ return quiet(ms); }
function postQuiet(ms){ const h = hour(ms); return h >= POST_START_H || h < POST_END_H; }
/* the window that applies to this send: subs (trade) and a person's own e-mail → 7 AM–7 PM, every other customer send → 9 AM–5 PM */
function subCtx(){ const c = ctx(); if (tag() === 'trade' || (c && c.meta && c.meta.sub)) return true; try { return require('./mailguard.js').inSubSend(); } catch (e) { return false; } }
function ruleOf(){ const c = ctx(), m = (c && c.meta) || {}; return subCtx() || m.person || m.manual ? 'post' : 'cust'; }
function quietFor(c, ms){ return ruleOf() === 'post' ? postQuiet(ms) : quiet(ms); }
/* an automatic customer message (nobody pressed Send for it): the ones made inside golive.auto(), the main five, meta.auto */
const ANSWER = { signed_copy: 1, lead_qualify_text: 1 };   /* what the customer started: the window only, no limit */
function autoKind(){ let a = null; try { a = require('./golive.js').autoOf(); } catch (e) { a = null; } return a; }
function isAuto(){ const c = ctx(), m = (c && c.meta) || {}; if (m.answer || m.person || m.manual) return false; const a = autoKind(); if (a) return !ANSWER[s(a.kind)]; return !!(m.mainFive || m.apptWelcome || m.auto); }
/* the UTC time of y-mo-d h:00 Central (the offset is read from the time zone at that moment) */
function atCentral(y, mo, d, h){
  let guess = Date.UTC(y, mo - 1, d, h, 0, 0);
  for (let i = 0; i < 3; i++) {
    const p = parts(guess), shown = Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.se);
    const diff = Date.UTC(y, mo - 1, d, h, 0, 0) - shown;
    if (!diff) break;
    guess += diff;
  }
  return guess;
}
function dayAdd(p, n){ const t = new Date(Date.UTC(p.y, p.mo - 1, p.d + n)); return { y: t.getUTCFullYear(), mo: t.getUTCMonth() + 1, d: t.getUTCDate() }; }
function nextRelease(ms){
  ms = ms == null ? now() : ms;
  const p = parts(ms);
  const day = p.h < END_H ? p : dayAdd(p, 1);
  return atCentral(day.y, day.mo, day.d, END_H);
}
function nextPost(ms){
  ms = ms == null ? now() : ms;
  const p = parts(ms), day = p.h < POST_END_H ? p : dayAdd(p, 1);
  return atCentral(day.y, day.mo, day.d, POST_END_H);
}
function windowStart(ms){
  ms = ms == null ? now() : ms;
  if (!postQuiet(ms)) return 0;
  const p = parts(ms), day = p.h >= POST_START_H ? p : dayAdd(p, -1);
  return atCentral(day.y, day.mo, day.d, POST_START_H);
}
function iso(ms){ return new Date(ms).toISOString(); }
/* stamped inside the window we are in now → still hidden from the customer */
function heldNow(stamp, ms){
  ms = ms == null ? now() : ms;
  const t = typeof stamp === 'number' ? stamp : Date.parse(s(stamp));
  if (!isFinite(t)) return false;
  const w = windowStart(ms);
  return !!w && t >= w && t <= ms + 60000;
}
function off(){ return s(process.env.CUST_QUIET_OFF) === '1'; }

/* ── which send is this (AsyncLocalStorage: the tag follows the call through every await) ── */
let als = null;
try { als = new (require('async_hooks').AsyncLocalStorage)(); } catch (e) { als = null; }
function run(tag, fn, meta){
  if (!als || (!tag && !meta)) return fn();   /* no tag but a mark (made / self): the mark must not get lost */
  const parent = als.getStore() || {};
  return als.run({ tag: s(tag) || s(parent.tag), meta: Object.assign({}, parent.meta || {}, meta || {}) }, fn);
}
function ctx(){ return als ? als.getStore() || null : null; }
function tag(){ const c = ctx(); return c ? c.tag : ''; }
function allowed(){ return !!ALLOW[tag()]; }

/* ── the fetch guard's question: hold this request? → null (let it go) or { kind, item } ── */
function bodyText(opts){ const b = opts && opts.body; return typeof b === 'string' ? b : (b && typeof b.toString === 'function' && !(b instanceof ArrayBuffer) ? String(b) : ''); }
function addrs(v){ const out = []; (Array.isArray(v) ? v : [v]).forEach(x => s(x).split(',').forEach(p => { const m = /<([^>]+)>/.exec(p); const a = s(m ? m[1] : p).toLowerCase(); if (a) out.push(a); })); return out; }
function staffMail(m){ const all = addrs(m && m.to).concat(addrs(m && m.cc), addrs(m && m.bcc)); return all.length > 0 && all.every(a => STAFF_DOMAIN.test(a.split('@')[1] || '')); }
function classify(url, opts){
  let u; try { u = new URL(s(url)); } catch (e) { return null; }
  if (s((opts && opts.method) || 'GET').toUpperCase() !== 'POST') return null;
  const host = u.hostname.toLowerCase();
  if (host === 'api.twilio.com' && /\/Messages(\.json)?$/i.test(u.pathname)) {
    const p = {}, media = []; try { new URLSearchParams(bodyText(opts)).forEach((v, k) => { p[k] = v; if (k === 'MediaUrl') media.push(s(v)); }); } catch (e) {}
    return media.length ? { kind: 'sms', to: s(p.To), from: s(p.From), body: s(p.Body), media: media.slice(0, 3) } : { kind: 'sms', to: s(p.To), from: s(p.From), body: s(p.Body) };   /* patch ESTSEND: the PDF (MMS) waits with its text */
  }
  if (host === 'api.resend.com' && /^\/emails(\/batch)?\/?$/.test(u.pathname)) {
    const ak = tag() === 'customer' || ALLOW[tag()] || tag() === 'trade' ? null : autoKind(), cm = (ctx() || {}).meta || {};   /* CUST95: + e-mails an automation makes (golive.auto / meta.auto) */
    if (tag() !== 'customer' && !(ak && s(ak.kind) !== 'signed_copy') && !(cm.auto && !ALLOW[tag()])) return null;   /* only customer notices are held (sign-in links, staff mail … go) */
    let j = null; try { j = JSON.parse(bodyText(opts)); } catch (e) { return null; }
    const list = Array.isArray(j) ? j : [j];
    if (!list.length || list.every(staffMail)) return null;
    return { kind: Array.isArray(j) ? 'email_batch' : 'email', payload: j, to: list.map(m => addrs(m && m.to).join(', ')).join('; ') };
  }
  return null;
}
/* patch PHONETEXT: a person's "Schedule for 8 AM" — the text waits in this same queue until that moment (cust-release, every 10 min) */
function holdUntil(){ const c = ctx(), t = Date.parse(s(c && c.meta && c.meta.holdUntil)); return isFinite(t) ? t : 0; }
/* patch CUST95 — the ledger: who got what, when. log: [{ t, w: [ids], k: key, a: 1 = automatic }] (8 days) */
function ph10(v){ const d = s(v).replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? d.slice(1) : d; }
function whoOf(c, m){
  m = m || {}; const o = {}; let g = null; try { g = autoKind(); } catch (e) {}
  if (c && c.kind === 'sms') { const d = ph10(c.to); if (d.length === 10) o['t:' + d] = 1; }
  else if (c) (Array.isArray(c.payload) ? c.payload : [c.payload || {}]).forEach(x => addrs(x && x.to).forEach(a => { if (a.indexOf('@') > 0 && !STAFF_DOMAIN.test(a.split('@')[1] || '')) o['e:' + a] = 1; }));
  if (s(m.cust)) o['c:' + s(m.cust)] = 1;
  const pid = s(m.pid) || s(g && g.pid); if (pid) o['p:' + pid] = 1;
  return Object.keys(o).slice(0, 60);
}
function keyOf(m){ m = m || {}; const k = s(m.mainFive || m.msgKey || m.apptWelcome || ''); if (k) return k; const g = autoKind(); return g && s(g.key) ? s(g.kind) + ':' + s(g.key) : ''; }
function meets(a, b){ return (a || []).some(x => (b || []).indexOf(x) >= 0); }
function sameDay(a, b){ const p = parts(a), q = parts(b); return p.y === q.y && p.mo === q.mo && p.d === q.d; }
/* may this go right now? → { ok, pair } or { ok: false, why: 'day' | 'week' | 'gap', at: when to look again } */
function room(st, o, t){
  const log = arr(st.pace.log), mine = log.filter(x => meets(x.w, o.who));
  if (o.key && mine.some(x => x.k === o.key && t - x.t < PAIR_MS)) return { ok: true, pair: true };   /* the text's e-mail (or the other way round): one message */
  if (o.auto) {
    if (mine.filter(x => sameDay(x.t, t)).length >= DAY_MAX) return { ok: false, why: 'day', at: nextRelease(Math.max(t, atCentral(parts(t).y, parts(t).mo, parts(t).d, START_H))) };
    if (!/(^|_)appt(_update|_cancel)?:/.test(o.key || '') && mine.filter(x => x.a && t - x.t < 7 * 86400000).length >= WEEK_MAX)   /* a changed / cancelled appointment is always told (still 1 a day) */ return { ok: false, why: 'week', at: nextRelease(Math.max(t, atCentral(parts(t).y, parts(t).mo, parts(t).d, START_H))) };
  }
  if (!o.free && t - (+st.pace.last || 0) < GAP_MS) return { ok: false, why: 'gap', at: t };
  return { ok: true };
}
function record(st, o, t){ st.pace.log = arr(st.pace.log).filter(x => t - x.t < 8 * 86400000).concat([{ t, w: o.who, k: o.key || undefined, a: o.auto ? 1 : undefined }]).slice(-3000); if (!o.free) st.pace.last = t; }
/* take a slot now (approvals release, the live automatic send): → { ok } or { ok: false, why, at }. peek = only look */
async function slot(o){
  if (off()) return { ok: true };
  const t = now(); let r = { ok: false, why: 'gap', at: t };
  if (quiet(t)) return { ok: false, why: 'hours', at: nextRelease(t) };
  if (o.peek) return room(load((await store.read()).v), o, t);
  await cas(st => { r = room(st, o, t); if (!r.ok || r.pair) return false; record(st, o, t); return true; });
  return r;
}
function decide(url, opts, ms){
  const hu = holdUntil(), t0 = ms == null ? now() : ms;
  if (hu > t0 && tag() !== 'override') { const c0 = classify(url, opts); if (c0 && c0.kind === 'sms') return c0; }
  if (off()) return null;
  const c = classify(url, opts); if (!c) return null;
  if (allowed()) return null;
  if (!quietFor(c, ms == null ? now() : ms)) return null;
  return c;
}

/* ── the queue: service-only store (gc_lead_inbox_kv, gc_kv until that table exists), compare-and-set ── */
function sbUrl(){ return s(process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''); }
function svc(){ return s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY); }
function rawFetch(){ const f = globalThis.fetch; return f && f.__gcRaw ? f.__gcRaw : f; }
function H(extra){ const k = svc(), h = { apikey: k, 'Content-Type': 'application/json' }; if (/^[\w-]+\.[\w-]+\.[\w-]+$/.test(k)) h.Authorization = 'Bearer ' + k; return Object.assign(h, extra || {}); }
let TABLE = null;
async function table(){
  if (TABLE) return TABLE;
  const r = await rawFetch()(sbUrl() + '/rest/v1/gc_lead_inbox_kv?select=key&limit=1', { headers: H() });
  if (r.ok) TABLE = 'gc_lead_inbox_kv';
  else if (r.status === 404 || /PGRST20|does not exist|schema cache/i.test(await r.text().catch(() => ''))) TABLE = 'gc_kv';
  else throw new Error('database unavailable (' + r.status + ')');
  return TABLE;
}
function mkStore(KEY){ return {
  async read(){
    const T = await table();
    const r = await rawFetch()(sbUrl() + '/rest/v1/' + T + '?select=value,updated_at&key=eq.' + KEY, { headers: H() });
    if (!r.ok) throw new Error('queue read ' + r.status);
    const rows = await r.json(); const row = Array.isArray(rows) && rows[0];
    let v = row ? row.value : null; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } }
    return { exists: !!row, v: v, at: row ? s(row.updated_at) : '' };
  },
  async write(cur, value){
    const T = await table(), at = new Date().toISOString();
    const r = cur.exists
      ? await rawFetch()(sbUrl() + '/rest/v1/' + T + '?key=eq.' + KEY + '&updated_at=eq.' + encodeURIComponent(cur.at), { method: 'PATCH', headers: H({ Prefer: 'return=representation' }), body: JSON.stringify({ value: value, updated_at: at }) })
      : await rawFetch()(sbUrl() + '/rest/v1/' + T, { method: 'POST', headers: H({ Prefer: 'return=minimal' }), body: JSON.stringify({ key: KEY, value: value, updated_at: at }) });
    if (!r.ok) { if (r.status >= 500) throw new Error('queue write ' + r.status); return false; }
    if (cur.exists) { const rows = await r.json().catch(() => []); return Array.isArray(rows) && rows.length > 0; }
    return true;
  }
}; }
const dbStore = mkStore(KEY);
let store = dbStore;
function load(v){ const o = v && typeof v === 'object' && !Array.isArray(v) ? v : {}, p = o.pace && typeof o.pace === 'object' ? o.pace : {}; return { items: arr(o.items), notices: o.notices === true ? true : undefined, pace: { last: +p.last || 0, log: arr(p.log) } }; }
/* change(state) → false/undefined = nothing to write */
async function cas(change){
  for (let i = 0; i < 6; i++) {
    const cur = await store.read();
    const st = load(cur.v && JSON.parse(JSON.stringify(cur.v)));
    const r = change(st);
    if (r === false || r === undefined) return { ok: true, unchanged: true, state: st };
    const t = now();
    st.items = st.items.filter(x => !(/^(sent|failed|skipped)$/.test(x.status) && t - Date.parse(x.doneAt || x.heldAt || 0) > KEEP_MS)).slice(-MAX_ITEMS);
    if (await store.write(cur, st)) return { ok: true, state: st };
    await new Promise(res => setTimeout(res, 80 + Math.floor(Math.random() * 300)));
  }
  throw new Error('the customer queue was busy');
}

function clicked(){ if (isAuto()) return false; if (massClass() === 'person' || massClass() === 'typed') return true; try { return require('./mailguard.js').staffPressed(); } catch (e) { return false; } }
function newId(){ return 'cq_' + now().toString(36) + Math.random().toString(36).slice(2, 8); }
/* store a held send; → { id, releaseAt } (throws when it cannot be stored — the caller then does NOT send) */
async function hold(c, extra){
  const t = now(), c0 = ctx(), meta = Object.assign({}, (c0 && c0.meta) || {}, (extra && extra.meta) || {}, !(c0 && c0.meta && (c0.meta.self || c0.meta.made)) && clicked() ? { click: 1 } : {}), rule = meta.manual || subCtx() ? 'post' : 'cust', au = isAuto(), ak = autoKind();
  const wait = extra && extra.at ? +extra.at : quietFor(c, t) ? (rule === 'post' ? nextPost(t) : nextRelease(t)) : 0;
  const item = { id: newId(), kind: c.kind, to: s(c.to).slice(0, 300), from: s(c.from).slice(0, 40), body: c.kind === 'sms' ? s(c.body).slice(0, 1600) : undefined, media: c.kind === 'sms' && Array.isArray(c.media) && c.media.length ? c.media.slice(0, 3) : undefined,
    payload: c.kind === 'sms' ? undefined : c.payload, heldAt: iso(t), releaseAt: iso(Math.max(wait, Date.parse(s(meta.holdUntil)) || 0) || nextRelease(t)), status: 'held', tries: 0, meta: meta,   /* patch PHONETEXT: holdUntil (never before 7 AM Central) */
    rule: rule, auto: au || (extra && extra.auto) || undefined, autoKind: ak ? s(ak.kind) : undefined, expiresAt: ak && isFinite(ak.expiresAt) ? iso(ak.expiresAt) : s(meta.expiresAt) || undefined, who: whoOf(c, meta), key: keyOf(meta) || undefined, why: extra && extra.why ? s(extra.why) : undefined, stopped: extra && extra.stopped ? iso(t) : undefined };
  await cas(st => { st.items.push(item); return true; });
  return { id: item.id, releaseAt: item.releaseAt };
}
/* the answer the caller gets for a held send (looks like the provider's "queued") */
function heldResponse(c, h){
  const body = c.kind === 'sms' ? { sid: 'SMheld' + h.id.slice(3), status: 'queued' } : c.kind === 'email_batch' ? { data: (Array.isArray(c.payload) ? c.payload : [0]).map((_, i) => ({ id: 'held-' + h.id + '-' + i })) } : { id: 'held-' + h.id };
  Object.assign(body, { held: { id: h.id, releaseAt: h.releaseAt, say: subCtx() ? POST_SAY : isAuto() ? TEXT_SAY : SAY } });
  const headers = { 'Content-Type': 'application/json', 'x-gc-held': '1', 'x-gc-held-id': h.id, 'x-gc-release-at': h.releaseAt };
  const status = c.kind === 'sms' ? 201 : 200;
  if (typeof Response === 'function') return new Response(JSON.stringify(body), { status, headers });
  return { ok: true, status, headers: { get: k => headers[k] || headers[s(k).toLowerCase()] || null }, json: async () => body, text: async () => JSON.stringify(body) };
}
/* the guard: called by pause.js for every request (after the data-entry check); null → send it now */
async function guard(url, opts){
  const c = decide(url, opts);
  let ex = null;
  if (!c) {
    /* patch CUST95: 9 AM–5 PM — an automatic customer message takes a slot (else it waits its turn); a person's own is only written down */
    if (off() || allowed() || subCtx()) return null;
    const cl = classify(url, opts); if (!cl) return null;
    const m = (ctx() || {}).meta || {}, o = { who: whoOf(cl, m), key: keyOf(m), auto: isAuto() };
    if (!o.auto) { if (tag() === 'customer' && !m.answer && !ANSWER[s((autoKind() || {}).kind)]) { try { await cas(st => { record(st, Object.assign(o, { free: true }), now()); return true; }); } catch (e) {} } return null; }
    let r; try { r = await slot(o); } catch (e) { r = null; }
    if (r && r.ok) return null;
    if (!r) ex = { error: 1 }; else ex = { at: r.at, why: r.why };
    return holdIt(cl, ex);
  }
  return holdIt(c, null);
}
/* PERSONWALL: the limit per person (or a stop by the guard) met an automatic customer message → it waits for its next turn instead of being lost.
   Never: a sub's, staff, one that comes from the queue already (that one is kept there), what nobody marked as automatic (its sender hears "not sent") */
async function holdStopped(url, opts, at, stopped){
  const m = (ctx() || {}).meta || {}, c = classify(url, opts); if (!c || off() || subCtx() || m.own || tag() === 'release' || tag() === 'override' || !(autoKind() || isAuto())) return null;
  return holdIt(c, { at: Date.parse(at) || nextRelease(now()), why: 'limit', stopped: stopped, auto: true });
}
async function holdIt(c, ex){
  try {
    if (ex && ex.error) throw new Error('the limit could not be read');
    const h = await hold(c, ex);
    try { console.log('[custquiet] held ' + c.kind + ' until ' + h.releaseAt + ' (' + h.id + ')'); } catch (e) {}
    return heldResponse(c, h);
  } catch (e) {
    try { console.log('[custquiet] could not queue a ' + c.kind + ' (' + s(e && e.message) + ') — not sent'); } catch (e2) {}
    const body = { error: 'Customer hours (9 AM–5 PM): the send could not be queued, so it was NOT sent. Try again.', held: false };
    if (typeof Response === 'function') return new Response(JSON.stringify(body), { status: 503, headers: { 'Content-Type': 'application/json' } });
    return { ok: false, status: 503, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) };
  }
}
/* read a held answer back (missed-call.js sendSms) */
function heldOf(res){ try { if (res && res.headers && res.headers.get && res.headers.get('x-gc-held') === '1') return { id: s(res.headers.get('x-gc-held-id')), releaseAt: s(res.headers.get('x-gc-release-at')) }; } catch (e) {} return null; }


/* ── patch NOMASS (owner 12/23: "never think it's ok to mass email or text anyone, don't let that happen") ──
   THE rule every text / e-mail to an outside person passes (pause.js calls mass() before every other outbound count): the same or
   near-same message going to more than a handful of different people is stopped, and the rest wait as ONE ✅ Approvals card for an Admin or
   the office — whatever sent it (a scheduled job, a backlog, a loop, a restored list, the end of data-entry mode, a click).
     nobody pressed Send for each one (automations, scheduled jobs, anything not marked) and the same typed words → 5 people an hour, 12 a day
     a staff member's own click (an estimate, a bid invite, an approval) → 12 people an hour, 40 a day
     answers to people who wrote or called us first → 20 an hour
   Never counted: staff, emergencies, sign-in / reset codes, one admin "Send now", what the card's approval lets go.
   The ledger is one shared row (compare-and-set), so two functions at once cannot both take the last place. Ledger unreadable → nothing goes
   by itself (503, the caller tries again later); a person's own message to one person still goes (this server's own count still limits it). */
const MASS_KEY = 'gc_send_mass', MASS = { strict: [5, 12], person: [12, 40], answer: [20, 80] }, MASS_KEEP = 100, HR = 3600000, DAY = 86400000;
let massStore = null, massMem = { c: [] }, massCard = null;
const personAls = new (require('async_hooks').AsyncLocalStorage)();
/* a staff member's own click: their whole request runs inside. box.held = how many of its messages now wait on the card */
function byPerson(fn){ return personAls.run({ person: true, held: 0, up: personAls.getStore() }, fn); }
function massBox(fn){ const up = personAls.getStore() || {}; return personAls.run({ person: !!up.person, held: 0, up: personAls.getStore() }, async () => { const r = await fn(), b = personAls.getStore(); return { result: r, held: b.held, ids: b.ids || [] }; }); }
function personWrap(h){ return function(event, c){ return byPerson(async () => { const r = await h(event, c), n = (personAls.getStore() || {}).held;
  if (n && r && typeof r.body === 'string') { try { const j = JSON.parse(r.body); if (j && typeof j === 'object' && !Array.isArray(j)) { j.massHeld = n; j.massSay = MASS_SAY(n); r.body = JSON.stringify(j); } } catch (e) {} } return r; }); }; }
function MASS_SAY(n){ return '✋ ' + n + (n === 1 ? ' message waits' : ' messages wait') + ' on ✅ Approvals — the same message was going to many people'; }
function massClass(){
  const m = (ctx() || {}).meta || {}, a = autoKind();
  if (m.answer) return 'answer';
  if (a || m.mainFive || m.apptWelcome || m.auto) return 'strict';
  try { if (require('./mailguard.js').ctxKind()) return 'strict'; } catch (e) {}
  if (tag() === 'manual' || m.manual) return 'typed';
  const p = personAls.getStore(); return (p && p.person) || m.person ? 'person' : 'strict';
}
let SHELL_W = null;
function words(v){ const o = []; s(v).toLowerCase().replace(/<(style|script)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/g, ' ').replace(/https?:\/\/\S+|\S+@\S+|\S*#t=\S*/g, ' ').split(/[^\p{L}\p{N}']+/u).forEach(w => { if (w.length > 1 && !/\d/.test(w) && o.indexOf(w) < 0) o.push(w); }); return o; }
function sigOf(lk, opts){
  let t = '', shell = false;
  if (lk === 'sms') { try { t = s(new URLSearchParams(bodyText(opts)).get('Body')); } catch (e) {} }
  else { let j = null; try { j = JSON.parse(bodyText(opts)); } catch (e) {} const m = Array.isArray(j) ? j[0] : j; t = s(m && m.subject) + ' ' + s(m && (m.html || m.text)); shell = /data-gc-shell=/.test(t); }
  let w = words(t);
  if (shell) { if (!SHELL_W) { try { SHELL_W = words(require('./brand.js').shell('', { sender: false })); } catch (e) { SHELL_W = []; } } w = w.filter(x => SHELL_W.indexOf(x) < 0); }
  const h = v => { let a = 5381; for (let i = 0; i < v.length; i++) a = ((a * 33) ^ v.charCodeAt(i)) >>> 0; return (a % 1679616).toString(36); };
  return w.slice(0, 50).map(h);
}
function near(a, b){ if (!a.length || !b.length) return a.length === b.length ? 1 : 0; const B = new Set(b); let i = 0; new Set(a).forEach(x => { if (B.has(x)) i++; }); return i / (new Set(a).size + B.size - i); }
function toOf(lk, opts){   /* the people of one request; one e-mail to a company's few addresses = one person */
  const out = v => { const l = v.filter(a => a.indexOf('@') > 0 && !STAFF_DOMAIN.test(a.split('@')[1] || '')); return l.length > 5 ? l : l.slice(0, 1); };
  if (lk === 'sms') { let d = ''; try { d = ph10(new URLSearchParams(bodyText(opts)).get('To')); } catch (e) {} return d ? ['t:' + d] : []; }
  let j = null; try { j = JSON.parse(bodyText(opts)); } catch (e) {}
  return Array.from(new Set([].concat.apply([], (Array.isArray(j) ? j : [j]).map(m => out(addrs(m && m.to).concat(addrs(m && m.cc), addrs(m && m.bcc)))))));
}
function kindKey(){ const m = (ctx() || {}).meta || {}, a = autoKind(); return s((a && a.kind) || s(m.mainFive || m.msgKey || (m.apptWelcome ? 'welcome:' : '')).split(/[:|]/)[0]); }
/* one step on the ledger → { ok } or { ok: false, id, card } */
function massStep(st, q, t){
  st.c = arr(st.c).filter(c => t - c.t < 26 * HR).slice(-150);
  const lim = MASS[q.cls === 'typed' ? 'strict' : q.cls], min = q.cls === 'typed' ? 0.8 : 0.6;
  let c = null, best = 0;
  st.c.forEach(x => { if (x.lk !== q.lk || (x.cls === 'typed') !== (q.cls === 'typed')) return; const n = q.kind && x.k === q.kind ? 1.1 : near(x.w, q.w); if (n >= min && n > best) { best = n; c = x; } });
  if (!c) { c = { id: 'm' + t.toString(36) + Math.random().toString(36).slice(2, 6), lk: q.lk, k: q.kind || undefined, cls: q.cls, w: q.w, p: [], t: t }; st.c.push(c); }
  c.p = c.p.filter(x => t - x[0] < DAY); c.t = t;
  const fresh = q.to.filter(a => !c.p.some(x => x[1] === a)), hour = c.p.filter(x => t - x[0] < HR && q.to.indexOf(x[1]) < 0).length;
  if (q.release && hour + q.to.length > lim[0] && c.p.length + fresh.length <= lim[1]) return { ok: false, wait: true };   /* a waiting one: not this hour */
  if (hour + q.to.length > lim[0] || c.p.length + fresh.length > lim[1]) { c.held = (c.held || 0) + 1; if (!c.card) c.card = 'appr_mass_' + c.id; return { ok: false, id: c.id, card: c.card }; }
  c.p = c.p.filter(x => q.to.indexOf(x[1]) < 0).concat(q.to.map(a => [t, a])); return { ok: true, id: c.id };
}
function massRow(){ return massStore || (massStore = mkStore(MASS_KEY)); }
async function massCas(fn){
  if (!svc() && massStore === null) throw new Error('no service key');
  for (let i = 0; i < 14; i++) {
    const cur = await massRow().read(), st = cur.v && typeof cur.v === 'object' && !Array.isArray(cur.v) ? JSON.parse(JSON.stringify(cur.v)) : { c: [] }, r = fn(st);
    if (await massRow().write(cur, st)) return r;
    await new Promise(res => setTimeout(res, 20 + Math.floor(Math.random() * 120 * (i + 1))));
  }
  throw new Error('the send ledger was busy');
}
/* pause.js: lk 'sms' | 'email' | 'batch' → null (go on) or the answer to give (it did not go) */
const MASS_FREE = { staff: 1, emergency: 1, reply: 1, override: 1, release: 1, insurer: 1 };
function massOff(){ return s(process.env.MASS_GUARD_OFF) === '1'; }
async function mass(lk, opts, info){
  if (massOff() || !lk || (info && info.staffOnly) || MASS_FREE[tag()] || ((ctx() || {}).meta || {}).massOk) return null;
  const m = (ctx() || {}).meta || {}; if (m.emergency || m.oncall) return null;
  const to = toOf(lk, opts); if (!to.length) return null;
  const cls = massClass(), q = { lk: lk, cls: cls, kind: cls === 'strict' ? kindKey() : '', w: sigOf(lk, opts), to: to }, t = now();
  const mem = massStep(massMem, q, t);   /* this server's own count: holds even when the ledger cannot be read */
  let r = null; try { r = await massCas(st => massStep(st, q, t)); } catch (e) { r = null; try { console.log('[nomass] ledger: ' + s(e && e.message)); } catch (x) {} }
  if (r && r.ok) return null;
  if (!r && mem.ok && (cls === 'person' || cls === 'typed')) return null;   /* a person's own message to one person still goes */
  if (!r) return refuse('The send limit could not be read, so it was NOT sent. It is tried again later.');
  const c = lk === 'sms' ? classify('https://api.twilio.com/Messages.json', { method: 'POST', body: bodyText(opts) }) : massItem(lk, opts);
  let h = null; try { h = await holdMass(c, r, cls, to); } catch (e) { h = null; }
  if (!h) return refuse('The same message was going to many people — it was NOT sent.');
  { let b = personAls.getStore(); while (b) { b.held = (b.held || 0) + 1; b.ids = (b.ids || []).concat([{ id: h.id, dup: h.dup === true }]); b = b.up; } }
  try { await syncMassCard(r.id, r.card, h.n); } catch (e) { try { console.log('[nomass] card: ' + s(e && e.message)); } catch (x) {} }
  try { console.log('[nomass] held (' + cls + ', ' + lk + ') #' + h.n + ' of ' + r.card); } catch (e) {}
  const res = heldResponse(c, { id: h.id, releaseAt: iso(nextRelease(t)) }); try { res.headers.set('x-gc-mass', '1'); } catch (e) {} return res;
}
function massItem(lk, opts){ const j = JSON.parse(bodyText(opts)), l = Array.isArray(j) ? j : [j]; return { kind: lk === 'batch' ? 'email_batch' : 'email', payload: j, to: l.map(x => addrs(x && x.to).join(', ')).join('; ') }; }
function refuse(why){ const body = { error: why, held: false }; if (typeof Response === 'function') return new Response(JSON.stringify(body), { status: 503, headers: { 'Content-Type': 'application/json', 'x-gc-mass': 'refused' } }); return { ok: false, status: 503, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) }; }
/* keep it with the others of the same card: at most 100 (the rest of a runaway is dropped and only counted) */
async function holdMass(c, r, cls, to){
  const t = now(), c0 = ctx(), meta = Object.assign({}, (c0 && c0.meta) || {}), sub = subCtx(), ak = autoKind(), big = JSON.stringify(c.payload || '').length > 400000; let out = null;
  await cas(st => {
    out = null; const same = st.items.filter(x => x.mass === r.id && x.status === 'mass'), dup = same.find(x => meets(x.massTo, to));
    if (dup) { out = { id: dup.id, n: same.length, dup: true }; return false; }
    if (same.length >= MASS_KEEP || big) { out = null; return false; }
    const item = { id: newId(), kind: c.kind, to: s(c.to).slice(0, 300), from: s(c.from).slice(0, 40), body: c.kind === 'sms' ? s(c.body).slice(0, 1600) : undefined, media: c.media, payload: c.kind === 'sms' ? undefined : c.payload,
      heldAt: iso(t), releaseAt: iso(t), status: 'mass', mass: r.id, massTo: to, tries: 0, meta: Object.assign(meta, sub ? { sub: true } : {}), rule: sub || meta.manual ? 'post' : 'cust', auto: isAuto() || undefined, autoKind: ak ? s(ak.kind) : undefined, tag0: tag() || undefined,
      expiresAt: ak && isFinite(ak.expiresAt) ? iso(ak.expiresAt) : s(meta.expiresAt) || undefined, who: whoOf(c, meta), key: keyOf(meta) || undefined };
    st.items.push(item); out = { id: item.id, n: same.length + 1 }; return true;
  });
  return out;
}
/* the ONE card (made at the first held one; its number is right after every one: patch SENTFAIL) */
async function syncMassCard(id, card, n, force){
  const its = (await list()).filter(x => x.mass === id && x.status === 'mass'); if (!its.length) return;
  if (massCard) return massCard({ id: card, mass: id, items: its });
  const C = require('../portal.js')._core, x0 = its[0], sms = x0.kind === 'sms', m0 = Array.isArray(x0.payload) ? x0.payload[0] : x0.payload || {}, at = iso(now()), esc = v => s(v).replace(/[&<>"]/g, k => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[k]));
  const names = its.map(x => s(x.to)).slice(0, 40), title = '✋ The same ' + (sms ? 'text' : 'e-mail') + ' to ' + its.length + ' more ' + (its.length === 1 ? 'person' : 'people') + ' — send it?';
  const html = '<p><b>Stopped: the same or nearly the same message was going to many people.</b> The first few went; these ' + its.length + ' wait here. Approve → they go one after another (customers 9 AM–5 PM, a few minutes apart). Don\'t send → nobody gets it.</p><p><b>The message:</b></p><blockquote>' + (sms ? esc(x0.body) : '<b>' + esc(m0.subject) + '</b><br>' + esc(words(s(m0.html || m0.text)).slice(0, 60).join(' '))) + '</blockquote><p><b>To:</b> ' + names.map(esc).join('; ') + (its.length > 40 ? ' and ' + (its.length - 40) + ' more' : '') + '</p>';
  const is = x => s(x && x.id) === card;
  await C.kvListUpdate(C.AQ_KEY, l => { const x = l.find(is); if (x && x.status !== 'waiting') { return null; } if (x && x.title === title) return null;
    if (x) { x.title = title; x.html = html; x.updatedAt = at; } else l.push({ id: card, kind: 'mass_hold', title, jobId: '', jobName: '', pm: '', pmEmail: '', channel: 'none', to: '', subject: title, html, text: title, attachments: [], steps: ['admin'], step: 'admin', approvals: [], officeOk: true, status: 'waiting', createdAt: at, updatedAt: at, adminSince: at, priority: 'high', urgency: 'high', meta: { mass: id, neverAuto: true, note: 'Nothing on this card is sent until an Admin or the office approves it.' } });
    return { list: l, check: l2 => l2.some(is) }; });
}
/* a waiting message is counted again when it goes (a restored list, days of backlog): '' go · 'wait' not this hour / unreadable · 'card' */
async function massAgain(x){
  if (massOff() || !x || (x.meta && x.meta.massOk)) return '';
  const lk = x.kind === 'sms' ? 'sms' : x.kind === 'email_batch' ? 'batch' : 'email', body = lk === 'sms' ? new URLSearchParams({ To: s(x.to), Body: s(x.body) }).toString() : JSON.stringify(x.payload || {});
  const to = toOf(lk, { body }), m = x.meta || {}; if (!to.length) return '';
  let r; try { r = await massCas(st => massStep(st, { lk, cls: m.manual ? 'typed' : x.auto || (ruleIt(x) === 'post' && !m.person) ? 'strict' : m.answer ? 'answer' : 'person', kind: x.auto ? s(x.key || x.autoKind).split(/[:|]/)[0] : '', w: sigOf(lk, { body }), to, release: true }, now())); } catch (e) { return m.manual ? '' : 'wait'; }
  if (r.ok) return ''; if (r.wait) return 'wait';
  let n = 0; await cas(st => { const y = st.items.find(z => z.id === x.id); if (!y) return false; y.status = 'mass'; y.mass = r.id; y.massTo = to; y.heldAt = iso(now()); delete y.claim; delete y.claimAt; n = st.items.filter(z => z.mass === r.id && z.status === 'mass').length; return true; });
  try { await syncMassCard(r.id, r.card, n); } catch (e) {}
  return 'card';
}
function unclaim(st, id){ const y = st.items.find(z => z.id === id); if (y && y.status === 'sending') { delete y.claim; delete y.claimAt; y.status = 'held'; } }
/* the 5-minute run: a card that could not be written then is written now, its number is right */
async function massSweep(){ const by = {}; (await list()).forEach(x => { if (x.status === 'mass') by[x.mass] = (by[x.mass] || 0) + 1; }); for (const id of Object.keys(by)) { try { await syncMassCard(id, 'appr_mass_' + id, by[id], true); } catch (e) {} } return Object.keys(by).length; }
/* the card was approved (portal.js aqSend) → its messages take their turn */
async function massApprove(id){ let n = 0; await cas(st => { n = 0; st.items.forEach(x => { if (x.mass !== id || x.status !== 'mass') return; x.status = 'held'; x.releaseAt = iso(now()); x.meta = Object.assign({}, x.meta, { massOk: true }); n++; }); return n > 0; }); await massNew(id); return n; }
/* decided: a later flood of the same message is a new card */
async function massNew(id){ try { await massCas(st => { const c = arr(st.c).find(x => x.id === id); if (c) { delete c.card; c.id = c.id.split('_')[0] + '_' + now().toString(36); } return true; }); } catch (e) {} }
/* patch SENTFAIL: "↩ Undo" on an invoice that waits here: its message comes off the list → true; one already on its way or gone stays → false. An empty ✋ card is closed, the others get the right number */
async function takeBack(ids, why){
  let gone = false, left = {}; const r = await cas(st => { gone = false; left = {}; const l = st.items.filter(x => ids.indexOf(x.id) >= 0); if (l.some(x => /^(sending|sent)$/.test(x.status))) { gone = true; return false; }
    let n = 0; l.forEach(x => { if (!/^(mass|held)$/.test(x.status)) return; if (x.status === 'mass') left[x.mass] = 0; x.status = 'skipped'; x.error = why; x.doneAt = iso(now()); delete x.claim; n++; });
    st.items.forEach(x => { if (x.status === 'mass' && left[x.mass] !== undefined) left[x.mass]++; }); return n > 0; });
  if (gone) return false; if (!r || !r.ok) return null;
  for (const id of Object.keys(left)) { try { if (left[id]) await syncMassCard(id, 'appr_mass_' + id, left[id]); else { const C = require('../portal.js')._core, at = iso(now()), is = x => x && s((x.meta || {}).mass) === id && x.status === 'waiting';
    await C.kvListUpdate(C.AQ_KEY, l => { const y = l.filter(is); if (!y.length) return null; y.forEach(x => { x.status = 'rejected'; x.rejectedBy = 'GrayCo'; x.rejectedAt = x.updatedAt = at; x.reason = 'nothing waits on it any more'; }); return { list: l, check: l2 => !l2.some(is) }; }); await massNew(id); } } catch (e) {} }
  return true;
}
/* patch NEWONLY: the start day — what was held before it never goes. A person's own scheduled text (rule 'post') and subs stay. → the list for the office */
async function dropBefore(ms, why){
  let l = []; const go = () => cas(st => { l = []; st.items.forEach(x => { if (!/^(held|mass)$/.test(x.status) || ruleIt(x) !== 'cust' || Date.parse(x.heldAt || 0) >= ms) return;
    l.push({ at: x.heldAt, who: x.to, what: x.kind === 'sms' ? s(x.body) : s((x.payload || {}).subject), inv: (/^ctext_invoice:inv\|(.+)$/.exec(s(x.key)) || [])[1] }); x.status = 'skipped'; x.error = why; x.doneAt = iso(now()); delete x.claim; }); return l.length > 0; });
  const had = (await list()).some(x => /^(held|mass)$/.test(x.status) && ruleIt(x) === 'cust' && Date.parse(x.heldAt || 0) < ms); if (had) { await go(); try { await massSweep(); } catch (e) {} } return l;
}
async function massReject(id){ let n = 0; await cas(st => { n = 0; st.items.forEach(x => { if (x.mass !== id || x.status !== 'mass') return; x.status = 'skipped'; x.error = 'not approved'; x.doneAt = iso(now()); n++; }); return n > 0; }); await massNew(id); return n; }

/* ── sending a held item (the release and "Send now") ── */
async function sendItem(x){
  const f = globalThis.fetch;   /* through the data-entry guard: paused at 7 AM → nothing goes */
  if (x.kind === 'sms') {
    const sid = s(process.env.TWILIO_ACCOUNT_SID), tok = s(process.env.TWILIO_AUTH_TOKEN);
    if (!sid || !tok) return { ok: false, retry: false, error: 'texting is not set up' };
    const r = await f('https://api.twilio.com/2010-04-01/Accounts/' + encodeURIComponent(sid) + '/Messages.json', { method: 'POST',
      headers: { Authorization: 'Basic ' + Buffer.from(sid + ':' + tok).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' },
      body: (function(){ const fm = new URLSearchParams({ To: x.to, From: x.from || s(process.env.TWILIO_FROM), Body: s(x.body) }); (Array.isArray(x.media) ? x.media : []).forEach(u => fm.append('MediaUrl', s(u))); return fm.toString(); })() });   /* patch ESTSEND: + the held PDF (MMS) */
    let sid1 = ''; if (r.ok && !pausedOf(r)) { try { sid1 = s((await r.clone().json()).sid); } catch (e) {} }   /* patch LEADVET: which text it was (did it arrive?) */
    return Object.assign({ ok: !!r.ok, retry: !r.ok && r.status >= 500, status: r.status, paused: pausedOf(r), why: keptWhy(r) }, sid1 ? { sid: sid1 } : {}, require('./personwall.js').capped(r));
  }
  const key = s(process.env.RESEND_API_KEY);
  if (!key) return { ok: false, retry: false, error: 'e-mail is not set up' };
  const r = await f('https://api.resend.com/emails' + (x.kind === 'email_batch' ? '/batch' : ''), { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify(x.payload) });
  return Object.assign({ ok: !!r.ok, retry: !r.ok && r.status >= 500, status: r.status, paused: pausedOf(r), why: keptWhy(r) }, require('./personwall.js').capped(r));
}
/* patch HELDBLOCK: one of our own guards kept a waiting message back (blocked sub, contact switched off, the same mail again): nothing left, so it is not "sent" */
function keptWhy(r){ try { const h = n => s(r.headers.get(n)) === '1'; return h('x-gc-sub-blocked') ? 'not sent (this address or number belongs to a blocked sub)' : h('x-gc-contact-off') ? 'not sent (messages to this contact are switched off)' : h('x-gc-guard') ? 'not sent (the CRM kept it back as a repeat)' : ''; } catch (e) { return ''; } }
function pausedOf(r){ try { return !!(r && r.headers && r.headers.get && (s(r.headers.get('x-gc-paused')) === '1' || s(r.headers.get('x-gc-golive')) === 'skipped' || keptWhy(r))); } catch (e) { return false; } }   /* GOLIVE2: or refused as "before go-live" */   /* _lib/pause.js skipped it (data-entry mode) */
/* patch PERSONWALL (owner 12/24: "do not text or email people too much"): the automatic e-mails that wait for ONE address go together as one
   e-mail when its turn comes (a property manager with 10 jobs: one e-mail with every job's notice, not one a day until the rest is dropped).
   Only automatic e-mails to the same single address from the same sender; never an appointment, news with an unsubscribe line, or one whose text goes with it. */
const GROUP_MAX = 20;
function grouping(){ return s(process.env.CUST_GROUP_MAIL) === '1'; }   /* OFF until the owner said yes to this e-mail (Netlify CUST_GROUP_MAIL=1). Off: one a day in turn; what waited 3 days goes on the portal page (cust-release.js) */
function canGroup(x){ const p = x && x.payload; return !!(x && x.auto && x.kind === 'email' && ruleIt(x) === 'cust' && p && !Array.isArray(p) && addrs(p.to).length === 1 && !addrs(p.cc).length && !addrs(p.bcc).length && p.html && !/appt/.test(s(x.key || x.autoKind)) && !Object.keys(p.headers || {}).some(k => /^list-/i.test(k))); }
function groupWith(x, due){
  if (!canGroup(x)) return []; const P = x.payload, a = addrs(P.to)[0], m = x.meta || {}; let size = JSON.stringify(P).length, files = arr(P.attachments).length;
  return due.filter(y => { if (y === x || !canGroup(y) || addrs(y.payload.to)[0] !== a || s(y.payload.from) !== s(P.from) || !!(y.meta || {}).mainFive !== !!m.mainFive || (y.key && due.some(z => z !== y && z.key === y.key && z.kind !== 'email' && meets(z.who, y.who)))) return false;
    const n = JSON.stringify(y.payload).length, f = arr(y.payload.attachments).length; if (size + n > 8e6 || files + f > 10) return false; size += n; files += f; return true; }).slice(0, GROUP_MAX - 1);
}
function innerOf(h){ h = s(h); const m = /<tr><td style="padding:22px 24px;[^"]*">([\s\S]*)<\/td><\/tr><tr><td style="background:[^"]*;padding:14px 24px/.exec(h); if (m) return m[1]; const b = /<body[^>]*>([\s\S]*?)<\/body>/i.exec(h); return b ? b[1] : h; }
function groupItem(l){
  if (l.length < 2) return l[0];
  const esc = v => s(v).replace(/[&<>"]/g, k => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[k])), P = l[0].payload, files = [].concat.apply([], l.map(x => arr(x.payload.attachments)));
  /* the same project manager on every job: name and numbers once, at the end */
  const SIG = /<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0 0;border-top:1px solid #E5E0D3;[\s\S]*?<\/table>/g, body = l.map(x => innerOf(x.payload.html)), sigs = body.map(b => (b.match(SIG) || []).join('')), one = sigs[0] && sigs.every(v => v === sigs[0]) ? sigs[0] : '';
  const html = '<p>To keep your inbox light, here are ' + l.length + ' updates from GrayCo in one e-mail:</p><ol style="padding-left:20px">' + l.map(x => '<li>' + esc(x.payload.subject) + '</li>').join('') + '</ol>'
    + l.map((x, i) => '<div style="border-top:2px solid #D4A017;margin-top:22px;padding-top:12px"><p style="font-size:17px;font-weight:bold;margin:0 0 8px">' + (i + 1) + '. ' + esc(x.payload.subject) + '</p>' + (one ? body[i].replace(SIG, '') : body[i]) + '</div>').join('') + (one ? '<div style="border-top:2px solid #D4A017;margin-top:22px">' + one + '</div>' : '');
  return Object.assign({}, l[0], { payload: Object.assign({}, P, { subject: l.length + ' updates from GrayCo', html: require('./brand.js').shell(html, { sender: false }), text: undefined, attachments: files.length ? files : undefined }) });
}
let sender = sendItem;
let afterSend = null;   /* hook (cust-release.js): a released text's Job Messages line loses its "Scheduled" label */

/* patch INVITEAUTO: the new-job portal invite held overnight keeps its data-entry pass (meta.portalInvite) when it is released at 7 AM —
   without it the release ran with no pass and data-entry mode skipped it. Only that key; nothing else of the stored meta is carried. */
function passMeta(m){ return m && typeof m === 'object' && (m.mainFive || m.massOk || m.click || m.person || m.manual || m.own || m.self || m.made || m.welcomeAppr || m.apptWelcome || m.vet) ? { vet: m.vet, signup: m.signup /* SIGNUPHOME */, answer: m.vet || m.signup ? 1 : undefined /* LEADVET: the answer to their own request */, apptWelcome: m.apptWelcome /* a welcome that waited for its turn still passes data-entry mode */, own: m.own ? 1 : undefined, self: m.self, made: m.made /* NEWONLY */, welcomeAppr: m.welcomeAppr, friend: /^friend_text:/.test(s(m.msgKey)) ? 1 : undefined /* REFTEXT */, mainFive: m.mainFive, massOk: m.massOk, click: m.click || m.person || m.manual ? 1 : undefined } : undefined; }   /* PERSONWALL: click = a person pressed Send; it stays a person's message when it goes in the morning */   /* patch CUSTTEXT3: a main-5 send held overnight still passes data-entry mode at the 7 AM release */
/* claim → send → mark. Only items this run claimed are sent; a claimed item is never sent by anyone else. */
async function sendClaimed(claimed, how, together){   /* together: these go as ONE e-mail */
  const out = [];
  if (together && claimed.length > 1) { const l = claimed; claimed = [Object.assign(groupItem(l), { all: l })]; }
  for (const x of claimed.sort((a, b) => s(a.heldAt).localeCompare(s(b.heldAt)) || s(a.id).localeCompare(s(b.id)))) {
    /* patch GOLIVE2: a send held before the go-live cutoff is never released after it (pause.js refuses it: "skipped: before go-live") */
    let GLs = null; try { GLs = require('./golive.js'); } catch (e) { GLs = null; }
    const how1 = how === 'release' && x.meta && x.meta.manual ? 'manual' : how;   /* patch PHONETEXT: a person's own scheduled text is still theirs at release (data-entry mode lets it go) */
    let r; try { r = await run(how1, () => GLs ? GLs.withSource(x.heldAt, () => sender(x), 'held send') : sender(x), passMeta(x.auto || x.autoKind ? Object.assign({ own: 1 }, x.meta) : x.meta)); } catch (e) { r = { ok: false, retry: false, error: s(e && e.message) }; }
    const all = x.all || [x];
    await cas(st => { let hit = false; all.forEach(x1 => {
      const y = st.items.find(z => z.id === x1.id); if (!y || y.claim !== x1.claim) return; hit = true;
      if (r.capped) { const i = st.pace.log.map(z => meets(z.w, x1.who || []) && now() - z.t < 600000).lastIndexOf(true); if (i > -1) st.pace.log.splice(i, 1);   /* it did not go: its turn of today is given back */
        y.status = 'held'; y.releaseAt = r.retryAt || iso(nextRelease(now())); y.error = s(r.error); if (/stopped in Security/.test(y.error)) { y.stopped = y.stopped || iso(now()); y.releaseAt = iso(now() + 3600e3); } delete y.claim; return; }   /* the limit per person: it waits for the next day, never lost, never "sent" */
      y.tries = (y.tries || 0) + 1;
      if (r.ok) { delete y.error; y.status = r.paused ? 'skipped' : 'sent'; y.doneAt = iso(now()); y.how = how; if (r.paused) y.error = r.why || 'not sent (data-entry mode / before go-live)'; }
      else if (r.retry && y.tries < MAX_TRIES) { y.status = 'held'; y.error = s(r.error || r.status); }
      else { y.status = 'failed'; y.doneAt = iso(now()); y.error = s(r.error || r.status || 'not sent'); }
      delete y.claim; }); return hit; });
    for (const x1 of all) { if (r.sid) x1.sid = r.sid; if (r.ok && !r.paused && afterSend) { try { await afterSend(x1, how); } catch (e) {} } out.push({ id: x1.id, kind: x1.kind, ok: !!r.ok, paused: !!r.paused, capped: r.capped ? true : undefined }); }
  }
  return out;
}
/* what is due: subs' and people's own scheduled texts all go (7 AM–7 PM, as before); customers ONE message per run, GAP_MS apart
   (its e-mail / text with the same key goes with it) — appointment notices first, then what a person sent, then the oldest.
   Idempotent: a claimed item is never taken twice; a second run at once finds no slot. */
function ruleIt(x){ return x.rule || (x.meta && x.meta.manual ? 'post' : 'cust'); }
function prio(x){ const k = s(x.key || x.autoKind); return /appt/.test(k) ? 0 : !x.auto ? 1 : 2; }
let staleFn = null, dropFn = null, stopFn = null;
/* PERSONWALL: an automatic message that met a stop in Security and is older than a day never goes late: the office gets them as ONE list */
function stoppedOld(x, t){ return !!(x.stopped && (x.auto || x.autoKind) && t - Date.parse(x.heldAt || 0) > 24 * 3600e3); }
async function staleWhy(x, t){
  if (x.expiresAt && Date.parse(x.expiresAt) <= t) return 'its time passed';
  if ((x.auto || x.why === 'limit') && t - Date.parse(x.heldAt || 0) > DROP_MS) return 'it waited more than 3 days';
  try { return s(await (staleFn || require('./custstale.js').why)(x, t)); } catch (e) { return '?'; }   /* unreadable: keep it, not sent */
}
async function release(opts){
  opts = opts || {};
  const t = now(), out = { ok: true, sent: 0, failed: 0, items: [], dropped: [], notices: false };
  if (postQuiet(t) && !opts.force) return { ok: true, quiet: true, sent: 0, releaseAt: iso(nextRelease(t)) };
  const claim = 'r' + t.toString(36) + Math.random().toString(36).slice(2, 6), closed = quiet(t) && !opts.force;
  let claimed = [], late = [], halted = [];
  await cas(st => {
    let ch = false, np = 0; late = []; halted = []; out.notices = false;   /* a retried attempt starts clean */
    st.items.forEach(x => {
      if (x.status === 'sending' && t - Date.parse(x.claimAt || 0) > STALE_MS) { x.status = 'failed'; x.error = 'stopped while sending — not sent again (check by hand)'; x.doneAt = iso(t); delete x.claim; ch = true; }
      if (x.status === 'mass' && t - Date.parse(x.heldAt || 0) > DROP_MS) { x.status = 'skipped'; x.error = 'nobody approved it in 3 days'; x.doneAt = iso(t); ch = true; }   /* NOMASS */
      if (x.status === 'held' && ruleIt(x) === 'cust' && stoppedOld(x, t)) { x.status = 'skipped'; x.dropped = true; x.error = 'automatic messages were stopped in Security for more than a day'; x.doneAt = iso(t); halted.push(JSON.parse(JSON.stringify(x))); ch = true; }
      if (x.status === 'held' && ruleIt(x) === 'cust' && (((x.auto || x.why === 'limit') && t - Date.parse(x.heldAt || 0) > DROP_MS) || (x.expiresAt && Date.parse(x.expiresAt) <= t))) { x.status = 'skipped'; x.dropped = true; x.error = x.expiresAt && Date.parse(x.expiresAt) <= t ? 'its time passed' : 'it waited more than 3 days'; x.doneAt = iso(t); late.push(JSON.parse(JSON.stringify(x))); ch = true; }   /* never late */
      if (x.status === 'held' && ruleIt(x) === 'post' && Date.parse(x.releaseAt || 0) <= t && ++np <= POST_RUN) { x.status = 'sending'; x.claim = claim; x.claimAt = iso(t); ch = true; }
    });
    if (st.notices && !closed) { out.notices = true; delete st.notices; ch = true; }
    claimed = st.items.filter(x => x.claim === claim).map(x => JSON.parse(JSON.stringify(x)));
    return ch;
  });
  if (halted.length) { halted.forEach(x => out.dropped.push({ id: x.id, why: x.error })); if (stopFn) { try { await stopFn(halted); } catch (e) {} } }
  for (const x of late) { out.dropped.push({ id: x.id, why: x.error }); if (dropFn) { try { await dropFn(x, x.error); } catch (e) {} } }
  { const go = []; for (const x of claimed) { const w = await massAgain(x); if (!w) go.push(x); else if (w === 'wait') await cas(st => { unclaim(st, x.id); return true; }); } claimed = go; }   /* NOMASS */
  let res = await sendClaimed(claimed, 'release');
  if (!closed) {
    const kept = {};
    for (let n = 0; n < 25; n++) {   /* dropped ones cost no slot: look at the next */
      let one = [], c2 = claim + '_' + n;
      await cas(st => {
        one = [];
        const due = st.items.filter(x => x.status === 'held' && !kept[x.id] && ruleIt(x) === 'cust' && Date.parse(x.releaseAt || 0) <= t).sort((a, b) => prio(a) - prio(b) || s(a.heldAt).localeCompare(s(b.heldAt)) || s(a.id).localeCompare(s(b.id)));
        for (const x of due) {
          const r = room(st, { who: x.who || [], key: s(x.key), auto: !!x.auto }, t);
          if (!r.ok) { if (r.why === 'gap') return false; continue; }
          one = due.filter(y => y === x || (x.key && y.key === x.key && meets(y.who, x.who)));
          one.forEach(y => { y.status = 'sending'; y.claim = c2; y.claimAt = iso(t); });
          break;
        }
        one = one.map(x => JSON.parse(JSON.stringify(x)));
        return one.length > 0;
      });
      if (!one.length) break;
      const why = await staleWhy(one[0], t);
      if (why) {
        const back = why === '?'; if (back) one.forEach(x => { kept[x.id] = 1; });
        await cas(st => { st.items.forEach(y => { if (y.claim !== c2) return; delete y.claim; delete y.claimAt; if (back) { y.status = 'held'; y.error = 'could not be checked — waiting'; } else { y.status = 'skipped'; y.dropped = true; y.error = why; y.doneAt = iso(t); } }); return true; });
        if (!back) { out.dropped.push({ id: one[0].id, why }); if (dropFn) { try { await dropFn(one[0], why); } catch (e) {} } }
        continue;
      }
      { const w = await massAgain(one[0]); if (w) { one.forEach(x => { kept[x.id] = 1; }); await cas(st => { one.forEach(x => unclaim(st, x.id)); return true; }); continue; } }   /* NOMASS: the same message to many → not this hour / the card */
      let got = false; const o1 = { who: [].concat.apply([], one.map(x => x.who || [])), key: s(one[0].key), auto: !!one[0].auto };
      await cas(st => { const r = room(st, o1, t); got = r.ok; if (got && !r.pair) { record(st, o1, t); return true; } if (got) return false; st.items.forEach(y => { if (y.claim === c2) { delete y.claim; delete y.claimAt; y.status = 'held'; } }); return true; });
      if (got && grouping() && one.length === 1 && canGroup(one[0])) {   /* PERSONWALL: what else waits for this address goes in the same e-mail */
        let more = []; await cas(st => { more = groupWith(st.items.find(x => x.id === one[0].id) || {}, st.items.filter(x => x.status === 'held' && !kept[x.id] && Date.parse(x.releaseAt || 0) <= t)); more.forEach(y => { y.status = 'sending'; y.claim = c2; y.claimAt = iso(t); }); more = more.map(x => JSON.parse(JSON.stringify(x))); return more.length > 0; });
        for (const x of more) { const w0 = await staleWhy(x, t), w = w0 || await massAgain(x); if (!w) { one.push(x); continue; } if (w0 && w0 !== '?') { await cas(st => { const y = st.items.find(z => z.id === x.id); if (!y) return false; delete y.claim; delete y.claimAt; y.status = 'skipped'; y.dropped = true; y.error = w0; y.doneAt = iso(t); return true; }); out.dropped.push({ id: x.id, why: w0 }); if (dropFn) { try { await dropFn(x, w0); } catch (e) {} } } else await cas(st => { unclaim(st, x.id); return true; }); }
        res = res.concat(await sendClaimed(one, 'release', true)); break;
      }
      if (got) res = res.concat(await sendClaimed(one, 'release'));
      break;
    }
  }
  return Object.assign(out, { sent: res.filter(x => x.ok).length, failed: res.filter(x => !x.ok).length, items: res });
}
/* an admin's "Send now (emergency)" for ONE held item */
async function sendNow(id){
  const t = now(), claim = 'n' + t.toString(36);
  let one = null;
  await cas(st => { one = null; const x = st.items.find(z => z.id === s(id)); if (!x || x.status !== 'held') return false;   /* a retried attempt (another press won) must not keep the first attempt's copy */
    x.status = 'sending'; x.claim = claim; x.claimAt = iso(t); one = JSON.parse(JSON.stringify(x)); return true; });
  if (!one) return { ok: false, error: 'That one is not waiting any more (already sent?).' };
  const r = (await sendClaimed([one], 'override'))[0];
  return { ok: !!(r && r.ok), id: one.id, sent: !!(r && r.ok), error: r && r.ok ? '' : 'It did not go out.' };
}
/* the customer-notice e-mails waited for the morning: the release run asks notifyAll once */
async function noteNotices(){ try { await cas(st => { if (st.notices) return false; st.notices = true; return true; }); } catch (e) {} }
async function list(){ const cur = await store.read(); return load(cur.v).items; }

module.exports = { takeBack, dropBefore, holdStopped, massClass, mass, massApprove, massReject, massSweep, massBox, byPerson, personWrap, syncMassCard, MASS, MASS_KEY, POST_RUN, TZ, KEY, SAY, TEXT_SAY, POST_SAY, START_H, TEXT_START_H, END_H, POST_START_H, POST_END_H, GAP_MS, DAY_MAX, WEEK_MAX, ALLOW, parts, hour, quiet, textQuiet, postQuiet, quietFor, nextRelease, nextPost, slot, isAuto, windowStart, heldNow, atCentral, off, run, ctx, tag, allowed,
  classify, decide, guard, hold, heldResponse, heldOf, release, sendNow, noteNotices, list, staffMail,
  _t: { groupItem, innerOf, setNow: f => { nowFn = f; }, setStore: st => { store = st || dbStore; massStore = st ? module.exports._t.memStore() : null; massMem = { c: [] }; }, setMassStore: st => { massStore = st || null; massMem = { c: [] }; }, massMemReset: () => { massMem = { c: [] }; }, setMassCard: f => { massCard = f || null; }, setSender: f => { sender = f || sendItem; }, setAfterSend: f => { afterSend = f || null; }, setStale: f => { staleFn = f || null; }, memStore: function(){
    let row = null, n = 0;
    return { read: async () => row ? { exists: true, v: JSON.parse(JSON.stringify(row.v)), at: row.at } : { exists: false, v: null, at: '' },
      write: async (cur, v) => { if ((row ? row.at : '') !== cur.at) return false; row = { v: JSON.parse(JSON.stringify(v)), at: 't' + (++n) }; return true; }, peek: () => row && row.v };
  }, sendItem, dbStore },
  setAfterSend: f => { afterSend = f || null; }, setOnDrop: f => { dropFn = f || null; }, setOnStopped: f => { stopFn = f || null; } };
