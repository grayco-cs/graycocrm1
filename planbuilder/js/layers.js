// Model layers for the 3D view (and the 2D plan): foundation, framing, MEP, walls & drywall, roof, finishes,
// furniture & fixtures, site, annotations. Each layer: on / off and an opacity; X-ray makes the outer layers
// see-through (walls, roof, finishes) and shows the inner ones (foundation, framing, MEP) solid, so the
// studs, trusses, ducts and pipes read through the shell.
//
// How it is drawn: every piece of the 3D model is put in a layer (by what it is: a wall, a door, a room floor, a
// placed product, a roof …). Framing, foundation and MEP are built from the drawing (systems.js, the same pieces
// Studio shows) only when one of those layers is on, so a phone does not build studs it is not showing.
// A see-through piece gets a see-through copy of its own material (never the original, which is shared): it does not
// write depth, draws after the solid pieces and after the layers inside it (renderOrder by layer, inner first), so
// the inner layers show through it in the right order. See-through pieces do not cast shadows.
//
// The settings live with the plan (project.settings.layers3d) and are saved with it; they are a way of looking,
// so Undo / Redo of drawing changes leave them alone.

import * as THREE from 'three';
import { buildSystems, isFixture } from './systems.js';
import { findProduct } from './catalog.js';

// id, name, short name, inner (drawn inside the walls), opacity in X-ray, color (for the panel and the pricing)
export const LAYERS = [
  { id: 'found', name: 'Foundation', short: 'Foundation', inner: true, xray: 1, color: '#9aa3ad', hint: 'Slab and footings' },
  { id: 'frame', name: 'Framing', short: 'Framing', inner: true, xray: 1, color: '#e0a458', hint: 'Studs, headers, trusses / joists, steel' },
  { id: 'mep', name: 'MEP', short: 'MEP', inner: true, xray: 1, color: '#ffd23f', hint: 'Electrical, plumbing and HVAC where they are figured from the drawing' },
  { id: 'walls', name: 'Walls & drywall', short: 'Walls', xray: 0.2, color: '#e9e7e1', hint: 'Walls (drywall and siding), doors and windows' },
  { id: 'roof', name: 'Roof', short: 'Roof', xray: 0.16, color: '#7d8a99', hint: 'Roof covering and gable ends' },
  { id: 'finish', name: 'Finishes', short: 'Finishes', xray: 0.3, color: '#b98d5b', hint: 'Floors, baseboards, ceilings' },
  { id: 'furn', name: 'Furniture & fixtures', short: 'Furniture', xray: 0.6, color: '#8fb4d8', hint: 'Cabinets, fixtures, appliances, furniture' },
  { id: 'site', name: 'Site & landscape', short: 'Site', xray: 0.6, color: '#6fae5a', hint: 'Yard, patio, drive, pool, site pieces' },
  { id: 'notes', name: 'Annotations', short: 'Notes', xray: 1, color: '#19e6c1', hint: 'Plan-set layers, markers' },
];
export const LAYER_IDS = LAYERS.map(l => l.id);
const ORDER = Object.fromEntries(LAYER_IDS.map((id, i) => [id, i]));
const INNER = new Set(LAYERS.filter(l => l.inner).map(l => l.id));
// inner layers start off: they are inside the walls, X-ray (or the switch) shows them
const DEFAULT = { found: [true, 1], frame: [false, 1], mep: [false, 1], walls: [true, 1], roof: [true, 1], finish: [true, 1], furn: [true, 1], site: [true, 1], notes: [true, 1] };

const clamp01 = v => Math.max(0, Math.min(1, isFinite(+v) ? +v : 1));
// The layer settings of a plan, filled in with the defaults (does not change the plan).
export function layerState(P) {
  const s = (P && P.settings && P.settings.layers3d) || {};
  const out = { xray: !!s.xray };
  LAYER_IDS.forEach(id => { const o = s[id] || {}; out[id] = { on: o.on == null ? DEFAULT[id][0] : !!o.on, op: o.op == null ? DEFAULT[id][1] : clamp01(o.op) }; });
  return out;
}
// Change a layer (or xray) on the plan: { on, op } or setLayer(P, 'xray', true).
export function setLayer(P, id, patch) {
  P.settings = P.settings || {};
  const s = P.settings.layers3d = P.settings.layers3d || {};
  if (id === 'xray') {
    s.xray = !!patch;
    if (s.xray) INNER.forEach(k => { s[k] = { ...(s[k] || {}), on: true }; });   // X-ray shows what is inside the walls
    return;
  }
  if (!LAYER_IDS.includes(id)) return;
  const cur = layerState(P)[id];
  s[id] = { on: patch.on != null ? !!patch.on : cur.on, op: patch.op != null ? clamp01(patch.op) : cur.op };
}
// How see-through a layer is drawn: 0 = hidden, 1 = solid.
export function layerAlpha(st, id) {
  const l = st[id]; if (!l || !l.on) return 0;
  const def = LAYERS[ORDER[id]];
  return l.op * (st.xray ? def.xray : 1);
}

// ---------- which layer a 3D piece is in ----------
const DISC = { S: 'frame', M: 'mep', P: 'mep', E: 'mep', FP: 'mep', C: 'site', L: 'site' };   // plan-set disciplines (planlayers.js)
function itemLayer(app, pk) {
  const P = app.project, L = P && P.levels.find(l => l.id === pk.levelId), it = L && L.items.find(x => x.id === pk.id);
  const p = it && findProduct(app.catalog, it.productId);
  if (!p) return 'furn';
  if (['outdoor', 'hardscape', 'landscape'].includes(p.category)) return 'site';
  if (p.category === 'electrical' && !isFixture(p) && !p.rk) return 'mep';
  if (p.category === 'appliance' && /hvac|furnace|condens|air hand/i.test(p.id + ' ' + p.name)) return 'mep';
  return 'furn';
}
function ownLayer(app, o) {
  const u = o.userData;
  if (u.L3) return u.L3;
  if (u.wd) return 'notes';
  if (o.name === 'plan-layers') return 'notes';
  if (u.layer && DISC[u.layer]) return DISC[u.layer];
  const pk = u.pick;
  if (!pk) return null;
  if (pk.kind === 'wall' || pk.kind === 'opening') return 'walls';
  if (pk.kind === 'roof') return 'roof';
  if (pk.kind === 'room') return 'finish';
  if (pk.kind === 'item') return itemLayer(app, pk);
  if (/^wd-/.test(pk.kind)) return 'notes';
  return null;
}

// ---------- framing, foundation and MEP from the drawing ----------
const UNIT = new THREE.BoxGeometry(1, 1, 1); UNIT.userData.keepGeo = true;
function trussBoxes(m) {
  const out = [], s = m.span, r = Math.max(0.6, m.rise), ang = m.along === 'x' ? Math.PI / 2 : 0, c = Math.cos(ang), sn = Math.sin(ang);
  const top = Math.hypot(s / 2, r), web = Math.hypot(s / 4, r / 2);
  m.at.forEach(({ cx, cy }) => {
    const put = (u, zc, len, h, tilt) => out.push([cx + c * u, cy + sn * u, m.base + zc - h / 2, len, 0.125, h, ang, tilt]);
    put(0, 0.2, s, 0.3, 0);
    put(-s / 4, r / 2 + 0.2, top, 0.3, Math.atan2(r, s / 2));
    put(s / 4, r / 2 + 0.2, top, 0.3, -Math.atan2(r, s / 2));
    put(0, r / 2, 0.125, r, 0);
    put(-s / 8 - s / 16, r / 4 + 0.1, web, 0.2, -Math.atan2(r / 2, s / 4));
    put(s / 8 + s / 16, r / 4 + 0.1, web, 0.2, Math.atan2(r / 2, s / 4));
  });
  return out;
}
// system → layer (null: drawn by the regular 3D builder already, or a film inside the slab)
function sysLayer(m) {
  if (m.type === 'ref' || m.type === 'dress' || m.film) return null;
  switch (m.sys) {
    case 'found': case 'rebar': return 'found';
    case 'frame': case 'intfr': case 'extfr': case 'deck': return 'frame';
    case 'ugp': case 'hvac': case 'plumb': case 'elec': case 'fire': return 'mep';
    default: return null;   // site pad, slab (the 3D slab is the regular one), roof units (drawn on the roof), envelope
  }
}
const SYS_COLOR = { ugp: '#2fb37e', plumb: '#3b82f6', elec: '#f2c230', fire: '#e5484d', hvac: '#aab4be' };
export function buildSystemLayers(v, P) {
  let S;
  try { S = buildSystems(P, v.app.catalog); } catch (e) { console.warn(e); return null; }
  const g = new THREE.Group(); g.name = 'system-layers'; g.userData.sysLayers = true;
  const low = v.quality === 'low';
  const wood = v.mat('#d6ad74', { roughness: 0.82 }), steel = v.mat('#69737d', { metalness: 0.55, roughness: 0.45 }), stud = v.mat('#b9bfc5', { metalness: 0.5, roughness: 0.45 });
  const concrete = v.mat('#a7a398', { roughness: 0.95 }), rebar = v.mat('#7a4a2c', { metalness: 0.4, roughness: 0.6 }), duct = v.mat('#c3cad0', { metalness: 0.65, roughness: 0.32 });
  const sysMat = sys => v.mat(SYS_COLOR[sys] || '#9aa3ad', { roughness: 0.5, metalness: 0.1 });
  const lit = v._litM || (v._litM = new THREE.MeshStandardMaterial({ color: '#fff7e0', emissive: '#ffe9b0', emissiveIntensity: 0.6 }));
  (S.members || []).forEach(m => {
    const lay = sysLayer(m); if (!lay) return;
    if (m.layer && P.planLayers && P.planLayers.on && P.planLayers.on[m.layer] === false) return;
    let obj = null;
    if (m.type === 'box') {
      const mat = m.light ? lit : m.sys === 'found' ? concrete : m.sys === 'frame' ? steel : m.sys === 'hvac' ? duct : sysMat(m.sys);
      obj = new THREE.Mesh(new THREE.BoxGeometry(m.len, m.h, m.wid), mat);
      obj.position.set(m.cx, m.z + m.h / 2, m.cy); obj.rotation.y = -m.ang;
    } else if (m.type === 'inst' || m.type === 'truss') {
      const boxes = m.type === 'truss' ? trussBoxes(m) : m.boxes;
      if (!boxes || !boxes.length) return;
      const mat = m.sys === 'rebar' ? rebar : m.wood || m.type === 'truss' ? wood : m.sys === 'deck' ? steel : stud;
      const im = new THREE.InstancedMesh(UNIT, mat, boxes.length);
      const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YZX');
      boxes.forEach((b, i) => { const [cx, cy, z, len, wid, h, ang, tilt] = b; e.set(0, -ang, tilt || 0); q.setFromEuler(e); M.compose(new THREE.Vector3(cx, z + h / 2, cy), q, new THREE.Vector3(len, h, wid)); im.setMatrixAt(i, M); });
      im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); obj = im;
    } else if (m.type === 'poly') {
      if (!m.deckSheet) return;
      const shape = new THREE.Shape(m.pts.map(p => new THREE.Vector2(p.x, -p.y)));
      const geo = new THREE.ExtrudeGeometry(shape, { depth: m.thick, bevelEnabled: false }); geo.rotateX(-Math.PI / 2);
      obj = new THREE.Mesh(geo, v.mat('#aeb4b8', { metalness: 0.5, roughness: 0.5 })); obj.position.y = m.z - m.thick;
    } else if (m.type === 'pipe' || m.type === 'duct') {
      const a = new THREE.Vector3(m.a.x, m.a.z, m.a.y), b = new THREE.Vector3(m.b.x, m.b.z, m.b.y), len = a.distanceTo(b);
      if (len < 0.05) return;
      const geo = m.type === 'pipe' ? new THREE.CylinderGeometry(m.r, m.r, len, low ? 6 : 12) : new THREE.BoxGeometry(m.w, len, m.h);
      obj = new THREE.Mesh(geo, m.type === 'duct' ? duct : sysMat(m.sys));
      obj.position.copy(a).add(b).multiplyScalar(0.5);
      obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    }
    if (!obj) return;
    obj.castShadow = !low; obj.receiveShadow = true;
    obj.userData.L3 = lay; obj.userData.member = { sys: m.sys, label: m.label || '' };
    obj.raycast = () => {};   // not picked: clicks go to the walls, rooms and products they belong to
    g.add(obj);
  });
  return g;
}

// ---------- applying the layers to the 3D view ----------
const FADE = new WeakMap();   // base material → Map(alpha → see-through copy)
function faded(m, a, xray) {
  if (!m || a >= 0.999) return m;
  let per = FADE.get(m); if (!per) { per = new Map(); FADE.set(m, per); }
  const k = a.toFixed(2) + (xray ? 'x' : '');
  let c = per.get(k);
  if (!c && Array.isArray(m)) { c = m.map(x => faded(x, a, xray)); per.set(k, c); }   // a wall's six faces: one copy of the list
  if (!c) {
    c = m.clone(); c.transparent = true; c.opacity = (m.transparent ? m.opacity : 1) * a; c.depthWrite = false;
    if (xray && c.emissive) { c.emissive = new THREE.Color('#5fb4ff'); c.emissiveIntensity = 0.12; }
    per.set(k, c);
  }
  return c;
}

// Show / hide / fade every piece of the 3D view by its layer. Cheap: no rebuild (framing / MEP are built the first
// time one of their layers is on).
export function applyLayers(v) {
  const app = v.app, P = app.project;
  if (!P || v.opts.studio) return;
  const st = layerState(P);
  const needSys = st.frame.on || st.mep.on || (st.found.on && st.xray);   // footings / rebar only show through a see-through slab
  if (needSys && !v._sysLayer && !v.opts.holo) { v._sysLayer = buildSystemLayers(v, P); if (v._sysLayer) v.root.add(v._sysLayer); v._shadowDirty = true; }
  // the selection highlight swaps materials: undo it, lay out, then put it back
  if (v._hl) { v._hl.forEach(([o, m]) => { o.material = m; }); v._hl = []; }
  const holo = v.opts.holo;
  const walk = (o, parentLayer) => {
    const own = ownLayer(app, o);
    const lay = own || parentLayer;
    if (lay) {
      const a = layerAlpha(st, lay) * (st.xray && o.userData.xshell ? 0.35 : 1);   // X-ray: the slab itself goes see-through over its footings
      if (lay !== parentLayer) { o.visible = a > 0.001; o.userData._lhide = !o.visible; }
      if ((o.isMesh || o.isInstancedMesh) && !holo && o.material) {
        if (o.userData._base === undefined) { o.userData._base = o.material; o.userData._cs = o.castShadow; }
        const base = o.userData._base;
        o.material = a > 0.001 ? faded(base, Math.min(1, a), st.xray && !INNER.has(lay)) : base;
        const see = a < 0.999;
        o.castShadow = see ? false : o.userData._cs;
        o.renderOrder = see ? 10 + ORDER[lay] : 0;   // see-through: inner layers first, the shell last
      }
    }
    o.children.forEach(c => walk(c, lay));
  };
  let see = false;
  v.root.children.forEach(c => walk(c, null));
  v.root.traverse(o => { if (!see && o.visible && o.userData._base !== undefined && o.material !== o.userData._base) see = true; });
  v._seeThrough = see;   // no ambient occlusion over see-through pieces (view3d.js)
  v._shadowDirty = true;
  if (v._sel) v.setSelection(v._sel, true);
}

// ---------- the 2D plan ----------
// How strongly the plan draws a kind of thing (1 = as always). Walls stay drawn faintly when their layer is off,
// so the plan can still be edited.
export function planAlpha(P, kind) {
  const st = layerState(P);
  const id = kind === 'wall' || kind === 'opening' ? 'walls' : kind === 'roof' ? 'roof' : kind === 'item' ? 'furn' : kind === 'room' ? 'finish' : kind === 'notes' ? 'notes' : null;
  if (!id) return 1;
  const l = st[id];
  const a = l.on ? Math.max(0.15, l.op) : 0;
  return id === 'walls' || id === 'finish' ? Math.max(0.18, a) : a;
}
