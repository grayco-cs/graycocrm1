// + PBSWEEP round 3: the roof plan read from its drawing. The roof's outline lines (the line weight heavier than the standing
// seam / shingle hatch) closed into regions on a half-foot grid → the plan area; lines with roof on both sides are ridges (square
// to the hatch) or hips / valleys (diagonal); outline edges parallel to the nearest ridge are eaves, the others rakes. The scale is
// the note nearest the "ROOF PLAN" title. Pure: the tests run it in Node.
//   readRoofPlan(geom, texts, W, H) → { ftPerPt, scaleLabel, area, eaveLF, rakeLF, ridgeLF, hipValleyLF, stepLF, rakeRuns (plan ft), box } | null

import { scaleNotes } from './planscale.js';

const hyp = Math.hypot;

export function readRoofPlan(geom, texts, W, H) {
  const T = texts || [];
  const title = T.filter(t => /ROOF\s+PLAN/i.test(t.text) && t.text.length < 40).sort((a, b) => (b.h || 0) - (a.h || 0))[0];
  const notes = scaleNotes(T); if (!notes.length) return null;
  const note = title ? notes.slice().sort((a, b) => hyp(a.x - title.x, a.y - title.y) - hyp(b.x - title.x, b.y - title.y))[0] : notes[0];
  const k = note.ftPerPt; if (!(k > 0)) return null;
  // candidate lines: solid, ≥ 1.5 ft at this scale, inside the sheet (not the title block strip on the right)
  const L = (geom.segs || []).filter(s => !s.d && hyp(s.x2 - s.x1, s.y2 - s.y1) * k >= 1.5 && Math.max(s.x1, s.x2) < W * 0.9);
  if (L.length < 4) return null;
  // the hatch: the weight with the most lines; the outline: the heavier weights
  const byW = new Map(); L.forEach(s => { const w = Math.round(s.w * 20) / 20; byW.set(w, (byW.get(w) || 0) + 1); });
  const hatchW = [...byW.entries()].sort((a, b) => b[1] - a[1])[0][0];
  const O = L.filter(s => Math.round(s.w * 20) / 20 > hatchW + 0.01 && Math.round(s.w * 20) / 20 < hatchW * 6);
  if (O.length < 4) return null;
  // components of touching outline lines
  const n = O.length, par = [...Array(n).keys()], f = i => (par[i] === i ? i : (par[i] = f(par[i])));
  const near = (x, y, s) => { const dx = s.x2 - s.x1, dy = s.y2 - s.y1, L2 = dx * dx + dy * dy || 1e-9, t = Math.max(0, Math.min(1, ((x - s.x1) * dx + (y - s.y1) * dy) / L2)); return hyp(x - s.x1 - dx * t, y - s.y1 - dy * t) < 2.5; };
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const a = O[i], b = O[j]; if (near(a.x1, a.y1, b) || near(a.x2, a.y2, b) || near(b.x1, b.y1, a) || near(b.x2, b.y2, a)) par[f(i)] = f(j); }
  const comps = new Map(); O.forEach((s, i) => { const r = f(i); (comps.get(r) || comps.set(r, []).get(r)).push(s); });
  const cell = 0.5 / k;   // half a foot, in points
  let best = null;
  comps.forEach(segs => {
    const xs = segs.flatMap(s => [s.x1, s.x2]), ys = segs.flatMap(s => [s.y1, s.y2]);
    const x0 = Math.min(...xs) - cell * 2, y0 = Math.min(...ys) - cell * 2, x1 = Math.max(...xs) + cell * 2, y1 = Math.max(...ys) + cell * 2;
    const nx = Math.ceil((x1 - x0) / cell), ny = Math.ceil((y1 - y0) / cell); if (nx * ny > 4e6 || nx < 8 || ny < 8) return;
    const g = new Uint8Array(nx * ny);   // 1 = line, 2 = outside
    segs.forEach(s => { const N = Math.ceil(hyp(s.x2 - s.x1, s.y2 - s.y1) / (cell * 0.4)) + 1; for (let q = 0; q <= N; q++) { const x = s.x1 + (s.x2 - s.x1) * q / N, y = s.y1 + (s.y2 - s.y1) * q / N, cx = Math.floor((x - x0) / cell), cy = Math.floor((y - y0) / cell); if (cx >= 0 && cy >= 0 && cx < nx && cy < ny) g[cy * nx + cx] = 1; } });
    const st = [0]; g[0] = 2; while (st.length) { const c = st.pop(), cx = c % nx, cy = (c - cx) / nx; [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => { const X = cx + dx, Y = cy + dy; if (X < 0 || Y < 0 || X >= nx || Y >= ny) return; const j = Y * nx + X; if (!g[j]) { g[j] = 2; st.push(j); } }); }
    let inside = 0; for (let j = 0; j < g.length; j++) if (g[j] === 0) inside++;
    const area = inside * 0.25 + segs.reduce((a, s) => a + hyp(s.x2 - s.x1, s.y2 - s.y1) * k, 0) * 0.25;   // + half the line cells
    if (area >= 100 && (!best || area > best.area)) best = { segs, area, g, nx, ny, x0, y0 };
  });
  if (!best) return null;
  const { g, nx, ny, x0, y0 } = best;
  const isIn = (x, y) => { const cx = Math.floor((x - x0) / cell), cy = Math.floor((y - y0) / cell); return cx >= 0 && cy >= 0 && cx < nx && cy < ny && g[cy * nx + cx] !== 2; };
  // one copy of each line (drafting repeats lines), then each line's stretches by what lies on its two sides
  const segs = dedupe(best.segs);
  // the hatch (standing seams / shingle courses) beside a point: seams run down the slope — parallel to rakes, square to eaves and ridges
  const HL = L.filter(s => Math.round(s.w * 20) / 20 === hatchW);
  const hatchAt = (x, y) => { const v = new Map(); HL.forEach(h => { if (dist({ x, y }, h) > 1.2 / k) return; const l = hyp(h.x2 - h.x1, h.y2 - h.y1), key = Math.abs(h.x2 - h.x1) / l > 0.98 ? 'h' : Math.abs(h.y2 - h.y1) / l > 0.98 ? 'v' : 'd'; v.set(key, (v.get(key) || 0) + 1); }); const top = [...v.entries()].sort((p, q) => q[1] - p[1])[0]; return top ? top[0] : null; };
  const dirOf = u => (Math.abs(u.x) > 0.98 ? 'h' : Math.abs(u.y) > 0.98 ? 'v' : 'd');
  const ridges = [], diag = [], steps = [], edges = [];
  segs.forEach(s => {
    const len = hyp(s.x2 - s.x1, s.y2 - s.y1), u = { x: (s.x2 - s.x1) / len, y: (s.y2 - s.y1) / len }, nn = { x: -u.y, y: u.x }, o = cell * 1.6, o2 = 2 / k;
    const N = Math.max(2, Math.ceil(len / cell)); let both = 0, one = 0; const side = { par: 0, sq: 0 };
    for (let q = 0; q < N; q++) { const t = (q + 0.5) / N, x = s.x1 + (s.x2 - s.x1) * t, y = s.y1 + (s.y2 - s.y1) * t, a = isIn(x + nn.x * o, y + nn.y * o), b = isIn(x - nn.x * o, y - nn.y * o); if (a && b) both++; else if (a || b) one++;
      if (q % Math.max(1, Math.floor(N / 6)) === 0) [[a, 1], [b, -1]].forEach(([inn, sg]) => { if (!inn) return; const h = hatchAt(x + nn.x * o2 * sg, y + nn.y * o2 * sg); if (!h || h === 'd') return; if (h === dirOf(u)) side.par++; else side.sq++; }); }
    const ft = len * k, square = Math.abs(u.x) > 0.995 || Math.abs(u.y) > 0.995, hatched = side.par + side.sq > 0;
    if (both > N * 0.6) { if (!square) diag.push({ s, ft, u }); else if (hatched && side.par > side.sq) steps.push({ s, ft, u }); else ridges.push({ s, ft, u }); }
    else if (one > N * 0.6) edges.push({ s, ft, u, hatch: hatched ? (side.par > side.sq ? 'rake' : 'eave') : null, mid: { x: (s.x1 + s.x2) / 2, y: (s.y1 + s.y2) / 2 } });
  });
  // eaves: square to the hatch beside them (no hatch: parallel to the nearest ridge; no ridge either: eaves)
  let eave = 0, rake = 0; const rk = [];
  edges.forEach(e => {
    if (e.hatch) { if (e.hatch === 'eave') eave += e.ft; else { rake += e.ft; rk.push(e); } return; }
    const r = ridges.slice().sort((a, b) => dist(e.mid, a.s) - dist(e.mid, b.s))[0];
    if (!r || Math.abs(e.u.x * r.u.x + e.u.y * r.u.y) > 0.9) eave += e.ft; else { rake += e.ft; rk.push(e); }
  });
  // rake runs: collinear rake pieces within a foot of each other joined — each run is half a gable end's width (for the gable wall area)
  const runs = [];
  rk.forEach(e => { const pr = { u: e.u, a: e.s.x1 * e.u.x + e.s.y1 * e.u.y, b: e.s.x2 * e.u.x + e.s.y2 * e.u.y, off: -e.s.x1 * e.u.y + e.s.y1 * e.u.x };
    if (pr.a > pr.b) [pr.a, pr.b] = [pr.b, pr.a];
    const r = runs.find(q => Math.abs(q.u.x * pr.u.x + q.u.y * pr.u.y) > 0.995 && Math.abs((-e.s.x1 * q.u.y + e.s.y1 * q.u.x) - q.off) < 0.5 / k && pr.a <= q.b + 1 / k && pr.b >= q.a - 1 / k);
    if (r) { r.a = Math.min(r.a, pr.a); r.b = Math.max(r.b, pr.b); } else runs.push(pr); });
  const xs = segs.flatMap(s => [s.x1, s.x2]), ys = segs.flatMap(s => [s.y1, s.y2]);
  return { ftPerPt: k, scaleLabel: note.label || '', area: Math.round(best.area * 10) / 10, eaveLF: r1(eave), rakeLF: r1(rake), ridgeLF: r1(ridges.reduce((a, r) => a + r.ft, 0)), hipValleyLF: r1(diag.reduce((a, r) => a + r.ft, 0)), stepLF: r1(steps.reduce((a, r) => a + r.ft, 0)), rakeRuns: runs.map(r => r1((r.b - r.a) * k)),
    box: { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) }, lines: segs.length };
}
const r1 = v => Math.round(v * 10) / 10;
function dist(p, s) { const dx = s.x2 - s.x1, dy = s.y2 - s.y1, L2 = dx * dx + dy * dy || 1e-9, t = Math.max(0, Math.min(1, ((p.x - s.x1) * dx + (p.y - s.y1) * dy) / L2)); return hyp(p.x - s.x1 - dx * t, p.y - s.y1 - dy * t); }
// collinear overlapping copies merged into one line (axis lines exactly, diagonals by their own direction)
function dedupe(segs) {
  const out = [];
  segs.forEach(s0 => {
    let s = { x1: s0.x1, y1: s0.y1, x2: s0.x2, y2: s0.y2 }; const len = hyp(s.x2 - s.x1, s.y2 - s.y1); if (len < 1e-6) return;
    const u = { x: (s.x2 - s.x1) / len, y: (s.y2 - s.y1) / len };
    const hit = out.find(o => { const ol = hyp(o.x2 - o.x1, o.y2 - o.y1), ou = { x: (o.x2 - o.x1) / ol, y: (o.y2 - o.y1) / ol }; if (Math.abs(ou.x * u.y - ou.y * u.x) > 0.01) return false; if (dist({ x: s.x1, y: s.y1 }, { x1: o.x1 - ou.x * 1e4, y1: o.y1 - ou.y * 1e4, x2: o.x2 + ou.x * 1e4, y2: o.y2 + ou.y * 1e4 }) > 1.2) return false;
      const p = v => (v.x - o.x1) * ou.x + (v.y - o.y1) * ou.y, a0 = 0, a1 = ol, b0 = Math.min(p({ x: s.x1, y: s.y1 }), p({ x: s.x2, y: s.y2 })), b1 = Math.max(p({ x: s.x1, y: s.y1 }), p({ x: s.x2, y: s.y2 }));
      if (b0 > a1 + 1 || b1 < a0 - 1) return false; const lo = Math.min(a0, b0), hi = Math.max(a1, b1); const nx1 = o.x1 + ou.x * lo, ny1 = o.y1 + ou.y * lo; o.x2 = o.x1 + ou.x * hi; o.y2 = o.y1 + ou.y * hi; o.x1 = nx1; o.y1 = ny1; return true; });
    if (!hit) out.push(s);
  });
  return out;
}
