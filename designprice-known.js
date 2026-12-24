/* designprice-known.js — patch DESIGNPRICE (owner 12/24, "ask 105 questions? Idk about that"): what the CRM already knows, and the few questions that are left.
     cover(row, lv, products, rates)   which Products items are this row and what its labor is, or null. Only where NOTHING is known to be missing: tile without
                                       thinset and grout, one coat of paint, a faucet without its hookup are not covered, they are asked.
     plan(S, room, appl)               one room: { cabs: cells we can work out, ask: [{ id, row, cells this room needs, also, q, u, n }] }, one item each     rooms(S, open, appl)   what every room still needs
     sheet(rows)                       a supplier's list or any spreadsheet → [{ n, sku, price, unit, row }]; a person confirms every line
   Pure: no page, no network, and NO PRICE is in this file (it is public). The contract: docs/DESIGN-PRICING.md.                                          */
(function (root, make) { var node = typeof module === 'object' && module.exports, m = make(node ? require('./designprice-rows.js') : root.GCDesignRows, node ? require('./designprice-core.js') : root.GCDesignCore); if (node) module.exports = m; if (root) root.GCDesignKnown = m; })(typeof window !== 'undefined' ? window : null, function (R, C) {
'use strict';
function s(v) { return v == null ? '' : String(v).trim(); }
/* customers buy these themselves (owner 12/24: "Customers buy appliances usually … We usually buy vent hoods"): typical store prices in a box of their own, never in
   our range, unless staff switch "We supply the appliances" on for a job. The range hood is ours. The word a customer reads */
var APPL = { 'k.fridge': 'refrigerator', 'k.range': 'range', 'k.cook': 'cooktop', 'k.oven': 'wall oven', 'k.micro': 'microwave', 'k.dw': 'dishwasher', 'k.wash': 'washer and dryer', 'k.wine': 'under-counter cooler', 'k.extra': 'warming drawer or built-in coffee maker' };
/* connecting them is our work: one price each, 'Sub needed' until there is one */
var HOOK = { 'k.fridge': ['water'], 'k.dw': ['water', 'circuit'], 'k.range': ['cook'], 'k.cook': ['cook'], 'k.oven': ['circuit'], 'k.micro': ['circuit'], 'k.wash': ['water', 'circuit', 'vent'], 'k.wine': ['circuit'], 'k.extra': ['circuit'] }, HOOKID = { water: 'x.hook-up-water-line', cook: 'x.hook-up-gas-or-electric-line-for-cooking', circuit: 'x.hook-up-electric-circuit', vent: 'x.hook-up-dryer-vent' };
function hooks(lines) { var o = {}; (lines || []).forEach(function (l) { (HOOK[l.row] || []).forEach(function (h) { o[h] = (o[h] || 0) + (l.q || 1); }); }); return Object.keys(HOOKID).filter(function (h) { return o[h]; }).map(function (h) { return { row: HOOKID[h], n: R.get(HOOKID[h]).say, q: o[h], hook: 1 }; }); }
/* the room to begin with, and how many questions a room may have before it is offered */
var FIRST = { space: 'kitchen', n: 'Modern Minimal' }, MOST = 10;
/* the same thing put in two places: one number */
var SAME = { 'f.tile|g': 'k.splash|g' }, SAY = { 'k.splash|g': ['Plain tile', 'Ceramic or porcelain, on the backsplash and the floor'], 'f.paint|g': ['Wall paint', 'One wall color, finished'], 'f.paint|b': ['Wall paint', 'Wall color with an accent wall and trim, finished'] };
/* the stock line in Products: white and gray shaker boxes */
var LINE = '^LA (?:White|Grey) Shaker (?:Elite )?';
function names(row) {
  var r = R.get(row), w = r && r.w, m = function (x) { return new RegExp(LINE + x + '$', 'i'); }; if (!r) return null;
  if (row === 'c.filler') return m('Filler 3x\\d+'); if (!w) return null;
  return { base: m('Base ' + w + '(?:in)?(?: 2-Door)?'), drw: m('Drawer Base ' + w + '(?:in)? 3-Drawer'), sink: m('Sink Base ' + w + '(?:in)?'), wall: m('Wall ' + w + 'x' + r.h), corner: m('(?:Lazy Susan|EZ Reach Corner Base) ' + w + '(?:in)?'), blind: m('Blind Corner Base ' + w + '(?:in)?'), wcorner: m('(?:Diagonal )?Corner Wall ' + w + 'x' + r.h), short: m('Wall ' + w + 'x1[258]'), fridge: m('Wall ' + w + 'x(?:12|15|18|24)(?:x24)?'), pantry: m('Pantry ' + w + 'x\\d+'), oven: m('Oven Cabinet ' + w + 'x\\d+'), van: m('Vanity ' + w + '(?: Double)?') }[r.cab] || null;
}
function feet(row) { var r = R.get(row); return row === 'c.filler' ? 0.25 : r && r.w ? C.r2(r.w / 12) : null; }
function install(rates) { return Object.keys(rates || {}).filter(function (id) { var r = rates[id]; return r.c > 0 && /^cabinet install labor$/i.test(s(r.n)) && /\bl\.?f\b|foot/i.test(s(r.u)); }).sort()[0] || ''; }
function can(row, lv) { return lv === 'g' && !!names(row); }
/* → { lo: product id, hi: product id, ids, rate: rate id, x: feet } */
function cover(row, lv, prods, rates) {
  if (!can(row, lv)) return null; var re = names(row), rate = install(rates), L = Object.keys(prods || {}).filter(function (id) { return prods[id].c > 0 && re.test(s(prods[id].n)); }).sort(function (a, b) { return prods[a].c - prods[b].c || (a < b ? -1 : 1); });
  return L.length && rate ? { lo: L[0], hi: L[L.length - 1], ids: L, rate: rate, x: feet(row) } : null;
}
/* the question: what we charge, low and high, material and labor together, the way it is thought of on a job */
var ONE = { each: 'one', 'sq ft': 'a square foot', 'lin ft': 'a foot', set: 'the set' };
function ask(k, both) { var r = R.get(k.split('|')[0]), l = k.split('|')[1], two = Object.keys(SAME).some(function (z) { return SAME[z] === k; }), y = two && !both ? null : SAY[k], n = y ? y[0] : r.n; return { id: k, cells: [k].concat(both ? Object.keys(SAME).filter(function (z) { return SAME[z] === k; }) : []), n: n, w: y ? y[1] : r.lv[l], u: r.unit, q: APPL[k.split('|')[0]] ? n + ': what does ' + ONE[r.unit] + ' cost in the store?' : n + (/^f\.paint/.test(k) ? '' : ', put in') + ': what do we charge for ' + ONE[r.unit] + '?' }; }
function plan(S, room, appl) {
  var z = C.needs(S).filter(function (n) { return n.space === room.space && (n.id === room.id || n.n === room.n); })[0], got = {}, out = { cabs: [], ask: [], space: room.space, id: z && z.id, n: z && z.n }; if (!z) return out;
  z.cells.forEach(function (k) { var row = k.split('|')[0]; if (APPL[row] && !appl) return; if (can(row, k.split('|')[1])) { out.cabs.push(k); return; } var h = SAME[k] && z.cells.indexOf(SAME[k]) > -1 ? SAME[k] : k, hr = h.split('|')[0], r = R.get(hr), a = got[hr]; if (!a) { a = got[hr] = { id: h, row: hr, cells: [], also: [], n: r.n, u: r.unit, q: r.n + (/^f\.paint/.test(hr) ? '' : ', put in') + ': what do we charge for ' + ONE[r.unit] + '?' }; out.ask.push(a); } [h, k].forEach(function (x) { if (a.cells.indexOf(x) < 0) a.cells.push(x); }); if (h !== k) a.also.push(k); });
  /* the big ones first */
  out.ask.sort(function (a, b) { return (R.get(b.id.split('|')[0]).big ? 1 : 0) - (R.get(a.id.split('|')[0]).big ? 1 : 0); }); return out;
}
function rooms(S, open, appl) { return C.needs(S).filter(function (n) { return n.space !== 'outdoor'; }).map(function (n) { var p = plan(S, n, appl); return { space: n.space, id: n.id, n: n.n, left: p.ask.filter(function (a) { return a.cells.some(open); }).length, cabs: p.cabs.filter(open).length }; }).sort(function (a, b) { return a.left - b.left; }); }

/* ── a supplier's list ── */
function has(row) { return R.ROWS.some(function (r) { return r.id === row; }) ? row : ''; }
/* a cabinet by its maker's number (B24, DB18, W1836, SB36, V48) or by its words */
function cabOf(t) {
  var u = ' ' + s(t).toUpperCase().replace(/["″”]|\bINCH(ES)?\b/g, '').replace(/(\d)\s*IN\b\.?/g, '$1') + ' ', m;
  if (/\b(DOOR|SAMPLE|HINGE|KNOB|PULL HANDLE|SHELF KIT|SKIN|TOUCH)\b/.test(u) && !/\d[- ]DOOR/.test(u) && !/DOOR (AND|&)/.test(u)) return '';
  if (m = /\bDC(24)(30|36|42)\b/.exec(u) || /\bWDC(24)(30|36|42)\b/.exec(u) || /(?:CORNER WALL|WALL CORNER|DIAGONAL (?:CORNER )?WALL|WALL DIAGONAL)\D*(24)\s*X\s*(30|36|42)/.exec(u)) return has('c.wcorner.' + m[1] + 'x' + m[2]);
  if (m = /\bW(\d\d)(12|15|18|24)24\b/.exec(u)) return has('c.fridge.' + m[1]); if (m = /\bW(30|33|36)(12|15|18)\b/.exec(u)) return has('c.short.' + m[1]); if (m = /\bW(\d\d?)(30|36|42)\b/.exec(u) || /\bWALL(?: CABINET)?\D*(\d\d?)\s*(?:W\s*)?X\s*(30|36|42)/.exec(u)) return has('c.wall.' + (+m[1]) + 'x' + m[2]);
  if (m = /\b(?:3?DB|DB3?-?)(\d\d)(?:-3)?\b/.exec(u) || /\bDRAWER BASE\D*(\d\d)/.exec(u)) return has('c.drw.' + m[1]); if (m = /\bSB(\d\d)\b/.exec(u) || /\bSINK BASE\D*(\d\d)/.exec(u)) return has('c.sink.' + m[1]); if (m = /\b(?:LS|BLS|ER|EZR|SBLS?)(36)\b/.exec(u) || /\b(?:LAZY SUSAN|EASY REACH|EZ REACH)\D*(36)/.exec(u)) return has('c.corner.36'); if (/\b(?:BC|BBC|BLB)(36|39|42)\b/.test(u) || /\bBLIND\D*36/.test(u)) return has('c.blind.36');
  if (m = /\b(?:OC|OV|OVD)(30|33)\d\d\b/.exec(u) || /\bOVEN CABINET\D*(30|33)/.exec(u)) return has('c.oven.' + m[1]); if (m = /\b(?:PC|TP|WP|P|U)(18|24|30|36)(84|90|96)\b/.exec(u) || /\bPANTRY\D*(18|24|30|36)/.exec(u)) return has('c.pantry.' + m[1]); if (m = /\b(?:V|VB|VSB|VS)(24|30|36|42|48|60|72)\b/.exec(u) || /\bVANITY(?: CABINET| BASE| SINK BASE)?\D{0,4}(24|30|36|42|48|60|72)\b/.exec(u)) return has('c.van.' + m[1]);
  if (/\b(?:F|BF|WF|FIL)3(30|36|42|96)?\b/.test(u) || /\bFILLER\D*3\s*X/.test(u)) return 'c.filler'; if (m = /\bB(\d\d?)(?:FHD|L|R)?\b/.exec(u) || /\bBASE(?: CABINET)?\D*(\d\d?)\b/.exec(u)) return has('c.base.' + (+m[1])); return '';
}
/* everything else by its words: the first that fits. The level is a guess the person can change */
var WORDS = [[/faucet/i, /kitchen|pull.?(down|out)/i, 'k.faucet', 'g'], [/faucet/i, /bath|lav|vanity|widespread|centerset/i, 'b.faucet', 'g'], [/sink/i, /kitchen|farm|apron/i, 'k.sink', 'g'], [/sink/i, /bath|lav|vanity|vessel/i, 'b.sink', 'g'], [/toilet/i, /^(?!.*(seat|flange|paper|flapper|bolt|wax)).*/i, 'b.wc', 'g'], [/hood/i, /range|vent|kitchen/i, 'k.hood', 'g'], [/recessed|wafer|canless/i, /./, 'l.can', 'g'], [/pendant/i, /./, 'l.pend', 'g'], [/chandelier/i, /./, 'l.pend', 'x'], [/vanity light|bath(room)? light/i, /./, 'l.van', 'g'], [/mirror/i, /./, 'b.mirror', 'g'], [/(bath)?tub\b/i, /^(?!.*(faucet|filler|spout|door|drain)).*/i, 'b.tub', 'g'], [/quartz|granite|countertop/i, /./, 'k.top', 'g'], [/marble|quartzite/i, /slab|counter/i, 'k.top', 'x'], [/tile/i, /subway|backsplash|wall/i, 'k.splash', 'g'], [/tile/i, /./, 'f.tile', 'g'], [/hardwood|engineered|oak floor/i, /./, 'f.wood', 'g'], [/baseboard|casing/i, /./, 'f.base', 'g'], [/knob|pull/i, /./, 'k.hw', 'g']];
function wordOf(t) { for (var i = 0; i < WORDS.length; i++) if (WORDS[i][0].test(t) && WORDS[i][1].test(t)) return [WORDS[i][2], WORDS[i][3]]; return null; }
function price(v) { if (typeof v === 'number') return v > 0 ? v : null; var t = s(v).replace(/[$,\s]/g, '').replace(/(\/|per)?(ea|each|sf|sqft|lf)\.?$/i, ''); return /^\d+(\.\d+)?$/.test(t) && +t > 0 ? +t : null; }
var HP = [/^(your|net|dealer|our)\b.*(price|cost)|^(net|cost)$/i, /^(price|unit price|unit cost|each|cost each|sale price|price each)\b/i, /price|cost/i, /msrp|list|retail/i], HN = /desc|^item$|item name|product|^name$|material/i, HS = /sku|model|^code|item ?(#|no|num|code)|part|^number$/i, HU = /^(unit|uom|u\/m|per|um)$/i;
function sheet(rows) {
  rows = (rows || []).map(function (r) { return (r || []).map(function (c) { return typeof c === 'number' ? c : s(c); }); }); var out = [], bad = 0, h = -1, P = -1, N = -1, K = -1, U = -1;
  for (var i = 0; i < Math.min(rows.length, 40) && h < 0; i++) { var t = rows[i].map(s), f = function (re) { return t.findIndex(function (c) { return c.length < 40 && re.test(c); }); }, p = -1; HP.some(function (re) { p = f(re); return p > -1; }); var n = f(HN), k = f(HS); if (p > -1 && (n > -1 || k > -1) && p !== n) { h = i; P = p; N = n; K = k === n ? -1 : k; U = f(HU); } }
  if (h < 0) return { items: out, bad: 0, why: 'No column with a name or number next to a column with a price was found. The first lines need headings, for example "Item" and "Price".' };
  rows.slice(h + 1).forEach(function (r) { var nm = N > -1 ? s(r[N]) : '', sk = K > -1 ? s(r[K]) : '', v = price(r[P]); if (!nm && !sk) return; if (v == null) { if (s(r[P])) bad++; return; } var c = cabOf(sk) || cabOf(nm), w = c ? null : wordOf(nm || sk); out.push({ n: nm || sk, sku: nm ? sk : '', price: v, unit: U > -1 ? s(r[U]) : '', row: c || (w ? w[0] : ''), lv: c ? '' : w ? w[1] : '', cab: !!c }); });
  return { items: out.slice(0, 3000), bad: bad, head: s(rows[h][P]), retail: HP[3].test(s(rows[h][P])) };
}
return { APPL: APPL, HOOKID: HOOKID, hooks: hooks, FIRST: FIRST, MOST: MOST, SAME: SAME, can: can, cover: cover, install: install, feet: feet, ask: ask, plan: plan, rooms: rooms, sheet: sheet, cabOf: cabOf };
});
