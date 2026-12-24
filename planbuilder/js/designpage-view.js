// designpage-view.js — patch ATTICPLAN: what runs inside the customer's design page (bundled with the 3D into vendor/designpage.js by
// tools/build_designpage.mjs; PlanBuilder writes it into the page, so the page needs nothing else). PlanBuilder's own 3D view draws the plan;
// this file keeps the model filling the frame on a small base, and the labels from covering each other. Nothing is saved, sent or loaded.
import * as THREE from 'three';
import { View3D } from './view3d.js';
import { installAttic3D, showAttic, frameBox, trueLook } from './attic3d.js';
import * as C from './attic-core.js';
import { DEFAULT_CATALOG } from './catalog.js';
import { installRoom3D, roomFit, wallFit, walkIn, focusRoom } from './room3d.js';
import { clearSize } from './room-core.js';
import { swatchUrl } from './tilelook.js';
import { swatch as odSwatch } from './outdoortex.js';   // patch OUTDOOR
import { yardView } from './outdoorcam.js';
import { modelUrl } from './roomthumb.js';

export function start(M) {
  const el = document.getElementById('m3d'), box = document.getElementById('lbs'), $$ = q => [...document.querySelectorAll(q)], none = () => {}, at = M.kind === 'attic';
  let P = M.model; const LK = (M.looks || []).map((k, i) => (i ? k.model : P));
  /* the pictures of the materials are drawn here, so the page stays small */
  $$('.mats img[data-m]').forEach(im => { const k = im.dataset.kind; im.src = k === 'metal' ? swatchUrl(null, 'metal', { metal: im.dataset.m }) : k === 'model' ? modelUrl(DEFAULT_CATALOG.find(p => p.id === im.dataset.m), {}, DEFAULT_CATALOG) : swatchUrl(DEFAULT_CATALOG.find(p => p.id === im.dataset.m), k, { lay: im.dataset.lay || '', metal: im.dataset.metal || '', hw: im.dataset.hw || '' }); if (!im.getAttribute('src')) im.remove(); });
  $$('.mats img[data-od]').forEach(im => { const q = DEFAULT_CATALOG.find(p => p.id === im.dataset.od), u = odSwatch(q, 220, 4) || (q && /^(ctr|cnt)/.test(q.id) ? swatchUrl(q, 'slab') : ''); if (u) im.src = u; else im.remove(); });   /* patch OUTDOOR */
  const app = { project: P, catalog: DEFAULT_CATALOG, level: P.levels[0], selection: null, customer: true, plan: { drawSoon: none }, select: none, pickFrom3D: k => { if (k && k.kind === 'item' && v) v.openItem(k.id); }, commit: none, atticShow: { roof: 'off', house: true, frame: false, rooms: true } };
  let v; try { v = new View3D(el, app); } catch (e) { const d = document.createElement('div'); d.className = 'no3d'; d.textContent = 'This phone or computer cannot show the 3D model. The plan is described below.'; el.append(d); return null; }
  v._aoWanted = false; v.lookDir = -1;   /* a finger pulls the room around, like a street picture */ v.visible = true; if (at) installAttic3D(app);
  /* a small round base under the model and a plain sky, not a field to the horizon */
  const sky = document.createElement('canvas'); sky.width = 4; sky.height = 256; const x = sky.getContext('2d'), gr = x.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#bdd4ec'); gr.addColorStop(1, '#eef3f8'); x.fillStyle = gr; x.fillRect(0, 0, 4, 256); const skyT = new THREE.CanvasTexture(sky); skyT.colorSpace = THREE.SRGBColorSpace;
  const look0 = v._applyLook.bind(v); v._applyLook = () => { look0(); v.sky.visible = v.ground.visible = v.darkGround.visible = v.editGrid.visible = false; v.scene.background = skyT; v.scene.fog.near = 5000; v.scene.fog.far = 9000; trueLook(v); return false; };
  const disc = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: '#9cc47c', roughness: 1 })); disc.receiveShadow = true; v.scene.add(disc);
  const plate = (w, d) => { const s = new THREE.Shape(), r = Math.min(5, w / 4, d / 4), a = w / 2, b = d / 2; s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.quadraticCurveTo(a, -b, a, -b + r); s.lineTo(a, b - r); s.quadraticCurveTo(a, b, a - r, b); s.lineTo(-a + r, b); s.quadraticCurveTo(-a, b, -a, b - r); s.lineTo(-a, -b + r); s.quadraticCurveTo(-a, -b, -a + r, -b); return new THREE.ExtrudeGeometry(s, { depth: 0.5, bevelEnabled: false }).rotateX(-Math.PI / 2); };
  const D = M.rooms ? installRoom3D(v, app) : null, pad = document.getElementById('pad'); if (D) { D.on = !!M.inside; D.id = M.rooms[0].id; }
  app.onWalk = on => { if (pad) pad.hidden = !on; }; if (pad) pad.querySelectorAll('button').forEach(b => { const k = b.dataset.k, off = () => v._keys.delete(k); b.addEventListener('pointerdown', e => { e.preventDefault(); v._keys.add(k); }); ['pointerup', 'pointerleave', 'pointercancel'].forEach(t => b.addEventListener(t, off)); b.addEventListener('contextmenu', e => e.preventDefault()); });
  const S = { roof: M.out ? 'solid' : 'off', cam: M.out && !M.rooms ? 'yard' : '3d', floor: P.levels.length - 1, names: !(D && M.inside) && !M.out, dims: false, look: 0, room: 0 }, dims = new THREE.Group(); v.scene.add(dims); let B = null;
  function build() {
    v.opts.showRoof = !at && S.roof !== 'off' && S.floor === P.levels.length - 1; v.opts.upTo = at ? -1 : S.floor; v.rebuild();
    if (!at && S.roof === 'ghost') v.root.children.forEach(g => { const k = g.userData.pick; if (k && k.kind === 'roof') g.traverse(o => { if (o.isMesh) { o.material = Object.assign(o.material.clone(), { transparent: true, opacity: 0.35, depthWrite: false }); o.castShadow = false; } }); });
    measure(); labels();
  }
  /* the box of the building itself (the base and the roof choice do not move the camera) */
  function measure() {
    const b = new THREE.Box3(); if (at) { const G = C.shape(P.attic), F = C.figures(G), L0 = P.levels[0], L1 = C.atticLevel(P); if (G.box) { const r = G.box; b.min.set(r.x - 1, P.attic.below ? L0.elevation : L1.elevation - 1, r.y - 1); b.max.set(r.x + r.w + 1, L1.elevation + (S.roof === 'off' ? Math.min(F.peak || 8, 8) : F.peak || 8), r.y + r.d + 1); } }
    const fr = D && D.on && focusRoom(P, DEFAULT_CATALOG, D.id), fc = fr && clearSize(fr.level, fr.room); if (fr) { const X = fr.room.points.map(p => p.x), Z = fr.room.points.map(p => p.y); b.min.set(Math.min(...X), fr.level.elevation, Math.min(...Z)); b.max.set(Math.max(...X), fr.level.elevation + (fr.room.height || fr.level.height || 9), Math.max(...Z)); } disc.visible = !fr && !M.out;
    if (b.isEmpty()) v.root.children.forEach(o => { if (!o.userData.contact) b.expandByObject(o); }); if (b.isEmpty()) b.set(new THREE.Vector3(-5, 0, -5), new THREE.Vector3(5, 5, 5)); B = b;
    const c = b.getCenter(new THREE.Vector3()), z = b.getSize(new THREE.Vector3()); disc.geometry.dispose(); disc.geometry = plate(z.x + 6, z.z + 6); disc.position.set(c.x, b.min.y - 0.55, c.z); v._fitShadows(c, z);
    dims.clear(); if (M.nodims) { S.dims = false; dims.userData.t = []; return; } const pts = [], y = b.min.y + 0.1, off = 2, w = at && C.shape(P.attic).box, X0 = w ? w.x : b.min.x, X1 = w ? w.x + w.w : b.max.x, Z0 = w ? w.y : b.min.z, Z1 = w ? w.y + w.d : b.max.z; const line = (a, q) => pts.push(new THREE.Vector3(...a), new THREE.Vector3(...q));
    line([X0, y, Z1 + off], [X1, y, Z1 + off]); [X0, X1].forEach(q => line([q, y, Z1 + off - 0.7], [q, y, Z1 + off + 0.7])); line([X1 + off, y, Z0], [X1 + off, y, Z1]); [Z0, Z1].forEach(q => line([X1 + off - 0.7, y, q], [X1 + off + 0.7, y, q]));
    dims.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#0b1f4b' }))); dims.visible = S.dims;
    dims.userData.t = [[(X0 + X1) / 2, y, Z1 + off, C.feet(fc ? fc.w : X1 - X0)], [X1 + off, y, (Z0 + Z1) / 2, C.feet(fc ? fc.d : Z1 - Z0)]]; if (at) { const F = C.figures(C.shape(P.attic)), G = C.shape(P.attic), m = G.A.main; if (F.peak) dims.userData.t.push([m.w / 2, C.atticLevel(P).elevation + Math.min(F.peak, S.roof === 'off' ? 9 : F.peak), m.d / 2, C.feet(F.peak) + ' at the ridge']); }
  }
  /* put the camera where the whole model fills the frame, whatever the shape of the screen */
  function fit(ms) {
    if (M.out && !v.walk && !(D && D.on) && /^(yard|in|top)$/.test(S.cam) && yardView(v, P, ms, S.cam)) return;   /* patch OUTDOOR */
    if (D && D.on && !v.walk) { const m = /^w(\d+)$/.exec(S.cam); if (m) wallFit(v, P, DEFAULT_CATALOG, +m[1], ms, D.id); else if (S.cam !== 'walk') roomFit(v, P, DEFAULT_CATALOG, S.cam === 'top' ? 'top' : '3d', ms, D.id); return; } if (v.walk) return;
    const cor = []; [B.min.x, B.max.x].forEach(a => [B.min.z, B.max.z].forEach(d => { cor.push(new THREE.Vector3(a, B.max.y, d), new THREE.Vector3(a + Math.sign(a - (B.min.x + B.max.x) / 2) * 2.4, B.min.y - 0.6, d + Math.sign(d - (B.min.z + B.max.z) / 2) * 2.4)); })); if (S.dims) cor.push(new THREE.Vector3(B.max.x + 3, B.min.y, B.max.z + 3));
    const cam = v.camera, tall = cam.aspect < 0.95, wide = B.max.x - B.min.x > B.max.z - B.min.z; let dir;
    if (S.cam === 'top') dir = new THREE.Vector3(tall && wide ? -0.001 : 0, 1, tall && wide ? 0 : 0.001); else { const f = [tall ? (wide ? 1 : 0.35) : -0.5, tall ? (wide ? 0.5 : 1) : 1], [ox, oz] = at ? f : v._toFront(f[0], f[1]); dir = new THREE.Vector3(ox, at && S.roof === 'off' ? 1.45 : 0.8, oz); } dir.normalize();
    frameBox(v, cor, dir, ms);
  }
  /* labels: biggest room first; one that would cover another moves a little, then drops its size, then waits until there is room for it */
  let L = []; const V = new THREE.Vector3();
  function labels() {
    box.textContent = ''; L = []; const add = (p, n, small, cls, a) => { const d = document.createElement('div'); d.className = 'lb' + (cls ? ' ' + cls : ''); d.textContent = n; let k = null; if (small) { k = document.createElement('small'); k.textContent = small; d.append(k); } box.append(d); const w = d.offsetWidth, h = d.offsetHeight; let w1 = w, h1 = h; if (k) { k.style.display = 'none'; w1 = d.offsetWidth; h1 = d.offsetHeight; k.style.display = ''; } L.push({ d, k, p, w, h, w1, h1, a }); };
    if (S.dims) (dims.userData.t || []).forEach(t => add(t.slice(0, 3), t[3], '', 'dim', 1e9));
    if (S.names && (S.roof !== 'solid' || S.cam === 'none')) M.labels.forEach(q => { if (v.walk || (D && D.on && q.r !== D.id)) return; if (!(D && D.on)) if (at ? !app.atticShow.rooms : (S.floor === P.levels.length - 1 ? false : q.l > S.floor)) return; const e = P.levels[q.l]; if (!e) return; if (!at && !q.o && q.l < S.floor && P.levels.slice(q.l + 1, S.floor + 1).some(l => l.rooms.length)) return; add([q.x, e.elevation + (at ? 1 : q.o ? 0.4 : 3), q.y], q.n, q.s, '', q.a); });
    L.sort((a, b) => b.a - a.a); layout();
  }
  function layout() {
    if (!L.length) return; const W = el.clientWidth, H = el.clientHeight, put = [], free = (x, y, w, h) => x > 2 && y > 2 && x + w < W - 2 && y + h < H - 2 && !put.some(q => x < q[0] + q[2] + 3 && x + w + 3 > q[0] && y < q[1] + q[3] + 3 && y + h + 3 > q[1]);
    L.forEach(o => {
      V.set(...o.p).project(v.camera); const cx = (V.x + 1) / 2 * W, cy = (1 - V.y) / 2 * H; let hit = null;
      if (V.z < 1 && cx > -20 && cx < W + 20 && cy > -20 && cy < H + 20) for (const [w, h, big] of o.k ? [[o.w, o.h, 1], [o.w1, o.h1, 0]] : [[o.w, o.h, 1]]) { for (const [dx, dy] of [[0, 0], [0, -h * 0.7], [0, h * 0.7], [-w * 0.4, 0], [w * 0.4, 0], [0, -h * 1.2], [0, h * 1.2]]) { const x = Math.max(3, Math.min(W - w - 3, cx - w / 2 + dx)), y = cy - h / 2 + dy; if (free(x, y, w, h)) { hit = [x, y, w, h, big]; break; } } if (hit) break; }
      o.d.style.visibility = hit ? 'visible' : 'hidden'; if (!hit) return; put.push(hit); if (o.k) o.k.style.display = hit[4] ? '' : 'none'; o.d.style.transform = 'translate(' + Math.round(hit[0]) + 'px,' + Math.round(hit[1]) + 'px)';
    });
  }
  const render0 = v.render.bind(v); v.render = c => { render0(c); layout(); };
  const press = (g, val) => $$('[data-seg="' + g + '"] button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === String(val))));
  /* a kitchen or a bath: into the room, straight at a wall, stand in it, another look, another room */
  function roomCam(val) {
    if (v.walk && val !== 'walk') { v.toggleWalk(false); } const inn = M.inside || (val !== '3d' && !(val === 'top' && !D.on)); S.cam = val; if (D.on !== inn) { D.on = inn; build(); } if (D.wall && !/^w\d/.test(val)) { D.wall = null; v.rebuild(); }
    if (val === 'walk') { if (!v.walk) { app.level = P.levels[M.rooms[S.room].li]; const F = focusRoom(P, DEFAULT_CATALOG, D.id); v.toggleWalk(true, { roomId: F.room.id }); walkIn(v, P, DEFAULT_CATALOG, F); } } else fit(700); measure(); labels();
  }
  function wallButtons() { const s = $$('[data-seg="cam"]')[0]; if (!s) return; [...s.querySelectorAll('button')].filter(b => /^w\d/.test(b.dataset.v)).forEach(b => b.remove()); const end = s.querySelector('[data-v="walk"]'); M.rooms[S.room].w.forEach(([i, t]) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.v = 'w' + i; b.textContent = t; b.setAttribute('aria-pressed', 'false'); end.before(b); }); }
  function set(k, val) {
    if (D && k === 'cam') { roomCam(val); press(k, val); return; }
    if (D && k === 'look') { const c = v.walk && { p: v.camera.position.clone(), y: v.walk.yaw, x: v.walk.pitch }; S.look = +val; P = app.project = LK[S.look]; app.level = P.levels[M.rooms[S.room].li]; build(); if (c) { v.camera.position.copy(c.p); v.walk.yaw = c.y; v.walk.pitch = c.x; } $$('.mats>[data-look],.walls>[data-look]').forEach(e => { e.hidden = +e.dataset.look !== S.look; }); press(k, val); v.render(); return; }
    if (D && k === 'room') { if (v.walk) v.toggleWalk(false); S.room = +val; D.id = M.rooms[S.room].id; app.level = P.levels[M.rooms[S.room].li]; wallButtons(); press(k, val); D.wall = null; S.cam = ''; if (D.on) v.rebuild(); roomCam(M.inside ? '3d' : 'room'); press('cam', S.cam); return; }
    if (k === 'light') { (app.odView || (app.odView = {})).eve = val === 'eve'; build(); press(k, val); v.render(); return; }   /* patch OUTDOOR */
    if (k === 'roof') { S.roof = val; if (at) { app.atticShow.roof = val; showAttic(v, app.atticShow); measure(); labels(); v.render(); } else build(); }
    else if (k === 'cam') { S.cam = val; fit(700); } else if (k === 'floor') { S.floor = +val; build(); fit(500); }
    else if (k === 'names' || (k === 'dims' && !M.nodims)) { S[k] = !!val; dims.visible = S.dims; labels(); if (k === 'dims' && val) fit(400); v.render(); }
    else { app.atticShow[k] = !!val; showAttic(v, app.atticShow); labels(); v.render(); }
    if (['roof', 'cam', 'floor'].includes(k)) press(k, val);
  }
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-seg] button'); if (b) set(b.closest('[data-seg]').dataset.seg, b.dataset.v); });
  document.addEventListener('change', e => { const t = e.target; if (t && t.dataset && t.dataset.tick) set(t.dataset.tick, t.checked); });
  v.hold(); v.resize(); build(); fit(0); v.ready(8000).then(() => v.release()); /* patch PBSIMPLE: drawn once, not five times, and the page can be read and scrolled meanwhile */ let moved = false; v.renderer.domElement.addEventListener('pointerdown', () => { moved = true; }); let tm = 0;
  const again = () => { clearTimeout(tm); tm = setTimeout(() => { const was = v._sized; v.hold(); v.resize(); if (!moved && v._sized !== was) fit(0); v.release(); labels(); }, 60); }; window.addEventListener('resize', again); if (window.ResizeObserver) new ResizeObserver(again).observe(el);
  document.documentElement.setAttribute('data-3d', 'ready'); return { v, S, set, fit, labels: () => L.map(o => ({ n: o.d.firstChild ? o.d.firstChild.textContent : '', on: o.d.style.visibility !== 'hidden', r: o.d.getBoundingClientRect() })) };
}
