// PlanBuilder water / fire damage on screen: marking the damage (source pin, wet floor / ceiling areas, flood cuts),
// the moisture map and drying log (points, daily readings, atmospheric readings, equipment), the timeline, repairs per
// room, the imports (MICA / CSV / Excel / PDF drying logs; Xactimate ESX / PDF) and the customer "Drying & repairs" view.
// Data and math are in water.js; drawing in water2d.js / water3d.js; the customer view in dryview.js.

import { isRestoration, uid, addRoom, rectPts, wallsForRoom } from './model.js';
import { FEATURES } from './features.js';
import { polyArea, centroid, pointInPoly, projectOnSeg, dist, bbox, fmtFtIn } from './geom.js';
import { normCode } from './pricebook.js';
import { ask } from './ask.js';
import { findProduct } from './catalog.js';
import * as store from './store.js';
import {
  ensureWater, roomWD, roomEdges, damageQty, fmtH, EQUIP, equipKind, MATERIALS, materialName, defaultGoal, CATS, CLASSES,
  pointState, stateColor, STATUS_WORD, readingsUpTo, sortReadings, goalOf, equipOn, equipDays, timeline, dryBy, today, nowStamp, dayOf, parseT,
  roomStatus, ROOM_STATUS, STATUS_COLOR, repairLines, repairState, pointsIn, syncWaterLines, LINE_KINDS, gpp, hasWater, roomAt, autoSpot, findRoom, roomAffected,
} from './water.js';
import { drawWaterOverlay } from './water2d.js';
import { renderDryingView } from './dryview.js';
import { readESX, parseEstimatePdfText, itemsToLines } from './xactimport.js';
import { readCSV, readXLSX, readReportText, tablesToDrying, FIELDS, tableKind, recognised } from './micaimport.js';

const $ = (s, el = document) => el.querySelector(s);
const num = (v, d = 0) => { const n = parseFloat(v); return isFinite(n) ? n : d; };
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v; else if (k === 'html') el.innerHTML = v; else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v; else if (k === 'checked') el.checked = !!v; else if (k === 'style') el.style.cssText = v; else el.setAttribute(k, v === true ? '' : v);
  }
  kids.flat().forEach(k => { if (k == null || k === false) return; el.append(k.nodeType ? k : document.createTextNode(String(k))); });
  return el;
}
const sel = (opts, value, onChange, attrs = {}) => { const s = h('select', attrs); opts.forEach(([v, t]) => { const o = h('option', { value: v }, t); if (String(v) === String(value)) o.selected = true; s.append(o); }); s.addEventListener('change', () => onChange(s.value)); return s; };
const field = (label, input) => h('label', { class: 'f' }, h('span', {}, label), input);
const fmtDay = d => { const t = parseT(d); return t ? t.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : ''; };
const fmtT = t => { const d = parseT(t); return d ? d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''; };
const r0 = v => Math.round(v);

let pdfjs = null;
async function pdfLines(file) {
  if (!pdfjs) { pdfjs = await import('../vendor/pdfjs/pdf.min.mjs'); pdfjs.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href; }
  const doc = await pdfjs.getDocument({ isEvalSupported: false, data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const out = [];
  for (let i = 1; i <= doc.numPages; i++) { const pg = await doc.getPage(i); const tc = await pg.getTextContent(); out.push(...itemsToLines(tc.items)); }
  return out;
}
function pickFiles(accept, multiple) {
  return new Promise(res => { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.multiple = !!multiple; i.onchange = () => res([...(i.files || [])]); i.click(); });
}

export function installWater(app) {
  const P = () => app.project;
  const resto = () => FEATURES.mitigation && !!P() && isRestoration(P().type);   // hidden while FEATURES.mitigation is off
  const W = () => ensureWater(P());
  app.wdShow = true; app.wdEqKind = 'am'; app.wdCutH = 2; app.wdPoly = null; app.wdDay = null; app.wdMode = '';
  const days = () => (P() && P().water ? timeline(P()) : []);
  const curDay = () => { const d = days(); if (!d.length) return today(); return app.wdDay && d.includes(app.wdDay) ? app.wdDay : d[d.length - 1]; };
  app.wdCurDay = curDay;
  const anyWater = () => !!P() && hasWater(P());
  const levelOf = id => P().levels.find(l => l.id === id) || app.level;

  // ---------- estimate lines in step ----------
  app.syncWater = () => {
    const p = P(); if (!p || !resto()) return;
    if (!p.water && !p.levels.some(l => l.rooms.some(r => r.wd))) return;
    syncWaterLines(p, code => app.learnedPrice ? app.learnedPrice(code) : null);
  };

  // ---------- 2D ----------
  // a room with precise marking is not hatched whole (the marking shows where)
  app.wdMarked = r => resto() && app.wdShow !== false && !!(r.wd && (r.wd.floor.length || r.wd.ceil.length || Object.values(r.wd.cuts || {}).some(v => v > 0)));
  app.drawWater = (plan) => {
    if (!resto() || app.wdShow === false || !anyWater()) return;
    drawWaterOverlay(plan.ctx, { toScreen: p => plan.toScreen(p), scale: plan.view.scale }, P(), app.level, curDay(), { sel: app.selection });
  };
  app.drawWaterTool = (plan) => {
    const c = plan.ctx, m = plan.mouse; if (!m || !m.w) return;
    const sc = p => plan.toScreen(p);
    const col = app.wdMode === 'ceil' ? '#7b4fd6' : '#2f7fd8';
    if (app.wdPoly && app.wdPoly.length) {
      c.strokeStyle = col; c.lineWidth = 2; c.setLineDash([6, 4]); c.beginPath();
      app.wdPoly.forEach((p, i) => { const s = sc(p); i ? c.lineTo(s.x, s.y) : c.moveTo(s.x, s.y); });
      const s = sc(plan.snapWorld(m.w, m.ev)); c.lineTo(s.x, s.y); c.stroke(); c.setLineDash([]);
      app.wdPoly.forEach(p => { const s2 = sc(p); c.fillStyle = col; c.beginPath(); c.arc(s2.x, s2.y, 4, 0, 7); c.fill(); });
    }
    const d = plan.drag;
    if (d && d.kind === 'wd-rect' && d.b) { const A = sc(d.a), B = sc(d.b); c.strokeStyle = col; c.setLineDash([6, 4]); c.lineWidth = 2; c.strokeRect(Math.min(A.x, B.x), Math.min(A.y, B.y), Math.abs(B.x - A.x), Math.abs(B.y - A.y)); c.setLineDash([]); }
    const s = sc(m.w);
    if (app.wdMode === 'eq') { const k = equipKind(app.wdEqKind); c.globalAlpha = 0.6; c.fillStyle = k.color; c.fillRect(s.x - 14, s.y - 9, 28, 18); c.globalAlpha = 1; c.fillStyle = '#fff'; c.font = '700 10px system-ui'; c.textAlign = 'center'; c.fillText(k.short, s.x, s.y + 4); c.textAlign = 'start'; }
    if (app.wdMode === 'pt' || app.wdMode === 'src') { c.strokeStyle = app.wdMode === 'src' ? '#0e5ec9' : '#d63b2f'; c.lineWidth = 2; c.beginPath(); c.arc(s.x, s.y, 8, 0, 7); c.stroke(); }
  };
  const HINT = {
    src: 'Click where the water came from (the source of loss). Then fill in what it was, the category and class on the right.',
    floor: 'Wet floor: drag a rectangle inside the room, or click the corners of the wet area and click the first corner (or double-click) to close it.',
    ceil: 'Wet ceiling: drag a rectangle, or click its corners and close it.',
    cut: 'Click inside a room next to a wall to put a flood cut on that wall (click again to take it off). Height is set on the left panel.',
    pt: 'Click to place a moisture reading point. Near a wall it goes on the wall (a ◆), otherwise on the floor (a ●). Esc when done.',
    eq: 'Click to place drying equipment (Q / E turn it). Esc when done.',
  };
  const origHint = app.toolHint.bind(app);
  app.toolHint = () => app.tool === 'wd' ? (HINT[app.wdMode] || '') : origHint();
  app.waterTool = (mode) => {
    if (!mode) { app.setTool('select'); return; }
    app.wdMode = mode; app.wdPoly = null;
    if (app.view !== 'plan' && app.view !== 'split') app.setView('plan');
    app.setTool('wd');
    app.status(HINT[mode]);
    app.renderProps();
  };
  const origSetTool = app.setTool.bind(app);
  app.setTool = (t) => { if (t !== 'wd') { app.wdMode = ''; app.wdPoly = null; } origSetTool(t); if (t !== 'wd' && !app.selection) { const b = $('.wd-tools'); if (b) b.querySelectorAll('button').forEach(x => x.classList.remove('on')); } };

  function addArea(pts, kind) {
    const L = app.level;
    const c = centroid(pts);
    const r = roomAt(L, c) || L.rooms.filter(x => !x.outdoor).find(x => pts.filter(p => pointInPoly(p, x.points)).length >= pts.length / 2);
    if (!r) { app.toast('Draw the wet area inside a room.'); return; }
    roomWD(r, true)[kind].push(pts.map(p => ({ x: p.x, y: p.y })));
    if (!r.damaged) r.damaged = true;
    app.commit(`${kind === 'floor' ? 'Wet floor' : 'Wet ceiling'}: ${r0(polyArea(pts))} SF in ${r.name}`);
  }
  app.waterFinish = () => {
    const pts = app.wdPoly; app.wdPoly = null;
    if (pts && pts.length >= 3 && polyArea(pts) > 0.5) addArea(pts, app.wdMode === 'ceil' ? 'ceil' : 'floor');
    app.plan.draw();
  };
  const nextName = () => { let n = W().points.length + 1; const names = new Set(W().points.map(p => p.name)); while (names.has('P' + n)) n++; return 'P' + n; };
  const floorMaterial = r => { const f = findProduct(app.catalog, r.floorId) || {}; const t = (f.category || '') + ' ' + (f.name || ''); return /tile/i.test(t) ? 'tile' : /carpet/i.test(t) ? 'carpet' : /hardwood|oak|maple|hickory/i.test(t) ? 'hardwood' : /concrete/i.test(t) ? 'concrete' : 'wood'; };
  // a wall point sits on the wall face inside the room
  function onWall(r, p) {
    let best = null;
    roomEdges(r).forEach(e => { const pr = projectOnSeg(p, e.a, e.b); if (!best || pr.d < best.d) best = { d: pr.d, e, q: pr.p || { x: e.a.x + (e.b.x - e.a.x) * pr.t, y: e.a.y + (e.b.y - e.a.y) * pr.t } }; });
    return best;
  }
  const stampForDay = () => { const d = curDay(); return d >= today() ? nowStamp() : d + 'T09:00'; };
  app.waterDown = (Pt, e) => {
    const plan = app.plan, L = app.level, mode = app.wdMode, raw = Pt.w;
    if (mode === 'floor' || mode === 'ceil') {
      const p = plan.snapWorld(raw, e);
      if (app.wdPoly && app.wdPoly.length >= 3 && dist(p, app.wdPoly[0]) < 10 / plan.view.scale) { app.waterFinish(); return; }
      const d = { kind: 'wd-rect', a: p, b: null };
      d.onMove = (P2, e2) => { d.b = plan.snapWorld(P2.w, e2); };
      d.onUp = () => {
        if (d.b && Math.abs(d.b.x - d.a.x) > 0.5 && Math.abs(d.b.y - d.a.y) > 0.5 && !(app.wdPoly && app.wdPoly.length)) {
          const x = Math.min(d.a.x, d.b.x), y = Math.min(d.a.y, d.b.y);
          addArea(rectPts(x, y, Math.abs(d.b.x - d.a.x), Math.abs(d.b.y - d.a.y)), mode === 'ceil' ? 'ceil' : 'floor');
        } else { (app.wdPoly = app.wdPoly || []).push(d.a); }
        plan.draw();
      };
      plan.drag = d; return;
    }
    const r = roomAt(L, raw);
    if (mode === 'src') {
      const s = { id: uid('wsrc'), levelId: L.id, x: raw.x, y: raw.y, text: '', cat: 1, cls: 2, date: P().dateOfLoss || today(), roomId: r ? r.id : '' };
      W().sources.push(s); app.setTool('select'); app.select({ kind: 'wd-src', id: s.id }); app.commit('Source of loss placed');
      setTimeout(() => { const t = $('#props [data-wd="src-text"]'); if (t) t.focus(); }, 30);
      return;
    }
    if (!r) { app.toast('Click inside a room.'); return; }
    if (mode === 'pt') {
      const wl = onWall(r, raw);
      const wall = wl && wl.d < 1.3;
      const q = wall ? { x: wl.q.x + wl.e.inward.x * 0.35, y: wl.q.y + wl.e.inward.y * 0.35 } : raw;
      const mat = wall ? 'drywall' : floorMaterial(r);
      const pt = { id: uid('wpt'), levelId: L.id, roomId: r.id, x: q.x, y: q.y, name: nextName(), surface: wall ? 'wall' : 'floor', h: wall ? 1 : 0, material: mat, goal: defaultGoal(mat), meter: store.pref('wdMeter', ''), readings: [] };
      W().points.push(pt); app.select({ kind: 'wd-pt', id: pt.id }); app.commit(`Moisture point ${pt.name} (${wall ? 'wall' : 'floor'})`);
      return;
    }
    if (mode === 'eq') {
      const eq = { id: uid('weq'), levelId: L.id, roomId: r.id, x: raw.x, y: raw.y, rot: plan.placeRot || 0, kind: app.wdEqKind, label: '', set: stampForDay(), removed: '' };
      W().equip.push(eq); app.commit(`${equipKind(eq.kind).name} placed in ${r.name}`);
      return;
    }
    if (mode === 'cut') {
      const wl = onWall(r, raw); if (!wl) return;
      const wd = roomWD(r, true), cur = +wd.cuts[wl.e.i] || 0, hgt = +app.wdCutH || 2;
      if (Math.abs(cur - hgt) < 0.01) delete wd.cuts[wl.e.i]; else wd.cuts[wl.e.i] = hgt;
      if (!r.damaged) r.damaged = true;
      app.commit(wd.cuts[wl.e.i] ? `Flood cut ${fmtH(hgt)}: ${r.name}, ${wl.e.side.toLowerCase()} wall` : `Flood cut removed: ${r.name}`);
    }
  };
  // select tool: grab a pin, a point or a piece of equipment
  app.waterPick = (Pt, e) => {
    if (!resto() || app.wdShow === false || !P().water) return false;
    const plan = app.plan, L = app.level, tol = 12 / plan.view.scale, w = Pt.w, D = curDay();
    const cands = [
      ...W().sources.filter(s => s.levelId === L.id).map(s => ['wd-src', s, { x: s.x, y: s.y - 1.75 * 11 / plan.view.scale }]),
      ...W().points.filter(p => p.levelId === L.id).map(p => ['wd-pt', p, p]),
      ...W().equip.filter(q => q.levelId === L.id && equipOn(q, D)).map(q => ['wd-eq', q, q]),
    ];
    let best = null;
    cands.forEach(([kind, obj, at]) => { const d0 = Math.min(dist(at, w), dist(obj, w)); if (d0 < tol * (kind === 'wd-eq' ? 1.6 : 1) && (!best || d0 < best.d)) best = { kind, obj, d: d0 }; });
    if (!best) return false;
    const o = best.obj, x0 = o.x, y0 = o.y;
    app.select({ kind: best.kind, id: o.id });
    plan.drag = {
      kind: 'wd-move', label: 'Moved',
      onMove: (P2) => { o.x = x0 + P2.w.x - w.x; o.y = y0 + P2.w.y - w.y; },
      onUp: (moved) => {
        if (!moved || Math.hypot(o.x - x0, o.y - y0) < 0.05) { o.x = x0; o.y = y0; return; }
        const r = roomAt(L, o);
        if (best.kind === 'wd-pt' && r && o.surface === 'wall') { const wl = onWall(r, o); if (wl) { o.x = wl.q.x + wl.e.inward.x * 0.35; o.y = wl.q.y + wl.e.inward.y * 0.35; } }
        if (r) o.roomId = r.id;
        app.commit('Moved');
      },
    };
    plan.draw();
    return true;
  };
  app.waterFind = (s) => {
    if (!P().water) return null;
    const list = { 'wd-src': W().sources, 'wd-pt': W().points, 'wd-eq': W().equip }[s.kind];
    return list ? list.find(x => x.id === s.id) || null : null;
  };
  app.waterDelete = (s) => {
    const k = { 'wd-src': 'sources', 'wd-pt': 'points', 'wd-eq': 'equip' }[s.kind]; if (!k) return;
    W()[k] = W()[k].filter(x => x.id !== s.id);
    app.select(null); app.commit('Removed');
  };
  // Q / E turn equipment while placing or selected
  window.addEventListener('keydown', e => {
    if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || !resto()) return;
    const k = e.key.toLowerCase(); if (k !== 'q' && k !== 'e') return;
    const s = app.selection;
    if (s && s.kind === 'wd-eq' && app.tool === 'select') { const o = app.waterFind(s); if (o) { o.rot = ((o.rot || 0) + (k === 'q' ? -90 : 90) + 360) % 360; app.commit('Turned'); } }
  });

  // ---------- 3D ----------
  let W3 = null, W3p = null;
  const load3 = () => W3p || (W3p = import('./water3d.js').then(m => { W3 = m; return m; }));
  app.water3d = (view) => {
    if (!resto() || !anyWater() || view.opts.water === false || view.opts.studio) return;
    if (!W3) { load3().then(() => update3D()); return; }
    view.root.children.filter(c => c.userData.wd).forEach(c => view.root.remove(c));
    view.root.add(W3.buildWater3D(view, P(), curDay(), {}));
    view.render();
  };
  const update3D = () => { const v = app.view3d; if (v && v.visible && !v.opts.studio) { v.root.children.filter(c => c.userData.wd).forEach(c => v.root.remove(c)); app.water3d(v); v.render(); } };
  $('#v-water').addEventListener('change', e => { const v = app.ensure3D ? app.ensure3D() : app.view3d; if (!v) return; v.opts.water = e.target.checked; v.rebuild(); });

  // ---------- timeline bar ----------
  let playT = null;
  function setDay(d) { app.wdDay = d; app.plan.draw(); update3D(); renderBar(); if (!app.selection || /^wd-/.test(app.selection.kind)) { /* keep panel */ } if (app._wdPanelDay) app._wdPanelDay(); }
  app.setWaterDay = setDay;
  function renderBar() {
    const bar = $('#wd-bar'); if (!bar) return;
    const ds = days();
    document.querySelectorAll('.resto-only').forEach(x => { x.hidden = !resto(); });
    const show = resto() && ds.length > 0 && app.wdShow !== false && ['plan', 'split', '3d'].includes(app.view) && !(app.view3d && app.view3d.walk && app.view !== 'plan');
    bar.hidden = !show; if (!show) return;
    const d = curDay(), i = ds.indexOf(d);
    const pts = P().water.points.map(p => pointState(p, d));
    const cnt = k => pts.filter(s => s.status === k).length;
    const run = P().water.equip.filter(e => equipOn(e, d)).length;
    bar.innerHTML = '';
    const sl = h('input', { type: 'range', min: 0, max: ds.length - 1, step: 1, value: i, 'aria-label': 'Drying day', oninput: e => setDay(ds[+e.target.value]) });
    const play = h('button', { class: 'btn small', title: 'Play the drying day by day', onclick: () => {
      if (playT) { clearInterval(playT); playT = null; renderBar(); return; }
      let k = ds.indexOf(curDay()); if (k >= ds.length - 1) k = -1;
      playT = setInterval(() => { k++; if (k >= ds.length) { clearInterval(playT); playT = null; renderBar(); return; } setDay(ds[k]); }, 800);
      renderBar();
    } }, playT ? '❚❚' : '▶');
    bar.append(h('b', {}, '💧'), play, sl, h('span', { class: 'wd-day' }, `Day ${i + 1}/${ds.length} · ${fmtDay(d)}`),
      h('span', { class: 'wd-c' }, h('i', { style: 'background:#d63b2f' }), cnt('wet'), h('i', { style: 'background:#e8b923' }), cnt('drying'), h('i', { style: 'background:#2fa84f' }), cnt('dry')),
      h('span', { class: 'wd-c', title: 'Equipment running this day' }, `⚙ ${run}`),
      i < ds.length - 1 ? h('button', { class: 'btn small', onclick: () => setDay(ds[ds.length - 1]) }, 'Today') : '');
  }
  app.renderWaterBar = renderBar;
  const origRefresh = app.refresh.bind(app);
  app.refresh = (...a) => { origRefresh(...a); renderBar(); };
  const origSetView = app.setView.bind(app);
  app.setView = async (...a) => { const r = await origSetView(...a); renderBar(); return r; };
  const origOnWalk = app.onWalk.bind(app);
  app.onWalk = (on) => { origOnWalk(on); renderBar(); };

  // ---------- walk-through room cards ----------
  const origEnter = app.onEnterRoom.bind(app);
  app.onEnterRoom = (r) => {
    origEnter(r);
    if (!r || !resto()) return;
    const hud = $('#walk-hud'), d = curDay(), L = app.level;
    const s = roomStatus(P(), r, d);
    const add = [];
    if (s !== 'none') add.push(h('div', { class: 'hud-st', style: `background:${STATUS_COLOR[s]}` }, ROOM_STATUS[s]));
    const q = damageQty(L, r);
    const dm = [q.floorSF > 0.5 ? `wet floor ${r0(q.floorSF)} SF` : '', ...q.cuts.map(c => `flood cut ${fmtH(c.h)} · ${r0(c.lf)} LF`), q.ceilSF > 0.5 ? `wet ceiling ${r0(q.ceilSF)} SF` : ''].filter(Boolean);
    if (dm.length) add.push(h('div', { class: 'hud-row' }, '▨ ' + dm.join(' · ')));
    pointsIn(P(), r).slice(0, 4).forEach(p => {
      const rs = readingsUpTo(p, d), st = pointState(p, d);
      add.push(h('div', { class: 'hud-row' }, h('i', { class: 'hud-dot', style: `background:${stateColor(st)}` }), `${p.name} ${materialName(p.material)}: ${rs.map(x => x.v).slice(-4).join(' → ') || 'no reading'}${rs.length > 1 ? (+rs[rs.length - 1].v < +rs[rs.length - 2].v ? ' ↓' : ' ↑') : ''} (goal ${goalOf(p)}) · ${STATUS_WORD[st.status]}`));
    });
    const eq = W().equip.filter(e => e.roomId === r.id && equipOn(e, d));
    if (eq.length) { const c = {}; eq.forEach(e => { c[e.kind] = (c[e.kind] || 0) + 1; }); add.push(h('div', { class: 'hud-row' }, '⚙ ' + Object.entries(c).map(([k, n]) => `${n} × ${equipKind(k).name}`).join(', '))); }
    const reps = repairLines(P(), r);
    if (reps.length) add.push(h('div', { class: 'hud-row' }, `🔧 Repairs: ${reps.filter(x => x.status === 'done').length}/${reps.length} done` + (reps.some(x => x.status === 'progress') ? ', in progress' : '')));
    const ph = hud.querySelector('.hud-ph');
    add.forEach(x => (ph ? hud.insertBefore(x, ph) : hud.append(x)));
  };

  // ---------- panels ----------
  function toolRow() {
    const b = (mode, label, title) => h('button', { class: 'btn small' + (app.tool === 'wd' && app.wdMode === mode ? ' on' : ''), 'data-wd-tool': mode, title, onclick: () => app.waterTool(app.tool === 'wd' && app.wdMode === mode ? '' : mode) }, label);
    const cutH = sel([[1, '1 ft'], [2, '2 ft'], [4, '4 ft'], [8, '8 ft (full)']], app.wdCutH, v => { app.wdCutH = +v; }, { title: 'Flood-cut height for the walls you click', 'data-wd': 'cut-h' });
    const eqK = sel(EQUIP.map(e => [e.id, e.name]), app.wdEqKind, v => { app.wdEqKind = v; if (app.wdMode === 'eq') app.status(HINT.eq); }, { 'data-wd': 'eq-kind' });
    return h('div', { class: 'wd-tools' },
      h('div', { class: 'row' }, b('src', '📍 Source of loss', 'Pin where the water came from'), b('floor', '▨ Wet floor', 'Draw the wet part of a floor (rectangle or corners)'), b('ceil', '▦ Wet ceiling', 'Draw a wet ceiling area')),
      h('div', { class: 'row' }, b('cut', '┃ Flood cut', 'Click walls to flood-cut them at this height'), cutH),
      h('div', { class: 'row' }, b('pt', '● Moisture point', 'Place reading points on floors and walls')),
      h('div', { class: 'row' }, b('eq', '⚙ Equipment', 'Place drying equipment'), eqK),
      app.tool === 'wd' ? h('p', { class: 'hint wd-hint' }, HINT[app.wdMode] || '') : null);
  }
  function totals() {
    const p = P(); let floor = 0, cutLF = 0, cutSF = 0, ceil = 0;
    p.levels.forEach(l => l.rooms.forEach(r => { if (!r.wd) return; const q = damageQty(l, r); floor += q.floorSF; cutLF += q.cutLF; cutSF += q.cutSF; ceil += q.ceilSF; }));
    return { floor, cutLF, cutSF, ceil };
  }
  app.renderWaterPanel = (el) => {
    const p = P(), w = W(), d = curDay(), T = totals(), D = dryBy(p, d);
    const box = h('div', { class: 'wd-panel', id: 'wd-panel' });
    box.append(h('h3', {}, p.type === 'fire' ? '🔥 Damage marking & drying' : '💧 Damage marking & drying'));
    box.append(toolRow());
    w.sources.forEach(s => box.append(h('div', { class: 'wd-src', onclick: () => { app.level = levelOf(s.levelId); app.select({ kind: 'wd-src', id: s.id }); } }, h('b', {}, '📍 '), s.text || 'Source of loss (click to describe)', s.cat ? ` · Cat ${s.cat}` : '', s.cls ? ` · Class ${s.cls}` : '', s.date ? ` · ${fmtDay(s.date)}` : '')));
    const run = w.equip.filter(e => equipOn(e, d));
    const eqDays = w.equip.reduce((t, e) => t + (e.set ? equipDays(e) : 0), 0);
    box.append(h('div', { class: 'kv', id: 'wd-totals' },
      h('span', {}, 'Wet floor'), h('b', {}, r0(T.floor) + ' SF'),
      h('span', {}, 'Flood cuts'), h('b', {}, `${r0(T.cutLF)} LF · ${r0(T.cutSF)} SF`),
      h('span', {}, 'Wet ceiling'), h('b', {}, r0(T.ceil) + ' SF'),
      h('span', {}, 'Moisture points'), h('b', {}, w.points.length ? `${D.dry} of ${w.points.length} dry` : 'none yet'),
      h('span', {}, 'Equipment running'), h('b', {}, `${run.length} (${w.equip.length} placed)`),
      h('span', {}, 'Equipment-days (bill)'), h('b', {}, String(eqDays))));
    if (D.points) box.append(h('div', { class: 'wd-dryby ' + (D.allDry ? 'ok' : '') }, D.allDry ? `✓ All dry${D.dryOn ? ' on ' + fmtDay(D.dryOn) : ''}` : D.projected ? `Dry by about ${fmtDay(D.projected)} (from each point's last two readings)` : 'Dry-by date: needs two readings per wet point', D.stuck && D.stuck.length && !D.allDry ? h('div', { class: 'hint' }, `Not drying yet / one reading: ${D.stuck.slice(0, 6).join(', ')}`) : null));
    box.append(h('div', { class: 'row' },
      h('button', { class: 'btn small primary', id: 'wd-log', onclick: () => showLog() }, '📋 Drying log (daily readings)'),
      h('button', { class: 'btn small', id: 'wd-imp-mica', onclick: () => showMicaImport() }, '📥 Import drying log (MICA · CSV · Excel · PDF)'),
      h('button', { class: 'btn small', id: 'wd-imp-xact', onclick: () => showXactImport() }, '📥 Import Xactimate (ESX · PDF)'),
      h('button', { class: 'btn small', id: 'wd-3d', onclick: () => show3D() }, '💧 Wet areas & drying in 3D'),
      h('button', { class: 'btn small', onclick: () => openDryView() }, '💧 Customer: drying & repairs')));
    box.append(h('label', { class: 'row', style: 'align-items:center;gap:6px;font-size:12.5px' }, h('input', { type: 'checkbox', checked: app.wdShow !== false, onchange: e => { app.wdShow = e.target.checked; app.plan.draw(); renderBar(); } }), 'Show the marking and drying on the plan'));
    // estimate lines made from the marking
    const lines = p.extraLines.filter(x => x.wd);
    const est = h('div', { class: 'wd-est' });
    est.append(h('h4', {}, 'Estimate lines from the marking'),
      h('label', { class: 'row', style: 'align-items:center;gap:6px;font-size:12.5px' }, h('input', { type: 'checkbox', checked: w.lines !== false, onchange: e => { w.lines = e.target.checked; app.commit(w.lines ? 'Estimate lines follow the marking' : 'Estimate lines left as they are'); } }), 'Keep the estimate lines in step with the marking and equipment'));
    if (!lines.length) est.append(h('p', { class: 'hint' }, 'Wet floors, flood cuts, wet ceilings and equipment-days become estimate lines here (no labor; no price unless your price memory has the code).'));
    else {
      const tb = h('tbody');
      lines.forEach(x => {
        const kind = (x.wd.split('|')[0] === 'eq' ? 'eq-' + x.wd.split('|')[2] : x.wd.split('|')[0]);
        const [, r] = findRoom(p, x.roomId);
        const code = h('input', { value: x.code || '', placeholder: (LINE_KINDS.find(k => k[0] === kind) || [])[3] || 'code', style: 'width:84px;text-transform:uppercase', title: 'Your Xactimate code for this kind of line (kept for the next jobs)', onchange: e => { const c = normCode(e.target.value); w.codes[kind] = c; p.extraLines.filter(y => y.wd && (y.wd.split('|')[0] === 'eq' ? 'eq-' + y.wd.split('|')[2] : y.wd.split('|')[0]) === kind).forEach(y => { y.code = c; }); store.setPref('wdCodes', { ...store.pref('wdCodes', {}), [kind]: c }); app.commit('Code ' + c); } });
        const price = h('input', { type: 'number', step: '0.01', value: x.price === '' || x.price == null ? '' : x.price, placeholder: 'price', style: 'width:70px', onchange: e => { x.price = e.target.value === '' ? '' : num(e.target.value); if (x.code && x.price !== '' && app.rememberPrices) app.rememberPrices([{ code: x.code, name: x.name, unit: x.unit, price: x.price }]); app.commit('Price'); } });
        const labor = h('input', { type: 'number', step: '0.01', value: x.labor === '' || x.labor == null ? '' : x.labor, placeholder: 'labor', style: 'width:64px', title: 'Labor: you enter it (nothing is filled in)', onchange: e => { x.labor = e.target.value === '' ? '' : num(e.target.value); app.commit('Labor'); } });
        const need = !(+x.price > 0) && !(+x.labor > 0);
        tb.append(h('tr', { 'data-wd-line': x.wd }, h('td', {}, x.name, h('div', { class: 'src' }, r ? r.name : 'Whole job', need ? h('span', { class: 'pb-tag need' }, 'price needed') : null)), h('td', { class: 'n' }, `${x.qty} ${x.unit}`), h('td', {}, code), h('td', { class: 'price-only' }, price), h('td', { class: 'price-only' }, labor)));
      });
      est.append(h('table', { class: 'wd-lines' }, h('thead', {}, h('tr', {}, h('th', {}, 'Line'), h('th', {}, 'Qty'), h('th', {}, 'Code'), h('th', { class: 'price-only' }, 'Unit price'), h('th', { class: 'price-only' }, 'Labor'))), tb));
      est.append(h('p', { class: 'hint' }, 'Nothing is priced for you: a price comes only from your GrayCo price memory (a code you priced before) or what you type. Labor stays empty until you enter it. These lines go to the Estimate Builder with the rest of the estimate.'));
    }
    box.append(est);
    el.append(box);
  };
  // codes remembered for the next jobs
  const origOpen = app.open.bind(app);
  app.open = (...a) => { origOpen(...a); const p = P(); if (p && resto()) setTimeout(load3, 50); if (p && resto() && p.water) { const c = store.pref('wdCodes', {}); Object.entries(c).forEach(([k, v]) => { if (!p.water.codes[k]) p.water.codes[k] = v; }); } app.wdDay = null; renderBar(); };

  app.renderWaterRoom = (el, r) => {
    const L = app.level, wd = roomWD(r), q = damageQty(L, r), d = curDay();
    const box = h('div', { class: 'wd-room' });
    const st = roomStatus(P(), r, d);
    if (st !== 'none') box.append(h('div', { class: 'wd-status', style: `background:${STATUS_COLOR[st]}` }, ROOM_STATUS[st] + (days().length ? ` · ${fmtDay(d)}` : '')));
    box.append(h('h4', {}, 'Wet areas & flood cuts'));
    const areas = h('div', { class: 'wd-areas' });
    ['floor', 'ceil'].forEach(kind => wd[kind].forEach((pts, k) => areas.append(h('span', { class: 'wd-area' }, `${kind === 'floor' ? 'Wet floor' : 'Wet ceiling'} ${k + 1}: ${r0(polyArea(pts))} SF `, h('button', { class: 'x', title: 'Remove', onclick: () => { wd[kind].splice(k, 1); app.commit('Wet area removed'); } }, '×')))));
    box.append(areas);
    box.append(h('div', { class: 'row' },
      h('button', { class: 'btn small', onclick: () => app.waterTool('floor') }, '▨ Draw wet floor'),
      h('button', { class: 'btn small', onclick: () => { roomWD(r, true).floor = [r.points.map(p => ({ ...p }))]; r.damaged = true; app.commit(`Whole floor wet: ${r.name}`); } }, 'Whole floor is wet'),
      h('button', { class: 'btn small', onclick: () => app.waterTool('ceil') }, '▦ Draw wet ceiling')));
    const walls = h('div', { class: 'wd-walls' });
    roomEdges(r).forEach(e => {
      if (e.len < 0.5) return;
      const cur = +wd.cuts[e.i] || 0;
      const opts = [[0, 'no cut'], [1, '1 ft'], [2, '2 ft'], [4, '4 ft'], [8, '8 ft (full)']];
      if (cur && !opts.some(o => o[0] === cur)) opts.push([cur, fmtH(cur)]);
      opts.push(['c', 'other…']);
      walls.append(h('label', { class: 'f' }, h('span', {}, `${e.side} wall ${fmtFtIn(e.len)}`), sel(opts, cur, async v => {
        let hv = v === 'c' ? num(await ask('Flood-cut height in feet (e.g. 2.5):', { input: true, value: '2', ok: 'Set the cut' }), 0) : +v;
        const w2 = roomWD(r, true); if (hv > 0) { w2.cuts[e.i] = hv; r.damaged = true; } else delete w2.cuts[e.i];
        app.commit(hv > 0 ? `Flood cut ${fmtH(hv)}: ${e.side.toLowerCase()} wall` : 'No flood cut');
      }, { 'data-wd-edge': e.i })));
    });
    box.append(walls);
    box.append(h('div', { class: 'kv' }, h('span', {}, 'Wet floor'), h('b', {}, r0(q.floorSF) + ' SF'), h('span', {}, 'Flood cut'), h('b', {}, `${r0(q.cutLF)} LF · ${r0(q.cutSF)} SF`), h('span', {}, 'Wet ceiling'), h('b', {}, r0(q.ceilSF) + ' SF')));
    // moisture and equipment
    const pts = pointsIn(P(), r);
    box.append(h('h4', {}, 'Moisture & equipment'));
    if (pts.length) box.append(h('div', { class: 'wd-pts' }, ...pts.map(p => { const s = pointState(p, d); return h('button', { class: 'wd-pt', onclick: () => app.select({ kind: 'wd-pt', id: p.id }) }, h('i', { style: `background:${stateColor(s)}` }), `${p.name} ${materialName(p.material)} ${s.v != null ? s.v : '—'} / ${s.goal}`); })));
    const eq = W().equip.filter(e => e.roomId === r.id);
    if (eq.length) box.append(h('div', { class: 'hint' }, eq.map(e => `${equipKind(e.kind).short}${e.label ? ' ' + e.label : ''} ${fmtDay(e.set)}–${e.removed ? fmtDay(e.removed) : 'running'}`).join(' · ')));
    box.append(h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: () => app.waterTool('pt') }, '● Add moisture point'), h('button', { class: 'btn small', onclick: () => app.waterTool('eq') }, '⚙ Place equipment')));
    // repairs
    box.append(h('h4', {}, 'Repairs'));
    const reps = repairLines(P(), r);
    if (reps.length) {
      const tb = h('tbody');
      reps.forEach(x => tb.append(h('tr', {}, h('td', {}, (x.code ? x.code + ' ' : '') + (x.name || (findProduct(app.catalog, x.productId) || {}).name || 'Line'), h('div', { class: 'src' }, `${x.qty} ${x.unit || ''}`)),
        h('td', {}, sel([['', 'Not started'], ['progress', 'In progress'], ['done', 'Done']], x.status || '', v => { x.status = v; app.commit(`${x.name}: ${v === 'done' ? 'done' : v === 'progress' ? 'in progress' : 'not started'}`); }, { 'data-wd-rep': x.id })))));
      box.append(h('table', { class: 'wd-reps' }, tb));
      const rs = repairState(P(), r);
      box.append(h('div', { class: 'hint' }, `Repairs: ${rs === 'done' ? 'done' : rs === 'progress' ? 'in progress' : 'not started'}`));
    } else box.append(h('p', { class: 'hint' }, 'The repair scope comes from your estimate: enter the Xactimate lines for this room (or import them).'));
    box.append(h('div', { class: 'row' },
      h('button', { class: 'btn small', onclick: () => app.enterEstimate(r.id) }, '✍ Add repair lines'),
      h('button', { class: 'btn small', id: 'wd-after', title: 'The room rebuilt: the finished (After) model in 3D without the damage', onclick: () => showAfter(r) }, '🏠 After (rebuild) in 3D')));
    el.append(box);
  };
  // the 3D with the roof off so the wet areas, cuts, points and equipment show
  async function show3D() {
    await app.setView('3d'); const v = app.view3d; if (!v) return;
    v.opts.showRoof = false; v.opts.water = true; v.opts.phaseView = 'all';
    const rf = $('#v-roof'); if (rf) rf.checked = false; const vw = $('#v-water'); if (vw) vw.checked = true; const ph = $('#v-phase'); if (ph) ph.value = 'all';
    v.rebuild(); v.setPreset('iso');
  }
  app.showWater3D = show3D;
  async function showAfter(r) {
    await app.setView('3d'); const v = app.view3d; if (!v) return;
    v.opts.phaseView = 'after'; v.opts.water = false; v.opts.damage = false;
    const ph = $('#v-phase'); if (ph) ph.value = 'after'; const vw = $('#v-water'); if (vw) vw.checked = false; const dm = $('#v-dmg'); if (dm) dm.checked = false;
    v.rebuild(); if (r) setTimeout(() => v.focusOn({ id: r.id }), 50);
    app.status('After: the rebuilt house (tick 💧 Drying to see the damage and drying again).');
  }
  app.showWaterAfter = showAfter;

  app.renderWaterProps = (el, s, o) => {
    const p = P(), d = curDay();
    const del = h('button', { class: 'btn small danger', onclick: () => app.waterDelete(s) }, 'Remove');
    if (s.kind === 'wd-src') {
      el.append(h('h3', {}, '📍 Source of loss'));
      el.append(field('What it was', h('input', { 'data-wd': 'src-text', value: o.text || '', placeholder: 'e.g. supply line under the kitchen sink', onchange: e => { o.text = e.target.value; app.commit('Source of loss'); } })));
      el.append(field('Category', sel(CATS, o.cat || 1, v => { o.cat = +v; app.commit('Category ' + v); }, { 'data-wd': 'src-cat' })));
      el.append(field('Class', sel(CLASSES, o.cls || 2, v => { o.cls = +v; app.commit('Class ' + v); }, { 'data-wd': 'src-cls' })));
      el.append(field('Date of loss', h('input', { type: 'date', value: dayOf(o.date) || '', onchange: e => { o.date = e.target.value; if (!p.dateOfLoss || p.water.sources.length === 1) p.dateOfLoss = e.target.value; app.commit('Date of loss'); } })));
      el.append(h('p', { class: 'hint' }, 'Category: 1 clean, 2 gray, 3 black water. Class: how much got wet and how deep (1 least – 4 deep / bound water).'));
      el.append(h('div', { class: 'row' }, del));
    } else if (s.kind === 'wd-pt') {
      const st = pointState(o, d);
      el.append(h('h3', {}, `● Moisture point ${o.name || ''}`), h('div', { class: 'sub' }, h('span', { class: 'wd-chip', style: `background:${stateColor(st)}` }, STATUS_WORD[st.status]), st.v != null ? ` last ${st.v} (goal ${st.goal}) · ${fmtT(st.t)}` : ''));
      el.append(field('Name', h('input', { value: o.name || '', onchange: e => { o.name = e.target.value; app.commit('Point name'); } })));
      el.append(field('Surface', sel([['floor', 'Floor'], ['wall', 'Wall']], o.surface || 'floor', v => { o.surface = v; if (v === 'wall' && !o.h) o.h = 1; app.commit('Surface'); })));
      if (o.surface === 'wall') el.append(field('Height on the wall (ft)', h('input', { type: 'number', step: '0.25', value: o.h || 1, onchange: e => { o.h = num(e.target.value, 1); app.commit('Height'); } })));
      el.append(field('Material', sel(MATERIALS.map(m => [m[0], m[1]]), o.material || 'drywall', v => { const was = defaultGoal(o.material); o.material = v; if (+o.goal === was) o.goal = defaultGoal(v); app.commit('Material'); }, { 'data-wd': 'pt-mat' })));
      el.append(field('Dry goal / standard', h('input', { type: 'number', step: '0.1', 'data-wd': 'pt-goal', value: o.goal ?? '', placeholder: String(defaultGoal(o.material)), title: 'The reading that counts as dry: usually the same material in a dry (unaffected) spot, plus a little', onchange: e => { o.goal = e.target.value === '' ? '' : num(e.target.value); app.commit('Dry goal'); } })));
      el.append(field('Meter', h('input', { value: o.meter || '', placeholder: 'e.g. pin meter, wood scale', onchange: e => { o.meter = e.target.value; store.setPref('wdMeter', o.meter); app.commit('Meter'); } })));
      const ch = chart(o, d); if (ch) el.append(ch);
      // readings
      const tb = h('tbody');
      sortReadings(o).forEach((r, i) => tb.append(h('tr', {}, h('td', {}, fmtT(r.t)), h('td', { class: 'n' }, h('b', { style: `color:${stateColor(pointState({ ...o, readings: [o.readings[0], r] }, dayOf(r.t)))}` }, r.v)), h('td', {}, r.by || ''), h('td', {}, h('button', { class: 'x', title: 'Remove reading', onclick: () => { o.readings.splice(i, 1); app.commit('Reading removed'); } }, '×')))));
      el.append(h('table', { class: 'wd-rd' }, h('thead', {}, h('tr', {}, h('th', {}, 'When'), h('th', {}, 'Reading'), h('th', {}, 'By'), h('th'))), tb));
      const t = h('input', { type: 'datetime-local', value: stampForDay(), 'data-wd': 'rd-t' }), v = h('input', { type: 'number', step: '0.1', placeholder: 'reading', style: 'width:80px', 'data-wd': 'rd-v' }), by = h('input', { value: store.pref('wdTech', ''), placeholder: 'who', style: 'width:80px', 'data-wd': 'rd-by' });
      el.append(h('div', { class: 'row wd-add' }, t, v, by, h('button', { class: 'btn small primary', 'data-wd': 'rd-add', onclick: () => {
        if (v.value === '') return app.toast('Type the reading.');
        (o.readings = o.readings || []).push({ t: t.value || nowStamp(), v: num(v.value), by: by.value.trim() }); store.setPref('wdTech', by.value.trim());
        app.commit(`${o.name}: ${v.value}`);
      } }, '+ Reading')));
      el.append(h('div', { class: 'row' }, del));
    } else if (s.kind === 'wd-eq') {
      const k = equipKind(o.kind);
      el.append(h('h3', {}, `⚙ ${k.name}`), h('div', { class: 'sub' }, `${equipDays(o)} day${equipDays(o) > 1 ? 's' : ''} ${o.removed ? '(removed)' : 'so far (running)'} · billed per 24 hr`));
      el.append(field('Kind', sel(EQUIP.map(e => [e.id, e.name]), o.kind, v => { o.kind = v; app.commit('Equipment kind'); })));
      el.append(field('Label / asset #', h('input', { value: o.label || '', placeholder: 'e.g. AM-12', onchange: e => { o.label = e.target.value; app.commit('Label'); } })));
      el.append(field('Set', h('input', { type: 'datetime-local', value: o.set || '', 'data-wd': 'eq-set', onchange: e => { o.set = e.target.value; app.commit('Set'); } })));
      el.append(field('Removed', h('input', { type: 'datetime-local', value: o.removed || '', 'data-wd': 'eq-rem', onchange: e => { o.removed = e.target.value; app.commit(o.removed ? 'Removed' : 'Running'); } })));
      el.append(field('Turn °', h('input', { type: 'number', step: '45', value: o.rot || 0, onchange: e => { o.rot = num(e.target.value); app.commit('Turned'); } })));
      el.append(h('div', { class: 'row' }, !o.removed ? h('button', { class: 'btn small', onclick: () => { o.removed = stampForDay(); app.commit('Equipment removed'); } }, 'Removed now') : null, del));
    }
  };
  function chart(o, d, w = 250, hh = 110) {
    const rs = readingsUpTo(o, null); if (!rs.length) return null;
    const goal = goalOf(o), ts = rs.map(r => parseT(r.t).getTime()), vs = rs.map(r => +r.v);
    const t0 = Math.min(...ts), t1 = Math.max(...ts, t0 + 864e5), lo = Math.min(...vs, goal) * 0.85, hi = Math.max(...vs, goal) * 1.08;
    const X = t => 30 + (t - t0) / (t1 - t0) * (w - 40), Y = v => hh - 18 - (v - lo) / Math.max(1e-6, hi - lo) * (hh - 28);
    const pts = rs.map((r, i) => `${X(ts[i]).toFixed(1)},${Y(vs[i]).toFixed(1)}`).join(' ');
    const dayX = d ? X(parseT(d + 'T23:59').getTime()) : null;
    const svg = `<svg width="${w}" height="${hh}" viewBox="0 0 ${w} ${hh}" class="wd-chart" role="img" aria-label="Readings over time">
      <line x1="30" x2="${w - 6}" y1="${Y(goal)}" y2="${Y(goal)}" stroke="#2fa84f" stroke-dasharray="4 3"/><text x="${w - 8}" y="${Y(goal) - 3}" text-anchor="end" font-size="9" fill="#2fa84f">goal ${goal}</text>
      <text x="26" y="${Y(hi / 1.08) + 3}" text-anchor="end" font-size="9" fill="currentColor">${Math.round(Math.max(...vs))}</text><text x="26" y="${hh - 18}" text-anchor="end" font-size="9" fill="currentColor">${Math.round(lo)}</text>
      ${dayX != null && dayX <= w ? `<line x1="${dayX}" x2="${dayX}" y1="6" y2="${hh - 16}" stroke="#39d0ff" stroke-width="1"/>` : ''}
      <polyline points="${pts}" fill="none" stroke="#e8a923" stroke-width="2"/>
      ${rs.map((r, i) => `<circle cx="${X(ts[i])}" cy="${Y(vs[i])}" r="3.2" fill="${stateColor(pointState(o, dayOf(r.t)))}"/>`).join('')}
      <text x="30" y="${hh - 4}" font-size="9" fill="currentColor">${fmtDay(dayOf(rs[0].t))}</text><text x="${w - 6}" y="${hh - 4}" text-anchor="end" font-size="9" fill="currentColor">${fmtDay(dayOf(rs[rs.length - 1].t))}</text></svg>`;
    return h('div', { class: 'wd-chart-wrap', html: svg });
  }

  // ---------- drying log: today's readings for every point, atmospheric readings, equipment ----------
  function showLog() {
    const p = P(), w = W();
    const body = h('div', { class: 'wd-log' });
    const draw = () => {
      body.innerHTML = '';
      const ds = days();
      body.append(h('h2', {}, '📋 Drying log'));
      body.append(h('p', { class: 'hint', style: 'margin:0 0 8px' }, 'Type the day\'s readings and save. Each point turns red (wet) → yellow (drying) → green when it reaches its dry goal. The timeline, 2D, 3D and the customer view follow.'));
      const when = h('input', { type: 'datetime-local', value: stampForDay(), id: 'wd-log-t' }), by = h('input', { value: store.pref('wdTech', ''), placeholder: 'Technician', id: 'wd-log-by' });
      body.append(h('div', { class: 'row' }, field('When', when), field('By', by)));
      // points
      const tb = h('tbody'), inputs = [];
      const recent = ds.slice(-6);
      w.points.forEach(pt => {
        const [, r] = findRoom(p, pt.roomId); const st = pointState(pt, null);
        const inp = h('input', { type: 'number', step: '0.1', style: 'width:72px', 'data-wd-pt': pt.name, placeholder: st.v != null ? String(st.v) : '' }); inputs.push([pt, inp]);
        tb.append(h('tr', {}, h('td', {}, r ? r.name : '—'), h('td', {}, h('b', {}, pt.name)), h('td', {}, materialName(pt.material) + (pt.surface === 'wall' ? ' (wall)' : '')), h('td', { class: 'n' }, String(goalOf(pt))),
          ...recent.map(day => { const rs = (pt.readings || []).filter(x => dayOf(x.t) === day); const last = rs[rs.length - 1]; return h('td', { class: 'n wd-cell', style: last ? `background:${stateColor(pointState(pt, day))};color:#fff` : '' }, last ? String(last.v) : ''); }),
          h('td', {}, inp)));
      });
      if (w.points.length) body.append(h('h3', {}, 'Moisture readings'), h('table', { class: 'cat-table wd-logt' }, h('thead', {}, h('tr', {}, ['Room', 'Point', 'Material', 'Goal', ...recent.map(fmtDay), 'New reading'].map(x => h('th', {}, x)))), tb));
      else body.append(h('p', { class: 'hint' }, 'No moisture points yet: ● Moisture point on the plan, or import a drying log.'));
      // atmospheric
      const atm = [['outside', 'Outside'], ['unaffected', 'Unaffected (dry) area'], ['affected', 'Affected area'], ['dehu', 'Dehumidifier exhaust']];
      const at = {};
      const atb = h('tbody');
      atm.forEach(([k, label]) => {
        const T = h('input', { type: 'number', step: '0.1', style: 'width:70px', 'data-wd-atm': k + '-t' }), R = h('input', { type: 'number', step: '0.1', style: 'width:70px', 'data-wd-atm': k + '-rh' }), G = h('span', {});
        const upd = () => { const g = gpp(T.value, R.value); G.textContent = T.value !== '' && R.value !== '' && g != null ? g + ' GPP' : ''; };
        T.oninput = upd; R.oninput = upd; at[k] = [T, R];
        const last = w.atmos.filter(a => a.where === k).sort((a, b) => String(a.t).localeCompare(String(b.t))).pop();
        atb.append(h('tr', {}, h('td', {}, label), h('td', {}, T), h('td', {}, R), h('td', {}, G), h('td', { class: 'hint' }, last ? `last ${fmtT(last.t)}: ${last.temp}°F ${last.rh}% ${last.gpp ?? gpp(last.temp, last.rh)} GPP` : '')));
      });
      body.append(h('h3', {}, 'Atmospheric readings'), h('table', { class: 'cat-table' }, h('thead', {}, h('tr', {}, ['Where', 'Temp °F', 'RH %', 'GPP', ''].map(x => h('th', {}, x)))), atb));
      body.append(h('div', { class: 'row' }, h('button', { class: 'btn primary', id: 'wd-log-save', onclick: () => {
        const t = when.value || nowStamp(), who = by.value.trim(); let n = 0;
        inputs.forEach(([pt, inp]) => { if (inp.value !== '') { (pt.readings = pt.readings || []).push({ t, v: num(inp.value), by: who }); n++; } });
        Object.entries(at).forEach(([k, [T, R]]) => { if (T.value !== '' && R.value !== '') { w.atmos.push({ id: uid('wat'), t, where: k, temp: num(T.value), rh: num(R.value), gpp: gpp(T.value, R.value) }); n++; } });
        store.setPref('wdTech', who);
        if (!n) return app.toast('Nothing typed.');
        app.wdDay = null; app.commit(`Drying log: ${n} reading${n > 1 ? 's' : ''}`); draw();
      } }, 'Save readings')));
      // equipment
      const etb = h('tbody'); let total = 0;
      w.equip.forEach(e => {
        const [, r] = findRoom(p, e.roomId); const dd = e.set ? equipDays(e) : 0; total += dd;
        etb.append(h('tr', {}, h('td', {}, equipKind(e.kind).name + (e.label ? ' ' + e.label : '')), h('td', {}, r ? r.name : '—'), h('td', {}, fmtT(e.set)), h('td', {}, e.removed ? fmtT(e.removed) : h('button', { class: 'btn small', onclick: () => { e.removed = stampForDay(); app.commit('Equipment removed'); draw(); } }, 'Removed now')), h('td', { class: 'n' }, String(dd))));
      });
      if (w.equip.length) body.append(h('h3', {}, 'Equipment'), h('table', { class: 'cat-table' }, h('thead', {}, h('tr', {}, ['Equipment', 'Room', 'Set', 'Removed', 'Days (24 hr)'].map(x => h('th', {}, x)))), etb, h('tfoot', {}, h('tr', {}, h('td', { colspan: 4 }, 'Equipment-days to bill'), h('td', { class: 'n' }, h('b', {}, String(total)))))));
    };
    draw(); app.modal(body);
  }
  app.showWaterLog = showLog;

  // ---------- import a drying log (MICA or any moisture program): CSV / Excel / PDF ----------
  async function showMicaImport(files) {
    files = files || await pickFiles('.csv,.xlsx,.pdf,.txt,text/csv,application/pdf', true);
    if (!files.length) return;
    const tables = [], notes = [];
    for (const f of files) {
      try {
        if (/\.xlsx$/i.test(f.name)) { const t = readXLSX(new Uint8Array(await f.arrayBuffer())); t.forEach(x => { x.file = f.name; }); tables.push(...t); notes.push(`${f.name}: Excel, ${t.length} table${t.length === 1 ? '' : 's'}`); }
        else if (/\.xls$/i.test(f.name)) notes.push(`${f.name}: old Excel (.xls) can't be read here — save it as .xlsx or CSV.`);
        else if (/\.pdf$/i.test(f.name)) { const lines = await pdfLines(f); const t = readReportText(lines); t.forEach(x => { x.file = f.name; }); tables.push(...t); notes.push(`${f.name}: PDF, ${lines.length} lines of text, ${t.length} table${t.length === 1 ? '' : 's'} found` + (lines.length < 3 ? ' (no text: a scanned PDF can\'t be read)' : '')); }
        else { const t = readCSV(await store.readText(f), f.name); t.forEach(x => { x.file = f.name; }); tables.push(...t); notes.push(`${f.name}: ${t.length} table${t.length === 1 ? '' : 's'}`); }
      } catch (e) { notes.push(`${f.name}: could not be read (${e.message || e}).`); }
    }
    const p = P();
    const year = (p.dateOfLoss || today()).slice(0, 4);
    const body = h('div', { class: 'wd-imp' });
    const yearIn = h('input', { type: 'number', value: year, style: 'width:80px' });
    const roomMap = {};
    const plRooms = []; p.levels.forEach(l => l.rooms.filter(r => !r.outdoor).forEach(r => plRooms.push([r.id, `${p.levels.length > 1 ? l.name + ': ' : ''}${r.name}`, r])));
    const draw = () => {
      body.innerHTML = '';
      body.append(h('h2', {}, '📥 Import a drying log'));
      body.append(h('p', { class: 'hint', style: 'margin:0 0 6px' }, 'MICA (or any moisture-mapping program): export the moisture / atmospheric / equipment logs as CSV or Excel, or use the drying report PDF. PlanBuilder reads tables and matches their columns by name. Check the columns below — what it could not match is left for you.'));
      body.append(h('div', { class: 'wd-read' }, h('b', {}, 'What was read: '), notes.join(' · ')));
      body.append(field('Year for dates without one', yearIn));
      tables.forEach((T, ti) => {
        const kind = tableKind(T.map), ok = recognised(T.map);
        const card = h('div', { class: 'wd-table ' + (ok ? 'ok' : 'bad'), 'data-wd-table': ti });
        card.append(h('div', {}, h('b', {}, `${T.file || ''} ${T.name && T.name !== T.file ? '· ' + T.name : ''}`), ` — ${T.rows.length} rows · `, ok ? h('span', { class: 'ok' }, `read as ${kind === 'readings' ? 'moisture readings' : kind === 'atmos' ? 'atmospheric readings' : 'equipment'}`) : h('span', { class: 'bad' }, 'not recognised — match the columns (or leave it out)')));
        const hr = h('tr'), sr = h('tr');
        T.head.forEach((c, i) => { hr.append(h('th', {}, c || `(col ${i + 1})`)); sr.append(h('td', {}, sel(FIELDS, T.map[i] || '', v => { T.map[i] = v; draw(); }, { 'data-wd-col': `${ti}-${i}` }))); });
        const tb = h('tbody', {}, sr, ...T.rows.slice(0, 3).map(r => h('tr', {}, ...T.head.map((_, i) => h('td', {}, r[i] || '')))));
        card.append(h('div', { class: 'wd-scroll' }, h('table', { class: 'cat-table' }, h('thead', {}, hr), tb)));
        body.append(card);
      });
      const D = tablesToDrying(tables.filter(t => recognised(t.map)), +yearIn.value);
      const nR = D.points.reduce((s, x) => s + x.readings.length, 0);
      body.append(h('div', { class: 'wd-sum', id: 'wd-imp-sum' }, `Will add: ${D.points.length} moisture points with ${nR} readings · ${D.atmos.length} atmospheric readings · ${D.equip.reduce((s, e) => s + e.count, 0)} pieces of equipment` + (D.skipped ? ` · ${D.skipped} rows skipped (no date or value)` : '')));
      const names = [...new Set([...D.points.map(x => x.room || ''), ...D.equip.map(x => x.room || '')])].sort((a, b) => (a ? 0 : 1) - (b ? 0 : 1));
      if (names.length) {
        body.append(h('h3', {}, 'Rooms in the file → rooms on the plan'));
        names.forEach(n => {
          if (roomMap[n] == null && !n) roomMap[n] = '';
          if (roomMap[n] == null) { const m = plRooms.find(([, , r]) => r.name.toLowerCase() === n.toLowerCase()) || plRooms.find(([, , r]) => r.name.toLowerCase().includes(n.toLowerCase()) || n.toLowerCase().includes(r.name.toLowerCase())); roomMap[n] = m ? m[0] : ''; }
          body.append(field(n || '(no room in the file)', sel([['', '— leave out —'], ...plRooms.map(([id, nm]) => [id, nm])], roomMap[n], v => { roomMap[n] = v; }, { 'data-wd-room': n })));
        });
      }
      body.append(h('p', { class: 'hint' }, 'Points from the file have no position on the plan: they are spread around their room — drag each one to its spot. Readings already in the log are not added twice.'));
      body.append(h('div', { class: 'row' }, h('button', { class: 'btn primary', id: 'wd-imp-go', onclick: () => {
        const res = applyDrying(D, roomMap);
        app.closeModal(); app.wdDay = null; app.commit(`Drying log imported: ${res.points} points, ${res.readings} readings, ${res.atmos} atmospheric, ${res.equip} equipment`);
        app.toast(`Imported ${res.points} points (${res.newPoints} new), ${res.readings} readings, ${res.atmos} atmospheric readings, ${res.equip} equipment.` + (res.left ? ` ${res.left} rows left out (room not matched).` : ''), 8000);
      } }, 'Add to the drying log')));
    };
    yearIn.onchange = draw;
    draw(); app.modal(body);
  }
  app.showMicaImport = showMicaImport;
  function applyDrying(D, roomMap) {
    const p = P(), w = W(); const res = { points: 0, newPoints: 0, readings: 0, atmos: 0, equip: 0, left: 0 };
    D.points.forEach(x => {
      const [L, r] = findRoom(p, roomMap[x.room] || ''); if (!r) { res.left++; return; }
      let pt = w.points.find(q => q.roomId === r.id && (q.name || '').toLowerCase() === (x.name || '').toLowerCase());
      if (!pt) {
        const k = w.points.filter(q => q.roomId === r.id).length, at = autoSpot(r, k, x.surface);
        const mat = (MATERIALS.find(m => new RegExp(m[0], 'i').test(x.material || '') || m[1].toLowerCase().split(/[ /]/)[0] === String(x.material || '').toLowerCase().split(/[ /]/)[0]) || ['other'])[0];
        pt = { id: uid('wpt'), levelId: L.id, roomId: r.id, x: at.x, y: at.y, name: x.name, surface: x.surface, h: x.surface === 'wall' ? 1 : 0, material: mat, materialText: x.material || '', goal: x.goal != null ? x.goal : defaultGoal(mat), meter: x.meter || '', readings: [], imported: true };
        w.points.push(pt); res.newPoints++;
        if (!r.damaged) r.damaged = true;
      }
      res.points++;
      x.readings.forEach(rd => { if (!pt.readings.some(q => (q.t === rd.t || dayOf(q.t) === dayOf(rd.t)) && +q.v === +rd.v)) { pt.readings.push(rd); res.readings++; } });
    });
    D.atmos.forEach(a => { if (!w.atmos.some(q => q.t === a.t && q.where === a.where)) { w.atmos.push({ id: uid('wat'), ...a }); res.atmos++; } });
    D.equip.forEach(e => {
      const [L, r] = findRoom(p, roomMap[e.room] || ''); if (!r) { res.left++; return; }
      for (let i = 0; i < e.count; i++) {
        const key = `${r.id}|${e.kind}|${e.set}|${e.label}|${i}`;
        if (w.equip.some(q => q.imp === key)) continue;
        const k = w.equip.filter(q => q.roomId === r.id).length, at = autoSpot(r, k + 5, 'floor');
        w.equip.push({ id: uid('weq'), levelId: L.id, roomId: r.id, x: at.x, y: at.y, rot: 0, kind: e.kind, label: e.label || '', set: e.set, removed: e.removed || '', imp: key });
        res.equip++;
      }
    });
    return res;
  }
  app.applyDrying = applyDrying;

  // ---------- import an Xactimate estimate: ESX (best effort) or the estimate PDF ----------
  async function showXactImport(files) {
    files = files || await pickFiles('.esx,.zip,.xml,.pdf', false);
    const f = files && files[0]; if (!f) return;
    let R;
    try {
      if (/\.pdf$/i.test(f.name)) { const lines = await pdfLines(f); R = { kind: 'pdf', ...parseEstimatePdfText(lines), notes: [lines.length < 3 ? 'This PDF has no text (a scan?): nothing could be read. Type or paste the lines instead.' : `Read ${lines.length} lines of text from the PDF.`], read: [f.name] }; }
      else { R = { kind: 'esx', ...readESX(new Uint8Array(await f.arrayBuffer())) }; }
    } catch (e) { R = { kind: 'err', rooms: [], lines: [], notes: [`Could not read ${f.name}: ${e.message || e}`] }; }
    const p = P();
    const plRooms = []; p.levels.forEach(l => l.rooms.filter(r => !r.outdoor).forEach(r => plRooms.push([r.id, `${p.levels.length > 1 ? l.name + ': ' : ''}${r.name}`, r])));
    const names = [...new Set([...R.rooms.map(r => r.name), ...R.lines.map(x => x.room)])].filter(Boolean);
    const map = {};
    names.forEach(n => { const m = plRooms.find(([, , r]) => r.name.toLowerCase() === n.toLowerCase()) || plRooms.find(([, , r]) => r.name.toLowerCase().includes(n.toLowerCase()) || n.toLowerCase().includes(r.name.toLowerCase())); const dims = R.rooms.find(r => r.name === n && r.length && r.width); map[n] = m ? m[0] : dims ? 'new' : ''; });
    const body = h('div', { class: 'wd-imp' });
    body.append(h('h2', {}, '📥 Import an Xactimate estimate'));
    body.append(h('div', { class: 'wd-read ' + (R.lines.length ? '' : 'bad'), id: 'wd-xact-read' }, h('b', {}, 'What was read: '),
      `${R.lines.length} line items, ${R.rooms.length} rooms` + (R.kind === 'esx' ? ` from ${R.read.length} XML file${R.read.length === 1 ? '' : 's'} inside (${R.entries.length} files in the ESX)` : '') + '.',
      ...(R.notes || []).map(n => h('div', {}, n))));
    if (R.kind === 'esx' && R.entries && R.entries.length) body.append(h('details', {}, h('summary', {}, 'Files inside the ESX'), h('ul', {}, ...R.entries.map(e => h('li', {}, `${e.name} (${e.size} bytes)${e.encrypted ? ' — encrypted' : ''}`)))));
    if (!R.lines.length && !R.rooms.length) {
      body.append(h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: () => { app.closeModal(); app.enterEstimate(''); } }, '✍ Paste the lines instead'), h('button', { class: 'btn', onclick: () => { app.closeModal(); showXactImport(); } }, 'Upload the estimate PDF')));
      app.modal(body); return;
    }
    if (names.length) {
      body.append(h('h3', {}, 'Rooms in the estimate → rooms on the plan'));
      names.forEach(n => {
        const dims = R.rooms.find(r => r.name === n && r.length && r.width);
        const n2 = R.lines.filter(x => x.room === n).length;
        body.append(field(`${n} (${n2} line${n2 === 1 ? '' : 's'}${dims ? `, ${fmtFtIn(dims.length)} × ${fmtFtIn(dims.width)}` : ''})`, sel([['', '— whole job (no room) —'], ...(dims ? [['new', '+ Draw it as a new room']] : []), ...plRooms.map(([id, nm]) => [id, nm])], map[n], v => { map[n] = v; }, { 'data-wd-xroom': n })));
      });
    }
    const tb = h('tbody');
    R.lines.slice(0, 60).forEach(x => tb.append(h('tr', {}, h('td', {}, x.room || '—'), h('td', {}, x.code || ''), h('td', {}, (x.act ? x.act + ' ' : '') + x.desc), h('td', { class: 'n' }, `${x.qty} ${x.unit}`), h('td', { class: 'n price-only' }, x.price != null ? '$' + x.price.toFixed(2) : 'price needed'))));
    if (R.lines.length) body.append(h('div', { class: 'wd-scroll' }, h('table', { class: 'cat-table' }, h('thead', {}, h('tr', {}, ['Room', 'Code', 'Description', 'Qty', ''].map((x, i) => h('th', { class: i === 4 ? 'price-only' : '' }, i === 4 ? 'Unit price' : x)))), tb)), R.lines.length > 60 ? h('p', { class: 'hint' }, `… and ${R.lines.length - 60} more`) : null);
    const remember = h('input', { type: 'checkbox', checked: true });
    body.append(h('label', { class: 'row price-only', style: 'align-items:center;gap:6px' }, remember, 'Remember these prices (GrayCo price memory)'));
    body.append(h('div', { class: 'row' }, h('button', { class: 'btn primary', id: 'wd-xact-go', onclick: () => {
      const n = applyEstimate(R, map, remember.checked);
      app.closeModal(); app.commit(`Xactimate: ${n.lines} lines` + (n.rooms ? `, ${n.rooms} new rooms` : ''));
      app.toast(`Added ${n.lines} lines` + (n.rooms ? ` and ${n.rooms} rooms (drawn to the right of the plan: move them into place)` : '') + '. Each line keeps its room; set its status under the room → Repairs.', 8000);
    } }, 'Add to this job')));
    app.modal(body);
  }
  app.showXactImport = showXactImport;
  function applyEstimate(R, map, remember) {
    const p = P(), L0 = p.levels[0]; let nr = 0;
    const ids = {};
    const pts = []; L0.walls.forEach(w => pts.push(w.a, w.b)); L0.rooms.forEach(r => pts.push(...r.points));
    const bb = pts.length ? bbox(pts) : { x: 0, y: 0, w: 0, h: 0 }; let yy = bb.y;
    Object.entries(map).forEach(([n, v]) => {
      if (v === 'new') {
        const d = R.rooms.find(r => r.name === n && r.length && r.width); if (!d) return;
        const rp = rectPts(bb.x + bb.w + 6, yy, d.length, d.width); yy += d.width + 2;
        const r = addRoom(L0, rp, { name: n }); wallsForRoom(L0, rp, p.settings, false); r.fromEstimate = true; if (d.height) r.height = d.height;
        ids[n] = r.id; nr++;
      } else ids[n] = v || '';
    });
    const learned = code => (app.learnedPrice ? app.learnedPrice(code) : null);
    R.lines.forEach(x => {
      const roomId = ids[x.room] || '';
      p.extraLines.push({ id: uid('xl'), code: x.code || '', name: (x.act ? x.act + ' ' : '') + x.desc, unit: x.unit || 'EA', qty: x.qty || 0, price: x.price != null ? x.price : ((x.code && learned(x.code)) || {}).replace ?? '', labor: '', category: 'other', roomId, note: R.kind === 'pdf' ? 'Xactimate PDF' : 'Xactimate ESX' });
      if (roomId) { const [, r] = findRoom(p, roomId); if (r) r.damaged = true; }
    });
    if (remember && app.rememberPrices) app.rememberPrices(R.lines.filter(x => x.code && x.price != null).map(x => ({ code: x.code, name: x.desc, unit: x.unit, price: x.price })));
    app._book = null;
    return { lines: R.lines.length, rooms: nr };
  }
  app.applyXactEstimate = applyEstimate;

  // ---------- the customer "Drying & repairs" view ----------
  function openDryView() {
    if (!app.customer) app.setCustomer(true, true);
    let ov = $('#dry-overlay');
    if (ov) ov.remove();
    ov = h('div', { id: 'dry-overlay', class: 'dry-overlay', role: 'dialog', 'aria-label': 'Drying and repairs' });
    const view = renderDryingView(P(), { day: curDay(), dark: document.documentElement.dataset.theme !== 'light', onClose: () => { view.destroy(); ov.remove(); }, onDay: d => { app.wdDay = d; app.plan.draw(); renderBar(); } });
    ov.append(view); document.body.append(ov);
    app.dryView = view;
  }
  app.openDryView = openDryView;
  $('#btn-dry').addEventListener('click', () => openDryView());
  renderBar();
}
