// outdoorthumb.js — patch OUTDOOR: small pictures for the outdoor picker. A thing (a grill, a pool table, a garage door) is the same 3D piece as in
// the yard, drawn once and kept as a picture; a material is a piece of its own texture. '' when the computer has no 3D.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildOutdoor, buildOutdoorOpening } from './outdoor3d.js';
import * as C from './outdoor-core.js';
import * as T from './outdoortex.js';

const W = 208, H = 146, urls = new Map(); let R = null, dead = false;
function start() {
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(W, H, false); r.setPixelRatio(1); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0;
  const s = new THREE.Scene(), pm = new THREE.PMREMGenerator(r); s.background = new THREE.Color('#d5d0c5'); s.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); s.environmentIntensity = 0.6;
  const sun = new THREE.DirectionalLight('#fff6e8', 2.1); sun.position.set(4, 7, 6); s.add(sun, new THREE.HemisphereLight('#ffffff', '#d8cfbf', 0.6)); return { r, s, cam: new THREE.PerspectiveCamera(26, W / H, 0.05, 400) };
}
const LOOKS = { game: 'wood.felt.neon.word.fabric', fur: 'fabric.frame', cook: '', fire: 'face.mantle.mwood.cap', pit: 'face', wall: 'face', fence: 'wood', tv: '', light: '', plant: '' };
export function pieceUrl(p, od, catalog) {
  if (dead || !p || !p.ok) return ''; const o = od || {}, key = [p.id, ...(LOOKS[p.ok] || '').split('.').map(k => o[k])].join('|'); if (urls.has(key)) return urls.get(key); let u = '';
  try {
    R = R || start(); const L = { id: 'x', walls: [], items: [], rooms: [], openings: [], elevation: 0, height: 9 }, P = { levels: [L], roofs: [], settings: {} }, v = { app: { catalog, project: P }, opts: { showRoof: true }, quality: 'low' }, g = new THREE.Group(); g.userData.pick = { kind: 'item', id: 'x' }; let dir = new THREE.Vector3(0.62, 0.4, 1);
    if (p.kind === 'opening') { buildOutdoorOpening(v, g, p, {}, p.w, p.h, 0.5); dir = new THREE.Vector3(0.16, 0.05, 1); }
    else { const k = p.ok === 'kpart' ? 'kitchen' : p.ok, w = p.ok === 'wall' || p.ok === 'fence' ? 7 : p.ov === 'hedge' ? 6 : 0, keep = {}; Object.entries(o).forEach(([a, b]) => { if ((LOOKS[k] || '').split('.').includes(a) && b) keep[a] = b; }); const it = C.make(L, catalog, k, 0, 0, 0, p.ok === 'kpart' ? { w: p.w + 0.9, d: C.RUN, h: 3 } : w ? { w } : {}, p.ok === 'kpart' ? { parts: p.ov } : p.ok === 'fire' ? { ...keep, chim: p.ov === 'linear' ? '0' : '1' } : keep, p.ok === 'kpart' ? undefined : p.id); it.elev = 0; buildOutdoor(v, g, it, L); if (/^(tv|light)$/.test(p.ok) || /^(dart|neon|shelf|wallspk)$/.test(p.ov)) dir.set(0.35, 0.12, 1); }
    R.s.add(g); const b = new THREE.Box3().setFromObject(g); if (p.ok === 'fire' && b.max.y > 9) b.max.y = 9; const c = b.getCenter(new THREE.Vector3()), d = dir.normalize(), cam = R.cam; cam.position.copy(c).add(d); cam.lookAt(c); cam.updateMatrixWorld();
    const inv = new THREE.Matrix4().copy(cam.matrixWorld).invert(), t = Math.tan(cam.fov * Math.PI / 360); let far = 0.4; for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) { const q = new THREE.Vector3(x, y, z).applyMatrix4(inv), z0 = q.z + 1; far = Math.max(far, z0 + Math.abs(q.y) / t, z0 + Math.abs(q.x) / (t * cam.aspect)); }
    cam.position.copy(c).addScaledVector(d, far * 1.05); cam.updateMatrixWorld(); R.r.render(R.s, cam); u = R.r.domElement.toDataURL('image/jpeg', 0.86); R.s.remove(g); g.traverse(q => { if (q.isMesh && !q.geometry.userData.keepGeo) q.geometry.dispose(); });
  } catch (e) { console.warn('outdoor picture', e); if (!R) dead = true; }
  urls.set(key, u); return u;
}
const mats = new Map(); export const matUrl = (p, ft) => { if (!p) return ''; const k = p.id + ft; if (!mats.has(k)) { let u = ''; try { u = T.swatch(p, 120, ft); } catch (e) { u = ''; } mats.set(k, u); } return mats.get(k); };

/* what is picked gets a line around it in the 3D instead of a color over it: the wood and stone he is choosing stay as they are */
export function selLine(v, P, o) {
  if (v._odSel) { v.scene.remove(v._odSel); v._odSel.geometry.dispose(); v._odSel = null; } if (!o || !P) return; const L = P.levels.find(l => l.items.includes(o) || l.rooms.includes(o)); if (!L) return; const pts = [], y0 = o.points ? (L.elevation || 0) - 0.88 : C.baseOf(P, o) + (o.elev || 0), y1 = y0 + (o.points ? 0 : o.od.k === 'cover' ? o.h : Math.max(0.3, o.h)), q = o.points || C.box(o);
  q.forEach((a, i) => { const b = q[(i + 1) % q.length]; pts.push(a.x, y0, a.y, b.x, y0, b.y); if (y1 > y0) pts.push(a.x, y1, a.y, b.x, y1, b.y, a.x, y0, a.y, a.x, y1, a.y); }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); v._odSel = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#2ee6b8', depthTest: false, transparent: true, opacity: 0.95, toneMapped: false })); v._odSel.renderOrder = 999; v.scene.add(v._odSel);
}
