// + PBSWEEP round 3: plumbing fixtures drawn as symbols on a floor plan. Curves reach us flattened into runs of tiny segments;
// touching runs are joined into shapes and each shape's size in feet says what it is:
//   toilet — an elongated bowl (≈ 1.1–1.6 ft × 1.4–2.1 ft) with a tank (≈ 1.4–2.2 ft wide) at its narrow end (bowl + tank ≈ 2.2–3 ft);
//   lavatory / sink bowl — a rounder, closed bowl (≈ 0.8–1.7 ft);
//   tub — a long rounded inner basin (≈ 1.6–2.6 ft × 3.8–5.6 ft);
//   shower — a small drain circle where the pan's diagonal slope lines meet.
// Pure: the tests run it in Node. Counts are "check" quantities.
//   fixtureShapes(geom, ftPerPt, W, H, debug) → { counts: { toilet, lav, tub, shower }, items: [{ kind, x, y, w, h, len }] }

const hyp = Math.hypot;

export function fixtureShapes(geom, k, W, H, debug) {
  const out = { counts: { toilet: 0, lav: 0, tub: 0, shower: 0 }, items: [] };
  if (!(k > 0)) return out;
  const tiny = 0.45 / k;   // a curve piece: shorter than ~5 in, not on an axis
  const C = (geom.segs || []).filter(s => !s.d && Math.max(s.x1, s.x2) < W * 0.9 && hyp(s.x2 - s.x1, s.y2 - s.y1) < tiny && hyp(s.x2 - s.x1, s.y2 - s.y1) > 0.05);
  if (!C.length) return out;
  // join pieces whose ends touch (≤ 0.8 pt): a grid of end points
  const n = C.length, par = Int32Array.from({ length: n }, (_, i) => i), f = i => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
  const cell = 1.0, grid = new Map(), key = (x, y) => Math.floor(x / cell) + ',' + Math.floor(y / cell);
  C.forEach((s, i) => [[s.x1, s.y1], [s.x2, s.y2]].forEach(([x, y]) => { const kk = key(x, y); (grid.get(kk) || grid.set(kk, []).get(kk)).push([i, x, y]); }));
  C.forEach((s, i) => [[s.x1, s.y1], [s.x2, s.y2]].forEach(([x, y]) => { const cx = Math.floor(x / cell), cy = Math.floor(y / cell);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) (grid.get((cx + a) + ',' + (cy + b)) || []).forEach(([j, X, Y]) => { if (j !== i && hyp(X - x, Y - y) <= 0.8) par[f(i)] = f(j); }); }));
  const comps = new Map(); C.forEach((s, i) => { const r = f(i); (comps.get(r) || comps.set(r, []).get(r)).push(s); });
  const shapes = [];
  comps.forEach(segs => {
    const len = segs.reduce((a, s) => a + hyp(s.x2 - s.x1, s.y2 - s.y1), 0) * k; if (len < 1.2) return;
    const xs = segs.flatMap(s => [s.x1, s.x2]), ys = segs.flatMap(s => [s.y1, s.y2]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    shapes.push({ x0, y0, x1, y1, w: (x1 - x0) * k, h: (y1 - y0) * k, len, x: (x0 + x1) / 2, y: (y0 + y1) / 2 });
  });
  // shapes that touch / nest (bowl + tank, basin + rim) are one fixture: join boxes within 0.25 ft
  const g = 0.25 / k, m = shapes.length, p2 = [...Array(m).keys()], f2 = i => (p2[i] === i ? i : (p2[i] = f2(p2[i])));
  for (let i = 0; i < m; i++) for (let j = i + 1; j < m; j++) { const a = shapes[i], b = shapes[j]; if (a.x0 - g <= b.x1 && b.x0 - g <= a.x1 && a.y0 - g <= b.y1 && b.y0 - g <= a.y1) p2[f2(i)] = f2(j); }
  const groups = new Map(); shapes.forEach((s, i) => { const r = f2(i); (groups.get(r) || groups.set(r, []).get(r)).push(s); });
  // a toilet's tank: straight lines 0.8–2.3 ft long square to the bowl's long axis, just past one end of the bowl, centered on it
  const lines = (geom.segs || []).filter(q => !q.d && (Math.abs(q.x2 - q.x1) < 0.3 || Math.abs(q.y2 - q.y1) < 0.3)).map(q => ({ q, L: hyp(q.x2 - q.x1, q.y2 - q.y1) * k })).filter(o => o.L >= 0.8 && o.L <= 2.3);
  const tank = (x0, y0, x1, y1) => { const vert = (y1 - y0) > (x1 - x0), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, reach = 1.6 / k, off = 0.45 / k;
    // the tank's front and back: two such lines 0.4–1.0 ft apart past the same end of the bowl
    const past = lines.map(({ q }) => ({ mx: (q.x1 + q.x2) / 2, my: (q.y1 + q.y2) / 2, q })).filter(o => vert ? Math.abs(o.q.y2 - o.q.y1) < 0.3 && Math.abs(o.mx - cx) < off : Math.abs(o.q.x2 - o.q.x1) < 0.3 && Math.abs(o.my - cy) < off)
      .map(o => ({ d: vert ? (o.my > cy ? o.my - y1 : y0 - o.my) : (o.mx > cx ? o.mx - x1 : x0 - o.mx), side: vert ? o.my > cy : o.mx > cx })).filter(o => o.d > -0.2 / k && o.d < reach);
    return past.some(a => past.some(b => a.side === b.side && Math.abs(a.d - b.d) * k >= 0.4 && Math.abs(a.d - b.d) * k <= 1.0)); };
  groups.forEach(G => {
    const x0 = Math.min(...G.map(s => s.x0)), x1 = Math.max(...G.map(s => s.x1)), y0 = Math.min(...G.map(s => s.y0)), y1 = Math.max(...G.map(s => s.y1));
    const w = (x1 - x0) * k, h = (y1 - y0) * k, lo = Math.min(w, h), hi = Math.max(w, h), len = G.reduce((a, s) => a + s.len, 0), dens = len / (1.571 * (w + h));
    let kind = null;
    if (dens >= 2 && lo >= 0.8 && lo <= 1.6 && hi >= 0.9 && hi <= 2.1) kind = hi >= 1.55 && lo >= 1.15 && tank(x0, y0, x1, y1) ? 'toilet' : 'lav';   // drawn bowls are traced over and over (dense); door swings / wheels once
    else if (dens >= 1.5 && lo >= 1.5 && lo <= 2.8 && hi >= 3.6 && hi <= 5.8) kind = 'tub';
    if (!kind) return;
    out.counts[kind]++; if (debug) out.items.push({ kind, x: (x0 + x1) / 2, y: (y0 + y1) / 2, w, h, len });
  });
  // showers: a small drain circle (≤ 4 in across, drawn as a circle, arcs or curve pieces) with ≥ 3 diagonal lines ending at it
  const drains = [];
  (geom.circles || []).forEach(c => { if (c.r * k >= 0.05 && c.r * k <= 0.25) drains.push({ x: c.cx, y: c.cy, r: c.r }); });
  const arcs = (geom.arcs || []).filter(a => a.r * k >= 0.05 && a.r * k <= 0.25);
  arcs.forEach(a => { if (!drains.some(d => hyp(d.x - a.cx, d.y - a.cy) < a.r * 1.5)) drains.push({ x: a.cx, y: a.cy, r: a.r }); });
  const diag = (geom.segs || []).filter(s => { const dx = Math.abs(s.x2 - s.x1), dy = Math.abs(s.y2 - s.y1), L = hyp(dx, dy) * k; return !s.d && L >= 1 && L <= 4.5 && dx > 0.3 * hyp(dx, dy) && dy > 0.3 * hyp(dx, dy); });
  const seen = [];
  drains.forEach(d => { if (seen.some(q => hyp(q.x - d.x, q.y - d.y) < 1 / k)) return;
    const ends = diag.filter(s => Math.min(hyp(s.x1 - d.x, s.y1 - d.y), hyp(s.x2 - d.x, s.y2 - d.y)) <= d.r + 1.5);
    const quads = new Set(ends.map(s => { const far = hyp(s.x1 - d.x, s.y1 - d.y) > hyp(s.x2 - d.x, s.y2 - d.y) ? [s.x1, s.y1] : [s.x2, s.y2]; return (far[0] > d.x ? 'E' : 'W') + (far[1] > d.y ? 'S' : 'N'); }));
    if (quads.size >= 3) { seen.push(d); out.counts.shower++; if (debug) out.items.push({ kind: 'shower', x: d.x, y: d.y, w: 0, h: 0, len: ends.length }); } });
  return out;
}

/** + PBSWEEP round 3: posts / columns drawn as small squares of a stated size ("8X8 STAINED CEDAR POST" → 0.67 ft): the squares'
 *  centers (sheet points), one per post. → [{ x, y }] */
export function squaresOfSize(geom, k, sideFt, W) {
  const lo = sideFt * 0.8 / k, hi = sideFt * 1.25 / k, tol = 0.6;
  const H = (geom.segs || []).filter(s => !s.d && Math.abs(s.y2 - s.y1) < tol && Math.abs(s.x2 - s.x1) >= lo && Math.abs(s.x2 - s.x1) <= hi && Math.max(s.x1, s.x2) < (W || 1e9) * 0.9)
    .map(s => ({ x0: Math.min(s.x1, s.x2), x1: Math.max(s.x1, s.x2), y: (s.y1 + s.y2) / 2 }));
  const out = [];
  H.forEach(a => { const L = a.x1 - a.x0; H.forEach(b => { if (b === a || b.y <= a.y) return; const d = b.y - a.y; if (Math.abs(d - L) > L * 0.15 || Math.abs(b.x0 - a.x0) > tol * 2 || Math.abs(b.x1 - a.x1) > tol * 2) return;
    const c = { x: (a.x0 + a.x1) / 2, y: a.y + d / 2 }; if (!out.some(o => Math.hypot(o.x - c.x, o.y - c.y) < L * 0.6)) out.push(c); }); });
  return out;
}
