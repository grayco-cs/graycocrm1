// The water-damage marking and the drying log in 3D: wet floor areas, wall flood-cut bands, wet ceilings, the source of
// loss pin, moisture points (colored for the day picked on the timeline) and the drying equipment running that day.
import * as THREE from 'three';
import { roomWD, roomEdges, pointState, stateColor, equipOn, equipKind } from './water.js';
import { areaColor } from './water2d.js';

const LABELS = new Map();
function labelSprite(text, bg, fg = '#ffffff', size = 1) {
  const key = text + '|' + bg + '|' + fg;
  let tex = LABELS.get(key);
  if (!tex) {
    const c = document.createElement('canvas'), ctx = c.getContext('2d');
    ctx.font = '600 40px system-ui, sans-serif';
    const w = Math.ceil(ctx.measureText(text).width) + 36; c.width = w; c.height = 64;
    ctx.font = '600 40px system-ui, sans-serif';
    ctx.fillStyle = bg; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(0, 4, w, 56, 14) : ctx.rect(0, 4, w, 56); ctx.fill();
    ctx.fillStyle = fg; ctx.textBaseline = 'middle'; ctx.fillText(text, 18, 33);
    tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.userData = { w, h: 64 };
    if (LABELS.size > 200) LABELS.clear();
    LABELS.set(key, tex);
  }
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  const k = 0.012 * size; sp.scale.set(tex.userData.w * k, tex.userData.h * k, 1);
  sp.renderOrder = 6;
  return sp;
}
const tmat = (color, opacity, extra = {}) => new THREE.MeshStandardMaterial({ color: new THREE.Color(color), transparent: opacity < 1, opacity, roughness: 0.6, metalness: 0, depthWrite: opacity >= 1, side: THREE.DoubleSide, ...extra });

export function buildWater3D(view, P, day, opts = {}) {
  const grp = new THREE.Group(); grp.userData.wd = true;
  const W = P.water;
  const upTo = view.opts.upTo < 0 ? P.levels.length - 1 : Math.min(view.opts.upTo, P.levels.length - 1);
  P.levels.forEach((level, li) => {
    if (li > upTo) return;
    const g = new THREE.Group(); g.position.y = level.elevation; grp.add(g);
    const cutAt = li === upTo && view.opts.cutaway ? Math.min(4, level.height) : null;
    level.rooms.forEach(r => {
      if (!r.wd) return;
      const wd = roomWD(r), H = r.height || level.height;
      const fc = areaColor(P, r, day, 'floor');
      wd.floor.forEach(pts => {
        const geo = new THREE.ShapeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(p.x, -p.y)))); geo.rotateX(-Math.PI / 2);
        const m = new THREE.Mesh(geo, tmat(fc, 0.62, { emissive: new THREE.Color(fc), emissiveIntensity: 0.25 })); m.position.y = 0.07; m.renderOrder = 3;
        m.userData.pick = { kind: 'room', id: r.id, levelId: level.id };
        g.add(m);
        const ln = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts.map(p => new THREE.Vector3(p.x, 0.09, p.y))), new THREE.LineBasicMaterial({ color: new THREE.Color(fc) }));
        g.add(ln);
      });
      if (!cutAt) wd.ceil.forEach(pts => {
        const geo = new THREE.ShapeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(p.x, -p.y)))); geo.rotateX(-Math.PI / 2);
        const m = new THREE.Mesh(geo, tmat('#7b4fd6', 0.5)); m.position.y = H - 0.12; m.renderOrder = 3; g.add(m);
      });
      const wc = areaColor(P, r, day, 'wall');
      roomEdges(r).forEach(e => {
        let h = +wd.cuts[e.i] || 0; if (h <= 0 || e.len < 0.2) return;
        if (cutAt != null) h = Math.min(h, cutAt);
        const ang = Math.atan2(e.dir.y, e.dir.x), off = 0.3;
        const band = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.1, e.len - 0.5), h, 0.05), tmat(wc, 0.55, { emissive: new THREE.Color(wc), emissiveIntensity: 0.2 }));
        band.position.set((e.a.x + e.b.x) / 2 + e.inward.x * off, h / 2 + 0.02, (e.a.y + e.b.y) / 2 + e.inward.y * off);
        band.rotation.y = -ang; band.renderOrder = 4; g.add(band);
        const top = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.1, e.len - 0.5), 0.09, 0.08), tmat('#ffffff', 1, { emissive: new THREE.Color(wc), emissiveIntensity: 0.6 }));
        top.position.set(band.position.x, h, band.position.z); top.rotation.y = -ang; g.add(top);
        if (opts.labels !== false) { const sp = labelSprite(`flood cut ${h >= 1 ? Math.round(h * 10) / 10 + ' ft' : Math.round(h * 12) + ' in'}`, wc, '#fff', 0.7); sp.position.set(band.position.x + e.inward.x * 0.3, h + 0.45, band.position.z + e.inward.y * 0.3); g.add(sp); }
      });
    });
    if (!W) return;
    W.points.filter(p => p.levelId === level.id).forEach(p => {
      const st = pointState(p, day), col = stateColor(st);
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.32, 20, 14), tmat(col, 1, { emissive: new THREE.Color(col), emissiveIntensity: 0.45, roughness: 0.35 }));
      const y = (p.surface || 'floor') === 'wall' ? Math.max(0.3, +p.h || 1) : 0.3;
      m.position.set(p.x, y, p.y); m.userData.pick = { kind: 'wd-pt', id: p.id, levelId: level.id }; g.add(m);
      if (opts.labels !== false && (p.name || st.v != null)) { const sp = labelSprite(`${p.name || ''}${st.v != null ? ' ' + st.v : ''}`.trim(), col, '#fff', 0.6); sp.position.set(p.x, y + 0.75, p.y); g.add(sp); }
    });
    W.equip.filter(e => e.levelId === level.id && (!day || equipOn(e, day))).forEach(e => {
      const k = equipKind(e.kind);
      const size = { am: [1.5, 1.2, 1.1], lgr: [1.5, 1.3, 2.4], conv: [1.4, 1.1, 1.9], scrub: [1.5, 1.5, 1.5], inject: [1.2, 0.9, 0.9] }[e.kind] || [1.4, 1.2, 1.2];
      const unit = new THREE.Group(); unit.position.set(e.x, 0, e.y); unit.rotation.y = -(e.rot || 0) * Math.PI / 180;
      const body = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[2], size[1]), tmat(k.color, 1, { roughness: 0.45 }));
      body.position.y = size[2] / 2 + 0.05; body.castShadow = true; body.userData.pick = { kind: 'wd-eq', id: e.id, levelId: level.id }; unit.add(body);
      if (e.kind === 'am') { const nz = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.2, 18), tmat('#1b2330', 1)); nz.rotation.z = Math.PI / 2; nz.position.set(size[0] / 2 + 0.1, size[2] / 2 + 0.05, 0); unit.add(nz); }
      if (e.kind === 'inject') { const hose = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.6, 6), tmat('#1b2330', 1)); hose.rotation.z = Math.PI / 2.6; hose.position.set(0.9, 0.9, 0); unit.add(hose); }
      g.add(unit);
      if (opts.labels !== false) { const sp = labelSprite(k.short + (e.label ? ' ' + e.label : ''), k.color, '#fff', 0.6); sp.position.set(e.x, size[2] + 0.6, e.y); g.add(sp); }
    });
    W.sources.filter(s => s.levelId === level.id).forEach(s => {
      const pin = new THREE.Group(); pin.position.set(s.x, 0, s.y);
      const blue = tmat('#0e5ec9', 1, { emissive: new THREE.Color('#0e5ec9'), emissiveIntensity: 0.35, roughness: 0.3 });
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.45, 24, 16), blue); ball.position.y = 3.2;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.43, 0.9, 24), blue); tip.position.y = 2.6; tip.rotation.x = Math.PI;
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.2, 8), tmat('#0e5ec9', 1)); stick.position.y = 1.1;
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.9, 32), tmat('#0e5ec9', 0.6)); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.08;
      [ball, tip, stick].forEach(m => { m.userData.pick = { kind: 'wd-src', id: s.id, levelId: level.id }; });
      pin.add(ball, tip, stick, ring); g.add(pin);
      if (opts.labels !== false) { const sp = labelSprite('Source: ' + (s.text || 'source of loss'), '#0e5ec9', '#fff', 0.85); sp.position.set(s.x, 4.3, s.y); g.add(sp); }
    });
  });
  return grp;
}
