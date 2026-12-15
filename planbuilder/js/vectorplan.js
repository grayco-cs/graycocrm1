// A floor plan from a sheet's vector drawing (pdfvector.js geometry + scale): walls are pairs of parallel lines a
// wall-thickness apart (and filled poché), openings are the gaps (a door when a swing arc is hung on a jamb, a
// window when glass lines run through the gap, otherwise a cased opening), rooms are the closed spaces, named from
// the text inside them. Also the column grid (bubbles + grid lines), columns, and what the other disciplines'
// sheets show (structural framing and footings, ducts and units, fixtures, lights and panels, site paving,
// sprinkler heads). Everything comes back in feet of the SHEET (x right, y down; sheet point × ftPerPt) with a
// confidence and the things it could not read, so nothing is guessed silently.
// Pure functions: the tests run them in Node; the page runs them in a worker.

import { cleanWalls, findRooms } from './planimport.js';
import { isDimText } from './planscale.js';

const hyp = Math.hypot;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------------------------------------------------------------- the drawing area (not the border / title block)
export function drawingArea(geom, W, H) {
  let x1 = W, y1 = H, x0 = 0, y0 = 0;
  geom.segs.forEach(s => {
    const vx = Math.abs(s.x1 - s.x2) < 0.5, hz = Math.abs(s.y1 - s.y2) < 0.5;
    if (vx && Math.abs(s.y2 - s.y1) > H * 0.8 && s.x1 > W * 0.7 && s.x1 < W * 0.97) x1 = Math.min(x1, s.x1);   // title block on the right
    if (hz && Math.abs(s.x2 - s.x1) > W * 0.8 && s.y1 > H * 0.75 && s.y1 < H * 0.97) y1 = Math.min(y1, s.y1);   // title strip at the bottom
  });
  const m = Math.min(W, H) * 0.03;
  return { x0: x0 + m, y0: y0 + m, x1: x1 - 2, y1: Math.min(y1, H - m) - 2 };
}
const inArea = (A, x, y) => x > A.x0 && x < A.x1 && y > A.y0 && y < A.y1;

// ---------------------------------------------------------------- parallel-line pairing
// lines: [{a:{x,y}, b:{x,y}, w, src}] in feet. Returns pieces [{a, b, t, ia, ib, s0, s1}] (centerlines) per pair.
export function pairLines(lines, tMin = 0.2, tMax = 1.5, minOverlap = 0.25) {
  const items = lines.map((l, i) => {
    const dx = l.b.x - l.a.x, dy = l.b.y - l.a.y, L = hyp(dx, dy);
    let u = { x: dx / L, y: dy / L }; if (u.x < -1e-9 || (Math.abs(u.x) < 1e-9 && u.y < 0)) u = { x: -u.x, y: -u.y };
    const n = { x: -u.y, y: u.x }, off = l.a.x * n.x + l.a.y * n.y, p0 = l.a.x * u.x + l.a.y * u.y, p1 = l.b.x * u.x + l.b.y * u.y;
    let ang = Math.atan2(u.y, u.x); if (ang < 0) ang += Math.PI; if (ang >= Math.PI - 1e-6) ang -= Math.PI;
    return { i, u, n, off, s0: Math.min(p0, p1), s1: Math.max(p0, p1), L, ang, w: l.w };
  }).filter(x => x.L > 0.05);
  const buckets = new Map();
  items.forEach(it => { const k = Math.round(it.ang / (Math.PI / 360)) % 360; [k, (k + 1) % 360, (k + 359) % 360].forEach((kk, j) => { if (!buckets.has(kk)) buckets.set(kk, { own: [], all: [] }); const B = buckets.get(kk); B.all.push(it); if (!j) B.own.push(it); }); });
  const pieces = [];
  buckets.forEach(B => {
    const all = B.all.slice().sort((a, b) => a.off - b.off);
    B.own.forEach(A => {
      let rem = [[A.s0, A.s1]];
      // lines on A's + side, nearest first
      for (let j = lowerBound(all, A.off + tMin - 1e-9); j < all.length && rem.length; j++) {
        const Bi = all[j]; if (Bi === A) continue;
        if (Math.abs(A.u.x * Bi.u.y - A.u.y * Bi.u.x) > 0.02) continue;
        const d = Bi.off - A.off; if (d > tMax) break;
        if (d < tMin) continue;
        // B's span in A's frame
        const q0 = Bi.s0 * (A.u.x * Bi.u.x + A.u.y * Bi.u.y), q1 = Bi.s1 * (A.u.x * Bi.u.x + A.u.y * Bi.u.y), b0 = Math.min(q0, q1), b1 = Math.max(q0, q1);
        const next = [];
        rem.forEach(([r0, r1]) => {
          const o0 = Math.max(r0, b0), o1 = Math.min(r1, b1);
          if (o1 - o0 >= minOverlap) {
            const off = A.off + d / 2;
            pieces.push({ a: { x: A.u.x * o0 + A.n.x * off, y: A.u.y * o0 + A.n.y * off }, b: { x: A.u.x * o1 + A.n.x * off, y: A.u.y * o1 + A.n.y * off }, t: d, ia: A.i, ib: Bi.i, u: A.u, n: A.n, off, s0: o0, s1: o1 });
            if (o0 > r0) next.push([r0, o0]); if (o1 < r1) next.push([o1, r1]);
          } else next.push([r0, r1]);
        });
        rem = next.filter(([a, b]) => b - a > 0.05);
      }
    });
  });
  return pieces;
}
function lowerBound(a, v) { let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m].off < v) lo = m + 1; else hi = m; } return lo; }

// ---------------------------------------------------------------- columns and the grid
/** Filled near-square shapes 0.4–3 ft: columns (sheet points). */
export function findColumns(geom, k, A) {
  const out = [];
  geom.fills.forEach(f => {
    const xs = f.pts.map(p => p[0]), ys = f.pts.map(p => p[1]), w = (Math.max(...xs) - Math.min(...xs)) * k, h = (Math.max(...ys) - Math.min(...ys)) * k;
    if (f.g > 0.6 || w < 0.4 || h < 0.4 || w > 3 || h > 3 || Math.max(w, h) / Math.min(w, h) > 1.6) return;
    const cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2;
    if (A && !inArea(A, cx, cy)) return;
    if (!out.some(c => hyp(c.x - cx, c.y - cy) < 2)) out.push({ x: cx, y: cy, w, h });
  });
  return out;
}
/**
 * Grid lines from bubbles: a circle with a short label (A, B, 1, 2, A.1) and a long line running from it.
 * Returns { xs: [{label, x}], ys: [{label, y}] } in sheet points (x for vertical lines, y for horizontal).
 */
export function findGrid(geom, texts) {
  const labels = texts.filter(t => /^([A-Z]{1,2}(\.\d)?|\d{1,2}(\.\d)?)$/.test(t.text) && !t.rot);
  const xs = [], ys = [], loose = [];
  geom.circles.forEach(c => {
    if (c.r < 5 || c.r > 40 || c.fill) return;
    const lab = labels.find(t => hyp((t.cx ?? t.x) - c.cx, (t.cy ?? t.y) - c.cy) < c.r * 0.8 && t.h > c.r * 0.35);
    if (!lab) return;
    // the long line that ends at the bubble
    let best = null, bl = 0;
    const hasDashed = geom.segs.some(s => s.d && Math.min(Math.hypot(s.x1 - c.cx, s.y1 - c.cy), Math.hypot(s.x2 - c.cx, s.y2 - c.cy)) < c.r * 1.6);
    geom.segs.forEach(s => {
      if (hasDashed && !s.d) return;   // grid lines are center lines (dash-dot); a dimension line can end at a bubble too
      const L = hyp(s.x2 - s.x1, s.y2 - s.y1); if (L < c.r * 6) return;
      const e = Math.min(hyp(s.x1 - c.cx, s.y1 - c.cy), hyp(s.x2 - c.cx, s.y2 - c.cy));
      if (e > c.r * 1.6) return;
      // it must point at the bubble's center
      const dx = (s.x2 - s.x1) / L, dy = (s.y2 - s.y1) / L, off = Math.abs((c.cx - s.x1) * -dy + (c.cy - s.y1) * dx);
      if (off > c.r * 0.3) return;
      if (L > bl) { bl = L; best = s; }
    });
    if (!best) best = dashedGridLine(geom, c);   // + AUTOTAKEOFF: a center line drawn as many short dashes (not a dash pattern)
    if (!best) { if (!loose.some(g => g.label === lab.text)) loose.push({ label: lab.text, cx: c.cx, cy: c.cy }); return; }   // a bubble alone (screened grid lines)
    const vert = Math.abs(best.x2 - best.x1) < Math.abs(best.y2 - best.y1);
    if (vert) { if (!xs.some(g => g.label === lab.text)) xs.push({ label: lab.text, x: (best.x1 + best.x2) / 2 }); }
    else if (!ys.some(g => g.label === lab.text)) ys.push({ label: lab.text, y: (best.y1 + best.y2) / 2 });
  });
  // + AUTOTAKEOFF: no bubble circles at all (drawn as a font / a block): grid labels in a row (numbers sharing a y, letters
  // sharing an x, three or more, as big as the grid labels) are bubbles too
  if (xs.length + ys.length + loose.length < 3) {
    const big = labels.filter(t => (t.h || 0) >= 14);
    const rowOf = (list, key) => { const g = new Map(); list.forEach(t => { const v = Math.round((key === 'y' ? (t.cy ?? t.y) : (t.cx ?? t.x)) / 4); const k2 = [v - 1, v, v + 1].find(q => g.has(q)) ?? v; (g.get(k2) || g.set(k2, []).get(k2)).push(t); }); return [...g.values()].filter(a => a.length >= 3); };
    rowOf(big.filter(t => /^\d/.test(t.text)), 'y').forEach(row => row.forEach(t => { const lab = t.text.replace(/^0(?=\d)/, ''); if (!loose.some(g => g.label === lab)) loose.push({ label: lab, cx: t.cx ?? (t.x + (t.w || 0) / 2), cy: t.cy ?? t.y }); }));
    rowOf(big.filter(t => /^[A-Z]/.test(t.text)), 'x').forEach(col => col.forEach(t => { if (!loose.some(g => g.label === t.text)) loose.push({ label: t.text, cx: t.cx ?? t.x, cy: t.cy ?? t.y }); }));
  }
  xs.sort((a, b) => a.x - b.x); ys.sort((a, b) => a.y - b.y);
  return { xs, ys, loose: loose.filter(g => !xs.some(x => x.label === g.label) && !ys.some(y => y.label === g.label)) };
}

// + AUTOTAKEOFF: grid lines drawn as dash-dot pieces of plain line (each dash its own segment, on a real CD set): the pieces
// collinear with the bubble's center, on one side of it, spanning at least ten bubble radii → one line through the center
function dashedGridLine(geom, c) {
  let best = null;
  for (const vert of [true, false]) {
    const on = geom.segs.filter(s => vert ? Math.abs(s.x1 - c.cx) < 1.2 && Math.abs(s.x2 - c.cx) < 1.2 : Math.abs(s.y1 - c.cy) < 1.2 && Math.abs(s.y2 - c.cy) < 1.2);
    for (const dir of [1, -1]) {
      const side = on.map(s => vert ? [s.y1 - c.cy, s.y2 - c.cy] : [s.x1 - c.cx, s.x2 - c.cx]).map(([a, b]) => [a * dir, b * dir]).filter(([a, b]) => Math.min(a, b) > c.r * 0.8).map(([a, b]) => [Math.min(a, b), Math.max(a, b)]).sort((p, q) => p[0] - q[0]);
      if (side.length < 4 || side[0][0] > c.r * 4) continue;
      // walk outward while the gaps stay short (a dash-dot rhythm), the extent is the line
      let end = side[0][1], n = 1; for (let i = 1; i < side.length; i++) { if (side[i][0] - end > c.r * 2) break; end = Math.max(end, side[i][1]); n++; }
      if (n < 4 || end < c.r * 10) continue;
      if (!best || end > best.len) best = { len: end, x1: c.cx, y1: c.cy, x2: vert ? c.cx : c.cx + dir * end, y2: vert ? c.cy + dir * end : c.cy };
    }
  }
  return best;
}

// ---------------------------------------------------------------- the floor plan
/**
 * geom: geometryFromOps(...); texts: textRuns(...); k: feet per sheet point; W, H: sheet size (points).
 * Returns { walls, openings, rooms, outside, columns, grid, confidence, unsure: [...], stats } — walls / rooms in sheet feet.
 */
export function readFloorPlan(geom, texts, k, W, H, opts = {}) {
  const A = opts.area || drawingArea(geom, W, H);
  const F = (x, y) => ({ x: x * k, y: y * k });
  const unsure = [];
  // candidate lines: solid, inside the drawing area, not grid / dimension lines
  const cols = findColumns(geom, k, A);
  const lines = [];
  geom.segs.forEach((s, i) => {
    if (s.d || s.curve) return;
    if (!inArea(A, s.x1, s.y1) || !inArea(A, s.x2, s.y2)) return;
    if (s.g > 0.7) return;
    const L = hyp(s.x2 - s.x1, s.y2 - s.y1) * k; if (L < 0.2) return;
    lines.push({ a: F(s.x1, s.y1), b: F(s.x2, s.y2), w: s.w, src: 's', i });
  });
  // poché: filled wall shapes count as faces (columns are left out)
  geom.fills.forEach(f => {
    if (f.g > 0.9) return;
    const xs = f.pts.map(p => p[0]), ys = f.pts.map(p => p[1]);
    if (!inArea(A, Math.min(...xs), Math.min(...ys)) || !inArea(A, Math.max(...xs), Math.max(...ys))) return;
    const cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2;
    if (cols.some(c => hyp(c.x - cx, c.y - cy) < 1)) return;
    for (let j = 0; j < f.pts.length; j++) { const p = f.pts[j], q = f.pts[(j + 1) % f.pts.length]; if (hyp(q[0] - p[0], q[1] - p[1]) * k > 0.15) lines.push({ a: F(p[0], p[1]), b: F(q[0], q[1]), w: 99, src: 'f' }); }
  });
  // line weights: walls are the heavy lines that pair up
  const rawPairs = pairLines(lines, 0.17, 1.5, 0.25);
  const paired = new Float64Array(lines.length);
  rawPairs.forEach(p => { const l = p.s1 - p.s0; paired[p.ia] += l; paired[p.ib] += l; });
  const cls = new Map();
  lines.forEach((l, i) => { if (l.src === 'f') return; const key = Math.round(l.w * 20) / 20, L = hyp(l.b.x - l.a.x, l.b.y - l.a.y), c = cls.get(key) || { w: key, len: 0, pair: 0 }; c.len += L; c.pair += Math.min(L, paired[i]); cls.set(key, c); });
  const classes = [...cls.values()].sort((a, b) => b.w - a.w);
  const good = classes.filter(c => c.len >= 10 && c.pair / c.len >= 0.45);
  let wTop = good.length ? good[0].w : (classes[0] ? classes[0].w : 0);
  // + AUTOTAKEOFF: a few heavy lines that pair (a match line, a cut-section mark, a heavy outline) are not the wall weight when a
  // lighter class pairs up five times as much: the walls are the class that pairs most (found on a commercial CD set)
  let byPairs = false;
  /* + PBSWEEP: a heavy class that is a sliver of the drawing (a few cut / match lines) is not the top; and the top class is
     weighed with its neighbours (walls drawn 0.7 + 0.5 for faces / sheathing) — else hatch / furniture at the thinnest weight,
     which pairs a lot, was taken for the walls and the real walls were lost */
  const goodLen = good.reduce((a, c) => a + c.len, 0), solid = good.filter(c => c.len >= goodLen * 0.03);
  if (solid.length && solid[0] !== good[0]) wTop = solid[0].w;
  if (solid.length > 1) { const most = solid.slice().sort((a, b) => b.pair - a.pair)[0], grp = solid.filter(c => Math.abs(c.w - wTop) <= wTop * 0.35).reduce((a, c) => a + c.pair, 0); if (most.w !== wTop && grp < most.pair * 0.25) { wTop = most.w; byPairs = true; } }
  // (then only the weights next to it: the heavier callout / match lines and the lighter tag boxes stay out)
  const wallW = new Set(classes.filter(c => (byPairs ? Math.abs(c.w - wTop) <= wTop * 0.35 : c.w >= wTop * 0.6) && (c.pair / Math.max(c.len, 1e-9) >= 0.3 || c.w === wTop)).map(c => c.w));
  const uniform = classes.length <= 1 || classes.every(c => wallW.has(c.w));
  const isWallLine = l => l.src === 'f' || wallW.has(Math.round(l.w * 20) / 20);
  const wl = lines.map((l, i) => ({ ...l, j: i })).filter(isWallLine);
  const thin = lines.filter(l => !isWallLine(l));
  let pieces = pairLines(wl, 0.17, 1.5, 0.25).map(p => ({ ...p, ia: wl[p.ia].j, ib: wl[p.ib].j }));
  // window glass lines drawn as heavy as walls: three or more lines evenly spaced → a window, not a wall
  const windowSpans = [];
  {
    const byLine = new Map(); pieces.forEach(p => { [p.ia, p.ib].forEach(i => { (byLine.get(i) || byLine.set(i, []).get(i)).push(p); }); });
    const drop = new Set();
    pieces.forEach(p => {
      const third = [...(byLine.get(p.ia) || []), ...(byLine.get(p.ib) || [])].find(q => q !== p && (q.ia === p.ib || q.ib === p.ia) && Math.abs(q.t - p.t) < p.t * 0.25 && Math.min(q.s1, p.s1) - Math.max(q.s0, p.s0) > (p.s1 - p.s0) * 0.6);
      if (third) drop.add(p);
    });
    pieces = pieces.filter(p => { if (drop.has(p)) { windowSpans.push(p); return false; } return true; });
    const glassLines = new Set(windowSpans.flatMap(p => [p.ia, p.ib]));
    pieces = pieces.filter(p => !glassLines.has(p.ia) && !glassLines.has(p.ib));   // a glass line pairs with nothing else
  }
  // walls of a plan come in a few thicknesses: a pair at an odd spacing (a counter, a tub, a bed against a wall) is not a wall
  {
    const tw = new Map(); pieces.forEach(p => { const k = Math.round(p.t * 24); tw.set(k, (tw.get(k) || 0) + (p.s1 - p.s0)); });
    const near = k => [k - 1, k, k + 1].reduce((a, j) => a + (tw.get(j) || 0), 0), top = Math.max(0, ...[...tw.keys()].map(near));
    // a face belongs to one wall: a line paired on BOTH sides over the same stretch keeps the pair of the commoner thickness
    const lower = new Map(), upper = new Map();
    pieces.forEach(p => { (lower.get(p.ia) || lower.set(p.ia, []).get(p.ia)).push(p); (upper.get(p.ib) || upper.set(p.ib, []).get(p.ib)).push(p); });
    const lose = new Set();
    pieces.forEach(p => (upper.get(p.ia) || []).forEach(q => {
      if (Math.min(p.s1, q.s1) - Math.max(p.s0, q.s0) < 0.25) return;
      const wp = near(Math.round(p.t * 24)), wq = near(Math.round(q.t * 24));
      lose.add(wp < wq ? p : q);
    }));
    pieces = pieces.filter(p => !lose.has(p));
    pieces = pieces.filter(p => near(Math.round(p.t * 24)) >= top * 0.1 || p.src === 'f');
  }
  // merge collinear pieces across small breaks (a wall meeting this one's face), then clean up
  const segs = pieces.filter(p => p.s1 - p.s0 >= 0.2).map(p => ({ a: p.a, b: p.b, t: p.t }));
  // a gap with glass lines through it is a window
  const glass = thin.concat(windowSpans.map(p => ({ a: p.a, b: p.b })));
  const gapInk = (a, b, t) => {
    const L = hyp(b.x - a.x, b.y - a.y); if (L < 0.5) return 0;
    const u = { x: (b.x - a.x) / L, y: (b.y - a.y) / L };
    let c = 0;
    glass.forEach(s => {
      const sl = hyp(s.b.x - s.a.x, s.b.y - s.a.y); if (sl < L * 0.45) return;
      if (Math.abs(((s.b.x - s.a.x) / sl) * u.y - ((s.b.y - s.a.y) / sl) * u.x) > 0.05) return;
      const m = { x: (s.a.x + s.b.x) / 2, y: (s.a.y + s.b.y) / 2 }, along = (m.x - a.x) * u.x + (m.y - a.y) * u.y, across = Math.abs((m.x - a.x) * -u.y + (m.y - a.y) * u.x);
      if (along > 0 && along < L && across < t / 2 + 0.08) c++;
    });
    return c >= 2 ? 1 : c === 1 ? 0.5 : 0;
  };
  const merged = mergeSmallBreaks(segs, 1.4);
  const cw = cleanWalls(merged, { gapInk, windowInk: 0.75, maxOpening: 24 });
  // drop walls that stand alone (furniture, a column drawn as two lines, title block leftovers)
  let walls = cw.walls, openings = cw.openings;
  const keep = keepConnected(walls);
  const remap = new Map(); const kept = [];
  walls.forEach((w, i) => { if (keep[i] && hyp(w.b.x - w.a.x, w.b.y - w.a.y) >= Math.max(0.6, w.t * 1.2)) { remap.set(i, kept.length); kept.push(w); } });
  openings = openings.filter(o => remap.has(o.wall)).map(o => ({ ...o, wall: remap.get(o.wall) }));
  walls = kept;
  // doors: a swing arc hung on a jamb of the gap
  const pa = polyArcs(geom.segs, 1.2 / k, 4.4 / k);   /* swings flattened into polylines */
  const arcs = geom.arcs.concat(pa).filter(a => inArea(A, a.cx, a.cy)).map(a => ({ c: F(a.cx, a.cy), r: a.r * k, e1: F(a.x1, a.y1), e2: F(a.x2, a.y2), sweep: Math.abs(a.a1 - a.a0) }));
  openings.forEach(o => {
    const w = walls[o.wall], L = hyp(w.b.x - w.a.x, w.b.y - w.a.y), u = { x: (w.b.x - w.a.x) / L, y: (w.b.y - w.a.y) / L }, n = { x: -u.y, y: u.x };
    const j0 = o.c - o.width / 2, j1 = o.c + o.width / 2;
    const hits = arcs.filter(a => {
      if (a.sweep < 1.2 || a.sweep > 1.9) return false;
      const s = (a.c.x - w.a.x) * u.x + (a.c.y - w.a.y) * u.y, off = (a.c.x - w.a.x) * n.x + (a.c.y - w.a.y) * n.y;
      if (Math.abs(off) > w.t / 2 + 0.35) return false;
      const atJamb = Math.min(Math.abs(s - j0), Math.abs(s - j1)) < 0.6;   // the gap is often drawn to the frame, the leaf hangs inside it
      return atJamb && ((a.r <= o.width + 0.3 && a.r >= o.width - 0.75) || (a.r <= o.width / 2 + 0.3 && a.r >= o.width / 2 - 0.5));
    });
    if (o.ink >= 0.75 && !hits.length) { o.type = 'window'; o.conf = 0.95; return; }
    if (hits.length) {
      const a = hits[0], s = (a.c.x - w.a.x) * u.x + (a.c.y - w.a.y) * u.y;
      // which side it swings to: the arc's far end off the wall line
      const far = [a.e1, a.e2].map(e => (e.x - w.a.x) * n.x + (e.y - w.a.y) * n.y).sort((x, y) => Math.abs(y) - Math.abs(x))[0];
      hits.forEach(h => { h.used = true; });
      Object.assign(o, { type: 'door', hinge: Math.abs(s - j0) < Math.abs(s - j1) ? 'left' : 'right', flip: far < 0, swing: true, pair: hits.length >= 2 || a.r < o.width * 0.7, conf: 0.95 });
      return;
    }
    // no swing and no glass: a cased opening — but say so (it might be a pocket / bifold / sliding door)
    Object.assign(o, { type: 'door', cased: true, conf: o.ink >= 0.5 ? 0.4 : 0.6 });
  });
  // a swing hung on a wall with no gap drawn (the wall lines run through the door): the swing makes the door
  swingDoors(walls, openings, arcs.filter(a => !a.used));
  // rooms and their names
  const fr = findRooms(walls, { minArea: 12, bridge: true, arcs });   /* + AUTOTAKEOFF round 4: small gaps and door gaps closed */
  const T = texts.filter(t => inArea(A, t.cx ?? t.x, t.cy ?? t.y)).map(t => ({ ...t, fx: (t.cx ?? t.x) * k, fy: (t.cy ?? t.y) * k }));
  nameRoomsFromText(fr.rooms, T);
  // confidence and what could not be read
  const wallLen = walls.reduce((s, w) => s + hyp(w.b.x - w.a.x, w.b.y - w.a.y), 0);
  const pairedLen = pieces.reduce((s, p) => s + (p.s1 - p.s0), 0);
  walls.forEach(w => { const L = hyp(w.b.x - w.a.x, w.b.y - w.a.y); w.conf = L < 1.2 ? 0.5 : 0.9; });
  fr.rooms.forEach(r => { if (!r.named) unsure.push({ kind: 'roomName', room: r, why: 'No room name is printed inside this space.' }); });
  openings.forEach(o => { if (o.cased) unsure.push({ kind: 'opening', opening: o, why: o.ink >= 0.5 ? 'One line runs through this gap: a window, or a cased opening?' : 'No door swing or window glass is drawn in this gap: a cased opening, or a pocket / sliding / bifold door?' }); });
  walls.forEach(w => { if (w.conf < 0.7) unsure.push({ kind: 'wall', wall: w, why: 'A short wall piece: check it is a wall.' }); });
  const named = fr.rooms.filter(r => r.named).length;
  const confidence = walls.length ? clamp(0.35 + 0.35 * Math.min(1, pairedLen / Math.max(wallLen, 1)) + 0.3 * (fr.rooms.length ? named / fr.rooms.length : 0), 0, 1) : 0;
  return { walls, openings, rooms: fr.rooms, outside: fr.outside, doorBridges: (fr.bridges || []).filter(b => b.why === 'door').map(b => ({ a: b.a, b: b.b })), columns: cols.map(c => ({ ...F(c.x, c.y), w: c.w, h: c.h })), confidence, unsure, stats: { lines: lines.length, wallLines: wl.length, uniform, wallWeight: wTop, pieces: pieces.length, bridged: (fr.bridges || []).length, doorBridges: (fr.bridges || []).filter(b => b.why === 'door').length }, area: A };
}

/** Door swings that matched no gap: a quarter arc whose centre (the hinge) is on a wall line and whose closed-leaf end lies
 *  along that wall → a door opening of the leaf's width (pairs merge). Plan feet. Exported for tests. */
export function swingDoors(walls, openings, arcs) {
  const add = [];
  for (const a of arcs) {
    if (a.sweep < 1.2 || a.sweep > 1.9 || a.r < 1.9 || a.r > 4.2) continue;
    let best = null;
    walls.forEach((w, wi) => {
      const L = hyp(w.b.x - w.a.x, w.b.y - w.a.y); if (L < a.r * 0.9) return;
      const u = { x: (w.b.x - w.a.x) / L, y: (w.b.y - w.a.y) / L }, n = { x: -u.y, y: u.x }, P = q => [(q.x - w.a.x) * u.x + (q.y - w.a.y) * u.y, (q.x - w.a.x) * n.x + (q.y - w.a.y) * n.y];
      const [s, off] = P(a.c); if (Math.abs(off) > w.t / 2 + 0.35 || s < -0.3 || s > L + 0.3) return;
      const E = [P(a.e1), P(a.e2)], ci = E.findIndex(e => Math.abs(e[1]) <= w.t / 2 + 0.45 && Math.abs(Math.abs(e[0] - s) - a.r) < 0.35); if (ci < 0) return;
      const far = E[1 - ci]; if (Math.abs(far[1]) < a.r * 0.7) return;
      const sc = Math.abs(off); if (!best || sc < best.sc) best = { sc, wi, s, se: E[ci][0], far: far[1], L };
    });
    if (!best) continue;
    const lo = Math.max(0, Math.min(best.s, best.se)), hi = Math.min(best.L, Math.max(best.s, best.se)), c = (lo + hi) / 2, width = hi - lo;
    if (width < 1.6) continue;
    if (openings.concat(add).some(o => o.wall === best.wi && Math.abs(o.c - c) < (o.width + width) / 2 - 0.1)) continue;   // a gap / door already there
    const m = add.find(o => o.wall === best.wi && !o.pair && Math.abs(Math.abs(o.c - c) - (o.width + width) / 2) < 0.35 && o.hinge !== (best.s < best.se ? 'left' : 'right'));   // the other leaf of a pair
    if (m) { const l2 = Math.min(m.c - m.width / 2, lo), h2 = Math.max(m.c + m.width / 2, hi); m.c = (l2 + h2) / 2; m.width = h2 - l2; m.pair = true; continue; }
    add.push({ wall: best.wi, c, width, ink: 0, type: 'door', hinge: best.s < best.se ? 'left' : 'right', flip: best.far < 0, swing: true, pair: false, conf: 0.85, fromSwing: true });
  }
  openings.push(...add);
  return add.length;
}

/** Collinear pieces with breaks shorter than gap (a T-junction cut in one face) become one. */
/**
 * Door swings drawn as POLYLINES (CAD exports that flatten arcs into short straight pieces): chains of short connected
 * segments whose points sit on one circle → arcs { cx, cy, r, a0, a1, x1, y1, x2, y2, w, poly: true } (sheet points).
 * rMin / rMax: the radius range in sheet points (a door leaf); only quarter-ish sweeps (60°–110°) count.
 */
export function polyArcs(segs, rMin, rMax) {
  const maxL = rMax * 0.45, key = (x, y) => Math.round(x * 4) + ',' + Math.round(y * 4), nodes = new Map(), S = [];
  for (const q of segs) { const L = hyp(q.x2 - q.x1, q.y2 - q.y1); if (L < 0.05 || L > maxL) continue; const i = S.length; S.push(q);
    for (const kk of [key(q.x1, q.y1), key(q.x2, q.y2)]) { let n = nodes.get(kk); if (!n) nodes.set(kk, n = []); if (n.length < 4) n.push(i); } }
  const used = new Uint8Array(S.length), out = [];
  const other = (i, kk) => { const q = S[i]; return key(q.x1, q.y1) === kk ? [q.x2, q.y2] : [q.x1, q.y1]; };
  for (let i0 = 0; i0 < S.length; i0++) {
    if (used[i0]) continue; used[i0] = 1;
    const q0 = S[i0]; let pts = [[q0.x1, q0.y1], [q0.x2, q0.y2]];
    for (const dir of [1, 0]) {   // grow both ways through nodes with exactly two short pieces
      for (let guard = 0; guard < 400; guard++) {
        const end = dir ? pts[pts.length - 1] : pts[0], kk = key(end[0], end[1]), n = nodes.get(kk);
        if (!n || n.length !== 2) break; const j = n.find(x => !used[x]); if (j == null) break; used[j] = 1;
        const p = other(j, kk); if (dir) pts.push(p); else pts.unshift(p);
      }
    }
    if (pts.length < 5) continue;
    const a = pts[0], b = pts[pts.length >> 1], c = pts[pts.length - 1];
    const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1])); if (Math.abs(d) < 1e-6) continue;
    const A2 = a[0] * a[0] + a[1] * a[1], B2 = b[0] * b[0] + b[1] * b[1], C2 = c[0] * c[0] + c[1] * c[1];
    const cx = (A2 * (b[1] - c[1]) + B2 * (c[1] - a[1]) + C2 * (a[1] - b[1])) / d, cy = (A2 * (c[0] - b[0]) + B2 * (a[0] - c[0]) + C2 * (b[0] - a[0])) / d, r = hyp(a[0] - cx, a[1] - cy);
    if (!(r >= rMin && r <= rMax)) continue;
    if (pts.some(p => Math.abs(hyp(p[0] - cx, p[1] - cy) - r) > r * 0.06)) continue;
    let sweep = 0; for (let i = 1; i < pts.length; i++) { let da = Math.atan2(pts[i][1] - cy, pts[i][0] - cx) - Math.atan2(pts[i - 1][1] - cy, pts[i - 1][0] - cx); while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI; sweep += da; }
    if (Math.abs(sweep) < 1.05 || Math.abs(sweep) > 1.92) continue;
    const a0 = Math.atan2(a[1] - cy, a[0] - cx);
    out.push({ cx, cy, r, a0, a1: a0 + sweep, x1: a[0], y1: a[1], x2: c[0], y2: c[1], w: q0.w, poly: true });
  }
  return out;
}

export function mergeSmallBreaks(segs, gap) {
  const groups = [];
  segs.forEach(s => {
    const L = hyp(s.b.x - s.a.x, s.b.y - s.a.y); if (L < 0.05) return;
    let u = { x: (s.b.x - s.a.x) / L, y: (s.b.y - s.a.y) / L }; if (u.x < -1e-9 || (Math.abs(u.x) < 1e-9 && u.y < 0)) u = { x: -u.x, y: -u.y };
    const n = { x: -u.y, y: u.x }, off = s.a.x * n.x + s.a.y * n.y, p0 = s.a.x * u.x + s.a.y * u.y, p1 = s.b.x * u.x + s.b.y * u.y;
    let g = groups.find(G => Math.abs(G.u.x * u.y - G.u.y * u.x) < 0.02 && Math.abs(G.off - off) < Math.max(0.12, Math.min(G.t, s.t) * 0.35));
    if (!g) { g = { u, n, off, t: s.t, iv: [] }; groups.push(g); }
    g.iv.push([Math.min(p0, p1), Math.max(p0, p1), s.t]);
  });
  const out = [];
  groups.forEach(G => {
    G.iv.sort((a, b) => a[0] - b[0]);
    // thickness: the length-weighted most common
    const tw = new Map(); G.iv.forEach(([a, b, t]) => { const k = Math.round(t * 48) / 48; tw.set(k, (tw.get(k) || 0) + b - a); });
    const t = [...tw.entries()].sort((a, b) => b[1] - a[1])[0][0];
    let cur = null;
    G.iv.forEach(([a, b]) => { if (cur && a - cur[1] < gap) cur[1] = Math.max(cur[1], b); else { cur = [a, b]; out.push({ G, cur, t }); } });
  });
  return out.map(({ G, cur, t }) => ({ a: { x: G.u.x * cur[0] + G.n.x * G.off, y: G.u.y * cur[0] + G.n.y * G.off }, b: { x: G.u.x * cur[1] + G.n.x * G.off, y: G.u.y * cur[1] + G.n.y * G.off }, t }));
}
// walls in groups that touch; keep the groups with real length
function keepConnected(walls) {
  const n = walls.length, par = [...Array(n).keys()], f = i => par[i] === i ? i : (par[i] = f(par[i]));
  const near = (p, w) => { const L = hyp(w.b.x - w.a.x, w.b.y - w.a.y) || 1e-9, u = { x: (w.b.x - w.a.x) / L, y: (w.b.y - w.a.y) / L }, s = (p.x - w.a.x) * u.x + (p.y - w.a.y) * u.y, e = Math.abs((p.x - w.a.x) * -u.y + (p.y - w.a.y) * u.x); return s > -0.8 && s < L + 0.8 && e < (w.t || 0.4) / 2 + 0.6; };
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (near(walls[i].a, walls[j]) || near(walls[i].b, walls[j]) || near(walls[j].a, walls[i]) || near(walls[j].b, walls[i])) par[f(i)] = f(j);
  const len = new Map(); walls.forEach((w, i) => { const r = f(i); len.set(r, (len.get(r) || 0) + hyp(w.b.x - w.a.x, w.b.y - w.a.y)); });
  const big = Math.max(0, ...len.values());
  return walls.map((w, i) => { const l = len.get(f(i)); return l >= Math.max(12, big * 0.15); });
}

const DIMLIKE = /^[\d\s'"\-x×/.,]+$|^\d+\s*(sf|sq\.?\s*ft\.?)$/i;
const TAGLIKE = /^(?:[A-Z]{1,3}-?\d{1,3}[A-Z]?|\d{1,4}[A-Z]?|[A-Z])$/;
const ROOMWORD = /bed|bath|kitchen|living|dining|family|great|office|closet|\bclo\b|w\.?i\.?c|laundry|util|garage|foyer|entry|hall|pantry|mud|den|study|master|primary|suite|porch|patio|deck|lobby|conference|break|storage|stor|mech|elec|restroom|toilet|\bmen\b|women|reception|open|work|shop|bonus|media|game|gym|nook|loft|room|\brm\b|\bwc\b|powder|vestibule|corridor|kitch|tenant|retail|sales|training|copy|server|janitor|jan\b|stair|elev|exam|waiting|lounge|vault|kitchenette/i;
const NOTWORD = /\b(AFF|A\.F\.F|CLG|SCALE|PLAN|SEE|TYP|NOTE|ELEV|SECTION|DETAIL|DEMISING|WALL|ABOVE|BELOW|DN|UP|EQ|RTU|SD-|SF\d|W\d)\b/i;
/** Room names from the text inside each room: the biggest wordy text; the room number (101) beside it.
 *  + ROUND 5: a name printed on two lines (PRIMARY / BEDROOM) is one name; a unit tag (UNIT + 2825-3) names the room it sits in;
 *  notes that are not names (CLEAR, LINE OF, ALIGN, REF., EXISTING …) are skipped; a room with no label is named by its size /
 *  shape only as a guess the review confirms (nameGuess) — "Room" is left only when even that is unclear. */
const NOT_NAME = /^(clear|align|line of|ref\.?|refrig\.?|existing|balcony|above|below|typ\.?|unit|bay window.*|eq\.?|dn|up|open to below|ds w\/.*|splash.*|block.*|dw|d\.w\.|fridge|range|oven|w\/d|washer|dryer|pair\b.*|\(.*|.*\)|\d+\s*sf|.*h\.\s*h\.?|.*\bohd|slider|shelves|gate|sim\.?|cedar post|hose bib|slope|to drain|railing|.*lockers?|\d+\s*(x|")\s*\d*.*|wood\/?\s*metal.*|full depth|height|window sill)$/i;   // + PBSWEEP: appliances, finishes "(LVT)", tags and notes are not room names
const UNIT_NO = /^\d{2,5}-\d{1,3}[A-Z]?$/;
export function nameRoomsFromText(rooms, texts) {
  const inPoly = (x, y, pts) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const a = pts[i], b = pts[j]; if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) c = !c; } return c; };
  const area = pts => Math.abs(pts.reduce((a, p, i) => { const q = pts[(i + 1) % pts.length]; return a + p.x * q.y - q.x * p.y; }, 0) / 2);
  const ok = t => (/[A-Z]{2,}/i.test(t.text) || ROOMWORD.test(t.text)) && !DIMLIKE.test(t.text) && !isDimText(t.text) && !NOTWORD.test(t.text) && t.text.length <= 32 && !/^[A-Z]{1,3}[-.]?\d/i.test(t.text) && !NOT_NAME.test(String(t.text).trim());
  // a two-line name: a word straight under another (same centre, one line down, same rotation) is joined to it
  const joinLines = L => {
    const used = new Set(), out = [];
    L.slice().sort((a, b) => (a.rot ? a.fx - b.fx : a.fy - b.fy)).forEach(a => {
      if (used.has(a)) return; let cur = a, text = a.text; used.add(a);
      for (;;) { const nx = L.find(b => !used.has(b) && (b.rot || 0) === (cur.rot || 0) && (cur.rot ? Math.abs(b.fy - cur.fy) < 2.5 && b.fx > cur.fx && b.fx - cur.fx < 1.8 : Math.abs(b.fx - cur.fx) < 2.5 && b.fy > cur.fy && b.fy - cur.fy < 1.8)); if (!nx) break; used.add(nx); text += ' ' + nx.text; cur = nx; }
      out.push(Object.assign({}, a, { text }));
    });
    return out;
  };
  const unitTags = [];
  texts.forEach(t => { if (/^unit$/i.test(String(t.text).trim())) { const n = texts.filter(u => UNIT_NO.test(String(u.text).trim()) && Math.abs(u.fx - t.fx) < 3 && u.fy > t.fy - 0.3 && u.fy - t.fy < 3).sort((a, b) => a.fy - b.fy)[0]; if (n) unitTags.push({ no: String(n.text).trim(), fx: t.fx, fy: t.fy }); } });
  rooms.forEach(r => {
    const inside = texts.filter(t => inPoly(t.fx, t.fy, r.points));
    const words = joinLines(inside.filter(ok));
    words.sort((a, b) => (ROOMWORD.test(b.text) - ROOMWORD.test(a.text)) || b.h - a.h);
    const pick = words[0];
    const no = inside.filter(t => /^\d{2,4}[A-Z]?$/.test(t.text) && !/^[1-9][0-9][3-8][068]$/.test(t.text)).sort((a, b) => (pick ? hyp(a.fx - pick.fx, a.fy - pick.fy) - hyp(b.fx - pick.fx, b.fy - pick.fy) : 0))[0];
    if (pick && (!no || hyp(no.fx - pick.fx, no.fy - pick.fy) < 6)) r.no = no ? no.text : '';
    else if (no) r.no = no.text;
    const unit = unitTags.find(u => inPoly(u.fx, u.fy, r.points));
    if (unit) { r.unit = unit.no; r.unitAt = { x: unit.fx, y: unit.fy }; }
    if (pick) { r.name = titleCase(pick.text); r.named = true; r.labelAt = { x: pick.fx, y: pick.fy }; }
    else if (unit) { r.name = 'Unit ' + unit.no; r.named = true; r.nameSrc = 'unit tag'; }
    else {
      const A = area(r.points), xs = r.points.map(p => p.x), ys = r.points.map(p => p.y), w = Math.max(...xs) - Math.min(...xs), d = Math.max(...ys) - Math.min(...ys), lo = Math.min(w, d), hi = Math.max(w, d);
      const guess = A <= 30 ? 'Closet' : lo <= 5 && hi / Math.max(lo, 0.1) >= 3 ? 'Hall' : A <= 60 ? 'Small room' : '';
      if (guess && !r.no) { r.name = guess; r.named = false; r.nameGuess = 'by ' + (guess === 'Hall' ? 'shape' : 'size') + ' — no label on the plan'; }
      else { r.name = r.no ? 'Room ' + r.no : 'Room'; r.named = false; }
    }
  });
  return rooms;
}
export const titleCase = s => String(s).replace(/\s+/g, ' ').trim().toLowerCase().replace(/(^|[\s(/-])([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/\bW\.i\.c\.?/i, 'Walk-in Closet').replace(/\bWic\b/, 'Walk-in Closet').replace(/\b(Ii|Iii|Iv)\b/g, m => m.toUpperCase());

// ---------------------------------------------------------------- the other disciplines
const textCount = (texts, re) => { const seen = new Map(); texts.forEach(t => { const m = t.text.toUpperCase().match(re); if (m) seen.set(m[0] + '@' + Math.round(t.x) + ',' + Math.round(t.y), { tag: m[0].replace(/\s+/g, ''), x: t.cx ?? t.x, y: t.cy ?? t.y }); }); return [...seen.values()]; };
// solid black (not screened) lines: the discipline's own drawing over a greyed architectural background
const own = (geom, A) => geom.segs.filter(s => s.g < 0.3 && inArea(A, s.x1, s.y1) && inArea(A, s.x2, s.y2));

/**
 * What a non-architectural sheet shows, in sheet points (aligned later): kind = 'S' | 'M' | 'P' | 'E' | 'FP' | 'C' | 'L'.
 * Returns items the layer keeps + counts for the estimate.
 */
export function readDisciplineSheet(disc, sheetKind, geom, texts, k, W, H) {
  const A = drawingArea(geom, W, H), out = { disc, kind: sheetKind, items: [], counts: {}, notes: [] };
  const T = texts.filter(t => inArea(A, t.cx ?? t.x, t.cy ?? t.y));
  const L = own(geom, A);
  if (disc === 'S') {
    const cols = findColumns(geom, k, A);
    cols.forEach(c => out.items.push({ type: 'column', x: c.x, y: c.y, w: c.w, h: c.h }));
    // beams: heavy solid lines with a W-shape label next to them
    const wTags = T.filter(t => /^W\d{1,2}\s*[xX×]\s*\d{1,3}$/.test(t.text));
    L.filter(s => s.w >= 1 && !s.d).forEach(s => {
      const len = hyp(s.x2 - s.x1, s.y2 - s.y1); if (len * k < 4) return;
      const m = { x: (s.x1 + s.x2) / 2, y: (s.y1 + s.y2) / 2 };
      const tag = wTags.find(t => hyp((t.cx ?? t.x) - m.x, (t.cy ?? t.y) - m.y) < Math.max(14, len * 0.15));
      if (tag) out.items.push({ type: 'beam', a: { x: s.x1, y: s.y1 }, b: { x: s.x2, y: s.y2 }, size: tag.text.toUpperCase().replace(/\s+/g, '').replace('×', 'X') });
    });
    // footings: outlines around columns, with a mark and a schedule "F6 = 6'-0" x 6'-0" x 1'-6""
    const fs = {}; T.forEach(t => { const m = t.text.toUpperCase().match(/\b(F\d+)\s*=\s*(\d+'\s*-?\s*\d*"?)\s*[xX]\s*(\d+'\s*-?\s*\d*"?)\s*[xX]\s*(\d+'\s*-?\s*\d*"?)/); if (m) fs[m[1]] = m.slice(2).map(v => parseFloat(v) + (/-\s*(\d+)/.test(v) ? +v.match(/-\s*(\d+)/)[1] / 12 : 0)); });
    textCount(T, /^F\d+$/).forEach(f => { const c = cols.find(c => hyp(c.x - f.x, c.y - f.y) * k < 8); out.items.push({ type: 'footing', x: c ? c.x : f.x, y: c ? c.y : f.y, mark: f.tag, size: fs[f.tag] || null }); });
    const slab = T.map(t => t.text.toUpperCase().match(/(\d+(?:\.\d+)?)\s*"\s*(?:THICK\s*)?(?:CONC\.?|CONCRETE)?\s*SLAB/)).find(Boolean);
    if (slab) out.slab = +slab[1];
    const joist = T.map(t => t.text.toUpperCase().match(/\b(\d{1,2}K\d{1,2}|\d{1,2}LH\d{1,2})\s*@\s*(\d+'\s*-?\s*\d*"?)/)).find(Boolean);
    if (joist) out.joists = { size: joist[1], oc: parseFloat(joist[2]) + (/-\s*(\d+)/.test(joist[2]) ? +joist[2].match(/-\s*(\d+)/)[1] / 12 : 0) };
    const cf = T.find(t => /CONTINUOUS\s+FOOTING|\bCF\d/.test(t.text.toUpperCase())); if (cf) out.contFooting = cf.text;
  } else if (disc === 'M') {
    textCount(T, /\b(RTU|AHU|FCU|VAV|EF|CU|HP|MAU|ERV|DOAS|UH)-?\d+\b/).forEach(u => out.items.push({ type: 'unit', x: u.x, y: u.y, tag: u.tag }));
    textCount(T, /\b(SD|RD|CD|RG|EG|SG|TG|LD)-?\d+\b/).forEach(d => out.items.push({ type: 'diffuser', x: d.x, y: d.y, tag: d.tag }));
    // ducts: parallel solid pairs 6"–4' apart
    const dl = L.filter(s => !s.d && hyp(s.x2 - s.x1, s.y2 - s.y1) * k > 2).map(s => ({ a: { x: s.x1 * k, y: s.y1 * k }, b: { x: s.x2 * k, y: s.y2 * k }, w: s.w }));
    pairLines(dl, 0.5, 4, 1.5).forEach(p => out.items.push({ type: 'duct', a: { x: p.a.x / k, y: p.a.y / k }, b: { x: p.b.x / k, y: p.b.y / k }, w: p.t }));
  } else if (disc === 'P') {
    textCount(T, /\b(WC|LAV|UR|MS|SK|DF|EWC|WH|FD|SH|TUB|BFP|HB|WCO|FCO)-?\d+\b/).forEach(f => out.items.push({ type: 'fixture', x: f.x, y: f.y, tag: f.tag }));
    // pipes: dashed / solid black runs with a size + service label beside them
    const pl = T.filter(t => /^\d+(?:[-\s]\d\/\d)?(?:\/\d)?"\s*(SAN|CW|HW|HWR|W|SS|V|G|GAS|SD|RL|FS)\b/i.test(t.text));
    geom.segs.filter(s => s.g < 0.3 && inArea(A, s.x1, s.y1) && hyp(s.x2 - s.x1, s.y2 - s.y1) * k > 6).forEach(s => {
      const lab = pl.find(t => distToSeg(t.cx ?? t.x, t.cy ?? t.y, s) < 16); if (lab) out.items.push({ type: 'pipe', a: { x: s.x1, y: s.y1 }, b: { x: s.x2, y: s.y2 }, label: lab.text.toUpperCase() });
    });
  } else if (disc === 'E') {
    textCount(T, /\bPANEL\s+[A-Z0-9-]+|\b(MDP|MSB|DP|LP)-?\d*\b/).forEach(p => out.items.push({ type: 'panel', x: p.x, y: p.y, tag: p.tag }));
    // light fixtures: 2×4, 2×2, 1×4 outlines
    (geom.boxes || []).forEach(b => {
      if (b.g > 0.3) return;
      const xs = b.pts.map(p => p[0]), ys = b.pts.map(p => p[1]), w = (Math.max(...xs) - Math.min(...xs)) * k, h = (Math.max(...ys) - Math.min(...ys)) * k;
      const s = [Math.min(w, h), Math.max(w, h)].map(v => Math.round(v));
      if (!((s[0] === 2 && (s[1] === 4 || s[1] === 2)) || (s[0] === 1 && s[1] === 4))) return;
      const cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2; if (!inArea(A, cx, cy)) return;
      out.items.push({ type: 'light', x: cx, y: cy, w: w, h: h, size: s[0] + 'x' + s[1] });
    });
  } else if (disc === 'FP') {
    geom.circles.filter(c => c.r * k < 0.6 && c.r * k > 0.1 && inArea(A, c.cx, c.cy)).forEach(c => out.items.push({ type: 'head', x: c.cx, y: c.cy }));
  } else if (disc === 'L') {
    geom.circles.filter(c => c.r * k >= 1.5 && c.r * k < 30 && inArea(A, c.cx, c.cy)).forEach(c => out.items.push({ type: 'tree', x: c.cx, y: c.cy, r: c.r }));
  } else if (disc === 'C') {
    // paving: the closed outline around a PAVING / ASPHALT / CONCRETE label; parking from the text or the stall lines
    let bldg = null;
    (geom.boxes || []).forEach(b => {
      const xs = b.pts.map(p => p[0]), ys = b.pts.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      if (!inArea(A, x0 + 1, y0 + 1) || !inArea(A, x1 - 1, y1 - 1)) return;
      const lab = T.find(t => (t.cx ?? t.x) > x0 && (t.cx ?? t.x) < x1 && (t.cy ?? t.y) > y0 && (t.cy ?? t.y) < y1 && /PAVING|ASPHALT|PAVEMENT|CONCRETE\s+(PAVING|DRIVE|WALK)|PARKING\s+LOT/i.test(t.text));
      const bld = T.find(t => (t.cx ?? t.x) > x0 && (t.cx ?? t.x) < x1 && (t.cy ?? t.y) > y0 && (t.cy ?? t.y) < y1 && /BUILDING|BLDG/i.test(t.text));
      if (lab && !bld) out.items.push({ type: 'paving', pts: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], label: lab.text.toUpperCase(), area: (x1 - x0) * (y1 - y0) * k * k });
      else if (bld && (!bldg || (x1 - x0) * (y1 - y0) < bldg.ar)) bldg = { type: 'building', pts: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], w: (x1 - x0) * k, h: (y1 - y0) * k, ar: (x1 - x0) * (y1 - y0) };
    });
    if (bldg) out.items.push(bldg);
    const pk = T.map(t => t.text.toUpperCase().match(/(\d+)\s*(?:TOTAL\s+)?(?:PARKING\s+)?(SPACES|STALLS)/)).find(Boolean);
    if (pk) out.counts.parking = +pk[1];
    const curbT = T.find(t => /CURB/i.test(t.text));
    if (curbT) { const s = L.filter(s => distToSeg(curbT.cx ?? curbT.x, curbT.cy ?? curbT.y, s) < 30).sort((a, b) => hyp(b.x2 - b.x1, b.y2 - b.y1) - hyp(a.x2 - a.x1, a.y2 - a.y1))[0]; if (s) out.items.push({ type: 'curb', a: { x: s.x1, y: s.y1 }, b: { x: s.x2, y: s.y2 }, label: curbT.text.toUpperCase() }); }
    const ut = T.filter(t => /^\d+(\.\d+)?"\s*(SS|SAN|W|WATER|FS|FIRE|SD|STORM|G|GAS|E|ELEC)\b/i.test(t.text));
    geom.segs.filter(s => s.d && inArea(A, s.x1, s.y1)).forEach(s => { const lab = ut.find(t => distToSeg(t.cx ?? t.x, t.cy ?? t.y, s) < 16); if (lab) out.items.push({ type: 'utility', a: { x: s.x1, y: s.y1 }, b: { x: s.x2, y: s.y2 }, label: lab.text.toUpperCase() }); });
  }
  return out;
}
function distToSeg(x, y, s) { const dx = s.x2 - s.x1, dy = s.y2 - s.y1, L2 = dx * dx + dy * dy || 1e-9, t = clamp(((x - s.x1) * dx + (y - s.y1) * dy) / L2, 0, 1); return hyp(x - s.x1 - dx * t, y - s.y1 - dy * t); }

// ---------------------------------------------------------------- aligning sheets to one building
/**
 * A transform sheet points → building feet. base: the grid in building feet { xs: [{label, x}], ys: [{label, y}] };
 * grid: this sheet's grid in points; k: this sheet's feet per point. Returns { m: [a,b,c,d,e,f], by: 'grid', matched, residual } or null.
 */
export function alignByGrid(base, grid, k) {
  const mx = [], my = [];
  (grid.xs || []).forEach(g => { const b = (base.xs || []).find(x => x.label === g.label); if (b) mx.push(b.x - g.x * k); });
  (grid.ys || []).forEach(g => { const b = (base.ys || []).find(y => y.label === g.label); if (b) my.push(b.y - g.y * k); });
  // + AUTOTAKEOFF: a bubble whose line was not found sits on its line's end: the base says which way the line runs
  // (only on an axis with fewer than two lines matched: bubbles of close lines are staggered off their line)
  const lx = mx.length < 2, ly = my.length < 2;
  (grid.loose || []).forEach(g => { const bx = (base.xs || []).find(x => x.label === g.label), by = (base.ys || []).find(y => y.label === g.label); if (bx && !by && lx) mx.push(bx.x - g.cx * k); else if (by && !bx && ly) my.push(by.y - g.cy * k); });
  if (mx.length < 2 || my.length < 2) return null;
  const med = a => a.slice().sort((p, q) => p - q)[a.length >> 1];
  const dx = med(mx), dy = med(my), residual = Math.max(...mx.map(v => Math.abs(v - dx)), ...my.map(v => Math.abs(v - dy)));
  const inliers = mx.filter(v => Math.abs(v - dx) < 1).length + my.filter(v => Math.abs(v - dy) < 1).length;   /* + AUTOTAKEOFF: one odd bubble should not sink a good fit */
  return { m: [k, 0, 0, k, dx, dy], by: 'grid', matched: mx.length + my.length, residual, inliers, inX: mx.filter(v => Math.abs(v - dx) < 1).length, inY: my.filter(v => Math.abs(v - dy) < 1).length };
}
/** By outlines: this sheet's building box (points) onto the base building box (feet), same size within 3 %. */
export function alignByOutline(baseBox, box, k) {
  if (!baseBox || !box) return null;
  const w = (box.x1 - box.x0) * k, h = (box.y1 - box.y0) * k, bw = baseBox.x1 - baseBox.x0, bh = baseBox.y1 - baseBox.y0;
  if (Math.abs(w / bw - 1) > 0.03 || Math.abs(h / bh - 1) > 0.03) return null;
  return { m: [k, 0, 0, k, baseBox.x0 - box.x0 * k, baseBox.y0 - box.y0 * k], by: 'outline', residual: Math.max(Math.abs(w - bw), Math.abs(h - bh)) };
}
/** By two clicked pairs of matching points (sheet points p → building feet q): rotation, scale and shift. */
export function alignByPoints(p1, q1, p2, q2) {
  const vp = { x: p2.x - p1.x, y: p2.y - p1.y }, vq = { x: q2.x - q1.x, y: q2.y - q1.y };
  const lp = hyp(vp.x, vp.y); if (lp < 1e-6) return null;
  const s = hyp(vq.x, vq.y) / lp, ang = Math.atan2(vq.y, vq.x) - Math.atan2(vp.y, vp.x), c = Math.cos(ang) * s, sn = Math.sin(ang) * s;
  return { m: [c, sn, -sn, c, q1.x - (c * p1.x - sn * p1.y), q1.y - (sn * p1.x + c * p1.y)], by: 'points', residual: 0 };
}
export const xf = (m, x, y) => ({ x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] });
