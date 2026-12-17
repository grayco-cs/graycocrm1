/* ============================================================================
   GrayCo — 💲 PRICE CHECK: a short list of tracked materials, checked on a cadence (patch PRICEUPD).   /pricecheck-core.js

   Owner (12/17): "Monthly price update can be made for us and we will go through it and approve what we want. Don't make it so
   heavy with everything in the world, just stuff we use the most: drywall, framing wood, roofing, floors, tile, bathroom stuff,
   house materials and basic commercial doors and basic things. Not too many things. Keep prices for nails, tools and small items
   that are consumables once a year; update all materials that are used to build more frequently. This is something that PM,
   estimator and office are notified of in their To-Dos."

   THE MODEL
     · TRACKED MATERIALS (gc_kv "gc_price_check".tracked): about 80 common items in 9 groups. Each one points at its Products
       price-book item when the book has it (matched by exact name inside the group's categories); an item the book does not have
       starts with NO price — a price is never invented here. Admins and estimators add / remove items (removed = archived).
     · TWO CADENCES: "Build materials" monthly; "Consumables" (nails, screws, fasteners, blades, small tools, tape, caulk …) yearly
       (January). Each item has its own cadence, defaulted by its group.
     · EACH CYCLE a "💲 Price check" list is built from REAL prices only: the supplier prices the monthly store read saved
       (gc_store_prices — Home Depot, Lowe's, …, with source + date; MSRP never counts as a buy price) or a written shop quote.
       Each line: old price → proposed, source, date, % change. Staff tick ✅ Use / ✖ Keep old per line, or Use all.
     · NOTHING CHANGES WITHOUT A PERSON: an accepted line writes the price book the way the Products tab does (priceEdits for a
       built-in item, customProducts' cost for a custom one) + priceAt / priceBy (gc_price_stamp, and on the custom item) + the price
       log (gc_price_hist) + gc_price_manual (so the retired index update could never move it again), and refreshes the 📚 Product
       library record's price / priceAt / priceBy / priceHistory when the item is tied to one (the ⏳ 6-month price chip reads priceAt).
     · TO-DO, NO TEXTS: one "💲 Monthly price check — N items" To-Do for estimators, PMs and the office (one shared item: whoever
       finishes it completes it for everyone); the yearly consumables check is its own To-Do.
     · The PPI automation (price_index_monthly) stays OFF — replaced by this. The whole-catalog index move is what the owner does
       not want.

   Pure: no network, no clock of its own. Shared by netlify/functions/_lib/pricecheck.js and the CRM page (pricecheck-ui.js).
   Window: GCPriceCheck / module.exports.
   ========================================================================== */
(function(root){
'use strict';

var KEY = 'gc_price_check', STAMP_KEY = 'gc_price_stamp';
var CONFIG = { yearMonth: 1, buildDay: 2, histKeep: 12 };

/* group → label, default cadence, the price-book categories its items are matched in */
var GROUPS = [
  { key: 'drywall', label: 'Drywall & finishing', cadence: 'monthly', cats: ['Drywall', 'Metal Framing'] },
  { key: 'framing', label: 'Framing lumber & sheathing', cadence: 'monthly', cats: ['Lumber/Framing', 'Sheathing', 'Sheathing/Plywood', 'Engineered Wood'] },
  { key: 'roofing', label: 'Roofing', cadence: 'monthly', cats: ['Roofing'] },
  { key: 'flooring', label: 'Flooring', cadence: 'monthly', cats: ['Flooring'] },
  { key: 'tile', label: 'Tile', cadence: 'monthly', cats: ['Tile', 'Grout/Mortar', 'Flooring'] },
  { key: 'bath', label: 'Bathroom fixtures', cadence: 'monthly', cats: ['Fixtures', 'Plumbing'] },
  { key: 'house', label: 'General house materials', cadence: 'monthly', cats: ['Insulation', 'Trim/Molding', 'Paint', 'Doors/Windows', 'Hardware'] },
  { key: 'commercial', label: 'Basic commercial doors, frames & hardware', cadence: 'monthly', cats: ['Doors/Windows'] },
  { key: 'consumables', label: 'Consumables (nails, screws, blades, tape, small items)', cadence: 'yearly', cats: ['Fasteners', 'Roofing', 'Drywall', 'Paint', 'Adhesives', 'Safety', 'Hardware'] }
];
/* the seed: [name, group] — names are the price book's own where it has the item; the few it does not have start with no price */
var SEED = [
  ['1/2 Drywall 4x8 Regular', 'drywall'], ['1/2 Drywall 4x12 Regular', 'drywall'], ['5/8 Drywall 4x8 Type X Fire', 'drywall'], ['5/8 Drywall 4x12 Type X Fire', 'drywall'],
  ['1/2 Cement Board 3x5', 'drywall'], ['Drywall All-Purpose Mud 5gal', 'drywall'], ['Drywall Hot Mud 45min 25lb', 'drywall'], ['Metal Stud 3-5/8 x 10ft 25ga', 'drywall'],
  ['2x4x8 SPF Stud', 'framing'], ['2x4x92-5/8 Precut Stud', 'framing'], ['2x6x8 #2 SPF', 'framing'], ['2x6x12 #2 SPF', 'framing'], ['2x8x12 #2 SPF', 'framing'], ['2x10x12 #2 SPF', 'framing'],
  ['4x4x8 #2 Treated', 'framing'], ['2x6x12 PT Ground Contact', 'framing'], ['7/16 OSB Sheathing 4x8', 'framing'], ['1/2 Plywood CDX 4x8', 'framing'], ['3/4 Plywood CDX 4x8', 'framing'],
  ['23/32 OSB Subfloor T&G 4x8', 'framing'],
  ['GAF Timberline HDZ Shingle bdl', 'roofing'], ['OC Duration 30yr Arch Shingle bdl', 'roofing'], ['3-Tab Standard Shingle bdl', 'roofing'], ['Synthetic Underlayment 10sq rl', 'roofing'],
  ['Ice & Water Shield 36in x 75ft', 'roofing'], ['Starter Strip Shingle 120lf', 'roofing'], ['Hip/Ridge Cap Shingle Universal', 'roofing'], ['Drip Edge 10ft Aluminum', 'roofing'], ['Ridge Vent 4ft Shingle-Over', 'roofing'],
  ['Luxury Vinyl Plank 7x48 Oak', 'flooring'], ['Luxury Vinyl Plank 9x60 Oak', 'flooring'], ['Laminate 12mm Hickory 7x48', 'flooring'], ['Engineered Hardwood Oak 1/2x5', 'flooring'],
  ['Carpet Tile 24x24 Commercial', 'flooring'], ['Underlayment Foam 3mm 100sf', 'flooring'],
  ['Porcelain Tile 12x24 White', 'tile'], ['Porcelain Tile 6x24 Wood Look', 'tile'], ['Ceramic Wall Tile 3x6 White Sub', 'tile'], ['Tile Thinset Modified 50lb', 'tile'], ['Grout Sanded Gray 25lb', 'tile'],
  ['Schluter KERDI Membrane 54sf', 'tile'], ['RedGard Waterproofing 1gal', 'tile'],
  ['Toilet Elongated White', 'bath'], ['Vanity Top Cultured Marble 37', 'bath'], ['Bathtub Standard 60x30 White', 'bath'], ['Shower Base 60x30 White', 'bath'], ['Lav Faucet Single-Handle Chrome', 'bath'],
  ['Tub/Shower Faucet Trim Chrome', 'bath'],
  ['R-13 Kraft Faced 3.5x15 40sf', 'house'], ['R-30 Kraft Faced 10x23 48sf', 'house'], ['Baseboard MDF 3-1/4x8ft', 'house'], ['Casing MDF 2-1/4x7ft', 'house'], ['SW ProMar 200 Eggshell White 5gal', 'house'],
  ['SW PrepRite Drywall Primer 5gal', 'house'], ['Prehung Interior 30x80 Flat', 'house'], ['Prehung Interior 32x80 6-Panel', 'house'], ['Prehung Exterior 36x80 Steel', 'house'], ['Vinyl Window DH 36x60', 'house'],
  ['Door Hardware Passage Set', 'house'],
  ['Commercial Steel Door 36x84 Hollow Metal', 'commercial'], ['Commercial Steel Frame 36x84', 'commercial'], ['Door Closer Commercial Surface', 'commercial'], ['Door Panic Bar Exit Device', 'commercial'],
  ['Door Hardware Lever Passage Satin Nickel', 'commercial'], ['Door Threshold Aluminum 36in', 'commercial'], ['Solid Core Wood Door 36x84 Commercial', 'commercial'], ['Ball-Bearing Hinge 4-1/2 x 4-1/2 (3 pk)', 'commercial'],
  ['Framing Nails 3-1/4 Clipped 2500', 'consumables'], ['Roof Coil Nails 1-1/4 7200ct', 'consumables'], ['Drywall Screws #6 1-5/8 1lb', 'consumables'], ['Deck Screws #8 3in 5lb', 'consumables'],
  ['Tapcon 1/4x2-3/4 75pk', 'consumables'], ['Paper Drywall Tape 500ft', 'consumables'], ['Painters Tape Blue 1.41x60yd', 'consumables'], ["Caulk Painter's White 10.1oz", 'consumables'],
  ['Construction Adhesive 28oz', 'consumables'], ['Foam Sealant Great Stuff 12oz', 'consumables'], ['Utility Knife Blades 100pk', 'consumables'], ['Circular Saw Blade 7-1/4in 24T', 'consumables']
];

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function num(v){ var n = parseFloat(String(v == null ? '' : v).replace(/[^0-9.\-]/g, '')); return isFinite(n) ? n : 0; }
function r2(n){ return Math.round((n + 1e-9) * 100) / 100; }
function norm(v){ return low(v).replace(/[^a-z0-9/#.&-]+/g, ' ').replace(/\s+/g, ' ').trim(); }
function slug(v){ return low(v).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60); }
function group(k){ return GROUPS.filter(function(g){ return g.key === k; })[0] || null; }
function pct(o, n){ o = num(o); n = num(n); if (!(o > 0)) return null; return Math.round((n - o) / o * 1000) / 10; }
function pctText(p){ return p == null ? 'new price' : (p > 0 ? '+' : '') + p.toFixed(1) + '%'; }
function money(n){ return '$' + (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

/* ── who (by ROLE, never a name) ── who = { admin, office, role, peopleRole, preset, marketing } */
function txt(who){ return low([who && who.role, who && who.peopleRole, who && who.preset, who && who.title].join(' ')); }
function isAdminWho(who){ return !!who && who.ok !== false && who.marketing !== true && (who.admin === true || /^(admin|administrator|owner)\b/.test(low(who.role))); }
function isEstimator(who){ return /estimat/.test(txt(who)); }
function isPm(who){ var t = txt(who); return /project manager|(^|[^a-z])pm([^a-z]|$)|(^|[^a-z])apm([^a-z]|$)/.test(t); }
function isOffice(who){ return !!who && (who.office === true || /^office/.test(low(who.role)) || /^office/.test(low(who.peopleRole)) || low(who.preset) === 'office'); }
/* ✅ Use / ✖ Keep old: admins, estimators, PMs, the office */
function canCheck(who){ if (!who || who.ok === false || who.marketing === true) return false; return isAdminWho(who) || isEstimator(who) || isPm(who) || isOffice(who); }
/* add / remove tracked items: admins and estimators */
function canTrack(who){ if (!who || who.ok === false || who.marketing === true) return false; return isAdminWho(who) || isEstimator(who); }
/* a people-list user → which of the three To-Do roles they hold */
function userRoles(u){
  var t = low([u && u.role, u && u.title, u && u.jobTitle, u && u.position, u && u.profile].join(' ')), out = [];
  if (/^office/.test(low(u && u.role)) || /\boffice\b/.test(low(u && u.profile)) || /office (admin|manager)/.test(t)) out.push('office');
  if (/estimat/.test(t)) out.push('estimator');
  if (/project manager|(^|[^a-z])pm([^a-z]|$)/.test(t) && !/assistant/.test(t)) out.push('pm');
  return out;
}
function activeUser(u){ return u && u.active !== false && u.departed !== true && !/^(terminated|inactive|former|departed|fired)$/i.test(s(u.status)); }
/* the To-Do's people: every active estimator, PM and office person (e-mails); the office mailbox when nobody holds a role */
function todoPeople(users){
  var out = [], roles = { estimator: 0, pm: 0, office: 0 };
  arr(users).forEach(function(u){ if (!activeUser(u) || !/@/.test(s(u.email))) return; var r = userRoles(u); if (!r.length) return; r.forEach(function(k){ roles[k]++; }); var e = low(u.email); if (out.indexOf(e) < 0) out.push(e); });
  if (!roles.office && out.indexOf('office@grayco-cs.com') < 0) out.push('office@grayco-cs.com');
  return { emails: out, roles: roles };
}

/* ── the price book: built-in catalog (products-base.json rows [id, category, cost, name, sku, unit]) + priceEdits + customProducts ── */
function book(base, edits, custom){
  edits = obj(edits); var byId = {}, list = [];
  (Array.isArray(base) ? base : []).forEach(function(b){ if (!Array.isArray(b) || !b[0]) return; var p = { id: s(b[0]), cat: s(b[1]), name: s(b[3]), unit: s(b[5]), cost: edits[b[0]] != null ? num(edits[b[0]]) : num(b[2]), kind: 'base' }; byId[p.id] = p; list.push(p); });
  arr(custom).forEach(function(c){ if (!s(c.id) || c.archived === true || c.deleted === true) return; var p = { id: s(c.id), cat: s(c.category || c.cat), name: s(c.name), unit: s(c.unit), cost: num(c.cost), kind: 'custom' }; byId[p.id] = p; list.push(p); });
  return { byId: byId, list: list };
}
/* exact name inside the group's categories (a custom item with that exact name counts too) */
function matchProduct(name, groupKey, B){
  var g = group(groupKey), n = norm(name), cats = g ? g.cats : [];
  var hit = B.list.filter(function(p){ return norm(p.name) === n && (cats.indexOf(p.cat) >= 0 || p.kind === 'custom'); });
  return hit.length ? hit.sort(function(a, b){ return (a.kind === 'base' ? 0 : 1) - (b.kind === 'base' ? 0 : 1); })[0] : null;
}
function newItem(name, groupKey, B, who, nowIso){
  var g = group(groupKey) || group('house'), p = B ? matchProduct(name, g.key, B) : null;
  var it = { id: 'trk:' + slug(g.key + ' ' + name), name: s(name).slice(0, 120), group: g.key, cadence: g.cadence, pid: p ? p.id : '', unit: p ? p.unit : '', addedBy: s(who) || 'seed', addedAt: nowIso };
  return it;
}
function seedList(B, nowIso){ var seen = {}; return SEED.map(function(x){ return newItem(x[0], x[1], B, 'seed', nowIso); }).filter(function(it){ if (seen[it.id]) return false; seen[it.id] = 1; return true; }); }
function trackedOf(doc){ return arr(obj(doc).tracked); }
function live(list){ return arr(list).filter(function(t){ return t.removed !== true; }); }
/* the store-prices / price-check key of an item: its price-book id, else its own id */
function keyOf(it){ return s(it.pid) || s(it.id); }
function current(it, B){ var p = it.pid && B.byId[it.pid]; return p ? { price: p.cost > 0 ? r2(p.cost) : null, unit: p.unit || it.unit, pid: p.id, name: p.name, cat: p.cat } : { price: null, unit: it.unit, pid: '', name: it.name }; }

/* ── a REAL proposed price: the newest supplier price saved for the item (gc_store_prices), MSRP excluded; a written shop quote counts ──
   isMsrp(srcKey) and label(srcKey) come from storeprices-core (GCStorePrices) when present */
function candidate(storeItem, SPx){
  var P = obj(storeItem && storeItem.prices), out = null;
  Object.keys(P).forEach(function(k){
    if (SPx && SPx.isMsrp && SPx.isMsrp(k)) return;
    var e = obj(P[k]), opts = [];
    if (num(e.price) > 0 && /^\d{4}-\d\d-\d\d/.test(s(e.date)) && (!e.status || e.status === 'ok')) opts.push({ price: r2(num(e.price)), date: s(e.date).slice(0, 10), url: s(e.url) });
    if (num(e.pendingPrice) > 0 && /^\d{4}-\d\d-\d\d/.test(s(e.pendingDate))) opts.push({ price: r2(num(e.pendingPrice)), date: s(e.pendingDate).slice(0, 10), url: s(e.url) });
    opts.forEach(function(o){ if (!out || o.date > out.date || (o.date === out.date && o.price < out.price)) out = { price: o.price, date: o.date, src: k, url: o.url }; });
  });
  if (out) { var src = SPx && SPx.source ? SPx.source(out.src) : null; out.srcLabel = out.src === 'quote' ? ('Quote — ' + (s(out.url) || 'shop')) : (src ? src.label : out.src); }
  return out;
}

/* ── cycles (Central days 'YYYY-MM-DD') ── monthly 'M:2027-03' (build materials), yearly 'Y:2027' (consumables, in CONFIG.yearMonth) */
function cycleOf(kind, day){ return kind === 'yearly' ? 'Y:' + s(day).slice(0, 4) : 'M:' + s(day).slice(0, 7); }
function cycleLabel(id){ var m = /^M:(\d{4})-(\d\d)$/.exec(s(id)); if (m) return ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][+m[2] - 1] + ' ' + m[1]; m = /^Y:(\d{4})$/.exec(s(id)); return m ? m[1] + ' consumables' : s(id); }
/* which cycles are due today and not built yet → [{ id, kind }] */
function due(day, doc, cfg){
  var c = Object.assign({}, CONFIG, obj(cfg)), cyc = obj(obj(doc).cycles), out = [], d = +s(day).slice(8, 10), m = +s(day).slice(5, 7);
  if (!/^\d{4}-\d\d-\d\d$/.test(s(day)) || d < c.buildDay) return out;
  var mid = cycleOf('monthly', day); if (!cyc[mid]) out.push({ id: mid, kind: 'monthly' });
  var yid = cycleOf('yearly', day); if (m >= c.yearMonth && !cyc[yid]) out.push({ id: yid, kind: 'yearly' });
  return out;
}
/* the item's last decision for this candidate (price + date) → it is not proposed again */
function decidedSame(it, cand){ var d = obj(it.decided); return !!(cand && num(d.price) === cand.price && s(d.date) === cand.date); }
/* the cycle's lines: tracked items of this cadence with a real candidate that differs from today's book price */
function buildLines(kind, tracked, B, storeDoc, SPx){
  var items = obj(obj(storeDoc).items), lines = [];
  live(tracked).forEach(function(it){
    if ((it.cadence === 'yearly' ? 'yearly' : 'monthly') !== kind) return;
    var cand = candidate(items[keyOf(it)], SPx); if (!cand || decidedSame(it, cand)) return;
    var cur = current(it, B);
    if (cur.price != null && Math.abs(cur.price - cand.price) < 0.005) return;
    lines.push({ lid: s(it.id), tid: s(it.id), key: keyOf(it), pid: s(it.pid), name: it.name, group: it.group, unit: cur.unit || '', old: cur.price, nw: cand.price, src: cand.src, srcLabel: cand.srcLabel, date: cand.date, url: cand.url, pct: pct(cur.price, cand.price), state: 'open' });
  });
  return lines;
}
function lineCount(cycle){ return arr(obj(cycle).lines).length; }
function openCount(cycle){ return arr(obj(cycle).lines).filter(function(l){ return l.state === 'open'; }).length; }
function todoId(cid){ return 'PRICECHK_' + s(cid).replace(/[^A-Za-z0-9]/g, '_'); }
function todoLabel(cycle){ var n = lineCount(cycle); return (cycle.kind === 'yearly' ? '💲 Yearly consumables price check — ' : '💲 Monthly price check — ') + n + ' item' + (n === 1 ? '' : 's') + ' (' + cycleLabel(cycle.id) + ')'; }
/* ONE shared To-Do for the cycle (gc_office_tasks): estimators, PMs and the office; whoever ticks it completes it for everyone */
function todoItem(cycle, people, nowIso){
  return { id: todoId(cycle.id), kind: 'price_check', label: todoLabel(cycle), note: 'Open 💲 Price check (Products → 💲 Price check): old price → proposed, source and date for each item. ✅ Use or ✖ Keep old — nothing changes until someone accepts it.',
    link: '#pricecheck', assignees: arr([]).concat(people.emails), forRoles: ['estimator', 'pm', 'office'], shared: true, personal: false, prio: 'normal',
    addedBy: 'Price check', addedAt: nowIso, updatedAt: nowIso, done: false, cycle: cycle.id };
}

/* ── accepting a line: the price book (+ priceAt / priceBy, the log, the manual stamp) and the 📚 Product library record ──
   ctx = { edits, custom, hist, stamp, manual, lib, base: book, ch: {} } (the caller reads / writes the keys) */
function ctxOf(data, B){
  return { edits: Object.assign({}, obj(data.priceEdits)), custom: arr(data.customProducts).map(function(p){ return Object.assign({}, p); }), hist: Object.assign({}, obj(data.gc_price_hist)),
    stamp: Object.assign({}, obj(data[STAMP_KEY])), manual: Object.assign({}, obj(data.gc_price_manual)), lib: arr(data.selectionLibrary).map(function(r){ return Object.assign({}, r); }), B: B, ch: {} };
}
function libApply(ctx, libId, price, unit, who, nowIso){
  var i = ctx.lib.findIndex(function(r){ return s(r.id) === s(libId) && !r.removed; }); if (i < 0) return false;
  var old = ctx.lib[i], m = Object.assign({}, old);
  if (old.price != null && Number(old.price) !== Number(price)) { var h = Array.isArray(old.priceHistory) ? old.priceHistory.slice() : []; h.unshift({ price: Number(old.price), unit: s(old.unit), by: s(old.priceBy || old.by), at: s(old.priceAt || old.at || old.updatedAt) }); m.priceHistory = h.slice(0, 50); }
  m.price = price; if (unit && !s(m.unit)) m.unit = unit; m.priceAt = nowIso; m.priceBy = s(who); m.updatedAt = nowIso; m.editedBy = s(who); m.priceSrc = 'price check';
  ctx.lib[i] = m; ctx.ch.lib = true; return true;
}
/* → { applied, pid, created? } */
function applyLine(ctx, line, it, who, nowIso, day){
  var price = r2(num(line.nw)); if (!(price > 0)) return { applied: false, why: 'no price' };
  var pid = s(it && it.pid), p = pid && ctx.B.byId[pid], created = false;
  if (!p) {   /* not in the price book yet → it becomes a custom price-book item with this (real, accepted) price */
    pid = 'CP-' + s(it.id).replace(/^trk:/, '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 50);
    var g = group(it.group), cat = g ? g.cats[0] : 'Other';
    if (!ctx.custom.some(function(c){ return s(c.id) === pid; })) ctx.custom.push({ id: pid, name: it.name, category: cat, unit: s(it.unit) || 'ea', cost: price, _src: 'price check', addedAt: nowIso });
    created = true; p = { id: pid, kind: 'custom', cost: 0 };
  }
  var old = p.cost > 0 ? r2(p.cost) : null;
  if (p.kind === 'base') { ctx.edits[pid] = price; ctx.ch.edits = true; }
  ctx.custom.forEach(function(c){ if (s(c.id) === pid) { c.cost = price; c.priceAt = nowIso; c.priceBy = s(who); c._priceDate = Date.parse(nowIso) || c._priceDate; c._src = 'price check'; ctx.ch.custom = true; } });
  ctx.hist[pid] = arr([]).concat(Array.isArray(ctx.hist[pid]) ? ctx.hist[pid] : []).concat([[day, old, price, 'check:' + s(line.src), s(line.url).slice(0, 300), s(who)]]).slice(-CONFIG.histKeep); ctx.ch.hist = true;
  ctx.stamp[pid] = { priceAt: nowIso, priceBy: s(who), price: price, src: s(line.src), srcDate: s(line.date), how: 'price check' }; ctx.ch.stamp = true;
  ctx.manual[pid] = day; ctx.ch.manual = true;
  if (it && s(it.libId)) libApply(ctx, it.libId, price, s(line.unit), who, nowIso);
  return { applied: true, pid: pid, created: created, old: old };
}

var API = { KEY: KEY, STAMP_KEY: STAMP_KEY, CONFIG: CONFIG, GROUPS: GROUPS, SEED: SEED, group: group, norm: norm, slug: slug, pct: pct, pctText: pctText, money: money,
  canCheck: canCheck, canTrack: canTrack, isAdminWho: isAdminWho, userRoles: userRoles, todoPeople: todoPeople,
  book: book, matchProduct: matchProduct, newItem: newItem, seedList: seedList, trackedOf: trackedOf, live: live, keyOf: keyOf, current: current,
  candidate: candidate, cycleOf: cycleOf, cycleLabel: cycleLabel, due: due, decidedSame: decidedSame, buildLines: buildLines, lineCount: lineCount, openCount: openCount,
  todoId: todoId, todoLabel: todoLabel, todoItem: todoItem, ctxOf: ctxOf, libApply: libApply, applyLine: applyLine };
if (typeof module === 'object' && module.exports) module.exports = API;
if (root) root.GCPriceCheck = API;
})(typeof window !== 'undefined' ? window : null);
