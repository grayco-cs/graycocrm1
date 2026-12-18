// patch P3DSPECS: exact design specs in the 3D model — a finish library per model (PT-1 defined once, used on many surfaces), a spec
// record on wall sides, floors, ceilings, doors, windows and each room (floor / base / walls / ceiling), the room finish / door /
// window schedules, and the quantities for the estimate (no prices, ever). Saved inside the job's scene as "gcSpecs".
// Pure: no React, no Pascal — the node test imports it. GrayCo ships NO paint-brand colour data: staff (or the plan reading,
// with its source) type the colour names, codes and hex. A hex is used for the 3D colour only when one is set.
import { FT, IN, SQFT, fmtFtIn } from './units.mjs';

export const NEUTRAL = '#d6d3d1';               // the swatch of a finish whose colour is not set
export const SHEENS = ['', 'Flat', 'Matte', 'Eggshell', 'Satin', 'Semi-gloss', 'Gloss', 'High-gloss'];
export const FINISH_FIELDS = ['tag', 'kind', 'manufacturer', 'product', 'colorName', 'colorCode', 'hex', 'sheen', 'csi', 'notes'];
export const OPENING_FIELDS = ['mark', 'size', 'type', 'material', 'frame', 'hardware'];
export const SPEC_FIELDS = FINISH_FIELDS.concat(OPENING_FIELDS, ['height']);
export const ROOM_PARTS = ['floor', 'base', 'wall', 'wallN', 'wallS', 'wallE', 'wallW', 'ceiling'];
export const PART_LABEL = { floor: 'Floor', base: 'Base', wall: 'Walls', wallN: 'North wall', wallS: 'South wall', wallE: 'East wall', wallW: 'West wall', ceiling: 'Ceiling', a: 'Side A', b: 'Side B', surface: 'Surface', door: 'Door', window: 'Window' };

/* ------------------------------------------------------------------ finish tags */
const TAG_TRADE = [
  [/^(PT|P|EP|EPX|PNT|SC|ST)$/, 'Paint', 'paint'], [/^(CPT|CP|LVT|LVP|VCT|RF|RES|SV|SHV|RT|WD|SC|CONC|EPX|ESD|RUB)$/, 'Flooring', 'floor'],
  [/^(RB|VB|WB|B)$/, 'Flooring', 'base'], [/^(CT|QT|PORC|T|TL|WT|FT|PT?CT|ST|STN)$/, 'Tile', 'tile'], [/^(ACT|AC|ACP|CLG|GYP)$/, 'Acoustic ceilings', 'ceiling'],
  [/^(WC|VWC|FRP|WP)$/, 'Wall coverings', 'wall'], [/^(SS|QZ|SSM|PL|PLAM|HPL)$/, 'Casework', 'counter'], [/^(MTL|AL|GL|SF|CW)$/, 'Glazing', 'other']];
export const TAG_RX = /\b(PT|P|EP|EPX|PNT|CPT|CP|LVT|LVP|VCT|RB|VB|RF|RES|SV|SHV|RT|CT|QT|PORC|TL|WT|FT|ACT|ACP|CLG|WC|VWC|FRP|WP|SS|QZ|SSM|PLAM|HPL|SC|CONC|ESD|STN|MTL)[- ]?(\d{1,3}[A-Z]?)\b/;
/** "pt1" / "PT 1" / "PT-1" → "PT-1"; not a finish tag → '' */
export function normTag(t) {
  const m = new RegExp('^\\s*' + TAG_RX.source.replace(/^\\b/, '').replace(/\\b$/, '') + '\\s*$', 'i').exec(String(t || '').toUpperCase());
  return m ? m[1].toUpperCase() + '-' + m[2].toUpperCase() : '';
}
export function tagPrefix(tag) { return (/^([A-Z]+)-/.exec(String(tag || '')) || [])[1] || ''; }
export function tradeOfTag(tag) { const p = tagPrefix(tag); const r = TAG_TRADE.find((x) => x[0].test(p)); return r ? r[1] : 'Finishes'; }
export function kindOfTag(tag) { const p = tagPrefix(tag); const r = TAG_TRADE.find((x) => x[0].test(p)); return r ? r[2] : 'other'; }
export function validHex(h) { const t = String(h || '').trim(); const m = /^#?([0-9a-f]{6})$/i.exec(t); return m ? '#' + m[1].toLowerCase() : ''; }
export function slug(t) { return String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'x'; }

/* ------------------------------------------------------------------ the saved model */
export function emptySpecs() { return { v: 1, finishes: {}, specs: {}, review: null, handoff: null }; }
function clean(rec, fields) {
  const out = {};
  fields.forEach((k) => { if (rec && rec[k] != null && String(rec[k]).trim() !== '') out[k] = String(rec[k]).trim().slice(0, k === 'notes' ? 600 : 160); });
  if (out.hex) { out.hex = validHex(out.hex); if (!out.hex) delete out.hex; }
  if (out.tag) { out.tag = normTag(out.tag) || out.tag.toUpperCase(); }
  if (rec && rec.src && typeof rec.src === 'object') out.src = rec.src;
  if (rec && rec.archived) out.archived = true;
  return out;
}
export function normalizeSpecs(m) {
  const e = emptySpecs();
  if (!m || typeof m !== 'object') return e;
  Object.keys(m.finishes || {}).forEach((k) => { const f = clean(m.finishes[k], FINISH_FIELDS); const tag = f.tag || normTag(k) || String(k).toUpperCase(); f.tag = tag; e.finishes[tag] = f; });
  Object.keys(m.specs || {}).forEach((k) => { if (!/^(wall|slab|ceiling|door|window|room):[A-Za-z0-9_-]+(:[A-Za-z]+)?$/.test(k)) return; const r = clean(m.specs[k], SPEC_FIELDS); if (Object.keys(r).length) e.specs[k] = r; });
  e.review = m.review && typeof m.review === 'object' ? m.review : null;
  e.handoff = m.handoff && typeof m.handoff === 'object' ? m.handoff : null;
  return e;
}
/** a surface's spec with its finish tag's library entry filled in under it (what the surface really gets) */
export function effective(model, key) {
  const own = (model && model.specs && model.specs[key]) || null;
  if (!own) return null;
  const lib = own.tag && model.finishes[own.tag] && !model.finishes[own.tag].archived ? model.finishes[own.tag] : null;
  const out = Object.assign({}, lib || {}, ...Object.keys(own).filter((k) => own[k] !== '' && own[k] != null).map((k) => ({ [k]: own[k] })));
  if (lib && !own.hex && lib.hex) out.hex = lib.hex;
  return out;
}
/** the colour a surface shows: its hex, else the neutral swatch and "color not set" */
export function colorOf(rec) { const h = validHex(rec && rec.hex); return h ? { hex: h, set: true } : { hex: NEUTRAL, set: false }; }
export function finishLabel(f) { if (!f) return ''; return [f.tag, [f.manufacturer, f.product].filter(Boolean).join(' '), [f.colorName, f.colorCode].filter(Boolean).join(' '), f.sheen].filter(Boolean).join(' · '); }
/** the Pascal scene material that carries a finish tag's colour (one per tag; untagged surfaces get one each) */
export function materialIdFor(key, rec) { return rec && rec.tag ? 'mat_gcfin_' + slug(rec.tag) : 'mat_gcspec_' + slug(key); }
export const ROUGH = { Flat: 0.95, Matte: 0.9, Eggshell: 0.75, Satin: 0.6, 'Semi-gloss': 0.4, Gloss: 0.25, 'High-gloss': 0.15 };
export function sceneMaterialFor(key, rec) {
  const c = colorOf(rec);
  return { id: materialIdFor(key, rec), name: (rec && (finishLabel(rec) || rec.colorName)) || 'Spec', material: { preset: 'custom', properties: { color: c.hex, roughness: ROUGH[rec && rec.sheen] != null ? ROUGH[rec.sheen] : 0.8, metalness: 0, opacity: 1, transparent: false, side: 'front' } } };
}
export function usedTags(model) { const t = {}; Object.values(model.specs || {}).forEach((r) => { if (r.tag) t[r.tag] = (t[r.tag] || 0) + 1; }); return t; }

/* ------------------------------------------------------------------ geometry helpers (metres, the level's plan x / z) */
export function polyArea(p) { let a = 0; for (let i = 0; i < p.length; i++) { const [x1, z1] = p[i], [x2, z2] = p[(i + 1) % p.length]; a += x1 * z2 - x2 * z1; } return Math.abs(a) / 2; }
export function polyPerim(p) { let t = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; t += Math.hypot(b[0] - a[0], b[1] - a[1]); } return t; }
export function inPoly(pt, p) { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, zi] = p[i], [xj, zj] = p[j]; if ((zi > pt[1]) !== (zj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - zi)) / (zj - zi || 1e-12) + xi) c = !c; } return c; }
export function centroid(p) { let x = 0, z = 0; p.forEach((q) => { x += q[0]; z += q[1]; }); return [x / (p.length || 1), z / (p.length || 1)]; }
/** a wall face: its length, outward normal (face a = the left of start → end), and the room it looks into */
export function wallFace(w, face, rooms) {
  const dx = w.end[0] - w.start[0], dz = w.end[1] - w.start[1], len = Math.hypot(dx, dz) || 1e-9;
  const sg = face === 'b' ? -1 : 1, n = [(-dz / len) * sg, (dx / len) * sg];
  const off = ((+w.thickness || 0.1143) / 2) + 0.08;
  const mid = [(w.start[0] + w.end[0]) / 2 + n[0] * off, (w.start[1] + w.end[1]) / 2 + n[1] * off];
  const room = (rooms || []).find((r) => (!w.levelId || !r.levelId || r.levelId === w.levelId) && inPoly(mid, r.polygon)) || null;
  /* which wall of that room this is: the face looks south (+z) → it is the room's north wall */
  const dir = Math.abs(n[1]) >= Math.abs(n[0]) ? (n[1] > 0 ? 'N' : 'S') : (n[0] > 0 ? 'W' : 'E');
  return { len, n, room, dir };
}
const has = (r) => !!(r && (r.tag || r.hex || r.colorName || r.product));
/** the spec a wall face gets: the room's wall for that side, else the room's walls, else the wall side's own (Pascal's order too) */
export function faceSpec(model, w, face, rooms) {
  const f = wallFace(w, face, rooms);
  if (f.room) {
    const d = effective(model, 'room:' + f.room.id + ':wall' + f.dir); if (has(d)) return { rec: d, from: 'room', room: f.room, dir: f.dir, f };
    const a = effective(model, 'room:' + f.room.id + ':wall'); if (has(a)) return { rec: a, from: 'room', room: f.room, dir: f.dir, f };
  }
  const own = effective(model, 'wall:' + w.id + ':' + face);
  return has(own) ? { rec: own, from: 'wall', room: f.room, dir: f.dir, f } : { rec: null, from: '', room: f.room, dir: f.dir, f };
}

/* ------------------------------------------------------------------ quantities (sq ft / ft / each — never a price) */
const r1 = (v) => Math.round(v * 10) / 10;
function finishKey(rec) { return rec.tag || ('untagged ' + [rec.colorName, rec.colorCode, rec.product].filter(Boolean).join(' ')).trim(); }
function finishDesc(rec, what) { return [finishKey(rec), [rec.manufacturer, rec.product].filter(Boolean).join(' '), [rec.colorName, rec.colorCode].filter(Boolean).join(' '), rec.sheen].filter(Boolean).join(' — ') + ' — ' + what; }
/** geo = { walls, rooms, openings, slabs, ceilings } (metres) → { lines: [{ key, desc, qty, unit, group, trade }], detail } */
export function quantities(model, geo) {
  const walls = geo.walls || [], rooms = geo.rooms || [], ops = geo.openings || [];
  const acc = {}, detail = { faces: [] };
  const add = (key, desc, qty, unit, group, trade) => { if (!(qty > 0)) return; const a = acc[key] || (acc[key] = { key, desc, qty: 0, unit, group, trade }); a.qty += qty; };
  const opArea = (wid) => ops.filter((o) => o.wallId === wid).reduce((t, o) => t + (+o.width || 0) * (+o.height || 0), 0);
  walls.forEach((w) => ['a', 'b'].forEach((face) => {
    const fs = faceSpec(model, w, face, rooms); if (!fs.rec) return;
    const wh = +w.height || 8 * FT;
    const h = fs.from === 'room' && fs.room && +fs.room.ceilingHeight > 0 ? Math.min(wh, +fs.room.ceilingHeight) : wh;
    const area = Math.max(0, fs.f.len * h - opArea(w.id));
    detail.faces.push({ wall: w.id, face, from: fs.from, room: fs.room && fs.room.id, dir: fs.dir, tag: fs.rec.tag || '', sqft: r1(area / SQFT) });
    add('wall:' + finishKey(fs.rec), finishDesc(fs.rec, 'wall area'), area / SQFT, 'SF', 'Walls', tradeOfTag(fs.rec.tag) === 'Finishes' ? 'Paint' : tradeOfTag(fs.rec.tag));
  }));
  /* a room with a wall spec but no walls drawn around it: its perimeter × its ceiling height */
  rooms.forEach((r) => {
    const rec = effective(model, 'room:' + r.id + ':wall'); if (!has(rec)) return;
    if (detail.faces.some((f) => f.room === r.id)) return;
    const area = polyPerim(r.polygon) * (+r.ceilingHeight || 8 * FT);
    add('wall:' + finishKey(rec), finishDesc(rec, 'wall area'), area / SQFT, 'SF', 'Walls', tradeOfTag(rec.tag) === 'Finishes' ? 'Paint' : tradeOfTag(rec.tag));
  });
  rooms.forEach((r) => {
    const fl = effective(model, 'room:' + r.id + ':floor'); if (has(fl)) add('floor:' + finishKey(fl), finishDesc(fl, 'floor area'), polyArea(r.polygon) / SQFT, 'SF', 'Floors', tradeOfTag(fl.tag) === 'Finishes' ? 'Flooring' : tradeOfTag(fl.tag));
    const cl = effective(model, 'room:' + r.id + ':ceiling'); if (has(cl)) add('ceiling:' + finishKey(cl), finishDesc(cl, 'ceiling area'), polyArea(r.polygon) / SQFT, 'SF', 'Ceilings', tradeOfTag(cl.tag) === 'Finishes' ? 'Acoustic ceilings' : tradeOfTag(cl.tag));
    const bs = effective(model, 'room:' + r.id + ':base');
    if (has(bs)) {
      const doorsIn = ops.filter((o) => o.kind === 'door' && walls.some((w) => w.id === o.wallId && ['a', 'b'].some((f) => { const x = wallFace(w, f, rooms); return x.room && x.room.id === r.id; })));
      const len = Math.max(0, polyPerim(r.polygon) - doorsIn.reduce((t, o) => t + (+o.width || 0), 0));
      add('base:' + finishKey(bs), finishDesc(bs, 'base'), len / FT, 'LF', 'Base', tradeOfTag(bs.tag) === 'Finishes' ? 'Flooring' : tradeOfTag(bs.tag));
    }
  });
  (geo.slabs || []).forEach((s) => { const rec = effective(model, 'slab:' + s.id); if (has(rec) && s.polygon) add('floor:' + finishKey(rec), finishDesc(rec, 'floor area'), polyArea(s.polygon) / SQFT, 'SF', 'Floors', tradeOfTag(rec.tag) === 'Finishes' ? 'Flooring' : tradeOfTag(rec.tag)); });
  (geo.ceilings || []).forEach((c) => { const rec = effective(model, 'ceiling:' + c.id); if (has(rec) && c.polygon) add('ceiling:' + finishKey(rec), finishDesc(rec, 'ceiling area'), polyArea(c.polygon) / SQFT, 'SF', 'Ceilings', tradeOfTag(rec.tag) === 'Finishes' ? 'Acoustic ceilings' : tradeOfTag(rec.tag)); });
  /* doors and windows: a count per type (from the spec; "type not set" when none) */
  ['door', 'window'].forEach((kind) => {
    const list = ops.filter((o) => o.kind === kind);
    list.forEach((o) => {
      const rec = effective(model, kind + ':' + o.id) || {};
      const sz = fmtFtIn(+o.width) + ' x ' + fmtFtIn(+o.height);
      const t = [rec.type ? 'type ' + rec.type : '', rec.material, sz].filter(Boolean).join(', ');
      add(kind + ':' + (rec.type || '') + ':' + (rec.material || '') + ':' + sz, (kind === 'door' ? 'Door' : 'Window') + ' — ' + t, 1, 'EA', kind === 'door' ? 'Doors' : 'Windows', kind === 'door' ? 'Doors & hardware' : 'Windows & doors');
    });
  });
  const lines = Object.values(acc).map((a) => Object.assign({}, a, { qty: a.unit === 'EA' ? a.qty : Math.round(a.qty) }));
  const G = ['Walls', 'Floors', 'Base', 'Ceilings', 'Doors', 'Windows'];
  lines.sort((a, b) => G.indexOf(a.group) - G.indexOf(b.group) || a.desc.localeCompare(b.desc));
  return { lines, detail };
}
/** "Send to estimate": quantities and units only — never a price */
export function handoff(model, geo, at) {
  return { at, kind: 'specs', lines: quantities(model, geo).lines.map((l) => ({ key: 'spec:' + l.key, desc: l.desc, qty: l.qty, unit: l.unit, group: l.group, trade: l.trade })) };
}

/* ------------------------------------------------------------------ schedules (built from the model) */
const val = (rec) => (rec ? rec.tag || [rec.colorName, rec.colorCode].filter(Boolean).join(' ') || rec.product || '' : '');
export function roomSchedule(model, geo) {
  const rows = (geo.rooms || []).map((r) => {
    const g = (p) => effective(model, 'room:' + r.id + ':' + p);
    const dirs = ['wallN', 'wallS', 'wallE', 'wallW'].map((p) => val(g(p)));
    const any = dirs.some(Boolean), wall = val(g('wall'));
    const cl = g('ceiling'); const ht = cl && cl.height ? cl.height : (+r.ceilingHeight > 0 ? fmtFtIn(+r.ceilingHeight) : '');
    return { id: r.id, number: r.number || '', name: r.name || '', floor: val(g('floor')), base: val(g('base')), north: any ? dirs[0] || wall : wall, south: any ? dirs[1] || wall : wall, east: any ? dirs[2] || wall : wall, west: any ? dirs[3] || wall : wall,
      ceiling: val(cl), height: ht, notes: [g('floor'), g('wall'), g('ceiling')].map((x) => x && x.notes).filter(Boolean).join('; ') };
  });
  rows.sort((a, b) => String(a.number).localeCompare(String(b.number), 'en', { numeric: true }) || a.name.localeCompare(b.name));
  return { rows, cols: [['number', 'No.'], ['name', 'Room'], ['floor', 'Floor'], ['base', 'Base'], ['north', 'North'], ['south', 'South'], ['east', 'East'], ['west', 'West'], ['ceiling', 'Ceiling'], ['height', 'Clg ht'], ['notes', 'Notes']], legend: legend(model) };
}
export function openingSchedule(model, geo, kind) {
  const rows = (geo.openings || []).filter((o) => o.kind === kind).map((o, i) => {
    const rec = effective(model, kind + ':' + o.id) || {};
    const w = (geo.walls || []).find((x) => x.id === o.wallId);
    const rm = w ? ['a', 'b'].map((f) => wallFace(w, f, geo.rooms || []).room).filter(Boolean).map((x) => [x.number, x.name].filter(Boolean).join(' ')).join(' / ') : '';
    return { id: o.id, mark: rec.mark || '', room: rm, size: rec.size || (fmtFtIn(+o.width) + ' x ' + fmtFtIn(+o.height)), type: rec.type || '', material: rec.material || '', frame: rec.frame || '', finish: val(rec), hardware: rec.hardware || '', notes: rec.notes || '', missing: !rec.mark, i };
  });
  rows.sort((a, b) => (a.mark ? 0 : 1) - (b.mark ? 0 : 1) || String(a.mark).localeCompare(String(b.mark), 'en', { numeric: true }) || a.i - b.i);
  const cols = kind === 'door' ? [['mark', 'Mark'], ['room', 'Room'], ['size', 'Size'], ['type', 'Type'], ['material', 'Material'], ['frame', 'Frame'], ['finish', 'Finish'], ['hardware', 'Hardware'], ['notes', 'Notes']]
    : [['mark', 'Mark'], ['room', 'Room'], ['size', 'Size'], ['type', 'Type'], ['material', 'Material'], ['finish', 'Finish'], ['notes', 'Notes']];
  return { rows, cols, legend: legend(model) };
}
export function legend(model) {
  const used = usedTags(model);
  return Object.values(model.finishes || {}).filter((f) => !f.archived && (used[f.tag] || true)).sort((a, b) => a.tag.localeCompare(b.tag, 'en', { numeric: true }))
    .map((f) => ({ tag: f.tag, uses: used[f.tag] || 0, manufacturer: f.manufacturer || '', product: f.product || '', color: [f.colorName, f.colorCode].filter(Boolean).join(' '), hex: f.hex || '', sheen: f.sheen || '', csi: f.csi || '', notes: f.notes || '', colorSet: !!validHex(f.hex) }));
}
export function csv(sch) {
  const q = (v) => { const t = String(v == null ? '' : v); return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
  return [sch.cols.map((c) => q(c[1])).join(',')].concat(sch.rows.map((r) => sch.cols.map((c) => q(r[c[0]])).join(','))).join('\r\n') + '\r\n';
}

/* ------------------------------------------------------------------ commercial building helpers */
/** levels (bottom up) → each one's floor-to-floor height and its elevation (the sum of the ones below) */
export function levelTable(levels) {
  let e = 0;
  return (levels || []).map((l, i) => { const h = +l.height > 0 ? +l.height : 0; const row = { id: l.id, name: l.name || ('Level ' + (i + 1)), height: h, elev: e }; e += h || 0; return row; });
}
/** the floor-to-floor height a level needs so the next level sits at a typed elevation */
export function heightForElevation(levels, i, elev) { const t = levelTable(levels); return i >= 0 && i < t.length && elev > t[i].elev ? elev - t[i].elev : null; }
/** "A".."Z", "AA".. (skips I and O like most drawing sets) */
export function letters(n) { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ'.split(''); const out = []; for (let i = 0; i < n; i++) out.push(i < A.length ? A[i] : A[Math.floor(i / A.length) - 1] + A[i % A.length]); return out; }
/** column grid: numbered lines across x (bays from the list), lettered lines across z, from an origin corner; ext = how far past */
export function gridLines(o) {
  const xb = (o.xBays || []).filter((v) => v > 0), zb = (o.zBays || []).filter((v) => v > 0);
  const x0 = (o.origin && o.origin[0]) || 0, z0 = (o.origin && o.origin[1]) || 0, ext = o.ext == null ? 1.5 : o.ext;
  const xs = [x0]; xb.forEach((b) => xs.push(xs[xs.length - 1] + b));
  const zs = [z0]; zb.forEach((b) => zs.push(zs[zs.length - 1] + b));
  const L = letters(zs.length);
  const lines = xs.map((x, i) => ({ label: String(i + 1), start: [x, zs[0] - ext], end: [x, zs[zs.length - 1] + ext], axis: 'x' }))
    .concat(zs.map((z, i) => ({ label: L[i], start: [xs[0] - ext, z], end: [xs[xs.length - 1] + ext, z], axis: 'z' })));
  const cross = []; xs.forEach((x, i) => zs.forEach((z, j) => cross.push({ label: L[j] + '/' + (i + 1), pos: [x, z] })));
  return { lines, cross, xs, zs };
}
/** a typed bay list: "30', 30', 25'-6\"" or "3 @ 30'" → metres */
export function bays(text, parse) {
  const out = [];
  String(text || '').split(/[,;]+/).map((x) => x.trim()).filter(Boolean).forEach((p) => {
    const m = /^(\d+)\s*(?:@|x|×)\s*(.+)$/i.exec(p);
    if (m) { const v = parse(m[2]); if (v > 0) for (let i = 0; i < Math.min(60, +m[1]); i++) out.push(v); }
    else { const v = parse(p); if (v > 0) out.push(v); }
  });
  return out;
}
/* storefront / curtain wall presets (Pascal's curtain-wall settings, US sizes) */
export const GLAZING_PRESETS = {
  storefront: { label: 'Storefront — 2" × 4-1/2" aluminum, 5\'-0" max bays, 10\'-0" head', height: 10 * FT,
    curtainWall: { construction: 'stick', framing: 'capped', columns: { layout: 'maximum-spacing', spacing: 5 * FT, alignment: 'center' }, rows: { layout: 'count', count: 1 }, mullionWidth: 2 * IN, transomWidth: 2 * IN, perimeterWidth: 2 * IN, glassThickness: 1 * IN, panelType: 'glass', spandrel: 'none', frameColor: '#9ca3af' } },
  curtain: { label: 'Curtain wall — 2-1/2" × 7-1/2" unitized, 5\'-0" × floor-height lites with a spandrel', height: null,
    curtainWall: { construction: 'unitized', framing: 'capped', columns: { layout: 'maximum-spacing', spacing: 5 * FT, alignment: 'center' }, rows: { layout: 'count', count: 2 }, mullionWidth: 2.5 * IN, transomWidth: 2.5 * IN, perimeterWidth: 2.5 * IN, glassThickness: 1 * IN, panelType: 'glass', spandrel: 'top', frameColor: '#4b5563' } },
};
/* commercial wall assemblies GrayCo added to Pascal's list (ids in core/src/systems/wall/wall-assembly.ts) */
export const COMMERCIAL_WALLS = [
  ['steel-stud-358-gwb', '3-5/8" steel stud, 5/8" Type X gypsum each side'],
  ['steel-stud-6-gwb', '6" steel stud, 5/8" Type X gypsum each side'],
  ['exterior-steel-stud-6-brick', 'Exterior 6" steel stud — gypsum sheathing, brick veneer'],
  ['cmu-8-bare', 'CMU 8" — bare block'],
  ['cmu-8-furred-drywall', 'CMU 8" — furring + drywall'],
  ['cmu-12-bare', 'CMU 12" — bare block'],
];
/* flat / low-slope roofs (rise over 12) */
export const ROOF_PRESETS = { flat: { label: 'Flat roof', roofType: 'flat', pitchDeg: 0 }, low14: { label: 'Low-slope ¼" per foot', roofType: 'shed', pitchDeg: (Math.atan(0.25 / 12) * 180) / Math.PI }, low12: { label: 'Low-slope ½" per foot', roofType: 'shed', pitchDeg: (Math.atan(0.5 / 12) * 180) / Math.PI } };
export { FT, IN, SQFT, fmtFtIn };
