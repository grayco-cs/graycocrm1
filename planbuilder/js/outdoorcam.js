// outdoorcam.js — patch OUTDOOR: where to stand to see an outdoor design. Used by PlanBuilder and by the customer's page.
import * as THREE from 'three';
import * as C from './outdoor-core.js';

const DEG = Math.PI / 180;
/* a good place to look from: the open side of what was designed, near eye height; a pool is seen from higher up */
export function yardView(v, P, ms = 900, how = 'yard') {
  const pts = [], big = []; let pool = false; P.levels.forEach(L => { C.itemsOf(L).forEach(i => { if (i.od.k === 'plant' || i.od.k === 'fence') return; const top = i.od.k === 'cover' ? i.h + 3 : Math.min(i.h, 8); C.box(i).forEach(q => pts.push([q.x, q.y, top])); if (i.od.k === 'cover') big.push(i); }); C.areasOf(L).forEach(r => { if (r.od.k === 'pool') pool = true; if (/^(pool|patio)$/.test(r.od.k)) r.points.forEach(q => pts.push([q.x, q.y, 0])); }); }); if (!pts.length) return false;
  const L = P.levels.find(l => C.itemsOf(l).length || C.areasOf(l).length) || P.levels[0], c0 = big.sort((a, b) => b.w * b.d - a.w * a.d)[0], e = C.yardEdge(L), tied = c0 && c0.od.tie === 'house', n = tied ? { x: -Math.sin(c0.rot * DEG), y: Math.cos(c0.rot * DEG) } : e ? e.n : c0 ? { x: -Math.sin(c0.rot * DEG), y: Math.cos(c0.rot * DEG) } : { x: 0, y: 1 }, s = { x: n.y, y: -n.x }, x0 = Math.min(...pts.map(p => p[0])), x1 = Math.max(...pts.map(p => p[0])), y0 = Math.min(...pts.map(p => p[1])), y1 = Math.max(...pts.map(p => p[1])), g = L.elevation - 1, cam = v.camera, tall = cam.aspect < 0.95;
  if (how === 'in' && c0) { const f = C.toWorld(c0, c0.w * 0.36, c0.d / 2 - 1.2), t = C.toWorld(c0, -c0.w * 0.2, -c0.d * 0.2); v.flyTo(new THREE.Vector3(f.x, g + 5.6, f.y), new THREE.Vector3(t.x, g + 4.2, t.y), ms); return true; }
  if (how === 'top') { const w = Math.max((x1 - x0) / cam.aspect, y1 - y0) + 8, d = w / 2 / Math.tan(cam.fov * DEG / 2) + 14, c = new THREE.Vector3((x0 + x1) / 2, g, (y0 + y1) / 2); v.flyTo(new THREE.Vector3(c.x, g + d, c.z + 0.05), c, ms); return true; }
  const top = Math.max(...pts.map(p => p[2])), t = new THREE.Vector3((x0 + x1) / 2, g + Math.min(top * 0.42, 4.6), (y0 + y1) / 2), up = pool ? 0.34 : tall ? 0.24 : 0.13, dir = new THREE.Vector3(n.x + s.x * 0.5, up, n.y + s.y * 0.5).normalize(), look = new THREE.Matrix4().lookAt(dir, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)).invert(), k = Math.tan(cam.fov * DEG / 2); let far = 12;
  pts.forEach(([x, y, h]) => [0, h].forEach(z => { const q = new THREE.Vector3(x, g + z, y).sub(t).applyMatrix4(look); far = Math.max(far, q.z + Math.abs(q.y) / k, q.z + Math.abs(q.x) / (k * cam.aspect)); })); const pos = t.clone().addScaledVector(dir, far * (tall ? 0.96 : 0.94)); pos.y = Math.max(pos.y, g + 5.4); v.flyTo(pos, t, ms); return true;
}
