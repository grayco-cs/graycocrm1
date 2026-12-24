/* ============================================================================
   GrayCo — THE LIMIT PER PERSON (patch PERSONWALL).   netlify/functions/_lib/personwall.js

   Owner 12/24: "No excuse we should never have 27 messages to anyone … do not text or email people too much".

   Every text and every e-mail to somebody outside GrayCo passes gate() right before it leaves (pause.js → mailguard.wall). Counted is the REAL
   mobile number and the REAL e-mail address (+1, dots, spaces, capitals, "+tag" taken off), never a name. The mobile and the e-mail that are on
   the same customer / job / lead / sub record are one person: what goes to one counts for the other.

     sign-in codes, reset links, "confirm your e-mail"   CODE_HOUR 3 an hour, CODE_DAY 5 a day — every way of asking together, customers and subs
     automatic messages                                  AUTO_DAY 3 a day (news and reminders; a new, changed or cancelled appointment has one
                                                       more place; a sub: SUB_AUTO 5; a company that is on no record: WALL_DAY)
     both together                                       WALL_DAY 8 a day. Nothing automatic passes it, whatever part of the CRM sends
     what a staff member types or sends with a click     never stopped, but counted: automatic messages stop sooner. A code is not held back by it
     staff, emergencies                                  not here (their own rules in mailguard.js wall)

   Count first, then send: a limit of n is n places (rows in gc_portal_lock, like the sign-in tries), each good for one message in ANY 60 minutes /
   ANY 24 hours, taken by the database one at a time, so fifty requests at the same moment cannot pass and nobody gets two days' worth around
   midnight. A refused ask gives its places back. The places cannot be read → nothing goes.
   One request = one code: a sub who gets the code by text and by e-mail has used one of the five (both messages count toward the eight).
   ========================================================================== */
'use strict';
const CODE_HOUR = 3, CODE_DAY = 5, AUTO_DAY = 3, SUB_AUTO = 5, WALL_DAY = 8;
const HOUR = 60, DAY = 1440;
const LINK_MAX = 10;      /* a number / address on many different people's records (the office, a relative helping everyone) links nobody */
const SAY = 'Not sent: daily limit reached';
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function MG(){ return require('./mailguard.js'); }

/* the one spelling of a mobile / an e-mail; '' = neither, or GrayCo's own */
function clean(v){
  v = s(v).toLowerCase().replace(/^tel:/, '').replace(/^mailto:/, '');
  if (v.indexOf('@') > 0) {
    const m = /<([^<>]+)>/.exec(v), a = (m ? m[1] : v).replace(/\s+/g, ''), i = a.lastIndexOf('@'); let u = a.slice(0, i).replace(/\+.*$/, ''), d = a.slice(i + 1).replace(/\.+$/, '');
    if (d === 'googlemail.com') d = 'gmail.com'; if (d === 'gmail.com') u = u.replace(/\./g, '');
    return !u || !d || /(^|\.)grayco-cs\.com$/.test(d) ? '' : 'e:' + u + '@' + d;
  }
  const d = v.replace(/(?:x|ext\.?)\s*\d+$/, '').replace(/\D/g, ''), p = d.length === 11 && d[0] === '1' ? d.slice(1) : d;
  return p.length === 10 ? 't:' + p : '';
}

/* who belongs together: address → { with: [addresses on the same records], sub } */
const FIELD = /^(client|customer|alt|second|other|home|work|contact|owner)?_?(e-?mail|phone|cell|mobile)(s|_?\d)?$/i, maps = new WeakMap();
function contactsOf(r){ const o = [], c0 = r && r.contact; if (c0 && typeof c0 === 'object' && !Array.isArray(c0) && !c0.contact) contactsOf(c0).forEach(c => o.push(c)); Object.keys(r || {}).forEach(k => { if (FIELD.test(k)) [].concat(r[k]).forEach(v => { if (typeof v === 'string' || typeof v === 'number') s(v).split(/[,;\/]/).forEach(x => { const c = clean(x); if (c && o.indexOf(c) < 0) o.push(c); }); }); }); return o; }   /* contact: { name, email, phone } = how website, bid-site and partner leads keep them */
function mapOf(data){
  if (!data || typeof data !== 'object') return new Map(); if (maps.has(data)) return maps.get(data);
  const M = new Map(), low = v => s(v).toLowerCase(), custs = arr(data.customers).filter(Boolean), byId = {}, byName = {};
  custs.forEach(c => { if (s(c.id)) byId[s(c.id)] = c; const n = low(c.name || c.company); if (n) (byName[n] = byName[n] || []).push(c); });
  const put = (l, sub) => l.forEach(a => { const e = M.get(a) || { with: new Set(), sub: false }; l.forEach(b => { if (b !== a) e.with.add(b); }); if (sub) e.sub = true; M.set(a, e); });
  custs.forEach(c => put(contactsOf(c)));
  arr(data.leads).forEach(l => put(contactsOf(l)));
  arr(data.projects).forEach(p => { if (!p) return; const same = byName[low(p.client)] || [], c = byId[s(p.customerId)] || (same.length === 1 ? same[0] : null);   /* two customers with the same name are two people */
    put(Array.from(new Set(contactsOf(p).concat(c ? contactsOf(c) : [])))); });
  arr(data.subs).concat(arr(data.vendors)).forEach(x => put(contactsOf(x), true));
  maps.set(data, M); return M;
}
let CACHE = { at: 0, data: null };
async function lists(fresh){
  if (!fresh && CACHE.data && Date.now() - CACHE.at < 120000) return CACHE.data;
  let d = {}; try { d = await require('./mailidx.js').crmData(['customers', 'projects', 'leads', 'subs', 'vendors']); } catch (e) { d = {}; }
  if (Object.keys(d || {}).length) CACHE = { at: Date.now(), data: d }; return d || {};
}
/* → { keys: every address of this person, known, sub }. extra: the pairs a sign-up form brought (not in the CRM yet) */
async function person(addrs){
  const mine = Array.from(new Set(arr(addrs).map(clean).filter(Boolean))), M = mapOf(await lists()), rq = MG().request(), keys = new Set(mine); let known = false, sub = false;
  mine.forEach(a => { const e = M.get(a); if (e) { known = true; sub = sub || e.sub; if (e.with.size <= LINK_MAX) e.with.forEach(b => keys.add(b)); } });
  if (rq && rq.together && mine.some(a => rq.together.indexOf(a) > -1)) rq.together.forEach(a => keys.add(a));
  return { keys: Array.from(keys), known, sub };
}

/* one place of n for this address in any `mins` minutes → its row, '' = none left (throws when it cannot be read) */
const MEM = {};
async function place(kind, key, n, mins){
  const t = MG().D.now(), cut = new Date(t - mins * 60e3).toISOString(), at = new Date(t).toISOString(), ids = [], db = MG().D.sb, crypto = require('crypto');
  for (let i = 0; i < n; i++) ids.push('pw' + kind + ':' + crypto.createHash('sha256').update('gc-person|' + key).digest('hex').slice(0, 32) + ':' + i);
  if (!ids.length) return '';
  if (!MG().sbKey()) { const id = ids.find(x => !(MEM[x] > cut)); if (id) MEM[id] = at; return id || ''; }
  const r = await db('gc_portal_lock?select=id,updated_at&id=in.(' + ids.join(',') + ')'), rows = r.ok ? await r.json() : null; if (!Array.isArray(rows)) throw new Error('places ' + r.status);
  for (const id of ids) {
    const x = rows.find(y => y.id === id);
    if (x && !(Date.parse(x.updated_at) < Date.parse(cut))) continue;
    const w = x ? await db('gc_portal_lock?id=eq.' + id + '&updated_at=lt.' + encodeURIComponent(cut), { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ updated_at: at }) })
      : await db('gc_portal_lock', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ id: id, fails: 1, locked_until: null, updated_at: at }) });
    if (x && w.ok) { const got = await w.json(); if (Array.isArray(got) && got.length === 1) return id; } else if (w.ok) return id; else if (w.status !== 409) throw new Error('place ' + w.status);
  }
  return '';
}
async function back(ids){ ids = ids.filter(Boolean); if (!ids.length) return; if (!MG().sbKey()) { ids.forEach(x => { delete MEM[x]; }); return; } try { await MG().D.sb('gc_portal_lock?id=in.(' + ids.join(',') + ')', { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ updated_at: '2000-01-01T00:00:00.000Z' }) }); } catch (e) {} }
/* a place for every address of the person under every rule [kind, n, mins, why], or none at all → '' | why */
async function take(keys, rules){
  const had = [];
  try { for (const [kind, n, mins, why] of rules) { const l = await Promise.all(keys.map(k => place(kind, k, n, mins))); had.push.apply(had, l); if (l.some(x => !x)) { await back(had); return why; } } return ''; }
  catch (e) { await back(had); throw e; }
}
async function typedToday(keys, n){ const l = await Promise.all(keys.map(k => MG().D.hit('pw:t' + MG().chicago(MG().D.now()).day + ':' + MG().h(k), 5 * 86400, n))); return Math.max.apply(null, l.concat([0])); }

/* may a code go to this person now? Asked BEFORE the code is made, so a refused ask never replaces the code that still works. Takes its place in
   the counts. → { ok } | { ok: false, why: 'hour' | 'day' | 'wall' | 'unreadable' } */
async function codeTake(addrs){
  const rq = MG().request();
  try {
    const p = await person(addrs); if (!p.keys.length) return { ok: false, why: 'no address' };
    if (rq && rq.coded && p.keys.some(k => rq.coded.indexOf(k) > -1)) return { ok: true, again: true };
    const no = await take(p.keys, [['h', CODE_HOUR, HOUR, 'hour'], ['d', CODE_DAY, DAY, 'day'], ['w', WALL_DAY, DAY, 'wall']]); if (no) return { ok: false, why: no };
    if (rq) { rq.coded = p.keys; rq.together = p.keys; rq.paid = 1; }
    return { ok: true };
  } catch (e) { return { ok: false, why: 'unreadable' }; }
}
/* the e-mail and the mobile somebody typed on one form belong together (a sign-up that is not in the CRM yet) */
function together(addrs){ const rq = MG().request(); if (rq) rq.together = arr(rq.together).concat(arr(addrs).map(clean).filter(Boolean)); }

/* the last question before a text / e-mail leaves. kind: 'code' | 'auto' | 'typed' → '' (send it) or why not */
async function gate(kind, addrs, o){
  o = o || {}; const mine = arr(addrs).map(clean).filter(Boolean); if (!mine.length) return '';
  if (kind === 'typed') { try { await typedToday(mine, 1); } catch (e) {} return ''; }
  if (kind === 'code') {
    const r = await codeTake(addrs), rq = MG().request(); if (!r.ok) return r.why;
    if (!r.again || (rq && rq.paid)) { if (rq) rq.paid = 0; return ''; }
    try { return await take((await person(addrs)).keys, [['w', WALL_DAY, DAY, 'wall']]); } catch (e) { return 'unreadable'; }
  }
  try {
    const p = await person(addrs), cap = o.sub || p.sub ? SUB_AUTO : p.known || o.triggered ? AUTO_DAY + (o.appt ? 1 : 0) : WALL_DAY;
    return await take(p.keys, [['a', cap, DAY, 'day'], ['w', Math.max(0, WALL_DAY - await typedToday(p.keys, 0)), DAY, 'wall']]);
  } catch (e) { return 'unreadable'; }
}
/* what a sender does with a stopped one: keep it "scheduled" and try again then (the next day, customer hours); never "sent", never "failed" */
function retryAt(){ try { const CQ = require('./custquiet.js'), t = MG().D.now(), h = CQ.hour(t); return new Date(CQ.nextRelease(h < 9 ? t + 9 * 3600e3 : t)).toISOString(); } catch (e) { return new Date(Date.now() + DAY * 60e3).toISOString(); } }
/* the answer of a text / e-mail service call → null, or { ok: false, capped: true, retryAt, error } when the limit per person stopped it (nothing left the server) */
function capped(r){ try { return r && r.headers && s(r.headers.get('x-gc-guard')) === 'limit' ? { ok: false, capped: true, retryAt: s(r.headers.get('x-gc-retry-at')), error: s(r.headers.get('x-gc-say')) || SAY } : null; } catch (e) { return null; } }
/* was this message meant for that job's customer? every address is on the job, or on its customer record */
async function onJob(pid, addrs){
  const d = await lists(), p = arr(d.projects).find(x => x && s(x.id) === s(pid)), mine = arr(addrs).map(clean); if (!s(pid) || !p || !mine.length) return false;
  const c = arr(d.customers).find(x => x && s(x.id) && s(x.id) === s(p.customerId)), has = contactsOf(p).concat(c ? contactsOf(c) : []); return mine.every(a => a && has.indexOf(a) > -1);
}
module.exports = { lists, LINK_MAX, onJob, capped, retryAt, gate, codeTake, together, person, clean, contactsOf, mapOf, CODE_HOUR, CODE_DAY, AUTO_DAY, SUB_AUTO, WALL_DAY, SAY, _reset: () => { CACHE = { at: 0, data: null }; Object.keys(MEM).forEach(k => { delete MEM[k]; }); } };
