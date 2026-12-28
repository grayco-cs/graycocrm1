// PlanBuilder takeoff: turns a drawn plan into quantities and a priced estimate.
// Pure functions (no page code) so tests can check the numbers.

import { accentArea, isTile } from './accent.js';
import { insetPoly, polyArea, polyPerimeter, centroid, pointInPoly, projectOnSeg, wallLength, wallPieces, wallHeight, openingArea, roofMeasure, ridgeAxis } from './geom.js';
import { findProduct, categoryName, DEFAULT_CATALOG } from './catalog.js';
import { structureEstimateLines, RATE_LIST, crmRateKeys } from './systems.js';
import { normCode, convertUnit } from './pricebook.js';
import { isPlaceholder } from './crm.js';
import { estimateParts, areaQuantities } from './outdoor-core.js';   // patch OUTDOOR
import { floorGuess, restack } from './model.js';   // patch NOFLOOR
export { floorGuess };

// patch PBEST: the starting products, to tell a placeholder price from one a person set (crm.js isPlaceholder)
let DEFAULTS = null;
export function defaultsMap() { if (!DEFAULTS) DEFAULTS = new Map(DEFAULT_CATALOG.map(p => [p.id, p])); return DEFAULTS; }
// No plan prices a placeholder (a starting price nobody entered is a made-up number: the line shows "price needed"
// and counts $0). Before pbfix only a plan tied to a CRM job did this; an untied plan added the starting prices into
// its total. opts.placeholders 'exclude' | 'count' overrides; settings.placeholderPrices 'count' is the person's own
// choice to see the starting prices counted (a rough figure, never sent to the Estimate Builder as prices).
export function excludesPlaceholders(project, opts = {}) {
  if (opts.placeholders) return opts.placeholders === 'exclude';
  const s = project.settings || {};
  if (s.placeholderPrices === 'count') return false;
  if (s.placeholderPrices === 'exclude') return true;
  return true;
}

const ph = o => (o && o.phase) || 'new';   // existing / new / demo

// A unit price typed for this plan (the pricing panel): installed, per the product's unit. It wins over the catalog,
// a CRM link and a price list for this plan only. Blank = not set. Never made up: only what a person typed.
export function planPrice(project, productId) {
  const v = project && project.unitPrices ? project.unitPrices[productId] : null;
  return v != null && v !== '' && isFinite(+v) && +v >= 0 ? +v : null;
}

export const GAL_COVERAGE = 350;   // SF per gallon per coat
export const COATS = 2;
export const SHEET_SF = 32;        // 4×8 drywall sheet

// Quantity in the product's unit from a base measure ('SF' area, 'LF' length or 'EA' count).
export function convert(qty, base, unit, product) {
  if (base === 'SF') {
    if (unit === 'CY') return qty * ((product && product.depth) || 3) / 12 / 27;   // area × depth (inches)
    if (unit === 'SY') return qty / 9;
    if (unit === 'SQ') return qty / 100;
    if (unit === 'GAL') return qty * COATS / GAL_COVERAGE;
    if (unit === 'SHEET') return qty / SHEET_SF;
    return qty;   // SF, or anything priced per area
  }
  return qty;
}

// Round up the way material is bought.
export function roundQty(q, unit) {
  if (!(q > 0)) return 0;
  switch (unit) {
    case 'EA': case 'SHEET': case 'GAL': return Math.ceil(q - 1e-9);
    case 'CY': return Math.ceil(q * 4 - 1e-9) / 4;     // quarter yards
    case 'SQ': return Math.ceil(q * 3 - 1e-9) / 3;      // bundles: 3 per square
    case 'LF': case 'SF': case 'SY': return Math.ceil(q * 100 - 1e-9) / 100;
    default: return Math.round(q * 100) / 100;
  }
}

// Openings that sit on a room edge (their center within reach of the edge line).
function openingsOnRoom(room, level) {
  const out = [];
  level.openings.forEach(o => {
    const w = level.walls.find(x => x.id === o.wallId);
    if (!w) return;
    const c = { x: w.a.x + (w.b.x - w.a.x) * o.t, y: w.a.y + (w.b.y - w.a.y) * o.t };
    const reach = (w.thickness || 0.5) / 2 + 0.3;
    for (let i = 0; i < room.points.length; i++) {
      const a = room.points[i], b = room.points[(i + 1) % room.points.length];
      if (projectOnSeg(c, a, b).d < reach) { out.push({ o, w }); break; }
    }
  });
  return out;
}

export function roomStats(room, level) {
  const area = polyArea(room.points), perim = polyPerimeter(room.points);
  const H = room.height > 0 ? room.height : level.height;
  const ops = openingsOnRoom(room, level);
  const opArea = ops.reduce((s, x) => s + openingArea(x.o, H), 0);
  const doorWidth = ops.filter(x => (x.o.sill || 0) < 0.25).reduce((s, x) => s + x.o.width, 0);
  return { area, perim, height: H, wallArea: Math.max(0, perim * H - opArea), openingArea: opArea, baseLF: Math.max(0, perim - doorWidth), openings: ops.length };
}

export function wallFaceArea(w, level) {
  const H = wallHeight(w, level);
  return wallPieces(w, level.openings, H).reduce((s, p) => s + (p.u1 - p.u0) * (p.z1 - p.z0), 0);
}

// The gable-end (or shed side) triangles above the plate, sided like the walls; a shed roof also has
// its tall side, a wall from the plate up to the high edge.
export function gableArea(sec) {
  if (sec.style !== 'gable' && sec.style !== 'shed') return 0;
  const x = ridgeAxis(sec) === 'x', span = x ? sec.d : sec.w, len = x ? sec.w : sec.d;
  const slope = (+sec.pitch || 0) / 12;
  return sec.style === 'gable' ? span * (span / 2 * slope) : span * (span * slope) + len * span * slope;   // two triangles (+ the tall side)
}

/* patch WALLSTOP: a floor read from a plan sheet whose walls were not read for sure (wallsure.js) gives no wall amount until a person
   says the walls are right (wallsRead.ok). A floor read before that check has no wallsRead: its amounts stay, marked. */
export const MEASURE = 'needs measuring', WALLS_OLD = 'Made before December 24. Measure the walls before you use this.';
export const wallsNotSure = L => !!(L && L.wallsRead && L.wallsRead.sure === false && !L.wallsRead.ok);
/** the roofs of a plan read from a set lie over its top floor's walls → true when that floor's walls are not sure (a roof drawn by hand stays) */
export const roofsFromWalls = P => { const L = (P.levels || [])[(P.levels || []).length - 1]; return !!L && wallsNotSure(L) && (P.roofs || []).some(r => r.fromWalls); };
/* patch WALLSTOP2: a floor read from a sheet, until a person says its walls were checked against it (wallsRead.ok: name and date). Its amounts
   are shown, marked, and go to no estimate, bid scope or customer by themselves. A floor drawn by hand is a person's own. */
export const NOT_PROVEN = 'Not proven: measure before you use this';
export const floorRead = L => !!(L && L.planSrc && (L.walls || []).length && !(L.wallsRead && L.wallsRead.ok));
/* patch TICKKEEP: "walls checked" says nothing about the doors and windows the computer read: they wait for their own check (wallsRead.ok.opens) */
export const opensRead = L => !!(L && L.planSrc && (L.openings || []).some(o => o.phase !== 'demo') && !floorRead(L) && !L.opensOk && !(L.wallsRead && L.wallsRead.ok && L.wallsRead.ok.opens));
export const waits = l => !!(l && (l.measure || l.held));
/* patch PBSIMPLE: a floor nobody has checked against its sheet: no size and no area of it goes to anybody outside (page, PDF, picture) */
export const noSizesOut = L => floorRead(L) || wallsNotSure(L);
/** the sheets nobody has checked, by name */
export const sheetsOpen = P => [...new Set((P.levels || []).filter(noSizesOut).map(L => (L.wallsRead && L.wallsRead.sheet) || (L.planSrc && L.planSrc.sheet) || L.name))];
/** "Bedroom 12'-0" x 14'-6"" → "Bedroom": a size that was read into a room's name goes out no more than the others */
export function bareName(n) {
  const e = '(?![a-wyz])', q = `(?:['’′]|(?:ft|feet|foot)${e}\\.?)`, i = `(?:["”″]|''|in\\.|inch(?:es)?${e})`, d = '\\d+(?:[.,]\\d+)?', f = '\\d+(?:[ -]\\d+/\\d+)?', no = '\u0001';   // no in front: not in the middle of a word or number (checked in out(): older iPhones cannot read a look-behind)
  const F = `${d}\\s*${q}(?:\\s*-?\\s*${f}\\s*${i})?`, D = `(?:${F}|${f}\\s*${i}|${d}\\s*m${e}|\\d+[⁰¹²³⁴-⁹]+|${d}(?:-\\d+)?)`;
  const out = (s, r) => { const free = r.startsWith(no), re = new RegExp(free ? r.slice(1) : r, 'gi'); let o = '', i = 0, m; while ((m = re.exec(s))) { if (free && m.index && /[\w.]/.test(s[m.index - 1])) { re.lastIndex = m.index + 1; continue; } o += s.slice(i, m.index) + ' '; i = m.index + m[0].length; } return o + s.slice(i); };
  const o = String(n == null ? '' : n), t = [`${no}\\d[\\d,]*(?:\\.\\d+)?\\s*(?:SF\\b|S\\.F\\.|sq\\.?\\s*(?:ft|feet|m)\\b\\.?|sqft\\b|square f(?:ee|oo)t\\b|ft²|m²|m2\\b)`, `\\barea\\s*[:=]\\s*\\d[\\d,.]*`, `\\b(?:clg|ceiling|aff)\\b\\.?\\s*(?:ht\\b\\.?)?\\s*[:=@]?\\s*${D}(?!\\w)`, `${no}${D}(?:\\s*(?:x|×|\\*|by)\\s*${D}){1,2}(?!\\w)`, `${no}\\d{2}\\s*/\\s*\\d{2}(?!\\w)`, `${no}${D}\\s*(?:clg|ceiling|ht|aff|c\\.?h)\\b\\.?`, `${no}${F}`, `${no}${f}\\s*${i}`, `${no}${d}\\s*m(?!\\w)`, `${no}\\d+[⁰¹²³⁴-⁹]+`].reduce(out, o);
  return t === o ? o : t.replace(/\b(?:clg|ht|aff|c\.?h)\b\.?/gi, ' ').replace(/[([]\s*[-,;x×/]*\s*[)\]]/gi, ' ').replace(/\s+/g, ' ').replace(/^[\s,;:@/+=–—-]+|[\s,;:@/+=(–—-]+$/g, '') || 'Room';
}
/** the plan as somebody outside may get it: a floor nobody checked without the heights that were read and without sizes in its room names. A height a person typed stays */
export function forOut(P) {
  if (!(P.levels || []).some(noSizesOut)) return P; const levels = P.levels.map(L => !noSizesOut(L) ? { ...L } : { ...L, height: /^(you entered|answer)$/.test(L.heightSrc || '') ? L.height : 9, rooms: (L.rooms || []).map(r => { const q = { ...r, name: bareName(r.name) }; delete q.height; return q; }) }), Q = { ...P, levels }; restack(Q); return Q;
}
/** an amount on paper: blank while it waits */
export const paperQty = l => waits(l) ? '' : l.qty.toLocaleString('en-US', { maximumFractionDigits: 2 });
export const wallsUnchecked = L => !!(L && L.planSrc && !L.wallsRead && (L.walls || []).length);

// opts.book: a price list ({ name, items: {CODE: {desc, unit, replace, remove, material}} }) to price from
// instead of the catalog. Lines whose product has no code in that list keep the catalog price and are flagged.
export function computeTakeoff(project, catalog, opts = {}) {
  const s = project.settings;
  const book = opts.book || null;
  const DEF = defaultsMap(), noPh = excludesPlaceholders(project, opts);
  const byRoom = s.estimateLayout === 'room';
  const lines = new Map();
  const warnings = [];
  const add = (productId, baseQty, base, source, wastePct = 0, group = '') => {
    if (!(baseQty > 0)) return;
    const p = findProduct(catalog, productId);
    if (!p) { if (productId) warnings.push(`Product "${productId}" is not in the catalog (${source}).`); return; }
    const key = productId + '|' + group + (byRoom ? '|' + source : '');
    const q = convert(baseQty, base, p.unit, p);
    const L = lines.get(key) || { key, productId, category: p.category, name: p.name + (group ? ` – ${group}` : ''), unit: p.unit, raw: 0, waste: wastePct, price: +p.price || 0, labor: +p.labor || 0, sources: [] };
    L.raw += q; if (!L.sources.includes(source)) L.sources.push(source);
    lines.set(key, L);
  };

  const summary = { levels: [], floorArea: 0, outdoorArea: 0, extWallLF: 0, intWallLF: 0, roofSquares: 0, roofArea: 0, roofs: [], openings: 0 };

  const measure = new Map();   // patch WALLSTOP: product + group → the sheets whose walls a person has to measure
  const stopped = [], noFloor = [], opKeys = new Set();
  const toMeasure = (level, id, group) => { const p = findProduct(catalog, id); if (!p) return; const k = id + '|' + group, m = measure.get(k) || { p, group, sheets: [] }; const sh = (level.wallsRead && level.wallsRead.sheet) || level.name; if (!m.sheets.includes(sh)) m.sheets.push(sh); measure.set(k, m); };
  project.levels.forEach(level => {
    const stop = wallsNotSure(level), addW = stop ? (id, q, base, src, waste, group) => { if (id && q > 0) toMeasure(level, id, group || ''); } : add;   // patch WALLSTOP: nothing from these walls, their outline or the gaps in them
    if (stop) stopped.push(level.id);
    const lv = { id: level.id, name: level.name, floorArea: 0, rooms: [], extWallLF: 0, intWallLF: 0 };
    // Rooms: floor, wall finish, ceiling, baseboard, ceiling drywall
    level.rooms.forEach(r => {
      const st = roomStats(r, level);
      lv.rooms.push({ id: r.id, name: r.name, outdoor: !!r.outdoor, phase: ph(r), ...st });
      const where = `${level.name}: ${r.name}`;
      if (ph(r) === 'existing') { if (!r.outdoor) { lv.floorArea += st.area; lv.existingArea = (lv.existingArea || 0) + st.area; } return; }
      if (ph(r) === 'demo') { if (!r.outdoor) addW('lb-demo', st.area, 'SF', where + ' (demolish)'); return; }
      if (!r.outdoor) lv.newArea = (lv.newArea || 0) + st.area;
      if (r.outdoor) {   // yard, bed, patio, drive, deck: only the surface, no walls / ceiling / trim
        // a yard drawn around the house, a patio or a bed does not cover what sits inside it
        const inside = level.rooms.filter(o => o !== r && polyArea(o.points) < st.area && pointInPoly(centroid(o.points), r.points));
        const net = Math.max(0, st.area - inside.reduce((a, o) => a + polyArea(o.points), 0));
        lv.rooms[lv.rooms.length - 1].area = net;
        lv.outdoorArea = (lv.outdoorArea || 0) + net;
        const fp = findProduct(catalog, r.floorId);
        // a border course (soldier / sailor) around the edge of a drive or patio, priced by its own SF
        const bw = +r.borderWidth || 0;
        let field = net;
        if (r.borderId && bw > 0 && !(fp && fp.pool)) {
          const bsf = Math.max(0, Math.min(st.area, st.area - polyArea(insetPoly(r.points, bw))));
          add(r.borderId, bsf, 'SF', where, s.floorWaste, 'border'); field = Math.max(0, net - bsf);
        }
        if (r.floorId) add(r.floorId, field, 'SF', where, fp && fp.pool ? 0 : s.floorWaste);
        if (r.underId) add(r.underId, net, 'SF', where, 0);
        // a pool: shell by SF of water (above), coping and waterline tile by the edge, equipment, spa
        if (fp && fp.pool) {
          add(r.copingId || 'od-pool-coping-travertine', st.perim, 'LF', where);
          add(r.poolTileId || 'od-pool-tile', st.perim, 'LF', where);
          add('od-pool-equip', 1, 'EA', where);
          if (r.od) areaQuantities(project, r, catalog).filter(z => /^ow-/.test(z.id)).forEach(z => add(z.id, z.qty, findProduct(catalog, z.id).unit, where));   // patch OUTDOOR: steps, sun shelf, spa, water feature
          if (r.spa) add('od-spa', 1, 'EA', where);
        }
        return;
      }
      lv.floorArea += st.area;
      if (floorGuess(r)) noFloor.push(r.name); else if (r.floorId) addW(r.floorId, st.area, 'SF', where, s.floorWaste);   // patch NOFLOOR
      const acc = Math.min(st.wallArea, accentArea(level, r));   // patch ROOMDESIGN: one wall in its own color
      if (r.wallFinishId) addW(r.wallFinishId, st.wallArea - acc, 'SF', where, s.wallWaste);
      if (acc > 0 && !isTile(r.accentId)) addW(r.accentId, acc, 'SF', where, s.wallWaste);
      const ceil = r.ceilingId || s.ceilingFinishId;
      if (ceil) addW(ceil, st.area, 'SF', where, s.wallWaste, r.ceilingId ? '' : 'ceilings');
      const base = r.baseboardId || s.baseboardId;
      if (r.baseboard !== false && base) addW(base, st.baseLF, 'LF', where, s.wallWaste);
      if ((r.drywallId || s.drywallId) && !r.ceilingId) addW(r.drywallId || s.drywallId, st.area, 'SF', where, s.wallWaste, 'ceilings');
    });
    // Walls: drywall faces, exterior finish
    level.walls.forEach(w => {
      const L = wallLength(w), face = wallFaceArea(w, level);
      if (ph(w) === 'existing') { if (w.exterior) lv.extWallLF += L; else lv.intWallLF += L; return; }
      if (ph(w) === 'demo') { addW('lb-demo-wall', face, 'SF', `${level.name}: walls to demolish`); return; }
      if (w.exterior) {
        lv.extWallLF += L;
        addW(w.finishOut || s.exteriorFinishId, face, 'SF', `${level.name}: exterior walls`, s.wallWaste);
        if (s.drywallId) addW(w.finishIn || s.drywallId, face, 'SF', `${level.name}: walls`, s.wallWaste, 'walls');
      } else {
        lv.intWallLF += L;
        if (s.drywallId) addW(w.finishIn || s.drywallId, face * 2, 'SF', `${level.name}: walls`, s.wallWaste, 'walls');
        // inside-wall framing priced by the wall (commercial metal studs); Studio's structure lines replace it
        if (s.framingId && !s.includeStructure) addW(s.framingId, face, 'SF', `${level.name}: walls`, 0, 'framing');
      }
    });
    const opW = opensRead(level), addO = (id, q, base, src, waste, group) => { if (opW) opKeys.add(id + '|' + (group || '')); addW(id, q, base, src, waste, group); };   // patch TICKKEEP
    level.openings.forEach(o => {
      if (ph(o) === 'existing') return;
      if (ph(o) === 'demo') { add('lb-demo-opening', 1, 'EA', `${level.name}: doors & windows to remove`); return; }
      summary.openings++;
      if (o.productId) addO(o.productId, 1, 'EA', `${level.name}: doors & windows`);
      // door casing: both faces of an inside door, the inside face of an outside one (not garage or storefront)
      if (s.casingId && o.type === 'door' && o.width < 7.5) {
        const w = level.walls.find(x => x.id === o.wallId), p = findProduct(catalog, o.productId);
        if (w && !(p && (p.category === 'commercial' || /garage/i.test(p.name)))) addO(s.casingId, (2 * (o.height || 6.67) + o.width) * (w.exterior ? 1 : 2), 'LF', `${level.name}: doors & windows`, s.wallWaste, 'casing');
      }
    });
    level.items.forEach(it => {
      if (ph(it) === 'existing') return;
      if (ph(it) === 'demo') { add('lb-demo-item', 1, 'EA', `${level.name}: items to remove`); return; }
      const p = findProduct(catalog, it.productId);
      if (!p) { warnings.push(`A placed item uses "${it.productId}", which is not in the catalog.`); return; }
      if (it.od) { if (it.od.st !== '1') estimateParts(project, it, catalog).forEach(z => add(z.id, z.qty, z.base || findProduct(catalog, z.id).unit, `${level.name}: outdoor living`)); return; }   // patch OUTDOOR: every part measured from the drawing; staging is never on an estimate
      const q = p.unit === 'LF' ? it.w : (p.unit === 'SF' ? (p.objType === 'panel' || (it.look && it.look.k === 'splash') ? it.w * it.h : it.w * it.d) : 1);
      add(it.productId, q, p.unit === 'SF' ? 'SF' : (p.unit === 'LF' ? 'LF' : 'EA'), `${level.name}: placed items`);
      if (it.look && it.look.tile && findProduct(catalog, it.look.tile)) { const sd = it.look.sides || '', tub = p.objType === 'tub', H = (tub ? 8 - it.h : it.h) || 0; add(it.look.tile, ((sd.includes('b') ? it.w : 0) + (sd.includes('f') ? it.w : 0) + (sd.includes('l') ? it.d : 0) + (sd.includes('r') ? it.d : 0)) * Math.max(0, H), 'SF', `${level.name}: placed items`); }   // patch ROOMDESIGN: the tiled walls of a shower
      if (it.run && it.look && it.look.in && findProduct(catalog, 'rd-in-' + it.look.in)) add('rd-in-' + it.look.in, 1, 'EA', `${level.name}: placed items`);   // what is inside the cabinet
      if (it.look && it.look.k === 'counter' && it.look.fall === 'yes' && /^isl/.test(it.run || '')) add(it.productId, 2 * it.d * 2.875, 'SF', `${level.name}: placed items`);   // the slab down both ends
      if (it.look && it.look.pan && p.objType === 'shower' && findProduct(catalog, it.look.pan)) add(it.look.pan, it.w * it.d, 'SF', `${level.name}: placed items`);
      if (it.look) ['fst', 'trim', 'fill'].forEach(k => { const q = it.look[k] && findProduct(catalog, 'rd-' + (k === 'fst' ? 'fau' : k) + '-' + it.look[k]); if (q) add(q.id, k === 'fst' && it.look.sinks ? Math.max(1, Math.min(4, Math.round(+it.look.sinks) || 1)) : 1, 'EA', `${level.name}: placed items`); });   // a faucet, shower trim or tub filler that was chosen by itself
    });
    summary.newArea = (summary.newArea || 0) + (lv.newArea || 0); summary.existingArea = (summary.existingArea || 0) + (lv.existingArea || 0);
    summary.floorArea += lv.floorArea; summary.outdoorArea += lv.outdoorArea || 0; summary.extWallLF += lv.extWallLF; summary.intWallLF += lv.intWallLF;
    summary.levels.push(lv);
  });

  // Roofs
  const acc = s.roofAccessories || {};
  const roofStop = roofsFromWalls(project) ? project.levels.find(wallsNotSure) : null, add0 = add;   // patch WALLSTOP: a roof laid over walls that are not sure
  project.roofs.forEach((sec, i) => {
    const add = roofStop ? (id, q, base, src, waste, group) => { if (id && q > 0) toMeasure(roofStop, id, group || 'roof'); } : add0;
    const m = roofMeasure(sec);
    const name = `Roof ${i + 1} (${sec.style}${sec.style !== 'flat' ? ' ' + sec.pitch + '/12' : ''})`;
    summary.roofs.push({ id: sec.id, name, phase: ph(sec), ...m });
    if (ph(sec) === 'existing') return;
    if (ph(sec) === 'demo') { add('lb-demo-roof', m.area, 'SF', name + ' (demolish)'); return; }
    summary.roofArea += m.area; summary.roofSquares += m.squares;
    add(sec.materialId, m.area, 'SF', name, s.roofWaste);
    const layers = sec.layers == null ? 1 : +sec.layers;   // 0 = nothing to tear off (a new roof over an addition)
    if (acc.tearoff && layers > 0) add(acc.tearoff, m.area * layers, 'SF', name);
    if (sec.style !== 'flat') {
      if (acc.ridgecap) add(acc.ridgecap, m.ridge + m.hips, 'LF', name);
      if (acc.drip) add(acc.drip, m.eaves + m.rakes, 'LF', name);
      if (acc.starter) add(acc.starter, m.eaves, 'LF', name);
      if (acc.ice) add(acc.ice, m.eaves + m.valleys, 'LF', name);
      if (acc.gutter) add(acc.gutter, m.eaves, 'LF', name);
      const g = gableArea(sec);
      if (g > 0) add(s.exteriorFinishId, g, 'SF', `${name}: gable ends`, s.wallWaste);
    } else if (sec.parapet > 0) {
      add(s.exteriorFinishId, 2 * (sec.w + sec.d) * sec.parapet, 'SF', `${name}: parapet`, s.wallWaste);
    }
  });

  // Price from the list when the product has a code in it: replace, remove, or both (R&R).
  const act = s.xmActivity || 'rr';
  const fromBook = (p, rawQty, unit) => {
    if (!book || !p || !p.xmCode) return null;
    const e = book.items[normCode(p.xmCode)];
    if (!e) return null;
    const u = e.unit || unit, c = convertUnit(rawQty, unit, u);
    if (!c.ok) warnings.push(`${normCode(p.xmCode)}: the price list sells it per ${u} but the drawing measures ${unit}; check the quantity.`);
    const qty = roundQty(c.qty, u);
    const price = act === 'replace' ? e.replace : act === 'remove' ? e.remove : e.replace + e.remove;
    const matUnit = e.material != null ? (act === 'remove' ? 0 : e.material) : 0;
    return { code: normCode(p.xmCode), name: e.desc || p.name, unit: u, qty, price, labor: 0, material: qty * price, laborTotal: 0, total: qty * price, taxBase: qty * matUnit, priced: 'list' };
  };
  // Finish each line: waste, rounding, money
  const out = [];
  for (const L of lines.values()) {
    if (L.category === 'furniture' && !L.price && !L.labor) continue;   // display-only pieces
    const withWaste = L.raw * (1 + (L.waste || 0) / 100);
    const p = findProduct(catalog, L.productId);
    const own = planPrice(project, L.productId);
    if (own != null) {   // typed for this plan: installed price, nothing else added
      const qty = roundQty(withWaste, L.unit);
      out.push({ ...L, price: own, labor: 0, ...(own > 0 ? {} : { needPrice: true }), planPrice: true, code: p && p.xmCode ? normCode(p.xmCode) : '', qty, material: qty * own, laborTotal: 0, total: qty * own, taxBase: qty * own, priced: 'plan', source: L.sources.join('; ') });
      continue;
    }
    const b = fromBook(p, withWaste, L.unit);
    const group = (L.key.split('|')[1] || '');
    if (b) { out.push({ ...L, ...b, name: b.name + (group ? ` – ${group}` : ''), source: L.sources.join('; ') }); continue; }
    const qty = roundQty(withWaste, L.unit);
    // patch PBEST: a placeholder price is flagged on the line; on a job's plan it is not priced ("price needed")
    const ph = { price: isPlaceholder(p, 'price', DEF) ? L.price : null, labor: isPlaceholder(p, 'labor', DEF) ? L.labor : null };
    if (noPh) { if (ph.price != null) L.price = 0; if (ph.labor != null) L.labor = 0; }
    const flags = ph.price != null || ph.labor != null ? { placeholder: ph } : {};
    if (!L.price && !L.labor) flags.needPrice = true;
    out.push({ ...L, ...flags, code: p && p.xmCode ? normCode(p.xmCode) : '', qty, material: qty * L.price, laborTotal: qty * L.labor, total: qty * (L.price + L.labor), taxBase: qty * L.price, priced: book ? 'own' : 'catalog', source: L.sources.join('; ') });
  }
  // patch WALLSTOP: the lines that wait for a person's measuring stay on the estimate, without an amount
  measure.forEach(m => { const src = 'The walls on ' + m.sheets.join(', ') + ' could not be read for sure';
    out.push({ key: 'measure|' + m.p.id + '|' + m.group, productId: m.p.id, category: m.p.category, name: m.p.name + (m.group ? ` – ${m.group}` : '') + ': ' + MEASURE, unit: m.p.unit, raw: 0, waste: 0, price: 0, labor: 0, sources: [src],
      source: src, code: '', qty: 0, material: 0, laborTotal: 0, total: 0, taxBase: 0, priced: 'catalog', measure: true, needPrice: true }); });
  // Hand-added lines
  (project.extraLines || []).forEach(x => {
    const p = x.productId ? findProduct(catalog, x.productId) : null;
    const qty = +x.qty || 0;
    const hasOwn = (x.price != null && x.price !== '') || (x.labor != null && x.labor !== '');
    const b = !hasOwn ? fromBook(p || (x.code ? { xmCode: x.code, name: x.name, unit: x.unit } : null), qty, p ? p.unit : (x.unit || 'EA')) : null;
    let where = x.note || 'Added by hand';
    if (x.roomId) project.levels.forEach(l => { const r = l.rooms.find(rr => rr.id === x.roomId); if (r) where = `${l.name}: ${r.name}`; });
    const base = { key: 'x|' + x.id, extraId: x.id, productId: x.productId || '', roomId: x.roomId || '', category: x.category || (p ? p.category : 'other'), raw: qty, waste: 0, source: where, sources: [where] };
    if (b) { out.push({ ...base, ...b, qty }); return; }
    let price = x.price != null && x.price !== '' ? +x.price : (p ? +p.price : 0);
    let labor = x.labor != null && x.labor !== '' ? +x.labor : (p ? +p.labor : 0);
    const ph = { price: !(x.price != null && x.price !== '') && isPlaceholder(p, 'price', DEF) ? price : null, labor: !(x.labor != null && x.labor !== '') && isPlaceholder(p, 'labor', DEF) ? labor : null };   /* patch PBEST */
    if (noPh) { if (ph.price != null) price = 0; if (ph.labor != null) labor = 0; }
    if (ph.price != null || ph.labor != null) base.placeholder = ph;
    if (!price && !labor) base.needPrice = true;
    out.push({ ...base, code: x.code ? normCode(x.code) : (p && p.xmCode ? normCode(p.xmCode) : ''), name: x.name || (p ? p.name : 'Line item'), unit: x.unit || (p ? p.unit : 'EA'), qty, price, labor, material: qty * price, laborTotal: qty * labor, total: qty * (price + labor), taxBase: qty * price, priced: !book ? 'catalog' : (x.code && hasOwn ? 'entered' : 'own') });
  });
  if (book) {
    const own = out.filter(l => l.priced === 'own').length;
    if (own) warnings.push(`${own} line${own > 1 ? 's' : ''} use your catalog price: their product has no code, or the code is not in "${book.name}". Add codes in 📦 Catalog (Xactimate code column).`);
    if (!book.hasMaterial) warnings.push(`"${book.name}" has no Material column, so sales tax is figured only on lines priced from your catalog.`);
  }
  // Structure, MEP and sitework figured from the drawing (Studio), when the job includes them
  if (s.includeStructure) {
    // patch PBEST: a Studio rate still at its starting value (not typed for the job, not linked) is a placeholder
    const typed = s.sysRates || {}, linked = new Set(crmRateKeys());
    const free = RATE_LIST.filter(([k]) => !(typed[k] != null && typed[k] !== '') && !linked.has(k));
    const nsS = project.levels.filter(wallsNotSure).map(L => L.wallsRead.sheet || L.name), wallRate = /^(sitePrep|footing|vapor|rebar|slab|slabFinish|steel|joist|deck|woodExt|woodInt|metalExt|metalInt|header|truss|floorJoist|sheathing|insulation|hvacRes|hvacCom|elecRes|elecCom|sprinkler|fcPanel|parapet)$/;   // patch WALLSTOP
    structureEstimateLines(project, catalog).forEach(l => {
      if (nsS.length && wallRate.test(l.rateKey || '')) { out.push(Object.assign(l, { name: l.name + ': ' + MEASURE, qty: 0, raw: 0, material: 0, laborTotal: 0, total: 0, taxBase: 0, price: 0, needPrice: true, measure: true, source: 'The walls on ' + nsS.join(', ') + ' could not be read for sure' })); return; }
      const hit = free.find(([, , u, v]) => u === l.unit && Math.abs(v - l.price) < 1e-9);
      if (hit) {
        l.placeholder = { price: l.price, labor: null, rate: hit[0] };
        if (noPh) { l.price = 0; l.material = 0; l.total = 0; }
      }
      if (!l.price) l.needPrice = true;
      out.push(l);
    });
  }
  const order = ['structure', 'roofing', 'siding', 'masonry', 'window', 'door', 'drywall', 'paint', 'trim', 'flooring', 'tile', 'cabinet', 'countertop', 'plumbing', 'appliance', 'electrical', 'commercial', 'outdoor', 'hardscape', 'landscape', 'furniture', 'labor', 'other'];
  out.sort((a, b) => (order.indexOf(a.category) - order.indexOf(b.category)) || a.name.localeCompare(b.name));

  // Products with no price or no labor entered yet (build-standard products, items made from plan text):
  // listed so the owner can price them in 📦 Catalog. Nothing is made up for them.
  const needs = [];
  out.forEach(l => {
    const p = l.productId ? findProduct(catalog, l.productId) : null; if (!p || l.priced === 'list') return;
    const lab = p.laborNeeded && !(+p.labor > 0), mat = (p.priceNeeded || p.fromPlans) && !(+p.price > 0);
    if ((lab || mat) && !needs.some(n => n.productId === p.id)) needs.push({ productId: p.id, name: p.name, labor: lab, price: mat, fromPlans: !!p.fromPlans });
  });
  if (needs.length) warnings.push(`⚑ Labor price needed: ${needs.length} item${needs.length > 1 ? 's' : ''} on this estimate ha${needs.length > 1 ? 've' : 's'} no ${needs.some(n => n.price) ? 'price or labor' : 'labor'} entered yet (${needs.map(n => n.name).join('; ')}). Enter them in 📦 Catalog.`);
  const heldF = project.levels.filter(floorRead); if (heldF.length) out.forEach(l => { if (!l.extraId && !l.measure && l.qty > 0) l.held = true; });   // patch WALLSTOP2
  const openF = project.levels.filter(opensRead); if (openF.length) out.forEach(l => { if (!l.extraId && !l.measure && l.qty > 0 && (l.rateKey === 'header' || opKeys.has(String(l.key || '').split('|').slice(0, 2).join('|')))) l.held = true; });   // patch TICKKEEP
  const material = out.reduce((t, l) => t + l.material, 0);
  const labor = out.reduce((t, l) => t + l.laborTotal, 0);
  const tax = out.reduce((t, l) => t + (l.taxBase || 0), 0) * (s.taxRate || 0) / 100;
  const subtotal = material + labor + tax;
  const overhead = subtotal * (s.overheadPct || 0) / 100;
  const profit = subtotal * (s.profitPct || 0) / 100;
  const totals = { material, labor, tax, subtotal, overhead, profit, grand: subtotal + overhead + profit };

  const groups = [];
  const gkey = l => byRoom ? (l.sources && l.sources[0]) || l.source || 'Other' : l.category;
  out.forEach(l => { const k = gkey(l); let g = groups.find(x => x.key === k); if (!g) { g = { key: k, category: l.category, name: byRoom ? k : categoryName(l.category), lines: [], total: 0 }; groups.push(g); } g.lines.push(l); g.total += l.total; });
  if (byRoom) groups.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  if (noFloor.length) warnings.push(`Needs info: the floor of ${[...new Set(noFloor)].join(', ')}. Nobody picked it, so it is not counted. Tap the room and pick its floor.`);   // patch NOFLOOR
  return { lines: out, groups, totals, summary, warnings, needsPrice: needs, pricedFrom: book ? book.name : 'Your catalog prices', book: !!book, byRoom, noPlaceholders: noPh, opens: openF.map(L => ({ id: L.id, name: L.name, sheet: (L.planSrc && L.planSrc.sheet) || '' })), held: heldF.map(L => ({ id: L.id, name: L.name, sheet: (L.planSrc && L.planSrc.sheet) || '' })),
    wallsNotSure: project.levels.filter(wallsNotSure).map(L => ({ id: L.id, name: L.name, sheet: L.wallsRead.sheet || '', why: L.wallsRead.why || [] })), wallsUnchecked: project.levels.filter(wallsUnchecked).map(L => ({ id: L.id, name: L.name, sheet: L.planSrc.sheet || '' })) };   /* patch WALLSTOP */
}

/** the total of the lines that may go on (patch WALLSTOP2) */
export function provenTotal(t, s) { const L = t.lines.filter(l => !waits(l)), a = k => L.reduce((x, l) => x + (l[k] || 0), 0), sub = a('material') + a('laborTotal') + a('taxBase') * (+s.taxRate || 0) / 100; return sub * (1 + ((+s.overheadPct || 0) + (+s.profitPct || 0)) / 100); }
/** the short names of the lines that wait, by trade: 'drywall, paint, base' */
export function waitNames(t) { const L = t.lines.filter(waits), by = []; L.forEach(l => { const n = String(l.category === 'trim' ? 'base and trim' : categoryName(l.category)).toLowerCase(); if (!by.includes(n)) by.push(n); }); return { n: L.length, names: by }; }

export function estimateCSV(project, t) {
  const q = v => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const rows = [['Group', 'Code', 'Item', 'Qty', 'Unit', 'Material/unit', 'Labor/unit', 'Material', 'Labor', 'Total', 'Priced from', 'Where']];
  t.groups.forEach(g => g.lines.forEach(l => rows.push([g.name, l.code || '', l.name, waits(l) ? '' : l.qty.toFixed(2), l.unit, l.price.toFixed(2), l.labor.toFixed(2), ...[l.material, l.laborTotal, l.total].map(v => l.held ? '' : v.toFixed(2)), l.priced === 'list' ? t.pricedFrom : 'Catalog', (l.held ? NOT_PROVEN + ` (read from the sheet: ${l.qty.toFixed(2)} ${l.unit}). ` : '') + l.source])));
  rows.push([]);
  const T = t.totals, st = project.settings;
  const tot = (label, v) => rows.push(['', '', label, '', '', '', '', '', '', v.toFixed(2)]);
  if (t.lines.some(l => l.held)) tot('Total without the lines not proven', provenTotal(t, st)); else {   /* patch PBSIMPLE: what waits is in no total that leaves */
  tot(t.book ? 'Line items' : 'Material', t.book ? T.material + T.labor : T.material);
  if (!t.book) tot('Labor', T.labor);
  tot(`Tax ${st.taxRate}% on material`, T.tax); tot(`Overhead ${st.overheadPct}%`, T.overhead); tot(`Profit ${st.profitPct}%`, T.profit); tot('Total', T.grand); }
  rows.push([]); rows.push(['', '', 'Prices from: ' + t.pricedFrom]);
  return rows.map(r => r.map(q).join(',')).join('\r\n');
}


// Line items laid out for keying into Xactimate (or any estimating program): room / group, code,
// description, activity, quantity, unit. Prices are included for checking against the program.
export function lineItemsCSV(project, t) {
  const q = v => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const act = { rr: 'R&R', replace: 'Replace', remove: 'Remove' }[project.settings.xmActivity || 'rr'];
  const rows = [['Room / group', 'Code', 'Description', 'Activity', 'Qty', 'Unit', 'Unit price', 'Total', 'Notes']];
  t.groups.forEach(g => g.lines.forEach(l => rows.push([g.name, l.code || '', l.name, l.code ? act : '', waits(l) ? '' : l.qty.toFixed(2), l.unit, (l.price + l.labor).toFixed(2), l.held ? '' : l.total.toFixed(2), l.held ? NOT_PROVEN + ` (read from the sheet: ${l.qty.toFixed(2)} ${l.unit})` : l.priced === 'own' ? 'Priced from catalog (no code in price list)' : (l.code ? '' : 'No code')])));
  return rows.map(r => r.map(q).join(',')).join('\r\n');
}
