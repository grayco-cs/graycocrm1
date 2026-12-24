// designpage-core.js — patch ATTICPLAN: the customer's design page made from a PlanBuilder plan (owner 12/24: "Can we always create htmls and
// that goes into a spot in portals for the 3d rendering or designs of their project"). Pure (no page, no 3D):
//   design(P)              what the page says when nobody changed it: title, text, four numbers, the list — built only from what is on the plan
//   pageModel(P, CORE, o)  everything the page carries, an ALLOW-LIST: walls, rooms, doors, fixtures, roofs (design3d-core.js forCustomer), room
//                          names and sizes, the headroom areas, and the title and text a person looked at. Never a price, quantity, takeoff
//                          line, note, staff name, sub, damage mark, phone, e-mail or address of the plan.
//   pageHtml(M, o)         one .html file with everything in it (no other site, no fonts from outside); every typed word is escaped.
import * as C from './attic-core.js';
import { bbox, polyArea } from './geom.js';
import * as R from './room-core.js';
import { METALS } from './roomlib.js';
import { wallSvg, wallsToShow } from './room-elev.js';
import * as O from './outdoor-core.js';   // patch OUTDOOR
import { noSizesOut, forOut } from './takeoff.js';   // patch PBSIMPLE

const s = v => (v == null ? '' : String(v)).trim(), arr = v => Array.isArray(v) ? v : [];
export const esc = v => s(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/* JSON inside a <script>: no "</script>", no "<!--", no line separators */
export const safeJson = o => JSON.stringify(o).replace(/[<>&\u2028\u2029]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
/* a phone number, an e-mail or a price never goes out with a typed word */
export function wordsOnly(v, max) {
  return s(v).replace(/[\u0000-\u0008\u000b-\u001f]/g, ' ').replace(/[^\s@]+@[^\s@]+\.[a-z]{2,}/gi, ' ').replace(/(?:\+?1[\s.-]?)?\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g, ' ').replace(/\$\s?\d[\d,]*(?:\.\d+)?\s*[kKmM]?/g, ' ').replace(/[ \t]{2,}/g, ' ').trim().slice(0, max || 80);
}
const list2 = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1];
const an = n => (/^[aeiou]/i.test(n) ? 'an ' : 'a ') + n;
const lc = n => /^[A-Z][a-z]/.test(n) ? n[0].toLowerCase() + n.slice(1) : n;

const FIX = [[/island/i, 'an island'], [/shower/i, 'a shower'], [/tub/i, 'a tub'], [/toilet/i, 'a toilet'], [/vanity/i, 'a vanity'], [/refrig|fridge/i, 'a refrigerator'], [/\brange\b|stove|cooktop/i, 'a range'], [/dishwasher/i, 'a dishwasher'], [/kitchen sink|\bsink\b/i, 'a sink'], [/fireplace/i, 'a fireplace']];
/* patch ROOMDESIGN: kitchens and baths by what each piece is, not by its name */
const RK = { range: 'a range', cook: 'a cooktop', sink: 'a sink', dw: 'a dishwasher', uc: 'an under-counter cooler', wash: 'a washer and dryer', util: 'a laundry sink', basin: 'a sink', small: 'a microwave', oven: 'a wall oven', fridge: 'a refrigerator', hood: 'a range hood', micro: 'a microwave', shower: 'a shower', tub: 'a tub', van: 'a vanity', ped: 'a sink', wc: 'a toilet', mir: 'a mirror' };
const LAY_ROOMS = /^(kitchen|bath|kitchenbath)$/;
/* patch PBSIMPLE: a floor the computer read from a sheet and nobody checked: the page names its rooms and says no size, area or height */
const noSize = (P, q) => noSizesOut(P.levels[q.li]);
/* the size a tape measure shows, wall to wall */
const clearOf = (P, q) => { try { return R.hasRooms(P) || P.roomKind ? R.clearSize(P.levels[q.li], q.r) : null; } catch (e) { return null; } };
const phaseOk = o => (o.phase || 'new') !== 'demo';
function roomsOf(P) { return arr(P.levels).flatMap((l, li) => arr(l.rooms).filter(r => arr(r.points).length > 2 && phaseOk(r)).map(r => { const b = bbox(r.points), a = polyArea(r.points); return { r, li, b, a, box: a > b.w * b.h * 0.97, name: wordsOnly(r.name, 40) || 'Room' }; })); }
const inPoly = (x, y, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i].y > y) !== (p[j].y > y) && x < (p[j].x - p[i].x) * (y - p[i].y) / (p[j].y - p[i].y) + p[i].x) c = !c; return c; };
const sizeOf = q => q.box ? C.feet(q.b.w) + ' × ' + C.feet(q.b.h) : 'about ' + C.sf(q.a);

/* what kind of page it is, from the plan's type and its rooms */
export function pageKind(P) {
  if (P && P.attic) return 'attic'; const n = roomsOf(P), has = re => n.some(q => re.test(q.name) && (q.r.phase || 'new') === 'new'), t = s(P && P.type);
  const out = n.length && n.every(q => q.r.outdoor); if (out && has(/deck/i)) return 'deck'; if (out) return 'yard';
  if (O.hasOutdoor(P) && !R.hasRooms(P) && !n.some(q => !q.r.outdoor && (q.r.phase || 'new') === 'new')) return 'yard';   /* patch OUTDOOR: the house is there today, the design is outside */
  if (t === 'kitchenbath') return has(/kitchen/i) && has(/bath/i) ? 'kitchenbath' : has(/bath/i) ? 'bath' : 'kitchen';
  if (t === 'addition') return 'addition'; if (/^commercial/.test(t)) return 'space'; if (t === 'newhome') return n.length <= 1 && has(/kitchen/i) ? 'kitchen' : n.length <= 1 && has(/bath/i) ? 'bath' : 'home'; return 'remodel';
}
const TITLE = { attic: 'Your attic plan', deck: 'Your deck plan', yard: 'Your outdoor plan', kitchen: 'Your kitchen plan', bath: 'Your bathroom plan', kitchenbath: 'Your kitchen and bath plan', addition: 'Your addition plan', space: 'Your space plan', home: 'Your home plan', remodel: 'Your remodel plan' };
const WHAT = { attic: 'attic finish', deck: 'deck', yard: 'outdoor space', kitchen: 'kitchen', bath: 'bathroom', kitchenbath: 'kitchen and bath', addition: 'addition', space: 'space', home: 'home', remodel: 'remodel' };

function atticSays(P) {
  const A = C.clean(P.attic), W = C.wallsOf(P), G = W.G, F = C.figures(G), rooms = C.atticRooms(P), names = [], list = [];
  const doorsOf = r => W.walls.flatMap(w => w.holes).filter(h => h.roomId === r.id), gable = r => { const q = C.roomRect(r); return W.walls.some(w => w.kind === 'gable' && w.holes.some(h => { const x = w.a.x + (w.b.x - w.a.x) * h.c / w.L, y = w.a.y + (w.b.y - w.a.y) * h.c / w.L; return x > q.x - 0.6 && x < q.x + q.w + 0.6 && y > q.y - 0.6 && y < q.y + q.d + 0.6; })); };
  const put = C.contents(P, W).fixtures;
  rooms.forEach(r => {
    const k = C.kindOf(r), n = wordsOnly(r.name, 40) || C.KINDS[k].n, q = C.roomRect(r), D = doorsOf(r), T = D[0] && { double: 'double doors', bifold: 'bifold doors' }[D[0].type], w = [];
    if (gable(r)) w.push('a gable window'); if (k === 'bath') put.filter(f => f.roomId === r.id).forEach(f => w.push(an(C.FIX[f.key].n))); if (T) w.push(T); if (k === 'stair') w.push('a railing');
    list.push(n + ', about ' + C.size(q) + (w.length ? ', with ' + list2(w) : '') + '.'); names.push(k === 'loft' ? 'an open ' + lc(n) : k === 'stair' ? 'the stair' : k === 'storage' && /^storage$/i.test(n) ? 'a storage room' : an(lc(n)));
  });
  A.adds.forEach(a => { if (a.w && a.out) list.push((wordsOnly(a.name, 40) || 'Gable at the ' + a.side) + ', ' + C.feet(a.w) + ' wide.'); });
  const figs = [[F.total, 'attic floor', 'acc'], [F.full, '7′ or more of headroom', 'ok'], [F.store, '5′ to 7′, storage', 'mid']].map(([v, l, c]) => ({ v: v == null ? 'Needs measuring' : C.sf(v), l, c })).concat({ v: F.peak == null ? 'Needs measuring' : C.feet(F.peak), l: 'peak of the main ridge', c: '' });
  return { figs, list, text: 'A 3D look at the proposed attic finish' + (names.length ? ': ' + list2(names) : '') + '. Drag to turn it, pinch or scroll to zoom, and take the roof off to look inside.' };
}
function planSays(P, k) {
  /* a remodel drawn inside the house as it stands: the page talks about the rooms being changed */
  const R0 = roomsOf(P), nw = R0.filter(q => (q.r.phase || 'new') === 'new'), Q0 = nw.length ? nw : R0, inn = Q0.filter(q => !q.r.outdoor), out = Q0.filter(q => q.r.outdoor), use = inn.length ? inn : out, big = use.slice().sort((a, b) => b.a - a.a)[0], names = o => (arr(o.productId ? [o.productId] : []).join(' '));
  const cat = P._cat, nameOf = id => { const p = cat && cat.find(x => x.id === id); return p ? p.name : id; };
  const off = use.some(q => noSize(P, q));
  const sz = q => { if (noSize(P, q)) return ''; const c = clearOf(P, q); return c ? C.feet(c.w) + ' × ' + C.feet(c.d) : sizeOf(q); }, ar = q => { const c = clearOf(P, q); return c ? c.w * c.d : q.a; };
  const list = Q0.map(q => { const L = P.levels[q.li], got = []; arr(L.runs).forEach(r => { const F = R.frame(L, r), e = F && R.ends(r), c = F && R.at(F, (e[0] + e[1]) / 2, 1), w = r.kind === 'island' ? 'an island' : 'cabinets'; if (c && inPoly(c.x, c.y, q.r.points) && phaseOk(r) && !got.includes(w)) got.push(w); }); arr(L.items).filter(i => phaseOk(i) && inPoly(i.x, i.y, q.r.points)).forEach(i => { const p = cat && cat.find(x => x.id === i.productId), rk = p && (p.rk || (i.run && R.partKind(p))), f = i.run && !rk ? null : rk ? RK[rk] : (FIX.find(([re]) => re.test(nameOf(names(i)))) || [])[1]; if (f && !got.includes(f)) got.push(f); }); return q.name + (sz(q) ? ', about ' + sz(q).replace(/^about /, '') : '') + (got.length ? ', with ' + list2(got) : '') + '.'; });
  const figs = []; if (use.length && !off) figs.push({ v: C.sf(use.reduce((a, q) => a + ar(q), 0)), l: inn.length ? 'floor area in this plan' : 'area in this plan', c: 'acc' }); if (inn.length > 1) figs.push({ v: String(inn.length), l: 'rooms and spaces', c: 'ok' }); if (big && use.length > 1 && !off) figs.push({ v: sizeOf(big), l: 'largest: ' + lc(big.name), c: 'mid' });
  const set = P.setup && P.setup.answers || {}, L0 = arr(P.levels)[0], hh = set['wallHeight_' + (L0 && L0.id)] || (L0 && L0.heightSrc ? { value: L0.height } : null), h = hh && +hh.value; if (noSizesOut(L0)) { /* not a word */ } else if (h > 5 && h < 40 && inn.length) figs.push({ v: C.feet(h), l: 'ceiling height', c: '' }); else if (LAY_ROOMS.test(k) && inn.length) figs.push({ v: 'Needs measuring', l: 'ceiling height', c: '' });
  if (LAY_ROOMS.test(k) && use.length === 1 && sz(use[0]) && use[0].box) figs.unshift({ v: sz(use[0]), l: 'the ' + lc(use[0].name) + ', wall to wall', c: 'acc' });
  if (out.length && inn.length && !out.some(q => noSize(P, q))) figs.push({ v: C.sf(out.reduce((a, q) => a + q.a, 0)), l: 'outdoor area', c: '' });
  if (O.hasOutdoor(P) && cat) { const w = O.words(P, cat).map(([a, b]) => wordsOnly(a, 40) + ': ' + wordsOnly(b, 160)); if (!inn.length) list.length = 0; list.push(...w); }   /* patch OUTDOOR */
  const nm = use.slice(0, 6).map(q => /^(room|area|space)\b/i.test(q.name) ? '' : lc(q.name)).filter(Boolean);
  return { figs: figs.slice(0, 4), list, text: 'A 3D look at your ' + WHAT[k] + (nm.length > 1 ? ': ' + (use.length > nm.length ? nm.join(', ') + ' and more' : list2(nm)) : '') + '. Drag to turn it and pinch or scroll to zoom' + (arr(P.roofs).length ? ', and take the roof off to look inside.' : '.') };
}
export function design(P0, catalog) { const P = forOut(P0), k = pageKind(P), Q = k === 'attic' ? P : Object.assign(Object.create(P), { _cat: catalog }), d = k === 'attic' ? atticSays(P) : planSays(Q, k); return { kind: k, title: TITLE[k], ...d }; }
export const NOTES = ['This is a planning model. Sizes are approximate until we measure on site, and the final layout may change.', 'Furniture is shown for scale only.'];

/* the attic answers a customer's page needs to draw it, nothing else */
function atticOf(P) { const A = C.clean(P.attic); A.adds.forEach(a => { delete a.name; }); return A; }
function roomAttic(r) { const a = r.attic || {}, fix = {}; Object.keys(C.FIX).forEach(k => { if (a.fix && a.fix[k]) fix[k] = true; }); return { kind: C.kindOf(r), doors: arr(a.doors).slice(0, 4).map(d => ({ side: C.SIDES.includes(d.side) ? d.side : '', type: C.DOORS[d.type] ? d.type : 'single', w: C.num(d.w), at: C.num(d.at) })), fix, up: C.SIDES.includes(a.up) ? a.up : '' }; }
/* what is on it, by name: no price, no "per LF", no maker's number */
const matName = v => wordsOnly(s(v).replace(/^Interior paint – /, '').replace(/\((?:per|pick)[^)]*\)/gi, '').replace(/\b(?:per )?(?:LF|SF|SQ)\b/g, ''), 70);
/* patch ROOMDESIGN: a kitchen or a bath — the rooms to look into, the walls straight on, the materials, and the looks staff saved */
function roomPart(P, M, CORE, catalog) {
  if (!catalog || M.kind === 'attic' || !R.hasRooms(P)) return; const L = arr(P.looks).filter(k => k && k.L).slice(0, 3), n = L.length > 1 ? L : [null], S = [];
  const pieces = (l, r) => l.items.filter(i => inPoly(i.x, i.y, r.points) && (i.look || (catalog.find(p => p.id === i.productId) || {}).rk)).length, ids = arr(P.levels).flatMap((l, li) => l.rooms.filter(r => !r.outdoor && phaseOk(r)).map(r => ({ li, id: r.id, n: wordsOnly(r.name, 40) || 'Room', c: pieces(l, r) }))).filter(q => q.c).sort((a, b) => b.c - a.c).slice(0, 5); if (!ids.length) return;
  n.forEach((k, i) => {
    const Q = JSON.parse(JSON.stringify({ type: P.type, name: '', levels: P.levels, roofs: P.roofs || [], settings: P.settings || {} })); if (k) R.putLook(Q, k.L, catalog); const rooms = ids.map(q => Q.levels[q.li].rooms.find(r => r.id === q.id));
    const mats = R.materials(Q, catalog, rooms).map(m => ({ part: m.part, id: m.id, kind: m.kind, lay: m.lay || '', ...(m.kind === 'door' ? { metal: m.metal || '', hw: m.hw || '' } : {}), n: matName(m.name) })).filter(m => m.n).slice(0, 44); R.metalsOf(Q).slice(0, 2).forEach(m => { const q = METALS.find(x => x[0] === m); if (q) mats.push({ part: 'Metal', id: m, kind: 'metal', n: q[1] }); });
    const walls = ids.flatMap((q, j) => wallsToShow(Q, Q.levels[q.li], rooms[j], catalog).map((w, n) => ({ r: q.id, i: w.v.i, t: w.title, svg: wallSvg(w.v, Q.levels[q.li], catalog, { sizes: false, id: 'w' + i + '_' + j + '_' + n + '_' }) })));   /* its own names, the same every time: a page that did not change is not stored a second time (patch PBSIMPLE) */
    S.push({ n: k ? wordsOnly(k.name, 24) || 'Look ' + (i + 1) : '', model: CORE.forCustomer(Q), mats, walls });
  });
  const inner = roomsOf(P).filter(q => !q.r.outdoor); M.rooms = ids.map(({ li, id, n }) => ({ li, id, n })); M.inside = LAY_ROOMS.test(M.kind) || inner.length <= 1; M.looks = S; M.model = S[0].model;
  M.notes = ['This is a design. Every size is to be measured on site before anything is ordered, and the final layout may change.', 'Colors on a screen are close, not exact. Check a real sample before you choose.'];
}
/* patch OUTDOOR: what it is made of, by name, with its picture */
function outMats(P, catalog) {
  const L = [], put = (part, id) => { const p = catalog && catalog.find(x => x.id === id), n = p && matName(p.name).replace(/^(Countertop|Ceiling|Beam|Pool coping|Pool waterline tile|Pool|Mulch|Sod) – /, ''); if (n && !L.some(q => q.id === id && q.part === part)) L.push({ part, id, n: n[0].toUpperCase() + n.slice(1) }); };
  arr(P.levels).forEach(l => {
    O.itemsOf(l).filter(phaseOk).forEach(i => { const o = i.od; if (o.k === 'cover') { put('Posts and beams', 'op-beam-' + (o.wood || 'cedar')); if (o.ceil && o.ceil !== 'none') put('Ceiling', o.ceil); if (o.base && o.base !== 'none') put('Post bases', o.base); } if (o.k === 'kitchen') { put('Kitchen counter', o.top); put('Kitchen base', o.face); } if (o.k === 'fire') { put('Fireplace', o.face); if (o.mwood && !/none|stone/.test(o.mantle)) put('Mantle', 'op-beam-' + o.mwood); } if (o.k === 'pit' && o.face) put('Fire pit', o.face); if (o.k === 'deck') put('Deck', i.productId); });
    O.areasOf(l).filter(phaseOk).forEach(q => { const k = q.od.k; put({ pool: 'Pool', lawn: 'Lawn', bed: 'Plant beds', path: 'Path' }[k] || 'Floor', q.floorId); if (q.borderId) put('Border', q.borderId); if (k === 'pool') { put('Pool edge', q.copingId || 'od-pool-coping-travertine'); put('Tile at the water', q.poolTileId || 'od-pool-tile'); } });
  }); return L.slice(0, 16);
}
const PIC = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
export function pageModel(P0, CORE, o = {}) {
  const P = forOut(P0);   /* patch PBSIMPLE */
  const d = design(P, o.catalog), my = P.designPage || {}, M = { v: 1, kind: d.kind, title: wordsOnly(my.title, 80) || d.title, text: wordsOnly(my.text, 600) || d.text, figs: d.figs, list: d.list.slice(0, 40), notes: NOTES.slice(0, d.kind === 'deck' ? 1 : 2) };
  M.model = CORE.forCustomer(P); M.labels = [];
  if (d.kind === 'attic') { M.model.attic = atticOf(P); const L = C.atticLevel(P), T = M.model.levels.find(l => l.id === 'at-L1'); if (T) T.rooms.forEach(r => { const q = L.rooms.find(x => x.id === r.id); r.attic = roomAttic(q || {}); }); C.atticRooms(P).forEach(r => { const q = C.roomRect(r); M.labels.push({ l: P.levels.indexOf(L), x: q.x + q.w / 2, y: q.y + q.d / 2, a: q.w * q.d, n: wordsOnly(r.name, 40) || C.KINDS[C.kindOf(r)].n, s: C.size(q) }); }); }
  else roomsOf(P).forEach(q => { let x = q.b.x + q.b.w / 2, y = q.b.y + q.b.h / 2; if (!inPoly(x, y, q.r.points)) { x = q.r.points.reduce((a, p) => a + p.x, 0) / q.r.points.length; y = q.r.points.reduce((a, p) => a + p.y, 0) / q.r.points.length; } const c = clearOf(P, q); M.labels.push({ l: q.li, r: s(q.r.id), x, y, a: q.a, n: q.name, s: noSize(P, q) ? '' : c ? C.feet(c.w) + ' × ' + C.feet(c.d) : sizeOf(q), o: !!q.r.outdoor }); });
  if (arr(P.levels).some(noSizesOut)) { M.nodims = true; const by = M.labels.slice().sort((x, y) => x.a - y.a); by.forEach((l, i) => { l.a = i + 1; }); }   /* patch PBSIMPLE: no measurements to turn on, and the order of the rooms instead of their areas */
  try { roomPart(P, M, CORE, o.catalog); } catch (e) { console.warn('rooms', e); }
  if (O.hasOutdoor(P)) { M.out = true; M.mats = outMats(P, o.catalog); M.under = arr(P.levels).some(l => O.itemsOf(l).some(i => i.od.k === 'cover')); if (!M.rooms) M.labels = M.labels.filter(q => q.o && !/bed|path/i.test(q.n)); M.notes = ['This is a design. Every size is to be measured on site before anything is ordered, and the final layout may change.', 'Colors on a screen are close, not exact. Furniture, TVs and plants show how it could look.']; }   /* patch OUTDOOR */
  { const nt = wordsOnly(my.note, 300); if (nt) M.note = nt; } if (o.no3d) { M.no3d = true; M.text = M.text.replace(/ ?Drag to turn it[^.]*\.(?= |$)/, '').replace(/^A 3D look at/, 'A look at'); }   /* patch PBSIMPLE: the note of the Send step; a page of pictures only */
  M.photos = arr(o.photos).filter(p => p && PIC.test(s(p.src))).slice(0, 10).map(p => ({ src: p.src, cap: wordsOnly(p.cap, 100) }));
  return M;
}

const CSS = `:root{--bg:#f4f6fb;--ink:#0f1b3a;--muted:#4d5a78;--panel:#fff;--line:#d7ddea;--band:#0b1f4b;--acc:#c8960c;--ok:#2fbf78;--mid:#f7b924;--low:#a6adbd}
*{box-sizing:border-box;min-width:0}html,body{margin:0}body{background:var(--bg);color:var(--ink);font:16px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;-webkit-text-size-adjust:100%;overflow-x:hidden}
.band{padding:clamp(16px,3vw,36px) max(16px,5vw)}.top{background:var(--band);color:#fff;padding-top:calc(env(safe-area-inset-top,0px) + 22px)}.wrap{max-width:1240px;margin:0 auto}
.logo{display:block;height:clamp(56px,8vw,88px);width:auto;margin:0 0 12px}h1{font-size:clamp(28px,4.4vw,46px);line-height:1.08;font-weight:800;margin:0 0 8px;letter-spacing:-.01em;overflow-wrap:anywhere}.lede{margin:0;max-width:70ch;color:#c9d4f0;white-space:pre-line;overflow-wrap:anywhere}.top+.band{padding-top:clamp(16px,3vw,36px)!important}.nt{margin-top:12px;padding-left:12px;border-left:3px solid var(--acc);color:#fff}
.figs{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-top:18px}.fig{background:rgba(255,255,255,.08);border-radius:12px;padding:11px 14px}.fig b{display:block;font-size:clamp(19px,2.4vw,27px);line-height:1.15;font-weight:800}.fig span{font-size:13px;color:#c9d4f0}.fig.ok b{color:#7fe0b0}.fig.mid b{color:#ffd27a}.fig.acc b{color:#fff}
.stage{display:grid;grid-template-columns:minmax(0,1fr) 290px;gap:18px;align-items:start}.view{position:relative;background:linear-gradient(#cfe0f2,#eef3f8);border-radius:14px;overflow:hidden;height:min(68vh,660px);min-height:380px}#m3d{position:absolute;inset:0}canvas{display:block;touch-action:none}
.lbs{position:absolute;inset:0;pointer-events:none;overflow:hidden}.lb{position:absolute;left:0;top:0;max-width:170px;padding:3px 9px;border-radius:9px;background:rgba(12,20,45,.84);color:#fff;font-size:13px;line-height:1.25;text-align:center;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;will-change:transform}.lb small{display:block;font-weight:500;font-size:12px;opacity:.9}.lb.dim{background:rgba(255,255,255,.94);color:#0f1b3a;border:1px solid #b9c2d6}
.key{display:flex;flex-wrap:wrap;gap:6px 14px;margin:10px 2px 0;font-size:13.5px;color:var(--muted)}.key i{font-style:normal;display:flex;align-items:center;gap:6px}.key i::before{content:"";width:12px;height:12px;border-radius:3px;background:var(--c)}
.side{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:16px}.side h2,.notes h3{font-size:18px;line-height:1.2;margin:0 0 10px;font-weight:800}.seg{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:4px;background:var(--bg);border-radius:10px;padding:4px;margin-bottom:12px}.seg button{min-height:44px;border:0;border-radius:8px;background:transparent;color:var(--ink);font:600 14px/1.15 inherit;font-family:inherit;cursor:pointer;padding:4px}.seg button[aria-pressed=true]{background:var(--band);color:#fff}
.chk{display:flex;gap:10px;align-items:center;font-size:15px;min-height:44px;cursor:pointer}.chk input{width:20px;height:20px;accent-color:var(--band);margin:0}button:focus-visible,input:focus-visible{outline:3px solid var(--acc);outline-offset:2px}.hint{font-size:13px;color:var(--muted);margin:6px 0 0}
.notes{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(260px,100%),1fr));gap:20px}.notes ul{padding-left:18px;margin:0}.notes li{margin:0 0 6px;color:var(--muted);font-size:15px;overflow-wrap:anywhere}.pics{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(300px,100%),1fr));gap:12px}.pics figure{margin:0}.pics img{width:100%;height:240px;object-fit:cover;border-radius:12px;display:block}.pics figcaption{font-size:13.5px;color:var(--muted);margin-top:5px;overflow-wrap:anywhere}.no3d{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:24px;text-align:center;color:var(--muted)}
.seg.wrap{grid-auto-flow:row;grid-template-columns:1fr 1fr}.seg button[hidden]{display:none}.mats>div,.walls>div{display:grid;gap:14px}.mats>div{grid-template-columns:repeat(auto-fill,minmax(150px,1fr))}.walls>div{grid-template-columns:repeat(auto-fit,minmax(min(420px,100%),1fr))}.mats>div[hidden],.walls>div[hidden]{display:none}
.mat{background:var(--panel);border:1px solid var(--line);border-radius:12px;overflow:hidden}.mat img{display:block;width:100%;height:104px;object-fit:cover;background:#e9ecf3}.mat b,.mat span{display:block;padding:0 12px;overflow-wrap:anywhere}.mat b{font-size:13px;color:var(--muted);font-weight:600;margin-top:9px}.mat span{font-size:15px;font-weight:700;line-height:1.3;margin-bottom:11px}
.walls figure{margin:0;background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:12px 14px 14px}.walls figcaption{font-weight:700;font-size:15px;margin-bottom:6px}.walls svg{display:block;width:100%;height:auto;max-height:380px}h2.h{font-size:clamp(20px,2.4vw,26px);line-height:1.2;margin:0 0 14px;font-weight:800}
.pad{position:absolute;right:12px;bottom:12px;display:grid;grid-template-columns:repeat(3,48px);gap:6px}.pad[hidden]{display:none}.pad button{height:48px;border:0;border-radius:10px;background:rgba(12,20,45,.82);color:#fff;font-size:19px;touch-action:none;user-select:none;-webkit-user-select:none}.pad button:nth-child(4){grid-column:2}
@media(max-width:860px){.mats>div{grid-template-columns:1fr 1fr;gap:10px}.mat img{height:84px}.seg.wrap{grid-template-columns:1fr 1fr 1fr}.stage{grid-template-columns:minmax(0,1fr);gap:12px}.view{height:min(56vh,480px);min-height:330px;margin:0 -8px}.figs{grid-template-columns:1fr 1fr}.side{padding:12px 14px}.ticks{display:grid;grid-template-columns:1fr 1fr;column-gap:12px}.chk{font-size:14px;line-height:1.2}.lb{font-size:11.5px;padding:2px 7px;max-width:130px}.lb small{font-size:11px}}
@media print{.side{display:none}.view{height:480px}}`;
/* o: { bundle (vendor/designpage.js), logo (data: picture) } */
export function pageHtml(M, o = {}) {
  const at = M.kind === 'attic', roof = arr(M.model.roofs).length > 0, seg = (g, l, b) => `<div class="seg" role="group" aria-label="${esc(l)}" data-seg="${g}">${b.map(([v, t, on]) => `<button type="button" data-v="${v}" aria-pressed="${!!on}">${t}</button>`).join('')}</div>`, tick = (k, l, on) => `<label class="chk"><input type="checkbox" data-tick="${k}"${on ? ' checked' : ''}> ${l}</label>`, li = l => `<ul>${l.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
  if (M.no3d) { M = { ...M, mats: arr(M.mats).map(m => ({ ...m, kind: 'line' })), looks: M.looks && M.looks.map(k => ({ ...k, mats: k.mats.map(m => ({ ...m, kind: 'line' })) })) }; }
  const out = !!M.out, rm = !!M.rooms, one = rm && M.rooms.length === 1, SG = (g, l, b) => seg(g, l, b).replace('class="seg"', 'class="seg wrap"');
  const lv = M.model.levels.filter(l => arr(l.walls).length || arr(l.rooms).length).length, floors = !at && !M.inside && lv > 1 ? `<h2>Floors</h2>${seg('floor', 'Floors', M.model.levels.map((l, i) => [i, i === M.model.levels.length - 1 ? 'All' : ['1st', '2nd', '3rd', '4th'][i] || i + 1, i === M.model.levels.length - 1]))}` : '';
  const below = at && !!M.model.attic.below;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex"><meta name="referrer" content="no-referrer"><meta name="generator" content="GrayCo PlanBuilder">
<title>${esc(M.title)}</title><style>${CSS}</style></head><body>
<section class="band top"><div class="wrap">${PIC.test(s(o.logo)) ? `<img class="logo" src="${o.logo}" alt="GrayCo Construction Services">` : ''}<h1>${esc(M.title)}</h1><p class="lede">${esc(M.text)} Prepared by GrayCo Construction Services.</p>${M.note ? `<p class="lede nt">${esc(M.note)}</p>` : ''}
<div class="figs">${M.figs.map(f => `<div class="fig ${/^(ok|mid|acc)$/.test(f.c) ? f.c : ''}"><b>${esc(f.v)}</b><span>${esc(f.l)}</span></div>`).join('')}</div></div></section>
${M.no3d ? '' : `<section class="band"><div class="wrap stage"><div><div class="view" id="view"><div id="m3d" role="img" aria-label="3D model, drag to turn"></div><div class="lbs" id="lbs" aria-hidden="true"></div>${rm ? '<div class="pad" id="pad" hidden><button type="button" data-k="ArrowLeft" aria-label="Turn left">⟲</button><button type="button" data-k="ArrowUp" aria-label="Forward">▲</button><button type="button" data-k="ArrowRight" aria-label="Turn right">⟳</button><button type="button" data-k="ArrowDown" aria-label="Back">▼</button></div>' : ''}</div>${at ? '<div class="key"><i style="--c:var(--ok)">7′ and up: room height</i><i style="--c:var(--mid)">5′ to 7′: storage</i><i style="--c:var(--low)">under 5′</i></div>' : ''}</div>
<aside class="side">${floors}${rm && M.looks.length > 1 ? `<h2>Looks</h2>${seg('look', 'Looks', M.looks.map((k, i) => [i, esc(k.n), i === 0]))}` : ''}${roof && !M.inside ? `<h2>Roof</h2>${seg('roof', 'Roof', [['solid', 'Solid', out], ['ghost', 'See-through'], ['off', 'Off', !out]])}` : ''}${out ? `<h2>Light</h2>${seg('light', 'Light', [['day', 'Day', 1], ['eve', 'Evening']])}` : ''}<div class="ticks">${at ? (below ? tick('house', 'House below', 1) : '') + tick('frame', 'Rafters', 0) + tick('rooms', 'Rooms, stair &amp; walls', 1) : ''}${tick('names', out ? 'Names' : 'Room names', !(rm && M.inside) && !out)}${M.nodims ? '' : tick('dims', 'Measurements', 0)}</div>${rm ? `<h2>Look around</h2>${one ? '' : seg('room', 'Room', M.rooms.map((q, i) => [i, esc(q.n), i === 0]))}${SG('cam', 'View', [['3d', M.inside ? '3D view' : 'Whole plan', 1], ...(M.inside ? [] : [['room', 'The room']]), ['top', 'From above'], ...M.looks[0].walls.filter(w => w.r === M.rooms[0].id).map(w => ['w' + w.i, w.t]), ['walk', 'Stand inside']])}` : out ? SG('cam', 'View', [['yard', 'The yard', 1], ...(M.under ? [['in', 'Under the roof']] : []), ['top', 'From above'], ['3d', 'Whole house']]) : seg('cam', 'View', [['3d', '3D view', 1], ['top', 'Top view']])}<p class="hint">Drag to turn, pinch or scroll to zoom, two fingers or right-drag to slide.</p></aside></div></section>`}
${rm ? `<section class="band" style="padding-top:0"><div class="wrap"><h2 class="h">The materials</h2><div class="mats">${M.looks.map((k, i) => `<div data-look="${i}"${i ? ' hidden' : ''}>${k.mats.map(m => m.kind === 'line' ? `<div class="mat"><b>${esc(m.part)}</b><span>${esc(m.n)}</span></div>` : `<div class="mat"><img alt="" data-m="${esc(m.id)}" data-kind="${esc(m.kind)}"${m.lay ? ` data-lay="${esc(m.lay)}"` : ''}${m.metal ? ` data-metal="${esc(m.metal)}"` : ''}${m.hw ? ` data-hw="${esc(m.hw)}"` : ''}><b>${esc(m.part)}</b><span>${esc(m.n)}</span></div>`).join('')}</div>`).join('')}</div></div></section>
<section class="band" style="padding-top:0"><div class="wrap"><h2 class="h">The walls, straight on</h2><div class="walls">${M.looks.map((k, i) => `<div data-look="${i}"${i ? ' hidden' : ''}>${k.walls.map(w => `<figure><figcaption>${esc(one ? w.t : M.rooms.find(q => q.id === w.r).n + ', ' + w.t.toLowerCase())}</figcaption>${w.svg}</figure>`).join('')}</div>`).join('')}</div></div></section>` : ''}
${out && arr(M.mats).length ? `<section class="band" style="padding-top:0"><div class="wrap"><h2 class="h">The materials</h2><div class="mats"><div>${M.mats.map(m => `<div class="mat">${m.kind === 'line' ? '' : `<img alt="" data-od="${esc(m.id)}">`}<b>${esc(m.part)}</b><span>${esc(m.n)}</span></div>`).join('')}</div></div></div></section>` : ''}
${M.photos && M.photos.length ? `<section class="band"${M.no3d ? '' : ' style="padding-top:0"'}><div class="wrap"><div class="pics">${M.photos.map(p => `<figure><img src="${p.src}" alt="${esc(p.cap || 'Photo')}">${p.cap ? `<figcaption>${esc(p.cap)}</figcaption>` : ''}</figure>`).join('')}</div></div></section>` : ''}
<section class="band" style="padding-top:0"><div class="wrap notes">${M.list.length ? `<div><h3>What’s in the plan</h3>${li(M.list)}</div>` : ''}${at ? `<div><h3>Reading the colours</h3>${li(['Green: 7′ or more of headroom.', 'Amber: 5′ to 7′, good for storage.', 'Grey: under 5′, behind the knee walls.'])}</div>` : ''}<div><h3>Please note</h3>${li(M.notes)}</div></div></section>
${M.no3d ? '' : `<script>${o.bundle || ''}</script><script>GCDesignPage.start(${safeJson({ kind: M.kind, model: M.model, labels: M.labels, ...(M.nodims ? { nodims: true } : {}), ...(out ? { out: true } : {}), ...(rm ? { rooms: M.rooms.map(q => ({ li: q.li, id: q.id, w: M.looks[0].walls.filter(w => w.r === q.id).map(w => [w.i, w.t]) })), inside: M.inside, looks: M.looks.map((k, i) => (i ? { model: k.model } : {})) } : {}) })});</script>`}</body></html>`;
}
