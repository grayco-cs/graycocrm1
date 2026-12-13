// The plan-set layers in the 3D view (not Studio, which draws them as members of its systems): grid lines and
// columns, beams, ducts, pipes, fixtures, lights, sprinkler heads, paving — each layer in its own color, each
// toggled with the 2D / Studio switch; and a "?" marker over everything not verified yet.
import * as THREE from 'three';
import { LAYER_COLOR, layerOn } from './planlayers.js';

export function planLayers3D(P) {
  const PL = P.planLayers; const g = new THREE.Group(); g.name = 'plan-layers';
  const levelOf = n => { const id = PL && PL.levelMap && PL.levelMap[n]; return P.levels.find(l => l.id === id) || P.levels[0]; };
  const top = Math.max(...P.levels.map(l => (l.elevation || 0) + (l.height || 9)));
  const mats = {}; const mat = d => mats[d] || (mats[d] = new THREE.MeshStandardMaterial({ color: LAYER_COLOR[d] || '#999', roughness: 0.6, metalness: 0.2 }));
  const lmat = {}; const lm = d => lmat[d] || (lmat[d] = new THREE.LineBasicMaterial({ color: LAYER_COLOR[d] || '#999' }));
  const box = (d, x, y, z, w, h, dz, ang = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, dz, h), mat(d)); m.position.set(x, z + dz / 2, y); m.rotation.y = -ang; m.userData.layer = d; g.add(m); return m; };
  const seg = (d, a, b, za, zb = za) => { const ge = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(a.x, za, a.y), new THREE.Vector3(b.x, zb, b.y)]); const l = new THREE.Line(ge, lm(d)); l.userData.layer = d; g.add(l); };
  if (PL) {
    if (PL.S && PL.S.grid && layerOn(P, 'S')) {
      const G = PL.S.grid, xs = G.xs.map(q => q.x), ys = G.ys.map(q => q.y), x0 = Math.min(...xs) - 8, x1 = Math.max(...xs) + 8, y0 = Math.min(...ys) - 8, y1 = Math.max(...ys) + 8;
      G.xs.forEach(q => seg('S', { x: q.x, y: y0 }, { x: q.x, y: y1 }, 0.05)); G.ys.forEach(q => seg('S', { x: x0, y: q.y }, { x: x1, y: q.y }, 0.05));
    }
    Object.keys(PL).filter(d => PL[d] && PL[d].items && d !== 'A').forEach(d => {
      if (!layerOn(P, d)) return;
      PL[d].items.forEach(it => {
        const n0 = g.children.length;   // (patch AUTOTAKEOFF: each object knows what it is — the trade layers sort by it)
        try { draw(it); } finally { for (let i = n0; i < g.children.length; i++) { g.children[i].userData.kind = it.type; g.children[i].userData.tag = it.tag || it.label || it.mark || it.size || ''; g.children[i].userData.level = it.level; } }
      });
      function draw(it) {
        const L = levelOf(it.level), E = L ? L.elevation || 0 : 0, H = L ? L.height || 9 : 9;
        if (it.type === 'column') {   /* + AUTOTAKEOFF: one floor tall — its level's floor to the floor above (top floor: to its wall top); roof-plan posts sit on the top */
          const above = L ? P.levels.map(l => l.elevation || 0).filter(e => e > E + 0.5).sort((a, b) => a - b)[0] : null;
          const z0 = it.level === 'roof' ? top : it.level == null ? 0 : E, z1 = it.level === 'roof' ? top + 3 : it.level == null ? top : (above != null ? above : E + H);
          box(d, it.x, it.y, z0, Math.max(0.6, it.w || 0.6), Math.max(0.6, it.h || 0.6), Math.max(0.5, z1 - z0));
        }
        else if (it.type === 'beam') { const len = Math.hypot(it.b.x - it.a.x, it.b.y - it.a.y), z = it.level === 'roof' ? top - 1.3 : E - 1.3; box(d, (it.a.x + it.b.x) / 2, (it.a.y + it.b.y) / 2, z, len, 0.5, 1.2, Math.atan2(it.b.y - it.a.y, it.b.x - it.a.x)); }
        else if (it.type === 'footing') { const s = it.size || [4, 4, 1.5]; box(d, it.x, it.y, -1 - s[2], s[0], s[1], s[2]); }
        else if (it.type === 'duct') { const len = Math.hypot(it.b.x - it.a.x, it.b.y - it.a.y); box(d, (it.a.x + it.b.x) / 2, (it.a.y + it.b.y) / 2, E + H - 1.6, len, Math.max(0.5, it.w), 0.8, Math.atan2(it.b.y - it.a.y, it.b.x - it.a.x)); }
        else if (it.type === 'pipe' || it.type === 'utility') seg(d, it.a, it.b, it.type === 'utility' ? -0.9 : E + H - 0.5);
        else if (it.type === 'curb') seg(d, it.a, it.b, -0.7);
        else if (it.type === 'paving') { const sh = new THREE.Shape(it.pts.map(p => new THREE.Vector2(p[0], -p[1]))); const m = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshStandardMaterial({ color: '#55585e', roughness: 0.95 })); m.rotation.x = -Math.PI / 2; m.position.y = -0.98; m.userData.layer = d; g.add(m); }
        else if (it.type === 'unit') box(d, it.x, it.y, /RTU/.test(it.tag) ? top + 0.8 : E + H - 2, 7, 4.5, 3.4);
        else if (it.type === 'light') box(d, it.x, it.y, E + Math.min(H, 10) - 0.2, it.w || 2, it.h || 4, 0.15);
        else if (it.type === 'diffuser') box(d, it.x, it.y, E + Math.min(H, 10) - 0.15, 2, 2, 0.12);
        else if (it.type === 'fixture') box(d, it.x, it.y, E, 1.5, 2, 1.4);
        else if (it.type === 'panel') box(d, it.x, it.y, E + 3.5, 1.4, 0.5, 2.4);
        else if (it.type === 'head') box(d, it.x, it.y, E + Math.min(H, 10) - 0.1, 0.3, 0.3, 0.3);
        else if (it.type === 'tree') { const m = new THREE.Mesh(new THREE.SphereGeometry(Math.max(2, (it.r || 6) * 0.05), 10, 8), mat(d)); m.position.set(it.x, 6, it.y); m.userData.layer = d; g.add(m); }
      }
    });
  }
  // "?" over what is not verified
  const open = new Set((P.planQuestions || []).filter(q => q.answer == null).map(q => q.id));
  if (open.size) {
    const qm = new THREE.MeshBasicMaterial({ color: '#ff3df2' });
    P.levels.forEach(L => {
      const un = o => (o.unverified || []).some(id => open.has(id));
      L.rooms.filter(un).forEach(r => { const c = r.points.reduce((a, p) => ({ x: a.x + p.x / r.points.length, y: a.y + p.y / r.points.length }), { x: 0, y: 0 }); const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.8), qm); m.position.set(c.x, (L.elevation || 0) + (L.height || 9) + 2, c.y); m.userData.unverified = true; g.add(m); });
      L.openings.filter(un).forEach(o => { const w = L.walls.find(x => x.id === o.wallId); if (!w) return; const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.6), qm); m.position.set(w.a.x + (w.b.x - w.a.x) * o.t, (L.elevation || 0) + 8.5, w.a.y + (w.b.y - w.a.y) * o.t); m.userData.unverified = true; g.add(m); });
    });
  }
  return g.children.length ? g : null;
}
