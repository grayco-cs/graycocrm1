// Made-up floor plans for test_WALLSTOP: drawn like some CAD exports are — the walls in a middle pen, and everything else (floor dots,
// tag diamonds with their leaders, dimension strings, finish lines) in the thinnest pen, far more of it. The old reader took the thin
// pen for the walls. The true walls are known: houseOneTruth().
import { Pdf, houseOneTruth, drawBuilding, dimension, titleBlock, drawingTitle, ftIn } from '../../planbuilder/tests/plangen.mjs';
const W = 2592, H = 1728;
export function truthOf() {
  const B = houseOneTruth(), len = w => Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
  return { ext: B.walls.filter(w => w.ext).reduce((a, w) => a + len(w), 0), int: B.walls.filter(w => !w.ext).reduce((a, w) => a + len(w), 0), floor: 56 * 32, rooms: B.rooms.length };
}
const TH = 0.24;   // the thinnest pen
/** opts: thin (the dots, tags and strings in the thin pen), k (points per foot), names (room names), dropWall (index of a wall left out), dims */
export function sheetSet({ thin = true, k = 18, names = true, dropWalls = [], note = '1/4" = 1\'-0"', overall = null } = {}) {
  const doc = new Pdf(), B = houseOneTruth(), ox = 420, oy = 1330;
  if (!names) B.rooms.forEach(r => { r.hideLabel = true; });
  if (dropWalls.length) { const keep = B.walls.map((w, i) => i).filter(i => !dropWalls.includes(i)); B.openings = B.openings.filter(o => keep.includes(o.wall)).map(o => ({ ...o, wall: keep.indexOf(o.wall) })); B.walls = keep.map(i => B.walls[i]); }
  const pg = doc.page(W, H); titleBlock(pg, { project: 'SAMPLE HOUSE', number: 'A1.0', title: 'FLOOR PLAN' });
  const X = x => ox + x * k, Y = y => oy - y * k, L = (x1, y1, x2, y2, lw = TH) => pg.line(X(x1), Y(y1), X(x2), Y(y2), lw);
  drawBuilding(pg, B, k, ox, oy, { wallLw: 0.48, thinLw: TH, poche: 0.75, tags: false });
  if (thin) {
    B.openings.forEach((o, i) => {   // a tag diamond on a slanted double leader at every door and window, inside and out
      const w = B.walls[o.wall], l = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]), u = [(w.b[0] - w.a[0]) / l, (w.b[1] - w.a[1]) / l], p = [w.a[0] + u[0] * o.c, w.a[1] + u[1] * o.c];
      [[1, 1], [-1, 1], [1, -1], [-1, -1]].forEach(([sx, sy]) => { const a = [p[0] + sx * 0.8, p[1] + sy * 0.8], b = [p[0] + sx * 3.4, p[1] + sy * 3.4], q = [-sy * 0.21, sx * 0.21];
        L(a[0] + q[0], a[1] + q[1], b[0] + q[0], b[1] + q[1]); L(a[0] - q[0], a[1] - q[1], b[0] - q[0], b[1] - q[1]);
        const c = [b[0] + sx * 0.6, b[1] + sy * 0.6]; [[1, 0, 0, 1], [0, 1, -1, 0], [-1, 0, 0, -1], [0, -1, 1, 0]].forEach(d => L(c[0] + d[0] * 0.8, c[1] + d[1] * 0.8, c[0] + d[2] * 0.8, c[1] + d[3] * 0.8));
        pg.text(X(c[0]), Y(c[1]) - 2, (o.type === 'window' ? 'W' : 'D') + (i % 9), 5, { anchor: 'center' }); }); });
    // finish lines inside every room, half a foot off the wall, and the floor pattern
    B.rooms.forEach(r => { const x0 = r.pts[0][0], y0 = r.pts[0][1], x1 = r.pts[2][0], y1 = r.pts[2][1]; [0.5, 0.95].forEach(d => { L(x0 + d, y0 + d, x1 - d, y0 + d); L(x1 - d, y0 + d, x1 - d, y1 - d); L(x1 - d, y1 - d, x0 + d, y1 - d); L(x0 + d, y1 - d, x0 + d, y0 + d); });
      for (let x = x0 + 1.5; x < x1 - 1; x += 1) for (let y = y0 + 1.5; y < y1 - 1; y += 1) L(x, y, x + 0.12, y); });
    // dimension strings to the framing and to the finish, half a foot apart, on all four sides, three rows deep
    [-2.5, -4.5, -6.5, 34.5, 36.5, 38.5].forEach((at, j) => { L(-0.25, at - 0.45, 56.25, at - 0.45); (j % 3 ? [[-0.25, 56.25]] : [[-0.25, 22], [22, 40], [40, 56.25]]).forEach(([a, b]) => { L(a, at, b, at); pg.text(X((a + b) / 2), Y(at) + 2, ftIn(b - a), 6, { anchor: 'center' }); }); });
    [-2.5, -4.5, -6.5, 58.5, 60.5].forEach((at, j) => { L(at - 0.45, -0.25, at - 0.45, 32.25); (j % 3 ? [[-0.25, 32.25]] : [[-0.25, 18], [18, 32.25]]).forEach(([a, b]) => { L(at, a, at, b); pg.text(X(at) - 2, Y((a + b) / 2), ftIn(b - a), 6, { rot: Math.PI / 2, anchor: 'center' }); }); });
  } else { dimension(pg, k, ox, oy, -0.25, 56.25, -6, true, overall ? ftIn(overall) : undefined); dimension(pg, k, ox, oy, -0.25, 32.25, -6, false); }
  drawingTitle(pg, ox, oy - 44 * k, 'FLOOR PLAN', note);
  ['GENERAL NOTES', "ALL CEILINGS 9'-0\" A.F.F. UNLESS NOTED.", 'PRIME ALL INTERIOR WALLS.', 'VINYL SIDING', 'HOUSE WRAP'].forEach((x, i) => pg.text(ox, oy - 44 * k - 50 - i * 14, x, 7));
  return doc.save();
}
