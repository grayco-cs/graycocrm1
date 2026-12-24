// roomthumb.js — patch ROOMDESIGN: a small picture of a model (a range, a toilet, a tub) in the list you pick from: the same 3D piece as on the
// plan, drawn once and kept as a picture. One small renderer for all of them; '' when the computer has no 3D (the list then shows a line drawing).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildRoomFix, mergeGroup } from './roomfix3d.js';

const W = 192, H = 134, urls = new Map(); let R = null, dead = false;
function make() {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true }); r.setSize(W, H, false); r.setPixelRatio(1); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.02;
  const s = new THREE.Scene(), pm = new THREE.PMREMGenerator(r); s.background = new THREE.Color('#cdc8be'); s.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); s.environmentIntensity = 0.62; const sun = new THREE.DirectionalLight('#ffffff', 1.5); sun.position.set(3, 6, 5); s.add(sun, new THREE.HemisphereLight('#ffffff', '#efe9e0', 0.7)); return { r, s, cam: new THREE.PerspectiveCamera(26, W / H, 0.05, 200) };
}
export function modelUrl(p, look, catalog, kind) {
  if (dead || !p || !(p.rk || kind)) return ''; const L = look || {}, key = [p.id, L.cab, L.counter, L.metal, L.hw, L.tile, L.pan, L.fst, L.bas, L.hng].join('|'); if (urls.has(key)) return urls.get(key); let u = '';
  try {
    R = R || make(); const wet = p.rk === 'shower' || (p.rk === 'tub' && /alcove|deck|corner/.test(p.v)) || p.rk === 'gdoor', it = { id: 'x', productId: p.id, x: 0, y: 0, rot: 0, w: p.w, d: p.d, h: p.h, elev: 0, look: { ...L, sides: wet && p.v !== 'corner' ? 'bl' : '', ...(p.id === 'rd-oven-tower' ? { k: 'oven' } : p.id === 'rd-pantry' ? { k: 'pantry' } : {}) } }; delete it.look.cut; ['bs', 'bst', 'pot', 'band', 'in', 'at'].forEach(q => delete it.look[q]); if (!/pantry|oven/.test(it.look.k || '')) delete it.look.k; if (!p.rk) it.look.k = kind; const rk = p.rk || kind;
    const g = new THREE.Group(), add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
    if (buildRoomFix({ openId: p.rk === 'in' ? 'x' : '', app: { catalog }, roomAt: () => null }, g, add, it, p, { id: 'x', walls: [], items: [], rooms: [], openings: [], elevation: 0, height: 9 })) {
      mergeGroup(g); R.s.add(g); const b = new THREE.Box3().setFromObject(g); if (rk === 'light' && b.max.y - b.min.y > 1.6) b.max.y = b.min.y + Math.max(1.5, (b.max.x - b.min.x) * 0.55 + 0.6);   /* a hanging light: the shade, not the long rod */ const c = b.getCenter(new THREE.Vector3()), k = rk === 'gdoor' || p.v === 'neo' ? [0.35, 0.28, 1] : rk === 'glass' ? [0.18, 0.08, 1] : rk === 'trim' || p.v === 'pot' || p.v === 'bwall' ? [0.55, 0.12, 1] : rk === 'fau' || rk === 'fill' ? [0.75, 0.35, 1] : p.v === 'walkin' ? [0.35, 0.55, 1] : /^(sink|cook|basin)$/.test(rk) ? [0.35, 1.05, 1] : /^(mir|light)$/.test(rk) ? [0.4, 0.05, 1] : wet ? [0.75, 0.5, 1] : p.rk === 'in' ? [/^(c|uc)$/.test(p.on) ? 0.9 : 0.5, p.on === 'u' ? 0.12 : p.on === 't' ? 0.4 : /^wine|shelf/.test(p.v) ? 0.25 : 0.95, 1] : [0.62, 0.42, 1], d = new THREE.Vector3(...k).normalize(), cam = R.cam; cam.position.copy(c).add(d); cam.lookAt(c); cam.updateMatrixWorld();
      const inv = new THREE.Matrix4().copy(cam.matrixWorld).invert(), t = Math.tan(cam.fov * Math.PI / 360); let far = 0.4; for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) { const q = new THREE.Vector3(x, y, z).applyMatrix4(inv), z0 = q.z + 1; far = Math.max(far, z0 + Math.abs(q.y) / t, z0 + Math.abs(q.x) / (t * cam.aspect)); }
      cam.position.copy(c).addScaledVector(d, far * 1.06); cam.updateMatrixWorld(); R.r.render(R.s, cam); u = R.r.domElement.toDataURL('image/jpeg', 0.86); R.s.remove(g); g.traverse(o => { if (o.isMesh && !o.geometry.userData.keepGeo) o.geometry.dispose(); });
    }
  } catch (e) { console.warn('model picture', e); if (!R) dead = true; }
  urls.set(key, u); return u;
}
