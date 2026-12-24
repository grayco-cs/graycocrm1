// accent.js — patch ROOMDESIGN: one wall of a room in its own color. The room keeps which of its sides it is (accentWall: 0, 1, 2 … along its outline)
// and the paint (accentId). A room without them is drawn and counted exactly as before.
import { projectOnSeg } from './geom.js';

const arr = v => Array.isArray(v) ? v : [], len = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
export const side = (r, i) => { const a = r.points[i], b = a && r.points[(i + 1) % r.points.length]; return a ? { a, b, L: len(a, b) } : null; };
/* the side of the room this wall stands on: -1 = none */
export function sideOn(r, w) {
  const m = { x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 }, W = len(w.a, w.b) || 1; let best = -1, most = 0;
  arr(r && r.points).forEach((a, i) => { const e = side(r, i); if (e.L < 0.5) return; const x = Math.abs((e.b.x - a.x) * (w.b.y - w.a.y) - (e.b.y - a.y) * (w.b.x - w.a.x)) / (e.L * W); if (x > 0.05) return; if (projectOnSeg(m, a, e.b).d < 0.3 || projectOnSeg({ x: (a.x + e.b.x) / 2, y: (a.y + e.b.y) / 2 }, w.a, w.b).d < 0.3) { if (e.L > most) { most = e.L; best = i; } } }); return best;
}
/* the paint of this wall in this room */
export const paintOn = (r, w) => r ? (r.accentId && r.accentWall >= 0 && sideOn(r, w) === r.accentWall ? r.accentId : r.wallFinishId) : '';
/* square feet of the accent wall, less its doors and windows */
export function accentArea(level, r) {
  const e = r && r.accentId && r.accentWall >= 0 ? side(r, r.accentWall) : null; if (!e) return 0; const H = r.height || level.height || 8;
  const open = arr(level.openings).reduce((z, o) => { const w = o.phase === 'demo' ? null : arr(level.walls).find(x => x.id === o.wallId); if (!w || sideOn(r, w) !== r.accentWall) return z; const c = { x: w.a.x + (w.b.x - w.a.x) * o.t, y: w.a.y + (w.b.y - w.a.y) * o.t }; return projectOnSeg(c, e.a, e.b).d < 0.3 ? z + (o.width || 0) * Math.min(o.height || 6.67, H) : z; }, 0);
  return Math.max(0, e.L * H - open);
}
export const noAccent = r => { delete r.accentId; delete r.accentWall; };
