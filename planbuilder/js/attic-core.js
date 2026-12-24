// attic-core.js — patch ATTICPLAN (owner 12/24: "I like this type of proposals for attic build outs … make these in plan builder").
// The attic part of a PlanBuilder plan, pure math (no page, no 3D): what was answered (project.attic), the roof as planes, how much
// headroom there is, and the normal PlanBuilder drawing made from it (walls, rooms, doors, roofs) so it saves, reopens, undoes and estimates
// like any other plan.
//
//   project.attic = { v: 1,
//     main: { w, d, pitch, ridge: 'x' (left to right) | 'y' (front to back), ends: 'gable' | 'hip' },
//     adds: [{ id, name, side: 'front' | 'back' | 'left' | 'right', at, w, out, pitch (null = like the main roof), end: 'gable' | 'hip' }],
//     eave (roof above the attic floor at the outside wall), below (wall height of the house below), knee, ceiling (null = follows the roof),
//     windows: [{ id, on: 'left' | 'right' | 'front' | 'back' | <add id>, w, h, sill, at }], rooms: […] only on a customer page }
//   The rooms are the plan's own rooms (levels[1].rooms) with room.attic = { kind, doors: [{ side, type, w, at }], fix: { … }, up }.
//
// Feet everywhere. Plan x goes right, y goes to the front of the house. Headroom is computed from the roof planes, never typed; a size nobody
// gave stays null and shows as "needs measuring" (needs()), it is never filled in.

const E = 1e-6;
export const FULL = 7, LOW = 5;            // the page's two lines: 7' and up is room height, 5' to 7' is storage
export const KINDS = {
  bedroom: { n: 'Bedroom', wall: true }, bath: { n: 'Bathroom', wall: true }, closet: { n: 'Closet', wall: true }, storage: { n: 'Storage', wall: true },
  loft: { n: 'Loft' }, stair: { n: 'Stair' }, hvac: { n: 'HVAC', wall: true }, nook: { n: 'Nook' },
};
export const DOORS = { single: { n: 'Door', w: 2.5, h: 6.67 }, double: { n: 'Double doors', w: 5, h: 6.67 }, bifold: { n: 'Bifold doors', w: 4, h: 6.67 }, opening: { n: 'Open (no door)', w: 3, h: 6.67 } };
export const FIX = { shower: { n: 'shower', id: 'pl-shower', w: 4, d: 3, h: 7, need: 6.5 }, tub: { n: 'tub', id: 'pl-tub', w: 5, d: 2.5, h: 1.6, need: 6 }, toilet: { n: 'toilet', id: 'pl-toilet', w: 1.6, d: 2.4, h: 2.5, need: 6 }, sink: { n: 'sink', id: 'cab-vanity', w: 3, d: 1.75, h: 2.83, need: 5.5 } };
export const SIDES = ['front', 'back', 'left', 'right'];
const s = v => (v == null ? '' : String(v)).trim(), arr = v => Array.isArray(v) ? v : [];
export const num = v => { if (v == null || v === '') return null; v = +v; return isFinite(v) ? v : null; };
const pos = v => { v = num(v); return v != null && v > 0 ? v : null; };
const r3 = v => Math.round(v * 1000) / 1000, r2 = v => Math.round(v * 100) / 100;
const nid = p => p + Date.now().toString(36).slice(-4) + Math.random().toString(36).slice(2, 6);

export function newAttic() { return { v: 1, main: { w: null, d: null, pitch: null, ridge: 'x', ends: 'gable' }, adds: [], eave: 0, below: null, knee: null, ceiling: null, windows: [] }; }
export function clean(A) {
  A = A || {}; const m = A.main || {}, o = newAttic();
  o.main = { w: pos(m.w), d: pos(m.d), pitch: pos(m.pitch), ridge: m.ridge === 'y' ? 'y' : 'x', ends: m.ends === 'hip' ? 'hip' : 'gable' };
  o.adds = arr(A.adds).slice(0, 12).map((a, i) => ({ id: /^[\w-]{1,40}$/.test(s(a.id)) ? s(a.id) : 'ad' + i, name: s(a.name).slice(0, 40), side: SIDES.includes(a.side) ? a.side : 'front', at: num(a.at), w: pos(a.w), out: num(a.out) == null ? null : Math.max(0, num(a.out)), pitch: pos(a.pitch), end: a.end === 'hip' ? 'hip' : 'gable' }));
  o.eave = Math.max(0, num(A.eave) || 0); o.below = pos(A.below); o.knee = pos(A.knee); o.ceiling = pos(A.ceiling);
  o.windows = arr(A.windows).slice(0, 30).map((w, i) => ({ id: /^[\w-]{1,40}$/.test(s(w.id)) ? s(w.id) : 'wn' + i, on: /^[\w-]{1,40}$/.test(s(w.on)) ? s(w.on) : 'left', w: pos(w.w), h: pos(w.h), sill: num(w.sill) == null ? null : Math.max(0, num(w.sill)), at: num(w.at) }));
  return o;
}

// ───────────────────────────── the roof
/* one section: its rectangle at the outside walls, the way its ridge runs, its pitch, and which ends are hips / gables / open (runs into the main roof) */
function section(id, x, y, w, d, ridge, pitch, e0, e1, fx) { return { id, x, y, w, d, ridge, pitch, e0, e1, own: fx || { x, y, w, d } }; }
export function shape(A) {
  A = clean(A); const m = A.main, G = { A, eave: A.eave, secs: [], foot: [], ready: false, tall: [] };
  if (!m.w || !m.d) return G;
  G.foot.push({ x: 0, y: 0, w: m.w, d: m.d });
  if (m.pitch) G.secs.push(section('main', 0, 0, m.w, m.d, m.ridge, m.pitch, m.ends, m.ends));
  A.adds.forEach(a => {
    if (!a.w || a.out == null || a.at == null) return;
    const v = a.side === 'front' || a.side === 'back', L = v ? m.w : m.d, at = Math.max(0, Math.min(a.at, Math.max(0, L - 1))), w = a.w;
    const own = a.side === 'front' ? { x: at, y: m.d, w, d: a.out } : a.side === 'back' ? { x: at, y: -a.out, w, d: a.out } : a.side === 'left' ? { x: -a.out, y: at, w: a.out, d: w } : { x: m.w, y: at, w: a.out, d: w };
    if (a.out > 0) G.foot.push(own);
    const p = a.pitch || m.pitch; if (!p || !m.pitch) return;
    /* how far its ridge runs back into the main roof: to where the main slope is as high as this ridge (a plain gable wall: it stops there) */
    const slopes = (m.ridge === 'x') === v || m.ends === 'hip', half = ((v ? m.d : m.w)) / 2;
    let inn = 0; if (slopes) { inn = (w / 2) * p / m.pitch; if (inn > half + E) G.tall.push(a.id); inn = Math.min(inn, half); }
    const R = a.side === 'front' ? { x: at, y: m.d - inn, w, d: a.out + inn } : a.side === 'back' ? { x: at, y: -a.out, w, d: a.out + inn } : a.side === 'left' ? { x: -a.out, y: at, w: a.out + inn, d: w } : { x: m.w - inn, y: at, w: a.out + inn, d: w };
    const first = a.side === 'back' || a.side === 'left';   // e0 = the end with the smaller x / y
    G.secs.push(section(a.id, R.x, R.y, R.w, R.d, v ? 'y' : 'x', p, first ? a.end : 'open', first ? 'open' : a.end, own));
  });
  G.box = rectBox(G.foot); G.ready = G.secs.length > 0;
  return G;
}
function rectBox(R) { const x0 = Math.min(...R.map(r => r.x)), y0 = Math.min(...R.map(r => r.y)), x1 = Math.max(...R.map(r => r.x + r.w)), y1 = Math.max(...R.map(r => r.y + r.d)); return { x: x0, y: y0, w: x1 - x0, d: y1 - y0 }; }
/* the planes of a section: height = c + ax·x + ay·y, all starting at the eave height on the outside wall line */
export function planes(sec, eave) {
  const k = sec.pitch / 12, x1 = sec.x + sec.w, y1 = sec.y + sec.d, P = [];
  const N = { ax: 0, ay: k, c: eave - k * sec.y }, S = { ax: 0, ay: -k, c: eave + k * y1 }, W = { ax: k, ay: 0, c: eave - k * sec.x }, R = { ax: -k, ay: 0, c: eave + k * x1 };
  if (sec.ridge === 'x') { P.push(N, S); if (sec.e0 === 'hip') P.push(W); if (sec.e1 === 'hip') P.push(R); } else { P.push(W, R); if (sec.e0 === 'hip') P.push(N); if (sec.e1 === 'hip') P.push(S); }
  return P;
}
const at = (p, x, y) => p.c + p.ax * x + p.ay * y;
const inR = (r, x, y, e = E) => x >= r.x - e && x <= r.x + r.w + e && y >= r.y - e && y <= r.y + r.d + e;
export function secHeight(sec, eave, x, y) { return Math.min(...(sec._p && sec._e === eave ? sec._p : (sec._e = eave, sec._p = planes(sec, eave))).map(p => at(p, x, y))); }
export const inFoot = (G, x, y, e = E) => G.foot.some(r => inR(r, x, y, e));
/* roof height above the attic floor at a point (0 outside) */
export function headroom(G, x, y) { if (!inFoot(G, x, y)) return 0; let h = 0; G.secs.forEach(q => { if (inR(q, x, y)) h = Math.max(h, secHeight(q, G.eave, x, y)); }); return h; }
/* where a section is at least h high: always a rectangle, set in from the eave (and hip) sides by the run the roof needs to get there */
export function inset(sec, eave, h) {
  const run = Math.max(0, h - eave) * 12 / sec.pitch, i0 = sec.e0 === 'hip' ? run : 0, i1 = sec.e1 === 'hip' ? run : 0;
  const r = sec.ridge === 'x' ? { x: sec.x + i0, y: sec.y + run, w: sec.w - i0 - i1, d: sec.d - 2 * run } : { x: sec.x + run, y: sec.y + i0, w: sec.w - 2 * run, d: sec.d - i0 - i1 };
  return r.w > E && r.d > E ? r : null;
}
/* the exact area of overlapping rectangles, inside the footprint: split at every edge, count each cell once */
function cells(R, foot) {
  const xs = [...new Set(R.concat(foot).flatMap(r => [r.x, r.x + r.w]).map(r6))].sort((a, b) => a - b), ys = [...new Set(R.concat(foot).flatMap(r => [r.y, r.y + r.d]).map(r6))].sort((a, b) => a - b), out = [];
  for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < ys.length; j++) { const x = (xs[i] + xs[i + 1]) / 2, y = (ys[j] + ys[j + 1]) / 2; if (R.some(r => inR(r, x, y, 0)) && foot.some(r => inR(r, x, y, 0))) out.push({ i, j, x: xs[i], y: ys[j], w: xs[i + 1] - xs[i], d: ys[j + 1] - ys[j] }); }
  return { xs, ys, out };
}
const r6 = v => Math.round(v * 1e6) / 1e6;
const areaOf = c => c.out.reduce((a, r) => a + r.w * r.d, 0);
export function zone(G, h) { return cells(G.secs.map(q => inset(q, G.eave, h)).filter(Boolean), G.foot).out; }
export function floorArea(G) { return G.foot.length ? areaOf(cells(G.foot, G.foot)) : 0; }
/* { total, full (7' and up), store (5'–7'), low, peak } — null where the roof is not known yet */
export function figures(G) {
  const total = G.foot.length ? floorArea(G) : null; if (!G.ready) return { total, full: null, store: null, low: null, peak: null };
  const a = h => zone(G, h).reduce((q, r) => q + r.w * r.d, 0), full = a(FULL), five = a(LOW), M = G.secs[0];
  const top = q => G.eave + (q.ridge === 'x' ? (q.e0 === 'hip' && q.e1 === 'hip' ? Math.min(q.w, q.d) : q.d) : (q.e0 === 'hip' && q.e1 === 'hip' ? Math.min(q.w, q.d) : q.w)) / 2 * q.pitch / 12;
  return { total, full, store: five - full, low: total - five, peak: top(M) };
}
export function pitchFromPeak(A, peak) { const m = clean(A).main, span = m.ridge === 'x' ? m.d : m.w, p = pos(peak); return p && span && p > (num(A.eave) || 0) ? r2((p - (num(A.eave) || 0)) * 24 / span) : null; }

/* the outline of a set of cells as straight pieces { a, b, n (points out) } */
export function edgesOf(rects, foot) {
  const c = cells(rects, foot), has = new Set(c.out.map(q => q.i + ',' + q.j)), H = {}, V = {};
  c.out.forEach(q => {
    [[0, -1, 'H', q.j, -1], [0, 1, 'H', q.j + 1, 1]].forEach(([, dj, , j, n]) => { if (!has.has(q.i + ',' + (q.j + dj))) (H[j + '|' + n] = H[j + '|' + n] || []).push([c.xs[q.i], c.xs[q.i + 1]]); });
    [[-1, q.i, -1], [1, q.i + 1, 1]].forEach(([di, i, n]) => { if (!has.has((q.i + di) + ',' + q.j)) (V[i + '|' + n] = V[i + '|' + n] || []).push([c.ys[q.j], c.ys[q.j + 1]]); });
  });
  const out = [], join = l => { l.sort((a, b) => a[0] - b[0]); const o = []; l.forEach(p => { const q = o[o.length - 1]; if (q && Math.abs(q[1] - p[0]) < 1e-5) q[1] = p[1]; else o.push([...p]); }); return o; };
  Object.keys(H).forEach(k => { const [j, n] = k.split('|').map(Number); join(H[k]).forEach(([a, b]) => out.push({ a: { x: a, y: c.ys[j] }, b: { x: b, y: c.ys[j] }, n: { x: 0, y: n } })); });
  Object.keys(V).forEach(k => { const [i, n] = k.split('|').map(Number); join(V[k]).forEach(([a, b]) => out.push({ a: { x: c.xs[i], y: a }, b: { x: c.xs[i], y: b }, n: { x: n, y: 0 } })); });
  return out;
}
/* the attic floor in pieces that each have one headroom colour: { x, y, w, d, z: 7 | 5 | 0 } (openings such as the stair left out) */
export function floorPieces(G, holes) {
  const A = G.ready ? G.secs.map(q => inset(q, G.eave, FULL)).filter(Boolean) : [], B = G.ready ? G.secs.map(q => inset(q, G.eave, LOW)).filter(Boolean) : [], H = holes || [], any = G.foot.concat(A, B, H), c = cells(any, G.foot);
  return c.out.map(q => { const x = q.x + q.w / 2, y = q.y + q.d / 2; return { x: q.x, y: q.y, w: q.w, d: q.d, hole: H.some(r => inR(r, x, y, 0)), z: A.some(r => inR(r, x, y, 0)) ? FULL : B.some(r => inR(r, x, y, 0)) ? LOW : 0 }; });
}
export const outline = G => edgesOf(G.foot, G.foot);
/* the knee walls: the line where the roof is as high as the knee wall, without the pieces that are really a gable wall */
export function kneeLines(G, K) {
  if (!G.ready || !K || K <= G.eave + E) return [];
  const R = G.secs.map(q => inset(q, G.eave, K)).filter(Boolean); if (!R.length) return [];
  return edgesOf(R, G.foot).filter(e => { const mx = (e.a.x + e.b.x) / 2 + e.n.x * 0.02, my = (e.a.y + e.b.y) / 2 + e.n.y * 0.02; return inFoot(G, mx, my, 0) && Math.abs(headroom(G, (e.a.x + e.b.x) / 2, (e.a.y + e.b.y) / 2) - K) < 0.05; });
}

// ───────────────────────────── roof faces (exact: a face stops where a higher part of the roof covers it)
function cut(poly, f) {   // keep the side where f(p) >= 0
  const out = []; for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length], a = f(p), b = f(q); if (a >= -1e-7) out.push(p); if ((a > 1e-7 && b < -1e-7) || (a < -1e-7 && b > 1e-7)) { const t = a / (a - b); out.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t }); } }
  return out.length > 2 && Math.abs(polyA(out)) > 1e-4 ? out : null;
}
const polyA = l => { let a = 0; l.forEach((p, i) => { const q = l[(i + 1) % l.length]; a += p.x * q.y - q.x * p.y; }); return a / 2; };
const rectPoly = r => [{ x: r.x, y: r.y }, { x: r.x + r.w, y: r.y }, { x: r.x + r.w, y: r.y + r.d }, { x: r.x, y: r.y + r.d }];
/* over = how far the roof hangs past the walls (looks only) */
export function roofFaces(G, over = 0) {
  const big = q => { const o0 = q.e0 === 'open' ? 0 : over, o1 = q.e1 === 'open' ? 0 : over; return q.ridge === 'x' ? { x: q.x - o0, y: q.y - over, w: q.w + o0 + o1, d: q.d + 2 * over } : { x: q.x - over, y: q.y - o0, w: q.w + 2 * over, d: q.d + o0 + o1 }; };
  const S = G.secs.map((q, i) => ({ i, q, R: big(q), P: planes(q, G.eave) })), faces = [];
  S.forEach(A => A.P.forEach((p, k) => {
    let face = rectPoly(A.R); A.P.forEach((o, j) => { if (face && j !== k) face = cut(face, v => at(o, v.x, v.y) - at(p, v.x, v.y)); });
    let list = face ? [face] : [];
    S.forEach(B => {
      if (B === A) return;
      const tie = B.i < A.i ? 1e-6 : -1e-6, half = [v => v.x - B.R.x, v => B.R.x + B.R.w - v.x, v => v.y - B.R.y, v => B.R.y + B.R.d - v.y].concat(B.P.map(o => v => at(o, v.x, v.y) - at(p, v.x, v.y) + tie));
      list = list.flatMap(poly => { const keep = []; let rest = poly; for (const f of half) { if (!rest) break; const out = cut(rest, v => -f(v)); if (out) keep.push(out); rest = cut(rest, f); } return keep; });
    });
    list.forEach(poly => faces.push({ sec: A.q.id, ax: p.ax, ay: p.ay, pts: poly.map(v => ({ x: v.x, y: v.y, z: at(p, v.x, v.y) })) }));
  }));
  return faces;
}
/* the upright parts of the outside: gable triangles, and a wall where the roof starts above the floor. [{ sec, side, a, b, n, prof: [{ u, z0, z1 }] }] */
export function gableWalls(G) {
  const out = [];
  G.secs.forEach(q => {
    const x1 = q.x + q.w, y1 = q.y + q.d, ends = q.ridge === 'x' ? { left: q.e0, right: q.e1, back: 'eave', front: 'eave' } : { back: q.e0, front: q.e1, left: 'eave', right: 'eave' };
    [['back', { x: q.x, y: q.y }, { x: x1, y: q.y }, { x: 0, y: -1 }], ['front', { x: q.x, y: y1 }, { x: x1, y: y1 }, { x: 0, y: 1 }], ['left', { x: q.x, y: q.y }, { x: q.x, y: y1 }, { x: -1, y: 0 }], ['right', { x: x1, y: q.y }, { x: x1, y: y1 }, { x: 1, y: 0 }]].forEach(([side, a, b, n]) => {
      const L = Math.hypot(b.x - a.x, b.y - a.y), us = new Set([0, L, L / 2]); for (let u = 0.25; u < L; u += 0.25) us.add(u);
      const prof = [...us].sort((c, d) => c - d).map(u => {
        const x = a.x + (b.x - a.x) * u / L, y = a.y + (b.y - a.y) * u / L, z1 = secHeight(q, G.eave, x, y), ox = x + n.x * 0.01, oy = y + n.y * 0.01;
        let z0 = 0; if (inFoot(G, ox, oy, 0)) G.secs.forEach(o => { if (o !== q && inR(o, ox, oy)) z0 = Math.max(z0, secHeight(o, G.eave, ox, oy)); });
        G.secs.forEach(o => { if (o !== q && inR(o, x - n.x * 0.01, y - n.y * 0.01) && inR(o, ox, oy)) z0 = Math.max(z0, Math.min(z1, secHeight(o, G.eave, x, y))); });
        return { u, z0, z1: Math.max(z0, z1) };
      });
      if (ends[side] === 'open' && !prof.some(p => p.z1 - p.z0 > 0.06)) return;
      if (prof.some(p => p.z1 - p.z0 > 0.06)) out.push({ sec: q.id, side, gable: ends[side] === 'gable', a, b, n, L, prof });
    });
  });
  return out;
}

// ───────────────────────────── rooms → walls, doors
export const roomRect = r => { const p = arr(r && r.points); if (!p.length) return null; const x0 = Math.min(...p.map(q => q.x)), y0 = Math.min(...p.map(q => q.y)); return { x: x0, y: y0, w: Math.max(...p.map(q => q.x)) - x0, d: Math.max(...p.map(q => q.y)) - y0 }; };
export const kindOf = r => (r && r.attic && KINDS[r.attic.kind] ? r.attic.kind : kindFromName(r && r.name));
export function kindFromName(n) { n = s(n).toLowerCase(); return /bath|toilet|shower|powder/.test(n) ? 'bath' : /closet|wardrobe/.test(n) ? 'closet' : /stor/.test(n) ? 'storage' : /stair|steps/.test(n) ? 'stair' : /hvac|mechan|furnace|air handler|equipment/.test(n) ? 'hvac' : /nook|daybed|reading/.test(n) ? 'nook' : /bed/.test(n) ? 'bedroom' : 'loft'; }
export const atticLevel = P => arr(P && P.levels).find(l => l.id === 'at-L1') || null;
export const atticRooms = P => { const l = atticLevel(P); return l ? l.rooms.filter(r => !r.outdoor && roomRect(r)) : []; };
const pt2 = v => ({ x: r3(v.x), y: r3(v.y) });
export const rectPts = r => [{ x: r.x, y: r.y }, { x: r.x + r.w, y: r.y }, { x: r.x + r.w, y: r.y + r.d }, { x: r.x, y: r.y + r.d }].map(pt2);
export function roomSides(r) {
  const q = roomRect(r); return { back: { a: { x: q.x, y: q.y }, b: { x: q.x + q.w, y: q.y } }, front: { a: { x: q.x, y: q.y + q.d }, b: { x: q.x + q.w, y: q.y + q.d } }, left: { a: { x: q.x, y: q.y }, b: { x: q.x, y: q.y + q.d } }, right: { a: { x: q.x + q.w, y: q.y }, b: { x: q.x + q.w, y: q.y + q.d } } };
}
/* roof (or the flat ceiling) above a line, every quarter foot */
export function profile(G, a, b, cap) {
  const L = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(1, Math.ceil(L / 0.25)), out = [];
  for (let i = 0; i <= n; i++) { const t = i / n, h = headroom(G, a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t); out.push({ u: L * t, h: cap ? Math.min(h, cap) : h }); }
  return out;
}
/* the best place for a door on a side: the highest spot, nearest the middle, on a side that opens to the room next to it */
export function doorSpot(G, r, d, cap) {
  const S = roomSides(r), w = d.w || (DOORS[d.type] || DOORS.single).w, try1 = side => {
    const e = S[side], L = Math.hypot(e.b.x - e.a.x, e.b.y - e.a.y); if (L < w + 0.3) return null;
    const pr = profile(G, e.a, e.b, cap), hAt = u => { const k = Math.min(pr.length - 1, Math.max(0, Math.round(u / L * (pr.length - 1)))); return pr[k].h; };
    let best = null; for (let c = w / 2 + 0.15; c <= L - w / 2 - 0.15 + E; c += 0.25) { const h = Math.min(hAt(c - w / 2), hAt(c + w / 2)), sc = Math.min(h, 7) * 10 - Math.abs(c - L / 2) * 0.2; if (!best || sc > best.sc) best = { sc, c, h, side }; }
    return best;
  };
  if (d.at != null && S[d.side]) { const e = S[d.side], L = Math.hypot(e.b.x - e.a.x, e.b.y - e.a.y), c = Math.max(w / 2 + 0.1, Math.min(L - w / 2 - 0.1, d.at)), pr = profile(G, e.a, e.b, cap); return L < w + 0.2 ? null : { c, side: d.side, h: Math.min(...pr.filter(p => Math.abs(p.u - c) <= w / 2 + 0.13).map(p => p.h)), w }; }
  const one = d.side && S[d.side] ? try1(d.side) : SIDES.map(try1).filter(Boolean).sort((a, b) => b.sc - a.sc)[0];
  return one ? { c: one.c, side: one.side, h: one.h, w } : null;
}
const horiz = e => Math.abs(e.a.y - e.b.y) < 1e-6;
/* a new wall piece without what an earlier wall already covers */
function minus(e, done) {
  const h = horiz(e), k = h ? e.a.y : e.a.x, lo = h ? Math.min(e.a.x, e.b.x) : Math.min(e.a.y, e.b.y), hi = h ? Math.max(e.a.x, e.b.x) : Math.max(e.a.y, e.b.y); let L = [[lo, hi]];
  done.forEach(o => { if (horiz(o) !== h) return; const ok = h ? o.a.y : o.a.x; if (Math.abs(ok - k) > 0.36) return; const a = h ? Math.min(o.a.x, o.b.x) : Math.min(o.a.y, o.b.y), b = h ? Math.max(o.a.x, o.b.x) : Math.max(o.a.y, o.b.y); L = L.flatMap(([p, q]) => [[p, Math.min(q, a)], [Math.max(p, b), q]].filter(([m, n]) => n - m > 0.05)); });
  return L.map(([a, b]) => h ? { a: { x: a, y: k }, b: { x: b, y: k } } : { a: { x: k, y: a }, b: { x: k, y: b } });
}
/* keep only the parts of a wall with roof enough above it */
function under(G, e, cap) {
  const pr = profile(G, e.a, e.b, cap), L = pr[pr.length - 1].u, out = []; let c = null;
  pr.forEach(p => { if (p.h > 0.75) { c = c || [p.u, p.u]; c[1] = p.u; } else if (c) { out.push(c); c = null; } }); if (c) out.push(c);
  const P = u => ({ x: e.a.x + (e.b.x - e.a.x) * u / L, y: e.a.y + (e.b.y - e.a.y) * u / L });
  return out.filter(([a, b]) => b - a > 0.3).map(([a, b]) => ({ a: P(a), b: P(b) }));
}
/* every wall of the attic floor with its doors and windows: [{ id, kind: 'gable' | 'knee' | 'room', a, b, n?, prof: [{ u, h }], holes: [{ id, c, w, h, sill, type, roomId }] }] */
export function wallsOf(P) {
  const A = clean(P && P.attic), G = shape(A), rooms = atticRooms(P), out = [], cap = A.ceiling; if (!G.ready) return { G, walls: out, bad: [] };
  const bad = [], ends = gableWalls(G).filter(w => w.gable && !(w.prof.every(p => p.z0 > 0.05)));
  ends.forEach(w => { const u = w.prof.filter(p => p.z0 < 0.05 && p.z1 > 0.75); if (u.length < 2) return; const pt = v => ({ x: w.a.x + (w.b.x - w.a.x) * v / w.L, y: w.a.y + (w.b.y - w.a.y) * v / w.L }); out.push({ kind: 'gable', on: w.sec === 'main' ? w.side : w.sec, a: pt(u[0].u), b: pt(u[u.length - 1].u), n: w.n }); });
  const low = rooms.filter(r => /^(storage|hvac|closet|stair)$/.test(kindOf(r))).map(roomRect);
  kneeLines(G, A.knee).forEach(e => {
    let L = [e]; low.forEach(q => { L = L.flatMap(x => { const h = horiz(x), k = h ? x.a.y : x.a.x, inside = h ? k > q.y + 0.3 && k < q.y + q.d - 0.3 : k > q.x + 0.3 && k < q.x + q.w - 0.3; if (!inside) return [x]; return minus(x, [h ? { a: { x: q.x, y: k }, b: { x: q.x + q.w, y: k } } : { a: { x: k, y: q.y }, b: { x: k, y: q.y + q.d } }]); }); });
    L.forEach(x => minus(x, out).forEach(y => out.push({ kind: 'knee', a: y.a, b: y.b, n: e.n })));
  });
  rooms.filter(r => KINDS[kindOf(r)].wall).forEach(r => { const S = roomSides(r); SIDES.forEach(side => minus(S[side], out).forEach(e => under(G, e, cap).forEach(p => out.push({ kind: 'room', roomId: r.id, side, a: p.a, b: p.b })))); });
  out.forEach((w, i) => { w.id = 'at-w-' + i; w.L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y); w.prof = profile(G, w.a, w.b, w.kind === 'knee' ? A.knee : cap).map(p => ({ u: p.u, h: p.h })); w.holes = []; });
  /* doors: on whichever wall stands on that line there */
  rooms.forEach(r => arr(r.attic && r.attic.doors).slice(0, 4).forEach((d, i) => {
    if (!KINDS[kindOf(r)].wall) return; const T = DOORS[d.type] || DOORS.single, sp = doorSpot(G, r, d, cap), name = KINDS[kindOf(r)].n; if (!sp) { bad.push({ roomId: r.id, i, why: 'narrow' }); return; }
    const e = roomSides(r)[sp.side], L = Math.hypot(e.b.x - e.a.x, e.b.y - e.a.y), px = e.a.x + (e.b.x - e.a.x) * sp.c / L, py = e.a.y + (e.b.y - e.a.y) * sp.c / L;
    let hit = null; out.forEach(w => { if (horiz(w) !== horiz(e)) return; const k = horiz(w) ? w.a.y - py : w.a.x - px, u = horiz(w) ? (px - w.a.x) * Math.sign(w.b.x - w.a.x || 1) : (py - w.a.y) * Math.sign(w.b.y - w.a.y || 1); if (Math.abs(k) < 0.4 && u > sp.w / 2 - 0.05 && u < w.L - sp.w / 2 + 0.05) hit = { w, u }; });
    const h = Math.min(T.h, sp.h - 0.1); if (sp.h < 5.5 || !hit) { bad.push({ roomId: r.id, i, why: 'low', h: sp.h }); if (!hit || h < 2) return; }
    hit.w.holes.push({ id: 'at-o-' + r.id.replace(/^at-/, '') + '-' + i, c: hit.u, w: sp.w, h, sill: 0, type: d.type in DOORS ? d.type : 'single', roomId: r.id, i, side: sp.side, name });
  }));
  A.windows.forEach(q => {
    if (!q.w || !q.h || q.sill == null) return; const w = out.find(x => x.kind === 'gable' && x.on === q.on); if (!w) return bad.push({ win: q.id, why: 'none' }); if (w.L < q.w + 0.2) return bad.push({ win: q.id, why: 'big' });
    const c = q.at == null ? w.L / 2 : Math.max(q.w / 2, Math.min(w.L - q.w / 2, q.at)), top = Math.min(...profile(G, { x: w.a.x + (w.b.x - w.a.x) * (c - q.w / 2) / w.L, y: w.a.y + (w.b.y - w.a.y) * (c - q.w / 2) / w.L }, { x: w.a.x + (w.b.x - w.a.x) * (c + q.w / 2) / w.L, y: w.a.y + (w.b.y - w.a.y) * (c + q.w / 2) / w.L }).map(p => p.h));
    if (q.sill + q.h > top - 0.2) return bad.push({ win: q.id, why: 'big' }); w.holes.push({ id: 'at-n-' + q.id, c, w: q.w, h: q.h, sill: q.sill, type: 'window' });
  });
  return { G, walls: out, bad };
}

// ───────────────────────────── what goes in the rooms
/* find a place against a wall: high enough, clear of the doors and of what is already there. rot 0 = its back to the back wall */
export function place(G, rect, want, taken, doors, cap) {
  const m = 0.22, need = want.need || 5; let best = null; const hAt = (x, y) => Math.min(headroom(G, x, y), cap || 99);
  [['back', 0], ['front', 180], ['left', 270], ['right', 90]].forEach(([side, rot]) => {
    const v = side === 'left' || side === 'right', bw = v ? want.d : want.w, bd = v ? want.w : want.d, span = v ? rect.d : rect.w, len = v ? bd : bw; if (bw > rect.w - 2 * m + E || bd > rect.d - 2 * m + E) return;
    for (let o = m; o <= span - len - m + E; o += 0.25) {
      const b = { x: side === 'left' ? rect.x + m : side === 'right' ? rect.x + rect.w - bw - m : rect.x + o, y: side === 'back' ? rect.y + m : side === 'front' ? rect.y + rect.d - bd - m : rect.y + o, w: bw, d: bd };
      if (taken.concat(doors).some(t => b.x < t.x + t.w - 0.02 && b.x + b.w > t.x + 0.02 && b.y < t.y + t.d - 0.02 && b.y + b.d > t.y + 0.02)) continue;
      const cor = [[b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.d], [b.x + b.w, b.y + b.d]].map(([x, y]) => hAt(x, y)), mid = hAt(b.x + b.w / 2, b.y + b.d / 2), lo = Math.min(...cor); if (lo < want.h || Math.max(mid, ...cor) < need) continue;
      const nearEnd = Math.min(o - m, span - len - m - o), sc = (want.high ? Math.min(lo, 8) * 3 : -mid * 0.8) - nearEnd * (want.mid ? -0.25 : 0.6); if (!best || sc > best.sc) best = { sc, b, rot, lo };
    }
  });
  return best ? { ...best.b, lo: best.lo, rot: best.rot, cx: best.b.x + best.b.w / 2, cy: best.b.y + best.b.d / 2 } : null;
}
function doorZones(walls, r) { const q = roomRect(r), out = []; walls.forEach(w => w.holes.forEach(h => { if (h.type === 'window') return; const cx = w.a.x + (w.b.x - w.a.x) * h.c / w.L, cy = w.a.y + (w.b.y - w.a.y) * h.c / w.L, z = 2.6; if (cx > q.x - 0.5 && cx < q.x + q.w + 0.5 && cy > q.y - 0.5 && cy < q.y + q.d + 0.5) out.push(horiz(w) ? { x: cx - h.w / 2, y: cy - z, w: h.w, d: 2 * z } : { x: cx - z, y: cy - h.w / 2, w: 2 * z, d: h.w }); })); return out; }
export const FURN = {   // for scale only: never on the plan, never in the estimate
  bedroom: [{ id: 'fn-bed-queen2', w: 5.2, d: 6.9, h: 3.4, need: 5, mid: 1 }, { id: 'fn-dresser', w: 5, d: 1.6, h: 2.6, need: 4 }],
  loft: [{ id: 'fn-sofa-3', w: 7, d: 3, h: 2.8, need: 5, mid: 1 }], nook: [{ id: 'fn-bed-twin', w: 3.4, d: 6.6, h: 2.6, need: 4, mid: 1 }], storage: [], closet: [], bath: [], hvac: [], stair: [],
};
/* { fixtures: [{ roomId, key, id, …}], furniture: […], miss: [{ roomId, key }] } */
export function contents(P, W) {
  W = W || wallsOf(P); const cap = clean(P && P.attic).ceiling, fixtures = [], furniture = [], miss = []; if (!W.G.ready) return { fixtures, furniture, miss };
  const rooms = atticRooms(P), used = [];
  rooms.forEach(r => {
    const q = roomRect(r), k = kindOf(r), doors = doorZones(W.walls, r), taken = rooms.filter(o => o !== r && ['stair', 'nook', 'closet', 'bath', 'storage', 'hvac'].includes(kindOf(o)) && k !== kindOf(o)).map(roomRect).concat(used);
    const list = k === 'bath' ? Object.keys(FIX).filter(f => r.attic && r.attic.fix && r.attic.fix[f]).map(f => ({ ...FIX[f], key: f, high: f !== 'toilet', h: f === 'shower' ? 6 : FIX[f].h })) : (FURN[k] || []);
    list.forEach(f => { const p = place(W.G, q, f, taken, doors, cap); if (!p) { if (k === 'bath') miss.push({ roomId: r.id, key: f.key }); return; } const b = { x: p.x, y: p.y, w: p.w, d: p.d }; taken.push(b); used.push(b); (k === 'bath' ? fixtures : furniture).push({ roomId: r.id, key: f.key || f.id, id: f.id, x: r3(p.cx), y: r3(p.cy), rot: p.rot, w: f.w, d: f.d, h: Math.min(k === 'bath' ? FIX[f.key].h : f.h, r2(p.lo - 0.05)) }); });
  });
  return { fixtures, furniture, miss };
}

// ───────────────────────────── the PlanBuilder plan made from it
const mine = o => /^at-/.test(s(o && o.id));
/* Makes / refreshes the drawing. What a person added by hand (ids without at-) stays; rooms are the person's own and only get their ceiling height. */
export function applyAttic(P) {
  if (!P || !P.attic) return P; const keepRooms = P.attic; P.attic = { ...keepRooms, ...clean(keepRooms) };
  const A = P.attic; let L0 = P.levels.find(l => l.id === 'at-L0'), L1 = atticLevel(P);
  if (!L0) { L0 = { id: 'at-L0', name: 'House below', height: 8, elevation: 0, walls: [], openings: [], rooms: [], items: [] }; P.levels = [L0].concat(P.levels.filter(l => l.walls.length || l.rooms.length || l.items.length || l.id === 'at-L1')); }
  if (!L1) { L1 = { id: 'at-L1', name: 'Attic', height: 8, elevation: 9, walls: [], openings: [], rooms: [], items: [] }; P.levels.splice(P.levels.indexOf(L0) + 1, 0, L1); }
  const W = wallsOf(P), G = W.G, F = figures(G), std = {}; L0.height = A.below || 8; L1.height = r2(Math.max(4, Math.min(F.peak || 8, A.ceiling || 99)));
  [L0, L1].forEach(l => { l.walls = l.walls.filter(o => !mine(o)); l.openings = l.openings.filter(o => !/^at-[on]-/.test(s(o.id))); l.items = l.items.filter(o => !/^at-f-/.test(s(o.id))); });
  outline(G).forEach((e, i) => L0.walls.push({ id: 'at-h-' + i, a: pt2(e.a), b: pt2(e.b), thickness: 0.5, height: 0, exterior: true, finishIn: '', finishOut: '', phase: 'existing' }));
  if (!G.ready) outline(G).forEach((e, i) => L1.walls.push({ id: 'at-w-' + i, a: pt2(e.a), b: pt2(e.b), thickness: 0.5, height: 0, exterior: true, finishIn: '', finishOut: '', phase: 'existing' }));
  W.walls.forEach(w => {
    const mean = w.prof.reduce((a, p, i) => i ? a + (p.h + w.prof[i - 1].h) / 2 * (p.u - w.prof[i - 1].u) : 0, 0) / (w.L || 1);
    L1.walls.push({ id: w.id, a: pt2(w.a), b: pt2(w.b), thickness: 0.375, height: r2(Math.max(0.5, mean)), exterior: w.kind === 'gable', finishIn: '', finishOut: '', phase: w.kind === 'gable' ? 'existing' : 'new', atticKind: w.kind });
    w.holes.forEach(h => { const win = h.type === 'window', open = h.type === 'opening', one = h.type === 'single'; L1.openings.push({ id: h.id, wallId: w.id, t: r3(h.c / w.L), productId: open ? 'op-cased' : one ? 'dr-int-2-4' : '', type: win ? 'window' : open ? 'opening' : 'door', width: h.w, height: r2(h.h), sill: h.sill, flip: false, hinge: 'left', phase: 'new', label: win ? 'Window' : (DOORS[h.type] || {}).n, std }); });
  });
  atticRooms(P).forEach(r => {
    const k = kindOf(r), q = roomRect(r); r.attic = { ...(r.attic || {}), kind: k }; if (!r.name || /^Room \d+$/.test(r.name)) r.name = KINDS[k].n; r.phase = r.phase || 'new'; if (k === 'stair') { r.floorId = ''; r.ceilingId = ''; r.baseboard = false; }
    if (G.ready) { let a = 0, n = 0; for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) { a += Math.min(headroom(G, q.x + q.w * (i + 0.01) / 8.02, q.y + q.d * (j + 0.01) / 8.02), A.ceiling || 99); n++; } r.height = r2(Math.max(1, a / n)); }
  });
  contents(P, W).fixtures.forEach(f => L1.items.push({ id: 'at-f-' + f.roomId.replace(/^at-/, '') + '-' + f.key, productId: f.id, x: f.x, y: f.y, rot: f.rot, w: f.w, d: f.d, h: f.h, elev: 0, label: '', phase: 'new', std }));
  const mat = (P.roofs || []).find(mine); P.roofs = (P.roofs || []).filter(o => !mine(o)).concat(G.secs.map(q => ({ id: 'at-r-' + q.id, levelId: 'at-L0', x: r3(q.x), y: r3(q.y), w: r3(q.w), d: r3(q.d), style: q.e0 === 'hip' || q.e1 === 'hip' ? 'hip' : 'gable', pitch: q.pitch, overhang: 0, ridge: q.ridge, materialId: (mat && mat.materialId) || 'rf-arch-shingle', layers: 1, parapet: 0, phase: 'existing' })));
  let z = 0; P.levels.forEach((l, i) => { if (!i) z = l.elevation || 0; l.elevation = z; z += l.height + 1; });
  return P;
}
export function addAtticRoom(P, kind, rect, name) {
  const L = atticLevel(P); if (!L) return null; const K = KINDS[kind] || KINDS.loft, r = { id: 'at-r' + nid(''), name: s(name).slice(0, 40) || K.n, points: rectPts(rect), floorId: kind === 'stair' ? '' : 'flr-lvp-oak', wallFinishId: 'pnt-int-white', ceilingId: '', height: 0, baseboard: kind !== 'stair', notes: '', phase: 'new', attic: { kind, doors: K.wall ? [{ side: '', type: kind === 'closet' ? 'bifold' : kind === 'storage' ? 'double' : 'single', w: null, at: null }] : [] } };
  L.rooms.push(r); return r;
}
export function setRect(r, q) { const o = roomRect(r); r.points = rectPts({ x: num(q.x) ?? o.x, y: num(q.y) ?? o.y, w: pos(q.w) || o.w, d: pos(q.d) || o.d }); return r; }
/* a free, high enough spot for a new room (beside another one when asked) */
export function freeSpot(P, w, d, next) {
  const G = shape(P.attic), rooms = atticRooms(P).map(roomRect); if (!G.foot.length) return null; const B = G.box; let best = null; const n = next && roomRect(next);
  const xs = [], ys = []; for (let x = B.x; x <= B.x + B.w - w + E; x += 0.5) xs.push(x); for (let y = B.y; y <= B.y + B.d - d + E; y += 0.5) ys.push(y); if (n) { xs.push(n.x + n.w, n.x - w, n.x, n.x + n.w - w); ys.push(n.y + n.d, n.y - d, n.y, n.y + n.d - d); }
  xs.forEach(x => ys.forEach(y => {
    if (![[x, y], [x + w, y], [x, y + d], [x + w, y + d], [x + w / 2, y + d / 2]].every(([a, b]) => inFoot(G, a, b))) return;
    if (rooms.some(t => x < t.x + t.w - 0.01 && x + w > t.x + 0.01 && y < t.y + t.d - 0.01 && y + d > t.y + 0.01)) return;
    let h = 0; for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) h += Math.min(G.ready ? headroom(G, x + w * i / 4, y + d * j / 4) : 7, 7.5);
    let sc = h; if (n) { const tx = Math.max(n.x - (x + w), x - (n.x + n.w), 0), ty = Math.max(n.y - (y + d), y - (n.y + n.d), 0); if (tx + ty > 0.02) return; const touch = Math.max(Math.min(x + w, n.x + n.w) - Math.max(x, n.x), Math.min(y + d, n.y + n.d) - Math.max(y, n.y)); if (touch < 1) return; sc += 20 + touch; }
    if (!best || sc > best.sc + 1e-9) best = { sc, x, y, w, d };
  }));
  return best ? { x: r3(best.x), y: r3(best.y), w, d } : null;
}

// ───────────────────────────── what still needs measuring
export function needs(P) {
  const A = clean(P && P.attic), m = A.main, out = [], add = (k, t) => out.push({ k, t });
  if (!m.w) add('main.w', 'Length of the main attic, left to right'); if (!m.d) add('main.d', 'Depth of the main attic, front to back'); if (!m.pitch) add('main.pitch', 'Roof pitch (or the height at the ridge)');
  A.adds.forEach((a, i) => { const n = a.name || 'Added part ' + (i + 1); if (!a.w) add('add.' + a.id + '.w', n + ': how wide'); if (a.out == null) add('add.' + a.id + '.out', n + ': how far it sticks out'); if (a.at == null) add('add.' + a.id + '.at', n + ': where it starts'); });
  if (!A.below) add('below', 'Wall height of the house below (the house is not drawn until then)'); if (!A.knee) add('knee', 'Knee wall height (no knee walls are drawn until then)');
  A.windows.forEach((w, i) => { if (!w.w || !w.h || w.sill == null) add('win.' + w.id, 'Window ' + (i + 1) + ': size and height from the floor'); });
  atticRooms(P).forEach(r => { if (kindOf(r) === 'bath' && !Object.values((r.attic && r.attic.fix) || {}).some(Boolean)) add('fix.' + r.id, r.name + ': what goes in it (shower, tub, toilet, sink)'); });
  return out;
}

// ───────────────────────────── sizes in words
export function feet(v) { if (v == null) return ''; let n = Math.round(v * 12), f = Math.floor(n / 12); n -= f * 12; return f + '′' + (n ? n + '″' : ''); }
export const size = q => feet(q.w) + ' × ' + feet(q.d);
export const sf = v => v == null ? '' : Math.round(v).toLocaleString('en-US') + ' SF';

// ───────────────────────────── plain words → checked changes (no AI needed for the common ones)
const NUMW = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12 };
const LEN = '(\\d+(?:\\.\\d+)?)\\s*(?:(?:\'|′|ft|foot|feet)\\s*(?:(\\d+(?:\\.\\d+)?)\\s*(?:"|″|in(?:ch(?:es)?)?)?)?)?';
const ft = (a, b) => a == null ? null : +a + (b ? +b / 12 : 0);
const KW = { bedroom: 'bed ?rooms?|bed', bath: 'bath ?rooms?|baths?|powder room', closet: 'closets?', storage: 'storage(?: rooms?)?', loft: 'loft|open area|playroom|office|play room', stair: 'stairs?|steps|stairway|staircase', hvac: 'hvac(?: room)?|furnace|air handler|mechanical(?: room)?', nook: 'nook|daybed' };
const KRE = Object.keys(KW).map(k => [k, new RegExp('\\b(?:' + KW[k] + ')\\b', 'i')]);
export function findRoom(P, words) {
  const t = s(words).toLowerCase().replace(/\b(the|a|an|my|our)\b/g, ' ').replace(/\s+/g, ' ').trim(), R = atticRooms(P); if (!t) return null;
  const byName = R.filter(r => s(r.name) && t.includes(s(r.name).toLowerCase())).sort((a, b) => b.name.length - a.name.length)[0]; if (byName) return byName;
  const k = KRE.filter(([, re]) => re.test(t)).map(x => x[0]).sort((a, b) => a === 'bedroom' ? 1 : 0)[0], L = k ? R.filter(r => kindOf(r) === k) : [];
  return L.length === 1 ? L[0] : L.length ? (/second|other|2/.test(t) ? L[1] : L[0]) : null;
}
/* → { ops: [...] } or { say } when it is not one of these. Ops are the same ones the AI may give (checkOps). */
export function parseWords(P, text) {
  const t = s(text).toLowerCase().replace(/[’`]/g, "'").replace(/[”“]/g, '"').replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|twelve)\b/g, m => NUMW[m]).replace(/[.!?]+$/, '');
  const by = new RegExp(LEN + '\\s*(?:x|×|by)\\s*' + LEN), m = by.exec(t), dims = m ? { w: ft(m[1], m[2]), d: ft(m[3], m[4]) } : null, kind = q => { const h = KRE.filter(([, re]) => re.test(q)); return h.length ? h.sort((a, b) => q.search(a[1]) - q.search(b[1]))[0][0] : ''; };
  let r, x;
  if ((x = /\b(?:roof )?pitch\b[^\d]*(\d+(?:\.\d+)?)/.exec(t)) || (x = /\b(\d+(?:\.\d+)?)\s*(?:\/|on|in|:)\s*12\b/.exec(t))) return { ops: [{ op: 'set', key: 'pitch', value: +x[1] }] };
  if ((x = new RegExp('knee ?walls?[^\\d]*' + LEN).exec(t))) return { ops: [{ op: 'set', key: 'knee', value: ft(x[1], x[2]) }] };
  if (/\b(attic|house|main|outline)\b/.test(t) && dims && !kind(t)) return { ops: [{ op: 'set', key: 'main', w: dims.w, d: dims.d }] };
  if (/\bhip\b/.test(t) && /\b(roof|ends?)\b/.test(t)) return { ops: [{ op: 'set', key: 'ends', value: 'hip' }] };
  if (/\bgable\b/.test(t) && /\b(roof|ends?)\b/.test(t) && !/\badd\b/.test(t)) return { ops: [{ op: 'set', key: 'ends', value: 'gable' }] };
  if (/\b(take|remove|delete|drop|lose|get rid)\b/.test(t)) { r = findRoom(P, t); return r ? { ops: [{ op: 'remove', room: r.id }] } : { say: 'I could not find that room on the plan.' }; }
  if (/\b(add|put in|need|want|another)\b/.test(t)) {
    const near = /\b(?:next to|beside|by the|near|off|against|behind|in front of|with)\b(.*)$/.exec(t), head = near ? t.slice(0, near.index) : t, k = kind(head); const nx = near && findRoom(P, near[1]);
    if (/\bdoors?\b/.test(head)) { r = findRoom(P, t); return r ? { ops: [{ op: 'door', room: r.id, type: /double/.test(t) ? 'double' : /bi-?fold/.test(t) ? 'bifold' : 'single' }] } : { say: 'Which room is the door for?' }; }
    if (k) return { ops: [{ op: 'add', kind: k, w: dims ? dims.w : null, d: dims ? dims.d : null, next: nx ? nx.id : '' }] };
    return { say: 'What should I add? A bedroom, bath, closet, storage, loft, stair, HVAC or nook.' };
  }
  if ((x = /\b(?:call|name|rename)\b\s+(.*)$/i.exec(s(text).replace(/[.!?]+$/, '')))) {
    const ws = x[1].split(/\s+/); for (let i = Math.min(4, ws.length - 1); i > 0; i--) { const q = ws.slice(0, i).join(' '); if (/^(the|a|my|our)$/i.test(q) || !(r = findRoom(P, q))) continue; const n = ws.slice(i).join(' ').replace(/^(to|as|it)\s+/i, '').replace(/^["'“]+|["'”]+$/g, ''); if (n && findRoom(P, ws.slice(0, i - 1).join(' ')) !== r) return { ops: [{ op: 'name', room: r.id, name: n }] }; }
  }
  if (dims && (r = findRoom(P, t))) return { ops: [{ op: 'size', room: r.id, w: dims.w, d: dims.d }] };
  if ((x = new RegExp(LEN + '\\s*(wide|long|deep|across)').exec(t)) && (r = findRoom(P, t))) return { ops: [{ op: 'size', room: r.id, [/wide|across/.test(x[3]) ? 'w' : 'd']: ft(x[1], x[2]) }] };
  if ((x = new RegExp('\\b(?:move|slide|shift|push)\\b.*?' + LEN + '.*?\\b(left|right|forward|front|back)').exec(t)) || (x = new RegExp('\\b(?:move|slide|shift|push)\\b.*?\\b(left|right|forward|front|back)\\w*\\b\\s*(?:by )?' + LEN).exec(t))) {
    const first = /^[a-z]/.test(x[1]), dir = first ? x[1] : x[3], n = first ? ft(x[2], x[3]) : ft(x[1], x[2]); r = findRoom(P, t.replace(/\b(back|front)\b/g, ' ')); if (r) return { ops: [{ op: 'move', room: r.id, dx: dir === 'left' ? -n : dir === 'right' ? n : 0, dy: dir === 'back' ? -n : /for|front/.test(dir) ? n : 0 }] };
  }
  if (/\b(put|make|give)\b.*\b(shower|tub|toilet|sink)\b/.test(t) && (r = atticRooms(P).find(q => kindOf(q) === 'bath'))) return { ops: [{ op: 'fix', room: r.id, list: Object.keys(FIX).filter(f => t.includes(f)) }] };
  return { say: '' };
}
/* Only known changes, on rooms that are on this plan, with sizes that make sense. → { ok, ops, say } */
export function checkOps(P, ops) {
  const R = atticRooms(P), room = id => R.find(r => r.id === id) || null, L = (v, a, b) => { v = num(v); return v != null && v >= a && v <= b ? v : null; }, out = [];
  for (const o of arr(ops).slice(0, 12)) {
    if (!o || typeof o !== 'object') continue;
    if (o.op === 'set') {
      if (o.key === 'pitch' && L(o.value, 0.5, 24)) out.push({ op: 'set', key: 'pitch', value: L(o.value, 0.5, 24) }); else if (o.key === 'knee' && L(o.value, 1, 9)) out.push({ op: 'set', key: 'knee', value: L(o.value, 1, 9) }); else if (o.key === 'below' && L(o.value, 6, 40)) out.push({ op: 'set', key: 'below', value: L(o.value, 6, 40) }); else if (o.key === 'ends' && /^(hip|gable)$/.test(o.value)) out.push({ op: 'set', key: 'ends', value: o.value });
      else if (o.key === 'main' && L(o.w, 6, 300) && L(o.d, 6, 300)) out.push({ op: 'set', key: 'main', w: L(o.w, 6, 300), d: L(o.d, 6, 300) }); else return { ok: false, say: 'That size does not look right, so nothing was changed.' };
      continue;
    }
    if (o.op === 'add') { if (!KINDS[o.kind]) return { ok: false, say: 'I can add a bedroom, bath, closet, storage, loft, stair, HVAC or nook.' }; if (!(L(o.w, 2, 80) && L(o.d, 2, 80))) return { ok: false, ask: 'size', kind: o.kind, say: 'How big should the ' + KINDS[o.kind].n.toLowerCase() + ' be? For example “add a ' + KINDS[o.kind].n.toLowerCase() + ' 10 by 8”.' }; out.push({ op: 'add', kind: o.kind, w: L(o.w, 2, 80), d: L(o.d, 2, 80), next: room(o.next) ? o.next : '', name: s(o.name).slice(0, 40) }); continue; }
    const r = room(o.room); if (!r) return { ok: false, say: 'I could not find that room on the plan.' };
    if (o.op === 'remove') out.push({ op: 'remove', room: r.id });
    else if (o.op === 'size') { const w = L(o.w, 2, 100), d = L(o.d, 2, 100); if (!w && !d) return { ok: false, say: 'That size does not look right, so nothing was changed.' }; out.push({ op: 'size', room: r.id, w, d }); }
    else if (o.op === 'move') { const dx = L(o.dx, -100, 100) || 0, dy = L(o.dy, -100, 100) || 0; if (dx || dy) out.push({ op: 'move', room: r.id, dx, dy }); }
    else if (o.op === 'name' && s(o.name)) out.push({ op: 'name', room: r.id, name: s(o.name).slice(0, 40) });
    else if (o.op === 'door' && DOORS[o.type || 'single']) out.push({ op: 'door', room: r.id, type: o.type || 'single', side: SIDES.includes(o.side) ? o.side : '' });
    else if (o.op === 'fix') out.push({ op: 'fix', room: r.id, list: arr(o.list).filter(f => FIX[f]) });
    else return { ok: false, say: '' };
  }
  return out.length ? { ok: true, ops: out } : { ok: false, say: '' };
}
/* which side of the stair you arrive on at the top: chosen, or the short end with more headroom outside it */
export function stairUp(G, r) {
  const q = roomRect(r), u = r.attic && r.attic.up; if (SIDES.includes(u)) return u; const v = q.d > q.w, E2 = v ? [['front', q.x + q.w / 2, q.y + q.d + 1.5], ['back', q.x + q.w / 2, q.y - 1.5]] : [['right', q.x + q.w + 1.5, q.y + q.d / 2], ['left', q.x - 1.5, q.y + q.d / 2]];
  return E2.map(([k, x, y]) => [k, headroom(G, x, y)]).sort((a, b) => b[1] - a[1])[0][0];
}
/* the open sides of a stair that need a railing */
export function railLines(r, up, walls) { const S = roomSides(r); return SIDES.filter(k => k !== up).flatMap(k => minus(S[k], walls)); }
const hits = (P, r) => { const a = roomRect(r); return atticRooms(P).filter(t => t !== r && kindOf(t) !== 'loft' && kindOf(r) !== 'loft').filter(t => { const b = roomRect(t); return a.x < b.x + b.w - 0.1 && a.x + a.w > b.x + 0.1 && a.y < b.y + b.d - 0.1 && a.y + a.d > b.y + 0.1; }).map(t => t.name.toLowerCase()); };
const over = (P, r) => { const h = hits(P, r); return h.length ? ' It overlaps the ' + h.join(' and the ') + '; drag one of them.' : ''; };
export function doOps(P, ops) {
  const said = [], room = id => atticRooms(P).find(r => r.id === id);
  for (const o of ops) {
    const r = o.room && room(o.room), A = P.attic;
    if (o.op === 'set') { if (o.key === 'main') { A.main.w = o.w; A.main.d = o.d; said.push('The main attic is ' + feet(o.w) + ' by ' + feet(o.d) + ' now.'); } else if (o.key === 'pitch') { A.main.pitch = o.value; said.push('The roof pitch is ' + o.value + '/12 now.'); } else if (o.key === 'ends') { A.main.ends = o.value; said.push('The main roof has ' + o.value + ' ends now.'); } else { A[o.key] = o.value; said.push((o.key === 'knee' ? 'Knee walls are ' : 'The walls below are ') + feet(o.value) + ' now.'); } }
    else if (o.op === 'add') { const n = o.next && room(o.next), q = freeSpot(P, o.w, o.d, n) || freeSpot(P, o.d, o.w, n) || (n ? freeSpot(P, o.w, o.d) || freeSpot(P, o.d, o.w) : null), nm = KINDS[o.kind].n; if (!q) { said.push('There is no free space for a ' + nm.toLowerCase() + ' of ' + feet(o.w) + ' by ' + feet(o.d) + '. Make another room smaller first.'); continue; } const made = addAtticRoom(P, o.kind, q, o.name), nx = n && (() => { const a = roomRect(made), b = roomRect(n); return a.x < b.x + b.w + 0.1 && a.x + a.w > b.x - 0.1 && a.y < b.y + b.d + 0.1 && a.y + a.d > b.y - 0.1; })(); said.push(nm + ' added, ' + size(q) + (n ? nx ? ', next to the ' + n.name.toLowerCase() + '.' : '. There was no space beside the ' + n.name.toLowerCase() + ', so it is in the nearest free spot.' : '.')); }
    else if (!r) continue;
    else if (o.op === 'remove') { const L = atticLevel(P); L.rooms = L.rooms.filter(x => x !== r); said.push(r.name + ' taken out.'); }
    else if (o.op === 'size') { const q = roomRect(r), B = shape(A).box, w = o.w || q.w, d = o.d || q.d; let x = q.x, y = q.y; if (B) { if (x + w > B.x + B.w) x = Math.max(B.x, B.x + B.w - w); if (y + d > B.y + B.d) y = Math.max(B.y, B.y + B.d - d); } setRect(r, { x, y, w, d }); said.push(r.name + ' is ' + size({ w, d }) + ' now.' + over(P, r)); }
    else if (o.op === 'move') { const q = roomRect(r); setRect(r, { x: q.x + o.dx, y: q.y + o.dy, w: q.w, d: q.d }); said.push(r.name + ' moved.' + over(P, r)); }
    else if (o.op === 'name') { said.push(r.name + ' is called ' + o.name + ' now.'); r.name = o.name; }
    else if (o.op === 'door') { r.attic.doors = arr(r.attic.doors).concat({ side: o.side || '', type: o.type, w: null, at: null }).slice(0, 4); said.push(DOORS[o.type].n + ' added to the ' + r.name.toLowerCase() + '.'); }
    else if (o.op === 'fix') { r.attic.fix = { ...(r.attic.fix || {}) }; o.list.forEach(f => { r.attic.fix[f] = true; }); said.push(r.name + ': ' + o.list.join(', ') + '.'); }
  }
  return said.join(' ');
}
