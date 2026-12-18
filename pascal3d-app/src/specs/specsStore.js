// patch P3DSPECS: the 🎨 Specs store — the finish library and the spec records of this model, saved inside the job's scene as
// "gcSpecs" (an older scene has none: empty specs). It also puts the specs into Pascal's 3D model: one Pascal scene material per
// finish tag (the hex when one is set, else the neutral swatch), written where Pascal reads a surface's finish:
//   · a room's walls → the room's wallMaterial; a room's north / south / east / west wall → the room's wallOverrides for that face;
//   · a wall side's own spec → the wall's slots.a / slots.b;  a room's floor → the room's floor.finish;
//   · a room's ceiling / a ceiling's own spec → the ceiling's slots.surface;  a slab's own spec → slots.surface;
//   · a door → panel, frame and casings;  a window → frame and sill.
// Only what differs is written (so opening a model never rewrites it), and only GrayCo's own materials (mat_gc…) are taken back
// off a surface when its spec goes — a finish someone painted in Pascal stays.
import { useScene, StructuralGridNode, CurtainWallConfig, WALL_ASSEMBLY_PRESETS, wallAssemblyPatch } from '@pascal-app/core';
import { makeStore } from './mkstore.js';
import * as S from './model.mjs';
import { addLevelAbove, addColumnsAt, addRoofOn } from '../apply.js';

export const specs = makeStore(S.normalizeSpecs, { open: false, tab: 'building', el: '', part: '', busy: '', msg: '', undo: [], skipped: {} });

const nodesNow = () => useScene.getState().nodes || {};
const all = (type) => Object.values(nodesNow()).filter((n) => n && n.type === type);
const GC = /^scene:mat_gc(fin|spec)_/;
const DEF_LEVEL_H = 2.4384;

/* ------------------------------------------------------------------ the model as plain geometry (metres, plan x / z) */
function levelOf(n) {
  const N = nodesNow(); let p = n; let i = 0;
  while (p && p.type !== 'level' && i++ < 8) p = N[p.parentId];
  return p && p.type === 'level' ? p : null;
}
export function levelsNow() {
  return all('level').sort((a, b) => (+a.level || 0) - (+b.level || 0)).map((l) => Object.assign({}, l, { height: +l.height > 0 ? +l.height : DEF_LEVEL_H }));
}
export function geoNow() {
  const lh = {}; levelsNow().forEach((l) => { lh[l.id] = l.height; });
  const walls = all('wall').filter((w) => Array.isArray(w.start) && Array.isArray(w.end)).map((w) => {
    const lv = levelOf(w);
    return { id: w.id, start: w.start, end: w.end, height: +w.height > 0 ? +w.height : (lv ? lh[lv.id] : DEF_LEVEL_H), thickness: +w.thickness || 0.1143, levelId: lv ? lv.id : '' };
  });
  const rooms = all('zone').filter((z) => Array.isArray(z.polygon) && z.polygon.length >= 3).map((z) => {
    const lv = levelOf(z);
    return { id: z.id, name: z.name || '', number: z.roomNumber || '', polygon: z.polygon, ceilingHeight: +z.ceilingHeight || 0, levelId: lv ? lv.id : '' };
  });
  const openings = all('door').concat(all('window')).map((o) => {
    const lv = levelOf(o);
    return { id: o.id, kind: o.type, wallId: o.wallId || o.parentId, width: +o.width || 0.9144, height: +o.height || 2.032, levelId: lv ? lv.id : '' };
  });
  const poly = (n) => (Array.isArray(n.polygon) ? n.polygon : null);
  return { walls, rooms, openings, slabs: all('slab').map((s) => ({ id: s.id, polygon: poly(s) })), ceilings: all('ceiling').map((c) => ({ id: c.id, polygon: poly(c), levelId: (levelOf(c) || {}).id || '' })) };
}

/* ------------------------------------------------------------------ specs → Pascal's 3D model */
const has = (r) => !!(r && (r.tag || r.hex || r.colorName || r.product));
function refFor(model, key, mats) {
  const rec = S.effective(model, key); if (!has(rec)) return null;
  const m = S.sceneMaterialFor(key, rec);
  mats[m.id] = m;
  return 'scene:' + m.id;
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** write the specs into the scene; returns how many nodes / materials changed (0 when the scene already shows them) */
export function sync3d(model) {
  model = model || specs.get();
  const st = useScene.getState(); const N = st.nodes || {};
  if (!Object.keys(N).length) return 0;
  const geo = geoNow(); const mats = {}; const patches = {};
  const patch = (id, p) => { patches[id] = Object.assign(patches[id] || {}, p); };
  /* walls: each side's own spec */
  geo.walls.forEach((w) => {
    const n = N[w.id]; const slots = Object.assign({}, n.slots || {}); let ch = false;
    ['a', 'b'].forEach((f) => {
      const ref = refFor(model, 'wall:' + w.id + ':' + f, mats);
      if (ref && slots[f] !== ref) { slots[f] = ref; ch = true; }
      if (!ref && GC.test(slots[f] || '')) { delete slots[f]; ch = true; }
    });
    if (ch) patch(w.id, { slots });
  });
  /* rooms: walls, the walls by side, floor */
  geo.rooms.forEach((r) => {
    const z = N[r.id]; const p = {};
    const wref = refFor(model, 'room:' + r.id + ':wall', mats);
    if (wref && z.wallMaterial !== wref) p.wallMaterial = wref;
    if (!wref && GC.test(z.wallMaterial || '')) p.wallMaterial = undefined;
    const keep = (Array.isArray(z.wallOverrides) ? z.wallOverrides : []).filter((o) => !GC.test(o.finish || ''));
    const mine = [];
    geo.walls.forEach((w) => ['a', 'b'].forEach((f) => {
      const x = S.wallFace(w, f, geo.rooms); if (!x.room || x.room.id !== r.id) return;
      const ref = refFor(model, 'room:' + r.id + ':wall' + x.dir, mats);
      if (ref && !keep.some((o) => o.wallId === w.id && o.face === f)) mine.push({ wallId: w.id, face: f, finish: ref });
    }));
    const ov = keep.concat(mine);
    if (!same(ov, Array.isArray(z.wallOverrides) ? z.wallOverrides : [])) p.wallOverrides = ov.length ? ov : undefined;
    const fref = refFor(model, 'room:' + r.id + ':floor', mats);
    const cur = z.floor && typeof z.floor.finish === 'string' ? z.floor.finish : '';
    if (fref && cur !== fref) p.floor = Object.assign({}, z.floor || {}, { finish: fref });
    if (!fref && GC.test(cur)) { const fl = Object.assign({}, z.floor || {}); delete fl.finish; p.floor = fl; }
    if (Object.keys(p).length) patch(r.id, p);
  });
  /* ceilings: their own spec, else the room they sit in; slabs: their own spec */
  geo.ceilings.forEach((c) => {
    const n = N[c.id]; let ref = refFor(model, 'ceiling:' + c.id, mats);
    if (!ref && c.polygon) { const ct = S.centroid(c.polygon); const r = geo.rooms.find((x) => (!c.levelId || x.levelId === c.levelId) && S.inPoly(ct, x.polygon)); if (r) ref = refFor(model, 'room:' + r.id + ':ceiling', mats); }
    const slots = Object.assign({}, n.slots || {});
    if (ref && slots.surface !== ref) { slots.surface = ref; patch(c.id, { slots }); } else if (!ref && GC.test(slots.surface || '')) { delete slots.surface; patch(c.id, { slots }); }
  });
  geo.slabs.forEach((s) => {
    const n = N[s.id]; const ref = refFor(model, 'slab:' + s.id, mats); const slots = Object.assign({}, n.slots || {});
    if (ref && slots.surface !== ref) { slots.surface = ref; patch(s.id, { slots }); } else if (!ref && GC.test(slots.surface || '')) { delete slots.surface; patch(s.id, { slots }); }
  });
  /* doors and windows */
  geo.openings.forEach((o) => {
    const n = N[o.id]; const ref = refFor(model, o.kind + ':' + o.id, mats);
    const ids = o.kind === 'door' ? ['panel', 'frame', 'casing-a', 'casing-b'] : ['frame', 'sill'];
    const slots = Object.assign({}, n.slots || {}); let ch = false;
    ids.forEach((k) => { if (ref && slots[k] !== ref) { slots[k] = ref; ch = true; } if (!ref && GC.test(slots[k] || '')) { delete slots[k]; ch = true; } });
    if (ch) patch(o.id, { slots });
  });
  /* the materials first, then the surfaces that use them */
  let n = 0;
  const have = st.materials || {};
  Object.values(mats).forEach((m) => {
    const h = have[m.id];
    if (!h) { st.addSceneMaterial(m); n++; }
    else if (h.name !== m.name || !same(h.material, m.material)) { st.updateSceneMaterial(m.id, { name: m.name, material: m.material }); n++; }
  });
  Object.keys(patches).forEach((id) => { try { st.updateNode(id, patches[id]); n++; } catch (e) { /* a node Pascal refuses keeps its finish */ } });
  return n;
}

/** what a surface shows in the 3D model now: the finish ref on the node and the colour of that scene material */
function matColor(ref) {
  const id = String(ref || '').replace(/^scene:/, ''); const m = (useScene.getState().materials || {})[id];
  return m && m.material && m.material.properties ? m.material.properties.color : null;
}
export function shownRef(key) {
  const N = nodesNow(); const [kind, id, part] = String(key).split(':'); const n = N[id]; if (!n) return null;
  if (kind === 'room') {
    if (part === 'wall') return n.wallMaterial || null;
    if (part === 'floor') return (n.floor && n.floor.finish) || null;
    if (/^wall[NSEW]$/.test(part)) { const geo = geoNow(); const ov = (n.wallOverrides || []).find((o) => { const w = geo.walls.find((x) => x.id === o.wallId); return w && S.wallFace(w, o.face, geo.rooms).dir === part.slice(4); }); return ov ? ov.finish : null; }
    if (part === 'ceiling') { const c = Object.values(N).find((x) => x && x.type === 'ceiling' && x.slots && Array.isArray(x.polygon) && S.inPoly(S.centroid(x.polygon), n.polygon)); return c ? c.slots.surface || null : null; }
    return null;
  }
  if (kind === 'wall') return (n.slots || {})[part] || null;
  if (kind === 'door' || kind === 'window') return (n.slots || {}).frame || null;
  return (n.slots || {}).surface || null;
}
export function colorNow(key) { const ref = shownRef(key); return { ref, color: ref ? matColor(ref) : null }; }
/** a room's wall on one side, as Pascal resolves it: the room's override for that face, else the room's walls, else the wall side */
export function faceColorNow(roomName, dir) {
  const geo = geoNow(); const r = geo.rooms.find((x) => x.name === roomName); if (!r) return null;
  const N = nodesNow(); const z = N[r.id]; const model = specs.get();
  for (const w of geo.walls) for (const f of ['a', 'b']) {
    const x = S.wallFace(w, f, geo.rooms); if (!x.room || x.room.id !== r.id || x.dir !== dir) continue;
    const ov = (z.wallOverrides || []).find((o) => o.wallId === w.id && o.face === f);
    const ref = (ov && ov.finish) || z.wallMaterial || ((N[w.id] || {}).slots || {})[f] || null;
    const fs = S.faceSpec(model, w, f, geo.rooms);
    return { wall: w.id, face: f, ref, color: ref ? matColor(ref) : null, tag: fs.rec ? fs.rec.tag || '' : '' };
  }
  return null;
}

/* ------------------------------------------------------------------ editing (each edit saves with the scene, then the 3D follows) */
export function editSpecs(fn) { specs.edit(fn); sync3d(); }
export function saveFinish(rec) {
  const tag = S.normTag(rec.tag) || String(rec.tag || '').trim().toUpperCase();
  if (!tag) return 'A finish needs a tag (e.g. PT-1).';
  editSpecs((m) => { m.finishes[tag] = Object.assign({}, m.finishes[tag] || {}, rec, { tag }); });
  return '';
}
export function archiveFinish(tag, on) { editSpecs((m) => { if (m.finishes[tag]) m.finishes[tag].archived = !!on; }); }
export function saveSpec(key, rec) {
  editSpecs((m) => { const r = {}; Object.keys(rec).forEach((k) => { if (String(rec[k] == null ? '' : rec[k]).trim() !== '') r[k] = rec[k]; }); if (Object.keys(r).length) m.specs[key] = r; else delete m.specs[key]; });
}

/* ------------------------------------------------------------------ the building: levels, column grid, storefront, wall types, roofs */
export function setLevelHeight(levelId, h) { if (!(h > 0.5 && h < 30)) return 'Type a floor-to-floor height, e.g. 14\'-0".'; useScene.getState().updateNode(levelId, { height: Math.round(h * 10000) / 10000 }); return ''; }
export function setElevation(i, elev) { const L = levelsNow(); if (i < 1) return 'The first level is the 0\'-0" datum.'; const h = S.heightForElevation(L, i - 1, elev); if (!h) return 'That elevation is below the level under it.'; return setLevelHeight(L[i - 1].id, h); }
export function addLevel(h) { const r = addLevelAbove(h > 0 ? h : undefined); return r && r.levelId ? '' : (r && r.error) || 'Pascal did not add the level.'; }
export function gridNow() {
  const g = all('structural-grid'); return { lines: g.map((x) => ({ id: x.id, label: x.label, start: x.start, end: x.end })), columns: all('column').length };
}
export function makeGrid(xBays, zBays, withCols, levelId) {
  const geo = geoNow(); const L = levelsNow(); const lv = levelId || (L[0] && L[0].id); if (!lv) return 'No level yet.';
  let x0 = 0, z0 = 0; if (geo.walls.length) { x0 = Math.min(...geo.walls.map((w) => Math.min(w.start[0], w.end[0]))); z0 = Math.min(...geo.walls.map((w) => Math.min(w.start[1], w.end[1]))); }
  const g = S.gridLines({ xBays, zBays, origin: [x0, z0] });
  if (g.lines.length < 2) return 'Type the bays across and down, e.g. 3 @ 30\'-0".';
  const st = useScene.getState();
  g.lines.forEach((l) => { try { st.createNode(StructuralGridNode.parse({ name: 'Grid ' + l.label, start: l.start, end: l.end, label: l.label }), lv); } catch (e) { /* skip one Pascal refuses */ } });
  if (withCols) { const lvl = L.find((x) => x.id === lv); addColumnsAt(g.cross.map((c) => c.pos), lvl ? lvl.height : DEF_LEVEL_H, lv); }
  return '';
}
export function glazing(wallId, kind) {
  const p = S.GLAZING_PRESETS[kind]; if (!p || !wallId) return 'Pick a wall.';
  const cfg = CurtainWallConfig.parse(p.curtainWall);
  useScene.getState().updateNode(wallId, { wallType: 'curtain', curtainWall: cfg });
  return '';
}
export function assemblyIds() { return WALL_ASSEMBLY_PRESETS.map((p) => p.id); }
export function wallType(wallId, presetId) {
  const p = WALL_ASSEMBLY_PRESETS.find((x) => x.id === presetId); if (!p || !wallId) return 'Pick a wall and a wall type.';
  useScene.getState().updateNode(wallId, wallAssemblyPatch(p.assembly)); return '';
}
export function roof(levelId, preset) { const p = S.ROOF_PRESETS[preset]; if (!p) return 'Pick a roof.'; const r = addRoofOn(levelId, p.roofType, p.pitchDeg); return r && r.error ? 'Pascal could not add the roof: ' + r.error : ''; }

/* ------------------------------------------------------------------ the reading review: apply all / apply one / skip / undo */
function applyOne(m, p, geo) {
  const v = p.values || {}; const src = (p.src || [])[0] || null;
  const tagSrc = src ? { file: src.file, page: src.page || null, sheet: src.sheet || '', line: String(src.line || '').slice(0, 200), conf: p.conf } : null;
  if (/^finish:/.test(p.target)) {
    const tag = p.target.slice(7); const cur = m.finishes[tag] || { tag };
    const out = Object.assign({}, cur); Object.keys(v).forEach((k) => { if (!cur[k]) out[k] = v[k]; });   /* never over what staff typed */
    out.tag = tag; if (tagSrc) out.src = tagSrc; m.finishes[tag] = out; return;
  }
  if (/^room:/.test(p.target)) {
    const id = p.target.slice(5);
    ['floor', 'base', 'ceiling', 'wallN', 'wallS', 'wallE', 'wallW'].forEach((k) => { if (v[k]) m.specs['room:' + id + ':' + k] = Object.assign({}, m.specs['room:' + id + ':' + k] || {}, { tag: v[k] }, k === 'ceiling' && v.height ? { height: v.height } : {}); });
    return;
  }
  if (/^(door|window):/.test(p.target)) { m.specs[p.target] = Object.assign({}, m.specs[p.target] || {}, v); return; }
  if (p.target === 'default:wall' && v.tag) {
    /* a 🟡 derived default: only rooms with no wall finish at all get it */
    geo.rooms.forEach((r) => { if (!['wall', 'wallN', 'wallS', 'wallE', 'wallW'].some((k) => m.specs['room:' + r.id + ':' + k])) m.specs['room:' + r.id + ':wall'] = { tag: v.tag }; });
  }
}
export function applyProposals(targets) {
  const m0 = specs.get(); const rv = m0.review; if (!rv || !rv.proposals) return 0;
  const sk = specs.ui().skipped || {}; const geo = geoNow();
  const list = rv.proposals.filter((p) => targets.includes(p.target) && !sk[p.target] && !(rv.applied || {})[p.target]);
  if (!list.length) return 0;
  specs.setUi((u) => ({ undo: (u.undo || []).concat([JSON.stringify({ finishes: m0.finishes, specs: m0.specs, applied: rv.applied || {} })]).slice(-20) }));
  editSpecs((m) => { list.forEach((p) => applyOne(m, p, geo)); m.review.applied = Object.assign({}, m.review.applied || {}); list.forEach((p) => { m.review.applied[p.target] = true; }); });
  return list.length;
}
export function applyAll() { const rv = specs.get().review; return rv && rv.proposals ? applyProposals(rv.proposals.map((p) => p.target)) : 0; }
export function skip(target, on) { specs.setUi((u) => ({ skipped: Object.assign({}, u.skipped || {}, { [target]: on !== false }) })); }
export function undo() {
  const u = specs.ui().undo || []; if (!u.length) return false;
  const last = JSON.parse(u[u.length - 1]);
  specs.setUi({ undo: u.slice(0, -1) });
  editSpecs((m) => { m.finishes = last.finishes; m.specs = last.specs; if (m.review) m.review.applied = last.applied; });
  return true;
}
