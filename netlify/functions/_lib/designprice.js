/* netlify/functions/_lib/designprice.js — patch DESIGNPRICE: the budget price sheet on the server (owner 12/24). The prices live in the CRM's service-only
   store (never in a file, never in a key a browser can read): one record, one cell per row + level. Rules and sums: /designprice-core.js. Contract:
   docs/DESIGN-PRICING.md. Staff side: design-prices.js (Admins; the office only when an Admin turns it on). Customer side: design-price.js.
   A cell: { lo, hi, cost, ans, ok, mk, by, at, how, c, src } — lo / hi what we CHARGE, or cost = what it costs US put in (one number, material and labor
   together; the margin saved in the Estimate Builder makes the price), or ans = 'sub' ("Sub needed") / 'unk' ("I don't know"): an answer, not a price.
   ok = "OK to show" customers; mk = a $ mark set by hand; src = the line of a supplier's sheet it came from; c = the optional helper
   { m:[low, high], l:[low, high], mg } where a material or labor is a number or { src:'rate'|'prod', id, x } (that item's cost × x, followed live).
   Never used as an estimate price: estimates stay cost plus margin from their own places.                                                              */
'use strict';
const R = require('../../../designprice-rows.js'), C = require('../../../designprice-core.js'), S = require('../../../designprice-styles.js'), K = require('../../../designprice-known.js');
const START = '2027-01-04', OLD = 90 * 864e5, HIST = 120, TTL = 20000, BASE = 'gc_designprice';
const s = v => v == null ? '' : String(v).trim(), obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {}, arr = v => Array.isArray(v) ? v : [], num = C.num, r2 = C.r2, own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const L = () => require('../bid-inbox.js')._lib;
async function key(base){ const T = await require('../bid-inbox.js')._test.kvTable(); return T === 'gc_kv' ? 'users__' + base.replace(/^gc_/, '') : base; }
const _D = {
  now: () => Date.now(),
  read: async base => obj((await L().kvRead(await key(base))).v),
  cas: async (base, fn) => obj((await L().kvCas(await key(base), v => fn(obj(v)))).value),
  /* only the margin and the tax: all a price typed as one number needs */
  rates: async () => bookFrom(await require('../portal.js')._core.kvRead(['__est__gc_settings_v1']), []),
  /* when a product's price was last changed and by whom: a store check, a receipt, a person. The built-in list has no dates */
  dates: async () => { const d = await require('../portal.js')._core.kvRead(['gc_price_stamp', 'gc_price_hist']), st = obj(parse(d.gc_price_stamp)), hi = obj(parse(d.gc_price_hist)), SP = require('../../../storeprices-core.js'), o = {}; [...new Set(Object.keys(st).concat(Object.keys(hi)))].forEach(id => { const h = arr(hi[id]).slice(-1)[0], a = s(obj(st[id]).priceAt).slice(0, 10), b = s(arr(h)[0]).slice(0, 10); if (!a && !b) return; const m = /^supplier:store:(\w+)/.exec(s(arr(h)[3])), z = m && (SP.SOURCES || []).find(x => x.key === m[1]); o[id] = b >= a ? { d: b, f: m ? (z ? z.label : 'Store price') : /^supplier/.test(s(arr(h)[3])) ? 'Supplier' : 'Changed in Products' } : { d: a, f: 'Changed in Products' }; }); return o; },
  book: async () => { const d = await require('../portal.js')._core.kvRead(['__est__gc_rates_v3', '__est__gc_settings_v1', 'priceEdits', 'customProducts']); return bookFrom(d); }
};
let MEM = null, BOOK = null; const reset = () => { MEM = null; BOOK = null; WANT = {}; WANT_AT = 0; };
function parse(v){ if (typeof v === 'string') { try { return JSON.parse(v); } catch (e) { return null; } } return v; }
/* today's costs: Rate Book rows and Products (base list, changed prices, own products) */
function bookFrom(d, base){
  d = obj(d); const B = { rate: {}, prod: {}, tax: 9.75, margin: null }, st = obj(parse(d.__est__gc_settings_v1)), t = num(st.tax), mg = num(st.marginPct); if (t != null) B.tax = t; if (mg > 0 && mg < 95) B.margin = mg;   /* the owner's own margin; none saved = no range at all */
  arr(parse(d.__est__gc_rates_v3)).forEach(r => { if (r && s(r.id) && !r.deleted && !r.archived) B.rate[s(r.id)] = { n: s(r.desc), u: s(r.unit), c: num(r.cost) }; });
  const E = obj(parse(d.priceEdits)); arr(base || require('./products-base.json')).forEach(p => { if (p && s(p[0])) B.prod[s(p[0])] = { n: s(p[3]), u: s(p[5]), c: num(own(E, p[0]) ? E[p[0]] : p[2]) }; });
  arr(parse(d.customProducts)).forEach(p => { if (p && s(p.id) && !p.deleted && !p.archived) B.prod[s(p.id)] = { n: s(p.name), u: s(p.unit), c: num(own(E, p.id) ? E[p.id] : p.cost) }; }); return B;
}
async function load(fresh){ if (!fresh && MEM && _D.now() - MEM.t < TTL) return MEM.v; const v = shape(await _D.read(BASE)); MEM = { t: _D.now(), v }; return v; }
function shape(v){ v = obj(v); v.p = obj(v.p); v.items = obj(v.items); v.set = Object.assign({ cuts: [1.25, 1.75], spread: null, appl: false, office: false }, obj(v.set)); v.hist = arr(v.hist); v.skip = obj(v.skip); v.todo = obj(v.todo); return v; }
function linked(doc){ return ['p', 'items'].some(b => Object.keys(doc[b]).some(k => doc[b][k] && doc[b][k].c)); }   /* a worked-out price needs today's costs and the tax */
async function book(doc, force){ const all = !!force || linked(doc); if (BOOK && (BOOK.all || !all) && _D.now() - BOOK.t < 60000) return BOOK.v; const v = await (all ? _D.book() : _D.rates()); BOOK = { t: _D.now(), all, v }; return v; }

/* ── one cell → today's price: { lo, hi, ok, mk, how } or null with a reason ── */
function part(v, B){ if (v && typeof v === 'object') { const it = v.src === 'rate' ? B.rate[v.id] : v.src === 'prod' ? B.prod[v.id] : null; if (!it || !(it.c > 0)) return { v: null, why: 'The linked item has no price now' }; return { v: r2(it.c * (num(v.x) || 1)), link: it }; } const n = num(v); return { v: n, why: n == null ? 'Needs material' : '' }; }
/* a range starts at the calculated price and goes up by what the owner picked (10, 20 or 30%): never below it. Not picked yet = no range for a customer */
const WIDTHS = [10, 20, 30]; function wide(doc){ return 1 + (WIDTHS.includes(doc.set.spread) ? doc.set.spread : 0) / 100; }
function priceOf(doc, B, c){
  if (!c) return null; const o = { ok: c.ok === true, mk: c.mk || 0, how: c.c ? 'worked' : c.cost != null ? 'cost' : 'typed', lo: null, hi: null, at: c.at || '', by: c.by || '' };
  if (c.c) { const m = arr(c.c.m), l = arr(c.c.l), mg = num(c.c.mg) != null ? num(c.c.mg) : B.margin, m0 = part(m[0], B), m1 = m[1] == null || m[1] === '' ? m0 : part(m[1], B), p0 = part(l[0], B), p1 = l[1] == null || l[1] === '' ? p0 : part(l[1], B), l0 = p0.v, l1 = p1.v;
    o.why = m0.v == null ? m0.why : m1.v == null ? m1.why : l0 == null || l1 == null ? 'Needs labor' : C.mult(mg) == null ? 'Needs a margin' : ''; o.mat = [m0.v, m1.v]; o.link = !!(m0.link || m1.link || p0.link);
    if (!o.why) { const a = C.charge(m0.v, l0, mg, B.tax), b = C.charge(m1.v, l1, mg, B.tax); o.lo = Math.min(a, b); o.hi = r2(Math.max(a, b) * wide(doc)); if (!(o.lo > 0)) { o.lo = o.hi = null; o.why = 'Needs a price'; } } }
  else if (c.cost != null) { const m = C.mult(B.margin), v = num(c.cost); if (m == null) o.why = 'Needs a margin'; else { o.lo = r2(v * m); o.hi = r2(v * m * wide(doc)); } }
  else if (c.ans) o.why = c.ans === 'sub' ? 'Sub needed' : 'Needs info';
  else { o.lo = num(c.lo); o.hi = num(c.hi); if (o.lo == null || o.hi == null) { o.why = o.lo == null && o.hi == null ? 'Needs a price' : o.lo == null ? 'Needs the low end' : 'Needs the high end'; } }
  o.priced = !o.why; return o;
}
/* the price book of a whole request. pub = what a customer may see: only cells an Admin marked OK to show */
function pricer(doc, B, pub){
  /* customers: no margin saved in the Estimate Builder, or no width picked for the range = no range at all */
  if (pub && (C.mult(B.margin) == null || !WIDTHS.includes(doc.set.spread))) { const no = () => null; no.marks = () => ({ g: 0, b: 0, x: 0 }); no.at = no; return no; }
  const memo = {}, at = (row, lv) => { if (/^x\./.test(row)) lv = 'g'; /* a product outside the list has one price, no levels */ const k = row + '|' + lv; if (!own(memo, k)) memo[k] = own(doc.p, k) ? priceOf(doc, B, doc.p[k]) : null; const p = memo[k]; return p && p.priced && (!pub || p.ok) ? p : null; };
  const f = (row, lv, l) => { const ids = l && l.ids; if (ids && !/^c\./.test(row)) for (const id of ids) if (own(doc.items, id)) { const p = priceOf(doc, B, doc.items[id]); if (p && p.priced && (!pub || p.ok)) return p; } return at(row, lv); };
  f.marks = row => { const p = { g: at(row, 'g'), b: at(row, 'b'), x: at(row, 'x') }, m = C.marks(p, doc.set.cuts); for (const l of ['g', 'b', 'x']) if (p[l] && p[l].mk) m[l] = p[l].mk; return m; }; f.at = at; return f;
}
/* the mark of a set of lines: against the same things at their cheapest level */
function markOf(P, lines, doc){ const rows = [...new Set(lines.map(l => l.row + l.lv))]; if (!lines.length) return 0; if (rows.length === 1) return P.marks(lines[0].row)[lines[0].lv]; let a = 0, b = 0; for (const l of lines) { const v = ['g', 'b', 'x'].map(x => C.mid(P.at(l.row, x))).filter(x => x > 0), me = C.mid(P(l.row, l.lv, l)); if (!me || v.length < 2) continue; a += me * (l.q || 1); b += Math.min(...v) * (l.q || 1); } return b ? C.mark(a / b, doc.set.cuts) : 0; }

/* ── the staff sheet ── */
function sheet(doc, B){
  const cells = {}, P = pricer(doc, B, false); Object.keys(doc.p).forEach(k => { const [row] = k.split('|'); if (!R.get(row)) return; const p = priceOf(doc, B, doc.p[k]); cells[k] = Object.assign({}, doc.p[k], { now: { lo: p.lo, hi: p.hi, why: p.why || '', mat: p.mat, link: p.link || undefined }, old: p.priced && _D.now() - Date.parse(doc.p[k].at || 0) > OLD || undefined }); });
  const marks = {}; [...new Set(Object.keys(cells).map(k => k.split('|')[0]))].forEach(r => { marks[r] = P.marks(r); });
  return { cells, marks, margin: B.margin, set: doc.set, items: doc.items, notes: obj(doc.notes), skip: Object.keys(doc.skip), hist: doc.hist.slice(-40).reverse(), at: doc.at || '', by: doc.by || '' };
}
const allCells = () => R.ROWS.flatMap(r => R.LEVELS.map(l => r.id + '|' + l[0]));
function progress(doc, B){ const all = allCells(), P = pricer(doc, B, false); let n = 0, shown = 0; const left = []; for (const k of all) { const [r, l] = k.split('|'), p = P.at(r, l); if (p) { n++; if (p.ok) shown++; } else left.push(k); } return { n, of: all.length, shown, left }; }
/* 'Start here': the one room to begin with. A question is done when it has an answer: a price, "Sub needed" or "I don't know"; the cabinets we can work out are one step */
function first(doc, B){ const P = pricer(doc, B, false), z = K.plan(S, K.FIRST, doc.set.appl), has = k => { const [r, l] = k.split('|'); return !!P.at(r, l); }, n = z.ask.filter(a => a.cells.every(k => has(k) || own(doc.p, k) && doc.p[k].ans)).length, cabs = z.cabs.filter(k => !has(k)).length, width = WIDTHS.includes(doc.set.spread); return { n, of: z.ask.length, cabs, width, done: n === z.ask.length && !cabs && width }; }
/* the January To-Do (one for all Admins, about ten minutes): from START until the first room is answered or an Admin closes it. The rest of the list is never pushed */
function todo(doc, B){ const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' }).format(new Date(_D.now())), g = progress(doc, B), f = first(doc, B), cl = doc.todo.closed; return { on: day >= START && !f.done && !cl, start: START, n: g.n, of: g.of, shown: g.shown, first: f, closed: cl ? { at: cl.at, by: cl.by } : null }; }

/* ── changes: checked, written with who and when, one history entry that can be undone ── */
function cleanCalc(c){ if (!c || typeof c !== 'object') return null; const mat = v => { if (v && typeof v === 'object') { if (!/^(rate|prod)$/.test(v.src) || !s(v.id)) return null; const x = num(v.x); return { src: v.src, id: s(v.id).slice(0, 80), n: s(v.n).slice(0, 120), x: x > 0 ? x : 1 }; } return num(v); }, o = { m: [mat(arr(c.m)[0]), mat(arr(c.m)[1])], l: [mat(arr(c.l)[0]), mat(arr(c.l)[1])], mg: num(c.mg) }; return o.m[0] == null && o.m[1] == null && o.l[0] == null && o.l[1] == null && o.mg == null ? null : o; }
function apply(v, list, who, via, items){
  const at = new Date(_D.now()).toISOString(), ch = [], bad = [], box = items ? 'items' : 'p';
  arr(list).slice(0, 1200).forEach(x => {
    x = obj(x); const k = items ? s(x.id) : s(x.row) + '|' + s(x.lv); if (items ? !/^[A-Za-z0-9_.~:\/+-]{3,140}$/.test(k) || /^__|\.__/.test(k) : !R.get(s(x.row)) || !/^[gbx]$/.test(s(x.lv))) { bad.push({ k, why: 'This row is not on the sheet' }); return; }
    const was = own(v[box], k) ? v[box][k] : null, n = Object.assign({}, was || {}); let price = false;
    if (own(x, 'cost') || own(x, 'ans')) { const v = num(x.cost), a = s(x.ans); if (own(x, 'cost') && s(x.cost) !== '' && (v == null || v <= 0 || v > 5e6)) { bad.push({ k, why: v == null ? 'Type a number' : 'A price cannot be 0. Tap "I don\'t know" when it is not known yet.' }); return; } ['lo', 'hi', 'c', 'cost', 'ans', 'src'].forEach(z => delete n[z]); if (v > 0) n.cost = v; else if (/^(sub|unk)$/.test(a)) { n.ans = a; delete n.ok; delete n.mk; } n.how = via; price = true; }
    else if (own(x, 'lo') || own(x, 'hi') || own(x, 'c')) { const c = own(x, 'c') ? cleanCalc(x.c) : null, lo = own(x, 'lo') ? num(x.lo) : num(n.lo), hi = own(x, 'hi') ? num(x.hi) : num(n.hi), typed = z => s(z) !== '' && num(z) == null;
      if (typed(x.lo) || typed(x.hi)) { bad.push({ k, why: 'Type a number' }); return; } if ([lo, hi].some(z => z != null && (z <= 0 || z > 5e6))) { bad.push({ k, why: 'A price cannot be 0. Leave it empty when it is not known yet.' }); return; }
      if (!c && lo != null && hi != null && lo > hi) { bad.push({ k, why: 'The low end is above the high end' }); return; }
      if (c) { const neg = c.m.concat(c.l).some(z => typeof z === 'number' && z < 0) || (c.mg != null && (c.mg <= 0 || c.mg >= 95)); if (neg) { bad.push({ k, why: 'Check the numbers: nothing below 0, margin between 1 and 94' }); return; } n.c = c; delete n.lo; delete n.hi; } else { delete n.c; if (lo == null) delete n.lo; else n.lo = lo; if (hi == null) delete n.hi; else n.hi = hi; } delete n.cost; delete n.ans; delete n.src; const sr = obj(x.src); if (c && s(sr.f)) n.src = { n: s(sr.n).slice(0, 120), f: s(sr.f).slice(0, 80) }; n.how = via; price = true; }
    if (own(x, 'ok')) n.ok = x.ok === true; if (own(x, 'mk')) { const m = num(x.mk); if (m >= 1 && m <= 3) n.mk = m; else delete n.mk; } if (own(x, 'checked') && x.checked) price = true;
    const none = z => z.lo == null && z.hi == null && !z.c && z.cost == null; if (none(n)) { delete n.ok; delete n.mk; }
    if (price) { n.at = at; n.by = who.name || who.email || ''; }
    const flat = z => JSON.stringify([z.lo, z.hi, z.c || null, !!z.ok, z.mk || 0, z.cost, z.ans]); if (was && flat(was) === flat(n) && !x.checked) return; const empty = none(n) && !n.ans; if (!was && empty) return;
    ch.push({ k, was, now: empty ? null : n }); if (empty) delete v[box][k]; else v[box][k] = n; delete v.skip[k];
  });
  if (ch.length) note(v, { id: at.replace(/\D/g, '') + Math.random().toString(36).slice(2, 6), at, by: who.name || who.email || '', via, items: items ? 1 : undefined, ch }); return { ch, bad };
}
function note(v, h){ v.hist.push(h); v.at = h.at; v.by = h.by; v._new = (v._new || []).concat(h); if (v.hist.length > HIST) v.hist = v.hist.slice(-HIST); /* the whole history stays in its month's own record */ let size = 0; for (let i = v.hist.length - 1; i >= 0; i--) { size += arr(v.hist[i].ch).length; if (size > 4000 && i < v.hist.length - 1) { v.hist = v.hist.slice(i + 1); break; } } }
async function change(fn){ let news = [], out; const v = await _D.cas(BASE, x => { const d = shape(x); delete d._new; out = fn(d); news = d._new || []; delete d._new; if (out && out.none) return undefined; d.rev = (d.rev || 0) + 1; return d; }); MEM = null; if (news.length) await _D.cas(BASE + '_hist_' + news[0].at.slice(0, 7).replace('-', ''), h => { h = obj(h); h.l = arr(h.l).concat(news); return h; }).catch(() => {}); return { doc: shape(v), out }; }
async function save(cells, who, via){ const { doc, out } = await change(v => { const o = apply(v, cells, who, via || 'typed'); return Object.assign(o, { none: !o.ch.length }); }); return done(doc, out); }
async function saveItem(x, who){ const { doc, out } = await change(v => { const o = apply(v, [x], who, 'typed', true); return Object.assign(o, { none: !o.ch.length }); }); return done(doc, out); }
async function done(doc, out){ const B = await book(doc), k = out ? out.ch.map(c => c.k) : [], sh = sheet(doc, B); return { ok: true, margin: B.margin, changed: k.length, bad: out ? out.bad : [], cells: Object.fromEntries(k.map(x => [x, sh.cells[x] || null])), marks: sh.marks, items: sh.items, hist: sh.hist, todo: todo(doc, B), set: doc.set, skip: sh.skip, id: out && out.ch.length ? sh.hist[0] && sh.hist[0].id : '' }; }
/* undo: puts back what it was, only where nobody changed it again since */
async function undo(id, who){ let kept = 0; const { doc, out } = await change(v => { const h = v.hist.find(x => x.id === s(id)); if (!h || h.undone) return { ch: [], bad: [{ why: 'This change is not in the list any more' }], none: true }; const box = h.items ? 'items' : 'p', ch = [], at = new Date(_D.now()).toISOString(); arr(h.ch).forEach(c => { const cur = own(v[box], c.k) ? v[box][c.k] : null; if (JSON.stringify(cur) !== JSON.stringify(c.now)) { kept++; return; } if (c.was) v[box][c.k] = c.was; else delete v[box][c.k]; ch.push({ k: c.k, was: c.now, now: c.was }); }); if (!ch.length) return { ch, bad: [{ why: 'Someone changed this again since' }], none: true }; h.undone = true; note(v, { id: at.replace(/\D/g, '') + Math.random().toString(36).slice(2, 6), at, by: who.name || who.email || '', via: 'undo', items: h.items, ch }); return { ch, bad: [] }; }); const r = await done(doc, out); r.kept = kept; return r; }
async function setup(b, who){ const { doc } = await change(v => { const c = arr(b.cuts).map(num); if (b.cuts && (c.length !== 2 || !(c[0] > 1) || !(c[1] > c[0]) || c[1] > 50)) return { none: true }; if (b.cuts) v.set.cuts = [r2(c[0]), r2(c[1])]; if (own(b, 'spread')) { const m = num(b.spread); v.set.spread = WIDTHS.includes(m) ? m : null; } if (own(b, 'appl')) v.set.appl = b.appl === true; if (own(b, 'office')) v.set.office = b.office === true; if (Array.isArray(b.skip)) b.skip.slice(0, 50).forEach(k => { k = s(k); if (R.get(k.split('|')[0])) v.skip[k] = 1; }); if (b.unskip) v.skip = {}; if (b.note && R.get(s(b.note.row))) { v.notes = obj(v.notes); v.notes[s(b.note.row)] = s(b.note.t).slice(0, 400); } v.setBy = who.name || who.email; return {}; }); return done(doc, null); }
async function closeTodo(on, who){ const pre = await load(true), B = await book(pre); const { doc } = await change(v => { if (on === false) { v.todo = {}; return {}; } v.todo.closed = { at: new Date(_D.now()).toISOString(), by: who.name || who.email || '' }; return {}; }); return { ok: true, todo: todo(doc, B) }; }

/* ── a design → its list, its rough budget at its own levels and at Good / Better / Best ── */
function linesOf(b){
  b = obj(b); if (Array.isArray(b.plan)) { const x = C.planLines(b.plan); return { space: 'plan', lines: x.lines, none: x.none, out: x.out }; }
  const space = s(b.space || b.room), picks = arr(b.picks).slice(0, 80).map(p => s(p && p.id || p)), lay = Object.assign({}, obj(b.layout)); picks.forEach(p => { const c = C.split(p); if (c && c.part === 'layout') lay[c.attr] = c.opt; });
  const sel = C.selOf(S, space, s(obj(b.style).id || b.style), picks.filter(p => !/\.layout\./.test(p)), lay); if (!sel) return null; const lines = C.design(space, sel); return lines && { space, sel, lines, none: [], sized: !!lay.size };
}
/* appliances stay out of every range until an Admin says we supply them: named, never counted, never missing */
function kept(doc, lines){ return doc.set.appl ? lines : lines.filter(l => !K.APPL[l.row]); }
/* what the range leaves out by its plain name. A product without a line of its own (hot tub) counts only when an Admin gave it a price — and, for a customer,
   ticked it. In the list of names it is never a missing price: the range stands, with the names next to it */
function beside(D0, P){ const add = [], names = []; arr(D0.out).forEach(o => { const r = o.row && R.get(o.row); if (r && r.unit && P.at(o.row, 'g')) add.push({ row: o.row, lv: 'g', q: r2(o.q), part: 'other', by: [] }); else names.push(o.n); }); return { add, names: [...new Set(names.concat(C.optNames(D0.lines)))] }; }
const says = names => names.length ? 'Not in this range: ' + names.join(', ') : '';
function rough(doc, B, D0, pub){
  const P = pricer(doc, B, pub), Z = beside(D0, P), D = Object.assign({}, D0, { lines: kept(doc, D0.lines).concat(Z.add) }), appl = kept(doc, D0.lines).length < D0.lines.length, own1 = C.sum(D.lines, P), lv = {}; for (const [k] of R.LEVELS) { const z = C.sum(C.atLevel(D.lines.map(l => Object.assign({}, l, { ids: null })), k), P); lv[k] = { lo: z.lo, hi: z.hi, ok: z.ok, miss: z.miss.length }; }
  const name = l => { const r = R.get(l.row) || {}; return Object.assign({}, l, { ans: own(doc.p, l.row + '|' + l.lv) && doc.p[l.row + '|' + l.lv].ans || undefined, ids: undefined, by: undefined, name: r.n, unit: r.unit, big: !!r.big, words: (r.lv || {})[l.lv] || '' }); };
  const lines = own1.lines.map(name).sort((a, b) => (b.big ? 1 : 0) - (a.big ? 1 : 0) || (b.hi || 0) - (a.hi || 0)), rows = {}; own1.miss.forEach(m => { const k = m.row + '|' + m.lv + '|' + m.why; rows[k] = Object.assign({ n: (R.get(m.row) || {}).n }, m); });
  return { lo: C.soft(own1.lo, true), hi: C.soft(own1.hi, true), exact: [own1.lo, own1.hi], full: own1.ok && !arr(D.none).length, n: own1.n, lines, miss: Object.values(rows), none: D.none, out: Z.names, cabs: C.cabCount(D.lines), levels: Object.fromEntries(Object.entries(lv).map(([k, z]) => [k, { lo: C.soft(z.lo, true), hi: C.soft(z.hi, true), ok: z.ok, miss: z.miss }])), mark: markOf(P, own1.lines.filter(l => !l.no && !l.skip), doc), sized: D.sized !== false, appl: appl || undefined, margin: B.margin == null ? null : 1, width: WIDTHS.includes(doc.set.spread) ? doc.set.spread : null };
}
async function sample(b){ const D = linesOf(b); if (!D) return { ok: false, error: 'This design could not be read.' }; const doc = await load(), B = await book(doc); return Object.assign({ ok: true }, rough(doc, B, D, false)); }

/* ── what a customer's page gets: per choice a mark, a typical low and high to charge, its unit, and under / within / over. Nothing else. ── */
const UNIT = { 'sq ft': 'per sq ft', 'lin ft': 'per foot', each: 'each', set: 'for the set' }, SAME = 'No change in price';
function unitOf(row, l){ const r = R.get(row); return (UNIT[r.unit] || r.unit); }
function setOf(P, doc, lines, opt){ const z = C.sum(lines, P, { opt }), rows = [...new Set(lines.map(l => l.row))]; if (!z.ok) return null; const cabs = C.cabCount(lines); if (rows.length === 1 && !cabs && new Set(lines.map(l => l.lv)).size === 1) { const p = P(lines[0].row, lines[0].lv, lines[0]), e = p.how !== 'typed'; return { mark: markOf(P, lines, doc), low: e ? C.soft(p.lo, true) : p.lo, high: e ? C.soft(p.hi, true) : p.hi, unit: unitOf(lines[0].row) }; } return { mark: markOf(P, lines, doc), low: C.soft(z.lo, true), high: C.soft(z.hi, true), unit: cabs ? 'for ' + cabs + ' cabinet' + (cabs === 1 ? '' : 's') : 'for this design' }; }
function sizeless(lines){ return lines.map(l => l.q == null ? Object.assign({}, l, { q: 1 }) : l); }
function answer(doc, B, D0, b, sure){
  const P = pricer(doc, B, true), Z = beside(D0, P), D = Object.assign({}, D0, { lines: kept(doc, D0.lines).concat(Z.add) }), bud = C.budget(b.budget), ib = obj(b.items), out = { ok: true, choices: {}, sets: {} }, base = C.sum(D.lines, P); if (arr(D.none).length) base.ok = false; const wide = C.label(base, bud); if (wide) out.label = wide; const notes = [kept(doc, D0.lines).length < D0.lines.length ? 'Appliances not included' : '', says(Z.names)].filter(Boolean); if (notes.length) out.note = notes.join('. ');
  const parts = [...new Set(D.lines.map(l => l.part))], partB = p => own(ib, p) ? C.budget(ib[p]) : null, dollar = m => m ? '$'.repeat(m) : '';
  parts.forEach(p => { const L0 = D.lines.filter(l => l.part === p), z = setOf(P, doc, L0, true), cabs = C.cabCount(L0), o = {}; if (cabs) o.count = cabs; if (z) { o.mark = dollar(z.mark); const all = C.sum(L0, P, { opt: true }); o.low = C.soft(all.lo, true); o.high = C.soft(all.hi, true); } const lb = C.label(C.sum(L0, P, { opt: true }), partB(p)); if (lb) o.label = lb; if (Object.keys(o).length) out.sets[p] = o; });
  if (D.sel) for (const [k, a] of Object.entries(S.OPTS[D.space])) for (const [opt] of a.o) {
    const id = D.space + '.' + k + '.' + opt, c = C.split(id); if (!c) continue; const o = {}, L0 = c.kind === 'look' ? D0.lines : C.design(D.space, C.withOpt(D.sel, c)) || [], L1 = kept(doc, L0), mine = L1.filter(l => l.by.includes(k));
    if (c.kind === 'look') o.unit = SAME; else if (k.startsWith('layout.')) { /* its label only */ } else if (mine.length) { const z = setOf(P, doc, c.kind === 'count' && mine.length === 1 ? mine : sizeless(mine), true); if (z) { o.mark = dollar(z.mark); o.low = z.low; o.high = z.high; o.unit = mine.some(l => l.q == null) && new Set(mine.map(l => l.row)).size > 1 ? '' : z.unit; if (!o.unit) { delete o.mark; delete o.low; delete o.high; delete o.unit; } } } else o.unit = L0.some(l => l.by.includes(k)) ? 'Not included in this range' : 'Not in this design';
    const pb = partB(c.part), lb = pb ? C.label(C.sum(L1.filter(l => l.part === c.part), P, { opt: true }), pb) : C.label(C.sum(L1, P), bud); if (lb) o.label = lb; if (Object.keys(o).length) out.choices[id] = o; }
  /* over the budget: one level down for whatever saves the most */
  if (D.sel && (wide === 'over' || Object.values(out.sets).some(z => z.label === 'over'))) { const L2 = []; for (const [k, a] of Object.entries(S.OPTS[D.space])) { const c0 = C.split(D.space + '.' + k + '.x'); if (!c0 || c0.kind !== 'level') continue; if (wide !== 'over' && !(out.sets[c0.part] && out.sets[c0.part].label === 'over')) continue; const cur = obj(D.sel[c0.part])[c0.attr], now = D.lines.filter(l => l.by.includes(k)), m0 = C.sum(now, P, { opt: true }); if (!cur || !now.length || !m0.ok) continue; let best = null; a.o.forEach(([opt]) => { if (opt === cur) return; const t = C.design(D.space, C.withOpt(D.sel, Object.assign({}, c0, { opt }))).filter(l => l.by.includes(k) && (doc.set.appl || !K.APPL[l.row])), z = C.sum(t, P, { opt: true }); if (!z.ok) return; const save = (m0.lo + m0.hi - z.lo - z.hi) / 2, step = Math.max(...now.map(l => C.RANK[l.lv])) - Math.max(...t.map(l => C.RANK[l.lv])); if (save > 0 && step === 1 && (!best || nearer(cur, opt, best.opt))) best = { opt, save }; }); if (best) L2.push({ from: D.space + '.' + k + '.' + cur, to: D.space + '.' + k + '.' + best.opt, save: best.save }); } out.swaps = L2.sort((x, y) => y.save - x.save).slice(0, 4).map(x => ({ from: x.from, to: x.to })); }
  /* the whole design only when every part of it that has a line has a price he ticked. What has no line is named in the note next to it; a product nobody
     has looked at yet (none) stops the range */
  if (sure) { if (base.ok) out.total = { low: C.soft(base.lo, true), high: C.soft(base.hi, true) }; out.left = new Set(base.miss.map(m => m.row)).size + (D.none || []).length; }
  want(base.miss.concat()); return out;
}
/* a swap that keeps the look: the closest lighter / darker relative first */
const KIN = { s_carrara: 's_veined', s_calacatta: 's_veined', s_crema: 's_gold', s_soap: 's_black', s_nero: 's_black', s_blue: 's_black', s_lime: 's_terrazzo', s_veined: 's_quartz', s_terrazzo: 's_quartz', s_concrete: 's_granite', s_black: 's_granite', s_brown: 's_granite', t_marble: 't_pearl', t_travertine: 't_cream', slab: 't_pearl', t_pearl: 't_white', t_cream: 't_sand', t_forest: 't_blackg', t_ink: 't_blackg', t_terra: 't_sand', t_slate: 't_char', f_walnut: 'f_hickory', f_whiteoak: 'f_oak', w_walnut: 'w_espresso', w_cherry: 'w_espresso', w_teak: 'w_oak', w_whiteoak: 'w_oak', w_oak: 'c_cream', w_maple: 'c_cream', w_hickory: 'c_mushroom', w_espresso: 'c_black', w_gray: 'c_greige', slim: 'shaker', raised: 'shaker', bead: 'shaker' };
function nearer(cur, a, b){ return KIN[cur] === a && KIN[cur] !== b; }
/* which missing prices real designs asked for (row ids and counts only, nothing about the visitor), written now and then */
let WANT = {}, WANT_AT = 0;
function want(miss){ miss.forEach(m => { if (m.why === 'price') { const k = m.row + '|' + m.lv; WANT[k] = (WANT[k] || 0) + 1; } }); }
async function flushWant(){ if (!Object.keys(WANT).length || _D.now() - WANT_AT < 10 * 60e3) return; WANT_AT = _D.now(); const w = WANT; WANT = {}; try { await _D.cas(BASE + '_want', v => { v.w = obj(v.w); Object.keys(w).forEach(k => { v.w[k] = (v.w[k] || 0) + w[k]; }); return v; }); } catch (e) { WANT = w; } }
async function wanted(){ try { return obj((await _D.read(BASE + '_want')).w); } catch (e) { return {}; } }
/* ── what the CRM already knows: suggestions with where each number comes from and its date. Nothing is saved or shown before a person says so ── */
async function known(){ const doc = await load(true), B = await book(doc, true), dates = await _D.dates().catch(() => ({})), P = pricer(doc, B, false), items = []; R.ROWS.forEach(r => { const z = K.cover(r.id, 'g', B.prod, B.rate); if (!z || P.at(r.id, 'g')) return; const c = { m: [z.lo, z.hi].map(id => ({ src: 'prod', id, n: B.prod[id].n, x: 1 })), l: [{ src: 'rate', id: z.rate, n: B.rate[z.rate].n, x: z.x }, null], mg: null }, p = priceOf(doc, B, { c }), of = id => ({ n: B.prod[id].n, c: B.prod[id].c, d: (dates[id] || {}).d || '', f: (dates[id] || {}).f || (/^CP/i.test(id) || !baseIds()[id] ? 'Your own product, no date' : 'Built-in list, no date') }); items.push({ row: r.id, lv: 'g', c, lo: p.lo, hi: p.hi, why: p.why || '', from: z.lo === z.hi ? [of(z.lo)] : [of(z.lo), of(z.hi)], n: z.ids.length, lab: r2(B.rate[z.rate].c * z.x) }); }); return { ok: true, items, margin: B.margin, labor: K.install(B.rate) ? 1 : 0 }; }
let BIDS = null; function baseIds(){ if (!BIDS) { BIDS = {}; require('./products-base.json').forEach(p => { BIDS[p[0]] = 1; }); } return BIDS; }
/* a line of a supplier's sheet a person confirmed: a stock cabinet gets the install labor of the Rate Book; for anything else the sheet only knows the item, so it stays a question */
async function fromSheet(list, file, who){ const doc = await load(true), B = await book(doc, true), rate = K.install(B.rate), cells = [], bad = []; arr(list).slice(0, 800).forEach(x => { x = obj(x); const row = s(x.row), lv = s(x.lv), v = num(x.price), r = R.get(row), ft = K.feet(row); if (!r || !/^[gbx]$/.test(lv) || !(v > 0)) { bad.push({ k: row + '|' + lv, why: 'This line could not be used' }); return; } if (!K.can(row, 'g')) { bad.push({ k: row + '|' + lv, why: 'Only the item: what it costs put in is still asked' }); return; } if (!rate) { bad.push({ k: row + '|' + lv, why: 'No cabinet install labor in the Rate Book' }); return; } const k = row + '|' + lv, was = cells.find(z => z.k === k); if (was) { const m = was.c.m; was.c.m = [Math.min(m[0], v), Math.max(m[1] == null ? m[0] : m[1], v)]; return; } cells.push({ k, row, lv, ok: x.ok === true, c: { m: [v, null], l: [{ src: 'rate', id: rate, n: B.rate[rate].n, x: ft }, null], mg: null }, src: { n: s(x.n), f: s(file) } }); }); const r = await save(cells, who, 'sheet'); r.bad = bad.concat(r.bad || []); return r; }
module.exports = { known, fromSheet, K, _D, R, C, S, START, load, book, bookFrom, shape, priceOf, pricer, sheet, progress, todo, save, saveItem, undo, setup, closeTodo, linesOf, rough, sample, answer, wanted, flushWant, allCells, markOf, reset };
