// 3D for the exterior dressing (dress.js): storefront glazing, entry canopy, building sign, metal fin
// screen, fiber-cement accent panels, parapet + cap, rooftop units, contact shadows, and the site
// (lawn, sidewalk + curb, parking stripes, planters, driveway, front walk, foundation bed, shrubs, trees).

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { storefrontPlan, sitePlan } from './dress.js';
import { findProduct } from './catalog.js';
import { wallLength, wallHeight, bbox } from './geom.js';
import { FLOOR_DEPTH } from './model.js';

const colorOf = (v, id, fb) => { const p = findProduct(v.app.catalog, id); return p ? p.color : fb; };
const noPick = o => { o.raycast = () => {}; return o; };

// Place a piece built in front-local axes (x along the wall, +z out of the building) at plan point (px, py).
function placeAt(obj, F, u, off, y) { const p = F.at(u, off); obj.position.set(p.x, y, p.y); obj.rotation.y = F.ang; return obj; }

function signTexture(text, color) {
  const c = document.createElement('canvas'), H = 256, fs = 190;
  const x = c.getContext('2d'); x.font = `700 ${fs}px "Space Grotesk", Inter, Arial, sans-serif`;
  const sp = fs * 0.16, w = [...text].reduce((a, ch) => a + x.measureText(ch).width + sp, 0) - sp;
  c.width = Math.min(4096, Math.ceil(w + 40)); c.height = H;
  x.font = `700 ${fs}px "Space Grotesk", Inter, Arial, sans-serif`; x.textBaseline = 'middle';
  let cx = 20;
  [...text].forEach(ch => {
    x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillText(ch, cx + 5, H / 2 + 7);
    x.fillStyle = color; x.fillText(ch, cx, H / 2);
    cx += x.measureText(ch).width + sp;
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return { tex: t, aspect: c.width / c.height };
}

// One storefront piece (canopy, sign, fins, accent panels) as an Object3D in level coordinates.
export function buildPiece(v, SF, pc) {
  const F = SF.F, D = SF.D, g = new THREE.Group(), t2 = F.thick / 2;
  const add = (geo, m, x, y, z, shadow = true) => { const mesh = new THREE.Mesh(geo, m); mesh.position.set(x, y, z); mesh.castShadow = shadow; mesh.receiveShadow = true; g.add(mesh); return mesh; };
  if (pc.part === 'canopy') {
    const cm = v.mat(colorOf(v, D.canopyId, '#1f2124'), { metalness: 0.55, roughness: 0.42 });
    add(new RoundedBoxGeometry(pc.w, 0.42, pc.depth, 2, 0.03), cm, 0, 0, pc.depth / 2);
    add(new THREE.BoxGeometry(pc.w, 0.9, 0.16), cm, 0, -0.1, pc.depth - 0.08);
    const lit = new THREE.MeshStandardMaterial({ color: '#fff6e6', emissive: '#ffe6b8', emissiveIntensity: 1.4 });
    for (let i = 0; i < Math.max(2, Math.round(pc.w / 4)); i++) add(new THREE.CylinderGeometry(0.16, 0.16, 0.03, 16), lit, -pc.w / 2 + pc.w * (i + 0.5) / Math.max(2, Math.round(pc.w / 4)), -0.22, pc.depth / 2, false);
    [-1, 1].forEach(sg => {
      const a = new THREE.Vector3(sg * (pc.w / 2 - 0.8), 4.2, 0), b = new THREE.Vector3(sg * (pc.w / 2 - 0.8), 0.15, pc.depth - 0.2), len = a.distanceTo(b);
      const rod = add(new THREE.CylinderGeometry(0.04, 0.04, len, 8), cm, 0, 0, 0); rod.position.copy(a).add(b).multiplyScalar(0.5); rod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    });
    placeAt(g, F, pc.c, t2, pc.z);
  } else if (pc.part === 'sign') {
    const { tex, aspect } = signTexture(pc.text, '#202326');
    const h = Math.min(pc.h, pc.w / aspect), w = h * aspect;
    const m = new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.35, roughness: 0.4, metalness: 0.3, side: THREE.FrontSide });
    const mesh = add(new THREE.PlaneGeometry(w, h), m, 0, h / 2, 0.14); mesh.castShadow = true;
    placeAt(g, F, pc.c, t2, pc.z);
  } else if (pc.part === 'fins') {
    const fm = v.mat(colorOf(v, D.finId, '#1d1f22'), { metalness: 0.6, roughness: 0.38 });
    const n = Math.max(2, Math.round(pc.w / 0.95)), im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.09, 1, 0.6), fm, n), Mx = new THREE.Matrix4();
    for (let i = 0; i < n; i++) { Mx.compose(new THREE.Vector3(-pc.w / 2 + pc.w * i / (n - 1), pc.h / 2, 1.1), new THREE.Quaternion(), new THREE.Vector3(1, pc.h, 1)); im.setMatrixAt(i, Mx); }
    im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere(); g.add(im);
    add(new THREE.BoxGeometry(pc.w + 0.3, 0.2, 0.9), fm, 0, pc.h + 0.1, 1.1); add(new THREE.BoxGeometry(pc.w + 0.3, 0.2, 0.9), fm, 0, 0.1, 1.1);
    [-1, 1].forEach(sg => add(new THREE.BoxGeometry(0.15, 0.15, 0.7), fm, sg * pc.w / 2, pc.h * 0.6, 0.45));
    placeAt(g, F, pc.c, t2, pc.z);
  } else if (pc.part === 'accent') {
    const m = v.productMat(D.accentId, '#a0704a', 8);
    const geo = new THREE.BoxGeometry(pc.w, pc.h, 0.1); if (m.map) v._uvBox(geo, pc.w, pc.h, m.userData.repeatFt || 8);
    add(geo, m, 0, pc.h / 2, 0.06);
    placeAt(g, F, pc.c, t2, pc.z);
  }
  return g;
}

// Parapet walls + metal cap above the outside walls (when no roof draws one).
export function buildParapet(v, P, SF) {
  const g = new THREE.Group(), L = SF.F.level, s = P.settings, ph = SF.parapetH;
  const cap = v.mat(colorOf(v, SF.D.capId, '#b9bec2'), { metalness: 0.6, roughness: 0.35 });
  L.walls.filter(w => SF.parapetWalls.includes(w.id)).forEach(w => {
    const Lw = wallLength(w), t = w.thickness || 0.5, H = wallHeight(w, L), ang = Math.atan2(w.b.y - w.a.y, w.b.x - w.a.x);
    const outM = v.productMat(w.finishOut || s.exteriorFinishId, '#d9d4c5', 4), sg = v.outsideSign(w, L);
    const inM = v.mat('#cfcac0');
    const geo = new THREE.BoxGeometry(Lw + t, ph, t); if (outM.map) v._uvBox(geo, Lw + t, ph, outM.userData.repeatFt || 4);
    const mesh = new THREE.Mesh(geo, [inM, inM, inM, inM, sg > 0 ? inM : outM, sg > 0 ? outM : inM]);
    mesh.position.set((w.a.x + w.b.x) / 2, H + ph / 2, (w.a.y + w.b.y) / 2); mesh.rotation.y = -ang; mesh.castShadow = mesh.receiveShadow = true; g.add(mesh);
    const c = new THREE.Mesh(new THREE.BoxGeometry(Lw + t + 0.35, 0.18, t + 0.35), cap); c.position.set(mesh.position.x, H + ph + 0.09, mesh.position.z); c.rotation.y = -ang; c.castShadow = true; g.add(c);
  });
  return g;
}

// Storefront pieces for the normal 3D view.
export function buildStorefront(v, P, level, g) {
  const SF = storefrontPlan(P, v.app.catalog); if (!SF || SF.F.level.id !== level.id) return null;
  if (SF.parapetOwn) g.add(tagDress(buildParapet(v, P, SF), 'parapet'));
  SF.pieces.forEach(pc => g.add(tagDress(buildPiece(v, SF, pc), pc.part)));
  return SF;
}
const tagDress = (o, part) => { o.userData.dress = part; o.userData.build = { stage: 5, kind: 'pop' }; return o; };

// Rooftop units on a flat roof (or above the parapet dressing).
export function buildRTUs(v, box, top) {
  const g = new THREE.Group(), n = Math.max(1, Math.round(box.w * box.h / 1500)), body = v.mat('#c5c9cc', { metalness: 0.45, roughness: 0.45 }), dark = v.mat('#3a3e42', { roughness: 0.6 });
  for (let i = 0; i < n; i++) {
    const cx = box.x + box.w * (i + 1) / (n + 1), cy = box.y + box.h * 0.55, u = new THREE.Group();
    const b = new THREE.Mesh(new RoundedBoxGeometry(7, 3.4, 4.5, 2, 0.08), body); b.position.y = 1.9; b.castShadow = true; u.add(b);
    const curb = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.3, 4.9), dark); curb.position.y = 0.15; u.add(curb);
    for (let k = 0; k < 6; k++) { const gr = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.2, 0.02), dark); gr.position.set(-3 + k * 0.5, 1.9, 2.26); u.add(gr); }
    const fan = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.12, 24), dark); fan.position.set(1.8, 3.66, 0); u.add(fan);
    u.position.set(cx, top, cy); u.traverse(noPick); g.add(u);
  }
  return g;
}

// Soft dark patch under the building (a baked contact shadow).
let _contact = null;
export function contactShadow(box, y) {
  if (!_contact) {
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
    x.filter = 'blur(18px)'; x.fillStyle = '#000'; x.fillRect(40, 40, 176, 176);
    _contact = new THREE.CanvasTexture(c);
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(box.w * 1.32 + 6, box.h * 1.32 + 6), new THREE.MeshBasicMaterial({ color: '#000', alphaMap: _contact, transparent: true, opacity: 0.42, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(box.x + box.w / 2, y, box.y + box.h / 2); m.renderOrder = 1; noPick(m); m.userData.contact = true;
  return m;
}

// Darker band where floors meet walls (cheap ambient occlusion inside rooms).
let _aoTex = null;
export function floorAO(points, y) {
  if (!_aoTex) {
    const c = document.createElement('canvas'); c.width = 4; c.height = 64; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, '#fff'); g.addColorStop(0.35, '#777'); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(0, 0, 4, 64); _aoTex = new THREE.CanvasTexture(c);
  }
  let area = 0; for (let i = 0; i < points.length; i++) { const a = points[i], b = points[(i + 1) % points.length]; area += a.x * b.y - b.x * a.y; }
  const sg = area > 0 ? 1 : -1, wd = 0.9, pos = [], uv = [], idx = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length], L = Math.hypot(b.x - a.x, b.y - a.y); if (L < 0.2) continue;
    const n = { x: -(b.y - a.y) / L * sg, y: (b.x - a.x) / L * sg }, k = pos.length / 3;
    pos.push(a.x, y, a.y, b.x, y, b.y, b.x + n.x * wd, y, b.y + n.y * wd, a.x + n.x * wd, y, a.y + n.y * wd);
    uv.push(0, 0, 1, 0, 1, 1, 0, 1); idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#000', alphaMap: _aoTex, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }));
  m.renderOrder = 1; return noPick(m);
}

// ---------- site ----------
// A soft, lumpy ball (smooth normals) for tree crowns and shrubs.
export function noisyBall(detail = 2, amp = 0.14, seed = 1) {
  const seg = detail >= 2 ? 22 : 14, geo = new THREE.SphereGeometry(1, seg, Math.round(seg * 0.7)), p = geo.attributes.position;
  const f = seed * 1.7 + 0.3;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + amp * (Math.sin(x * 3.1 + f) * Math.cos(y * 2.7 - f) + 0.6 * Math.sin(z * 4.3 + y * 1.9 + f * 2) + 0.35 * Math.sin((x + z) * 7.1 + f));
    p.setXYZ(i, x * k, y * k, z * k);
  }
  geo.computeVertexNormals(); geo.userData.keepGeo = true; return geo;
}
const GEO = {};
function tree(v, color, size, seed) {
  const g = new THREE.Group(), H = size * 1.25, trunkH = H * 0.38;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(size * 0.035, size * 0.05, trunkH, 8), v.mat('#5e4330', { roughness: 0.95 })); trunk.position.y = trunkH / 2; trunk.castShadow = true; g.add(trunk);
  const leaf = v.mat(color, { roughness: 0.95 }), leaf2 = v.mat(shadeHex(color, 0.82), { roughness: 0.95 });
  const geoA = GEO.a || (GEO.a = noisyBall(2, 0.16, 3)), geoB = GEO.b || (GEO.b = noisyBall(1, 0.2, 7));
  [[0, 0.62, 0, 0.5, leaf], [0.22, 0.52, 0.12, 0.34, leaf2], [-0.2, 0.55, -0.1, 0.36, leaf2], [0.05, 0.78, -0.12, 0.32, leaf]].forEach(([x, y, z, r, m], i) => {
    const b = new THREE.Mesh(i ? geoB : geoA, m); b.position.set(x * size, y * H, z * size); b.scale.setScalar(r * size); b.rotation.y = seed + i; b.castShadow = true; b.receiveShadow = true; g.add(b);
  });
  return g;
}
function shrub(v, color, size, seed) {
  const g = new THREE.Group(), geo = GEO.s || (GEO.s = noisyBall(1, 0.18, 5)), m = v.mat(color, { roughness: 0.95 });
  [[0, 0, 0.5], [0.25, -0.05, 0.36], [-0.22, -0.04, 0.38]].forEach(([x, z, r], i) => { const b = new THREE.Mesh(geo, m); b.position.set(x * size, size * 0.38, z * size); b.scale.set(r * size, r * size * 0.85, r * size); b.rotation.y = seed + i; b.castShadow = true; g.add(b); });
  return g;
}
function shadeHex(hex, k) { const n = parseInt(String(hex).replace('#', ''), 16); const f = c => Math.max(0, Math.min(255, Math.round(c * k))); return '#' + [f(n >> 16 & 255), f(n >> 8 & 255), f(n & 255)].map(c => c.toString(16).padStart(2, '0')).join(''); }

let _stripe = null;
function stripeTex() {
  if (_stripe) return _stripe;
  const c = document.createElement('canvas'); c.width = 64; c.height = 4; const x = c.getContext('2d');
  x.fillStyle = 'rgba(255,255,255,0.05)'; x.fillRect(0, 0, 32, 4); x.fillStyle = 'rgba(0,0,0,0.06)'; x.fillRect(32, 0, 32, 4);
  _stripe = new THREE.CanvasTexture(c); _stripe.wrapS = _stripe.wrapT = THREE.RepeatWrapping; return _stripe;
}

export function buildSite(v, P) {
  const S = sitePlan(P, v.app.catalog); if (!S) return null;
  const g = new THREE.Group(); g.userData.site = true;
  const y0 = -FLOOR_DEPTH;
  S.polys.forEach(pl => {
    const shape = new THREE.Shape(pl.pts.map(p => new THREE.Vector2(p.x, -p.y)));
    if (pl.kind === 'lawn') {
      const geo = new THREE.ShapeGeometry(shape); geo.rotateX(-Math.PI / 2);
      const m = v.productMat(pl.productId, '#5f8f3e', 6); if (m.map) v._uvPlanar(geo, m.userData.repeatFt || 6);
      const lawn = new THREE.Mesh(geo, m); lawn.position.y = y0 + 0.004; lawn.receiveShadow = true; lawn.userData.lawn = true; g.add(noPick(lawn));
      // mowing stripes along the front
      const sg = geo.clone(), pos = sg.attributes.position, uvs = [];
      for (let i = 0; i < pos.count; i++) { const px = pos.getX(i), pz = pos.getZ(i); uvs.push((px * S.F.d.x + pz * S.F.d.y) / 12, 0); }
      sg.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      const st = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ map: stripeTex(), transparent: true, depthWrite: false })); st.position.y = y0 + 0.008; st.userData.lawn = true; g.add(noPick(st));
      return;
    }
    const geo = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.02, pl.h), bevelEnabled: pl.kind === 'curb' || pl.kind === 'planter', bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 2 });
    geo.rotateX(-Math.PI / 2);
    const m = pl.kind === 'planter' ? v.mat('#cfcbc3', { roughness: 0.8 }) : v.productMat(pl.productId, '#bdbab3', 4);
    if (m.map) v._uvPlanar(geo, m.userData.repeatFt || 4);
    const mesh = new THREE.Mesh(geo, m); mesh.position.y = y0 + 0.01 + (pl.z || 0); mesh.receiveShadow = true; mesh.castShadow = pl.h > 0.3;
    g.add(noPick(mesh));
    if (pl.kind === 'planter') { const soil = new THREE.Mesh(new THREE.ShapeGeometry(shape), v.mat('#3b2b20', { roughness: 1 })); soil.geometry.rotateX(-Math.PI / 2); soil.position.y = y0 + pl.h - 0.05; g.add(noPick(soil)); }
  });
  const stripeM = v.mat('#f4f4ef', { roughness: 0.6 });
  S.pts.forEach((q, i) => {
    if (q.kind === 'stripe') {
      const a = S.F.at(q.u, q.v0), b = S.F.at(q.u, q.v1), len = Math.hypot(b.x - a.x, b.y - a.y);
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.02, len), stripeM); s.position.set((a.x + b.x) / 2, y0 + 0.09, (a.y + b.y) / 2); s.rotation.y = Math.atan2(b.x - a.x, b.y - a.y); g.add(noPick(s));
      return;
    }
    const p = findProduct(v.app.catalog, q.productId), color = p ? p.color : '#3e6b35';
    let o;
    if (q.kind === 'tree') { o = tree(v, i % 3 === 1 ? shadeHex(color, 1.15) : color, q.size, i); o.userData.tree = true; }
    else o = shrub(v, color, q.size, i);
    o.position.set(q.x, y0 + (q.kind === 'planterShrub' ? 2 : 0), q.y); o.rotation.y = i * 1.7; o.traverse(noPick);
    g.add(o);
  });
  return g;
}
