// GLB in / out (patch PBSHELL).
// Export: a copy of the model's geometry and materials only. Every userData (takeoff info, quantities, any price) and every
// name except the trade layer is dropped, so a .glb handed to a sub, a customer or another program never carries a dollar
// figure or an internal note. Import: an outside model shown as a SECOND OPINION layer: drawn ghosted beside ours, never
// pickable as a takeoff item and never counted in any quantity (our plan reading stays the source).
import * as THREE from 'three';

const PRICEY = /\$|price|cost|amount|total|markup|rate/i;

/** root (THREE.Object3D) → Blob (.glb) with no userData and plain names */
export async function exportCleanGLB(root, opts = {}) {
  const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
  const copy = root.clone(true);
  const drop = [];
  copy.traverse(o => {
    if ((!o.visible && opts.visibleOnly !== false) || o.isSprite || o.userData.edge || o.userData.secondOpinion) drop.push(o);
    o.userData = {};
    o.name = /^[a-z]{2,20}$/.test(o.name || '') && !PRICEY.test(o.name) ? o.name : '';
    if (o.material) { const M = Array.isArray(o.material) ? o.material : [o.material]; o.material = M.map(m => { const c = m.clone(); c.userData = {}; c.name = ''; c.clippingPlanes = null; return c; }); if (o.material.length === 1) o.material = o.material[0]; }
  });
  drop.forEach(o => o.parent && o.parent.remove(o));
  return new Promise((res, rej) => new GLTFExporter().parse(copy, r => res(new Blob([r], { type: 'model/gltf-binary' })), rej, { binary: true, onlyVisible: true }));
}

/** a .glb / .gltf file → a ghosted group placed on our model (same feet units when the file is in meters: scaled ×3.2808) */
export async function importSecondOpinion(file, opts = {}) {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const buf = await file.arrayBuffer();
  const gltf = await new Promise((res, rej) => new GLTFLoader().parse(buf, '', res, rej));
  const g = new THREE.Group(); g.name = 'secondopinion'; g.add(gltf.scene);
  const units = opts.units || 'm'; if (units === 'm') g.scale.setScalar(3.28084);
  const ghost = new THREE.MeshStandardMaterial({ color: opts.color || '#c88cff', transparent: true, opacity: 0.28, depthWrite: false, roughness: 0.6 });
  const edgeM = new THREE.LineBasicMaterial({ color: opts.color || '#c88cff', transparent: true, opacity: 0.7 });
  const meshes = []; g.traverse(o => { if (o.isMesh) meshes.push(o); });
  meshes.forEach(o => { o.material = ghost; o.castShadow = false; o.raycast = () => {}; o.userData = { secondOpinion: true };
    if (o.geometry && o.geometry.attributes.position && o.geometry.attributes.position.count < 200000) { const e = new THREE.LineSegments(new THREE.EdgesGeometry(o.geometry, 30), edgeM); e.raycast = () => {}; o.add(e); } });
  g.userData = { secondOpinion: true, name: String(file.name || 'model').slice(0, 80), meshes: meshes.length };
  return g;
}

/** fit an imported group onto a target box (centre + floor), keeping its scale */
export function placeOn(g, box) {
  const b = new THREE.Box3().setFromObject(g); if (b.isEmpty()) return;
  const c = b.getCenter(new THREE.Vector3()), t = box.getCenter(new THREE.Vector3());
  g.position.x += t.x - c.x; g.position.z += t.z - c.z; g.position.y += box.min.y - b.min.y;
}
