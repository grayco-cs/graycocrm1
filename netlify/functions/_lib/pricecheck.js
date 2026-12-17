/* netlify/functions/_lib/pricecheck.js — patch PRICEUPD: 💲 Price check on the server. Rules: /pricecheck-core.js.

   STORE (gc_kv "gc_price_check"): { v, tracked: [{ id, name, group, cadence, pid, unit, libId?, decided?, removed? }], seededAt,
     cycles: { 'M:2027-03' | 'Y:2027': { id, kind, at, lines: [{ lid, name, old, nw, src, srcLabel, date, url, pct, state, by, at }],
     state: 'open' | 'done', doneAt, doneBy } }, log: [...300] }.
   Reads the price book (priceEdits, customProducts, the built-in catalog copy _lib/products-base.json) and the saved supplier
   prices (gc_store_prices, written by the monthly store read — this file never reads a web page). Writes the price book ONLY for a
   line a person accepted (✅ Use / Use all): priceEdits | customProducts, gc_price_hist, gc_price_stamp (priceAt / priceBy),
   gc_price_manual, selectionLibrary (when the item is tied to a 📚 library record).
   To-Do: one shared item per cycle in gc_office_tasks for estimators, PMs and the office (no texts, no e-mails). When the last
   line is decided the To-Do is ticked for everyone.
   The cycle is built by price-check-scheduled.js (netlify.toml: the 2nd of each month, after the 1st's store read). */
'use strict';
const PC = require('../../../pricecheck-core.js');
const SP = require('../../../storeprices-core.js');

const KEYS = [PC.KEY, 'gc_store_prices', 'priceEdits', 'customProducts', 'gc_price_hist', PC.STAMP_KEY, 'gc_price_manual', 'selectionLibrary', 'users'];
const LOG_KEEP = 300;
const GC_SB_DEFAULT_URL = 'https://ieeonhpfahmwwecizdut.supabase.co';
function s(v){ return v == null ? '' : String(v).trim(); }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return {}; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function centralDay(ms){ try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms)); } catch (e) { return new Date(ms).toISOString().slice(0, 10); } }
function nameOf(who){ return s(who && (who.name || who.email)) || 'staff'; }

/* ── defaults (tests pass their own kv / todo) ── */
function sbUrl(){ return (process.env.SUPABASE_URL || GC_SB_DEFAULT_URL).replace(/\/$/, ''); }
function svcH(){ const k = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || ''; const h = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(k) ? { apikey: k, Authorization: 'Bearer ' + k } : { apikey: k }; return Object.assign(h, { 'Content-Type': 'application/json' }); }
const kvDefault = {
  async read(keys){ return require('../portal.js')._core.kvRead(keys); },
  async put(key, value){
    const r = await fetch(sbUrl() + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: Object.assign(svcH(), { Prefer: 'resolution=merge-duplicates,return=minimal' }), body: JSON.stringify({ key: key, value: value, updated_at: new Date().toISOString() }) });
    if (!r.ok) throw new Error('gc_kv write ' + key + ' ' + r.status); return true;
  }
};
const todoDefault = {
  /* add once (stable id) — the CRM keeps gc_office_tasks as JSON text; portal core's kvListUpdate writes it that way */
  async add(item){ const C = require('../portal.js')._core; const has = function(l){ return l.some(function(t){ return t && s(t.id) === item.id; }); }; const r = await C.kvListUpdate('gc_office_tasks', function(l){ return has(l) ? null : { list: l.concat([item]), check: has }; }); return !!(r && r.ok && !r.unchanged); },
  async done(id, why, by){ const C = require('../portal.js')._core, at = new Date().toISOString(); let n = 0;
    await C.kvListUpdate('gc_office_tasks', function(l){ n = 0; l.forEach(function(t){ if (t && s(t.id) === id && !t.done) { t.done = true; t.doneAt = at; t.doneBy = by || ''; t.autoDone = true; t.doneNote = why || ''; t.updatedAt = at; n++; } }); return n ? { list: l, check: function(l2){ return !l2.some(function(t){ return t && s(t.id) === id && !t.done; }); } } : null; });
    return n; }
};

function docOf(v){ const d = Object.assign({ v: 1, tracked: null, cycles: {}, log: [] }, obj(v)); d.cycles = obj(d.cycles); d.log = Array.isArray(d.log) ? d.log : []; return d; }
function logIt(d, e){ d.log = [e].concat(d.log).slice(0, LOG_KEEP); }
function bookOf(data, base){ return PC.book(base || require('./products-base.json'), data.priceEdits, data.customProducts); }
/* the first read seeds the list from the price book (names + groups; prices stay the book's own — nothing invented) */
function ensureSeed(d, B, nowIso){ if (Array.isArray(d.tracked)) return false; d.tracked = PC.seedList(B, nowIso); d.seededAt = nowIso; logIt(d, { at: nowIso, what: 'tracked materials seeded: ' + d.tracked.length + ' items', by: 'CRM' }); return true; }

/* the panel's read: tracked items with today's book price + the latest real supplier price, the open / recent cycles */
async function state(opts){
  opts = opts || {}; const kv = opts.kv || kvDefault, nowMs = opts.now || Date.now(), nowIso = new Date(nowMs).toISOString();
  const data = await kv.read(KEYS), d = docOf(data[PC.KEY]), B = bookOf(data, opts.base);
  if (ensureSeed(d, B, nowIso)) await kv.put(PC.KEY, d);
  const items = obj(obj(data.gc_store_prices).items), stamp = obj(data[PC.STAMP_KEY]);
  const tracked = d.tracked.filter(function(t){ return t.removed !== true; }).map(function(t){ const cur = PC.current(t, B), si = items[PC.keyOf(t)], c = PC.candidate(si, SP);
    return Object.assign({}, t, { price: cur.price, bookName: cur.name, unit: cur.unit || t.unit, priceAt: s(obj(stamp[cur.pid]).priceAt), latest: c, links: Object.keys(obj(si && si.links)).filter(function(k){ const l = obj(si.links[k]); return !l.archived && (s(l.url) || s(l.id)); }) }); });
  const cycles = Object.keys(d.cycles).sort().reverse().slice(0, 12).map(function(k){ return d.cycles[k]; });
  return { ok: true, tracked: tracked, cycles: cycles, groups: PC.GROUPS, log: d.log.slice(0, 40), config: PC.CONFIG };
}

/* add / remove (archived) / cadence — admins and estimators */
async function track(body, who, opts){
  opts = opts || {}; const kv = opts.kv || kvDefault, nowIso = new Date(opts.now || Date.now()).toISOString(), by = nameOf(who);
  const data = await kv.read(KEYS), d = docOf(data[PC.KEY]), B = bookOf(data, opts.base); ensureSeed(d, B, nowIso);
  const op = s(body.op2 || body.what);
  if (op === 'add') {
    const name = s(body.name).replace(/[<>]/g, '').slice(0, 120), g = PC.group(s(body.group));
    if (!name || !g) return { ok: false, error: 'Type the item name and pick its group.' };
    const it = PC.newItem(name, g.key, B, by, nowIso);
    if (s(body.pid) && B.byId[s(body.pid)]) { it.pid = s(body.pid); it.unit = B.byId[it.pid].unit; }
    const ex = d.tracked.find(function(t){ return t.id === it.id; });
    if (ex && ex.removed !== true) return { ok: false, error: 'That item is already on the list.' };
    if (ex) { ex.removed = false; ex.restoredAt = nowIso; ex.restoredBy = by; } else d.tracked.push(it);
    logIt(d, { at: nowIso, what: '＋ ' + name + ' (' + g.label + ')' + (it.pid ? ' — price book item ' + it.pid : ' — not in the price book: no price until a real supplier price comes in'), by: by });
  } else if (op === 'remove') {
    const t = d.tracked.find(function(x){ return x.id === s(body.id); }); if (!t) return { ok: false, error: 'Not on the list.' };
    t.removed = true; t.removedAt = nowIso; t.removedBy = by; logIt(d, { at: nowIso, what: '✖ ' + t.name + ' taken off the tracked list', by: by });
  } else if (op === 'cadence') {
    const t = d.tracked.find(function(x){ return x.id === s(body.id); }); if (!t) return { ok: false, error: 'Not on the list.' };
    t.cadence = s(body.cadence) === 'yearly' ? 'yearly' : 'monthly'; logIt(d, { at: nowIso, what: t.name + ': checked ' + t.cadence, by: by });
  } else if (op === 'lib') {
    const t = d.tracked.find(function(x){ return x.id === s(body.id); }); if (!t) return { ok: false, error: 'Not on the list.' };
    t.libId = s(body.libId).replace(/[^A-Za-z0-9_.:-]/g, '').slice(0, 90);
  } else return { ok: false, error: 'Unknown change.' };
  await kv.put(PC.KEY, d);
  return { ok: true };
}

/* build the due cycles (or one asked for: opts.force = 'monthly' | 'yearly') → lines from real prices; a To-Do when there is anything */
async function build(opts){
  opts = opts || {}; const kv = opts.kv || kvDefault, todo = opts.todo || todoDefault, nowMs = opts.now || Date.now(), nowIso = new Date(nowMs).toISOString(), day = centralDay(nowMs);
  const data = await kv.read(KEYS), d = docOf(data[PC.KEY]), B = bookOf(data, opts.base); ensureSeed(d, B, nowIso);
  let dues = PC.due(day, d);
  if (opts.force) { const id = PC.cycleOf(opts.force, day); dues = d.cycles[id] && d.cycles[id].state === 'open' ? [] : [{ id: d.cycles[id] ? id + '-' + day.slice(8, 10) : id, kind: opts.force }]; }
  const out = { ok: true, day: day, built: [] }, people = PC.todoPeople(data.users), todos = [];
  dues.forEach(function(c){
    const lines = PC.buildLines(c.kind, d.tracked, B, data.gc_store_prices, SP);
    const cyc = d.cycles[c.id] = { id: c.id, kind: c.kind, at: nowIso, day: day, lines: lines, state: lines.length ? 'open' : 'done', by: s(opts.by) || 'monthly check' };
    if (!lines.length) { cyc.doneAt = nowIso; cyc.note = 'nothing to check — no new supplier prices'; }
    else todos.push(PC.todoItem(cyc, people, nowIso));
    logIt(d, { at: nowIso, what: '💲 ' + PC.cycleLabel(c.id) + ': ' + lines.length + ' price(s) to check', by: cyc.by });
    out.built.push({ id: c.id, kind: c.kind, lines: lines.length });
  });
  if (dues.length) await kv.put(PC.KEY, d);
  for (const t of todos) { try { await todo.add(t); } catch (e) { out.todoError = s(e && e.message); } }
  out.todos = todos.map(function(t){ return { id: t.id, label: t.label, assignees: t.assignees }; });
  return out;
}

/* ✅ Use / ✖ Keep old per line, or all → only accepted lines touch the price book */
async function decide(body, who, opts){
  opts = opts || {}; const kv = opts.kv || kvDefault, todo = opts.todo || todoDefault, nowMs = opts.now || Date.now(), nowIso = new Date(nowMs).toISOString(), day = centralDay(nowMs), by = nameOf(who);
  const data = await kv.read(KEYS), d = docOf(data[PC.KEY]), cyc = d.cycles[s(body.cycle)];
  if (!cyc) return { ok: false, error: 'That price check is not here.' };
  const want = obj(body.lines), all = s(body.all);
  const B = bookOf(data, opts.base), ctx = PC.ctxOf(data, B);
  let used = 0, kept = 0;
  arr(cyc.lines).forEach(function(l){
    if (l.state !== 'open') return;
    const dec = all === 'use' || all === 'keep' ? all : s(want[l.lid]); if (dec !== 'use' && dec !== 'keep') return;
    const it = arr(d.tracked).find(function(t){ return t.id === l.tid; }) || { id: l.tid, name: l.name, group: l.group, pid: l.pid };
    if (dec === 'use') { const r = PC.applyLine(ctx, l, it, by, nowIso, day); l.state = r.applied ? 'used' : 'kept'; if (r.created) { it.pid = r.pid; l.pid = r.pid; } if (r.applied) used++; else kept++; }
    else { l.state = 'kept'; kept++; }
    l.by = by; l.at = nowIso; it.decided = { price: l.nw, date: l.date, how: l.state, at: nowIso, by: by };
    logIt(d, { at: nowIso, what: (l.state === 'used' ? '✅ ' : '✖ ') + l.name + ': ' + (l.old != null ? PC.money(l.old) : 'no price') + ' → ' + PC.money(l.nw) + (l.state === 'used' ? ' (used)' : ' (kept old)'), by: by });
  });
  if (!used && !kept) return { ok: false, error: 'Nothing to decide.' };
  const left = PC.openCount(cyc);
  if (!left) { cyc.state = 'done'; cyc.doneAt = nowIso; cyc.doneBy = by; }
  if (ctx.ch.edits) await kv.put('priceEdits', ctx.edits);
  if (ctx.ch.custom) await kv.put('customProducts', ctx.custom);
  if (ctx.ch.hist) await kv.put('gc_price_hist', ctx.hist);
  if (ctx.ch.stamp) await kv.put(PC.STAMP_KEY, ctx.stamp);
  if (ctx.ch.manual) await kv.put('gc_price_manual', ctx.manual);
  if (ctx.ch.lib) await kv.put('selectionLibrary', ctx.lib);
  await kv.put(PC.KEY, d);
  let ticked = 0; if (!left) { try { ticked = await todo.done(PC.todoId(cyc.id), 'Price check finished by ' + by, by); } catch (e) {} }
  return { ok: true, used: used, kept: kept, left: left, done: !left, ticked: ticked };
}

module.exports = { KEYS, state, track, build, decide, centralDay, kvDefault, todoDefault, docOf };
