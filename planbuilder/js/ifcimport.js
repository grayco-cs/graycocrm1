// IFC import (Revit, ArchiCAD, Vectorworks, Tekla …), with web-ifc (MPL-2.0, vendor/web-ifc, loaded only when needed).
// Two results from one file:
//  1. the model itself as a reference in 3D: its real geometry and colours, storey by storey (js/refmodel.js);
//  2. a PlanBuilder plan per storey so the estimate works: IfcWall / IfcWallStandardCase → walls (centerline,
//     thickness, height), IfcDoor / IfcWindow → openings on their host wall (size from OverallWidth / Height),
//     IfcSpace → rooms (name, outline, area from its quantities), IfcSlab → floor area check, IfcStair → stairs.
// Geometry comes out of web-ifc in metres, Y up, with 3D z = −IFC y; the plan uses feet with plan (x, y) = 3D (x, z).

export const FT = 3.28084;
let apiPromise = null;

/** The web-ifc API, started once (single-threaded build, no SharedArrayBuffer needed). */
export function loadWebIfc() {
  if (!apiPromise) apiPromise = (async () => {
    const W = await import('../vendor/web-ifc/web-ifc-api.js');
    const api = new W.IfcAPI();
    api.SetWasmPath(new URL('../vendor/web-ifc/', import.meta.url).href, true);
    await api.Init(undefined, true);
    return { api, W };
  })().catch(e => { apiPromise = null; throw e; });
  return apiPromise;
}

const val = v => (v && typeof v === 'object' && 'value' in v) ? v.value : v;
const ids = v => (Array.isArray(v) ? v : v ? [v] : []).map(x => (x && typeof x === 'object') ? x.value : x).filter(x => x != null);

/** Every mesh of the model, in world metres: [{ id, type, storey, positions (Float32Array xyz), indices, color: [r,g,b,a] }]. */
export function ifcMeshes(api, modelID) {
  const out = [];
  api.StreamAllMeshes(modelID, mesh => {
    const n = mesh.geometries.size();
    for (let i = 0; i < n; i++) {
      const pg = mesh.geometries.get(i), geo = api.GetGeometry(modelID, pg.geometryExpressID);
      const v = api.GetVertexArray(geo.GetVertexData(), geo.GetVertexDataSize()), idx = api.GetIndexArray(geo.GetIndexData(), geo.GetIndexDataSize());
      const M = pg.flatTransformation, pos = new Float32Array(v.length / 2);
      for (let j = 0, k = 0; j < v.length; j += 6, k += 3) {
        const x = v[j], y = v[j + 1], z = v[j + 2];
        pos[k] = M[0] * x + M[4] * y + M[8] * z + M[12]; pos[k + 1] = M[1] * x + M[5] * y + M[9] * z + M[13]; pos[k + 2] = M[2] * x + M[6] * y + M[10] * z + M[14];
      }
      out.push({ id: mesh.expressID, positions: pos, indices: new Uint32Array(idx), color: [pg.color.x, pg.color.y, pg.color.z, pg.color.w] });
      if (geo.delete) geo.delete();
    }
  });
  return out;
}
function flatMesh(api, modelID, id) {
  const fm = api.GetFlatMesh(modelID, id), pts = [], tris = [];
  for (let i = 0; i < fm.geometries.size(); i++) {
    const pg = fm.geometries.get(i), geo = api.GetGeometry(modelID, pg.geometryExpressID);
    const v = api.GetVertexArray(geo.GetVertexData(), geo.GetVertexDataSize()), idx = api.GetIndexArray(geo.GetIndexData(), geo.GetIndexDataSize()), M = pg.flatTransformation, base = pts.length;
    for (let j = 0; j < v.length; j += 6) { const x = v[j], y = v[j + 1], z = v[j + 2]; pts.push([M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14]]); }
    for (let j = 0; j < idx.length; j++) tris.push(base + idx[j]);
    if (geo.delete) geo.delete();
  }
  return { pts, tris };
}

// ---------- plan shapes from a mesh ----------
function hull(p) {
  const s = p.slice().sort((a, b) => a.x - b.x || a.y - b.y), cr = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lo = [], up = [];
  s.forEach(q => { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); });
  s.slice().reverse().forEach(q => { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); });
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
/** The smallest rectangle around plan points: its long axis is the wall's centerline. */
export function wallFromPoints(pts) {
  const H = hull(pts); if (H.length < 3) return null;
  let best = null;
  for (let i = 0; i < H.length; i++) {
    const a = H[i], b = H[(i + 1) % H.length], L = Math.hypot(b.x - a.x, b.y - a.y); if (L < 1e-6) continue;
    const u = { x: (b.x - a.x) / L, y: (b.y - a.y) / L }, n = { x: -u.y, y: u.x };
    let s0 = Infinity, s1 = -Infinity, t0 = Infinity, t1 = -Infinity;
    H.forEach(p => { const s = p.x * u.x + p.y * u.y, t = p.x * n.x + p.y * n.y; s0 = Math.min(s0, s); s1 = Math.max(s1, s); t0 = Math.min(t0, t); t1 = Math.max(t1, t); });
    const area = (s1 - s0) * (t1 - t0);
    if (!best || area < best.area - 1e-9) best = { area, u, n, s0, s1, t0, t1 };
  }
  let { u, n } = best;
  if (best.s1 - best.s0 < best.t1 - best.t0) { const k = u; u = n; n = { x: -k.x, y: -k.y }; }
  let s0 = Infinity, s1 = -Infinity, t0 = Infinity, t1 = -Infinity;
  H.forEach(p => { const s = p.x * u.x + p.y * u.y, t = p.x * n.x + p.y * n.y; s0 = Math.min(s0, s); s1 = Math.max(s1, s); t0 = Math.min(t0, t); t1 = Math.max(t1, t); });
  const tm = (t0 + t1) / 2, P = s => ({ x: u.x * s + n.x * tm, y: u.y * s + n.y * tm });
  return { a: P(s0), b: P(s1), t: t1 - t0, length: s1 - s0 };
}
/** Outline of a mesh's bottom face (plan points, feet): the edges of the lowest triangles used only once. */
function footprint(pts, tris, toPlan, top = false) {
  if (!tris.length) return null;
  let y0 = Infinity, y1 = -Infinity; pts.forEach(p => { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
  const yk = top ? y1 : y0, on = i => Math.abs(pts[i][1] - yk) < 0.01;
  const key = p => Math.round(p[0] * 500) + ',' + Math.round(p[2] * 500);
  const edges = new Map();
  for (let i = 0; i + 2 < tris.length; i += 3) {
    const t = [tris[i], tris[i + 1], tris[i + 2]];
    if (!t.every(on)) continue;
    for (let k = 0; k < 3; k++) {
      const a = key(pts[t[k]]), b = key(pts[t[(k + 1) % 3]]), e = a < b ? a + '|' + b : b + '|' + a;
      edges.set(e, (edges.get(e) || 0) + 1);
    }
  }
  const next = new Map();
  edges.forEach((c, e) => { if (c !== 1) return; const [a, b] = e.split('|'); (next.get(a) || next.set(a, []).get(a)).push(b); (next.get(b) || next.set(b, []).get(b)).push(a); });
  let best = [];
  const seen = new Set();
  next.forEach((_, start) => {
    if (seen.has(start)) return;
    const loop = [start]; seen.add(start); let prev = null, cur = start;
    for (let g = 0; g < 10000; g++) { const nb = (next.get(cur) || []).find(x => x !== prev && (!seen.has(x) || (x === start && loop.length > 2))); if (!nb || nb === start) break; seen.add(nb); loop.push(nb); prev = cur; cur = nb; }
    if (loop.length > best.length) best = loop;
  });
  if (best.length < 3) return null;
  let poly = best.map(k => { const [x, z] = k.split(',').map(Number); return toPlan(x / 500, z / 500); });
  // drop points on straight runs
  poly = poly.filter((p, i) => { const a = poly[(i + poly.length - 1) % poly.length], b = poly[(i + 1) % poly.length]; return Math.abs((p.x - a.x) * (b.y - a.y) - (p.y - a.y) * (b.x - a.x)) > 1e-4 * Math.hypot(b.x - a.x, b.y - a.y) + 1e-6; });
  return poly.length >= 3 ? poly : null;
}
const polyArea = p => Math.abs(p.reduce((s, q, i) => { const r = p[(i + 1) % p.length]; return s + q.x * r.y - r.x * q.y; }, 0) / 2);

// ---------- model-wide lookups ----------
function lengthUnitMeters(api, W, m) {
  let k = 1;
  try {
    const v0 = api.GetLineIDsWithType(m, W.IFCUNITASSIGNMENT), ua = v0.size() ? [v0.get(0)] : [];
    if (!ua.length) return 1;
    const u = api.GetLine(m, ua[0], true);
    (u.Units || []).forEach(x => {
      if (!x) return;
      const type = val(x.UnitType);
      if (type !== 'LENGTHUNIT') return;
      if (x.Prefix !== undefined || x.Name) {
        const name = String(val(x.Name) || '').toUpperCase(), pre = String(val(x.Prefix) || '').toUpperCase();
        if (/METRE|METER/.test(name)) k = { MILLI: 0.001, CENTI: 0.01, DECI: 0.1, KILO: 1000 }[pre] || 1;
        else if (/FOOT/.test(name)) k = 0.3048;
        else if (/INCH/.test(name)) k = 0.0254;
      }
      if (x.ConversionFactor) { const cf = x.ConversionFactor, v = val(cf.ValueComponent); if (/FOOT/i.test(val(x.Name) || '')) k = 0.3048; else if (/INCH/i.test(val(x.Name) || '')) k = 0.0254; else if (+v) k = +v; }
    });
  } catch (e) { /* keep metres */ }
  return k;
}
const vecIds = v => { const out = []; for (let i = 0; i < v.size(); i++) out.push(v.get(i)); return out; };

/**
 * Read an IFC file (bytes). Returns { schema, storeys: [{ id, name, elevation (ft), height (ft), walls, openings,
 * rooms, slabs, stairs }], meshes (world metres), storeyOf: Map(expressID → storey id), counts, texts }.
 * walls: [{a, b, t, height}] (ft) · openings: [{wall, c, width, height, sill, type, specText}] · rooms: [{points, area, name}]
 */
export function readIfc(api, W, bytes) {
  const m = api.OpenModel(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), { COORDINATE_TO_ORIGIN: false });
  try {
    const schema = api.GetModelSchema(m), unit = lengthUnitMeters(api, W, m);
    const line = id => { try { return api.GetLine(m, id, false); } catch (e) { return null; } };
    // spatial structure: element → storey (directly, or through what it is part of)
    const parent = new Map(), storeyOf = new Map();
    vecIds(api.GetLineIDsWithType(m, W.IFCRELAGGREGATES)).forEach(r => { const l = line(r); if (!l) return; const p = val(l.RelatingObject); ids(l.RelatedObjects).forEach(c => parent.set(c, p)); });
    const storeyIds = vecIds(api.GetLineIDsWithType(m, W.IFCBUILDINGSTOREY));
    const sset = new Set(storeyIds);
    vecIds(api.GetLineIDsWithType(m, W.IFCRELCONTAINEDINSPATIALSTRUCTURE)).forEach(r => { const l = line(r); if (!l) return; const s = val(l.RelatingStructure); ids(l.RelatedElements).forEach(e => parent.set(e, s)); });
    const findStorey = id => { let c = id; for (let g = 0; g < 12 && c != null; g++) { if (sset.has(c)) return c; c = parent.get(c); } return null; };
    // properties and quantities, materials, openings in walls
    const props = new Map(), mats = new Map();
    vecIds(api.GetLineIDsWithType(m, W.IFCRELDEFINESBYPROPERTIES)).forEach(r => {
      const l = line(r); if (!l) return; const def = line(val(l.RelatingPropertyDefinition)); if (!def) return;
      const bag = {};
      ids(def.Quantities).forEach(q => { const ql = line(q); if (!ql) return; const v = val(ql.LengthValue) ?? val(ql.AreaValue) ?? val(ql.VolumeValue) ?? val(ql.CountValue); bag[val(ql.Name)] = { v, kind: ql.LengthValue != null ? 'L' : ql.AreaValue != null ? 'A' : '' }; });
      ids(def.HasProperties).forEach(q => { const pl = line(q); if (!pl) return; const v = val(pl.NominalValue); if (v != null) bag[val(pl.Name)] = { v, kind: 'P' }; });
      ids(l.RelatedObjects).forEach(o => props.set(o, { ...(props.get(o) || {}), ...bag }));
    });
    vecIds(api.GetLineIDsWithType(m, W.IFCRELASSOCIATESMATERIAL)).forEach(r => {
      const l = line(r); if (!l) return;
      const names = [];
      const walk = (id, d = 0) => { const x = line(id); if (!x || d > 4) return; if (x.Name && x.type === W.IFCMATERIAL) names.push(val(x.Name)); ['ForLayerSet', 'Material'].forEach(k => x[k] && walk(val(x[k]), d + 1)); ['MaterialLayers', 'Materials', 'MaterialConstituents'].forEach(k => ids(x[k]).forEach(c => walk(c, d + 1))); };
      walk(val(l.RelatingMaterial));
      ids(l.RelatedObjects).forEach(o => mats.set(o, names));
    });
    const hostOf = new Map(), openingOf = new Map();
    vecIds(api.GetLineIDsWithType(m, W.IFCRELVOIDSELEMENT)).forEach(r => { const l = line(r); if (l) hostOf.set(val(l.RelatedOpeningElement), val(l.RelatingBuildingElement)); });
    vecIds(api.GetLineIDsWithType(m, W.IFCRELFILLSELEMENT)).forEach(r => { const l = line(r); if (l) openingOf.set(val(l.RelatedBuildingElement), val(l.RelatingOpeningElement)); });

    const meshes = ifcMeshes(api, m);
    const byId = new Map(); meshes.forEach(x => { x.storey = findStorey(x.id); storeyOf.set(x.id, x.storey); (byId.get(x.id) || byId.set(x.id, []).get(x.id)).push(x); });
    const toPlan = (x, z) => ({ x: x * FT, y: z * FT });
    const ptsOf = id => { const P = [], Y = []; (byId.get(id) || []).forEach(g => { for (let i = 0; i < g.positions.length; i += 3) { P.push(toPlan(g.positions[i], g.positions[i + 2])); Y.push(g.positions[i + 1] * FT); } }); return { P, Y }; };
    const q = (id, ...names) => { const b = props.get(id) || {}; for (const n of names) if (b[n] && +b[n].v > 0) return +b[n].v; return 0; };
    const typeIds = t => t ? vecIds(api.GetLineIDsWithType(m, t)) : [];

    const storeys = storeyIds.map(id => { const l = line(id); return { id, name: String(val(l && l.Name) || 'Level'), elevation: (+val(l && l.Elevation) || 0) * unit * FT, walls: [], openings: [], rooms: [], slabs: [], stairs: [], wallIds: [] }; }).sort((a, b) => a.elevation - b.elevation);
    const S = new Map(storeys.map(s => [s.id, s]));
    // walls
    [...typeIds(W.IFCWALL), ...typeIds(W.IFCWALLSTANDARDCASE), ...typeIds(W.IFCWALLELEMENTEDCASE)].forEach(id => {
      const st = S.get(findStorey(id)); if (!st) return;
      const { P, Y } = ptsOf(id); if (P.length < 4) return;
      const w = wallFromPoints(P); if (!w || w.length < 0.8) return;
      const width = q(id, 'Width'); if (width) w.t = width * unit * FT;
      w.height = Math.max(...Y) - Math.min(...Y);
      w.base = Math.min(...Y);
      st.walls.push({ a: w.a, b: w.b, t: Math.max(0.25, Math.min(2, w.t)), height: w.height, base: w.base, ifc: id });
      st.wallIds.push(id);
    });
    // doors and windows on their host wall
    const addOpening = (id, type) => {
      const st = S.get(findStorey(id)); if (!st || !st.walls.length) return;
      const l = line(id), { P, Y } = ptsOf(id); if (!P.length) return;
      const cx = P.reduce((s, p) => s + p.x, 0) / P.length, cy = P.reduce((s, p) => s + p.y, 0) / P.length;
      const host = hostOf.get(openingOf.get(id));
      let wi = st.walls.findIndex(w => w.ifc === host);
      const proj = w => { const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y), u = { x: (w.b.x - w.a.x) / L, y: (w.b.y - w.a.y) / L }; return { L, u, c: (cx - w.a.x) * u.x + (cy - w.a.y) * u.y, d: Math.abs((cx - w.a.x) * -u.y + (cy - w.a.y) * u.x) }; };
      if (wi < 0) { let bd = Infinity; st.walls.forEach((w, i) => { const p = proj(w); if (p.c > -0.5 && p.c < p.L + 0.5 && p.d < w.t / 2 + 1 && p.d < bd) { bd = p.d; wi = i; } }); }
      if (wi < 0) return;
      const w = st.walls[wi], p = proj(w);
      const along = P.map(pt => (pt.x - w.a.x) * p.u.x + (pt.y - w.a.y) * p.u.y);
      let width = (+val(l && l.OverallWidth) || 0) * unit * FT; if (!(width > 0.5)) width = Math.max(...along) - Math.min(...along);
      let height = (+val(l && l.OverallHeight) || 0) * unit * FT; if (!(height > 0.5)) height = Math.max(...Y) - Math.min(...Y);
      const sill = Math.max(0, Math.min(...Y) - (w.base ?? st.elevation));
      const pb = props.get(id) || {}, pv = re => Object.keys(pb).filter(n => re.test(n) && pb[n].kind === 'P').map(n => String(pb[n].v));
      // what it is made of: its materials, or a Core / Material / Construction property
      const specText = [...(mats.get(id) || []), ...pv(/^(core|material|construction|doormaterial|framematerial)$/i)].filter(Boolean).join(' ');
      st.openings.push({ wall: wi, c: Math.max(width / 2, Math.min(p.L - width / 2, (Math.max(...along) + Math.min(...along)) / 2)), width, height, sill, type, specText, ifc: id });
    };
    typeIds(W.IFCDOOR).forEach(id => addOpening(id, 'door'));
    typeIds(W.IFCWINDOW).forEach(id => addOpening(id, 'window'));
    // spaces → rooms (outline from their bottom face, area from their quantities)
    typeIds(W.IFCSPACE).forEach(id => {
      const st = S.get(findStorey(id)); if (!st) return;
      const l = line(id), fm = flatMesh(api, m, id), pts = footprint(fm.pts, fm.tris, toPlan); if (!pts) return;
      const a = q(id, 'NetFloorArea', 'GrossFloorArea');
      const b = props.get(id) || {}, pick = re => { const k = Object.keys(b).find(n => re.test(n) && b[n].kind === 'P'); return k ? String(b[k].v) : ''; };
      st.rooms.push({ points: pts, area: a ? a * 10.7639 : polyArea(pts), name: String(val(l && l.LongName) || val(l && l.Name) || 'Room'), number: String(val(l && l.Name) || ''), areaFromIfc: !!a, ifc: id,
        finish: { floor: pick(/floor\s*(cover|finish)/i), base: pick(/skirting|base\s*(board|finish)/i), wall: pick(/wall\s*(cover|finish)/i), ceiling: pick(/ceiling\s*(cover|finish)/i) } });
    });
    typeIds(W.IFCSLAB).forEach(id => {
      const st = S.get(findStorey(id)); if (!st) return;
      const g = byId.get(id) || []; const pts = [], tris = []; g.forEach(x => { const base = pts.length; for (let i = 0; i < x.positions.length; i += 3) pts.push([x.positions[i], x.positions[i + 1], x.positions[i + 2]]); x.indices.forEach(k => tris.push(base + k)); });
      const fp = footprint(pts, tris, toPlan, true); const l = line(id);
      st.slabs.push({ area: fp ? polyArea(fp) : 0, roof: val(l && l.PredefinedType) === 'ROOF', ifc: id });
    });
    typeIds(W.IFCSTAIR).forEach(id => {
      const st = S.get(findStorey(id)); if (!st) return;
      const { P } = ptsOf(id); if (!P.length) return;
      const xs = P.map(p => p.x), ys = P.map(p => p.y);
      st.stairs.push({ x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2, w: Math.max(...xs) - Math.min(...xs), d: Math.max(...ys) - Math.min(...ys), ifc: id });
    });
    // storey heights: up to the next storey (the last one: its tallest wall)
    storeys.forEach((s, i) => {
      const nx = storeys[i + 1];
      const tall = s.walls.reduce((h, w) => Math.max(h, w.height), 0);
      s.height = nx ? Math.max(6, nx.elevation - s.elevation - 1) : Math.max(6, tall || 9);
      if (tall && (!nx || tall < nx.elevation - s.elevation)) s.height = Math.max(6, Math.round(tall * 12) / 12);
    });
    const counts = { walls: 0, doors: 0, windows: 0, spaces: 0, slabs: 0, stairs: 0 };
    storeys.forEach(s => { counts.walls += s.walls.length; counts.doors += s.openings.filter(o => o.type === 'door').length; counts.windows += s.openings.filter(o => o.type === 'window').length; counts.spaces += s.rooms.length; counts.slabs += s.slabs.length; counts.stairs += s.stairs.length; });
    return { schema, unit, storeys: storeys.filter(s => s.walls.length || s.rooms.length || s.slabs.length), allStoreys: storeys.map(s => ({ id: s.id, name: s.name, elevation: s.elevation })), meshes, storeyOf, counts };
  } finally { api.CloseModel(m); }
}

/** The geometry only (for showing a saved IFC reference again). */
export function readIfcGeometry(api, W, bytes) {
  const r = readIfc(api, W, bytes);
  return { meshes: r.meshes, storeys: r.allStoreys };
}
