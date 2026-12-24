// roomchoices.js — patch ROOMDESIGN (owner 12/24: "different styles should be shown to customers and they can pick their colors and designs based
// off the 3d rendering"). What a customer may choose, and how a choice goes on the plan. One set of rules for the customer's page (roompick.js), the
// staff side (roomchoiceui.js) and the server's list of allowed ids (tools/build_choices.mjs). A choice = { theme, picks { slot: catalog id } } for a
// room. Only looks and models change: walls, places and sizes are not the customer's. No prices anywhere.
import * as R from './room-core.js';
import { findProduct } from './catalog.js';
import { SECTIONS, LAYN, laysFor, SPLASH, trimOf } from './roomcat.js';
import { METALS, PULLS } from './roomlib.js';
import { applyTheme, themesFor, THEMES } from './roomthemes.js';
import { cabName } from './themepic.js';
import { PARTS, FINISHES, GROUTS, JOINTS, BANDS, TILE_TOP, TILE_EDGES, NICHES, LAYOUTS, BY_STYLE, TAP, METAL_OF, tileFor, shapeOf, splitGrout } from './roomparts.js';
import { isTile } from './accent.js';
export { PARTS, LAYOUTS, TAP, METAL_OF, tileFor, shapeOf, isTile };
import { OWN } from './tilelook.js';
import { pointInPoly } from './geom.js';
export { suggest } from './roommatch.js';
import { sideOn } from './accent.js';
export { sideOn };

const arr = v => Array.isArray(v) ? v : [], sec = k => SECTIONS.find(s => s[0] === k)[2], rk = (k, re, no) => p => p.rk === k && (!re || re.test(p.v || '')) && !(no && no.test(p.v || ''));
/* what staff turn on or off, in plain words */
export const GROUPS = [
  ['style', 'Whole styles'], ['cab', 'Cabinets and handles'], ['counter', 'Counters'], ['tile', 'Backsplash and tile'], ['floor', 'Floor'], ['paint', 'Wall color'],
  ['metal', 'Metal, faucets and lights'], ['fix', 'Sink, vanity, tub, toilet, mirror, shower glass'], ['app', 'Appliances and hood'], ['own', 'Their own colors, pictures and products']];
export const LOOKS = { ss: 'Stainless', bk: 'Black', bs: 'Black stainless', wh: 'White', pn: 'Hidden behind cabinet doors' };
const HANG = /^(globe|cone|dome|drum|lantern|cylinder)$/;
const RANGES = { slide: 'Slide-in', pro: 'Pro style, gas', ind: 'Induction', back: 'Knobs at the back', coil: 'Coil burners', classic: 'Classic, brass details' };
const doors = p => sec('door')(p), code = o => Object.entries(o).map(([id, name]) => ({ id, name, code: true }));
/* slot, group, name, name in Spanish, how it is drawn, its options */
const S = (k, g, n, es, pic, of, more) => ({ k, g, n, es, pic, of, ...(more || {}) });
const CAB = [S('cab', 'cab', 'Cabinets', 'Gabinetes', 'door', doors)], HW = S('hw', 'cab', 'Handles', 'Manijas', 'hw', () => PULLS.map(h => ({ id: h[0], name: h[1], code: true })), { list: 1 }), CTR = S('counter', 'counter', 'Counter', 'Encimera', 'slab', (q => p => q(p) && !/^ctr-od-/.test(p.id))(sec('top'))), FLOOR = S('floor', 'floor', 'Floor', 'Piso', 'floor', p => p.kind === 'floor' && p.category === 'flooring' && !/epoxy|vct|comm|sealed/i.test(p.id)), PAINT = S('paint', 'paint', 'Wall color', 'Color de pared', 'paint', p => p.category === 'paint' && p.kind === 'wall' && !/pick color/i.test(p.name) && !/^pnt-(ceiling|ext)/.test(p.id)), METAL = S('metal', 'metal', 'Metal', 'Metal', 'metal', () => METALS.map(m => ({ id: m[0], name: m[1], code: true })), { list: 1 }),
  LAY = S('lay', 'tile', 'How it is laid', 'Colocación', '', () => Object.entries(LAYN).map(([id, name]) => ({ id, name, code: true })), { list: 1, sub: 1 }), HIGH = S('high', 'tile', 'How high', 'Altura', '', () => SPLASH.filter(q => q[0] !== 'range').map(([id, name]) => ({ id, name, code: true })), { list: 1, sub: 1 });
/* one wall in its own color: which side of the room (w1, w2 …; "no" = none), and its paint */
const ACC = [S('acc', 'paint', 'Accent wall', 'Pared de acento', 'paint', p => PAINT.of(p) || (!!p.tw && sec('tile')(p)), { sub: 1 }), S('acw', 'paint', 'Which wall', 'Qué pared', '', () => [{ id: 'no', name: 'None', code: true }, ...Array.from({ length: 16 }, (x, i) => ({ id: 'w' + (i + 1), name: 'Wall ' + (i + 1), code: true }))], { list: 1, sub: 1 }), S('accl', 'paint', 'Accent tile laid', 'Colocación del azulejo de acento', '', LAY.of, { list: 1, sub: 1 })];
/* patch PARTS: the metal of every single part (m + part), and the small things of a tiled wall */
const MET = sp => PARTS.filter(p => p[3].includes(sp)).map(p => S('m' + p[0], 'metal', p[1], p[2], 'metal', () => FINISHES.map(m => ({ id: m[0], name: m[1], es: m[2], code: true })), { list: 1, sub: 1, part: p[0], up: 'metal' })), words = (l, no) => () => l.map(q => ({ id: q[0] || no, name: q[1], es: q[q.length - 1], code: true }));
const SEAM = [S('grout', 'tile', 'Grout', 'Boquilla', 'grout', words(GROUTS, 'auto'), { list: 1, sub: 1 }), S('joint', 'tile', 'Grout line', 'Ancho de la boquilla', '', words(JOINTS, 'std'), { list: 1, sub: 1 })], WALLT = [S('th', 'tile', 'Shower tile height', 'Altura del azulejo', '', words(TILE_TOP, 'std'), { list: 1, sub: 1 }), S('band', 'tile', 'Accent band', 'Franja de acento', 'tile', sec('tile'), { sub: 1, up: 'tile', none: 'No band' }), S('bandat', 'tile', 'Where the band goes', 'Dónde va la franja', '', words(BANDS, 'one'), { list: 1, sub: 1 }), S('nich', 'tile', 'Niche tile', 'Azulejo del nicho', 'tile', sec('tile'), { sub: 1, up: 'tile', none: 'Same as the walls' }), S('nichk', 'tile', 'Shower niche', 'Nicho de la ducha', '', words(NICHES, 'one'), { list: 1, sub: 1 }), S('edge', 'tile', 'Tile edge', 'Borde del azulejo', '', words(TILE_EDGES, 'no'), { list: 1, sub: 1 })];
export const SLOTS = {
  kitchen: [...CAB, S('isl', 'cab', 'Island', 'Isla', 'door', doors), HW, CTR, S('splash', 'tile', 'Backsplash', 'Salpicadero', 'tile', sec('bs'), { slab: 1 }), LAY, HIGH, ...SEAM, FLOOR, PAINT, ...ACC, METAL, ...MET('kitchen'), S('fau', 'metal', 'Faucet', 'Grifo', 'model', rk('fau', /^k/)), S('light', 'metal', 'Lights', 'Luces', 'model', rk('light', HANG)), S('sink', 'fix', 'Sink', 'Fregadero', 'model', rk('sink', null, /bar|round|laundry/)),
    S('app', 'app', 'Appliances', 'Electrodomésticos', 'app', () => code(LOOKS), { list: 1 }), S('range', 'app', 'Range', 'Estufa', 'range', () => code(RANGES), { list: 1 }), S('hood', 'app', 'Hood', 'Campana', 'model', rk('hood', null, /isle/))],
  bath: [...CAB, S('van', 'fix', 'Vanity', 'Tocador', 'model', p => p.rk === 'van' && !p.size), HW, CTR, S('tile', 'tile', 'Wall tile', 'Azulejo', 'tile', sec('tile')), LAY, HIGH, ...SEAM, ...WALLT, S('pan', 'tile', 'Shower floor', 'Piso de la ducha', 'floor', p => p.kind === 'floor' && !!p.tw && p.tw <= 6), FLOOR, PAINT, ...ACC, METAL, ...MET('bath'), S('fau', 'metal', 'Faucet', 'Grifo', 'model', rk('fau', /^b/)), S('light', 'metal', 'Lights', 'Luces', 'model', rk('light', /van|sconce/)), S('mir', 'fix', 'Mirror', 'Espejo', 'model', rk('mir')), S('tub', 'fix', 'Tub', 'Bañera', 'model', rk('tub', null, /alcove|deck|corner|walkin|back/)), S('glass', 'fix', 'Shower glass', 'Vidrio de la ducha', 'model', rk('glass')), S('trim', 'metal', 'Shower head', 'Regadera', 'model', rk('trim')), S('fill', 'metal', 'Tub filler', 'Grifo de la bañera', 'model', rk('fill')), S('drain', 'fix', 'Drain', 'Desagüe', 'model', rk('drain')), S('wc', 'fix', 'Toilet', 'Inodoro', 'model', rk('wc')), S('twl', 'metal', 'Towel bar', 'Toallero', 'model', rk('acc', /^(bar|ring|heat)/)), S('tph', 'metal', 'Paper holder', 'Portarrollos', 'model', rk('acc', /^tph/))]
};
export const slotOf = (space, k) => SLOTS[space].find(s => s.k === k);
export const idFor = (slot, p) => slot.pic === 'door' ? p.id.replace(/-base$/, '') : p.id;
export function optionsOf(slot, cat) { return slot.list ? slot.of() : cat.filter(p => !p.own && slot.of(p)); }
export const prodOf = (slot, id, cat) => slot.pic === 'door' ? findProduct(cat, id + '-base') : findProduct(cat, id);
/* the words of a pick, without a maker's name, a unit or staff words */
export function nameOf(slot, id, cat) {
  if (id === 'slab') return 'Same as the counter'; if (id === 'no' || id === 'same') return slot.none || 'None'; if (slot.list) return (slot.of().find(o => o.id === id) || {}).name || ''; const p = prodOf(slot, id, cat); if (!p) return ''; if (p.own) return p.colorName || p.name;
  return slot.pic === 'door' ? cabName(cat, id) : p.name.replace(/ \((per |pick )[^)]*\)/gi, '').replace(/^[^–]*?(tile|Countertop|Interior paint|Wall paint)[^–]* – /i, '').replace(/^Interior paint – 2 coats, /, '').replace(/ – interior, 2 coats$/, '').replace(/^(Sherwin-Williams|Benjamin Moore|Behr) /, '');
}

/* ── "In this style" ── the style that was chosen, else the one nearest to what the room has now; then its cousins (the same kind of style). For one part: its
   own pick first, then what belongs to that kind of style, then what the cousins have. At most n, each only once, all from the list of that part */
export function styleOf(space, id, N, list) { const L = (list || THEMES).filter(t => t.space === space); const t = L.find(x => x.id === id); if (t) return t; const like = x => { const K = x.picks; return ['cab', 'counter', 'splash', 'tile', 'metal', 'floor', 'fau', 'van', 'paint', 'hw'].reduce((s, k) => s + (N[k] && K[k] === N[k] ? (k === 'cab' ? 3 : k === 'counter' || k === 'tile' || k === 'splash' ? 2 : 1) : 0), 0) + (N.cab && K.cab && N.cab.split('-')[1] === K.cab.split('-')[1] ? 0.5 : 0); }; return L.slice().sort((a, b) => like(b) - like(a))[0] || null; }
export function inStyle(slot, space, T, cat, list, n = 6) {
  if (!T) return []; const s = slot, k = s.part ? 'metal' : { band: 'tile', nich: 'tile', acc: 'paint', splash: 'splash' }[s.k] || s.k, tags = arr(T.tags), kin = (list || THEMES).filter(t => t !== T && t.space === space).map(t => ({ t, m: arr(t.tags).filter(g => tags.includes(g)).length })).filter(q => q.m).sort((a, b) => b.m - a.m), val = t => (k === 'isl' && !t.picks.isl ? t.picks.cab : t.picks[k]), more = tags.flatMap(g => ((BY_STYLE[g] || {})[k === 'grout' ? 'grout' : k] || []).map(x => (k === 'grout' && !x ? 'auto' : x)).slice(0, 2)), ok = new Set(optionsOf(s, cat).map(p => (s.list ? p.id : idFor(s, p)))), out = [];
  [val(T), ...more, ...kin.map(q => val(q.t))].forEach(v => { if (v && ok.has(v) && !out.includes(v) && out.length < n) out.push(v); }); return out;
}

/* ── the rooms a customer can work on ── */
export function roomsFor(P, cat) {
  const out = [], n = {}; arr(P.levels).forEach(l => arr(l.rooms).filter(r => !r.outdoor).forEach(r => {
    const its = arr(l.items).filter(i => i.phase !== 'demo' && R.roomOf(l, i) === r).map(i => findProduct(cat, i.productId)).filter(Boolean), runs = arr(l.runs).filter(q => { const F = R.frame(l, q), E = F && R.ends(q); return F && R.roomOf(l, R.at(F, (E[0] + E[1]) / 2, 1)) === r; }), bath = its.some(p => /^(van|ped|tub|shower)$/.test(p.rk || '')) || its.some(p => p.rk === 'wc') && !runs.length, space = bath ? 'bath' : runs.some(q => q.base) ? 'kitchen' : ''; if (!space) return;
    n[space] = (n[space] || 0) + 1; out.push({ id: r.id, level: l, room: r, space, runs, its, n: n[space] }); })); return out.map(q => ({ ...q, many: n[q.space] > 1 }));
}
/* what is in the room now, so the page can show it as chosen and leave out what the room does not have */
export function nowOf(q, cat) {
  const { level: l, room: r } = q, its = arr(l.items).filter(i => i.phase !== 'demo' && !i.run && !i.of && R.roomOf(l, i) === r), of = k => its.find(i => (findProduct(cat, i.productId) || {}).rk === k), wall = q.runs.find(x => x.kind !== 'island' && x.base) || q.runs.find(x => x.base), isl = q.runs.find(x => x.kind === 'island'), part = k => q.runs.flatMap(x => x.parts).find(p => p.k === k), N = { floor: r.floorId, paint: r.wallFinishId, acc: r.accentId || '', acw: r.accentId && r.accentWall >= 0 ? 'w' + (r.accentWall + 1) : 'no', ...(isTile(r.accentId) ? { accl: r.accentLay || '' } : {}) }, dr = arr(l.openings).find(o => { const w = o.type === 'door' && o.phase !== 'demo' && l.walls.find(x => x.id === o.wallId); return w && sideOn(r, w) >= 0; }), fin = (K, k, d) => (K && (K['m' + k] || K.metal)) || d, seam = K => { const g = splitGrout((K || {}).grout); N.grout = g.c || 'auto'; N.joint = g.j || 'std'; };
  if (q.space === 'kitchen') { const L = wall.look, sp = q.runs.some(x => x.kind !== 'island' && x.base), sk = part('sink'), rg = part('range'), hd = part('hood') || of('hood'), fr = part('fridge') || part('dw') || rg, lt = its.find(i => { const p = findProduct(cat, i.productId) || {}; return p.rk === 'light' && HANG.test(p.v); });
    Object.assign(N, { cab: L.cab, counter: L.counter, metal: L.metal, hw: L.hw }); if (isl && wall !== isl) N.isl = isl.look.cab; if (sp) { N.splash = L.bst === 'slab' ? 'slab' : L.splash; N.high = wall.splash === true || wall.splash == null ? 'full' : wall.splash === false ? 'no' : wall.splash; N.lay = L.lay || ''; if (L.bst !== 'slab') seam(L); }
    if (sk) { N.sink = sk.product; N.fau = L.fst ? 'rd-fau-' + L.fst : ''; N.mfau = (sk.look && (sk.look.mfau || sk.look.metal)) || L.mfau || L.fau || L.metal; } N.mpul = fin(L, 'pul', 'nickel'); if (L.hng === 'seen' || dr) N.mhng = L.mhng || (dr && dr.mhng) || L.metal; if (dr) N.mhdl = dr.mhdl || 'nickel'; if (lt) N.mlit = fin(lt.look, 'lit', L.metal); if (hd) N.hood = hd.product || hd.productId; if (lt) N.light = lt.productId; if (fr) { const id = fr.product; N.app = id === 'ap-range' ? 'ss' : /-(panel|builtin|pn)$/.test(id) ? 'pn' : (/-(ss|bk|bs|wh|pn)$/.exec(id) || [0, 'ss'])[1]; } if (rg) { const z = /range-(\w+?)-/.exec(rg.product); N.range = !z || z[1] === '30' ? 'slide' : /^(36|p30)$/.test(z[1]) ? 'pro' : RANGES[z[1]] ? z[1] : 'slide'; } }
  else { const vn = of('van'), pd = of('ped'), tub = its.find(i => { const p = findProduct(cat, i.productId) || {}; return p.rk === 'tub' && !/^(alcove|deck|corner|walkin)/.test(p.v || ''); }), sh = of('shower'), wet = sh || its.find(i => { const p = findProduct(cat, i.productId) || {}; return p.rk === 'tub' && /^(alcove|deck)/.test(p.v || ''); }), li = its.find(i => { const p = findProduct(cat, i.productId) || {}; return p.rk === 'light' && /van|sconce/.test(p.v); }), K = (vn && vn.look) || {};
    if (vn) Object.assign(N, { cab: K.cab || R.LOOK.cab, van: vn.productId, counter: K.counter || R.LOOK.counter, hw: K.hw || 'bar', high: K.bs || 'no' }); if (vn || pd) N.fau = K.fst ? 'rd-fau-' + K.fst : ''; if (wet || K.bs) { N.tile = (wet && (wet.look || {}).tile) || K.bst || ''; N.lay = (wet && (wet.look || {}).lay) || K.blay || ''; } if (sh) { N.pan = (sh.look || {}).pan || ''; N.glass = 'rd-glass-' + ((sh.look || {}).glass || 'clear'); } if (tub) N.tub = tub.productId; if (of('wc')) N.wc = of('wc').productId; if (of('mir')) N.mir = of('mir').productId; if (li) N.light = li.productId; N.metal = K.metal || (((sh || tub || wet || {}).look) || {}).metal || 'chrome';
    const T = K.fst || vn || pd, wl = (wet && wet.look) || {}, tb = (tub && tub.look) || {}, ac = re => its.find(i => { const p = findProduct(cat, i.productId) || {}; return p.rk === 'acc' && re.test(p.v); }), tw = ac(/^(bar|ring|heat)/), tp = ac(/^tph/), dm = N.metal; if (T) N.mfau = fin((vn || pd).look, 'fau', dm); if (vn) N.mpul = fin(K, 'pul', dm); if (sh) Object.assign(N, { mshf: fin(wl, 'shf', dm), drain: 'rd-drain-' + (wl.drain || 'square'), nich: wl.nich || 'same', nichk: wl.niche === 'no' ? 'no' : wl.nichk || 'one' }); if (wet) Object.assign(N, { mshd: fin(wl, 'shd', dm), mdrn: fin(wl, 'drn', dm), trim: 'rd-trim-' + trimOf(wl), th: wl.th || 'std', band: wl.band || 'no', edge: wl.edge || 'no' }); if (wet && wl.band) N.bandat = wl.bandat || 'one'; if (wet || N.high && N.high !== 'no') seam(wet ? wl : K); if (tub) Object.assign(N, { mfil: fin(tb, 'fil', dm), fill: 'rd-fill-' + (tb.fill || 'floor') }); if (of('mir')) N.mmir = fin(of('mir').look, 'mir', dm); if (li) N.mlit = fin(li.look, 'lit', dm); if (sh || dr) { N.mhng = fin(sh && wl, 'hng', (dr && dr.mhng) || dm); N.mhdl = fin(sh && wl, 'hdl', (dr && dr.mhdl) || dm); } if (tw) { N.twl = tw.productId; N.mtwl = fin(tw.look, 'twl', dm); } if (tp) { N.tph = tp.productId; N.mtph = fin(tp.look, 'tph', dm); } }
  return N;
}

/* back, front, left or right: how staff call a wall on the drawing */
export function wallWord(room, w) { const i = +String(w || '').slice(1) - 1, P = room.points, a = P[i], b = a && P[(i + 1) % P.length]; if (!a) return 'one'; const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, L = Math.hypot(b.x - a.x, b.y - a.y) || 1; let n = { x: -(b.y - a.y) / L, y: (b.x - a.x) / L }; if (!pointInPoly({ x: m.x + n.x * 0.3, y: m.y + n.y * 0.3 }, P)) n = { x: -n.x, y: -n.y }; return R.sideName(n); }
/* the style of a choice: as it was when the customer sent it (ch.tp, from the server), else as it is now */
const themeIn = (ch, space, find) => !ch || !ch.theme ? null : ch.tp && ch.tp.picks ? { id: ch.theme, space, name: ch.tp.name, tags: arr(ch.tp.tags), picks: ch.tp.picks } : find ? find(ch.theme) : THEMES.find(t => t.id === ch.theme) || null;
/* ── a choice on the plan ── allow = the groups staff turned on. A theme only changes what may be chosen */
const open = (allow, g) => !allow || !allow.length || allow.includes(g);   /* nothing listed = everything */
export const mayChoose = (allow, k, space) => { const s = slotOf(space, k); return !!s && open(allow, s.g); };
export function applyChoice(P, cat, q, ch, allow, find, own) {
  const T = open(allow, 'style') ? themeIn(ch, q.space, find) : null, th = T && T.space === q.space ? T : null, was = nowOf(q, cat), slots = SLOTS[q.space].map(s => s.k), picks = Object.fromEntries(Object.entries((ch && ch.picks) || {}).map(([k, v]) => [k, asBase(own, k, v)]).filter(([k, v]) => v && mayChoose(allow, k, q.space)));
  if (th) { const only = [...slots, 'fill', 'trim', 'frame'].filter(k => mayChoose(allow, /^(fill|trim)$/.test(k) ? 'metal' : k === 'frame' ? 'glass' : k, q.space)); applyTheme(P, q.level, th, cat, { room: q.room, only, keep: true, finish: false }); q.room.themeId = th.id; }
  if (picks.cab && !picks.isl && !th && q.runs.length && (was.isl || was.cab) === was.cab) picks.isl = picks.cab;   /* one color all through stays one color */
  if (Object.keys(picks).length) applyTheme(P, q.level, { id: '', space: q.space, tags: [], picks }, cat, { room: q.room, only: Object.keys(picks), keep: true });
  return P;
}
/* rooms: { room id: { theme, picks } }, own: the customer's own colors and pictures */
export function applyAll(P, cat, C, o = {}) { addOwn(cat, C.own); roomsFor(P, cat).forEach(q => { const ch = (C.rooms || {})[q.id]; if (ch) applyChoice(P, cat, q, ch, o.allow || C.allow, o.find, arr(C.own).concat(arr(o.extra))); }); return R.applyRooms(P, cat); }
/* the list staff read: what they picked, slot by slot, with its catalog id */
export function listOf(P, cat, C, o = {}) {
  addOwn(cat, C.own); return roomsFor(P, cat).map(q => { const ch = (C.rooms || {})[q.id] || {}, th = themeIn(ch, q.space, o.find), allow = o.allow || C.allow, N = nowOf(q, cat), rows = [];
    SLOTS[q.space].forEach(s => { if (N[s.k] === undefined || !open(allow, s.g)) return; const mine = (ch.picks || {})[s.k], id = mine || (th ? (th.picks[s.k] === '' && s.k === 'isl' ? th.picks.cab : th.picks[s.k]) : ''); if (!id || (s.sub && !mine)) return; if (/^(band|nich)$/.test(s.k) && /^(no|same)$/.test(id)) { rows.push({ slot: s, id, name: nameOf(s, id, cat), mine: true, own: null }); return; } if (s.k === 'acw') { if (id === 'no') rows.push({ slot: s, id, name: 'No accent wall', mine: true, own: null }); return; } rows.push({ slot: s, id: String(id), name: nameOf(s, String(id), cat) + (s.k === 'acc' ? ', on the ' + wallWord(q.room, (ch.picks || {}).acw) + ' wall' : ''), mine: !!mine, own: arr(C.own).find(w => w.id === id) || null }); });
    return { id: q.id, space: q.space, name: (q.space === 'bath' ? 'Bathroom' : 'Kitchen') + (q.many ? ' ' + q.n : ''), theme: th, rows }; }).filter(r => r.theme || r.rows.length);
}

/* ── "Don't see it? Add your own" ── a color, or a picture of a material, becomes a look of its own kind in this page's list (never in the catalog by itself) */
export const OWN_ID = /^own-[a-z0-9]{4,20}$/;
export function ownProduct(w) {
  const s = SLOTS.kitchen.find(x => x.k === w.slot) || SLOTS.bath.find(x => x.k === w.slot); if (!s || !OWN_ID.test(w.id)) return []; const b = { id: w.id, own: true, name: w.name, colorName: w.name, color: /^#[0-9a-f]{6}$/i.test(w.color || '') ? w.color : '#cfcac0', unit: s.pic === 'door' ? 'LF' : 'SF', price: 0, labor: 0, sku: '', vendor: '', notes: '', priceNeeded: true, laborNeeded: true };
  if (s.pic === 'door') { const d = { ...b, category: 'cabinet', kind: 'object', finish: w.door || 'Shaker', w: 3 }; return [{ ...d, id: w.id + '-base', objType: 'base', h: 3, d: 2 }, { ...d, id: w.id + '-wall', objType: 'wall', h: 2.5, d: 1 }]; }
  if (s.pic === 'slab') return [{ ...b, category: 'countertop', kind: 'object', w: 3, h: 0.125, d: 2.1, vein: 'fine' }]; if (s.pic === 'tile') return [{ ...b, category: 'tile', kind: 'wall', tw: w.pic ? 48 : 6, th: w.pic ? 48 : 3, lay: w.pic ? 'stack' : 'brick', gloss: 1 }];
  if (s.pic === 'floor') return [{ ...b, category: 'flooring', kind: 'floor', tw: 48, th: 48, lay: 'stack' }]; if (s.pic === 'paint') return [{ ...b, category: 'paint', kind: 'wall' }]; return [];
}
/* a product they want that we do not list: drawn as the closest one we have (base), under its own name and id, with no price of its own */
const LOOKONLY = /^(fau|glass|app|range|metal|hw|lay|high)$/, asBase = (own, k, id) => { const w = OWN_ID.test(id) && arr(own).find(x => x.id === id); return w && w.kind === 'product' && LOOKONLY.test(k) ? w.base || '' : id; };
const like = (cat, w) => { if (!w.base || LOOKONLY.test(w.slot) || !OWN_ID.test(w.id)) return []; const s = SLOTS.kitchen.find(x => x.k === w.slot) || SLOTS.bath.find(x => x.k === w.slot); return (s && s.pic === 'door' ? ['-base', '-wall'] : ['']).map(e => { const p = findProduct(cat, w.base + e); return p && { ...p, id: w.id + e, name: w.name, colorName: p.colorName, own: true, price: 0, labor: 0, priceNeeded: true, laborNeeded: true, sku: '', vendor: '', url: '' }; }).filter(Boolean); };
export function addOwn(cat, own) { arr(own).forEach(w => { if (w) (w.kind === 'product' ? like(cat, w) : ownProduct(w)).forEach(p => { const i = cat.findIndex(x => x.id === p.id); if (i >= 0) cat[i] = p; else cat.push(p); }); }); }
/* the picture of a material, on the 3D and on its button */
export function ownPicture(id, img) { const c = document.createElement('canvas'), z = 512, W = img.naturalWidth || img.width, H = img.naturalHeight || img.height, m = Math.min(W, H); c.width = c.height = z; c.getContext('2d').drawImage(img, (W - m) / 2, (H - m) / 2, m, m, 0, 0, z, z); OWN.set(id, c); return c; }
export const OWN_SLOTS = { color: ['cab', 'isl', 'splash', 'tile', 'paint', 'counter', 'floor'], photo: ['counter', 'splash', 'tile', 'floor', 'pan'] };
/* one tap on a layout: this tile laid so, or the nearest tile that has that shape. → { id, lay } or null */
export const layoutPick = (slot, layout, id, cat) => tileFor(layout, findProduct(cat, id), cat.filter(p => slot.of(p)));
export { themesFor, laysFor };
/* the picture of an appliance look / a range */
export const APPPIC = { app: v => (v === 'pn' ? 'rd-fr-col-pn' : 'rd-fr-french-' + v), range: v => ({ slide: 'rd-range-30-ss', pro: 'rd-range-36-ss', ind: 'rd-range-ind-ss', back: 'rd-range-back-ss', coil: 'rd-range-coil-wh', classic: 'rd-range-classic-cream' }[v]) };
/* a picture made small on the device: drawn again, so where and when it was taken is gone */
export function shrink(file, max = 1600, q = 0.85) { return new Promise((res, rej) => { if (!/^image\//.test(file.type || '') && !/\.(jpe?g|png|webp|heic)$/i.test(file.name || '')) return rej(new Error('type')); const u = URL.createObjectURL(file), im = new Image(); im.onload = () => { const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k)); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); res({ data: c.toDataURL('image/jpeg', q), c }); }; im.onerror = () => { URL.revokeObjectURL(u); rej(new Error('type')); }; im.src = u; }); }
