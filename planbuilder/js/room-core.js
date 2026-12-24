// room-core.js — patch ROOMDESIGN (owner 12/24: "if I draw a shower or a kitchen cabinet run oven etc it should render that and design it").
// Pure rules, no page and no 3D. A cabinet run is kept as what the person drew (level.runs: which wall, from where, how long, what was dropped in
// it, the looks); the boxes, counters, backsplash, wall cabinets and fillers are worked out from it (applyRooms) as ordinary placed items, so
// the takeoff, the 3D, the customer page, undo and saving all treat them as before. Nothing is changed behind the person's back: what does not
// fit is said in plain words (roomChecks). Lengths in feet; box widths in inches. x right, y down (plan); front of a piece = its local +z.
import { floorGuess } from './model.js';   // patch NOFLOOR
import { accentArea, noAccent, isTile, tileOn, sideOn } from './accent.js';
import { finishOf, GROUTS, JOINTS, splitGrout } from './roomparts.js';
import { insideOf } from './roominside.js';
import { projectOnSeg, pointInPoly, polyArea, wallHeight, fmtFtIn } from './geom.js';
import { findProduct } from './catalog.js';

const arr = v => Array.isArray(v) ? v : [], R = v => Math.round(v * 1e4) / 1e4, r8 = i => Math.round(i * 8) / 8;
const dot = (a, b) => a.x * b.x + a.y * b.y, sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y }), mul = (a, k) => ({ x: a.x * k, y: a.y * k }), plus = (a, b) => ({ x: a.x + b.x, y: a.y + b.y });
export const BASE_D = 2, BASE_H = 2.875, TOP = 3, CTR_D = 2.125, UP_D = 1, UP_AT = 4.5, CORNER = 3, CORNER_UP = 2;
export const inch = ft => { const n = r8(ft * 12), w = Math.floor(n + 1e-9), f = n - w; return w + (f ? ' ' + ({ 0.125: '1/8', 0.25: '1/4', 0.375: '3/8', 0.5: '1/2', 0.625: '5/8', 0.75: '3/4', 0.875: '7/8' })[f] : '') + '″'; };
export const ftin = v => fmtFtIn(v).replace("'", '′').replace('"', '″');

/* fill a space with standard boxes (9″ to 36″ in steps of 3″); what is left over is a filler */
export function fill(inches, max = 36) {
  const g = r8(Math.max(0, inches)), use = Math.floor(g / 3 + 1e-6) * 3; if (use < 9) return { boxes: [], filler: g };
  const n = Math.ceil(use / max), base = Math.floor(use / n / 3) * 3, extra = Math.round((use - base * n) / 3);
  return { boxes: Array.from({ length: n }, (_, i) => base + (i < extra ? 3 : 0)), filler: r8(g - use) };
}
/* fronts of a box, shared by the 3D and the straight-on views: x, y = middle, from the middle of the box and from its bottom */
export function fronts(k, w, h, o = {}) {
  const kick = o.up ? 0 : 0.33, H = h - kick, g = 0.02, out = [], put = (t, x, y, ww, hh, pull) => out.push({ t, x, y: y + kick, w: ww - g, h: hh - g, pull }), n = w > 1.76 ? 2 : 1, dw = w / n, knob = (i, y, len) => ({ x: n === 1 ? (o.hinge === 'r' ? -1 : 1) * (w / 2 - 0.13) : (i ? 1 : -1) * 0.13, y: y + kick, v: true, len });
  const doors = (y0, hh, t = 'door', len = 0.45) => { for (let i = 0; i < n; i++) put(t, -w / 2 + dw * (i + 0.5), y0 + hh / 2, dw, hh, knob(i, o.up ? y0 + 0.32 : o.tall ? y0 + (o.tall === 'low' ? hh - 0.6 : 0.6) : y0 + hh - 0.34, len)); };
  const drawer = (y0, hh, t = 'drawer') => put(t, 0, y0 + hh / 2, w, hh, t === 'false' ? null : { x: 0, y: y0 + hh / 2 + kick + (hh > 0.7 ? hh / 2 - 0.22 : 0), v: false, len: Math.min(0.9, w * 0.42) });
  const top = 0.5;
  if (k === 'drawers') { const b = (H - top) / 2; drawer(0, b); drawer(b, b); drawer(H - top, top); }
  else if (k === 'drawers4') { const b = (H - top) / 3; [0, 1, 2].forEach(i => drawer(b * i, b)); drawer(H - top, top); }
  else if (k === 'sink' || k === 'cook') { doors(0, H - top); drawer(H - top, top, 'false'); }
  else if (k === 'farm') doors(0, H - 0.85);
  else if (k === 'drawers2') { drawer(0, H / 2); drawer(H / 2, H / 2); }
  else if (k === 'pull') put('drawer', 0, H / 2, w, H, { x: 0, y: H - 0.24 + kick, v: false, len: Math.min(0.9, w * 0.5) });
  else if (k === 'tpull') put('drawer', 0, H / 2, w, H, { x: w / 2 - Math.min(0.14, w * 0.2), y: kick + H * 0.45, v: true, len: 1.1 });
  else if (k === 'tfull' || k === 'tglass') { for (let i = 0; i < n; i++) put(k === 'tglass' ? 'glass' : 'door', -w / 2 + dw * (i + 0.5), H / 2, dw, H, knob(i, kick + H * 0.45, 1.1)); }
  else if (k === 'lift') put('lift', 0, H / 2, w, H, { x: 0, y: 0.2, v: false, len: Math.min(0.9, w * 0.42) });
  else if (k === 'garage') { if (H > 2.4) { const t = 1.5; put('tambour', 0, t / 2, w, t); for (let i = 0; i < n; i++) put('door', -w / 2 + dw * (i + 0.5), t + (H - t) / 2, dw, H - t, knob(i, t + 0.32, 0.45)); } else put('tambour', 0, H / 2, w, H); }
  else if (k === 'end' || k === 'angle') { put('panel', 0, H / 2, w, H); }
  else if (k === 'trash') { put('drawer', 0, (H - top) / 2, w, H - top, { x: 0, y: H - top - 0.2 + kick, v: false, len: Math.min(0.9, w * 0.42) }); drawer(H - top, top); }
  else if (k === 'shelf' || k === 'wine') put(k, 0, H / 2, w, H);
  else if (k === 'glass') doors(0, H, 'glass');
  else if (k === 'pantry') { o = { ...o, tall: 'low' }; doors(0, H * 0.62, 'door', 0.9); o = { ...o, tall: 'up' }; doors(H * 0.62, H * 0.38, 'door', 0.6); }
  else if (k === 'oven') { drawer(0, 1.1); put('oven', 0, 1.1 + 1.2, w, 2.35); put('oven', 0, 1.1 + 2.35 + 1.1, w, 2.15); o = { ...o, tall: 'up' }; const y = 5.6; if (H - y > 0.6) doors(y, H - y); }
  else if (/^oven-/.test(k)) { const q = k.slice(5), y0 = (q === 'one' ? 2.4 : q === 'two' ? 1.25 : 1.75) - kick, P = { one: [2.4], two: [2.3, 2.3] }[q] || [2.3, 1.45]; if (q === 'one') { drawer(0, y0 / 2); drawer(y0 / 2, y0 / 2); } else drawer(0, y0); let y = y0; P.forEach(hh => { put('oven', 0, y + hh / 2, w - 0.16, hh); y += hh; }); o = { ...o, tall: 'low' }; if (H - y > 0.5) doors(y, H - y); }
  else if (k === 'fill' || k === 'panel') put('panel', 0, H / 2, w, H);
  else if (o.up || k === 'full') doors(0, H);
  else { doors(0, H - top); drawer(H - top, top); }
  return out;
}

/* ── products ── */
export const cabPair = (cat, id) => { const s = String(id || '').replace(/-(base|wall)$/, ''), b = findProduct(cat, s + '-base'), u = findProduct(cat, s + '-wall'); const p = b || findProduct(cat, id) || findProduct(cat, 'cab-shaker-white-base'); return { base: p, wall: u || p }; };
/* what kind of piece a product is in a run */
export function partKind(p) {
  if (!p) return ''; const rk = p.rk, s = (p.id + ' ' + p.name).toLowerCase(); if (rk === 'hood' && p.v === 'isle') return ''; if (rk === 'in') return { b: 'box', u: 'ubox', t: 'pantry' }[p.on] || ''; if (rk) return { range: 'range', cook: 'cook', sink: 'sink', dw: 'dw', uc: 'dw', fridge: 'fridge', hood: 'hood', micro: 'micro', oven: 'oven', box: p.v === 'pantry' || p.id === 'rd-pantry' ? 'pantry' : p.id === 'rd-oven-tower' ? 'oven' : '' }[rk] || '';
  if (p.kind !== 'object') return ''; if (/fridge|refrigerator/.test(s)) return 'fridge'; if (/microwave/.test(s)) return 'micro'; if (/cooktop/.test(s)) return 'cook'; if (/\brange\b|stove/.test(s) && p.category === 'appliance') return 'range'; if (/dishwasher/.test(s)) return 'dw'; if (/sink/.test(s) && !/vanity|w\/ top/.test(s) && p.category === 'plumbing') return 'sink'; if (/pantry/.test(s)) return 'pantry'; return '';
}
export const PART = { range: ['range', 'ap-range'], cook: ['cooktop', 'rd-cook-ind'], sink: ['sink', 'rd-sink-under'], dw: ['dishwasher', 'rd-dw-ss'], fridge: ['refrigerator', 'rd-fr-french-ss'], pantry: ['pantry', 'rd-pantry'], oven: ['oven cabinet', 'rd-oven-tower'], hood: ['hood', 'rd-hood-chimney'], micro: ['microwave', 'rd-micro-ss'], box: ['cabinet', ''], open: ['open space', ''], ubox: ['wall cabinet', ''], uopen: ['open space', ''] };
/* its name in a sentence: a wine cooler sits where a dishwasher does, but is not one */
const said = (k, p) => p && p.rk === 'in' ? p.name.replace(/^.* – /, '') : p && p.rk === 'uc' ? p.name.replace(/ – .*$/, '').replace(/,? ?\d+″.*$/, '').toLowerCase() : PART[k][0];
const HIGH = /^(hood|micro|ubox|uopen)$/, TALL = /^(fridge|pantry|oven)$/, CUT = /^(range|fridge|pantry|oven)$/;
export const isHigh = k => HIGH.test(k);
const widthOf = (k, p) => { const w = (p && p.w) || 2; if (k === 'sink') return Math.max(24, Math.ceil((w * 12 + 3) / 3) * 3) / 12; if (k === 'cook') return Math.ceil(w * 4) / 4; return w; };

/* ── where a run stands ── */
const wallN = (w, side) => { const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1; return { x: -(w.b.y - w.a.y) / L * side, y: (w.b.x - w.a.x) / L * side }; };
export const rotOf = d => R(((Math.atan2(d.y, d.x) * 180 / Math.PI) % 360 + 360) % 360);
/* o = the wall's face at 0, d = along the wall to the right as you look at it, n = into the room */
export function frame(level, run) {
  if (run.kind === 'island') { const a = (run.rot || 0) * Math.PI / 180, d = { x: Math.cos(a), y: Math.sin(a) }, n = { x: -d.y, y: d.x }; return { o: plus({ x: run.x, y: run.y }, plus(mul(d, -run.len / 2), mul(n, -run.d / 2))), d, n, rot: rotOf(d), wall: null }; }
  const w = level.walls.find(x => x.id === run.wall); if (!w) return run.last ? { o: run.last.o, d: run.last.d, n: { x: -run.last.d.y, y: run.last.d.x }, rot: rotOf(run.last.d), wall: null } : null;
  const n = wallN(w, run.side), d = { x: n.y, y: -n.x }, left = dot(w.a, d) <= dot(w.b, d) ? w.a : w.b;
  return { o: plus(left, mul(n, (w.thickness || 0.375) / 2)), d, n, rot: rotOf(d), wall: w };
}
export const at = (F, u, v) => ({ x: F.o.x + F.d.x * u + F.n.x * v, y: F.o.y + F.d.y * u + F.n.y * v });
const local = (F, p) => { const q = sub(p, F.o); return { u: dot(q, F.d), v: dot(q, F.n) }; };
/* the other walls as they cross this wall's face: from where to where can something stand? */
export function limits(level, F, u) {
  let lo = -1e9, hi = 1e9, loW = null, hiW = null, a = 0, b = 0; const same = [];
  level.walls.forEach(w => { const p = local(F, w.a), q = local(F, w.b), t = (w.thickness || 0.375) / 2; if (Math.abs(p.v + t) < 0.12 && Math.abs(q.v + t) < 0.12) { same.push([Math.min(p.u, q.u), Math.max(p.u, q.u)]); return; }
    const v0 = Math.min(p.v, q.v), v1 = Math.max(p.v, q.v); if (v1 < 0.15 || v0 > 2) return; const cut = v => Math.abs(q.v - p.v) < 1e-6 ? null : p.u + (q.u - p.u) * (v - p.v) / (q.v - p.v), us = [cut(Math.max(v0, 0.02)), cut(Math.min(v1, 2))].filter(x => x != null); if (!us.length) us.push(p.u, q.u);
    const L = Math.hypot(q.u - p.u, q.v - p.v) || 1, k = t / Math.max(0.3, Math.abs(q.v - p.v) / L), u0 = Math.min(...us) - k, u1 = Math.max(...us) + k; if (u1 <= u + 0.01 + k && u1 > lo) { lo = u1; loW = w; } else if (u0 >= u - 0.01 - k && u0 < hi) { hi = u0; hiW = w; } });
  same.sort((x, y) => x[0] - y[0]); let e = same.find(s => u >= s[0] - 0.3 && u <= s[1] + 0.3) || [0, 0]; [a, b] = e; for (let i = 0; i < 6; i++) same.forEach(s => { if (s[0] <= b + 0.3 && s[1] > b) b = s[1]; if (s[1] >= a - 0.3 && s[0] < a) a = s[0]; });
  const wallLo = lo < a - 0.05, wallHi = hi > b + 0.05; return { lo: R(Math.max(lo, a)), hi: R(Math.min(hi, b)), loW: wallLo ? null : loW, hiW: wallHi ? null : hiW };
}
/* doors, windows and openings on that stretch of wall */
export function holes(level, F, lim) {
  const out = []; level.openings.forEach(o => { if (o.phase === 'demo') return; const w = level.walls.find(x => x.id === o.wallId); if (!w) return; const t = (w.thickness || 0.375) / 2, c = { x: w.a.x + (w.b.x - w.a.x) * o.t, y: w.a.y + (w.b.y - w.a.y) * o.t }, p = local(F, c); if (Math.abs(p.v + t) > 0.15 || Math.abs(Math.abs(dot(wallN(w, 1), F.n)) - 1) > 0.02) return; if (lim && (p.u < lim.lo - 1 || p.u > lim.hi + 1)) return;
    out.push({ u0: R(p.u - o.width / 2), u1: R(p.u + o.width / 2), sill: o.sill || 0, top: (o.sill || 0) + (o.height || 6.67), door: (o.sill || 0) < 1, type: o.type, id: o.id }); }); return out.sort((a, b) => a.u0 - b.u0);
}
/* the wall face nearest to a point, on the side the point is on */
export function faceNear(level, p, max = 2.6, dir) {
  let best = null; level.walls.forEach(w => { if (w.phase === 'demo' || (dir && Math.abs(dot(wallN(w, 1), dir)) > 0.6)) return; const q = projectOnSeg(p, w.a, w.b), t = (w.thickness || 0.375) / 2; if (q.d > max + t || (best && q.d - t >= best.gap)) return; const n1 = wallN(w, 1), s = dot(sub(p, w.a), n1); let side = s >= 0 ? 1 : -1; const inR = sg => { const m = plus(q.p, mul(wallN(w, sg), t + 0.4)); return level.rooms.some(r => !r.outdoor && pointInPoly(m, r.points)); }; if (!inR(side) && inR(-side) && q.d < t + 0.35) side = -side; best = { wall: w, side, gap: q.d - t, p: q.p }; });
  if (!best) return null; const F = frame(level, { wall: best.wall.id, side: best.side }), l = local(F, p); return { ...best, F, u: R(l.u), v: R(l.v), lim: limits(level, F, l.u) };
}
export const sideName = n => Math.abs(n.y) > Math.abs(n.x) ? (n.y > 0 ? 'back' : 'front') : (n.x > 0 ? 'left' : 'right');
export const roomOf = (level, p) => arr(level.rooms).filter(r => !r.outdoor && pointInPoly(p, r.points)).sort((a, b) => polyArea(a.points) - polyArea(b.points))[0] || null;
const ceil = (level, p) => { const r = roomOf(level, p); return (r && r.height) || level.height || 9; };

/* ── making runs ── */
let n = 0; export const rid = k => k + '-' + Date.now().toString(36) + (n = (n + 1) % 1296).toString(36) + Math.random().toString(36).slice(2, 5);
export const LOOK = { cab: 'cab-shaker-white', counter: 'ctr-quartz-white-with-gray-veins', splash: 'tile-w-subway-3-6-white', metal: 'nickel', hw: 'bar', fau: 'nickel' };
const snapU = (u, lim, ends) => { const e = [lim.lo, lim.hi, ...arr(ends)].filter(v => Math.abs(v - u) < 0.75).sort((a, b) => Math.abs(a - u) - Math.abs(b - u))[0]; return e != null ? e : Math.round(u * 4) / 4; };
/* what a drag along a wall would make: { wall, side, at, len, F, lim } or null */
export function dragRun(level, a, b) {
  const g = sub(b, a), L = Math.hypot(g.x, g.y), f = faceNear(level, a, 2.6, L > 0.5 ? mul(g, 1 / L) : null); if (!f) return null; const q = local(f.F, b), others = arr(level.runs).filter(r => r.wall === f.wall.id && r.side === f.side).flatMap(r => [r.at, r.at + r.len]), u0 = snapU(Math.min(f.u, q.u), f.lim, others), u1 = snapU(Math.max(f.u, q.u), f.lim, others), lo = Math.max(u0, f.lim.lo), hi = Math.min(u1, f.lim.hi); return { wall: f.wall, side: f.side, F: f.F, lim: f.lim, at: R(lo), len: R(Math.max(0, hi - lo)) };
}
export function addRun(level, D, o = {}) {
  const F = frame(level, { wall: D.wall.id, side: D.side }), c = ceil(level, at(F, D.at + D.len / 2, 1)), like = arr(level.runs)[level.runs ? level.runs.length - 1 : 0];
  const r = { id: rid('run'), kind: 'wall', wall: D.wall.id, side: D.side, at: D.at, len: D.len, base: o.base !== false, up: o.up !== false, splash: true, upH: c >= 9 ? 3.5 : c >= 8 ? 3 : 2.5, parts: [], look: { ...LOOK, ...(like ? like.look : {}), ...(o.look || {}) } };
  (level.runs = level.runs || []).push(r); return r;
}
export function addIsland(level, rect, o = {}) {
  let len = Math.max(rect.w, rect.h), dep = Math.min(rect.w, rect.h), rot = rect.w >= rect.h ? 0 : 90; const c = { x: R(rect.x + rect.w / 2), y: R(rect.y + rect.h / 2) }; len = Math.max(2, Math.round(len * 4) / 4); dep = Math.max(2.125, Math.round(dep * 4) / 4);
  /* the doors face the nearest cabinets on a wall; the other side is for sitting */
  const d = { x: Math.cos(rot * Math.PI / 180), y: Math.sin(rot * Math.PI / 180) }, nn = { x: -d.y, y: d.x }; let best = null; arr(level.runs).forEach(r => { if (r.kind === 'island') return; const F = frame(level, r); if (!F) return; const q = at(F, r.at + r.len / 2, 1), k = Math.abs(dot(F.n, nn)); if (k < 0.7) return; const v = Math.hypot(q.x - c.x, q.y - c.y); if (!best || v < best.v) best = { v, s: dot(sub(q, c), nn) }; }); if (best && best.s < 0) rot += 180;
  const like = arr(level.runs)[level.runs ? level.runs.length - 1 : 0], r = { id: rid('isl'), kind: 'island', x: c.x, y: c.y, rot, len, d: dep, base: true, up: false, splash: false, parts: [], look: { ...LOOK, ...(like ? like.look : {}), ...(o.look || {}) } }; (level.runs = level.runs || []).push(r); return r;
}
/* the place in a run nearest to a point: { run, u } */
export function runAt(level, p, reach = 0.6) {
  let best = null; arr(level.runs).forEach(r => { const F = frame(level, r); if (!F) return; const q = local(F, p), a0 = r.kind === 'island' ? 0 : r.at, D = r.kind === 'island' ? r.d : BASE_D; if (q.u < a0 - 0.3 || q.u > a0 + r.len + 0.3 || q.v < -0.6 || q.v > D + reach) return; const v = Math.abs(q.v - D / 2); if (!best || v < best.v) best = { run: r, u: R(q.u), F, v }; }); return best;
}
export const ends = r => r.kind === 'island' ? [0, r.len] : [r.at, R(r.at + r.len)];
/* drop a piece into a run: it goes where it was dropped, against its neighbour when only a sliver would be left; the boxes re-space around it */
export function dropIn(level, run, u, product, catalog, o = {}) {
  const k = o.k || partKind(product), hi = isHigh(k), [e0, e1] = ends(run); let w = o.w || widthOf(k, product); if (!k) return { ok: false, say: 'That does not go in a cabinet run.' };
  const same = run.parts.filter(q => q !== o.part && !(o.part && q.id === o.part.id) && isHigh(q.k) === hi).sort((a, b) => a.at - b.at); let g0 = e0, g1 = e1; const c = corners(level, run); if (!hi) { g0 += c.l ? CORNER : 0; g1 -= c.r ? CORNER : 0; } else { g0 += c.ul ? CORNER_UP : 0; g1 -= c.ur ? CORNER_UP : 0; }
  if ((k === 'hood' || k === 'micro') && !o.free) { const r = run.parts.find(q => /^(range|cook)$/.test(q.k) && Math.abs(q.at + q.w / 2 - u) < q.w / 2 + 1) || (o.part ? null : run.parts.find(q => /^(range|cook)$/.test(q.k))); if (r) { u = r.at + r.w / 2; } }
  /* the free space it lands in */
  let extra = '', else_ = '', lo = g0, hix = g1; same.forEach(q => { const m = q.at + q.w / 2; if (m <= u) lo = Math.max(lo, q.at + q.w); else hix = Math.min(hix, q.at); });
  if (hix - lo < w - 0.01) { const gaps = []; let z = g0; same.concat({ at: g1, w: 0 }).forEach(q => { if (q.at - z >= w - 0.01) gaps.push([z, q.at]); z = Math.max(z, q.at + q.w); }); if (!gaps.length) return { ok: false, say: `There is no room for a ${inch(w)} ${said(k, product)} in this run. It has ${inch(Math.max(0, g1 - g0 - same.reduce((a, q) => a + q.w, 0)))} left.` }; [lo, hix] = gaps.sort((a, b) => Math.abs((a[0] + a[1]) / 2 - u) - Math.abs((b[0] + b[1]) / 2 - u))[0]; else_ = ` It did not fit there, so it went to the nearest open space.`; }
  let a = Math.max(lo, Math.min(hix - w, u - w / 2)); a = lo + Math.round((a - lo) * 4) / 4; const nl = a - lo < 0.74, nr = hix - (a + w) < 0.74, sk = same.find(q => q.k === 'sink' && Math.abs(q.at - hix) < 0.01); if (nl && nr) a = k === 'dw' && sk ? hix - w : k !== 'dw' && u - w / 2 - lo > hix - u - w / 2 ? hix - w : lo; else if (nl) a = lo; else if (nr) a = hix - w; a = Math.max(lo, a);
  const part = o.part || { id: rid('p'), k }; Object.assign(part, { k, at: R(a), w: R(w) }); if (product && product.rk === 'in') { part.in = product.v; const q = insideOf(product.v); if (k === 'pantry') part.product = part.product || 'rd-pantry'; else part.type = q.k; } else if (product) part.product = product.id; if (o.type) part.type = o.type; if (!o.part) run.parts.push(part);
  if ((k === 'range' || k === 'cook') && run.up && !run.parts.some(q => /^(hood|micro)$/.test(q.k))) { const h = findProduct(catalog, 'rd-hood-chimney'); if (h) { run.parts.push({ id: rid('p'), k: 'hood', at: R(part.at + (part.w - Math.max(part.w, h.w)) / 2), w: R(Math.max(part.w, h.w)), product: h.id }); extra = ' A hood went over it.'; } }
  return { ok: true, part, say: else_ + extra };
}
/* a range that moves takes its hood along */
export function movePart(level, run, part, u, catalog) { const p = findProduct(catalog, part.product), was = part.at, over = /^(range|cook)$/.test(part.k) ? run.parts.filter(q => /^(hood|micro)$/.test(q.k) && Math.abs(q.at + q.w / 2 - part.at - part.w / 2) < 0.6) : [], r = dropIn(level, run, u, p, catalog, { part, k: part.k, w: part.w, type: part.type, free: true }); if (r.ok) over.forEach(q => { q.at = R(q.at + part.at - was); }); return r; }

/* ── corners: two runs that both come into the same corner share a corner cabinet ── */
export function corners(level, run) {
  const out = {}; if (run.kind === 'island') return out; const F = frame(level, run); if (!F || !F.wall) return out; const L = limits(level, F, run.at + run.len / 2), E = ends(run);
  const meet = (u, w, left) => { if (!w || Math.abs(u - (left ? L.lo : L.hi)) > 0.1) return null; const q = at(F, u, 0); return arr(level.runs).find(r => { if (r === run || r.kind === 'island') return false; const G = frame(level, r); if (!G || Math.abs(dot(G.n, F.n)) > 0.2) return false; const e = at(G, left ? r.at + r.len : r.at, 0); return Math.hypot(e.x - q.x, e.y - q.y) < 0.35; }) || null; };
  const l = meet(E[0], L.loW, true), r = meet(E[1], L.hiW, false); if (l) { out.l = run.base && l.base; out.ul = run.up && l.up; out.lr = l; } if (r) { out.r = run.base && r.base; out.ur = run.up && r.up; out.rr = r; } return out;
}

/* ── a run worked out: every box, filler, counter piece and tile ── */
const gapsIn = (e0, e1, blocks) => { const out = []; let z = e0; blocks.filter(b => b[1] > e0 && b[0] < e1).sort((a, b) => a[0] - b[0]).forEach(b => { if (b[0] > z + 0.005) out.push([z, b[0]]); z = Math.max(z, b[1]); }); if (e1 > z + 0.005) out.push([z, e1]); return out; };
export function solve(level, run, catalog) {
  const F = frame(level, run); if (!F) return null; const isl = run.kind === 'island', [e0, e1] = ends(run), lim = isl ? { lo: 0, hi: run.len } : limits(level, F, run.at + run.len / 2), H = isl ? [] : holes(level, F, lim).filter(h => h.u1 > e0 && h.u0 < e1), c = corners(level, run), parts = arr(run.parts), low = parts.filter(p => !isHigh(p.k)), high = parts.filter(p => isHigh(p.k));
  const S = { F, lim, H, c, low: [], up: [], counters: [], splash: [], e0, e1 }, pr = p => findProduct(catalog, p.product);
  const doors = H.filter(h => h.door).map(h => [h.u0 - 0.2, h.u1 + 0.2]), b0 = e0 + (c.l ? CORNER : 0), b1 = e1 - (c.r ? CORNER : 0);
  if (run.base) {
    if (c.l) S.low.push({ id: 'cl', in: run.cin, k: 'corner', u: e0, w: CORNER, corner: true });
    low.forEach(p => S.low.push({ id: p.id, in: p.in, k: p.k === 'box' ? p.type || 'doors' : p.k, u: p.at, w: p.w, part: p, p: pr(p) }));
    let i = 0; const G = gapsIn(b0, b1, low.map(p => [p.at, p.at + p.w]).concat(doors)), range = low.find(p => /^(range|cook)$/.test(p.k)); let bank = false;
    G.forEach(([a, b]) => { const f = fill((b - a) * 12), wallAtLeft = !isl && Math.abs(a - lim.lo) < 0.02 && lim.loW; let u = a; const fw = f.filler / 12; if (f.filler > 0.06 && wallAtLeft) { S.low.push({ id: 'f' + i, k: 'fill', u, w: fw }); u += fw; }
      const L = f.boxes.slice(); L.forEach((w, j) => { const near = range && !bank && ((Math.abs(u + w / 12 - range.at) < 0.02) || Math.abs(u - range.at - range.w) < 0.02) && w >= 12; if (near) bank = true; S.low.push({ id: 'b' + (i++), k: near ? 'drawers' : 'doors', u, w: w / 12, auto: true, hinge: j % 2 ? 'r' : 'l' }); u += w / 12; });
      if (f.filler > 0.06 && !wallAtLeft) S.low.push({ id: 'f' + (i++), k: 'fill', u, w: fw }); else i++; });
    /* counter: everywhere but over the range, refrigerator and tall cabinets, and not across a door */
    const cuts = low.filter(p => CUT.test(p.k)).map(p => [p.at, p.at + p.w]).concat(doors);
    gapsIn(e0, c.r ? e1 - CTR_D : e1, cuts).forEach(([a, b], j) => { const k = low.filter(p => /^(sink|cook)$/.test(p.k) && p.at + p.w / 2 > a && p.at + p.w / 2 < b).map(p => R(p.at + p.w / 2 - a) + ':' + R(((pr(p) || {}).w || 2) - 0.1) + (p.k === 'cook' ? 'k' : /^farm/.test((pr(p) || {}).v || '') ? 'f' : '')); S.counters.push({ id: 'c' + j, u: a, w: b - a, cut: k.join('_'), l: Math.abs(a - lim.lo) > 0.05 || isl, r: Math.abs(b - lim.hi) > 0.05 || isl }); });
  }
  if (run.up) {
    const h = run.upH || 3, top = UP_AT + h, blocks = H.filter(q => q.top > UP_AT + 0.05 && q.sill < top).map(q => [q.u0 - 0.15, q.u1 + 0.15]);
    if (c.ul) S.up.push({ id: 'ul', in: run.ucin, k: 'corner', u: e0, w: CORNER_UP, corner: true, h });
    high.forEach(p => { blocks.push([p.at, p.at + p.w]); const q = pr(p); if (p.k === 'hood') { const top2 = ceil(level, at(F, p.at + p.w / 2, 1)), y = /under/.test((q || {}).v || '') ? UP_AT + 0.75 : 5.5; S.up.push({ id: p.id, k: 'hood', u: p.at, w: p.w, part: p, p: q, y, h: R(/under/.test((q || {}).v || '') ? 0.45 : Math.max(1, (/chimney|pro|glass/.test((q || {}).v || '') ? top2 : Math.max(top, 7.5)) - y)) }); if (/under/.test((q || {}).v || '')) S.up.push({ id: p.id + 'o', k: 'doors', u: p.at, w: p.w, y: y + 0.45, h: R(top - y - 0.45) }); }
      else if (p.k === 'micro') { const bi = (q || {}).v === 'built', y = UP_AT + (bi ? 0 : 0.35), h2 = bi ? 1.6 : 1.4, y2 = R(y + h2); S.up.push({ id: p.id, k: 'micro', u: p.at, w: p.w, part: p, p: q, y, h: h2 }); if (top - y2 > 0.5) S.up.push({ id: p.id + 'o', k: 'doors', u: p.at, w: p.w, y: y2, h: R(top - y2) }); }
      else if (p.k === 'ubox') { const down = p.type === 'garage' && run.base; S.up.push({ id: p.id, in: p.in, k: p.type || 'doors', u: p.at, w: p.w, part: p, h: down ? R(top - TOP) : h, ...(down ? { y: TOP, down: true } : {}) }); } else S.up.push({ id: p.id, k: 'open', u: p.at, w: p.w, part: p, h, none: true }); });
    low.filter(p => TALL.test(p.k)).forEach(p => { blocks.push([p.at, p.at + p.w]); const q = pr(p), t = p.k === 'fridge' ? (q && q.h || 5.85) + 0.08 : 0; if (p.k === 'fridge' && top - t > 0.7) S.up.push({ id: p.id + 'o', k: 'doors', u: p.at, w: p.w, y: R(t), h: R(top - t), deep: true }); });
    low.filter(p => /^(range|cook)$/.test(p.k)).forEach(p => { if (!high.some(q => q.at < p.at + p.w - 0.1 && q.at + q.w > p.at + 0.1)) blocks.push([p.at, p.at + p.w]); });
    let i = 0; gapsIn(e0 + (c.ul ? CORNER_UP : 0), e1 - (c.ur ? CORNER_UP : 0), blocks).forEach(([a, b]) => { const f = fill((b - a) * 12), fw = f.filler / 12, wl = Math.abs(a - lim.lo) < 0.02; let u = a; if (f.filler > 0.06 && wl) { S.up.push({ id: 'uf' + i, k: 'fill', u, w: fw, h }); u += fw; } f.boxes.forEach((w, j) => { S.up.push({ id: 'u' + (i++), k: 'doors', u, w: w / 12, h, auto: true, hinge: j % 2 ? 'r' : 'l' }); u += w / 12; }); if (f.filler > 0.06 && !wl) S.up.push({ id: 'uf' + (i++), k: 'fill', u, w: fw, h }); else i++; });
  }
  /* the backsplash: a 4″ strip, up to the wall cabinets, up to the ceiling, or behind the range only. Never over a window, a door or a tall piece */
  if (!isl && run.splash && run.base) {
    const cuts = low.filter(p => TALL.test(p.k)).map(p => [p.at, p.at + p.w]).concat(doors, S.up.filter(q => q.down).map(q => [q.u, q.u + q.w])), zones = gapsIn(e0, e1, cuts), pts = new Set(), win = H.filter(h => !h.door), hood = S.up.filter(q => q.k === 'hood' || q.k === 'micro'), kind = splashKind(run), hot = low.filter(p => /^(range|cook)$/.test(p.k)), boxes = S.up.filter(q => !q.none && q.k !== 'hood' && q.k !== 'micro'), add = (a, b) => { pts.add(R(a)); pts.add(R(b)); };
    zones.forEach(z => add(z[0], z[1])); win.forEach(h => add(h.u0 - 0.15, h.u1 + 0.15)); hood.forEach(h => add(h.u, h.u + h.w)); if (kind !== 'full') hot.forEach(p => add(p.at, p.at + p.w)); if (kind === 'ceil') boxes.forEach(q => add(q.u, q.u + q.w));
    const P = [...pts].sort((a, b) => a - b), out = [], put = (a, b, y0, t) => { if (t < y0 + 0.05) return; const l = out.filter(q => q.y0 === y0 && Math.abs(q.t - t) < 0.01 && Math.abs(q.u + q.w - a) < 0.01).pop(); if (l) l.w = R(b - l.u); else out.push({ u: a, w: b - a, y0, t }); };
    for (let i = 0; i + 1 < P.length; i++) {
      const a = P[i], b = P[i + 1], m = (a + b) / 2, on = q => m > (q.u == null ? q.at : q.u) && m < (q.u == null ? q.at : q.u) + q.w; if (b - a < 0.01 || !zones.some(z => m > z[0] && m < z[1])) continue;
      const h = hood.find(on), w = win.find(q => m > q.u0 - 0.15 && m < q.u1 + 0.15), fire = hot.find(on); let t = UP_AT, up = false;
      if (kind === 'low') { if (fire && fire.k === 'range') continue; t = TOP + 0.35; } else if (kind === 'range') { if (!fire) continue; t = h ? h.y : run.up ? UP_AT + 1 : UP_AT + 1.5; } else if (kind === 'ceil') { const c2 = ceil(level, at(F, m, 1)), q = boxes.filter(on).map(z => z.y == null ? UP_AT : z.y).sort((x, y) => x - y)[0]; up = !(h && !/chimney|glass|pro/.test((h.p || {}).v || '')) && q == null; t = up ? c2 : h ? h.y : q; } else if (h) t = h.y;
      if (w) { put(a, b, TOP, Math.min(t, w.sill - 0.15)); if (up && w.top + 0.15 < t) put(a, b, R(w.top + 0.15), t); } else put(a, b, TOP, t);
    }
    out.forEach((q, i) => S.splash.push({ id: 's' + i, ...q }));
  }
  return S;
}
export const splashKind = run => !run.splash ? 'no' : run.splash === true ? 'full' : /^(low|ceil|range)$/.test(run.splash) ? run.splash : 'full';
/* the finishing pieces of a run (roominside.js EXTRAS): run.extras = ['crown', …]; each is a piece of its own with its own size, so it can be counted */
function extrasOf(level, run, S, L, mk, off) {
  const on = arr(run.extras), isl = run.kind === 'island'; if (!on.length) return; const F = S.F, base = { cab: L.cab, metal: L.metal, hw: L.hw, counter: L.counter, mpul: L.mpul, mfau: L.mfau, mlit: L.mlit }, has = v => on.includes(v), top = UP_AT + (run.upH || 3), ctop = ceil(level, at(F, (S.e0 + S.e1) / 2, 1));
  const put = (v, n, u, w, v0, d, y, h, x) => { if (w > 0.02 && h > 0.01) mk('x' + v + n, 'rd-x-' + v, u, w, v0, d, y, h, { k: 'x' + v, ...base, ...(x || {}) }); };
  const join = l => { const o = []; l.slice().sort((a, b) => a.u - b.u).forEach(q => { const z = o[o.length - 1]; if (z && Math.abs(z.u + z.w - q.u) < 0.02 && !z.deep === !q.deep) { z.w = R(q.u + q.w - z.u); z.l.push(q); } else o.push({ u: q.u, w: q.w, deep: q.deep, l: [q] }); }); return o; };
  const boxes = S.up.filter(q => !q.none && q.k !== 'hood' && q.k !== 'micro'), ups = join(boxes), lows = join(S.low.filter(q => q.k !== 'range' && q.k !== 'fridge' && q.k !== 'open')), hangs = join(boxes.filter(q => q.y == null)), nearWall = u => !isl && (Math.abs(u - S.lim.lo) < 0.06 || Math.abs(u - S.lim.hi) < 0.06), tall = S.low.filter(q => TALL.test(q.k)), touch = u => tall.some(q => Math.abs(q.u - u) < 0.03 || Math.abs(q.u + q.w - u) < 0.03);
  const stackH = has('stack') && ctop - top > 0.95 ? R(ctop - top - 0.3) : 0, crownY = top + stackH;
  ups.forEach((g, i) => { if (stackH) put('stack', i, g.u, g.w, 0, g.deep ? 2 : UP_D, top, stackH); if (has('crown') && ctop - crownY > 0.1) put('crown', i, g.u, g.w, 0, g.deep ? 2 : UP_D, crownY, Math.min(0.3, R(ctop - crownY))); });
  hangs.forEach((g, i) => { if (has('rail')) put('rail', i, g.u, g.w, UP_D - 0.08, 0.08, UP_AT - 0.13, 0.13); if (has('ucl')) put('ucl', i, g.u + 0.06, g.w - 0.12, UP_D - 0.26, 0.12, UP_AT - 0.035, 0.035); if (has('ucout')) put('ucout', i, g.u + 0.06, g.w - 0.12, 0.03, 0.09, UP_AT - 0.16, 0.13); if (has('corbel')) [g.u, g.u + g.w - 0.14].forEach((u, j) => put('corbel', i + '_' + j, u, 0.14, 0.04, 0.62, UP_AT - 0.72, 0.72)); });
  if (has('valance') && !isl) S.low.filter(q => q.k === 'sink').forEach((q, i) => { const m = q.u + q.w / 2, lo = Math.max(S.e0, ...ups.filter(g => g.u + g.w <= m).map(g => g.u + g.w)), hi = Math.min(S.e1, ...ups.filter(g => g.u >= m).map(g => g.u)); if (!ups.some(g => m > g.u && m < g.u + g.w) && hi - lo < 6.1 && hi - lo > 1 && ups.length > 1) put('valance', i, lo, hi - lo, UP_D - 0.08, 0.06, top - 0.75, 0.72); });
  if (has('ends')) { hangs.forEach((g, i) => [['l', g.u], ['r', g.u + g.w]].forEach(([s, u]) => { if (!nearWall(u) && !touch(u)) put('ends', 'u' + i + s, s === 'l' ? u - 0.035 : u, 0.035, 0, UP_D, UP_AT, run.upH || 3, { at: s }); })); lows.forEach((g, i) => [['l', g.u], ['r', g.u + g.w]].forEach(([s, u]) => { if (!nearWall(u) && (isl || Math.abs(u - S.e0) < 0.05 || Math.abs(u - S.e1) < 0.05) && !touch(u)) put('ends', 'b' + i + s, s === 'l' ? u - 0.035 : u, 0.035, off, BASE_D, 0, BASE_H, { at: s }); })); }
  if (has('flute')) [S.e0, S.e1 - 0.25].forEach((u, j) => { if (!nearWall(j ? S.e1 : S.e0)) put('flute', j, u, 0.25, off + BASE_D - 0.05, 0.08, 0, BASE_H); });
  if (has('kick')) lows.forEach((g, i) => put('kick', i, g.u, g.w, off + BASE_D - 0.05, 0.05, 0, 0.36)); if (has('toel')) lows.forEach((g, i) => put('toel', i, g.u + 0.1, g.w - 0.2, off + BASE_D - 0.32, 0.06, 0.29, 0.03));
  if (has('surround')) S.low.filter(q => q.k === 'fridge').forEach((q, i) => [q.u - 0.03, q.u + q.w - 0.03].forEach((u, j) => put('surround', i + '_' + j, u, 0.06, 0, 2.05, 0, run.up ? top : R((q.p && q.p.h || 6) + 0.1))));
  const c0 = S.counters.slice().sort((a, b) => b.w - a.w)[0], sk = S.low.find(q => q.k === 'sink'), ck = S.low.find(q => q.k === 'cook');
  if (has('popout') && c0) { const u = isl ? c0.u + 0.7 : c0.u + (sk && Math.abs(sk.u + sk.w / 2 - c0.u - 0.7) < 1.6 ? c0.w - 0.7 : 0.7); put('popout', 0, u - 0.13, 0.26, isl ? run.d / 2 - 0.13 : 0.35, 0.26, TOP, 0.36); }
  if (sk) { const m = sk.u + sk.w / 2, w = Math.min(sk.w - 0.1, (sk.p && sk.p.w) || 2.5) / 2; [['airsw', -0.55, 0.16, 0.07], ['wdisp', 0.55, 0.2, 0.8], ['soap', -0.85, 0.14, 0.38]].forEach(([v, dx, s, h]) => { if (has(v)) put(v, 0, m + Math.max(-w, Math.min(w, dx)) - s / 2, s, off + 0.15, s, TOP, h); }); }
  if (has('downd') && ck) put('downd', 0, ck.u + 0.15, ck.w - 0.3, off + 0.1, 0.12, TOP, 0.85);
  if (!isl) return; const len = run.len, d = run.d;
  if (has('posts') && off > 0.45) [0.05, len - 0.35].forEach((u, j) => put('posts', j, u, 0.3, 0.05, 0.3, 0, BASE_H)); if (has('feet')) [[0.02, off + BASE_D - 0.33], [len - 0.32, off + BASE_D - 0.33], [0.02, Math.max(0.02, off - 0.02)], [len - 0.32, Math.max(0.02, off - 0.02)]].forEach(([u, v0], j) => put('feet', j, u, 0.3, v0, 0.3, 0, 0.34));
  if (has('level')) put('level', 0, 0, len, -0.2, 1.05, TOP, 0.5); if (has('books')) put('books', 0, len, 1, 0, d, 0, TOP, { at: 'r' }); if (has('round')) put('round', 0, -Math.min(2, d / 2), Math.min(2, d / 2), 0, d, 0, TOP, { at: 'l' });
  if (has('bench')) put('bench', 0, 0.15, len - 0.3, -1.55, 1.5, 0, 2.95); else if (has('stools')) { const n = Math.max(1, Math.floor((len - 0.4) / 2.1)); for (let i = 0; i < n; i++) put('stools', i, len * (i + 0.5) / n - 0.65, 1.3, has('level') ? -1.2 : -0.75, 1.2, 0, 2.7); }
}
/* the placed items of a run (always the same ids for the same drawing, so a picked piece stays picked) */
export function itemsOf(level, run, catalog) {
  const S = solve(level, run, catalog); if (!S) return []; const { F } = S, L = run.look, cab = cabPair(catalog, L.cab), out = [], isl = run.kind === 'island', phase = run.phase || 'new', off = isl ? Math.max(0, run.d - CTR_D) : 0;
  const mk = (id, product, u, w, v0, d, elev, h, look, part, extra) => { const c = at(F, u + w / 2, v0 + d / 2), it = { id: run.id + '.' + id, productId: product, x: R(c.x), y: R(c.y), rot: F.rot, w: R(w), d: R(d), h: R(h), elev: R(elev), label: '', phase, run: run.id, ...(part ? { part } : {}), look: Object.fromEntries(Object.entries(look).filter(([, v]) => v != null && v !== '')), std: {}, ...(extra || {}) }; out.push(it); return it; };
  const of = p => ({ cab: (p && p.look && p.look.cab) || L.cab, metal: L.metal, hw: L.hw, hng: L.hng, mpul: L.mpul, mhng: L.mhng });
  S.counters.forEach(c => mk(c.id, L.counter, c.u, c.w, isl ? 0 : 0, isl ? run.d : CTR_D, BASE_H, TOP - BASE_H, { k: 'counter', cut: c.cut, cl: c.l ? '1' : '', cr: c.r ? '1' : '', edge: L.edge, fall: isl ? L.fall : '', v0: isl ? String(R(off)) : '' }));
  const slab = L.bst === 'slab'; S.splash.forEach(s => mk(s.id, slab ? L.counter : L.splash, s.u, s.w, 0, 0.04, s.y0, s.t - s.y0, slab ? { k: 'splash' } : { k: 'splash', lay: L.lay, grout: L.grout }));
  S.low.forEach(b => {
    const p = b.part, l = of(p), own = cabPair(catalog, l.cab), v = off;
    if (b.k === 'corner') return mk(b.id, 'rd-corner-base', b.u, b.w, 0, CORNER, 0, BASE_H, { k: 'corner', in: b.in, ...l });
    if (b.k === 'fill') return mk(b.id, 'rd-filler', b.u, b.w, v, BASE_D, 0, BASE_H, { k: 'fill', cab: l.cab });
    if (b.k === 'open') return null;
    if (/^(range|dw|fridge)$/.test(b.k)) { const q = b.p; return mk(b.id, q ? q.id : PART[b.k][1], b.u, b.w, v, q && q.d ? q.d : BASE_D, 0, b.k === 'dw' ? BASE_H : (q && q.h) || 3, { k: b.k, cab: l.cab, metal: l.metal, hw: l.hw, mfau: L.mfau, pot: b.k === 'range' ? (p.look || {}).pot : '' }, p.id); }
    if (b.k === 'pantry' || b.k === 'oven') return mk(b.id, b.p ? b.p.id : PART[b.k][1], b.u, b.w, v, BASE_D, 0, UP_AT + (run.up ? run.upH || 3 : 3), { k: b.k, in: b.in, ...l }, p.id);
    if (b.k === 'sink' || b.k === 'cook') { const q = b.p, farm = /^farm/.test((q || {}).v || ''); mk(b.id, own.base.id, b.u, b.w, v, BASE_D, 0, BASE_H, { k: farm ? 'farm' : b.k, in: b.in, ...l }, p.id); const w = Math.min(b.w - 0.1, (q && q.w) || 2.5); return mk(b.id + 't', q ? q.id : PART[b.k][1], b.u + (b.w - w) / 2, w, v + (farm ? 0.42 : 0.24), farm ? 1.62 : (q && q.d) || 1.6, b.k === 'sink' ? 2.2 : TOP, (q && q.h) || 0.1, { k: b.k, metal: (p.look && p.look.metal) || L.fau || 'chrome', mfau: (p.look && p.look.mfau) || L.mfau, fst: b.k === 'sink' ? (p.look && p.look.fst) || L.fst : '', pot: b.k === 'cook' ? (p.look || {}).pot : '' }, p.id); }
    return mk(b.id, own.base.id, b.u, b.w, v, BASE_D, 0, BASE_H, { k: b.k, in: b.in, hinge: b.hinge, at: /^(end|angle)$/.test(b.k) ? (b.u + b.w / 2 < (S.e0 + S.e1) / 2 ? 'l' : 'r') : '', ...l }, p && p.id);
  });
  if (isl) { if (off > 0.05) { mk('bk', 'rd-panel', 0, run.len, off - 0.06, 0.06, 0, BASE_H, { k: 'panel', cab: L.cab }); } }
  S.up.forEach(b => {
    if (b.none) return; const p = b.part, l = of(p), own = cabPair(catalog, l.cab), y = b.y == null ? UP_AT : b.y;
    if (b.k === 'corner') return mk(b.id, 'rd-corner-wall', b.u, b.w, 0, CORNER_UP, y, b.h, { k: 'ucorner', in: b.in, ...l });
    if (b.k === 'fill') return mk(b.id, 'rd-filler', b.u, b.w, 0, UP_D, y, b.h, { k: 'ufill', cab: l.cab });
    if (b.k === 'hood' || b.k === 'micro') return mk(b.id, b.p ? b.p.id : PART[b.k][1], b.u, b.w, 0, (b.p && b.p.d) || 1.6, y, b.h, { k: b.k, cab: l.cab, metal: L.metal }, p.id);
    mk(b.id, own.wall.id, b.u, b.w, 0, b.deep ? BASE_D : UP_D, y, b.h, { k: 'u' + b.k, in: b.in, hinge: b.hinge, ...l }, p && p.id);
  });
  extrasOf(level, run, S, L, mk, off);
  return out;
}

/* ── showers, tubs, vanities, toilets, mirrors, lights ── */
export const isWet = p => !!p && (p.objType === 'shower' || p.objType === 'tub');
/* which sides of a placed piece stand against a wall (b back, l left, r right, f front) */
export function sidesOf(level, it, reach = 0.45) {
  const a = (it.rot || 0) * Math.PI / 180, d = { x: Math.cos(a), y: Math.sin(a) }, nn = { x: -d.y, y: d.x }, hit = (nx, L, half, along) => { const m = plus({ x: it.x, y: it.y }, mul(nx, half)); let got = 0; [-0.35, 0, 0.35].forEach(k => { const q = plus(m, mul(along, L * k)); if (level.walls.some(w => w.phase !== 'demo' && Math.abs(dot(wallN(w, 1), nx)) > 0.9 && projectOnSeg(q, w.a, w.b).d < (w.thickness || 0.375) / 2 + reach)) got++; }); return got > 1; };
  return (hit(mul(nn, -1), it.w, it.d / 2, d) ? 'b' : '') + (hit(mul(d, -1), it.d, it.w / 2, nn) ? 'l' : '') + (hit(d, it.d, it.w / 2, nn) ? 'r' : '') + (hit(nn, it.w, it.d / 2, d) ? 'f' : '');
}
/* a rectangle drawn for a shower or a tub: each side within 9″ of a wall goes to that wall; the open side is the front */
export function wetRect(level, r) {
  const E = { l: r.x, r: r.x + r.w, t: r.y, b: r.y + r.h }, hit = {}, mid = { x: r.x + r.w / 2, y: r.y + r.h / 2 };
  level.walls.forEach(w => { if (w.phase === 'demo') return; const t = (w.thickness || 0.375) / 2, v = Math.abs(w.a.x - w.b.x) < 0.05, h = Math.abs(w.a.y - w.b.y) < 0.05; if (v) { const y0 = Math.min(w.a.y, w.b.y), y1 = Math.max(w.a.y, w.b.y); if (mid.y < y0 - 0.1 || mid.y > y1 + 0.1) return; if (w.a.x < mid.x && Math.abs(w.a.x + t - r.x) < 0.76) { E.l = w.a.x + t; hit.l = 1; } if (w.a.x > mid.x && Math.abs(w.a.x - t - r.x - r.w) < 0.76) { E.r = w.a.x - t; hit.r = 1; } } else if (h) { const x0 = Math.min(w.a.x, w.b.x), x1 = Math.max(w.a.x, w.b.x); if (mid.x < x0 - 0.1 || mid.x > x1 + 0.1) return; if (w.a.y < mid.y && Math.abs(w.a.y + t - r.y) < 0.76) { E.t = w.a.y + t; hit.t = 1; } if (w.a.y > mid.y && Math.abs(w.a.y - t - r.y - r.h) < 0.76) { E.b = w.a.y - t; hit.b = 1; } } });
  /* the open side stops at a whole inch */ const inch1 = v => Math.round(v * 12) / 12; if (!(hit.l && hit.r)) { const w = inch1(E.r - E.l); if (hit.r && !hit.l) E.l = E.r - w; else E.r = E.l + w; } if (!(hit.t && hit.b)) { const h = inch1(E.b - E.t); if (hit.b && !hit.t) E.t = E.b - h; else E.b = E.t + h; }
  const W = E.r - E.l, H = E.b - E.t, N = { t: { x: 0, y: 1 }, b: { x: 0, y: -1 }, l: { x: 1, y: 0 }, r: { x: -1, y: 0 } }, OP = { t: 'b', b: 't', l: 'r', r: 'l' }, walls = Object.keys(hit), long = W >= H ? ['t', 'b'] : ['l', 'r'];
  /* back wall: the one whose opposite side is open, along the long side when there is a choice */
  const back = walls.filter(k => !hit[OP[k]]).sort((a, b) => (long.includes(b) ? 1 : 0) - (long.includes(a) ? 1 : 0))[0] || (long[0] === 't' ? 't' : 'l'), nn = N[back], d = { x: nn.y, y: -nn.x }, across = back === 't' || back === 'b';
  return { x: R((E.l + E.r) / 2), y: R((E.t + E.b) / 2), w: R(across ? W : H), d: R(across ? H : W), rot: rotOf(d), walls: walls.length };
}
/* set a piece with its back on the nearest wall; lights and mirrors line up over a vanity */
export function snapBack(level, it, p, catalog) {
  const f = faceNear(level, it, (it.d || 2) / 2 + 1.6); if (!f) return false; const flat = p && (p.rk === 'mir' || p.objType === 'mirror' || p.objType === 'art' || (p.rk === 'light' && /van|sconce/.test(p.v)));
  let u = f.u; if (flat) { const v = level.items.filter(x => { const q = findProduct(catalog, x.productId); return x !== it && q && (q.rk === 'van' || q.rk === 'ped' || /vanity/i.test(q.name) && q.objType === 'base'); }).map(x => ({ x, q: local(f.F, x) })).filter(o => o.q.v > 0 && o.q.v < 2 && Math.abs(o.q.u - f.u) < o.x.w / 2 + 0.5)[0]; if (v) u = v.x.w >= 5 && Math.abs(f.u - v.q.u) > v.x.w * 0.12 ? v.q.u + Math.sign(f.u - v.q.u) * v.x.w / 4 : v.q.u; }
  const lo = f.lim.lo + it.w / 2, hi = f.lim.hi - it.w / 2; if (lo <= hi) { if (u < lo + 0.3) u = lo; if (u > hi - 0.3) u = hi; }
  const c = at(f.F, u, it.d / 2 + 0.01); it.x = R(c.x); it.y = R(c.y); it.rot = f.F.rot; return true;
}
export const VAN_W = [24, 30, 36, 42, 48, 60, 72, 84];
export function dragVanity(level, a, b) { const q = dragRun(level, a, b); if (!q) return null; if (q.len < 1) { q.at = R(Math.max(q.lim.lo, Math.min(q.lim.hi - 3, q.at - 1.5))); q.len = 3; } const w = VAN_W.filter(x => x / 12 <= q.len + 0.02).pop() || 24; q.len = w / 12; return q; }

/* the backsplash of a vanity or a counter that stands by itself: worked out from its looks (bs = how high, bst = which tile, or the counter's own slab) */
export const canSplash = p => !!p && (p.rk === 'van' || (p.category === 'countertop' && p.kind === 'object' && !/backsplash/i.test(p.name)));
export function backOf(level, it, catalog) {
  const K = it.look || {}, p = findProduct(catalog, it.productId); if (!/^(low|full|ceil)$/.test(K.bs || '') || !canSplash(p)) return []; const a = it.rot * Math.PI / 180, nn = { x: -Math.sin(a), y: Math.cos(a) }, f = faceNear(level, { x: it.x - nn.x * it.d / 2, y: it.y - nn.y * it.d / 2 }, 0.8), F = f && dot(f.F.n, nn) > 0.99 ? f.F : null; if (!F) return [];
  const u = local(F, it).u, u0 = Math.max(f.lim.lo, u - it.w / 2), u1 = Math.min(f.lim.hi, u + it.w / 2), T = R((it.elev || 0) + it.h), slab = K.bst === 'slab', id = slab ? (p.rk === 'van' ? K.counter || LOOK.counter : p.id) : K.bst || LOOK.splash, c = ceil(level, at(F, u, 1)), win = holes(level, F).filter(h => !h.door && h.u1 + 0.15 > u0 && h.u0 - 0.15 < u1);
  let t = c; if (K.bs === 'low') t = T + 0.35; else if (K.bs === 'full') { const m = level.items.filter(x => !x.of && x !== it).map(x => ({ x, p: findProduct(catalog, x.productId), q: local(F, x) })).filter(o => o.p && (o.p.rk === 'mir' || o.p.objType === 'mirror') && o.q.v > -0.1 && o.q.v < 0.8 && o.q.u + o.x.w / 2 > u0 && o.q.u - o.x.w / 2 < u1).map(o => o.x.elev || 0).filter(y => y > T + 0.2 && y < T + 3); t = m.length ? Math.min(...m) : Math.max(UP_AT, T + 1.5); }
  const P = [...new Set([u0, u1, ...win.flatMap(h => [h.u0 - 0.15, h.u1 + 0.15])].map(R))].filter(v => v >= R(u0) && v <= R(u1)).sort((x, y) => x - y), out = [], put = (x0, x1, y0, y1) => { if (y1 - y0 < 0.05 || x1 - x0 < 0.02) return; const z = at(F, (x0 + x1) / 2, 0.02); out.push({ id: it.id + '.bs' + out.length, productId: id, x: R(z.x), y: R(z.y), rot: F.rot, w: R(x1 - x0), d: 0.04, h: R(y1 - y0), elev: R(y0), label: '', phase: it.phase || 'new', of: it.id, look: { k: 'splash', ...(!slab && K.blay ? { lay: K.blay } : {}), ...(!slab && K.grout ? { grout: K.grout } : {}) }, std: {} }); };
  for (let i = 0; i + 1 < P.length; i++) { const m = (P[i] + P[i + 1]) / 2, w = win.find(h => m > h.u0 - 0.15 && m < h.u1 + 0.15); if (w) { put(P[i], P[i + 1], T, Math.min(t, w.sill - 0.15)); put(P[i], P[i + 1], Math.max(T, w.top + 0.15), t); } else put(P[i], P[i + 1], T, t); } return out;
}

/* ── the whole plan ── */
export const hasRooms = P => arr(P && P.levels).some(l => arr(l.runs).length || arr(l.items).some(i => i.look));
export function applyRooms(P, catalog) {
  arr(P.levels).forEach(l => {
    if (!arr(l.runs).length && !l.items.some(i => i.run || i.look) && !arr(l.rooms).some(r => isTile(r.accentId))) return; const keep = l.items.filter(i => !i.run && !i.of), made = arr(l.runs).flatMap(r => { const F = frame(l, r); if (F && F.wall) r.last = { o: { x: R(F.o.x), y: R(F.o.y) }, d: { x: R(F.d.x), y: R(F.d.y) } }; return itemsOf(l, r, catalog); });
    keep.forEach(i => { const p = findProduct(catalog, i.productId); if (isWet(p) && i.look) { const s = sidesOf(l, i); if (s) i.look.sides = s; else delete i.look.sides; } }); l.items = keep.concat(made, keep.flatMap(i => backOf(l, i, catalog)), arr(l.rooms).flatMap(r => tileOn(l, r))); if (l.runs && !l.runs.length) delete l.runs;
  }); return P;
}

/* ── what to look at again, in plain words ── */
const corn = (it, grow = 0) => { const a = (it.rot || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), w = it.w / 2 + grow, d = it.d / 2 + grow; return [[-w, -d], [w, -d], [w, d], [-w, d]].map(([x, y]) => ({ x: it.x + x * c - y * s, y: it.y + x * s + y * c })); };
export function boxHit(A, B) { /* two turned rectangles overlap by more than an inch */ for (const P of [A, B]) for (let i = 0; i < 2; i++) { const e = sub(P[i + 1], P[i]), L = Math.hypot(e.x, e.y) || 1, ax = { x: e.x / L, y: e.y / L }, a = A.map(p => dot(p, ax)), b = B.map(p => dot(p, ax)); if (Math.min(Math.max(...a), Math.max(...b)) - Math.max(Math.min(...a), Math.min(...b)) < 0.09) return false; } return true; }
const the = (l, it, cat) => { const p = findProduct(cat, it.productId), k = (it.look || {}).k || ''; if (it.run) { const q = PART[k] && PART[k][0]; return q && k !== 'box' ? 'the ' + said(k, p) : 'the cabinets'; } const s = p ? p.name.toLowerCase() : 'a piece'; return 'the ' + (/shower/.test(s) && !/tub/.test(s) ? 'shower' : /tub/.test(s) ? 'tub' : /toilet/.test(s) ? 'toilet' : /vanity/.test(s) ? 'vanity' : /range/.test(s) ? 'range' : /refrig/.test(s) ? 'refrigerator' : s.split(/[–(,]/)[0].trim()); };
export function doorSwing(level, o) { const w = level.walls.find(x => x.id === o.wallId); if (!w || o.type !== 'door' || o.phase === 'demo') return null; const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1, d = { x: (w.b.x - w.a.x) / L, y: (w.b.y - w.a.y) / L }, nn = mul({ x: -d.y, y: d.x }, o.flip ? -1 : 1), c = plus(w.a, mul(d, L * o.t)), hs = o.hinge === 'right' ? 1 : -1, h = plus(c, mul(d, hs * o.width / 2)), to = mul(d, -hs), t = (w.thickness || 0.375) / 2; return { h: plus(h, mul(nn, t)), to, n: nn, r: o.width }; }
export function roomChecks(P, catalog) {
  const out = [], say = (id, t, k = 'warn') => { if (!out.some(x => x.t === t)) out.push({ id, t, k }); };
  arr(P.levels).forEach(l => {
    const real = arr(l.items).filter(i => i.phase !== 'demo' && i.w > 0.2 && i.d > 0.2 && !/^(counter|splash|fill|ufill|panel|x(?!books|round|bench).*)$/.test((i.look || {}).k || '') && !/^(rug|art|mirror|pendant|lamp|panel)$/.test((findProduct(catalog, i.productId) || {}).objType || '') && !/^(light|mir|acc|drain)$/.test((findProduct(catalog, i.productId) || {}).rk || ''));
    arr(l.runs).forEach(r => { const S = solve(l, r, catalog); if (!S) return; const wall = r.kind === 'island' ? 'the island' : 'the ' + sideName(S.F.n) + ' wall';
      if (r.kind !== 'island') { const over = Math.max(S.lim.lo - S.e0, S.e1 - S.lim.hi); if (over > 0.03) say(r.id, `The cabinets on ${wall} go ${inch(over)} past the wall. Drag the end back or make the run shorter.`); S.H.filter(h => h.door).forEach(() => say(r.id, `The cabinets on ${wall} cross a door. They stop on each side of it.`)); S.H.filter(h => !h.door && h.sill < TOP - 0.02 && r.base).forEach(h => say(r.id, `The window on ${wall} starts ${inch(TOP - h.sill)} below the counter.`)); if (!S.F.wall) say(r.id, 'The wall behind these cabinets is gone. Drag the cabinets to another wall or take them out.'); }
      const c = corners(l, r), g0 = S.e0 + (c.l ? CORNER : 0), g1 = S.e1 - (c.r ? CORNER : 0); [false, true].forEach(h => { const L = r.parts.filter(p => isHigh(p.k) === h).sort((a, b) => a.at - b.at); L.forEach((p, i) => { const nx = L[i + 1]; if (nx && p.at + p.w > nx.at + 0.02) say(r.id, `The ${said(p.k, findProduct(catalog, p.product))} and the ${said(nx.k, findProduct(catalog, nx.product))} overlap by ${inch(p.at + p.w - nx.at)}.`); if (!h && (p.at < g0 - 0.02 || p.at + p.w > g1 + 0.02)) say(r.id, `The ${said(p.k, findProduct(catalog, p.product))} does not fit in the run on ${wall}. Make the run longer or move it.`); }); }); });
    const C = real.map(i => corn(i)); real.forEach((a, i) => { for (let j = i + 1; j < real.length; j++) { const b = real[j]; if (a.run && a.run === b.run) continue; const az = [a.elev || 0, (a.elev || 0) + a.h], bz = [b.elev || 0, (b.elev || 0) + b.h]; if (Math.min(az[1], bz[1]) - Math.max(az[0], bz[0]) < 0.05 || !boxHit(C[i], C[j])) continue; if (a.run && b.run) { say(a.run, 'Two cabinet runs overlap at the corner. Drag the end of each one into the corner and a corner cabinet goes in.'); } else { const A = the(l, a, catalog), B = the(l, b, catalog); say(a.run || a.id, A[0].toUpperCase() + A.slice(1) + ' and ' + B + ' overlap.'); } } });
    arr(l.openings).forEach(o => { const s = doorSwing(l, o); if (!s) return; const pts = []; for (let k = 1; k <= 5; k++) for (let a = 0; a <= 6; a++) { const q = a / 6 * Math.PI / 2, rr = s.r * k / 5 * 0.98; pts.push(plus(s.h, plus(mul(s.to, Math.cos(q) * rr), mul(s.n, Math.sin(q) * rr)))); } real.forEach((it, i) => { if ((it.elev || 0) > 6 || (it.elev || 0) + it.h < 0.3) return; if (pts.some(p => insideBox(it, p, -0.04))) { const w = the(l, it, catalog); void i; say(it.run || it.id, `A door swings into ${w}. Turn the door the other way, or move ${w === 'the cabinets' ? 'them' : 'it'}.`); } }); });
    /* room to walk: between an island and what stands across from it */
    arr(l.runs).filter(r => r.kind === 'island').forEach(r => { const I = { x: r.x, y: r.y, w: r.len, d: r.d, rot: r.rot }; let m = 99; real.filter(i => i.run !== r.id && (i.elev || 0) < 3).forEach(i => { corn(i).forEach(p => { m = Math.min(m, toBox(I, p)); }); corn(I).forEach(p => { m = Math.min(m, toBox(i, p)); }); }); level4(l, I).forEach(v => { m = Math.min(m, v); }); if (m < 2.95 && m > 0.01) say(r.id, `Only ${ftin(m)} to walk beside the island. 3′ is the least, 3′ 6″ is better in a kitchen.`); });
  }); return out;
}
const loc = (it, p) => { const a = -(it.rot || 0) * Math.PI / 180, dx = p.x - it.x, dy = p.y - it.y; return { x: dx * Math.cos(a) - dy * Math.sin(a), y: dx * Math.sin(a) + dy * Math.cos(a) }; };
const insideBox = (it, p, g = 0) => { const q = loc(it, p); return Math.abs(q.x) < it.w / 2 + g && Math.abs(q.y) < it.d / 2 + g; };
const toBox = (it, p) => { const q = loc(it, p); return Math.hypot(Math.max(0, Math.abs(q.x) - it.w / 2), Math.max(0, Math.abs(q.y) - it.d / 2)); };
const level4 = (l, I) => corn(I).flatMap(p => l.walls.map(w => projectOnSeg(p, w.a, w.b).d - (w.thickness || 0.375) / 2));

/* ── straight-on views: each wall of a room with what stands on it ── */
export function wallViews(P, level, room, catalog) {
  const out = [], pts = room.points, area = pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]; return s + p.x * q.y - q.x * p.y; }, 0), sg = area > 0 ? 1 : -1;
  pts.forEach((a, i) => {
    const b = pts[(i + 1) % pts.length], L = Math.hypot(b.x - a.x, b.y - a.y); if (L < 1) return; const e = { x: (b.x - a.x) / L, y: (b.y - a.y) / L }, nn = { x: -e.y * sg, y: e.x * sg }, m = plus({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, { x: 0, y: 0 }), w = level.walls.find(x => projectOnSeg(m, x.a, x.b).d < 0.3 && Math.abs(dot(wallN(x, 1), nn)) > 0.98), t = w ? (w.thickness || 0.375) / 2 : 0, d = { x: nn.y, y: -nn.x }, left = dot(a, d) <= dot(b, d) ? a : b, F = { o: plus(left, mul(nn, t)), d, n: nn, rot: rotOf(d), wall: w };
    const side = (p, q) => level.walls.find(x => x !== w && projectOnSeg(p, x.a, x.b).d < 0.3 && Math.abs(dot(wallN(x, 1), d)) > 0.98), sa = side(left), other = left === a ? b : a, sb = side(other), u0 = sa ? (sa.thickness || 0.375) / 2 : 0, u1 = L - (sb ? (sb.thickness || 0.375) / 2 : 0), H = room.height || (w ? wallHeight(w, level) : level.height) || 9;
    const its = level.items.filter(it => it.phase !== 'demo' && pointInPoly(at({ o: { x: it.x, y: it.y }, d: nn, n: d }, 0.01, 0), pts)).map(it => ({ it, p: findProduct(catalog, it.productId), q: local(F, it) })).map(o => { const da = Math.abs(((o.it.rot - F.rot) % 360 + 360) % 360), face = da < 2 || da > 358, side2 = Math.abs(da - 90) < 2 || Math.abs(da - 270) < 2; return { ...o, face, side: side2, hw: (face || !side2 ? o.it.w : o.it.d) / 2, hd: (side2 ? o.it.w : o.it.d) / 2 }; }).filter(o => o.p && o.q.v - o.hd < 0.4 && o.q.u + o.hw > u0 - 0.1 && o.q.u - o.hw < u1 + 0.1 && !/^(rug)$/.test(o.p.objType || '')).sort((x, y) => (y.q.v - y.hd) - (x.q.v - x.hd) || (x.q.v + x.hd) - (y.q.v + y.hd));
    const H2 = holes(level, F).filter(h => h.u1 > u0 - 0.05 && h.u0 < u1 + 0.05); const full = its.filter(o => o.face);
    out.push({ i, name: sideName(nn), n: nn, F, u0: R(u0), u1: R(u1), H, holes: H2, items: its, busy: full.length, room: room.id });
  }); return out;
}
/* the widths written under and over a wall view */
export function rulers(V) {
  const list = f => { const L = V.items.filter(o => o.face && f(o)).map(o => [R(o.q.u - o.hw), R(o.q.u + o.hw)]).sort((a, b) => a[0] - b[0]), out = []; let z = V.u0; L.forEach(([a, b]) => { if (a < z - 0.02) return; if (a > z + 0.02) out.push([z, a, 0]); out.push([a, b, 1]); z = b; }); if (V.u1 > z + 0.02) out.push([z, V.u1, 0]); return out; }, sm = o => /^(counter|splash|panel|sink|cook)$/.test((o.it.look || {}).k || '') && !/base$/.test(o.it.productId) || /^(light|mir|acc|drain)$/.test(o.p.rk || '') || /\.fw\d+$/.test(o.it.id) || o.p.objType === 'mirror';
  return { low: list(o => !sm(o) && (o.it.elev || 0) < 2), up: list(o => !sm(o) && (o.it.elev || 0) >= 4 && (o.it.elev || 0) < 6 && o.it.run && !/o$/.test(o.it.id)) };
}

/* ── looks: the choices of the whole plan under a name, to flip between ── */
export function takeLook(P) { const L = { runs: {}, items: {}, rooms: {} }; arr(P.levels).forEach(l => { arr(l.openings).forEach(o => { if (o.mhdl || o.mhng) (L.doors = L.doors || {})[o.id] = [o.mhdl || '', o.mhng || '']; }); arr(l.runs).forEach(r => { L.runs[r.id] = JSON.parse(JSON.stringify({ look: r.look, splash: r.splash, parts: Object.fromEntries(r.parts.filter(p => p.look).map(p => [p.id, p.look])), prod: Object.fromEntries(r.parts.filter(p => p.product).map(p => [p.id, [p.product, p.at, p.w]])), extras: arr(r.extras) })); }); l.items.filter(i => !i.run && !i.of).forEach(i => { L.items[i.id] = JSON.parse(JSON.stringify({ productId: i.productId, look: i.look || null, color: i.color || '', size: [i.w, i.d, i.h, i.elev || 0, i.x, i.y] })); }); l.rooms.forEach(r => { L.rooms[r.id] = { floorId: r.floorId, wallFinishId: r.wallFinishId, ceilingId: r.ceilingId, floorLay: r.floorLay || '', accentId: r.accentId || '', accentWall: r.accentWall ?? -1, accentLay: r.accentLay || '', accentGrout: r.accentGrout || '' }; }); }); return L; }
export function putLook(P, L, catalog) { arr(P.levels).forEach(l => { arr(l.openings).forEach(o => { const z = (L.doors || {})[o.id] || []; ['mhdl', 'mhng'].forEach((k, i) => { if (z[i]) o[k] = z[i]; else delete o[k]; }); }); arr(l.runs).forEach(r => { const q = L.runs[r.id]; if (!q) return; r.look = { ...q.look }; if (q.splash !== undefined && r.kind !== 'island') r.splash = q.splash; r.parts.forEach(p => { if (q.parts[p.id]) p.look = { ...q.parts[p.id] }; else delete p.look; }); if (q.prod) { /* the same pieces in the same places: that look's hood, range and sink with the sizes they had. Pieces that moved since stay put */ const same = r.parts.filter(p => p.product).every(p => { const z = q.prod[p.id]; return z && Math.abs(z[1] + z[2] / 2 - p.at - p.w / 2) < 0.6; }); r.parts.forEach(p => { const z = q.prod[p.id]; if (!z || !p.product || !findProduct(catalog, z[0])) return; if (same) { p.product = z[0]; p.at = z[1]; p.w = z[2]; } else if (Math.abs(z[2] - p.w) < 0.02) p.product = z[0]; }); if (arr(q.extras).length) r.extras = q.extras.slice(); else delete r.extras; } }); l.items.filter(i => !i.run && !i.of).forEach(i => { const q = L.items[i.id]; if (!q || !findProduct(catalog, q.productId)) return; if (q.size && i.productId !== q.productId && Math.hypot(q.size[4] - i.x, q.size[5] - i.y) < 0.8) { [i.w, i.d, i.h, i.elev, i.x, i.y] = q.size; } i.productId = q.productId; if (q.look) i.look = { ...q.look }; else delete i.look; if (q.color) i.color = q.color; else delete i.color; }); l.rooms.forEach(r => { const q = L.rooms[r.id]; if (q) ['floorId', 'wallFinishId', 'ceilingId'].forEach(k => { if (q[k] !== undefined) r[k] = q[k]; }); if (q && q.floorLay) r.floorLay = q.floorLay; else if (q && q.floorLay === '') delete r.floorLay; if (q && q.accentId) { r.accentId = q.accentId; r.accentWall = q.accentWall; } else if (q && q.accentId === '') noAccent(r); }); }); return applyRooms(P, catalog); }

/* a faucet, trim, tub filler, glass or shower front is kept in the looks by its short name; this is its product in the catalog */
export const STYLE_RK = { fst: 'fau', trim: 'trim', fill: 'fill', glass: 'glass', door: 'gdoor', bas: 'basin', drain: 'drain' };
export const styleId = (key, v) => v ? 'rd-' + STYLE_RK[key] + '-' + v : '';

/* ── the materials on the plan, in the order a customer asks about them ── */
export function materials(P, catalog, rooms) {
  const out = [], put = (part, id, kind, lay, L) => { const p = findProduct(catalog, id); if (p && kind === 'paint' && /pick color/i.test(p.name)) { if (!out.some(x => x.part === part && x.id === p.id)) out.push({ part, id: p.id, kind, name: 'Paint, color to be picked' }); return; } if (!p || out.some(x => x.part === part && x.id === p.id)) return; out.push({ part, id: p.id, kind, ...(lay ? { lay } : {}), ...(L ? { metal: L.metal || '', hw: L.hw || '' } : {}), name: p.name.replace(/ \((per LF|pick color)[^)]*\)/i, '').replace(/ (base|wall) cabinet/, ' cabinets').replace(/^(Countertop|Wall tile|Floor tile|Backsplash tile) – /, '').replace(/^Interior paint – 2 coats, /, 'Paint, ').replace(/ – interior, 2 coats$/, '') }); };
  arr(P.levels).forEach(l => { const inR = q => !rooms || rooms.some(r => pointInPoly(q, r.points)); arr(l.runs).forEach(r => { const F = frame(l, r), c = F && at(F, (ends(r)[0] + ends(r)[1]) / 2, 1); if (!c || !inR(c)) return; const cab = cabPair(catalog, r.look.cab); put(r.kind === 'island' ? 'Island cabinets' : 'Cabinets', cab.base.id, 'door', '', r.look); if (r.base) put(r.kind === 'island' ? 'Island counter' : 'Counters', r.look.counter, 'slab'); if (r.splash && r.kind !== 'island') r.look.bst === 'slab' ? put('Backsplash', r.look.counter, 'slab') : put('Backsplash', r.look.splash, 'tile', r.look.lay); l.items.filter(i => i.run === r.id && i.look && i.look.in).forEach(i => { const p = findProduct(catalog, 'rd-in-' + i.look.in); if (!p) return; const z = p.name.replace(/^.* – /, ''), n = `${z[0].toUpperCase() + z.slice(1)}, ${inch(i.w)}`; if (p.grp === 'main' && !/^(gl|cdraw|lift)/.test(p.v)) return; if (!out.some(x => x.name === n)) out.push({ part: 'Inside the cabinets', id: p.id, kind: 'model', name: n }); }); arr(r.extras).forEach(v => { const p = findProduct(catalog, 'rd-x-' + v); if (p && l.items.some(i => i.run === r.id && i.productId === p.id) && !out.some(x => x.id === p.id)) out.push({ part: 'Finishing', id: p.id, kind: 'line', name: p.name }); }); if (r.look.fst && r.parts.some(q => q.k === 'sink')) put('Faucet', styleId('fst', r.look.fst), 'model'); r.parts.forEach(q => { if (q.look && q.look.fst && q.k === 'sink') put('Faucet', styleId('fst', q.look.fst), 'model'); }); });
    l.items.filter(i => !i.run && inR(i)).forEach(i => { const p = findProduct(catalog, i.productId), k = i.look || {}; if (!p) return; if (isWet(p) && k.tile) put(p.objType === 'tub' ? 'Tub walls' : 'Shower walls', k.tile, 'tile', k.lay); if (k.pan) put('Shower floor', k.pan, 'tile'); if (k.k === 'splash' && i.of && !/\.fw\d+$/.test(i.id)) put('Vanity backsplash', i.productId, p.tw ? 'tile' : 'slab', k.lay); if (k.band) put('Accent band', k.band, 'tile'); if (k.drain) put('Shower drain', styleId('drain', k.drain), 'model'); if (p.rk === 'mir') put('Mirror', p.id, 'model', '', k); if (p.rk === 'acc') put(/^tph/.test(p.v) ? 'Paper holder' : p.v === 'hook' ? 'Robe hook' : 'Towel bar', p.id, 'model', '', k); if (k.trim) put('Shower trim', styleId('trim', k.trim), 'model'); if (k.fill) put('Tub filler', styleId('fill', k.fill), 'model'); if (k.fst) put('Faucet', styleId('fst', k.fst), 'model'); if (p.rk === 'van') { put('Vanity', cabPair(catalog, k.cab || LOOK.cab).base.id, 'door', '', k); put('Vanity top', k.counter || LOOK.counter, 'slab'); } });
    l.rooms.filter(r => !r.outdoor && (!rooms || rooms.includes(r))).forEach(r => { put('Floor', r.floorId, 'floor'); put('Walls', r.wallFinishId, 'paint'); if (r.accentId) put(isTile(r.accentId) ? 'Feature wall' : 'Accent wall', r.accentId, isTile(r.accentId) ? 'tile' : 'paint', r.accentLay); }); });
  const isl = out.find(x => x.part === 'Island cabinets'), cb = out.find(x => x.part === 'Cabinets'), ic = out.find(x => x.part === 'Island counter'), c2 = out.find(x => x.part === 'Counters'); return out.filter(x => !(x === isl && cb && cb.id === isl.id) && !(x === ic && c2 && c2.id === ic.id));
}
/* ── the list to price later: every choice in the design with its permanent id, its unit and how much of it there is ──
   No price is made up here: a row is matched by its id to the Rate Book / Products; nothing found = "price needed". Staff only. */
const COST = { cabinet: ['size', 'door style', 'finish'], countertop: ['material', 'thickness', 'edge'], appliance: ['size', 'finish'], tile: ['material', 'size', 'layout'], paint: ['color'], plumbing: ['size', 'finish'], electrical: ['size', 'finish'] };
export const costOf = p => p.cost || COST[p.category] || (/^tile-/.test(p.id) ? COST.tile : ['material', 'size']);
export const UNITS = { EA: 'each', LF: 'linear ft', SF: 'sq ft', SQ: 'square', SET: 'set' };
export const sizeOf = p => p.sizes || (p.tw ? `${p.tw}″ × ${p.th}″` : p.kind === 'object' && p.unit === 'EA' && p.w > 0 ? `${inch(p.w)} × ${inch(p.d || 0)} × ${inch(p.h || 0)}` : p.unit === 'EA' ? 'one' : `by the ${{ LF: 'foot', SF: 'square foot' }[p.unit] || 'unit'}`);
/* grout in words for the list; how much tile an accent band takes */
const groutWords = g => { const q = splitGrout(g), c = GROUTS.find(x => x[0] === q.c), j = JOINTS.find(x => x[0] === q.j); return g ? { grout: c ? c[1] : q.c, joint: q.j && j ? j[1] : '' } : {}; };
const bandArea = (i, K, tub) => { const S = K.sides || '', L = (S.includes('b') ? i.w : 0) + (S.includes('f') ? i.w : 0) + (S.includes('l') ? i.d : 0) + (S.includes('r') ? i.d : 0); return K.bandat === 'up' ? Math.min(1.2, (/[lr]/.test(S) ? i.d : i.w) * 0.5) * Math.max(0, tub ? 8 - i.h : i.h) : L * (K.bandat === 'two' ? 0.4 : K.bandat === 'top' ? 0.34 : 0.5); };
export function selections(P, catalog) { const doorsDone = new Set();
  const rows = new Map(), add = (part, id, qty, unit, size, opt = {}) => { const p = findProduct(catalog, id); if (!p || !(qty > 0)) return; const s = size || (unit === 'EA' ? sizeOf(p) : ''), o = Object.fromEntries(Object.entries(opt).filter(([, v]) => v)), k = [part, id, s, JSON.stringify(o)].join('|'), r = rows.get(k); if (r) { r.qty += qty; return; } rows.set(k, { id: p.id, part, name: p.name, size: s, unit: UNITS[unit] || unit, qty, options: o, cost: costOf(p), priceNeeded: !(p.price > 0), labor: 'Sub needed' }); };
  arr(P.levels).forEach(l => { arr(l.items).forEach(i => { if (i.phase === 'existing' || i.phase === 'demo') return; const p = findProduct(catalog, i.productId), K = i.look || {}, k = K.k || ''; if (!p) return; const u = p.unit === 'LF' || p.unit === 'SF' ? p.unit : 'EA', dims = u === 'EA' ? `${inch(i.w)} × ${inch(i.d)} × ${inch(i.h)}` : '', cb = i.run && !/^(counter|splash|range|cook|dw|uc|fridge|hood|micro|sink)$/.test(k) && k[0] !== 'x', cabs = cb || p.rk === 'van' ? cabPair(catalog, K.cab || LOOK.cab).base : null, opt = cabs ? { 'door style': cabs.finish || '', finish: cabs.colorName || '' } : k === 'counter' ? { edge: K.edge || 'eased' } : k === 'splash' || p.tw ? { layout: K.lay || p.lay || '', ...groutWords(K.grout) } : {};
      const MT = { mir: 'mir', light: 'lit', acc: /^tph/.test(p.v || '') ? 'tph' : 'twl' }[p.rk]; if (MT && !opt.metal) opt.metal = finishOf(K, MT, ''); const part = /\.fw\d+$/.test(i.id) ? 'Feature wall tile' : p.rk === 'mir' ? 'Mirrors' : p.rk === 'acc' ? 'Towel bars and holders' : k === 'counter' ? 'Counter' : k === 'splash' ? 'Backsplash' : p.rk === 'ext' ? 'Finishing' : cb ? (k === 'corner' || k === 'ucorner' ? 'Corner cabinet' : k === 'pantry' || k === 'oven' ? 'Tall cabinet' : /^u/.test(k) ? 'Wall cabinets' : 'Base cabinets') : { appliance: 'Appliances', plumbing: 'Plumbing', electrical: 'Lights' }[p.category] || 'Pieces';
      add(part, p.id, u === 'LF' ? i.w : u === 'SF' ? (k === 'splash' || p.objType === 'panel' ? i.w * i.h : i.w * i.d) : 1, u, dims, opt); if (k === 'counter' && K.fall === 'yes' && /^isl/.test(i.run || '')) add('Counter', p.id, 2 * i.d * BASE_H, 'SF', '', opt);
      if (i.run && K.in) add('Inside the cabinets', 'rd-in-' + K.in, 1, 'EA', `${inch(i.w)} wide`); if (cb && K.hw !== 'none' && K.hw !== 'edge') { const n = /corner/.test(k) ? (K.in === 'cdraw' ? 3 : 1) : fronts(k.replace(/^u(?=[a-z])/, '') || 'doors', i.w, i.h, { up: k[0] === 'u' }).filter(f => f.pull).length; add('Handles', 'rd-hw-' + (K.hw || 'bar'), n, 'EA', '', { metal: finishOf(K, 'pul', '') }); } if (cb && K.hw === 'edge') add('Handles', 'rd-hw-edge', fronts(k.replace(/^u(?=[a-z])/, '') || 'doors', i.w, i.h, { up: k[0] === 'u' }).filter(f => f.pull).length, 'EA', '', { metal: finishOf(K, 'pul', '') });
      if (K.tile) { const S = K.sides || '', tub = p.objType === 'tub'; add(tub ? 'Tub walls' : 'Shower walls', K.tile, ((S.includes('b') ? i.w : 0) + (S.includes('f') ? i.w : 0) + (S.includes('l') ? i.d : 0) + (S.includes('r') ? i.d : 0)) * Math.max(0, tub ? 8 - i.h : i.h), 'SF', '', { layout: K.lay || '', ...groutWords(K.grout) }); if (K.band) add('Accent band', K.band, bandArea(i, K, tub), 'SF'); } if (K.pan && p.objType === 'shower') add('Shower floor', K.pan, i.w * i.d, 'SF'); [['fst', 'fau', 'Faucet'], ['trim', 'trim', 'Shower trim'], ['fill', 'fill', 'Tub filler'], ['bas', 'bas', 'Sink'], ['drain', 'drain', 'Shower drain']].forEach(([q, x, n]) => { if (K[q]) add(n, styleId(q, K[q]) || 'rd-' + x + '-' + K[q], /fst|bas/.test(q) ? Math.max(1, +K.sinks || 1) : 1, 'EA', '', q === 'bas' ? { metal: K.metal || '' } : { metal: finishOf(K, { fst: 'fau', trim: 'shd', fill: 'fil', drain: 'drn' }[q], ''), ...(q === 'trim' && (K.mshf || K.mhng || K.mhdl) ? { 'shower frame': finishOf(K, 'shf', ''), hinges: finishOf(K, 'hng', ''), 'door handle': finishOf(K, 'hdl', '') } : {}) }); }); if (p.rk === 'van') add('Vanity top', K.counter || LOOK.counter, i.w * i.d, 'SF'); });
    arr(l.rooms).filter(r => !r.outdoor && r.phase !== 'existing').forEach(r => { const A = Math.abs(polyArea(r.points)); if (r.floorId && !floorGuess(r)) add('Floor', r.floorId, A, 'SF', '', { layout: r.floorLay || '' }); if (r.wallFinishId) { let q = 0; r.points.forEach((a, i) => { const b = r.points[(i + 1) % r.points.length]; q += Math.hypot(b.x - a.x, b.y - a.y); }); const open = arr(l.openings).filter(o => { const w = l.walls.find(z => z.id === o.wallId); if (!w) return false; const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1, t = o.t != null ? o.t : (o.offset || 0) / L, m = { x: w.a.x + (w.b.x - w.a.x) * t, y: w.a.y + (w.b.y - w.a.y) * t }; return r.points.some((a, i) => projectOnSeg(m, a, r.points[(i + 1) % r.points.length]).d < 0.3); }).reduce((z, o) => z + (o.width || 0) * (o.height || 6.67), 0); const ac = accentArea(l, r); add('Wall paint', r.wallFinishId, Math.max(0, q * (r.height || l.height || 8) - open - ac), 'SF'); arr(l.openings).filter(o => o.type === 'door' && (o.mhdl || o.mhng) && o.phase !== 'demo').forEach(o => { const w = l.walls.find(z => z.id === o.wallId); if (w && sideOn(r, w) >= 0 && !doorsDone.has(o.id)) { doorsDone.add(o.id); add('Door hardware', o.productId, 1, 'EA', '', { 'door handle': o.mhdl || '', hinges: o.mhng || '' }); } }); if (ac && !isTile(r.accentId)) add('Accent wall paint', r.accentId, ac, 'SF'); } }); });
  return [...rows.values()].map(r => ({ ...r, qty: Math.round(r.qty * 100) / 100 }));
}
export const metalsOf = P => { const s = new Set(); arr(P.levels).forEach(l => l.items.forEach(i => { if (i.look && i.look.metal) s.add(i.look.metal); })); return [...s]; };

/* does it have doors or drawers that open in the 3D */
export const opensUp = (it, p) => { const k = (it.look || {}).k || ''; if (k === 'angle') return true; if (/^(shelf|ushelf)$/.test(k)) return /^(wicker|pulldown)$/.test((it.look || {}).in || ''); return /^u?(doors|full|drawers\d?|trash|glass|pull|lift|garage)$/.test(k) || /^(corner|ucorner|pantry)$/.test(k) || (/^(sink|farm)$/.test(k) && !!p && /-base$/.test(p.id)) || (!k && !!p && (p.rk === 'van' || p.rk === 'in' || p.id === 'rd-pantry')); };
/* one tap: a small bar or coffee corner, as cabinets on a wall (every piece can be changed after) */
export const SETS = { wetbar: ['Wet bar', 6, [['sink', 'rd-sink-bar', 0.2], ['dw', 'rd-wine', 4]], [['wineglass', 3.1]], [['stem', 1], ['gllit', 3], ['uwine', 5]]], drybar: ['Dry bar', 5, [['dw', 'rd-uc-bev-ss', 4]], [['winelat', 1], ['drawers', 2.5]], [['uwine', 1], ['stem', 2.75], ['gllit', 4.25]]], coffee: ['Coffee station', 4, [], [['drawers', 1], ['roll', 3]], [['coffee', 1], ['glass', 3]]] };
export function addSet(level, v, p, catalog, look) {
  const S = SETS[v], f = S && faceNear(level, p, 6); if (!f) return { ok: false, say: 'Tap next to a wall.' }; const taken = arr(level.runs).filter(r => r.wall === f.wall.id && r.side === f.side).map(r => [r.at, r.at + r.len]), doors = holes(level, f.F, f.lim).filter(h => h.door).map(h => [h.u0 - 0.3, h.u1 + 0.3]), gaps = gapsIn(f.lim.lo, f.lim.hi, taken.concat(doors)).filter(([a, b]) => b - a >= S[1] - 0.01).sort((a, b) => Math.abs((a[0] + a[1]) / 2 - f.u) - Math.abs((b[0] + b[1]) / 2 - f.u)); if (!gaps.length) return { ok: false, say: `A ${S[0].toLowerCase()} is ${S[1]} feet wide. This wall has no open space that long.` };
  const [a, b] = gaps[0], at0 = R(Math.max(a, Math.min(b - S[1], f.u - S[1] / 2))), run = addRun(level, { wall: f.wall, side: f.side, at: at0, len: S[1] }, { look }), prodOf = id => findProduct(catalog, id);
  S[2].forEach(([k, id, u]) => { const q = prodOf(id) || catalog.find(z => partKind(z) === k); if (q) dropIn(level, run, at0 + u + (q.w || 2) / 2, q, catalog, { k }); }); [...S[3], ...S[4]].forEach(([v2, u]) => { const q = prodOf('rd-in-' + v2); if (q) { const g = dropIn(level, run, at0 + u, q, catalog, { w: Math.min(q.w, 2) }); void g; } }); if (v !== 'coffee') run.extras = ['ucl']; return { ok: true, run };
}
/* what may go in a cabinet of the plan: b base, u wall, t tall, c corner, uc corner wall, s under the sink; '' = nothing */
export const insideKind = (it, part) => { const k = (it.look || {}).k || ''; if (!it.run) return ''; if (k === 'corner') return 'c'; if (k === 'ucorner') return 'uc'; if (/^(sink|farm)$/.test(k)) return 's'; if (k === 'pantry') return part ? 't' : ''; if (part && !/^u?box$/.test(part.k)) return ''; return /^u/.test(k) && !/^ufill/.test(k) ? 'u' : /^(doors|full|drawers\d?|trash|shelf|wine|pull|end|angle)$/.test(k) ? 'b' : ''; };
/* put one in. it = the cabinet on the plan. Gives { ok, say, id } (id = the part to select after) */
export function setInside(level, run, it, part, p, catalog) {
  const w = insideKind(it, part), q = insideOf(p.v); if (!q || q.w !== w) return { ok: false, say: 'That one does not go in this cabinet.' };
  if (w === 'c') { run.cin = q.v; return { ok: true }; } if (w === 'uc') { run.ucin = q.v; return { ok: true }; } if (w === 's' || w === 't') { part.in = q.v; return { ok: true }; }
  const F = frame(level, run), u = (it.x - F.o.x) * F.d.x + (it.y - F.o.y) * F.d.y - it.w / 2, wd = q.fix ? q.fix / 12 : it.w, old = part ? { ...part } : null;
  if (Math.abs(wd - it.w) > 0.01) { const g = dropIn(level, run, u + wd / 2, p, catalog, { k: w === 'u' ? 'ubox' : 'box', type: q.k, w: wd, ...(part ? { part } : {}) }); if (!g.ok) return g; g.part.in = q.v; g.part.type = q.k; return { ok: true, id: g.part.id, say: g.say }; }
  if (old) { part.in = q.v; part.type = q.k; return { ok: true, id: part.id }; } const n = { id: rid('p'), k: w === 'u' ? 'ubox' : 'box', type: q.k, in: q.v, at: R(u), w: R(it.w) }; run.parts.push(n); return { ok: true, id: n.id };
}
/* a room as a tape measure sees it, wall face to wall face: { w, d } for a plain four-sided room */
export function clearSize(level, room) { const P = room.points; if (P.length !== 4) return null; const X = P.map(p => p.x), Y = P.map(p => p.y), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y); if (Math.abs(polyArea(P) - (x1 - x0) * (y1 - y0)) > 0.1) return null; const half = (a, b) => { const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, w = level.walls.find(q => projectOnSeg(m, q.a, q.b).d < 0.06); return w ? (w.thickness || 0.375) / 2 : 0; }, c = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => ({ x, y })); return { w: R(x1 - x0 - half(c[0], c[3]) - half(c[1], c[2])), d: R(y1 - y0 - half(c[0], c[1]) - half(c[3], c[2])) }; }
