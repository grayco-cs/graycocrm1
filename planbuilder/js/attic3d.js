// attic3d.js — patch ATTICPLAN: draws the attic of a plan (attic-core.js) in PlanBuilder's own 3D view (view3d.js calls app.attic3d at the end
// of a rebuild), in the editor and on the customer's page alike: the floor coloured by headroom, walls and doors cut to the roof, the roof with
// its real valleys, rafters, the stair with its railing, furniture for scale. Nothing here is on the estimate.
import * as THREE from 'three';
import * as C from './attic-core.js';

const COL = { 7: '#2fbf78', 5: '#f7b924', 0: '#a6adbd' };
const OV = 1;   // how far the roof hangs past the walls: looks only
export const SHOW = { roof: 'off', house: true, frame: false, rooms: true, dims: false };

/* the true colours: the film look of the house views made these floors and walls pale */
export function trueLook(v) { v.renderer.toneMapping = THREE.NoToneMapping; v.renderer.toneMappingExposure = 1; v.sun.intensity = 2.1; v.hemi.intensity = 0.75; v.scene.environmentIntensity = 0.38; }
export function installAttic3D(app) { app.attic3d = v => { if (!(app.project && app.project.attic)) return; trueLook(v); drawAttic(v, app.project, app.atticShow || (app.atticShow = { ...SHOW })); }; }

export function drawAttic(v, P, show) {
  const W = C.wallsOf(P), G = W.G, A = C.clean(P.attic), L0 = P.levels.find(l => l.id === 'at-L0'), L1 = C.atticLevel(P); if (!L0 || !L1) return;
  const g0 = v.root.children.find(c => c.userData.levelId === 'at-L0'), g1 = v.root.children.find(c => c.userData.levelId === 'at-L1'), Y = L1.elevation, base = L0.elevation, H = {};
  /* the plain walls, floor and roof of these two levels give way to the attic's own; what a person placed by hand stays */
  const drop = o => { o.traverse(x => { if (x.geometry && !x.geometry.userData.keepGeo) x.geometry.dispose(); }); o.parent.remove(o); };
  [g0, g1].forEach((g, i) => g && g.children.slice().forEach(c => { const k = c.userData.pick; if (!k || k.kind === 'room' || /^at-/.test(k.id) && !(i && k.kind === 'item')) drop(c); }));
  v.root.children.slice().forEach(c => { const k = c.userData.pick; if (k && k.kind === 'roof' && /^at-/.test(k.id)) drop(c); if (c.userData.contact && !A.below) c.visible = false; });
  const grp = k => { const g = new THREE.Group(); g.userData.attic = k; v.root.add(g); return H[k] = g; };
  ['house', 'floor', 'rooms', 'frame', 'roof', 'gable'].forEach(grp); if (g1) { g1.userData.attic = 'rooms'; }
  const mesh = (g, geo, m, pick, cast) => { const o = new THREE.Mesh(geo, m); o.castShadow = cast !== false; o.receiveShadow = true; if (pick) o.userData.pick = pick; g.add(o); return o; };
  const box = (g, x0, x1, y0, y1, z0, z1, m, pick) => { const o = mesh(g, new THREE.BoxGeometry(Math.max(0.01, x1 - x0), Math.max(0.01, y1 - y0), Math.max(0.01, z1 - z0)), m, pick); o.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); return o; };
  const wallM = v.mat('#f4efe2'), trimM = v.mat('#fbfaf6'), woodM = v.mat('#c79a63', { roughness: 0.7 }), sideM = v.productMat(P.settings.exteriorFinishId, '#dcd6c8', 4, { side: THREE.DoubleSide });
  const stairs = C.atticRooms(P).filter(r => C.kindOf(r) === 'stair'), holes = stairs.map(C.roomRect);

  /* the attic floor: a deck, and the headroom colours on it */
  C.floorPieces(G, holes).forEach(q => {
    if (q.hole) return; box(H.floor, q.x + 0.04, q.x + q.w - 0.04, Y - 0.9, Y, q.y + 0.04, q.y + q.d - 0.04, v.mat('#cbb594'));
    const t = mesh(H.floor, new THREE.PlaneGeometry(q.w, q.d), v.mat(G.ready ? COL[q.z] : '#c9ccd2', { roughness: 0.95 }), null, false); t.rotation.x = -Math.PI / 2; t.position.set(q.x + q.w / 2, Y + 0.02, q.y + q.d / 2);
  });
  /* the house below, only when its wall height was given */
  if (A.below) C.outline(G).forEach(e => {
    const t = 0.5, L = Math.hypot(e.b.x - e.a.x, e.b.y - e.a.y), geo = new THREE.BoxGeometry(L, A.below + 1, t); if (sideM.map) v._uvBox(geo, L, A.below + 1, sideM.userData.repeatFt || 4);
    const o = mesh(H.house, geo, sideM); o.position.set((e.a.x + e.b.x) / 2 - e.n.x * t / 2, base + (A.below + 1) / 2 - 0.01, (e.a.y + e.b.y) / 2 - e.n.y * t / 2); o.rotation.y = e.n.x ? Math.PI / 2 : 0;
  });
  if (!G.ready) return showAttic(v, show);

  /* a wall under the roof: pieces between its doors and windows, each cut to the roof line */
  const wall3 = (g, w, t, m, pick, mEdge) => {
    const ang = Math.atan2(w.b.y - w.a.y, w.b.x - w.a.x), dir = { x: Math.cos(ang), y: Math.sin(ang) }, hAt = u => { const p = w.prof; for (let i = 1; i < p.length; i++) if (u <= p[i].u + 1e-6) { const f = (u - p[i - 1].u) / ((p[i].u - p[i - 1].u) || 1); return [p[i - 1].h + (p[i].h - p[i - 1].h) * f, (p[i - 1].z || 0) + ((p[i].z || 0) - (p[i - 1].z || 0)) * f]; } const q = p[p.length - 1]; return [q.h, q.z || 0]; };
    const cuts = [0, w.L].concat(w.holes.flatMap(h => [h.c - h.w / 2, h.c + h.w / 2])).map(u => Math.max(0, Math.min(w.L, u))).sort((a, b) => a - b);
    const piece = (u0, u1, lo, hi) => {
      const us = [u0, u1].concat(w.prof.map(p => p.u).filter(u => u > u0 + 0.01 && u < u1 - 0.01)).sort((a, b) => a - b), top = us.map(u => [u, Math.min(hi == null ? 99 : hi, hAt(u)[0])]), bot = us.map(u => [u, Math.max(lo, hAt(u)[1])]); if (!top.some((p, i) => p[1] - bot[i][1] > 0.02)) return;
      const s = new THREE.Shape(); bot.forEach((p, i) => i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1])); top.reverse().forEach((p, i) => s.lineTo(p[0], Math.max(p[1], bot[bot.length - 1 - i][1] + 0.001)));
      const geo = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false }); geo.translate(0, 0, -t / 2); if (m.map) { const p = geo.attributes.position, uv = [], k = m.userData.repeatFt || 4; for (let i = 0; i < p.count; i++) uv.push(p.getX(i) / k, p.getY(i) / k); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); }
      const o = mesh(g, geo, mEdge ? [m, mEdge] : m, pick); o.position.set(w.a.x, Y, w.a.y); o.rotation.y = -ang;
    };
    for (let i = 0; i + 1 < cuts.length; i++) { const a = cuts[i], b = cuts[i + 1]; if (b - a < 0.02) continue; const h = w.holes.find(q => (a + b) / 2 > q.c - q.w / 2 && (a + b) / 2 < q.c + q.w / 2); if (!h) piece(i ? a : a - (w.ext || 0), i + 2 < cuts.length ? b : b + (w.ext || 0), 0); else { if (h.sill > 0) piece(a, b, 0, h.sill); piece(a, b, h.sill + h.h); } }
    return { ang, dir };
  };
  const pickW = w => ({ kind: 'wall', id: w.id, levelId: L1.id }), og = new THREE.Group(); og.position.y = Y; og.userData.attic = 'rooms'; v.root.add(og); const gg = new THREE.Group(); gg.position.y = Y; H.gable.add(gg);
  W.walls.forEach(w => {
    const gable = w.kind === 'gable', t = gable ? 0.5 : w.kind === 'knee' ? 0.3 : 0.375, dst = gable ? gg : og, ang = Math.atan2(w.b.y - w.a.y, w.b.x - w.a.x), dir = { x: Math.cos(ang), y: Math.sin(ang) };
    if (!gable) wall3(H.rooms, w, t, w.kind === 'knee' ? v.mat('#e4dac4') : wallM, pickW(w), v.mat('#b9ae98'));
    w.holes.forEach(h => {
      const nat = h.type === 'single' || h.type === 'window' || h.type === 'opening', o = { id: h.id, type: h.type === 'window' ? 'window' : h.type === 'single' ? 'door' : 'opening', productId: h.type === 'single' ? 'dr-int-2-4' : '', width: h.w, height: h.h, sill: h.sill, hinge: 'left', flip: false };
      const at = gable ? { ...w, a: { x: w.a.x - w.n.x * t / 2, y: w.a.y - w.n.y * t / 2 } } : w; v.buildOpening({ o, u0: h.c - h.w / 2, u1: h.c + h.w / 2 }, at, ang, dir, t, h.sill + h.h, dst, L1, null);
      if (nat) return; const n = h.type === 'double' ? 2 : 4, lw = (h.w - 0.3) / n, pv = new THREE.Group(); pv.position.set(w.a.x + dir.x * h.c, 0, w.a.y + dir.y * h.c); pv.rotation.y = -ang; dst.add(pv);
      for (let i = 0; i < n; i++) { const lf = mesh(pv, new THREE.BoxGeometry(lw - 0.03, h.h - 0.2, 0.12), v.mat('#f5f5f0', { roughness: 0.45 }), pickW(w)); lf.position.set(-h.w / 2 + 0.15 + lw * (i + 0.5), (h.h - 0.2) / 2, h.type === 'bifold' ? (i % 2 ? 0.16 : 0.1) : 0); if (h.type === 'bifold') lf.rotation.y = i % 2 ? -0.35 : 0.35; const kn = mesh(pv, new THREE.SphereGeometry(0.07, 10, 8), v.mat('#b9b5ad', { metalness: 0.9, roughness: 0.3 })); if (h.type === 'double' ? true : i === 1 || i === 2) kn.position.set(-h.w / 2 + 0.15 + lw * (i + 0.5) + (i < n / 2 ? 1 : -1) * (lw / 2 - 0.2), 3, 0.16); else pv.remove(kn); }
    });
  });
  /* gable triangles and upright pieces of the outside */
  C.gableWalls(G).forEach(w => { const u = W.walls.find(x => x.kind === 'gable' && x.on === (w.sec === 'main' ? w.side : w.sec) && Math.abs(w.n.x) === Math.abs(x.n.x) && w.gable), dx = u ? Math.hypot(u.a.x - w.a.x, u.a.y - w.a.y) : 0, t = 0.5; wall3(H.gable, { a: { x: w.a.x - w.n.x * t / 2, y: w.a.y - w.n.y * t / 2 }, b: { x: w.b.x - w.n.x * t / 2, y: w.b.y - w.n.y * t / 2 }, L: w.L, prof: w.prof.map(p => ({ u: p.u, h: p.z1, z: p.z0 })), holes: u ? u.holes.map(h => ({ ...h, c: h.c + dx })) : [] }, t, sideM); });
  /* roof */
  const roofId = (P.roofs || []).find(r => /^at-/.test(r.id)), roofM = v.productMat(roofId && roofId.materialId || 'rf-arch-shingle', '#4d4f52', 3, { side: THREE.DoubleSide, roughness: 0.9 }), pos = [], uv = [], rep = (roofM.userData && roofM.userData.repeatFt) || 3;
  C.roofFaces(G, OV).forEach(f => { const g = Math.hypot(f.ax, f.ay) || 1, ex = f.ax / g, ey = f.ay / g, k = Math.sqrt(1 + g * g), P3 = p => { pos.push(p.x, Y + p.z + 0.35, p.y); uv.push((p.x * -ey + p.y * ex) / rep, (p.x * ex + p.y * ey) * k / rep); }; for (let i = 1; i + 1 < f.pts.length; i++) { P3(f.pts[0]); P3(f.pts[i]); P3(f.pts[i + 1]); } });
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); rg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); rg.computeVertexNormals(); mesh(H.roof, rg, roofM, { kind: 'roof', id: roofId ? roofId.id : 'at-r-main', levelId: 'at-L0' });
  /* rafters every 2 ft (to read the roof, not a framing plan) and the ridges */
  const sticks = [], stick = (a, b, w, h) => sticks.push([a, b, w, h]);
  C.roofFaces(G, 0).forEach(f => {
    const g = Math.hypot(f.ax, f.ay) || 1, px = -f.ay / g, py = f.ax / g, cs = f.pts.map(p => p.x * px + p.y * py), lo = Math.min(...cs), hi = Math.max(...cs);
    for (let c = Math.ceil((lo + 0.05) / 2) * 2; c < hi - 0.05; c += 2) { const X = []; f.pts.forEach((p, i) => { const q = f.pts[(i + 1) % f.pts.length], a = cs[i] - c, b = cs[(i + 1) % cs.length] - c; if ((a < 0) !== (b < 0)) { const t = a / (a - b); X.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, z: p.z + (q.z - p.z) * t }); } }); if (X.length === 2) stick(X[0], X[1], 0.14, 0.5); }
    f.pts.forEach((p, i) => { const q = f.pts[(i + 1) % f.pts.length]; if (Math.abs(p.z - q.z) < 1e-4 && p.z > G.eave + 0.2 && Math.hypot(p.x - q.x, p.y - q.y) > 0.4) stick(p, q, 0.14, 0.75); });
  });
  if (sticks.length) { const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), woodM, sticks.length), d = new THREE.Object3D(); im.castShadow = true; sticks.forEach(([a, b, w, h], i) => { const A3 = new THREE.Vector3(a.x, Y + a.z - h / 2 + 0.1, a.y), B3 = new THREE.Vector3(b.x, Y + b.z - h / 2 + 0.1, b.y); d.position.copy(A3).add(B3).multiplyScalar(0.5); d.up.set(0, 1, 0); d.lookAt(B3); d.scale.set(w, h, A3.distanceTo(B3)); d.updateMatrix(); im.setMatrixAt(i, d.matrix); }); H.frame.add(im); }
  /* stairs: treads down into the opening and a railing round it */
  const rise = A.below ? A.below + 1 : null;
  stairs.forEach(r => {
    const q = C.roomRect(r), up = C.stairUp(G, r), v0 = up === 'front' || up === 'back', run = v0 ? q.d : q.w, wide = v0 ? q.w : q.d, tr = 10 / 12, fit = Math.max(1, Math.floor(run / tr + 1e-6)), n = rise ? Math.min(fit, Math.max(2, Math.ceil(rise * 12 / 7.75) - 1)) : Math.min(fit, 4), dy = rise ? rise / Math.ceil(rise * 12 / 7.75) : 7.75 / 12, pk = { kind: 'room', id: r.id, levelId: L1.id };
    for (let i = 0; i < n; i++) { const y1 = Y - dy * (i + 1), s0 = tr * i, s1 = tr * (i + 1), lo = up === 'front' ? q.y + q.d - s1 : up === 'back' ? q.y + s0 : up === 'right' ? q.x + q.w - s1 : q.x + s0, hi = lo + tr; if (v0) box(H.rooms, q.x + 0.1, q.x + q.w - 0.1, y1 - dy, y1, lo, hi, i % 2 ? woodM : v.mat('#d4ab78'), pk); else box(H.rooms, lo, hi, y1 - dy, y1, q.y + 0.1, q.y + q.d - 0.1, i % 2 ? woodM : v.mat('#d4ab78'), pk); }
    void wide; C.railLines(r, up, W.walls).forEach(e => { const L = Math.hypot(e.b.x - e.a.x, e.b.y - e.a.y), h = Math.abs(e.a.y - e.b.y) < 1e-6, np = Math.max(1, Math.round(L / 0.4)); box(H.rooms, e.a.x - (h ? 0 : 0.1), e.b.x + (h ? 0 : 0.1), Y + 2.9, Y + 3.05, e.a.y - (h ? 0.1 : 0), e.b.y + (h ? 0.1 : 0), woodM, pk); for (let i = 0; i <= np; i++) { const x = e.a.x + (e.b.x - e.a.x) * i / np, y = e.a.y + (e.b.y - e.a.y) * i / np, w = i === 0 || i === np ? 0.13 : 0.045; box(H.rooms, x - w, x + w, Y, Y + 2.95, y - w, y + w, i === 0 || i === np ? woodM : trimM, pk); } });
  });
  /* a room can be picked in the 3D; its outline shows on the coloured floor */
  C.atticRooms(P).forEach(r => { if (C.kindOf(r) === 'stair') return; const q = C.roomRect(r), m = v.mat('#ffffff', { opacity: 0.09 }); m.depthWrite = false; const o = mesh(H.rooms, new THREE.PlaneGeometry(q.w - 0.1, q.d - 0.1), m, { kind: 'room', id: r.id, levelId: L1.id }, false); o.rotation.x = -Math.PI / 2; o.position.set(q.x + q.w / 2, Y + 0.05, q.y + q.d / 2); });
  /* furniture for scale, and the HVAC unit */
  const fg = new THREE.Group(); fg.position.y = Y; H.rooms.add(fg); const none = { kind: 'furn', id: '' };
  C.contents(P, W).furniture.forEach((f, i) => { const n0 = fg.children.length; v.buildItem({ id: 'at-x-' + i, productId: f.id, x: f.x, y: f.y, rot: f.rot, w: f.w, d: f.d, h: f.h, elev: 0 }, fg, L1); fg.children.slice(n0).forEach(c => c.traverse(o => { delete o.userData.pick; })); });
  void none; C.atticRooms(P).filter(r => C.kindOf(r) === 'hvac').forEach(r => { const q = C.roomRect(r), w = Math.min(2, q.w * 0.6), d = Math.min(2, q.d * 0.6), h = Math.min(4.5, Math.max(1.5, C.headroom(G, q.x + q.w / 2, q.y + q.d / 2) - 1)); box(H.rooms, q.x + (q.w - w) / 2, q.x + (q.w + w) / 2, Y + 0.05, Y + h, q.y + (q.d - d) / 2, q.y + (q.d + d) / 2, v.mat('#aab2ba', { metalness: 0.4, roughness: 0.4 })); });
  showAttic(v, show);
}

/* Roof: 'solid' | 'ghost' | 'off'; the four ticks. Called again without drawing anything new. */
export function showAttic(v, show) {
  const S = Object.assign({}, SHOW, show), ghost = {};
  v.root.children.forEach(g => {
    const k = g.userData.attic; if (!k) return;
    if (k === 'roof' || k === 'gable') {
      g.visible = k === 'gable' ? S.house || S.roof !== 'off' : S.roof !== 'off'; const see = S.roof === 'ghost';
      g.traverse(o => { if (!o.isMesh) return; if (o.userData._solid === undefined) { o.userData._solid = o.material; o.userData._cast = o.castShadow; } const m = o.userData._solid, one = x => ghost[x.uuid + k] = ghost[x.uuid + k] || Object.assign(x.clone(), { transparent: true, opacity: k === 'gable' ? 0.42 : 0.38, depthWrite: false }); o.material = !see || (m.transparent) ? m : Array.isArray(m) ? m.map(one) : one(m); o.castShadow = see ? false : o.userData._cast; o.renderOrder = see ? 5 : 0; });
    } else g.visible = k === 'house' ? S.house : k === 'frame' ? S.frame : k === 'rooms' ? S.rooms : true;
  });
  v._shadowDirty = true;
}
/* put the camera where every corner is in the frame, whatever the shape of the screen: dir = where it looks from (one length) */
export function frameBox(v, cor, dir, ms) {
  const cam = new THREE.PerspectiveCamera(v.camera.fov, v.camera.aspect || 1, 0.1, 5000), tgt = new THREE.Box3().setFromPoints(cor).getCenter(new THREE.Vector3());
    let r = 20; for (let k = 0; k < 3; k++) {
      let lo = 4, hi = 2000, bb; for (let i = 0; i < 26; i++) { r = (lo + hi) / 2; cam.position.copy(tgt).addScaledVector(dir, r); cam.lookAt(tgt); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); const q = cor.map(p => p.clone().project(cam)), front = cor.every(p => p.clone().applyMatrix4(cam.matrixWorldInverse).z < -0.5); bb = [Math.min(...q.map(p => p.x)), Math.max(...q.map(p => p.x)), Math.min(...q.map(p => p.y)), Math.max(...q.map(p => p.y))]; if (front && bb[1] - bb[0] < 1.86 && bb[3] - bb[2] < 1.8) hi = r; else lo = r; }
      const h = Math.tan(cam.fov * Math.PI / 360) * r, right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1); tgt.addScaledVector(right, (bb[0] + bb[1]) / 2 * h * cam.aspect).addScaledVector(up, (bb[2] + bb[3]) / 2 * h);
    }
    v.controls.minDistance = r * 0.12; v.controls.maxDistance = r * 2.2; v.flyTo(tgt.clone().addScaledVector(dir, r), tgt, ms || 0);
}
