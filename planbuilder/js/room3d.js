// room3d.js — patch ROOMDESIGN: looking at a kitchen or a bath. The walls between you and the room step out of the way (with what hangs on them),
// the opening view looks at the side with the most on it, and every wall can be looked at straight on. Used by PlanBuilder and the customer page.
import * as THREE from 'three';
import { frameBox } from './attic3d.js';
import { bbox, centroid, polyArea } from './geom.js';
import { findProduct } from './catalog.js';
import { wallViews } from './room-core.js';

const cross = (p, q, a, b) => { const o = (u, v, w) => (v.x - u.x) * (w.y - u.y) - (v.y - u.y) * (w.x - u.x); return o(p, q, a) * o(p, q, b) <= 1e-9 && o(a, b, p) * o(a, b, q) <= 1e-9; };
/* the room to look at: the one asked for, else the one with the most kitchen and bath pieces, else the biggest */
export function focusRoom(P, catalog, id) {
  let best = null; P.levels.forEach((l, li) => l.rooms.filter(r => !r.outdoor && r.phase !== 'demo').forEach(r => { const b = bbox(r.points), n = l.items.filter(i => (i.look || (findProduct(catalog, i.productId) || {}).rk) && i.x > b.x && i.x < b.x + b.w && i.y > b.y && i.y < b.y + b.h).length, s = (r.id === id ? 1e6 : 0) + n * 1000 + polyArea(r.points) / 100; if (!best || s > best.s) best = { level: l, li, room: r, n, s }; })); return best;
}
/* light for being inside: softer sun, more of the room's own light, true colors */
export function roomLight(v) { v.renderer.toneMapping = THREE.ACESFilmicToneMapping; v.renderer.toneMappingExposure = 1.02; v.sun.intensity = 1.55; v.hemi.color.set('#ffffff'); v.hemi.groundColor.set('#cfc6b8'); v.hemi.intensity = 0.95; v.scene.environmentIntensity = 0.62; }

export function installRoom3D(v, app) {
  const S = v.dollhouse = { on: false, room: null, list: [], level: null };
  S.collect = () => {
    S.list = []; const F = S.on && app.project ? focusRoom(app.project, app.catalog, S.id) : null; S.f = F; if (!F) return; const l = F.level, g = v.root.children.find(c => c.userData.levelId === l.id); if (!g) return; v.root.children.forEach(o => { if (o.userData.L3 === 'site' || o.userData.site || o.userData.contact) o.visible = !!v.walk; }); S.pts = F.room.points.concat([centroid(F.room.points)]); S.c = centroid(F.room.points); const W = new Map(l.walls.map(w => [w.id, w]));
    const wallOf = it => { if (it.run) { const r = (l.runs || []).find(q => q.id === it.run); return r && r.kind !== 'island' ? W.get(r.wall) || null : null; } let best = null; l.walls.forEach(w => { const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1, nx = -(w.b.y - w.a.y) / L, ny = (w.b.x - w.a.x) / L, d = Math.abs((it.x - w.a.x) * nx + (it.y - w.a.y) * ny), u = ((it.x - w.a.x) * (w.b.x - w.a.x) + (it.y - w.a.y) * (w.b.y - w.a.y)) / L; if (u < -0.5 || u > L + 0.5) return; if (d < it.d / 2 + 0.5 && (!best || d < best.d)) best = { w, d }; }); return best && best.w; };
    const near = o => { let b = null; l.walls.forEach(w => { const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1, d = Math.abs((o.position.x - w.a.x) * (w.b.y - w.a.y) - (o.position.z - w.a.y) * (w.b.x - w.a.x)) / L, u = ((o.position.x - w.a.x) * (w.b.x - w.a.x) + (o.position.z - w.a.y) * (w.b.y - w.a.y)) / L; if (d < 0.5 && u > -0.2 && u < L + 0.2 && Math.abs(Math.sin(o.rotation.y + Math.atan2(w.b.y - w.a.y, w.b.x - w.a.x))) < 0.1 && (!b || d < b.d)) b = { w, d }; }); return b && b.w; };
    g.children.forEach(o => { if (o.userData.fao) { o.visible = !!v.walk; return; } if (o.userData.base) { const w = near(o); if (w) S.list.push({ o, w }); return; } const k = o.userData.pick; if (!k) return; if (k.kind === 'wall') { const w = W.get(k.id); if (w) S.list.push({ o, w }); } else if (k.kind === 'opening') { const q = l.openings.find(x => x.id === k.id), w = q && W.get(q.wallId); if (w) S.list.push({ o, w }); } else if (k.kind === 'item') { const it = l.items.find(x => x.id === k.id); if (!it) return; if (S.wall) { const F2 = S.wall.F, q = (it.x - F2.o.x) * F2.n.x + (it.y - F2.o.y) * F2.n.y; if (q - Math.min(it.w, it.d) / 2 > 3.2) { o.visible = false; return; } } const p = findProduct(app.catalog, it.productId) || {}; o.children.forEach(m => { if (!m.userData.side) return; const a = it.rot * Math.PI / 180, ax = { b: [0, -1], f: [0, 1], l: [-1, 0], r: [1, 0] }[m.userData.side], nx = ax[0] * Math.cos(a) - ax[1] * Math.sin(a), ny = ax[0] * Math.sin(a) + ax[1] * Math.cos(a), h = ax[0] ? it.w / 2 : it.d / 2, cx = it.x + nx * h, cy = it.y + ny * h; S.list.push({ o: m, w: { a: { x: cx + ny * 2, y: cy - nx * 2 }, b: { x: cx - ny * 2, y: cy + nx * 2 } }, n: [nx, ny, cx, cy] }); }); if (p.objType === 'shower' || p.objType === 'tub') return; const top = (it.elev || 0) + it.h; if (top > 4.2 && !/pend|lin|chand|flush/.test(it.productId)) { const w = wallOf(it); if (w) S.list.push({ o, w }); } } });
  };
  S.apply = () => { const c = v.camera.position; let ch = false; S.list.forEach(q => { let hide = false; if (S.on && !v.walk) { if (q.n) hide = (c.x - q.n[2]) * q.n[0] + (c.z - q.n[3]) * q.n[1] > 0; else { const w = q.w, sd = p => (w.b.x - w.a.x) * (p.y - w.a.y) - (w.b.y - w.a.y) * (p.x - w.a.x), cam = { x: c.x, y: c.z }, s0 = sd(S.c), s1 = sd(cam); if (s0 * s1 < 0) { const ex = 0.3 / (Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1), a = { x: w.a.x - (w.b.x - w.a.x) * ex, y: w.a.y - (w.b.y - w.a.y) * ex }, b = { x: w.b.x + (w.b.x - w.a.x) * ex, y: w.b.y + (w.b.y - w.a.y) * ex }; hide = S.pts.some(p => cross(cam, p, a, b)); if (!hide) { const far = p => sd(p) * s0 > 0; hide = S.pts.every(far) && Math.abs(s0) < 1e9 && onEdge(w); } } } } if (hide !== !!q.hid) { q.hid = hide; q.o.visible = !hide; ch = true; } }); if (ch) v._shadowDirty = true; };
  const onEdge = w => { const P = S.f.room.points, m = { x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 }; return P.some((a, i) => { const b = P[(i + 1) % P.length], L = Math.hypot(b.x - a.x, b.y - a.y) || 1; return Math.abs((b.x - a.x) * (m.y - a.y) - (b.y - a.y) * (m.x - a.x)) / L < 0.3 && Math.abs((b.x - a.x) * (w.b.y - w.a.y) - (b.y - a.y) * (w.b.x - w.a.x)) < 0.02 * L * Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y); }); };
  const r0 = v.render.bind(v); v.render = c => { if (S.on && S.list.length) S.apply(); return r0(c); }; const b0 = v.rebuild.bind(v); v.rebuild = () => { b0(); S.collect(); if (S.on) v.render(); }; const l0 = v._applyLook.bind(v); v._applyLook = () => { const r = l0(); if (S.on && !v.opts.studio && !v.opts.holo) { roomLight(v); if (!v.walk) { v.sky.visible = v.ground.visible = v.darkGround.visible = v.editGrid.visible = false; v.scene.background = S.back || (S.back = new THREE.Color('#e9e6e0')); v.scene.fog.near = 5000; v.scene.fog.far = 9000; } } return r; };
  S.set = (on, id) => { S.on = !!on; if (id !== undefined) S.id = id; v.rebuild(); };
  return S;
}
const box = F => { const b = bbox(F.room.points), y = F.level.elevation, h = F.room.height || F.level.height || 9; return { x0: b.x, x1: b.x + b.w, z0: b.y, z1: b.y + b.h, y0: y, y1: y + h }; };
const corners = b => [b.x0, b.x1].flatMap(x => [b.y0, b.y1].flatMap(y => [b.z0, b.z1].map(z => new THREE.Vector3(x, y, z))));
/* where to stand first: looking at the wall with the most on it, from the side that also shows the next best one */
export function bestSide(P, F, catalog) {
  const V = wallViews(P, F.level, F.room, catalog).map(w => ({ w, s: w.items.reduce((a, o) => a + (o.face ? o.hw * 2 * Math.min(9, o.it.h) * (o.q.v < 4 ? 1 : 0.3) : 0), 0) + w.holes.filter(h => !h.door).length * 6 })).sort((a, b) => b.s - a.s); if (!V.length) return { x: 0.6, y: 1 }; const A = V[0].w.n, B = V.find(q => Math.abs(q.w.n.x * A.x + q.w.n.y * A.y) < 0.3); const k = B ? (B.s > V[0].s * 0.25 ? 0.72 : 0.5) : 0; return { x: A.x + (B ? B.w.n.x * k : 0), y: A.y + (B ? B.w.n.y * k : 0) };
}
export function roomFit(v, P, catalog, how, ms, id) {
  if (v.dollhouse && v.dollhouse.wall) { v.dollhouse.wall = null; v.rebuild(); }
  const F = focusRoom(P, catalog, id); if (!F) return false; const b = box(F), tall = v.camera.aspect < 0.95;
  if (how === 'top') { const wide = b.x1 - b.x0 > b.z1 - b.z0; frameBox(v, corners({ ...b, y1: b.y0 + 3 }), new THREE.Vector3(tall && wide ? -0.001 : 0, 1, tall && wide ? 0 : 0.001), ms); return true; }
  const d = bestSide(P, F, catalog); frameBox(v, corners({ ...b, y1: b.y1 - 0.5 }), new THREE.Vector3(d.x, tall ? 0.85 : 0.62, d.y).normalize(), ms); return true;
}
/* straight at one wall, from inside the room */
export function wallFit(v, P, catalog, i, ms, id) {
  const F = focusRoom(P, catalog, id); if (!F) return null; const V = wallViews(P, F.level, F.room, catalog), w = V.find(q => q.i === i) || V[0]; if (!w) return null; if (v.dollhouse) { v.dollhouse.wall = w; v.rebuild(); } const p = (u, y, z) => new THREE.Vector3(w.F.o.x + w.F.d.x * u + w.F.n.x * z, F.level.elevation + y, w.F.o.y + w.F.d.y * u + w.F.n.y * z), c = [p(w.u0, 0, 0), p(w.u1, 0, 0), p(w.u0, w.H, 0), p(w.u1, w.H, 0), p(w.u0, 0, 2), p(w.u1, 0, 2)]; frameBox(v, c, new THREE.Vector3(w.n.x, 0.06, w.n.y).normalize(), ms); return w;
}
