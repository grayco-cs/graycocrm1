// accent.js — patch ROOMDESIGN: one wall of a room in its own color. The room keeps which of its sides it is (accentWall: 0, 1, 2 … along its outline)
// and the paint (accentId). A room without them is drawn and counted exactly as before.
import { projectOnSeg, wallPieces, pointInPoly } from './geom.js';

const arr = v => Array.isArray(v) ? v : [], len = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
export const side = (r, i) => { const a = r.points[i], b = a && r.points[(i + 1) % r.points.length]; return a ? { a, b, L: len(a, b) } : null; };
/* the side of the room this wall stands on: -1 = none */
export function sideOn(r, w) {
  const m = { x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 }, W = len(w.a, w.b) || 1; let best = -1, most = 0;
  arr(r && r.points).forEach((a, i) => { const e = side(r, i); if (e.L < 0.5) return; const x = Math.abs((e.b.x - a.x) * (w.b.y - w.a.y) - (e.b.y - a.y) * (w.b.x - w.a.x)) / (e.L * W); if (x > 0.05) return; if (projectOnSeg(m, a, e.b).d < 0.3 || projectOnSeg({ x: (a.x + e.b.x) / 2, y: (a.y + e.b.y) / 2 }, w.a, w.b).d < 0.3) { if (e.L > most) { most = e.L; best = i; } } }); return best;
}
/* a feature wall in tile: the paint stays under it, the tile is drawn as pieces of its own (tileOn) */
export const isTile = id => /^tile-/.test(id || '');
/* the paint of this wall in this room */
export const paintOn = (r, w) => r ? (r.accentId && !isTile(r.accentId) && r.accentWall >= 0 && sideOn(r, w) === r.accentWall ? r.accentId : r.wallFinishId) : '';
/* square feet of the accent wall, less its doors and windows */
export function accentArea(level, r) {
  const e = r && r.accentId && r.accentWall >= 0 ? side(r, r.accentWall) : null; if (!e) return 0; const H = r.height || level.height || 8;
  const open = arr(level.openings).reduce((z, o) => { const w = o.phase === 'demo' ? null : arr(level.walls).find(x => x.id === o.wallId); if (!w || sideOn(r, w) !== r.accentWall) return z; const c = { x: w.a.x + (w.b.x - w.a.x) * o.t, y: w.a.y + (w.b.y - w.a.y) * o.t }; return projectOnSeg(c, e.a, e.b).d < 0.3 ? z + (o.width || 0) * Math.min(o.height || 6.67, H) : z; }, 0);
  return Math.max(0, e.L * H - open);
}
export const noAccent = r => { delete r.accentId; delete r.accentWall; delete r.accentLay; delete r.accentGrout; };
/* the tile of a feature wall, in pieces around its doors and windows. Its name says which wall it is on, so a tap on it finds the wall */
export function tileOn(level, r) {
  if (!r || !isTile(r.accentId) || !(r.accentWall >= 0)) return []; const e = side(r, r.accentWall), H = r.height || level.height || 8, out = [], r4 = v => Math.round(v * 1e4) / 1e4; if (!e) return out; const ex = { x: (e.b.x - e.a.x) / e.L, y: (e.b.y - e.a.y) / e.L };
  arr(level.walls).filter(w => w.phase !== 'demo' && sideOn(r, w) === r.accentWall).forEach(w => {
    const W = len(w.a, w.b), d = { x: (w.b.x - w.a.x) / W, y: (w.b.y - w.a.y) / W }, m = { x: (e.a.x + e.b.x) / 2, y: (e.a.y + e.b.y) / 2 }; let n = { x: -d.y, y: d.x }; if (!pointInPoly({ x: m.x + n.x * 0.4, y: m.y + n.y * 0.4 }, r.points)) n = { x: -n.x, y: -n.y };
    const at = p => (p.x - w.a.x) * d.x + (p.y - w.a.y) * d.y, t = (w.thickness || 0.375) / 2, ends = [at(e.a), at(e.b)].sort((x, y) => x - y), near = q => arr(level.walls).find(x => x !== w && x.phase !== 'demo' && projectOnSeg(q, x.a, x.b).d < 0.3 && Math.abs((x.b.x - x.a.x) * d.x + (x.b.y - x.a.y) * d.y) < 0.1 * len(x.a, x.b)), P = u => ({ x: w.a.x + d.x * u, y: w.a.y + d.y * u }), wa = near(P(ends[0])), wb = near(P(ends[1])), lo = Math.max(0, ends[0]) + (wa ? (wa.thickness || 0.375) / 2 : 0), hi = Math.min(W, ends[1]) - (wb ? (wb.thickness || 0.375) / 2 : 0), rot = (Math.atan2(n.y, n.x) * 180 / Math.PI + 270) % 360;
    wallPieces(w, level.openings, H).forEach(p => { const u0 = Math.max(lo, p.u0), u1 = Math.min(hi, p.u1), z1 = Math.min(H, p.z1); if (u1 - u0 < 0.02 || z1 - p.z0 < 0.02) return; const c = P((u0 + u1) / 2); out.push({ id: r.id + '.fw' + out.length, productId: r.accentId, x: r4(c.x + n.x * (t + 0.012)), y: r4(c.y + n.y * (t + 0.012)), rot: r4(rot), w: r4(u1 - u0), d: 0.024, h: r4(z1 - p.z0), elev: r4(p.z0), label: '', phase: 'new', of: r.id, look: { k: 'splash', ...(r.accentLay ? { lay: r.accentLay } : {}), ...(r.accentGrout ? { grout: r.accentGrout } : {}) }, std: {} }); });
  }); void ex; return out;
}
