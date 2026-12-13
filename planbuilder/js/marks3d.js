// planbuilder/js/marks3d.js — patch AUTOTAKEOFF: ✏️ markups on the auto 3D model (staff only).
//
// Five kinds, each on its own layer: 📝 Notes · ✏️ Drawings · 📦 Objects (a box drawn on any surface, then extruded) ·
// 🛠 Repairs (a pin with type, severity and photos) · 🎨 Finishes (finishpick.js: what a room's wall / floor / base / ceiling is). Objects can be saved to the shared model library and placed again.
// Every change is one undo step (undo / redo, Ctrl+Z / Ctrl+Shift+Z). Delete archives — nothing is purged.
// Works with mouse, pen and touch: while a tool is on, one finger draws; "✋ Move" gives the finger back to the camera.
//
// The server (netlify/functions/autotakeoff.js) keeps the marks in gc_model_marks_<job> (staff-only):
//   marks-list · marks-save {marks[], restore} · marks-archive {ids[]} · library-list · library-save {item} · marks-photo-save / -get
// A drawn object's quantity is only what the person types — never filled in here. No alert / confirm / prompt: toasts and cards.
import * as THREE from 'three';
import { FINISH_OPTIONS, FINISH_CSS, optionOf, prefillFor, surfaceOfHit, locate, finishText, finishColor, pickerHtml } from './finishpick.js';

export const MARK_LAYERS = [['notes', '📝 Notes'], ['drawings', '✏️ Drawings'], ['objects', '📦 Objects'], ['repairs', '🛠 Repairs'], ['finishes', '🎨 Finishes']];
const LAYER_OF = { note: 'notes', draw: 'drawings', object: 'objects', repair: 'repairs', finish: 'finishes' };
const TRADES = ['', 'framing', 'drywall', 'paint', 'flooring', 'trim', 'doors', 'windows', 'roofing', 'siding', 'concrete', 'masonry', 'insulation', 'cabinets', 'counters', 'plumbing', 'electrical', 'hvac', 'fire', 'specialties', 'demo', 'other'];
const SEV = ['low', 'medium', 'high', 'urgent'];
const SEV_C = { low: '#5fb37a', medium: '#d9a036', high: '#e0703a', urgent: '#d64545' };
const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const r3 = v => Math.round(v * 1000) / 1000;
const clone = o => o == null ? o : JSON.parse(JSON.stringify(o));
let SEQ = 0;
export const newId = () => 'mk_' + Date.now().toString(36) + (SEQ = (SEQ + 1) % 1296).toString(36) + Math.random().toString(36).slice(2, 5);

/** The undo / redo log: each step is [{ id, before, after }] (before null = created · after null = archived). Pure — tested in Node. */
export class MarkHistory {
  constructor() { this.done = []; this.undone = []; }
  push(step) { if (step && step.length) { this.done.push(step); this.undone = []; if (this.done.length > 200) this.done.shift(); } }
  undo() { const s = this.done.pop(); if (!s) return null; this.undone.push(s); return s.map(c => ({ id: c.id, before: c.after, after: c.before })); }
  redo() { const s = this.undone.pop(); if (!s) return null; this.done.push(s); return s; }
  get canUndo() { return this.done.length > 0; }
  get canRedo() { return this.undone.length > 0; }
}

/** What a step means for the server: marks to save (restore = brought back from the archive) and ids to archive. Pure. */
export function stepCalls(step) {
  const save = [], restore = [], archive = [];
  step.forEach(c => { if (!c.after) archive.push(c.id); else if (!c.before) restore.push(c.after); else save.push(c.after); });
  return { save, restore, archive };
}

/** A drawn object box → its plain numbers (for the card and the takeoff link): footprint SF, volume CF, wall-face SF. */
export function boxNumbers(g) {
  const w = Math.abs(+g.w || 0), d = Math.abs(+g.d || 0), h = Math.abs(+g.h || 0);
  return { sf: r3(w * d), cf: r3(w * d * h), faces: r3(2 * (w + d) * h), lf: r3(2 * (w + d)) };
}

function labelTex(text, bg, fg = '#fff') {
  const c = document.createElement('canvas'), g = c.getContext('2d'), f = 30;
  g.font = `600 ${f}px Inter, system-ui, sans-serif`; const t = String(text).slice(0, 40), w = Math.min(560, g.measureText(t).width + 34);
  c.width = Math.ceil(w); c.height = 52; g.font = `600 ${f}px Inter, system-ui, sans-serif`;
  g.fillStyle = bg; const r = 14; g.beginPath(); g.moveTo(r, 0); g.arcTo(c.width, 0, c.width, c.height, r); g.arcTo(c.width, c.height, 0, c.height, r); g.arcTo(0, c.height, 0, 0, r); g.arcTo(0, 0, c.width, 0, r); g.fill();
  g.fillStyle = fg; g.textBaseline = 'middle'; g.fillText(t, 17, c.height / 2 + 1);
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.userData = { w: c.width, h: c.height }; return tx;
}

export const MARKS_CSS = `
.mk-bar{position:absolute;left:274px;right:12px;margin:0 auto;width:max-content;bottom:46px;display:flex;gap:5px;flex-wrap:wrap;justify-content:center;max-width:calc(100% - 290px);padding:7px;border-radius:16px;z-index:6}
.mk-bar button{min-width:44px;min-height:44px;border:0;border-radius:11px;background:rgba(255,255,255,.07);color:inherit;font:600 13px Inter,system-ui,sans-serif;padding:0 9px;white-space:nowrap;cursor:pointer;touch-action:manipulation}
.mk-bar button.on{background:#d9a036;color:#16171a}.mk-bar button:disabled{opacity:.35;cursor:default}.mk-bar .sep{width:1px;background:rgba(255,255,255,.15);margin:4px 2px}
.mk-lay{position:absolute;right:12px;top:12px;padding:10px 12px;border-radius:14px;z-index:6;font:13px Inter,system-ui,sans-serif;min-width:170px}
.mk-lay h4{margin:0 0 6px;font-size:12px;letter-spacing:.06em;text-transform:uppercase;opacity:.7}.mk-lay label{display:flex;gap:8px;align-items:center;min-height:32px;cursor:pointer}
.mk-lay .n{margin-left:auto;opacity:.6;font-size:12px}
.mk-ed{position:absolute;left:274px;top:12px;width:min(330px,calc(100% - 24px));max-height:calc(100% - 110px);overflow:auto;padding:12px 14px;border-radius:14px;z-index:7;font:13px Inter,system-ui,sans-serif}
.mk-ed h3{margin:0 0 8px;font-size:15px}.mk-ed label{display:block;margin:8px 0 3px;font-size:12px;opacity:.75}
.mk-ed input,.mk-ed textarea,.mk-ed select{width:100%;box-sizing:border-box;min-height:38px;border-radius:9px;border:1px solid rgba(255,255,255,.18);background:rgba(0,0,0,.25);color:inherit;font:inherit;padding:6px 9px}
.mk-ed textarea{min-height:70px;resize:vertical}.mk-ed .row{display:flex;gap:8px}.mk-ed .row>*{flex:1}
.mk-ed .acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}.mk-ed .acts button{min-height:40px;border:0;border-radius:10px;padding:0 12px;font:600 13px Inter,system-ui,sans-serif;cursor:pointer;background:rgba(255,255,255,.1);color:inherit}
.mk-ed .acts .pri{background:#d9a036;color:#16171a}.mk-ed .acts .del{background:rgba(214,69,69,.2);color:#ff9d9d}.mk-ed .x{float:right;border:0;background:none;color:inherit;font-size:16px;cursor:pointer;min-width:36px;min-height:36px}
.mk-ed .hint{font-size:12px;opacity:.65;margin-top:6px}.mk-ed .nums{font-size:12px;opacity:.8;margin-top:6px}
.mk-ph{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}.mk-ph img{width:72px;height:72px;object-fit:cover;border-radius:8px}
.mk-lib{position:absolute;right:12px;top:250px;width:min(300px,calc(100% - 24px));max-height:calc(100% - 380px);overflow:auto;padding:10px 12px;border-radius:14px;z-index:7;font:13px Inter,system-ui,sans-serif}
.mk-lib button.it{display:block;width:100%;text-align:left;min-height:40px;border:0;border-radius:9px;background:rgba(255,255,255,.07);color:inherit;margin:4px 0;padding:6px 10px;font:inherit;cursor:pointer}
.mk-lib button.it.on{outline:2px solid #d9a036}
.mk-toast{position:absolute;left:50%;top:14px;transform:translateX(-50%);padding:9px 14px;border-radius:12px;z-index:9;font:13px Inter,system-ui,sans-serif;display:flex;gap:10px;align-items:center}
.mk-toast button{border:0;border-radius:8px;background:#d9a036;color:#16171a;font:600 12px Inter,system-ui,sans-serif;min-height:30px;padding:0 10px;cursor:pointer}
.mk-ro{position:absolute;left:50%;bottom:14px;transform:translateX(-50%);padding:9px 14px;border-radius:12px;z-index:6;font:13px Inter,system-ui,sans-serif}
.t3d-light .mk-ed input,.t3d-light .mk-ed textarea,.t3d-light .mk-ed select{background:#fff;border-color:#cfc9bf}
.t3d-light .mk-bar button,.t3d-light .mk-ed .acts button,.t3d-light .mk-lib button.it{background:rgba(0,0,0,.06)}
@media (max-width:700px){.mk-bar{left:8px;right:8px;max-width:calc(100% - 16px)}.mk-ed{left:12px}.mk-lay{top:auto;bottom:170px;right:8px;min-width:0}.mk-bar{bottom:40px}}
`;

/**
 * new Markups(viewer, { api(action, body) → Promise<json>, canEdit, marks, readOnly, onChange })
 * viewer: a Trade3D (uses its el / scene / camera / renderer / controls / root).
 */
export class Markups {
  constructor(v, opts = {}) {
    this.v = v; this.opts = opts; this.api = opts.api || (async () => ({ ok: false }));
    this.canEdit = !!opts.canEdit && !opts.readOnly;
    this.marks = (opts.marks || []).filter(m => m && !m.archived).map(clone);
    this.hist = new MarkHistory(); this.tool = 'move'; this.sel = null; this.lib = []; this.libPick = null;
    this.layerOn = Object.fromEntries(MARK_LAYERS.map(([k]) => [k, true]));
    this.photoCache = {};
    this.group = new THREE.Group(); this.group.name = 'markups'; v.scene.add(this.group);
    this.sub = {}; MARK_LAYERS.forEach(([k]) => { const g = new THREE.Group(); g.name = k; this.sub[k] = g; this.group.add(g); });
    this.ray = new THREE.Raycaster();
    this._ui(); this.redraw();
    if (this.canEdit) this._input();
  }

  // ---------------------------------------------------------------- drawing the marks
  _obj(m) {
    const g = m.geom || {}, o = new THREE.Group(); o.userData.markId = m.id;
    const p = Array.isArray(g.p) ? new THREE.Vector3(+g.p[0] || 0, +g.p[1] || 0, +g.p[2] || 0) : null;
    const pin = (color, label) => {
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 12), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35 }));
      head.position.copy(p).add(new THREE.Vector3(0, 3.2, 0)); head.userData.markId = m.id; o.add(head);
      const pole = new THREE.Line(new THREE.BufferGeometry().setFromPoints([p, head.position]), new THREE.LineBasicMaterial({ color })); pole.raycast = () => {}; o.add(pole);
      if (label) { const t = labelTex(label, color, '#16171a'), sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
        const s = 0.034; sp.scale.set(t.userData.w * s, t.userData.h * s, 1); sp.position.copy(head.position).add(new THREE.Vector3(0, 1.4, 0)); sp.renderOrder = 20; sp.userData.markId = m.id; o.add(sp); }
    };
    if (m.kind === 'note' && p) pin(m.color || '#f2c94c', '📝 ' + (m.text || 'Note').split('\n')[0]);
    else if (m.kind === 'repair' && p) { const r = m.repair || {}; pin(SEV_C[r.severity] || SEV_C.medium, '🛠 ' + (r.type || 'Repair') + ((r.photos || []).length ? ' · 📷' + r.photos.length : '')); }
    else if (m.kind === 'draw' && Array.isArray(g.pts) && g.pts.length > 1) {
      const pts = g.pts.map(q => new THREE.Vector3(+q[0] || 0, +q[1] || 0, +q[2] || 0));
      const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), Math.min(600, pts.length * 3), Math.max(0.04, (+m.width || 2) * 0.04), 6, false),
        new THREE.MeshBasicMaterial({ color: m.color || '#ff5a36' }));
      tube.userData.markId = m.id; o.add(tube);
    } else if (m.kind === 'object' && p) {
      const w = Math.max(0.1, Math.abs(+g.w || 1)), d = Math.max(0.1, Math.abs(+g.d || 1)), h = Math.max(0.05, Math.abs(+g.h || 1)), col = m.color || '#4aa3df';
      const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: col, transparent: true, opacity: 0.72, roughness: 0.6 }));
      box.position.set(p.x, p.y + h / 2, p.z); box.rotation.y = +g.rot || 0; box.userData.markId = m.id; o.add(box);
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(box.geometry), new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.8 })); e.position.copy(box.position); e.rotation.copy(box.rotation); e.raycast = () => {}; o.add(e);
      if (m.text || (m.link && m.link.item)) { const t = labelTex('📦 ' + (m.text || m.link.item).split('\n')[0], col, '#fff'), sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
        const s = 0.03; sp.scale.set(t.userData.w * s, t.userData.h * s, 1); sp.position.set(p.x, p.y + h + 1.2, p.z); sp.renderOrder = 20; sp.userData.markId = m.id; o.add(sp); }
    }
    if (m.kind === 'finish' && m.finish) this._finishObj(m, o, p);
    if (this.sel === m.id) o.traverse(c => { if (c.material && c.material.emissive) { c.material = c.material.clone(); c.material.emissive.set('#ffffff'); c.material.emissiveIntensity = 0.25; } });
    return o;
  }
  _roomOf(tg) { for (const L of (this.v.P && this.v.P.levels) || []) { if (tg.level && L.id !== tg.level) continue; const r = (L.rooms || []).find(x => x.id === tg.room); if (r) return { L, r }; } return null; }
  _finishObj(m, o, p) {
    const f = m.finish, tg = m.target || {}, col = finishColor(f), lr = this._roomOf(tg);
    if (lr && (f.surface === 'floor' || f.surface === 'ceiling') && !tg.wall && lr.r.points && lr.r.points.length > 2) {
      const E = lr.L.elevation || 0, y = f.surface === 'floor' ? E + 0.09 : E + (lr.r.height || lr.L.height || 9) - 0.08;
      const g = new THREE.ShapeGeometry(new THREE.Shape(lr.r.points.map(q => new THREE.Vector2(q.x, -q.y)))); g.rotateX(-Math.PI / 2); g.translate(0, y, 0);
      const s = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: col, transparent: true, opacity: 0.88, side: THREE.DoubleSide, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 })); s.userData.markId = m.id; o.add(s);
    }
    if (lr && tg.wall) { const w = (lr.L.walls || []).find(x => x.id === tg.wall); if (w) { const E = lr.L.elevation || 0, H = lr.L.height || 9, L0 = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1, z0 = f.surface === 'base' ? 0 : 0.35, z1 = f.surface === 'base' ? 0.4 : (f.height || H);
      const g = new THREE.BoxGeometry(L0, z1 - z0, (w.thickness || 0.4) + 0.06); g.rotateY(-Math.atan2(w.b.y - w.a.y, w.b.x - w.a.x)); g.translate((w.a.x + w.b.x) / 2, E + (z0 + z1) / 2, (w.a.y + w.b.y) / 2);
      const s = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: col, transparent: true, opacity: 0.8, roughness: 0.7 })); s.userData.markId = m.id; o.add(s); } }
    if (p) { const t = labelTex('🎨 ' + finishText(f), '#2b2f36', '#fff'), sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
      const k = 0.011; sp.scale.set(t.userData.w * k, t.userData.h * k, 1); sp.position.copy(p).add(new THREE.Vector3(0, f.surface === 'floor' ? 0.8 : 1.2, 0)); sp.renderOrder = 20; sp.userData.markId = m.id; o.add(sp); }
  }
  redraw() {
    Object.values(this.sub).forEach(g => { while (g.children.length) { const c = g.children.pop(); c.traverse(x => { if (x.geometry) x.geometry.dispose(); if (x.material) { if (x.material.map) x.material.map.dispose(); x.material.dispose(); } }); } });
    this.marks.forEach(m => { const L = this.sub[m.layer] || this.sub[LAYER_OF[m.kind]]; if (L) L.add(this._obj(m)); });
    MARK_LAYERS.forEach(([k]) => { this.sub[k].visible = !!this.layerOn[k]; });
    this._counts(); this._buttons(); this.v.render();
  }

  // ---------------------------------------------------------------- the panels
  _ui() {
    const el = this.v.el;
    const st = document.createElement('style'); st.textContent = MARKS_CSS + FINISH_CSS; document.head.append(st);
    const lay = this.layEl = document.createElement('div'); lay.className = 'mk-lay t3d-glass';
    lay.innerHTML = '<h4>Markups</h4>' + MARK_LAYERS.map(([k, n]) => `<label><input type="checkbox" data-ml="${k}" checked> ${n}<span class="n" data-mn="${k}">0</span></label>`).join('');
    lay.querySelectorAll('[data-ml]').forEach(c => { c.onchange = () => { this.layerOn[c.dataset.ml] = c.checked; this.redraw(); }; });
    el.append(lay);
    if (!this.canEdit) { const ro = document.createElement('div'); ro.className = 'mk-ro t3d-glass'; ro.textContent = this.opts.readOnly ? 'View only' : 'Markups are added by admins, estimators, PMs and the office — view only for you.'; el.append(ro); return; }
    const bar = this.bar = document.createElement('div'); bar.className = 'mk-bar t3d-glass';
    bar.innerHTML = `<button data-tool="move" class="on" title="Move the camera (touch: one finger turns, two zoom)">✋ Move</button>
      <button data-tool="note" title="Tap a surface to pin a note">📝 Note</button>
      <button data-tool="draw" title="Draw on the model (drag)">✏️ Draw</button>
      <button data-tool="object" title="Drag a box on any surface, then move up / down to extrude it — tap to finish">📦 Object</button>
      <button data-tool="repair" title="Tap where the repair is — add the type, severity and photos">🛠 Repair</button>
      <button data-tool="finish" title="Tap a wall, floor, base or ceiling to choose its finish">🎨 Finish</button>
      <button data-act="lib" title="Saved objects (model library)">📚 Library</button>
      <span class="sep"></span>
      <button data-act="undo" title="Undo (Ctrl+Z)">↶ Undo</button>
      <button data-act="redo" title="Redo (Ctrl+Shift+Z)">↷ Redo</button>`;
    bar.querySelectorAll('[data-tool]').forEach(b => { b.onclick = () => this.setTool(b.dataset.tool); });
    bar.querySelector('[data-act=undo]').onclick = () => this.undo();
    bar.querySelector('[data-act=redo]').onclick = () => this.redo();
    bar.querySelector('[data-act=lib]').onclick = () => this.toggleLibrary();
    el.append(bar);
    document.addEventListener('keydown', e => {
      if (/^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '')) return;
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); if (e.shiftKey) this.redo(); else this.undo(); }
      else if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); this.redo(); }
      else if (k === 'escape') { this.setTool('move'); this.select(null); }
    });
    this._buttons();
  }
  _counts() { if (!this.layEl) return; MARK_LAYERS.forEach(([k]) => { const n = this.marks.filter(m => (m.layer || LAYER_OF[m.kind]) === k).length, e = this.layEl.querySelector(`[data-mn="${k}"]`); if (e) e.textContent = n; }); }
  _buttons() { if (!this.bar) return; this.bar.querySelector('[data-act=undo]').disabled = !this.hist.canUndo; this.bar.querySelector('[data-act=redo]').disabled = !this.hist.canRedo; this.bar.querySelectorAll('[data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === this.tool)); }
  setTool(t) {
    this.tool = t; this._drag = null; if (t !== 'object') this.libPick = null;
    this.v.controls.enabled = t === 'move'; this.v.renderer.domElement.style.cursor = t === 'move' ? '' : 'crosshair';
    this._buttons(); if (this.libEl && t !== 'object') this._libList();
  }
  toast(msg, undo) {
    const old = this.v.el.querySelector('.mk-toast'); if (old) old.remove();
    const t = document.createElement('div'); t.className = 'mk-toast t3d-glass'; t.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button>Undo</button>' : ''}`;
    if (undo) t.querySelector('button').onclick = () => { this.undo(); t.remove(); };
    this.v.el.append(t); clearTimeout(this._tt); this._tt = setTimeout(() => t.remove(), undo ? 6000 : 3200);
  }

  // ---------------------------------------------------------------- pointer input (capture phase: a tool takes the gesture before the camera)
  _hit(x, y) {
    const R = this.v.renderer.domElement.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2((x - R.left) / R.width * 2 - 1, -(y - R.top) / R.height * 2 + 1), this.v.camera);
    const targets = []; this.v.root.traverse(o => { if (o.isMesh && o.visible !== false && !o.userData.edge) targets.push(o); });
    const hit = this.ray.intersectObjects(targets, false).find(h => { let o = h.object; while (o) { if (o.visible === false) return false; o = o.parent; } return true; });
    if (hit) { const n = hit.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld) : new THREE.Vector3(0, 1, 0); let o = hit.object; while (o && !o.userData.trade) o = o.parent; return { p: hit.point.clone(), n, trade: o ? o.userData.trade : '' }; }
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(this.v.box ? this.v.box.min.y : 0)), q = new THREE.Vector3();
    return this.ray.ray.intersectPlane(plane, q) ? { p: q, n: new THREE.Vector3(0, 1, 0) } : null;
  }
  _pickMark(x, y) {
    const R = this.v.renderer.domElement.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2((x - R.left) / R.width * 2 - 1, -(y - R.top) / R.height * 2 + 1), this.v.camera);
    const objs = []; this.group.traverse(o => { if ((o.isMesh || o.isSprite) && o.userData.markId) { let p = o, vis = true; while (p) { if (p.visible === false) vis = false; p = p.parent; } if (vis) objs.push(o); } });
    const h = this.ray.intersectObjects(objs, false)[0]; return h ? h.object.userData.markId : null;
  }
  _input() {
    const el = this.v.el, cv = this.v.renderer.domElement;
    const onCanvas = e => e.target === cv;
    el.addEventListener('pointerdown', e => {
      if (!onCanvas(e)) return;
      if (this.tool === 'move') { this._tap = [e.clientX, e.clientY]; return; }   // a tap on a mark in Move selects it (handled on pointerup)
      e.stopPropagation(); e.preventDefault(); cv.setPointerCapture && cv.setPointerCapture(e.pointerId);
      if (this._extrude) { this._finishExtrude(); return; }
      const h = this._hit(e.clientX, e.clientY); if (!h) return;
      if (this.tool === 'note' || this.tool === 'repair') { this._place(this.tool, h.p); return; }
      if (this.tool === 'finish') { this.pickFinish(h); return; }
      if (this.tool === 'draw') { this._drag = { kind: 'draw', pts: [h.p.clone().addScaledVector(h.n, 0.06)] }; this._preview(); return; }
      if (this.tool === 'object') {
        if (this.libPick) { this._placeLib(h.p); return; }
        this._drag = { kind: 'object', a: h.p.clone(), b: h.p.clone(), y: h.p.y };
      }
    }, { capture: true });
    el.addEventListener('pointermove', e => {
      if (!this._drag && !this._extrude) return; if (!onCanvas(e) && !this._extrude) return;
      e.stopPropagation();
      if (this._extrude) { const X = this._extrude; X.h = Math.max(0.1, Math.round((X.h0 + (X.sy - e.clientY) * X.k) * 4) / 4); this._preview(); return; }
      const D = this._drag;
      if (D.kind === 'draw') { const h = this._hit(e.clientX, e.clientY); if (h) { const q = h.p.clone().addScaledVector(h.n, 0.06); if (q.distanceTo(D.pts[D.pts.length - 1]) > 0.2 && D.pts.length < 1500) { D.pts.push(q); this._preview(); } } }
      else if (D.kind === 'object') {
        const R = cv.getBoundingClientRect(); this.ray.setFromCamera(new THREE.Vector2((e.clientX - R.left) / R.width * 2 - 1, -(e.clientY - R.top) / R.height * 2 + 1), this.v.camera);
        const q = new THREE.Vector3(); if (this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -D.y), q)) { D.b = q; this._preview(); }
      }
    }, { capture: true });
    el.addEventListener('pointerup', e => {
      if (this.tool === 'move') { if (this._tap && onCanvas(e) && Math.hypot(e.clientX - this._tap[0], e.clientY - this._tap[1]) < 6) { const id = this._pickMark(e.clientX, e.clientY); if (id) { e.stopPropagation(); this.select(id); } } this._tap = null; return; }
      const D = this._drag; if (!D) return; e.stopPropagation(); this._drag = null;
      if (D.kind === 'draw') { this._clearPreview(); if (D.pts.length > 1) this._commit([{ id: newId(), before: null, after: this._mk('draw', { pts: D.pts.map(p => [r3(p.x), r3(p.y), r3(p.z)]) }, { color: '#ff5a36', width: 2 }) }], 'Drawing added'); return; }
      if (D.kind === 'object') {
        const w = Math.abs(D.b.x - D.a.x), d = Math.abs(D.b.z - D.a.z);
        if (w < 0.3 || d < 0.3) { this._clearPreview(); this.toast('Drag across the surface to draw the box, then move up or down to extrude it.'); return; }
        // extrude: moving the pointer up / down sets the height — the next tap (or 📐 in the card) finishes
        const k = Math.max(0.02, this.v.radius / Math.max(300, cv.clientHeight));
        this._extrude = { a: D.a, b: D.b, y: D.y, h0: 1, h: 1, sy: e.clientY, k };
        this._preview(); this.toast('Move up / down to extrude — tap to finish.');
      }
    }, { capture: true });
  }
  _finishExtrude() {
    const X = this._extrude; this._extrude = null; this._clearPreview();
    const g = { p: [r3((X.a.x + X.b.x) / 2), r3(X.y), r3((X.a.z + X.b.z) / 2)], w: r3(Math.abs(X.b.x - X.a.x)), d: r3(Math.abs(X.b.z - X.a.z)), h: r3(X.h), rot: 0 };
    const m = this._mk('object', g, { color: '#4aa3df' }); this._commit([{ id: m.id, before: null, after: m }], 'Object added'); this.select(m.id);
  }
  _preview() {
    this._clearPreview(); const g = this._pv = new THREE.Group(); this.v.scene.add(g);
    if (this._drag && this._drag.kind === 'draw' && this._drag.pts.length > 1) g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(this._drag.pts), new THREE.LineBasicMaterial({ color: '#ff5a36', depthTest: false })));
    const box = (a, b, y, h) => { const w = Math.max(0.05, Math.abs(b.x - a.x)), d = Math.max(0.05, Math.abs(b.z - a.z)); const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: '#4aa3df', transparent: true, opacity: 0.45, depthTest: false })); m.position.set((a.x + b.x) / 2, y + h / 2, (a.z + b.z) / 2); g.add(m); };
    if (this._drag && this._drag.kind === 'object') box(this._drag.a, this._drag.b, this._drag.y, 0.05);
    if (this._extrude) box(this._extrude.a, this._extrude.b, this._extrude.y, this._extrude.h);
    this.v.render();
  }
  _clearPreview() { if (this._pv) { this.v.scene.remove(this._pv); this._pv.traverse(x => { if (x.geometry) x.geometry.dispose(); if (x.material) x.material.dispose(); }); this._pv = null; this.v.render(); } }
  _mk(kind, geom, extra = {}) { return Object.assign({ id: newId(), kind, layer: LAYER_OF[kind], geom, text: '', color: '', visibleToSubs: false }, extra, kind === 'repair' ? { repair: { type: '', severity: 'medium', photos: [] } } : {}); }
  _place(kind, p) { const m = this._mk(kind, { p: [r3(p.x), r3(p.y), r3(p.z)] }); this._commit([{ id: m.id, before: null, after: m }], kind === 'note' ? 'Note pinned' : 'Repair marked'); this.select(m.id); this.setTool('move'); }

  // ---------------------------------------------------------------- changes: one undo step each, saved at once
  _applyLocal(step) {
    step.forEach(c => { const i = this.marks.findIndex(m => m.id === c.id); if (!c.after) { if (i > -1) this.marks.splice(i, 1); } else if (i > -1) this.marks[i] = clone(c.after); else this.marks.push(clone(c.after)); });
    if (this.sel && !this.marks.some(m => m.id === this.sel)) this.select(null); this.redraw();
  }
  async _persist(step) {
    const { save, restore, archive } = stepCalls(step); let ok = true;
    try {
      if (save.length) ok = (await this.api('marks-save', { marks: save })).ok !== false && ok;
      if (restore.length) ok = (await this.api('marks-save', { marks: restore, restore: true })).ok !== false && ok;
      if (archive.length) ok = (await this.api('marks-archive', { ids: archive })).ok !== false && ok;
    } catch (e) { ok = false; }
    if (!ok) this.toast('Not saved — check the connection; your markups stay on this screen.');
    if (this.opts.onChange) this.opts.onChange(this.marks);
    return ok;
  }
  _commit(step, msg, undo) { this.hist.push(step); this._applyLocal(step); this._persist(step); if (msg) this.toast(msg, undo); }
  undo() { const s = this.hist.undo(); if (!s) return; this._applyLocal(s); this._persist(s); this.toast('Undone'); }
  redo() { const s = this.hist.redo(); if (!s) return; this._applyLocal(s); this._persist(s); this.toast('Redone'); }
  update(id, patch) {
    const m = this.marks.find(x => x.id === id); if (!m) return;
    const after = Object.assign(clone(m), clone(patch)); if (JSON.stringify(after) === JSON.stringify(m)) return; this._commit([{ id, before: clone(m), after }]);
  }
  archive(id) { const m = this.marks.find(x => x.id === id); if (!m) return; this._commit([{ id, before: clone(m), after: null }], 'Archived — kept in the job’s markup history', true); }

  // ---------------------------------------------------------------- the card for one mark
  select(id) {
    this.sel = id; const old = this.v.el.querySelector('.mk-ed'); if (old) old.remove();
    this.redraw(); const m = this.marks.find(x => x.id === id); if (!m) return;
    if (m.kind === 'finish') { this.openFinish({ mark: m }); return; }
    const c = document.createElement('div'); c.className = 'mk-ed t3d-glass'; c.dataset.mark = m.id;
    const ro = !this.canEdit ? ' disabled' : '';
    const title = { note: '📝 Note', draw: '✏️ Drawing', object: '📦 Object', repair: '🛠 Repair' }[m.kind];
    let body = '';
    if (m.kind === 'object') {
      const g = m.geom || {}, n = boxNumbers(g), L = m.link || {};
      body += `<div class="row"><div><label>Width ft</label><input type="number" step="0.25" min="0.1" data-g="w" value="${esc(g.w)}"${ro}></div><div><label>Depth ft</label><input type="number" step="0.25" min="0.1" data-g="d" value="${esc(g.d)}"${ro}></div><div><label>Height ft</label><input type="number" step="0.25" min="0.05" data-g="h" value="${esc(g.h)}"${ro}></div></div>
        <div class="nums">${n.sf.toFixed(1)} SF footprint · ${n.faces.toFixed(1)} SF sides · ${n.cf.toFixed(1)} CF</div>
        <label>Takeoff line (optional — counted only when you type a quantity)</label>
        <div class="row"><select data-l="trade"${ro}>${TRADES.map(t => `<option value="${t}"${t === (L.trade || '') ? ' selected' : ''}>${t || '— no trade —'}</option>`).join('')}</select></div>
        <div class="row" style="margin-top:6px"><input placeholder="Item" data-l="item" value="${esc(L.item || '')}"${ro}></div>
        <div class="row" style="margin-top:6px"><input type="number" step="any" placeholder="Qty" data-l="qty" value="${L.qty == null ? '' : esc(L.qty)}"${ro}><input placeholder="Unit (EA, SF, LF…)" data-l="unit" value="${esc(L.unit || '')}"${ro}></div>`;
    }
    if (m.kind === 'repair') {
      const r = m.repair || {};
      body += `<label>Repair type</label><input data-r="type" placeholder="e.g. Drywall patch, roof leak" value="${esc(r.type || '')}"${ro}>
        <label>Severity</label><select data-r="severity"${ro}>${SEV.map(s => `<option${s === r.severity ? ' selected' : ''}>${s}</option>`).join('')}</select>
        <label>Photos</label><div class="mk-ph" data-ph></div>${this.canEdit ? '<input type="file" accept="image/*" capture="environment" data-photo multiple>' : ''}`;
    }
    body += `<label>${m.kind === 'note' ? 'Note' : 'Notes'}</label><textarea data-f="text"${ro}>${esc(m.text || '')}</textarea>
      <div class="row"><div><label>Color</label><input type="color" data-f="color" value="${esc(m.color || ({ note: '#f2c94c', draw: '#ff5a36', object: '#4aa3df', repair: '#d9a036' })[m.kind])}"${ro}></div>
      <div><label style="display:flex;gap:6px;align-items:center;margin-top:26px"><input type="checkbox" data-f="visibleToSubs" style="width:auto;min-height:0"${m.visibleToSubs ? ' checked' : ''}${ro}> Show to subs</label></div></div>
      <div class="hint">By ${esc(m.byName || (m.by ? 'GrayCo staff' : 'you'))}${m.at ? ' · ' + esc(String(m.at).slice(0, 16).replace('T', ' ')) : ''}</div>`;
    c.innerHTML = `<button class="x" aria-label="Close">✕</button><h3>${title}</h3>${body}
      ${this.canEdit ? `<div class="acts">${m.kind === 'object' ? '<button class="pri" data-a="lib">📚 Save to library</button>' : ''}<button class="del" data-a="del">🗄 Archive</button></div>` : ''}`;
    this.v.el.append(c);
    c.querySelector('.x').onclick = () => { this.sel = null; c.remove(); this.redraw(); };
    if (!this.canEdit) return;
    const num = v => { const n = parseFloat(v); return isFinite(n) ? n : null; };
    c.querySelectorAll('[data-g]').forEach(i => { i.onchange = () => { const n = num(i.value); if (n == null || n <= 0) { i.value = m.geom[i.dataset.g]; return; } const cur = this.marks.find(x => x.id === m.id); this.update(m.id, { geom: Object.assign({}, cur.geom, { [i.dataset.g]: n }) }); this.select(m.id); }; });
    c.querySelectorAll('[data-l]').forEach(i => { i.onchange = () => { const cur = this.marks.find(x => x.id === m.id), L = Object.assign({}, cur.link || {}); L[i.dataset.l] = i.dataset.l === 'qty' ? num(i.value) : i.value.trim(); this.update(m.id, { link: L }); }; });
    c.querySelectorAll('[data-r]').forEach(i => { i.onchange = () => { const cur = this.marks.find(x => x.id === m.id); this.update(m.id, { repair: Object.assign({}, cur.repair || {}, { [i.dataset.r]: i.value }) }); }; });
    c.querySelectorAll('[data-f]').forEach(i => { i.onchange = () => this.update(m.id, { [i.dataset.f]: i.type === 'checkbox' ? i.checked : i.value }); });
    const del = c.querySelector('[data-a=del]'); if (del) del.onclick = () => { c.remove(); this.archive(m.id); };
    const lb = c.querySelector('[data-a=lib]'); if (lb) lb.onclick = () => this.saveToLibrary(m.id);
    if (m.kind === 'repair') { this._photos(c, m); const f = c.querySelector('[data-photo]'); if (f) f.onchange = () => this._addPhotos(m.id, [...f.files]); }
  }
  async _photos(c, m) {
    const box = c.querySelector('[data-ph]'); if (!box) return; const refs = (m.repair && m.repair.photos) || [];
    box.innerHTML = refs.length ? '' : '<span class="hint">No photos yet.</span>';
    for (const ref of refs) {
      let src = this.photoCache[ref];
      if (!src && /^mkp:/.test(ref)) { try { const r = await this.api('marks-photo-get', { ref }); if (r && r.ok && r.data) src = this.photoCache[ref] = r.data; } catch (e) { /* offline */ } }
      if (!src && /^(https:|data:image)/.test(ref)) src = ref;
      const im = document.createElement('img'); im.alt = 'Repair photo'; if (src) im.src = src; box.append(im);
    }
  }
  async _addPhotos(id, files) {
    for (const f of files.slice(0, 6)) {
      const data = await shrink(f).catch(() => null); if (!data) { this.toast('That photo could not be read.'); continue; }
      let ref = null; try { const r = await this.api('marks-photo-save', { markId: id, data }); if (r && r.ok && r.ref) ref = r.ref; } catch (e) { /* offline */ }
      if (!ref) { this.toast('The photo did not upload — try again when online.'); continue; }
      this.photoCache[ref] = data;
      const cur = this.marks.find(x => x.id === id); if (!cur) return;
      const rp = Object.assign({ type: '', severity: 'medium', photos: [] }, cur.repair || {}); rp.photos = (rp.photos || []).concat(ref).slice(0, 12);
      this.update(id, { repair: rp });
    }
    this.select(id); this.toast('Photo added');
  }

  // ---------------------------------------------------------------- 🎨 the finish picker (finishpick.js)
  /** a tap with the 🎨 tool: find the level / room / wall and the surface, then open the picker on it */
  pickFinish(h) {
    const at = locate(this.v.P, h.p, h.n); if (!at || !at.room) { this.toast('No room found there — tap inside a room (a wall, its floor or its ceiling).'); return; }
    const surface = surfaceOfHit(h.n, h.p.y - (at.level.elevation || 0), h.trade, at.level.height || 9);
    this.openFinish({ p: h.p, level: at.level, room: at.room, wall: at.wall, surface });
  }
  _findFinish(roomId, surface, wallId) { return this.marks.find(m => m.kind === 'finish' && m.finish && m.target && m.target.room === roomId && m.finish.surface === surface && (m.target.wall || '') === (wallId || '')); }
  openFinish(ctx) {
    const old = this.v.el.querySelector('.mk-ed'); if (old) old.remove();
    let L = ctx.level, room = ctx.room, wall = ctx.wall, mark = ctx.mark || null, p = ctx.p;
    if (mark) { const lr = this._roomOf(mark.target || {}); if (lr) { L = lr.L; room = lr.r; } wall = mark.target.wall && L ? (L.walls || []).find(w => w.id === mark.target.wall) : null; p = mark.geom && mark.geom.p ? new THREE.Vector3(...mark.geom.p) : p; }
    const me = this.opts.me || '';
    const stateFor = (surface, wallOnly) => {
      const ex = room ? this._findFinish(room.id, surface, wallOnly && wall ? wall.id : '') : null, pf = room ? prefillFor(this.v.record, surface, room.name) : null;
      const f = ex ? ex.finish : null;
      return { surface, wallOnly, mark: ex, option: f ? f.option : (pf ? pf.option : ''), variant: f ? f.variant : (pf ? pf.variant || '' : ''), height: f ? f.height : null, brand: f ? f.brand : (pf && pf.brand) || '', model: f ? f.model : (pf && pf.model) || '', color: f ? f.color : '', where: f ? f.where || [] : [], note: f ? f.note : '',
        prefill: pf, roomName: room ? (room.name || 'Room') + (L ? ' · ' + L.name : '') : '', wallAvail: !!wall && surface !== 'floor' && surface !== 'ceiling', byName: ex && ex.finish.source === 'staff' ? (ex.byName || 'GrayCo staff') : me };
    };
    let st = mark ? Object.assign(stateFor(mark.finish.surface, !!mark.target.wall), {}) : stateFor(ctx.surface || 'wall', false);
    const c = document.createElement('div'); c.className = 'mk-ed t3d-glass fp'; this.v.el.append(c);
    const ro = !this.canEdit;
    const read = () => { const v = s => c.querySelector(s); if (v('[data-fv]')) st.variant = v('[data-fv]').value; if (v('[data-fh]')) { const n = parseFloat(v('[data-fh]').value); st.height = isFinite(n) && n > 0 ? n : null; }
      st.brand = v('[data-fb]').value.trim(); st.model = v('[data-fm]').value.trim(); st.color = v('[data-fc]').value.trim(); st.where = v('[data-fwh]').value.split('\n').map(x => x.trim()).filter(Boolean); st.note = v('[data-fn]').value.trim(); };
    const draw = () => {
      c.innerHTML = `<button class="x" aria-label="Close">✕</button><h3>🎨 Finish</h3>${pickerHtml(st)}${st.mark ? `<div class="hint">Saved by ${esc(st.mark.byName || 'GrayCo staff')}${st.mark.at ? ' · ' + esc(String(st.mark.at).slice(0, 16).replace('T', ' ')) : ''}</div>` : ''}
        ${ro ? '' : `<div class="acts"><button class="pri" data-a="save">Save finish</button>${st.mark ? '<button class="del" data-a="del">🗄 Archive</button>' : ''}</div>`}`;
      if (ro) c.querySelectorAll('input,select,textarea,.fp-opts button').forEach(i => { i.disabled = true; });
      c.querySelector('.x').onclick = () => { c.remove(); this.sel = null; this.redraw(); };
      c.querySelectorAll('[data-fs]').forEach(b => { b.onclick = () => { st = stateFor(b.dataset.fs, false); draw(); }; });
      const fw = c.querySelector('[data-fw]'); if (fw) fw.onchange = () => { st = stateFor(st.surface, fw.checked); draw(); };
      c.querySelectorAll('[data-fo]').forEach(b => { b.onclick = () => { read(); if (st.option !== b.dataset.fo) { st.option = b.dataset.fo; st.variant = st.prefill && st.prefill.option === st.option ? st.prefill.variant || '' : ''; if (!(optionOf(st.surface, st.option) || {}).height) st.height = null; } st.byName = me; draw(); }; });
      const fv = c.querySelector('[data-fv]'); if (fv) fv.onchange = () => { read(); st.byName = me; draw(); };
      const sv = c.querySelector('[data-a=save]'); if (sv) sv.onclick = () => { read(); this._saveFinish(st, { L, room, wall, p }); c.remove(); };
      const dl = c.querySelector('[data-a=del]'); if (dl) dl.onclick = () => { c.remove(); this.archive(st.mark.id); };
    };
    draw(); return c;
  }
  _saveFinish(st, at) {
    if (!st.option) { this.toast('Pick a finish first.'); return; }
    const o = optionOf(st.surface, st.option), pf = st.prefill, same = !!pf && pf.option === st.option && (!pf.variant || pf.variant === st.variant);
    const finish = { surface: st.surface, option: st.option, label: o ? o.label : st.option, variant: st.variant || '', height: o && o.height ? st.height : null, brand: st.brand, model: st.model, color: st.color, where: st.where, note: st.note,
      prefill: pf ? { option: pf.option, label: pf.label, conf: pf.conf, from: pf.from } : null, source: same ? 'plans' : 'staff' };
    if (st.mark) { this.update(st.mark.id, { finish }); this.toast('Finish saved — ' + finishText(finish)); return; }
    const pt = at.p || new THREE.Vector3(0, 0, 0), m = this._mk('finish', { p: [r3(pt.x), r3(pt.y), r3(pt.z)] }, { finish,
      target: { level: at.L ? at.L.id : '', levelName: at.L ? at.L.name : '', room: at.room ? at.room.id : '', roomName: at.room ? at.room.name || '' : '', wall: st.wallOnly && at.wall ? at.wall.id : '' } });
    this._commit([{ id: m.id, before: null, after: m }], 'Finish saved — ' + finishText(finish) + (finish.source === 'staff' ? ' (chosen by staff)' : ''), true);
  }

  // ---------------------------------------------------------------- 📚 the model library
  async saveToLibrary(id) {
    const m = this.marks.find(x => x.id === id); if (!m) return;
    const name = (m.link && m.link.item) || (m.text || '').split('\n')[0] || 'Object ' + boxNumbers(m.geom).sf + ' SF';
    try { const r = await this.api('library-save', { item: { name, mark: m } }); if (r && r.ok) { this.lib = r.items || this.lib; this.toast('Saved to the library: ' + name); if (this.libEl) this._libList(); return; } this.toast((r && r.error) || 'Not saved to the library.'); }
    catch (e) { this.toast('Not saved to the library — check the connection.'); }
  }
  async toggleLibrary() {
    if (this.libEl) { this.libEl.remove(); this.libEl = null; this.libPick = null; return; }
    const c = this.libEl = document.createElement('div'); c.className = 'mk-lib t3d-glass'; c.innerHTML = '<b>📚 Library</b><div class="hint">Loading…</div>'; this.v.el.append(c);
    try { const r = await this.api('library-list', {}); this.lib = (r && r.items) || []; } catch (e) { this.lib = this.lib || []; }
    this._libList();
  }
  _libList() {
    const c = this.libEl; if (!c) return;
    c.innerHTML = `<b>📚 Library</b><div class="hint">${this.lib.length ? 'Pick one, then tap the model to place it.' : 'Nothing saved yet — draw an 📦 Object and press “Save to library”.'}</div>` +
      this.lib.slice(-60).reverse().map(it => { const g = (it.mark && it.mark.geom) || {}; return `<button class="it${this.libPick === it.id ? ' on' : ''}" data-lib="${esc(it.id)}">📦 ${esc(it.name)}<br><small>${esc(g.w)} × ${esc(g.d)} × ${esc(g.h)} ft · ${esc(it.byName || 'GrayCo staff')}</small></button>`; }).join('');
    c.querySelectorAll('[data-lib]').forEach(b => { b.onclick = () => { this.libPick = b.dataset.lib; this.setTool('object'); this.libPick = b.dataset.lib; this._libList(); this.toast('Tap the model where it goes.'); }; });
  }
  _placeLib(p) {
    const it = this.lib.find(x => x.id === this.libPick); if (!it || !it.mark) return;
    const src = clone(it.mark), g = Object.assign({}, src.geom || {}, { p: [r3(p.x), r3(p.y), r3(p.z)] });
    const m = Object.assign(this._mk('object', g), { text: src.text || it.name, color: src.color || '#4aa3df', link: src.link ? Object.assign({}, src.link, { qty: null }) : undefined, fromLibrary: it.id });
    if (!m.link) delete m.link;
    this._commit([{ id: m.id, before: null, after: m }], 'Placed from the library: ' + it.name); this.select(m.id);
  }
}

/** a photo → a JPEG data URL no wider than 1280 px (small enough to keep with the job) */
export function shrink(file, max = 1280, q = 0.78) {
  return new Promise((res, rej) => {
    const fr = new FileReader(); fr.onerror = rej;
    fr.onload = () => { const im = new Image(); im.onerror = rej; im.onload = () => { const k = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', q)); }; im.src = fr.result; };
    fr.readAsDataURL(file);
  });
}
