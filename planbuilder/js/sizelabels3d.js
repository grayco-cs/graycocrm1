// 📐 Sizes in 3D: a card over each room with its name and size (W × D), and the building's overall
// dimension lines on the ground along the two sides facing the camera. For presenting a layout the way a
// quick sketch is shown to a customer: everything readable from the high "Plan view" corner.
// The cards are drawn over the model (no depth test), never picked, and sit in the Annotations layer.

import * as THREE from 'three';
import { bbox, centroid, polyArea } from './geom.js';

// 12 → 12'   12.5 → 12'-6"   0.75 → 9"
export function fmtFt(v) {
  const t = Math.round(Math.abs(v) * 12);        // whole inches
  const ft = Math.floor(t / 12), inch = t % 12;
  if (!ft) return inch + '"';
  return inch ? `${ft}'-${inch}"` : `${ft}'`;
}

// The lines a room card shows: its name, then W × D of its outline; a room that is not a rectangle also shows its area.
export function roomCardLines(room) {
  const pts = room.points || [];
  if (pts.length < 3) return null;
  const b = bbox(pts), area = Math.abs(polyArea(pts));
  const name = String(room.name || 'Room').slice(0, 40);
  const lines = [name, `${fmtFt(b.w)} × ${fmtFt(b.h)}`];
  if (b.w * b.h > 0 && area < b.w * b.h * 0.92) lines[1] = `${Math.round(area).toLocaleString('en-US')} SF`;
  return lines;
}

function card(lines, scale = 1, big = false) {
  const fs = big ? 76 : 60, pad = 20, c = document.createElement('canvas'), x = c.getContext('2d');
  const font = (i) => `${i ? '' : 'bold '}${i ? Math.round(fs * 0.78) : fs}px Arial, Helvetica, sans-serif`;
  let w = 0; lines.forEach((l, i) => { x.font = font(i); w = Math.max(w, x.measureText(l).width); });
  c.width = Math.ceil(w + pad * 2); c.height = Math.ceil(lines.length * fs * 1.14 + pad * 1.3);
  x.fillStyle = 'rgba(255,255,255,0.9)';
  if (x.roundRect) { x.beginPath(); x.roundRect(0, 0, c.width, c.height, 16); x.fill(); } else x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = '#141414'; x.textAlign = 'center'; x.textBaseline = 'top';
  lines.forEach((l, i) => { x.font = font(i); x.fillText(l, c.width / 2, pad * 0.65 + i * fs * 1.14); });
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false, transparent: true }));
  const k = 0.024 * scale; sp.scale.set(c.width * k, c.height * k, 1); sp.renderOrder = 50;
  sp.userData.L3 = 'notes'; sp.userData.sizeLabel = true;
  return sp;
}

// Build the group. view: the 3D view (for showPhase / camera); P: the project; upTo: last level shown.
export function buildSizeLabels(view, P, upTo) {
  const g = new THREE.Group(); g.userData.L3 = 'notes'; g.userData.sizeLabels = true;
  const levels = (P.levels || []).slice(0, upTo + 1);
  levels.forEach(level => {
    const rooms = (level.rooms || []).filter(r => !r.outdoor && (!view.showPhase || view.showPhase(r)));
    const small = rooms.length > 14;
    rooms.forEach(r => {
      const lines = roomCardLines(r); if (!lines) return;
      const b = bbox(r.points), c = centroid(r.points);
      const s = Math.max(0.55, Math.min(1, Math.min(b.w, b.h) / 10)) * (small ? 0.85 : 1);
      const sp = card(lines, s); sp.position.set(c.x, (level.elevation || 0) + 0.8, c.y); g.add(sp);
    });
  });
  // overall dimensions of the first floor, on the two sides nearest the camera
  const L0 = P.levels && P.levels[0];
  const pts = []; if (L0) L0.walls.forEach(w => { if (!view.showPhase || view.showPhase(w)) pts.push(w.a, w.b); });
  if (pts.length >= 2) {
    const B = bbox(pts), cx = B.x + B.w / 2, cz = B.y + B.h / 2, off = Math.max(4, Math.min(B.w, B.h) * 0.09);
    const cam = view.camera ? view.camera.position : { x: cx + 1, z: cz + 1 };
    const zSide = cam.z >= cz ? B.y + B.h + off : B.y - off;      // the long run along x, on the camera's side
    const xSide = cam.x >= cx ? B.x + B.w + off : B.x - off;
    const mat = new THREE.MeshBasicMaterial({ color: '#1a1a1a' });
    const bar = (x1, z1, x2, z2, t = 0.22) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(Math.max(Math.abs(x2 - x1), t), 0.06, Math.max(Math.abs(z2 - z1), t)), mat);
      m.position.set((x1 + x2) / 2, 0.05, (z1 + z2) / 2); m.userData.L3 = 'notes'; g.add(m);
    };
    const tk = Math.max(1, off * 0.3), edgeZ = zSide > cz ? B.y + B.h : B.y, edgeX = xSide > cx ? B.x + B.w : B.x;
    bar(B.x, zSide, B.x + B.w, zSide); bar(B.x, zSide - tk, B.x, zSide + tk); bar(B.x + B.w, zSide - tk, B.x + B.w, zSide + tk);
    bar(B.x, edgeZ, B.x, zSide, 0.1); bar(B.x + B.w, edgeZ, B.x + B.w, zSide, 0.1);
    bar(xSide, B.y, xSide, B.y + B.h); bar(xSide - tk, B.y, xSide + tk, B.y); bar(xSide - tk, B.y + B.h, xSide + tk, B.y + B.h);
    bar(edgeX, B.y, xSide, B.y, 0.1); bar(edgeX, B.y + B.h, xSide, B.y + B.h, 0.1);
    const ds = Math.max(1, Math.min(2, Math.max(B.w, B.h) / 40));
    const a = card([fmtFt(B.w)], ds, true); a.position.set(cx, 1.2, zSide); g.add(a);
    const d = card([fmtFt(B.h)], ds, true); d.position.set(xSide, 1.2, cz); g.add(d);
  }
  return g;
}
