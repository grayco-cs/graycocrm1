// roomdraw-core.js — patch ROOMDESIGN (owner 12/24: "I can also put a plan on paper with measurements and as long as it's clear it should design my kitchen
// with a drawing measurement photo of a drawing etc"). A room as a list of its walls, going round to the right from the top left corner, each with the size
// written for it. Pure: sizes in words → feet, does it close, which wall does not add up, and the room, doors and windows on the plan. A size nobody
// wrote is never filled in: it stays empty and is asked for.
import { parseFtIn, fmtFtIn, projectOnSeg, polyArea } from './geom.js';
import { addRoom, addOpening, wallsForRoom, swingDoorsIntoRooms } from './model.js';
import { findProduct } from './catalog.js';
import { partKind, roomOf } from './room-core.js';

const arr = v => Array.isArray(v) ? v : [], S = v => v == null ? '' : String(v).trim();
export const DIR = { R: { x: 1, y: 0 }, D: { x: 0, y: 1 }, L: { x: -1, y: 0 }, U: { x: 0, y: -1 } };
export const SHAPES = { rect: ['Rectangle', 'RDLU'], l: ['L shape', 'RDLDLU'], u: ['U shape', 'RDLULDLU'], galley: ['Galley', 'RDLU'] };
export const KINDS = { door: ['Door', 'dr-int-6p'], double: ['Double door', 'dr-french-int'], sliding: ['Sliding glass door', 'dr-patio'], window: ['Window', 'wn-slide-5030-white'], opening: ['Open doorway', 'op-cased'] };
export const FIX = { sink: 'Sink', range: 'Range', fridge: 'Refrigerator', dishwasher: 'Dishwasher', island: 'Island', vanity: 'Vanity', toilet: 'Toilet', tub: 'Tub', shower: 'Shower' };
export const letter = i => 'ABCDEFGHIJKLMNOPQRST'[i] || String(i + 1), GAP = 2 / 12;   /* two sides may differ by 2″: a real room is never dead square */

/* 12' 6 1/2" · 12-6 · 12½' · 150" → feet; NaN = not a size */
const frac = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅛': 0.125, '⅜': 0.375, '⅝': 0.625, '⅞': 0.875 };
const plain = t => S(t).replace(/[’′`]/g, "'").replace(/[”″]/g, '"').replace(/(\d*)\s*([½¼¾⅛⅜⅝⅞])/g, (m, a, b) => String((+a || 0) + frac[b])).replace(/(\d+)[\s-]+(\d+)\/(\d+)/g, (m, a, n, d) => +d ? String(+a + n / d) : m).replace(/(^|[^\d.])(\d+)\/(\d+)/g, (m, a, n, d) => +d ? a + n / d : m).replace(/'\s*-\s*/g, "'");
export function feet(t) { const v = parseFtIn(plain(t)); return v > 0 && v < 400 ? v : NaN; }
const zero = t => /^0\s*(['"]|ft|in)?$/.test(S(t)), dist0 = t => zero(t) ? 0 : feet(t);
const bare = t => /^\d+(\.\d+)?$/.test(plain(t));
/* what the paper says → what goes in the box, and is it plain enough? A number with no feet or inches mark is always one to look at. */
export function boxOf(t, o = {}) {
  t = S(t); if (!t || !(dist0(t) >= 0)) return { t: '', check: false }; if (!bare(t) || zero(t)) return { t, check: o.sure === false };
  const n = +plain(t), inches = o.door ? n >= 10 : n > 40 || o.inches; return { t: inches ? n + '"' : n + "'", check: true };
}

/* an answer of the reader (netlify/functions/_lib/roomread.js) → the boxes on the screen */
export function fromRead(r) {
  const W = arr(r && r.walls), inches = W.some(w => bare(w.size) && +plain(w.size) > 40), box = (q, o) => boxOf(q && q.size, { ...o, sure: q ? q.sure : true });
  const walls = W.map(w => ({ d: w.dir, ...box(w, { inches }) })), ok = i => i >= 0 && i < walls.length;
  return { space: r && r.space === 'bath' ? 'bath' : r && r.space === 'kitchen' ? 'kitchen' : '', shape: '', walls, ceiling: box(r && r.ceiling, {}),
    openings: arr(r && r.openings).filter(o => KINDS[o.kind]).map(o => ({ kind: o.kind, wall: ok(o.wall) ? o.wall : -1, w: box(o.width, { door: true }), from: box(o.from, { door: true }), sill: o.kind === 'window' ? box(o.sill, { door: true }) : { t: '', check: false } })),
    fixtures: arr(r && r.fixtures).filter(f => FIX[f.kind]).map(f => ({ kind: f.kind, wall: ok(f.wall) ? f.wall : -1 })) };
}
export const blank = (space, shape = 'rect') => ({ space: space || '', shape, walls: [...SHAPES[shape][1]].map(d => ({ d, t: '', check: false })), openings: [], fixtures: [], ceiling: { t: '', check: false } });

/* turned a quarter, or seen in a mirror: the sizes go along */
export function turn(D) { const n = { R: 'D', D: 'L', L: 'U', U: 'R' }; D.walls.forEach(w => { w.d = n[w.d]; }); return D; }
export function mirror(D) {
  const n = D.walls.length, f = { R: 'R', L: 'L', U: 'D', D: 'U' }, at = i => i < 0 ? i : n - 1 - i, was = D.walls; D.walls = was.slice().reverse().map(w => ({ ...w, d: f[w.d] }));
  D.openings.forEach(o => { const L = o.wall >= 0 ? feet(was[o.wall].t) : NaN, a = dist0(o.from.t), w = feet(o.w.t); if (o.from.t) o.from = L > 0 && a >= 0 && w > 0 && L - a - w >= 0 ? { t: fmtFtIn(L - a - w, 0.125), check: o.from.check } : { t: '', check: false }; o.wall = at(o.wall); }); D.fixtures.forEach(x => { x.wall = at(x.wall); }); return D;
}

/* what still has to be answered: { need, check (keys of boxes), wrong [text], off [walls], hint { wall: feet }, note, ready } */
export function look(D) {
  const L = D.walls.map(w => feet(w.t)), out = { need: [], check: [], wrong: [], off: [], hint: {}, note: '', L }, names = l => l.length > 1 ? l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1] : l[0] || '', tot = l => l.reduce((z, i) => z + L[i], 0);
  L.forEach((v, i) => { if (!(v > 0)) { out.need.push('w' + i); if (D.walls[i].t) out.wrong.push(`Wall ${letter(i)}: “${D.walls[i].t}” is not a size. Write it like 12' 6".`); } });
  for (const [p, q, a, b] of [['R', 'L', 'top', 'bottom'], ['D', 'U', 'right side', 'left side']]) {
    const of = d => D.walls.map((w, i) => w.d === d ? i : -1).filter(i => i >= 0), P = of(p), Q = of(q), miss = [...P, ...Q].filter(i => !(L[i] > 0));
    if (miss.length === 1) { const m = miss[0], mine = (P.includes(m) ? P : Q).filter(i => i !== m), v = tot(P.includes(m) ? Q : P) - tot(mine); if (v > 0.2) out.hint[m] = Math.round(v * 96) / 96; else out.wrong.push(`Walls ${names([...P, ...Q].filter(i => i !== m).map(letter))} leave no room for wall ${letter(m)}. One of them is off.`); }
    if (miss.length) continue; const x = tot(P), y = tot(Q), d = Math.abs(x - y), say = (l, v) => `${l.length > 1 ? 'walls' : 'wall'} ${names(l.map(letter))} ${l.length > 1 ? 'add up to' : 'is'} ${fmtFtIn(v)}`;
    if (d > GAP + 1e-6) { const t = say(P, x); out.wrong.push(`${t[0].toUpperCase() + t.slice(1)}, but ${say(Q, y)}. They have to match. Look at them again.`); out.off.push(...P, ...Q); } else if (d > 0.02) out.note = `The ${a} and the ${b} are ${fmtFtIn(d, 0.5)} apart. We use the ${a}.`;
  }
  if (!out.need.length && !out.wrong.length && crosses(corners(D))) out.wrong.push('With these sizes the walls run through each other. Look at the short ones again.');
  D.openings.forEach((o, i) => {
    const n = `${KINDS[o.kind][0]} ${i + 1}`, w = feet(o.w.t), a = dist0(o.from.t); if (o.wall < 0) out.need.push(`o${i}wall`); if (!(w > 0)) out.need.push(`o${i}w`); if (!(a >= 0)) out.need.push(`o${i}from`); if (o.sill.t && !(dist0(o.sill.t) >= 0)) out.wrong.push(`${n}: the height off the floor is not a size.`);
    if (o.wall < 0 || !(w > 0 && a >= 0 && L[o.wall] > 0)) return; if (a + w > L[o.wall] + 0.03) out.wrong.push(`${n} does not fit: ${fmtFtIn(a)} from the corner and ${fmtFtIn(w)} wide is more than wall ${letter(o.wall)}, ${fmtFtIn(L[o.wall])}.`);
    D.openings.forEach((q, j) => { const w2 = feet(q.w.t), b = dist0(q.from.t); if (j > i && q.wall === o.wall && w2 > 0 && b >= 0 && a < b + w2 - 0.02 && b < a + w - 0.02) out.wrong.push(`${n} and ${KINDS[q.kind][0].toLowerCase()} ${j + 1} are in the same place on wall ${letter(o.wall)}.`); });
  });
  D.walls.forEach((w, i) => { if (w.check && L[i] > 0) out.check.push('w' + i); }); D.openings.forEach((o, i) => ['w', 'from', 'sill'].forEach(k => { if (o[k].check && o[k].t) out.check.push(`o${i}${k}`); })); if (D.ceiling.check && D.ceiling.t) out.check.push('ceiling');
  const c = feet(D.ceiling.t); if (D.ceiling.t && !(c >= 6 && c <= 40)) out.wrong.push('The ceiling height does not look right. Write it like 8\' or 9\' 6".'); out.ready = !out.need.length && !out.check.length && !out.wrong.length; return out;
}
/* the inside corners; a size that is missing gets the average only for the little picture (o.guess), never for the room */
export function corners(D, o = {}) {
  const L = D.walls.map(w => feet(w.t)), known = L.filter(v => v > 0), avg = known.length ? known.reduce((a, b) => a + b, 0) / known.length : 10, E = D.walls.map((w, i) => ({ d: w.d, L: L[i] > 0 ? L[i] : o.guess ? avg : 0 }));
  for (const [p, q] of [['R', 'L'], ['D', 'U']]) { const A = E.filter(e => e.d === p), B = E.filter(e => e.d === q); if (!A.length || !B.length) continue; const x = A.reduce((z, e) => z + e.L, 0), y = B.reduce((z, e) => z + e.L, 0), most = l => l.reduce((a, b) => b.L > a.L ? b : a); if (Math.abs(x - y) < 1e-9) continue; if (o.guess && x < y) most(A).L += y - x; else { const m = most(B); m.L = Math.max(0.5, m.L + x - y); } }
  const P = []; let x = 0, y = 0; E.forEach(e => { P.push({ x, y }); x += DIR[e.d].x * e.L; y += DIR[e.d].y * e.L; }); const mx = Math.min(...P.map(p => p.x)), my = Math.min(...P.map(p => p.y)); return P.map(p => ({ x: Math.round((p.x - mx) * 1e6) / 1e6, y: Math.round((p.y - my) * 1e6) / 1e6 }));
}
function crosses(P) {
  const n = P.length, box = i => { const a = P[i], b = P[(i + 1) % n]; return [Math.min(a.x, b.x), Math.max(a.x, b.x), Math.min(a.y, b.y), Math.max(a.y, b.y)]; }; for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) { if (i === 0 && j === n - 1) continue; const a = box(i), b = box(j); if (a[0] <= b[1] + 0.3 && b[0] <= a[1] + 0.3 && a[2] <= b[3] + 0.3 && b[2] <= a[3] + 0.3) return true; } return !(Math.abs(polyArea(P)) > 1);
}

/* the room on the plan. Only when look(D).ready. → { room, openings } */
export function build(P, level, D, cat) {
  const t = P.settings.intThick || 0.375, C = corners(D), n = C.length, out = i => { const d = DIR[D.walls[i].d]; return { x: d.y, y: -d.x }; }, all = [].concat(...level.rooms.map(r => r.points), ...level.walls.map(w => [w.a, w.b])), dx = all.length ? Math.ceil(Math.max(...all.map(p => p.x)) + 4) : 0, k = v => Math.round(v * 1e4) / 1e4;
  const pts = C.map((p, i) => { const a = out((i + n - 1) % n), b = out(i); return { x: k(p.x + dx + (a.x + b.x) * t / 2), y: k(p.y + (a.y + b.y) * t / 2) }; }), c = feet(D.ceiling.t);
  const room = addRoom(level, pts, { name: D.space === 'bath' ? 'Bathroom' : D.space === 'kitchen' ? 'Kitchen' : 'Room' }); if (c > 0) { if (level.rooms.length === 1) { level.height = c; level.heightSrc = 'you entered'; } else room.height = c; }
  wallsForRoom(level, pts, P.settings, false).forEach(w => { w.phase = 'existing'; });   // the walls are there today
  const made = D.openings.map(q => {
    const i = q.wall, d = DIR[D.walls[i].d], w = feet(q.w.t), a = dist0(q.from.t), m = { x: C[i].x + dx + d.x * (a + w / 2) + out(i).x * t / 2, y: C[i].y + d.y * (a + w / 2) + out(i).y * t / 2 }; let best = null; level.walls.forEach(z => { const h = projectOnSeg(m, z.a, z.b); if (h.d < 0.1 && (!best || h.d < best.h.d)) best = { z, h }; }); if (!best) return null;
    const p = findProduct(cat, KINDS[q.kind][1]), e = addOpening(level, best.z, best.h.t, p), s = dist0(q.sill.t); e.width = k(w); if (q.kind === 'window' && s >= 0) e.sill = k(s); e.phase = 'existing'; return e; }).filter(Boolean);
  swingDoorsIntoRooms({ openings: made, walls: level.walls, rooms: [room] }); return { room, openings: made };
}

/* which layout puts things where the paper has them. want: [{ kind, wall }] on the walls of the room → { yes, no } in words */
export function likeDrawing(level, room, cat, want, items, runs) {
  const at = {}, n = room.points.length; items.filter(i => i.phase !== 'demo' && roomOf(level, i) === room).forEach(i => {
    const p = findProduct(cat, i.productId) || {}, lk = (i.look || {}).k || '', pk = partKind(p), k = p.rk === 'fridge' || lk === 'fridge' || pk === 'fridge' ? 'fridge' : /^(range|cook)$/.test(p.rk || '') || /^(range|cook)$/.test(lk) || /^(range|cook)$/.test(pk || '') ? 'range' : p.rk === 'dw' || lk === 'dw' || pk === 'dw' ? 'dishwasher' : p.rk === 'sink' || lk === 'sink' || pk === 'sink' ? 'sink' : p.rk === 'van' || p.rk === 'ped' ? 'vanity' : p.rk === 'wc' ? 'toilet' : p.objType === 'shower' ? 'shower' : p.objType === 'tub' ? 'tub' : ''; if (!k) return;
    const near = room.points.map((a, j) => projectOnSeg(i, a, room.points[(j + 1) % n]).d), lo = Math.min(...near); at[k] = at[k] || new Set(); near.forEach((d, j) => { if (d < lo + 0.6) at[k].add(j); }); });
  const yes = [], no = []; arr(want).forEach(f => { const ok = f.kind === 'island' ? arr(runs).some(r => r.kind === 'island') : at[f.kind] && (f.wall < 0 || at[f.kind].has(f.wall)); (ok ? yes : no).push(FIX[f.kind].toLowerCase()); }); return { yes, no };
}
