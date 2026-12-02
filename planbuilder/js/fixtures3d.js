// Detailed 3D pieces for the things people look at inside a house: cabinets with door and drawer fronts
// and pulls, vanities with a basin and faucet, porcelain toilets and tubs, tiled tub / shower surrounds
// with glass, and appliances (refrigerator, range, dishwasher, microwave, washer + dryer, sinks).
// Colors and door styles come from the product (color, finish), so a product swap changes the look.
// Local axes: x = width, y = up, z = depth with the front at +z (as placed by the plan).

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { surfaceCanvas } from './surfaces.js';

function RB(w, h, d, r = 0.04) {
  const m = Math.min(w, h, d) / 2 - 0.002, rr = Math.max(0.001, Math.min(r, m));
  return rr < 0.008 ? new THREE.BoxGeometry(w, h, d) : roundedBox(w, h, d, 2, rr);
}
// Rounded boxes are the slowest shapes to make, and a rebuild of the 3D (after every edit) makes the same ones again.
// One geometry per exact size is shared (never changed after it is made; marked keepGeo so a rebuild does not dispose it);
// sizes not used by the last build are let go when the next one starts (sweepRoundedBoxes).
const RBC = new Map(); let rbGen = 0;
export function roundedBox(w, h, d, seg, r) {
  const k = w + '|' + h + '|' + d + '|' + seg + '|' + r;
  let e = RBC.get(k);
  if (!e) { const g = new RoundedBoxGeometry(w, h, d, seg, r); g.userData.keepGeo = true; e = { g, gen: rbGen }; RBC.set(k, e); }
  e.gen = rbGen;
  return e.g;
}
export function sweepRoundedBoxes() {
  RBC.forEach((e, k) => { if (e.gen < rbGen) { e.g.dispose(); RBC.delete(k); } });
  rbGen++;
}
const M = {};
const mat = (k, f) => M[k] || (M[k] = f());
export const porcelain = () => mat('porc', () => new THREE.MeshPhysicalMaterial({ color: '#f8f8f6', roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.06 }));
const chrome = () => mat('chrome', () => new THREE.MeshStandardMaterial({ color: '#eef0f2', metalness: 1, roughness: 0.08 }));
const nickel = () => mat('nickel', () => new THREE.MeshStandardMaterial({ color: '#b9b5ad', metalness: 0.9, roughness: 0.32 }));
const blackGlass = () => mat('bglass', () => new THREE.MeshPhysicalMaterial({ color: '#0b0c0e', roughness: 0.06, metalness: 0.2, clearcoat: 1 }));
const darkGlass = () => mat('dglass', () => new THREE.MeshPhysicalMaterial({ color: '#15191d', roughness: 0.1, metalness: 0.3, transparent: true, opacity: 0.85 }));
const showerGlass = () => mat('sglass', () => new THREE.MeshPhysicalMaterial({ color: '#dff0f5', roughness: 0.03, metalness: 0, transparent: true, opacity: 0.18, envMapIntensity: 1.6, side: THREE.DoubleSide, depthWrite: false }));
const rubber = () => mat('rubber', () => new THREE.MeshStandardMaterial({ color: '#1a1b1d', roughness: 0.7 }));
const water = () => mat('water', () => new THREE.MeshPhysicalMaterial({ color: '#cfe9f2', roughness: 0.02, transparent: true, opacity: 0.5, clearcoat: 1 }));
const metalOf = (color) => mat('met' + color, () => new THREE.MeshStandardMaterial({ color, metalness: 0.82, roughness: 0.3 }));
const paintOf = (color, rough = 0.45) => mat('pnt' + color + rough, () => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0 }));
function tileMat(color = '#f2f1ec') {
  return mat('tile' + color, () => {
    const t = new THREE.CanvasTexture(surfaceCanvas('tile', color, 'surround')); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.MeshPhysicalMaterial({ map: t, roughness: 0.2, clearcoat: 0.6 }); m.userData.repeatFt = 2; return m;
  });
}
const isLight = hex => { const n = parseInt(String(hex).replace('#', ''), 16); return ((n >> 16 & 255) + (n >> 8 & 255) + (n & 255)) / 3 > 150; };

// Which detailed piece a product is (from its objType, id and name).
export function fixtureKind(p, type) {
  if (!p) return null;
  const s = `${p.id} ${p.name}`.toLowerCase();
  if (type === 'base') return /vanity/.test(s) ? 'vanity' : /outdoor kitchen|grill/.test(s) ? 'grill' : /reception/.test(s) ? 'reception' : 'base';
  if (type === 'upper') return 'upper';
  if (type === 'toilet' || type === 'tub' || type === 'shower') return type;
  if (type === 'planter' || type === 'spa') return type;
  if (type === 'cyl' && /water heater/.test(s)) return 'waterheater';
  if (type !== 'box') return null;
  if (/fridge|refrigerator/.test(s)) return 'fridge';
  if (/range|stove|cooktop/.test(s)) return 'range';
  if (/dishwasher/.test(s)) return 'dishwasher';
  if (/microwave/.test(s)) return 'microwave';
  if (/washer|dryer/.test(s)) return 'laundry';
  if (/sink/.test(s)) return 'sink';
  if (/pantry/.test(s)) return 'pantry';
  return null;
}

// Door / drawer front in the product's style (Shaker = frame + recessed panel, slab = flat, raised = raised panel).
function front(add, style, m, w, h, x, y, z) {
  const t = 0.06;
  if (/slab|flat|modern|euro/i.test(style)) { add(RB(w, h, t, 0.015), m, x, y, z + t / 2); return; }
  const rail = Math.min(0.22, w * 0.18, h * 0.18);
  add(RB(w, h, t * 0.6, 0.012), m, x, y, z + t * 0.3);                                     // panel (recessed)
  add(RB(w, rail, t, 0.012), m, x, y + h / 2 - rail / 2, z + t / 2); add(RB(w, rail, t, 0.012), m, x, y - h / 2 + rail / 2, z + t / 2);
  add(RB(rail, h, t, 0.012), m, x - w / 2 + rail / 2, y, z + t / 2); add(RB(rail, h, t, 0.012), m, x + w / 2 - rail / 2, y, z + t / 2);
  if (/raised/i.test(style)) add(RB(w - rail * 2.6, h - rail * 2.6, t * 1.2, 0.05), m, x, y, z + t * 0.6);
}
function pull(add, vertical, len, x, y, z) {
  const bar = new THREE.CylinderGeometry(0.025, 0.025, len, 10);
  const mesh = add(bar, nickel(), x, y, z + 0.11);
  if (!vertical) mesh.rotation.z = Math.PI / 2;
  const a = vertical ? [[x, y - len / 2 + 0.04], [x, y + len / 2 - 0.04]] : [[x - len / 2 + 0.04, y], [x + len / 2 - 0.04, y]];
  a.forEach(([px, py]) => { const s = add(new THREE.CylinderGeometry(0.018, 0.018, 0.1, 8), nickel(), px, py, z + 0.06); s.rotation.x = Math.PI / 2; });
}
function faucet(add, x, y, z, reach = 0.55, tall = 0.9) {
  add(new THREE.CylinderGeometry(0.06, 0.07, 0.08, 16), chrome(), x, y + 0.04, z);
  add(new THREE.CylinderGeometry(0.035, 0.04, tall, 14), chrome(), x, y + tall / 2, z);
  const arc = new THREE.TorusGeometry(reach / 2, 0.032, 10, 20, Math.PI); const a = add(arc, chrome(), x, y + tall, z + reach / 2); a.rotation.y = Math.PI / 2;
  add(new THREE.CylinderGeometry(0.035, 0.03, 0.12, 12), chrome(), x, y + tall - 0.06, z + reach);
  const h = add(RB(0.04, 0.04, 0.25, 0.015), chrome(), x + 0.12, y + tall * 0.55, z + 0.02); h.rotation.x = -0.5;
}

// Cabinet run: carcass, toe kick, door and drawer fronts with pulls, countertop.
function cabinetRun(add, o, opts) {
  const { W, D, H, m, style, counter } = o, kick = 0.33, top = opts.noTop ? 0 : 0.125, boxH = H - top - kick;
  add(RB(W, boxH, D - 0.12, 0.01), m, 0, kick + boxH / 2, -0.06);
  add(new THREE.BoxGeometry(W - 0.08, kick, D - 0.3), paintOf('#232220', 0.9), 0, kick / 2, -0.12);
  const zf = D / 2 - 0.12, n = Math.max(1, Math.round(W / (opts.doorW || 1.5))), dw = W / n, gap = 0.03;
  const drawerH = opts.drawers === false ? 0 : Math.min(0.5, boxH * 0.22);
  for (let i = 0; i < n; i++) {
    const cx = -W / 2 + dw * (i + 0.5);
    if (drawerH) { front(add, style, m, dw - gap, drawerH - gap, cx, kick + boxH - drawerH / 2, zf); pull(add, false, Math.min(0.5, dw * 0.45), cx, kick + boxH - drawerH / 2, zf); }
    const dh = boxH - drawerH - gap;
    if (opts.sinkBase && i === Math.floor(n / 2)) { front(add, style, m, dw - gap, dh, cx, kick + dh / 2 + gap / 2, zf); continue; }
    front(add, style, m, dw - gap, dh, cx, kick + dh / 2 + gap / 2, zf);
    pull(add, true, 0.42, cx + (i % 2 ? -1 : 1) * (dw / 2 - 0.16), kick + dh - 0.35, zf);
  }
  if (top) add(RB(W + 0.06, top, D + 0.06, 0.02), counter, 0, H - top / 2, 0.02);
  return { kick, boxH, top };
}

/**
 * Builds the detailed piece. add(geo, mat, x, y, z) adds a mesh to the item's group and returns it.
 * Returns true when it drew the piece.
 */
export function buildFixture(kind, add, it, p, m, counterMat, level, near = () => true) {
  const W = it.w, D = it.d, H = it.h, color = it.color || (p ? p.color : '#cccccc'), style = (p && p.finish) || 'Shaker';
  switch (kind) {
    case 'base': case 'reception': case 'grill': {
      cabinetRun(add, { W, D, H, m, style, counter: counterMat }, { doorW: kind === 'reception' ? 2.5 : 1.5 });
      if (kind === 'grill') { add(RB(2.6, 0.5, 1.6, 0.05), metalOf('#c4c8cc'), 0, H + 0.25, -0.1); add(RB(2.6, 0.08, 0.12, 0.02), nickel(), 0, H + 0.25, 0.75); }
      if (kind === 'reception') add(RB(W, 0.9, 0.12, 0.02), counterMat, 0, H + 0.45, D / 2 - 0.1);
      return true;
    }
    case 'vanity': {
      cabinetRun(add, { W, D, H, m, style, counter: counterMat }, { doorW: 1.2, drawers: W > 3.5, sinkBase: true });
      const bw = Math.min(1.5, W * 0.5), bd = Math.min(1.1, D * 0.62);
      const basin = add(new THREE.CylinderGeometry(bw / 2, bw / 2.6, 0.12, 28), porcelain(), 0, H + 0.005, 0.06); basin.scale.z = bd / bw;
      const bowl = add(new THREE.CylinderGeometry(bw / 2 - 0.06, bw / 3.2, 0.1, 28), paintOf('#e4e7e8', 0.2), 0, H + 0.02, 0.06); bowl.scale.z = bd / bw;
      add(new THREE.CylinderGeometry(0.05, 0.05, 0.01, 12), chrome(), 0, H + 0.075, 0.06);
      faucet(add, 0, H, -D / 2 + 0.28, 0.4, 0.62);
      return true;
    }
    case 'upper': {
      add(RB(W, H, D - 0.06, 0.01), m, 0, H / 2, -0.03);
      const n = Math.max(1, Math.round(W / 1.5)), dw = W / n;
      for (let i = 0; i < n; i++) { const cx = -W / 2 + dw * (i + 0.5); front(add, style, m, dw - 0.03, H - 0.04, cx, H / 2, D / 2 - 0.06); pull(add, true, 0.35, cx + (i % 2 ? -1 : 1) * (dw / 2 - 0.16), 0.32, D / 2 - 0.06); }
      add(RB(W + 0.04, 0.06, D + 0.04, 0.01), m, 0, H - 0.03, 0);   // crown
      add(new THREE.BoxGeometry(W - 0.1, 0.02, 0.15), new THREE.MeshStandardMaterial({ color: '#fff4dd', emissive: '#ffe2b0', emissiveIntensity: 0.8 }), 0, 0.005, D / 2 - 0.2);   // under-cabinet light
      return true;
    }
    case 'pantry': {
      add(RB(W, H - 0.33, D - 0.12, 0.01), m, 0, 0.33 + (H - 0.33) / 2, -0.06);
      add(new THREE.BoxGeometry(W - 0.08, 0.33, D - 0.3), paintOf('#232220', 0.9), 0, 0.165, -0.12);
      const n = Math.max(1, Math.round(W / 1.5)), dw = W / n;
      for (let i = 0; i < n; i++) { const cx = -W / 2 + dw * (i + 0.5); front(add, style, m, dw - 0.03, H - 0.4, cx, 0.33 + (H - 0.4) / 2 + 0.02, D / 2 - 0.12); pull(add, true, 0.8, cx + (i % 2 ? -1 : 1) * (dw / 2 - 0.16), H * 0.5, D / 2 - 0.12); }
      return true;
    }
    case 'toilet': {
      const P = porcelain();
      add(RB(W * 0.92, H * 0.42, D * 0.28, 0.08), P, 0, H * 0.62 + H * 0.21, -D / 2 + D * 0.14);          // tank
      add(RB(W * 0.96, 0.08, D * 0.31, 0.03), P, 0, H * 0.62 + H * 0.42 + 0.04, -D / 2 + D * 0.15);       // lid
      add(RB(0.18, 0.05, 0.06, 0.02), chrome(), -W * 0.3, H * 0.95, -D / 2 + D * 0.29);                   // flush lever
      const ped = add(new THREE.CylinderGeometry(W * 0.24, W * 0.3, H * 0.42, 24), P, 0, H * 0.21, D * 0.02); ped.scale.z = 1.4;
      const bowl = add(new THREE.CylinderGeometry(W * 0.4, W * 0.3, H * 0.2, 28), P, 0, H * 0.5, D * 0.1); bowl.scale.z = 1.45;
      const seat = add(new THREE.TorusGeometry(W * 0.3, W * 0.075, 10, 28), P, 0, H * 0.61, D * 0.1); seat.rotation.x = Math.PI / 2; seat.scale.y = 1.42;
      const lid = add(new THREE.CylinderGeometry(W * 0.36, W * 0.36, 0.05, 28), P, 0, H * 0.645, D * 0.1); lid.scale.z = 1.4;
      void lid; return true;
    }
    case 'tub': {
      const P = porcelain(), rim = 0.28, t = 0.18;
      // shell: apron + ends + back, an open basin, rim on top
      add(RB(W, H - 0.1, t, 0.05), P, 0, (H - 0.1) / 2, D / 2 - t / 2);
      add(RB(W, H - 0.1, t, 0.05), P, 0, (H - 0.1) / 2, -D / 2 + t / 2);
      add(RB(t, H - 0.1, D, 0.05), P, -W / 2 + t / 2, (H - 0.1) / 2, 0); add(RB(t, H - 0.1, D, 0.05), P, W / 2 - t / 2, (H - 0.1) / 2, 0);
      const ring = new THREE.Shape(); ring.moveTo(-W / 2, -D / 2); ring.lineTo(W / 2, -D / 2); ring.lineTo(W / 2, D / 2); ring.lineTo(-W / 2, D / 2); ring.closePath();
      const hole = new THREE.Path(), iw = W / 2 - rim, id = D / 2 - rim, r = Math.min(0.5, id * 0.8);
      hole.moveTo(-iw + r, -id); hole.lineTo(iw - r, -id); hole.quadraticCurveTo(iw, -id, iw, -id + r); hole.lineTo(iw, id - r); hole.quadraticCurveTo(iw, id, iw - r, id); hole.lineTo(-iw + r, id); hole.quadraticCurveTo(-iw, id, -iw, id - r); hole.lineTo(-iw, -id + r); hole.quadraticCurveTo(-iw, -id, -iw + r, -id);
      ring.holes.push(hole);
      const rg = new THREE.ExtrudeGeometry(ring, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 3 }); rg.rotateX(-Math.PI / 2);
      add(rg, P, 0, H - 0.1, 0);
      const inner = add(RB(iw * 2, 0.1, id * 2, 0.08), paintOf('#eef0ef', 0.15), 0, 0.3, 0); void inner;
      add(RB(iw * 2 + 0.02, 0.02, id * 2 + 0.02, 0.01), water(), 0, H * 0.55, 0);
      add(new THREE.CylinderGeometry(0.07, 0.07, 0.02, 14), chrome(), -W / 2 + rim + 0.4, 0.36, 0);
      const sp = add(RB(0.12, 0.1, 0.45, 0.04), chrome(), -W / 2 + 0.05, H + 0.55, 0); void sp;
      add(new THREE.CylinderGeometry(0.12, 0.12, 0.05, 16), chrome(), -W / 2 + 0.03, H + 1.3, 0).rotation.z = Math.PI / 2;
      // tile surround on the back wall and the two ends, glass-free alcove
      const tm = tileMat('#f1f0eb'), sh = 6.2 - H;
      if (near(0, -D / 2)) { const back = add(new THREE.BoxGeometry(W, sh, 0.05), tm, 0, H + sh / 2, -D / 2 - 0.03); uv(back.geometry, W, sh, 2); }
      [-1, 1].forEach(sg => { if (!near(sg * W / 2, 0)) return; const e = add(new THREE.BoxGeometry(0.05, sh, D), tm, sg * (W / 2 + 0.03), H + sh / 2, 0); uv(e.geometry, D, sh, 2); });
      add(new THREE.CylinderGeometry(0.1, 0.06, 0.15, 14), chrome(), -W / 2 + 0.2, H + 4.4, 0).rotation.z = Math.PI / 2.4;
      return true;
    }
    case 'shower': {
      const tm = tileMat('#ecebe6');
      add(RB(W, 0.3, D, 0.04), porcelain(), 0, 0.15, 0);
      add(new THREE.CylinderGeometry(0.08, 0.08, 0.01, 14), chrome(), 0, 0.31, 0);
      const b = add(new THREE.BoxGeometry(W, H - 0.3, 0.05), tm, 0, 0.3 + (H - 0.3) / 2, -D / 2 - 0.03); uv(b.geometry, W, H, 2);
      const sd = add(new THREE.BoxGeometry(0.05, H - 0.3, D), tm, -W / 2 - 0.03, 0.3 + (H - 0.3) / 2, 0); uv(sd.geometry, D, H, 2);
      add(new THREE.BoxGeometry(W - 0.05, H - 0.6, 0.03), showerGlass(), 0, 0.3 + (H - 0.6) / 2, D / 2);
      add(new THREE.BoxGeometry(0.03, H - 0.6, D - 0.05), showerGlass(), W / 2, 0.3 + (H - 0.6) / 2, 0);
      [[0, H - 0.3, D / 2, W, 0.05, 0.05], [W / 2, H - 0.3, 0, 0.05, 0.05, D], [W / 2, (H - 0.3) / 2 + 0.3, D / 2, 0.05, H - 0.6, 0.05]].forEach(([x, y, z, a, bb, c]) => add(new THREE.BoxGeometry(a, bb, c), chrome(), x, y, z));
      add(RB(0.05, 0.6, 0.05, 0.02), chrome(), W / 2 - 0.4, 3.6, D / 2 + 0.05);
      add(new THREE.CylinderGeometry(0.22, 0.12, 0.06, 20), chrome(), 0, 6.3, -D / 2 + 0.45);
      add(new THREE.CylinderGeometry(0.025, 0.025, 0.45, 8), chrome(), 0, 6.45, -D / 2 + 0.22).rotation.x = Math.PI / 2;
      add(new THREE.CylinderGeometry(0.12, 0.12, 0.05, 16), chrome(), 0, 3.8, -D / 2 + 0.02).rotation.x = Math.PI / 2;
      return true;
    }
    case 'fridge': {
      const mm = isLight(color) ? metalOf('#c7cbcf') : metalOf('#2b2d30');
      add(RB(W, H, D - 0.1, 0.04), mm, 0, H / 2, -0.05);
      const split = H * 0.36, zf = D / 2 - 0.1;
      add(RB(W / 2 - 0.02, H - split - 0.04, 0.12, 0.03), mm, -W / 4, split + (H - split) / 2, zf + 0.06);
      add(RB(W / 2 - 0.02, H - split - 0.04, 0.12, 0.03), mm, W / 4, split + (H - split) / 2, zf + 0.06);
      add(RB(W - 0.04, split - 0.06, 0.12, 0.03), mm, 0, split / 2, zf + 0.06);
      [-1, 1].forEach(sg => { add(RB(0.06, H * 0.42, 0.06, 0.02), nickel(), sg * 0.12, split + (H - split) * 0.55, zf + 0.2); });
      add(RB(W * 0.6, 0.06, 0.06, 0.02), nickel(), 0, split - 0.25, zf + 0.2);
      add(RB(0.55, 0.8, 0.02, 0.02), blackGlass(), -W / 4, split + (H - split) * 0.62, zf + 0.125);
      return true;
    }
    case 'range': {
      const body = isLight(color) ? metalOf('#c7cbcf') : metalOf('#3a3c3f');
      add(RB(W, H - 0.05, D - 0.1, 0.03), body, 0, (H - 0.05) / 2, -0.05);
      add(RB(W - 0.02, 0.04, D - 0.15, 0.01), blackGlass(), 0, H - 0.03, -0.05);
      [[-0.32, -0.3, 0.32], [0.32, -0.3, 0.26], [-0.32, 0.25, 0.26], [0.32, 0.25, 0.32]].forEach(([x, z, r]) => { const ring = add(new THREE.TorusGeometry(r, 0.012, 6, 32), mat('burn', () => new THREE.MeshStandardMaterial({ color: '#3b3f44', roughness: 0.4 })), x, H, z); ring.rotation.x = Math.PI / 2; });
      add(RB(W, 0.6, 0.18, 0.03), body, 0, H + 0.28, -D / 2 + 0.09);
      for (let i = 0; i < 5; i++) add(new THREE.CylinderGeometry(0.06, 0.06, 0.07, 16), metalOf('#d8dadc'), -W / 2 + 0.35 + i * (W - 0.7) / 4, H + 0.3, -D / 2 + 0.22).rotation.x = Math.PI / 2;
      add(RB(W - 0.2, H * 0.55, 0.06, 0.02), body, 0, H * 0.38, D / 2 - 0.06);
      add(RB(W - 0.7, H * 0.28, 0.02, 0.02), darkGlass(), 0, H * 0.4, D / 2 - 0.02);
      add(RB(W - 0.5, 0.06, 0.06, 0.03), nickel(), 0, H * 0.7, D / 2 + 0.08);
      add(RB(W - 0.2, 0.32, 0.05, 0.02), body, 0, 0.25, D / 2 - 0.06);
      return true;
    }
    case 'dishwasher': {
      const mm = isLight(color) ? metalOf('#c7cbcf') : metalOf('#2b2d30');
      add(RB(W, H - 0.05, D - 0.1, 0.02), paintOf('#2a2a2a', 0.8), 0, (H - 0.05) / 2, -0.05);
      add(RB(W - 0.04, H - 0.45, 0.08, 0.02), mm, 0, 0.35 + (H - 0.45) / 2, D / 2 - 0.05);
      add(RB(W - 0.3, 0.05, 0.06, 0.02), nickel(), 0, H - 0.35, D / 2 + 0.05);
      return true;
    }
    case 'microwave': {
      const mm = isLight(color) ? metalOf('#c7cbcf') : metalOf('#2b2d30');
      add(RB(W, H, D, 0.03), mm, 0, H / 2, 0);
      add(RB(W * 0.7, H * 0.7, 0.02, 0.02), darkGlass(), -W * 0.1, H / 2, D / 2 + 0.005);
      add(RB(W * 0.18, H * 0.7, 0.02, 0.01), blackGlass(), W * 0.38, H / 2, D / 2 + 0.005);
      add(RB(0.05, H * 0.6, 0.06, 0.02), nickel(), W * 0.26, H / 2, D / 2 + 0.05);
      return true;
    }
    case 'laundry': {
      const two = W > 4, uw = two ? W / 2 - 0.05 : W, wm = paintOf(isLight(color) ? '#f3f4f4' : color, 0.3);
      (two ? [-W / 4, W / 4] : [0]).forEach((cx, i) => {
        add(RB(uw, H, D, 0.06), wm, cx, H / 2, 0);
        add(RB(uw - 0.1, 0.4, 0.03, 0.02), paintOf('#d9dcdd', 0.4), cx, H - 0.25, D / 2);
        const ringG = new THREE.TorusGeometry(Math.min(uw, H) * 0.3, 0.06, 10, 32); add(ringG, chrome(), cx, H * 0.45, D / 2 + 0.02);
        add(new THREE.CircleGeometry(Math.min(uw, H) * 0.28, 32), darkGlass(), cx, H * 0.45, D / 2 + 0.03);
        add(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 16), chrome(), cx + uw * 0.3, H - 0.25, D / 2 + 0.03).rotation.x = Math.PI / 2;
        void i;
      });
      return true;
    }
    case 'sink': {
      const rimY = (it.elev || 0) > 2 ? Math.max(0.05, 3.01 - (it.elev || 0)) : H;
      const st = metalOf('#cfd3d6');
      add(RB(W, 0.03, D, 0.02), st, 0, rimY, 0);
      add(RB(W - 0.25, 0.7, D - 0.25, 0.08), mat('sinkIn', () => new THREE.MeshStandardMaterial({ color: '#8f969c', metalness: 0.9, roughness: 0.38 })), 0, rimY - 0.36, 0.03);
      add(new THREE.CylinderGeometry(0.08, 0.08, 0.01, 14), chrome(), 0, rimY - 0.7 + 0.02, 0.05);
      faucet(add, 0, rimY, -D / 2 + 0.12, 0.65, 1.15);
      return true;
    }
    case 'waterheater': {
      const r = Math.min(W, D) / 2;
      add(new THREE.CylinderGeometry(r, r, H - 0.3, 28), paintOf('#e7e8e6', 0.45), 0, (H - 0.3) / 2, 0);
      add(new THREE.SphereGeometry(r, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2), paintOf('#e7e8e6', 0.45), 0, H - 0.3, 0).scale.y = 0.35;
      [-0.3, 0.3].forEach(x => add(new THREE.CylinderGeometry(0.06, 0.06, 1.2, 10), metalOf('#c07a4a'), x, H + 0.4, 0));
      add(RB(0.5, 0.35, 0.05, 0.02), paintOf('#2a2d30', 0.6), 0, 0.7, r);
      return true;
    }
    case 'planter': {
      add(RB(W, H, D, 0.06), m, 0, H / 2, 0);
      add(new THREE.BoxGeometry(W - 0.3, 0.05, D - 0.3), paintOf('#3b2b20', 1), 0, H - 0.08, 0);
      return true;
    }
    case 'spa': {
      const r = Math.min(W, D) / 2;
      add(new THREE.CylinderGeometry(r, r, 1.6, 40), metalOf('#d5d1c8'), 0, 0.8, 0).material = paintOf('#d5d1c8', 0.8);
      add(new THREE.CylinderGeometry(r - 0.6, r - 0.6, 0.05, 40), water(), 0, 1.45, 0);
      return true;
    }
  }
  return false;
}
function uv(geo, len, h, rep) { const a = geo.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * len / rep, a.getY(i) * h / rep); }
