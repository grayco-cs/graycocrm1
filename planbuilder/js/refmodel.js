// Reference models in 3D: an IFC model, or a 3D model from SketchUp and other programs (.glb / .gltf, .obj + .mtl,
// .dae Collada, .fbx), shown next to (or inside) the PlanBuilder model to check against. A reference is never
// priced. It can be moved, turned, scaled and faded (project props → Reference models); IFC storeys can be hidden.
//
// project.refModels = [{ id, name, format, units, x, y, elev, rot, scale, opacity, visible, hidden: [storey ids], storeys, shift }]
// The file itself is kept in this browser's IndexedDB (it can be many MB) and written into the job file on Save.

import * as THREE from 'three';
import { loadWebIfc, readIfcGeometry, FT } from './ifcimport.js';
import { ask } from './ask.js';

export const MODEL_EXT = /\.(glb|gltf|obj|dae|fbx|ifc)$/i;
export const UNIT_FT = { m: FT, cm: FT / 100, mm: FT / 1000, ft: 1, in: 1 / 12 };
export const UNIT_NAMES = [['m', 'Meters'], ['cm', 'Centimeters'], ['mm', 'Millimeters'], ['ft', 'Feet'], ['in', 'Inches']];

// ---------- the files: IndexedDB, with a copy in memory ----------
const mem = new Map();   // id → { files: { name: ArrayBuffer }, main }
function db() {
  return new Promise((res, rej) => {
    if (typeof indexedDB === 'undefined') return rej(new Error('no IndexedDB'));
    const r = indexedDB.open('planbuilder-refs', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('files');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
export async function putFiles(id, bundle) {
  mem.set(id, bundle);
  try { const d = await db(); await new Promise((res, rej) => { const t = d.transaction('files', 'readwrite'); t.objectStore('files').put(bundle, id); t.oncomplete = res; t.onerror = () => rej(t.error); }); }
  catch (e) { console.warn('Reference model kept for this session only:', e); }
}
export async function getFiles(id) {
  if (mem.has(id)) return mem.get(id);
  try {
    const d = await db();
    const b = await new Promise((res, rej) => { const t = d.transaction('files', 'readonly'); const q = t.objectStore('files').get(id); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
    if (b) mem.set(id, b);
    return b || null;
  } catch (e) { return null; }
}
const b64 = buf => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = s => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; };
/** For the job file: { id: { main, files: { name: base64 } } } of every reference this job has. */
export async function exportFiles(project) {
  const out = {};
  for (const r of project.refModels || []) { const b = await getFiles(r.id); if (b) out[r.id] = { main: b.main, files: Object.fromEntries(Object.entries(b.files).map(([k, v]) => [k, b64(v)])) }; }
  return out;
}
export async function importFiles(refFiles) {
  for (const [id, b] of Object.entries(refFiles || {})) await putFiles(id, { main: b.main, files: Object.fromEntries(Object.entries(b.files || {}).map(([k, v]) => [k, unb64(v)])) });
}

// ---------- loading a model into Three.js ----------
const ext = n => (String(n).toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || '';
export function formatOf(name) { const e = ext(name); return e === 'gltf' ? 'glb' : e; }
/** A guess of the units from the model's size (the box, in the file's own units). */
export function guessUnits(format, size) {
  if (format === 'ifc' || format === 'glb' || format === 'dae') return 'm';
  const d = Math.max(size.x, size.y, size.z);
  if (d > 3000) return 'mm';
  if (format === 'fbx') return d > 60 ? 'cm' : 'm';
  if (d > 400) return 'in';
  return d > 60 ? 'ft' : 'm';   // most exporters write metres; pick other units if the size looks wrong
}

async function loadObject(bundle) {
  const name = bundle.main, f = formatOf(name), files = bundle.files;
  const urls = {}; Object.entries(files).forEach(([k, v]) => { urls[k.toLowerCase()] = URL.createObjectURL(new Blob([v])); });
  const manager = new THREE.LoadingManager();
  manager.setURLModifier(u => { const base = decodeURIComponent(String(u).split(/[\\/]/).pop().split('?')[0]).toLowerCase(); return urls[base] || u; });
  const text = n => new TextDecoder().decode(files[n]);
  try {
    if (f === 'glb') {
      const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
      const g = await new Promise((res, rej) => new GLTFLoader(manager).parse(files[name], '', res, rej));
      return g.scene;
    }
    if (f === 'obj') {
      const { OBJLoader } = await import('three/addons/loaders/OBJLoader.js');
      const l = new OBJLoader(manager);
      const mtl = Object.keys(files).find(k => /\.mtl$/i.test(k));
      if (mtl) { const { MTLLoader } = await import('three/addons/loaders/MTLLoader.js'); const m = new MTLLoader(manager).parse(text(mtl), ''); m.preload(); l.setMaterials(m); }
      return l.parse(text(name));
    }
    if (f === 'dae') {
      const { ColladaLoader } = await import('three/addons/loaders/ColladaLoader.js');
      const c = new ColladaLoader(manager).parse(text(name), '');
      return c.scene;
    }
    if (f === 'fbx') {
      const { FBXLoader } = await import('three/addons/loaders/FBXLoader.js');
      return new FBXLoader(manager).parse(files[name], '');
    }
    if (f === 'ifc') {
      const { api, W } = await loadWebIfc();
      const g = readIfcGeometry(api, W, new Uint8Array(files[name]));
      return ifcObject(g);
    }
    throw new Error('Not a 3D model PlanBuilder can show: ' + name);
  } finally { setTimeout(() => Object.values(urls).forEach(u => URL.revokeObjectURL(u)), 20000); }
}
/** IFC meshes (world metres) → one group per storey, meshes merged by colour. */
export function ifcObject(g) {
  const root = new THREE.Group(); root.userData.ifc = true;
  const byStorey = new Map();
  g.meshes.forEach(m => { const k = m.storey ?? 'none'; (byStorey.get(k) || byStorey.set(k, new Map()).get(k)); const cm = byStorey.get(k), ck = m.color.map(v => v.toFixed(3)).join(','); (cm.get(ck) || cm.set(ck, []).get(ck)).push(m); });
  byStorey.forEach((cm, sid) => {
    const sg = new THREE.Group(); sg.userData.storey = sid; sg.name = (g.storeys.find(s => s.id === sid) || {}).name || 'Other';
    cm.forEach(list => {
      let nv = 0, ni = 0; list.forEach(m => { nv += m.positions.length; ni += m.indices.length; });
      const pos = new Float32Array(nv), idx = new Uint32Array(ni); let ov = 0, oi = 0;
      list.forEach(m => { pos.set(m.positions, ov); for (let i = 0; i < m.indices.length; i++) idx[oi + i] = m.indices[i] + ov / 3; ov += m.positions.length; oi += m.indices.length; });
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.computeVertexNormals();
      const c = list[0].color, mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(c[0], c[1], c[2]), roughness: 0.75, metalness: 0.05, side: THREE.DoubleSide, transparent: c[3] < 0.99, opacity: c[3] });
      const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = true; mesh.receiveShadow = true; sg.add(mesh);
    });
    root.add(sg);
  });
  return root;
}
/** Size of a model in its own units (for the units guess). */
export async function modelInfo(bundle) {
  const obj = await loadObject(bundle);
  const box = new THREE.Box3().setFromObject(obj), size = box.getSize(new THREE.Vector3());
  let meshes = 0, tris = 0; obj.traverse(o => { if (o.isMesh) { meshes++; const g = o.geometry; tris += g.index ? g.index.count / 3 : (g.attributes.position ? g.attributes.position.count / 3 : 0); } });
  return { size, min: box.min.clone(), meshes, tris: Math.round(tris), obj };
}

function label(text) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 64; const x = c.getContext('2d');
  x.fillStyle = 'rgba(12,18,28,.82)'; x.beginPath(); x.roundRect ? x.roundRect(2, 2, 508, 60, 14) : x.rect(2, 2, 508, 60); x.fill();
  x.fillStyle = '#ffd27a'; x.font = '600 26px Inter, Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text.slice(0, 40), 256, 33);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); s.scale.set(16, 2, 1); s.renderOrder = 999; s.userData.refLabel = true;
  return s;
}

// ---------- in the 3D view ----------
/** Hooks the 3D view: keeps a "refs" group in step with project.refModels after every rebuild. */
export function attachRefs(app, view) {
  if (view._refs) return;
  const group = new THREE.Group(); group.name = 'reference models'; view.scene.add(group); view._refs = group;
  const loaded = new Map();   // id → { obj, wrap, label, loading }
  const sync = () => {
    const list = (app.project && app.project.refModels) || [];
    const want = new Set(list.map(r => r.id));
    loaded.forEach((v, id) => { if (!want.has(id)) { group.remove(v.wrap); loaded.delete(id); } });
    group.visible = !view.opts.studio;
    list.forEach(r => {
      let e = loaded.get(r.id);
      if (!e) {
        e = { wrap: new THREE.Group(), loading: true }; loaded.set(r.id, e); group.add(e.wrap);
        getFiles(r.id).then(b => b ? loadObject(b) : Promise.reject(new Error('The file of this reference model is not in this browser. Open the job file it was saved in.')))
          .then(obj => { e.obj = obj; e.loading = false; e.wrap.add(obj); e.label = label('Reference · not priced'); e.wrap.add(e.label); place(r, e); view.render(); app.onRefLoaded && app.onRefLoaded(r.id); })
          .catch(err => { e.loading = false; e.error = err.message; console.warn(err); app.toast && app.toast(`${r.name}: ${err.message}`, 6000); });
      }
      if (e.obj) place(r, e);
    });
  };
  const place = (r, e) => {
    const k = (UNIT_FT[r.units] || 1) * (r.scale || 1), lv = app.project.levels[0];
    e.wrap.visible = r.visible !== false;
    e.obj.scale.setScalar(k);
    // IFC: aligned with the plan made from it (same shift); others: their own origin at (x, y, elev)
    const sh = r.shift || { x: 0, y: 0, z: 0 };
    e.obj.position.set(-sh.x, -(sh.z || 0), -sh.y);
    e.wrap.position.set(r.x || 0, (r.elev || 0) + (lv ? 0 : 0), r.y || 0);
    e.wrap.rotation.y = -(r.rot || 0) * Math.PI / 180;
    const op = r.opacity ?? 1;
    e.obj.traverse(o => {
      if (o.userData.storey != null) o.visible = !(r.hidden || []).includes(o.userData.storey);
      if (!o.isMesh) return;
      (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { if (m.userData.op0 == null) m.userData.op0 = m.opacity ?? 1; m.userData.tr0 = m.userData.tr0 ?? m.transparent; m.opacity = m.userData.op0 * op; m.transparent = m.userData.tr0 || op < 0.99; m.depthWrite = op > 0.5; });
    });
    // the label sits over the model
    e.label.visible = false;
    const box = new THREE.Box3().setFromObject(e.obj);
    if (!box.isEmpty()) { const c = box.getCenter(new THREE.Vector3()), wc = e.wrap.worldToLocal(c.clone()); const top = e.wrap.worldToLocal(new THREE.Vector3(c.x, box.max.y, c.z)); e.label.position.set(wc.x, top.y + 2.5, wc.z); e.label.visible = true; }
  };
  const orig = view.rebuild.bind(view);
  view.rebuild = function () { const r = orig(); try { sync(); this.render(); } catch (e) { console.warn(e); } return r; };
  view.refBox = () => { const b = new THREE.Box3(); loaded.forEach(e => { if (e.obj && e.wrap.visible) b.expandByObject(e.obj); }); return b; };
  view.refsLoaded = () => [...loaded.values()].every(e => !e.loading);
  view.refInfo = () => [...loaded.entries()].map(([id, e]) => ({ id, loaded: !!e.obj, error: e.error || '', meshes: e.obj ? (() => { let n = 0; e.obj.traverse(o => { if (o.isMesh) n++; }); return n; })() : 0 }));
  view.fitAll = () => {
    const b = new THREE.Box3().setFromObject(view.root); b.union(view.refBox());
    if (b.isEmpty()) return view.fit();
    const c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3()), r = Math.max(s.x, s.z, s.y * 1.5) * 0.9 + 10;
    view._fitShadows && view._fitShadows(c, s);
    view.flyTo(new THREE.Vector3(c.x + r * 0.75, c.y + r * 0.6, c.z + r * 1.0), c, 0);
  };
  sync();
}

// ---------- the panel (project props, nothing selected) ----------
export function refPanel(app, h) {
  const P = app.project, list = P.refModels || [];
  if (!list.length) return null;
  const wrap = h('div', { class: 'ref-panel' }, h('hr', { class: 'sep' }), h('h3', {}, 'Reference models'), h('p', { class: 'hint', style: 'margin:0 0 6px' }, 'Shown in 3D to check against. Reference, not priced.'));
  const num = (label, v, fn, step = 1) => h('label', { class: 'f' }, h('span', {}, label), h('input', { type: 'number', step: String(step), value: String(+(+v || 0).toFixed(3)), onchange: e => { fn(+e.target.value || 0); app.commit('Reference model moved'); } }));
  list.forEach(r => {
    const card = h('div', { class: 'ref-card' },
      h('div', { class: 'row', style: 'align-items:center;gap:6px' }, h('input', { type: 'checkbox', checked: r.visible !== false, title: 'Show', onchange: e => { r.visible = e.target.checked; app.commit(r.visible ? 'Reference shown' : 'Reference hidden'); } }), h('b', {}, r.name), h('span', { class: 'tag ref-tag' }, `${String(r.format).toUpperCase()} · reference, not priced`)),
      h('div', { class: 'ref-grid' },
        num('Move X (ft)', r.x, v => { r.x = v; }, 0.5), num('Move Y (ft)', r.y, v => { r.y = v; }, 0.5), num('Up (ft)', r.elev, v => { r.elev = v; }, 0.5),
        num('Turn (°)', r.rot, v => { r.rot = v; }, 15), num('Scale', r.scale ?? 1, v => { r.scale = v > 0 ? v : 1; }, 0.1),
        h('label', { class: 'f' }, h('span', {}, 'Units'), h('select', { onchange: e => { r.units = e.target.value; app.commit('Reference units'); } }, UNIT_NAMES.map(([k, n]) => h('option', { value: k, selected: r.units === k }, n))))),
      h('label', { class: 'f full' }, h('span', {}, 'Fade'), h('input', { type: 'range', min: '0.1', max: '1', step: '0.05', value: String(r.opacity ?? 1), onchange: e => { r.opacity = +e.target.value; app.commit('Reference fade'); } })),
      (r.storeys || []).length > 1 ? h('div', { class: 'row', style: 'flex-wrap:wrap;gap:8px;font-size:12px' }, ...r.storeys.map(s => h('label', {}, h('input', { type: 'checkbox', checked: !(r.hidden || []).includes(s.id), onchange: e => { r.hidden = (r.hidden || []).filter(x => x !== s.id); if (!e.target.checked) r.hidden.push(s.id); app.commit('Storey ' + (e.target.checked ? 'shown' : 'hidden')); } }), ' ' + s.name))) : null,
      h('div', { class: 'row' },
        h('button', { class: 'btn small', onclick: async () => { await app.setView('3d'); app.view3d && app.view3d.fitAll && app.view3d.fitAll(); } }, '👁 Show in 3D'),
        h('button', { class: 'btn small danger', onclick: async () => { if (!(await ask(`Take the reference model "${r.name}" off this job? (↶ Undo puts it back.)`, { ok: 'Take it off' }))) return; P.refModels = P.refModels.filter(x => x !== r); app.commit('Reference model removed'); } }, 'Remove')));
    wrap.append(card);
  });
  return wrap;
}
