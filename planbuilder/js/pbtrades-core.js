// PBTRADES (owner 12/15: "In estimate builder make sure we can draft every single trade from a simple plan set floor plan
// drawing with even pencil"). The quantities of EVERY trade, from the drawing (drawn by hand, traced from a photo or a pencil
// sketch, or read from a plan set) and the setup answers — pure functions, no DOM (the tests run them in Node).
//
//   tradeTakeoff(P, catalog, { answers, elec, prices }) → { trades: [{ id, name, lines, measured, needs }] }
//   Each line: { desc, qty, unit, status, why, match, room }
//     status 'measured'   — a quantity measured from the drawing (or counted on it), with the setup answer it used
//            'needs-info' — PlanBuilder cannot tell (not drawn, not answered): a "Needs info" line, never a guess
//            'sub-needed' — the trade's labor: always "Sub needed" (no labor price is ever made up)
//   A product on the plan that is LINKED to a CRM line (📦 Catalog → CRM link) is priced from that line (opts.linked);
//   otherwise priceLine(line, prices) → { cost, name, from } only when the CRM's own Rate Book / Products list has a line of the SAME unit
//   whose name has every word the line asks for; otherwise null ("price needed"). Past job prices are never used.
// Owner rules kept here: no labor, prices or quantities are made up; existing work is not counted; demolition only from what is
// marked to come out.

import { polyArea, wallLength, roofMeasure, bbox, pointInPoly, fmtFtIn, parseFtIn } from './geom.js';
import { roomStats, wallFaceArea, gableArea, wallsNotSure, roofsFromWalls, floorRead, opensRead, NOT_PROVEN, floorGuess } from './takeoff.js';
import { accentArea } from './accent.js';
import { findProduct } from './catalog.js';
import { changeList, isRemodel } from './pbsetup.js';
import { estimateRows, OUT_TRADES, hasOutdoor } from './outdoor-core.js';   // patch OUTDOOR2

export const TRADE_LIST = [
  ['framing', 'Framing'], ['drywall', 'Drywall'], ['paint', 'Paint'], ['flooring', 'Flooring'], ['tile', 'Tile'], ['roofing', 'Roofing'],
  ['siding', 'Siding'], ['insulation', 'Insulation'], ['electrical', 'Electrical'], ['plumbing', 'Plumbing'], ['hvac', 'HVAC'],
  ['doors', 'Doors, windows & trim'], ['concrete', 'Concrete'], ['demo', 'Demolition'],
];
// devices counted on the plan → GElecCalc device keys
export const ELEC_DEVICES = { 'el-recep': 'recep', 'el-gfci': 'gfci', 'el-wp': 'wp', 'el-switch': 'switch1', 'el-switch3': 'switch3', 'el-switch4': 'switch4', 'el-dimmer': 'dimmer',
  'el-recessed': 'light', 'el-pendant': 'light', 'el-chandelier': 'light', 'el-light': 'light', 'el-fan': 'fan', 'el-bathfan': 'bathfan', 'el-smoke': 'smoke', 'el-co': 'co', 'el-smokeco': 'smokeco' };
export const ELEC_APPL = { 'ap-range': 'range', 'ap-dw': 'dishwasher', 'ap-micro': 'microwave', 'ap-fridge': 'fridge', 'ap-wd': 'dryer', 'pl-wh': 'waterHeater', 'ap-hvac': 'hvac', 'hv-air-handler': 'airHandler' };

const r1 = v => Math.round((+v || 0) * 10) / 10;
const s = v => String(v == null ? '' : v).trim();
const isNew = o => (o && o.phase) !== 'existing' && (o && o.phase) !== 'demo';
const indoor = r => r && !r.outdoor;
const STOP = new Set(['and', 'the', 'with', 'for', 'per', 'of', 'in', 'to', 'mid', 'grade', 'new', 'w/', 'coats', 'coat', 'pick', 'color', 'display', 'only', 'installed', 'install', 'labor']);

/** The significant words of a product name, as the words a price line must have (no sizes, no stop words). */
export function nameMatch(name) {
  const w = s(name).toLowerCase().replace(/[–—(),]/g, ' ').split(/\s+/).filter(x => x.length > 2 && !STOP.has(x) && !/\d/.test(x) && /^[a-z/-]+$/.test(x));
  return w.slice(0, 4).map(x => new RegExp('(^|[^a-z])' + x.replace(/[/-]/g, '.') + '([^a-z]|$)'));
}
/** The sizes in a name (8×8, 16×7, 36″) as words a price line must have too: a 6×6 price is not an 8×8 price. */
export function sizeMatch(name) { return (s(name).match(/\d+(?:\/\d+)?(?:\s*[×x]\s*\d+(?:\/\d+)?)?/g) || []).map(z => new RegExp('(^|[^0-9])' + z.replace(/\s*[×x]\s*/, '\\s*[×x]\\s*') + '([^0-9]|$)', 'i')); }
const U = u => { const x = s(u).toLowerCase().replace(/^per\s+/, '').replace(/\.$/, ''); return ({ sf: 'SF', 'sq ft': 'SF', sqft: 'SF', lf: 'LF', 'lin ft': 'LF', ft: 'LF', sq: 'SQ', square: 'SQ', squares: 'SQ', ea: 'EA', each: 'EA', unit: 'EA', pc: 'EA', piece: 'EA', fixture: 'EA', job: 'LS', ls: 'LS', 'lump sum': 'LS', sy: 'SY', cy: 'CY', yard: 'CY', gal: 'GAL', gallon: 'GAL', sheet: 'SHEET' })[x] || x.toUpperCase(); };

/** A price for a line, only from the CRM's own Rate Book / Products list, same unit, every asked word in the name. → { cost, name, from } | null */
export function priceLine(line, prices) {
  if (!line || line.status !== 'measured' || !Array.isArray(line.match) || !line.match.length) return null;
  const want = U(line.unit);
  const hit = (prices || []).filter(p => p && (p.from === 'Rate Book' || p.from === 'Products') && (p.kind || 'material') === 'material' && +p.cost > 0 && U(p.unitText || p.unit) === want)
    .filter(p => { const n = s(p.name).toLowerCase(); return line.match.every(rx => rx.test(n)); });
  if (!hit.length) return null;
  hit.sort((a, b) => (a.from === 'Rate Book' ? 0 : 1) - (b.from === 'Rate Book' ? 0 : 1) || (+a.cost) - (+b.cost));
  return { cost: +hit[0].cost, name: s(hit[0].name), from: hit[0].from, others: hit.length - 1 };
}

/** The wall height of a level, only when someone (or the plans) answered it. → ft | null */
export function heightOf(L, answers) {
  const a = answers && answers['wallHeight_' + L.id];
  const h = a && a.value !== 'unknown' ? parseFtIn(String(a.value)) : 0;
  return h > 3 && h < 60 ? h : null;
}

export function tradeTakeoff(P, catalog, opts = {}) {
  const A = opts.answers || {};
  const OD = hasOutdoor(P) ? estimateRows(P, catalog) : null, LIST = OD ? TRADE_LIST.concat(OUT_TRADES.filter(([id]) => OD.rows.some(r => r.trade === id))) : TRADE_LIST;   // patch OUTDOOR2: an outdoor design adds its own sections
  const T = {}; LIST.forEach(([id, name]) => { T[id] = { id, name, lines: [] }; });
  /* patch WALLSTOP: no amount from walls that were not read for sure — the line stays, "needs measuring" */
  const nsW = (P.levels || []).filter(wallsNotSure).map(L => L.wallsRead.sheet || L.name), fromWalls = /wall length|room perimeters|room wall area|outside wall|room (floor )?areas|gable triangles|per new door|around each opening|sizes from the drawing|inside doors counted|marked to come out · length/i, roofW = roofsFromWalls(P);
  const m = (t, desc, qty, unit, why, match, room, pid) => { if (!(qty > 0)) return; if ((nsW.length && fromWalls.test(why || '')) || (roofW && /roof (area from the )?(roof )?drawn/i.test(why || ''))) return need(t, desc, 'Needs measuring: the walls on ' + nsW.join(', ') + ' could not be read for sure'); T[t].lines.push({ desc, qty: unit === 'EA' ? Math.round(qty) : r1(qty), unit, status: 'measured', why: why || 'measured from the drawing', match: match || null, room: room || '', pid: pid || '' }); };
  const need = (t, desc, why) => { if (!T[t].lines.some(l => l.status === 'needs-info' && l.desc === desc)) T[t].lines.push({ desc, qty: 0, unit: '', status: 'needs-info', why: why || 'not on the drawing or the setup answers' }); };
  const prod = id => findProduct(catalog, id);
  const pname = id => { const p = prod(id); return p ? p.name : ''; };
  const levels = P.levels || [];
  const remodel = isRemodel(P);
  const ansv = k => A[k] && A[k].value !== 'unknown' ? A[k].value : null;
  const ceiling = ansv('ceiling');

  // ---- per level: heights, walls, rooms ----
  const H = {}; levels.forEach(L => { H[L.id] = heightOf(L, A); });
  const anyWalls = levels.some(L => (L.walls || []).some(isNew));
  levels.forEach(L => {
    if ((L.walls || []).some(isNew) && H[L.id] == null) {
      ['framing', 'drywall', 'paint', 'siding', 'insulation'].forEach(t => need(t, `Wall height — ${L.name}`, 'not on the plans and not answered: wall SF is not figured without it (❓ Setup questions)'));
    }
  });
  const newRooms = []; levels.forEach((L, li) => (L.rooms || []).filter(r => indoor(r) && isNew(r)).forEach(r => newRooms.push({ r, L, li })));
  const statsOf = (r, L) => roomStats(r, { ...L, height: H[L.id] || L.height || 0 });

  // ---- FRAMING ----
  levels.forEach(L => {
    const ext = (L.walls || []).filter(w => isNew(w) && w.exterior), int = (L.walls || []).filter(w => isNew(w) && !w.exterior);
    const lf = ws => ws.reduce((a, w) => a + wallLength(w), 0), tag = levels.length > 1 ? ' — ' + L.name : '';
    m('framing', 'Exterior walls' + tag, lf(ext), 'LF', 'wall lengths measured from the drawing');
    m('framing', 'Interior walls' + tag, lf(int), 'LF', 'wall lengths measured from the drawing');
    if (H[L.id] != null) {
      m('framing', 'Exterior wall area' + tag + ' (' + fmtFtIn(H[L.id]) + ' walls)', lf(ext) * H[L.id], 'SF', 'wall length × the wall height answered');
      m('framing', 'Interior wall area' + tag + ' (' + fmtFtIn(H[L.id]) + ' walls)', lf(int) * H[L.id], 'SF', 'wall length × the wall height answered');
    }
    const ops = (L.openings || []).filter(isNew), by = {};
    ops.forEach(o => { const k = fmtFtIn(o.width || 0); by[k] = (by[k] || 0) + 1; });
    Object.keys(by).forEach(k => m('framing', `Headers over ${k} openings` + tag, by[k], 'EA', 'one header per new door / window, its width from the drawing'));
  });
  levels.forEach((L, li) => { if (li > 0) { const a = (L.rooms || []).filter(r => indoor(r) && isNew(r)).reduce((x, r) => x + polyArea(r.points), 0); m('framing', 'Floor framing — ' + L.name, a, 'SF', 'room areas of the level, measured'); } });
  (P.roofs || []).filter(isNew).forEach((sec, i) => { const x = roofMeasure(sec); m('framing', `Roof framing — ${sec.style} ${x.pitch}/12${(P.roofs.length > 1) ? ' #' + (i + 1) : ''} (plan area)`, x.planArea, 'SF', 'roof drawn on the plan (with its overhang)'); });
  if (anyWalls) need('framing', 'Stud size and spacing', 'not on the drawing — the framer / the plans say');

  // ---- DRYWALL + PAINT ----
  let wallSF = 0, ceilSF = 0, baseLF = 0; const paintBy = {};
  newRooms.forEach(({ r, L }) => {
    const st = statsOf(r, L);
    baseLF += r.baseboard === false ? 0 : st.baseLF;
    if (H[L.id] != null || r.height > 0) {
      wallSF += st.wallArea;
      const acc = Math.min(st.wallArea, accentArea({ ...L, height: H[L.id] || L.height }, r));   // patch ROOMDESIGN: one wall in its own color
      const pn = pname(r.wallFinishId) || 'Interior paint (color not picked)';
      (paintBy[pn] = paintBy[pn] || { sf: 0, rooms: [], id: r.wallFinishId }).sf += st.wallArea - acc; paintBy[pn].rooms.push(r.name);
      if (acc > 0) { const an = pname(r.accentId) || 'Interior paint (color not picked)'; (paintBy[an] = paintBy[an] || { sf: 0, rooms: [], id: r.accentId }).sf += acc; if (!paintBy[an].rooms.includes(r.name)) paintBy[an].rooms.push(r.name); }
    }
    ceilSF += st.area;
  });
  m('drywall', 'Walls (less openings)', wallSF, 'SF', 'room perimeters × wall height − doors and windows', [/drywall|gypsum|sheetrock/]);
  if (ceiling === 'drywall') m('drywall', 'Ceilings', ceilSF, 'SF', 'room areas measured · ceiling type answered: drywall', [/drywall|gypsum|sheetrock/]);
  else if (ceiling === 'act') m('drywall', 'ACT grid ceiling', ceilSF, 'SF', 'room areas measured · ceiling type answered: ACT', [/act|acoustic|ceiling tile/]);
  else if (!ceiling && newRooms.length) { need('drywall', 'Ceiling type', 'not on the plans and not answered (❓ Setup questions)'); need('paint', 'Ceiling type', 'paint the ceilings? not answered (❓ Setup questions)'); }
  Object.keys(paintBy).forEach(n => m('paint', `Walls — ${n} (${paintBy[n].rooms.slice(0, 4).join(', ')}${paintBy[n].rooms.length > 4 ? '…' : ''})`, paintBy[n].sf, 'SF', 'room wall area less openings; the color is the one on the plan', nameMatch(n).length ? nameMatch(n) : [/paint/], '', paintBy[n].id));
  if (ceiling === 'drywall') m('paint', 'Ceilings', ceilSF, 'SF', 'room areas · drywall ceilings answered', [/ceiling/, /paint/]);
  const intDoors = []; levels.forEach(L => (L.openings || []).filter(o => isNew(o) && o.type !== 'window').forEach(o => { const w = (L.walls || []).find(x => x.id === o.wallId); intDoors.push({ o, ext: !!(w && w.exterior) }); }));
  m('paint', 'Doors (paint)', intDoors.filter(d => !d.ext && !/cased|opening/i.test(pname(d.o.productId))).length, 'EA', 'new inside doors counted on the plan');
  m('paint', 'Base trim (paint)', baseLF, 'LF', 'room perimeters less door widths');

  // ---- FLOORING + TILE ----
  const flAns = ansv('flooring');
  const flBy = {}, tileBy = {};
  newRooms.forEach(({ r }) => {
    const p = floorGuess(r) ? null : prod(r.floorId), a = polyArea(r.points);   /* patch NOFLOOR: our usual floor in the picture is not a picked one */
    if (p && /tile|porcelain|ceramic/i.test(p.name)) { (tileBy[p.name] = tileBy[p.name] || { sf: 0, rooms: [], id: p.id }).sf += a; tileBy[p.name].rooms.push(r.name); return; }
    if (p) { (flBy[p.name] = flBy[p.name] || { sf: 0, rooms: [], id: p.id }).sf += a; flBy[p.name].rooms.push(r.name); return; }
    if (flAns === 'existing') return;
    if (flAns === 'tile') { (tileBy['Floor tile'] = tileBy['Floor tile'] || { sf: 0, rooms: [] }).sf += a; tileBy['Floor tile'].rooms.push(r.name); return; }
    if (flAns) { const k = { lvp: 'LVP', carpet: 'Carpet', wood: 'Hardwood', vct: 'VCT / LVT', concrete: 'Sealed concrete' }[flAns] || flAns; (flBy[k] = flBy[k] || { sf: 0, rooms: [] }).sf += a; flBy[k].rooms.push(r.name); return; }
    need('flooring', `Floor for ${r.name}`, 'nobody picked a floor and the flooring question is not answered');
  });
  Object.keys(flBy).forEach(n => m('flooring', `${n} (${flBy[n].rooms.slice(0, 4).join(', ')}${flBy[n].rooms.length > 4 ? '…' : ''})`, flBy[n].sf, 'SF', 'room floor areas measured · no waste added', nameMatch(n), '', flBy[n].id));
  Object.keys(tileBy).forEach(n => m('tile', `Floor — ${n} (${tileBy[n].rooms.join(', ')})`, tileBy[n].sf, 'SF', 'room floor areas measured · no waste added', nameMatch(n), '', tileBy[n].id));
  if (Object.keys(flBy).length || Object.keys(tileBy).length) need('flooring', 'Waste / pattern allowance', 'not added — set it in the Estimate Builder');

  // ---- items on the plan ----
  const items = []; levels.forEach(L => (L.items || []).filter(it => isNew(it) && !it.od).forEach(it => { const p = prod(it.productId); if (p) items.push({ it, p, L }); }));
  const count = (t, list, why) => { const by = {}, ids = {}; list.forEach(x => { by[x.p.name] = (by[x.p.name] || 0) + 1; ids[x.p.name] = x.p.id; }); Object.keys(by).forEach(n => m(t, n, by[n], 'EA', why || 'counted on the plan', nameMatch(n), '', ids[n])); };
  const wet = items.filter(x => /shower|tub/i.test(x.p.id + ' ' + x.p.name) && x.p.category === 'plumbing');
  if (wet.length) need('tile', `Shower / tub wall tile area (${wet.length} placed)`, 'the tile height is not on the plan — type it in the Estimate Builder');

  // ---- ROOFING ----
  const roofAns = ansv('roof');
  const roofs = (P.roofs || []).filter(isNew);
  roofs.forEach((sec, i) => {
    const x = roofMeasure(sec), tag = roofs.length > 1 ? ' #' + (i + 1) : '', mat = pname(sec.materialId) || 'Roofing';
    m('roofing', `${mat}${tag} — ${sec.style}, ${x.pitch}/12`, x.area / 100, 'SQ', 'roof area from the roof drawn (overhang included) · no waste added', nameMatch(mat), '', sec.materialId);
    m('roofing', 'Eaves' + tag, x.eaves, 'LF', 'measured from the roof drawn', [/drip/]);
    m('roofing', 'Rakes' + tag, x.rakes, 'LF', 'measured from the roof drawn', [/drip|rake/]);
    m('roofing', 'Ridge' + tag, x.ridge, 'LF', 'measured from the roof drawn', [/ridge/]);
    m('roofing', 'Hips' + tag, x.hips, 'LF', 'measured from the roof drawn', [/hip|ridge/]);
    m('roofing', 'Valleys' + tag, x.valleys, 'LF', 'measured from the roof drawn', [/valley/]);
  });
  if (!roofs.length && roofAns !== 'none' && anyWalls && !remodel) need('roofing', 'Roof', 'no roof drawn — draw it (F) or answer the roof question');
  if (roofs.length) need('roofing', 'Underlayment, starter, flashing allowances', 'not figured from the drawing — add them in the Estimate Builder');

  // ---- SIDING + INSULATION ----
  let extSF = 0, sidName = pname(P.settings && P.settings.exteriorFinishId);
  levels.forEach(L => { if (H[L.id] == null) return; (L.walls || []).filter(w => isNew(w) && w.exterior).forEach(w => { extSF += wallFaceArea(w, { ...L, height: H[L.id] }); if (w.finishOut && pname(w.finishOut)) sidName = pname(w.finishOut); }); });
  const gab = roofs.reduce((a, sec) => a + gableArea(sec), 0);
  m('siding', `${sidName || 'Siding'} — outside walls (less openings)`, extSF, 'SF', 'outside wall faces × the wall height answered − doors and windows · no waste added', nameMatch(sidName || 'siding'));
  m('siding', 'Gable ends', gab, 'SF', 'the gable triangles of the roof drawn', nameMatch(sidName || 'siding'));
  if (!sidName && extSF > 0) need('siding', 'Siding product', 'not picked on the plan');
  m('insulation', 'Outside walls', extSF, 'SF', 'outside wall area less openings', [/insulation|batt/, /wall|r-?1[35]|r-?2[01]/]);
  const top = levels[levels.length - 1];
  if (top && roofs.length) m('insulation', 'Attic / ceiling under the roof', (top.rooms || []).filter(r => indoor(r) && isNew(r)).reduce((a, r) => a + polyArea(r.points), 0), 'SF', 'room areas of the top level', [/insulation|blown|batt/, /attic|ceiling|r-?3[08]|r-?49/]);
  if (extSF > 0) need('insulation', 'R-values (walls / attic)', 'from the plans or the local energy code — not assumed');

  // ---- DOORS, WINDOWS & TRIM ----
  const opBy = {};
  levels.forEach(L => (L.openings || []).filter(isNew).forEach(o => { const p = prod(o.productId); const k = (p ? p.name : (o.type === 'window' ? 'Window' : 'Door')) + ` (${fmtFtIn(o.width || 0)} × ${fmtFtIn(o.height || 0)})`; (opBy[k] = opBy[k] || { n: 0, name: p ? p.name : (o.type === 'window' ? 'window' : 'door'), id: p ? p.id : '' }).n++; }));
  Object.keys(opBy).forEach(k => m('doors', k, opBy[k].n, 'EA', 'counted on the plan, sizes from the drawing', nameMatch(opBy[k].name).concat(/^dr-(gar|ext|pat)-/.test(opBy[k].id) ? sizeMatch(opBy[k].name) : []), '', opBy[k].id));   // patch OUTDOOR2: a door price only for that size
  let casing = 0; levels.forEach(L => (L.openings || []).filter(isNew).forEach(o => { const w = (L.walls || []).find(x => x.id === o.wallId), ext = !!(w && w.exterior), h = +o.height || 0, wd = +o.width || 0; casing += o.type === 'window' ? 2 * (h + wd) : (2 * h + wd) * (ext ? 1 : 2); }));
  m('doors', 'Door & window casing', casing, 'LF', 'around each opening from its size (inside doors both faces)', [/casing/]);
  m('doors', 'Baseboard', baseLF, 'LF', 'room perimeters less door widths', [/base/]);

  // ---- CONCRETE ----
  const L0 = levels[0];
  if (L0 && !remodel) {
    const foot = (L0.rooms || []).filter(r => indoor(r) && isNew(r)).reduce((a, r) => a + polyArea(r.points), 0);
    const per = (L0.walls || []).filter(w => isNew(w) && w.exterior).reduce((a, w) => a + wallLength(w), 0);
    // the foundation type, when answered (❓ Setup questions), names the lines; sizes and thicknesses are never assumed
    const fnd = ansv('foundation'), fw = 'room areas of the first level, measured · foundation answered: ';
    if (fnd === 'slab') {
      m('concrete', 'Slab on grade', foot, 'SF', fw + 'slab on grade', [/slab|concrete/]);
      m('concrete', 'Slab edge / perimeter footing (outside walls)', per, 'LF', 'outside wall lengths of the first level · slab on grade', [/footing|concrete/]);
      m('concrete', 'Vapor barrier under the slab', foot, 'SF', fw + 'slab on grade', [/vapor|poly/]);
      if (foot > 0) need('concrete', 'Slab thickness and footing size', 'not on the drawing — from the plans or the engineer');
    } else if (fnd === 'crawlspace') {
      m('concrete', 'Crawl space footing / stem wall (outside walls)', per, 'LF', 'outside wall lengths of the first level · crawl space', [/footing|stem|block|concrete/]);
      m('concrete', 'Crawl space vapor barrier', foot, 'SF', fw + 'crawl space', [/vapor|poly/]);
      m('framing', 'Floor framing — first floor over the crawl space', foot, 'SF', fw + 'crawl space', [/joist|floor|subfloor/]);
      if (foot > 0) need('concrete', 'Footing size and stem wall height', 'not on the drawing — from the plans or the engineer');
    } else if (fnd === 'basement') {
      m('concrete', 'Basement slab', foot, 'SF', fw + 'basement', [/slab|concrete/]);
      m('concrete', 'Basement walls / footing (outside walls)', per, 'LF', 'outside wall lengths of the first level · basement', [/foundation wall|basement|concrete/]);
      m('framing', 'Floor framing — first floor over the basement', foot, 'SF', fw + 'basement', [/joist|floor|subfloor/]);
      if (foot > 0) need('concrete', 'Basement wall height, slab thickness and footing size', 'not on the drawing — from the plans or the engineer');
    } else if (fnd === 'piers') {
      m('concrete', 'Pier & beam area', foot, 'SF', fw + 'piers', [/pier|concrete/]);
      m('framing', 'Floor framing — first floor on piers', foot, 'SF', fw + 'piers', [/joist|floor|subfloor/]);
      if (foot > 0) need('concrete', 'Pier count, size and spacing', 'not on the drawing — from the plans or the engineer');
    } else {
      m('concrete', 'Ground floor area (slab / foundation)', foot, 'SF', 'room areas of the first level, measured');
      m('concrete', 'Footing length (outside walls)', per, 'LF', 'outside wall lengths of the first level');
      if (foot > 0) need('concrete', 'Foundation type and slab / footing thickness', 'not on the drawing and not answered — slab, crawl space, basement or piers? (❓ Setup questions)');
    }
  }
  levels.forEach(L => (L.rooms || []).filter(r => r.outdoor && !r.od && isNew(r)).forEach(r => { const p = prod(r.floorId); if (p && /concrete/i.test(p.name)) m('concrete', `${r.name || 'Outside area'} — ${p.name}`, polyArea(r.points), 'SF', 'area drawn on the plan', nameMatch(p.name)); }));

  // ---- ELECTRICAL (GElecCalc, devices counted on the plan) ----
  const elecItems = items.filter(x => ELEC_DEVICES[x.p.id] || x.p.category === 'electrical'), appl = items.filter(x => ELEC_APPL[x.p.id]);
  T.electrical.elec = null;
  const amps = +ansv('serviceAmps') > 0 ? +ansv('serviceAmps') : 0;
  const ampsLine = () => { if (amps) m('electrical', `Electrical service — ${amps} A`, 1, 'EA', 'service size answered (❓ Setup questions) · a load calculation is not done here', [/service|panel/, new RegExp('(^|[^0-9])' + amps + '([^0-9]|$)')]); else need('electrical', 'Service size (A)', 'not on the drawing and not answered (❓ Setup questions)'); };
  if (!elecItems.length && !appl.length) { need('electrical', 'Electrical devices', 'none placed on the plan — place receptacles, switches and lights (📦 Electrical) to count them'); ampsLine(); }
  else if (!opts.elec || typeof opts.elec.compute !== 'function') { need('electrical', 'Electrical calculator', 'the electrical calculator is not loaded on this page'); ampsLine(); }
  else {
    const input = elecInput(P, catalog, A, items, newRooms, H);
    const prices = (opts.prices || []).filter(p => (p.from === 'Rate Book' || p.from === 'Products') && (p.kind || 'material') === 'material' && +p.cost > 0).map(p => ({ name: p.name, cost: +p.cost, unit: p.unitText || p.unit, src: p.from }));
    let out = null; try { out = opts.elec.compute(input, { prices }); } catch (e) { out = null; }
    if (!out) need('electrical', 'Electrical takeoff', 'the electrical calculator could not run on this plan');
    else {
      T.electrical.elec = { circuits: out.circuits.length, input };
      out.lines.forEach(l => {
        if (l.status === 'needs-info' || l.status === 'check' || l.status === 'selection') { need('electrical', (l.status === 'check' ? 'Check: ' : l.status === 'selection' ? 'Owner selection: ' : '') + l.item, l.rule); return; }
        if (l.status === 'sub-needed') return;
        if (!(l.qty > 0)) return;
        const line = { desc: l.item, qty: l.qty, unit: s(l.unit).toUpperCase() === 'EA' ? 'EA' : s(l.unit), status: 'measured', why: 'electrical calculator: ' + s(l.rule).slice(0, 220), match: null, room: '' };
        if (l.price && l.price.total > 0) line.price = { cost: Math.round(l.price.total / l.qty * 10000) / 10000, name: l.price.name, from: l.price.src, per: l.price.per };
        if (l.status === 'price-needed') line.why = l.rule;
        T.electrical.lines.push(line);
      });
    }
  }

  // ---- PLUMBING ----
  const fixtures = items.filter(x => x.p.category === 'plumbing' || /vanity|ada toilet|lav|sink/i.test(x.p.id + ' ' + x.p.name) && x.p.category !== 'electrical');
  count('plumbing', fixtures, 'fixtures counted on the plan');
  const hookups = items.filter(x => /^ap-(dw|wd|fridge)$/.test(x.p.id));
  hookups.forEach(x => m('plumbing', `Hook-up — ${x.p.name}`, 1, 'EA', 'appliance placed on the plan'));
  if (fixtures.length) { m('plumbing', 'Fixture rough-ins', fixtures.length, 'EA', 'one per fixture placed'); need('plumbing', 'Water / drain / vent pipe runs', 'not drawn — the plumber figures them'); }
  else need('plumbing', 'Plumbing fixtures', 'none placed on the plan');

  // ---- HVAC ----
  const cond = newRooms.filter(({ r }) => !/garage|porch|patio|deck/i.test(r.name)).reduce((a, { r }) => a + polyArea(r.points), 0);
  m('hvac', 'Conditioned area', cond, 'SF', 'room areas (not garage / porch), measured');
  count('hvac', items.filter(x => /hvac|furnace|condens|air hand|register|grille|return|^hv-/i.test(x.p.id + ' ' + x.p.name)), 'counted on the plan');
  if (cond > 0) need('hvac', 'Equipment size (tons) — load calculation', 'a Manual J is not done here: the HVAC sub sizes it');
  if (cond > 0 && !items.some(x => /^hv-(supply|return)/.test(x.p.id))) need('hvac', 'Supply / return registers', 'none placed on the plan');

  // ---- DEMOLITION (remodel) ----
  const ch = changeList(P);
  ch.filter(c => c.kind === 'remove-wall').forEach(c => { m('demo', c.text, c.qty, 'LF', 'wall marked to come out · length measured'); if (/Needs info/.test(c.note || '')) need('demo', `Load-bearing? (${c.text})`, 'not answered — check on site'); else if (/header|engineer/i.test(c.note || '')) need('demo', `Header / engineer for ${c.text}`, 'answered load-bearing'); });
  ch.filter(c => c.kind === 'door-out').forEach(c => m('demo', c.text, 1, 'EA', 'door marked to come out'));
  levels.forEach(L => {
    if (L !== levels[0]) (L.walls || []).filter(w => w.phase === 'demo').forEach(w => m('demo', `Remove wall — ${fmtFtIn(wallLength(w))} (${L.name})`, wallLength(w), 'LF', 'wall marked to come out'));
    (L.rooms || []).filter(r => r.phase === 'demo' && indoor(r)).forEach(r => m('demo', `Tear out ${r.name} (floor area)`, polyArea(r.points), 'SF', 'room marked to come out'));
    (L.items || []).filter(it => it.phase === 'demo').forEach(it => { const p = prod(it.productId); if (p) m('demo', `Remove ${p.name}`, 1, 'EA', 'marked to come out'); });
    (L.openings || []).filter(o => o.phase === 'demo' && o.type === 'window').forEach(o => m('demo', `Remove window (${fmtFtIn(o.width)})`, 1, 'EA', 'marked to come out'));
  });
  (P.roofs || []).filter(r => r.phase === 'demo').forEach(sec => m('demo', `Roof tear-off (${sec.layers || 1} layer)`, roofMeasure(sec).area / 100, 'SQ', 'roof marked to come out'));
  if (T.demo.lines.length) need('demo', 'Haul-off / dumpster size', 'not figured from the drawing');

  // ---- OUTDOOR LIVING (patch OUTDOOR2): every part as drawn, in its trade ----
  if (OD) {
    OD.rows.forEach(r => T[r.trade] && T[r.trade].lines.push({ desc: r.name, qty: r.unit === 'EA' || r.unit === 'SET' ? Math.round(r.qty) : Math.round(r.qty * 100) / 100, unit: r.unit, status: 'measured', why: r.why ? 'drawn: ' + r.why : 'measured from the drawing', match: nameMatch(r.name).concat(sizeMatch(r.name)), room: '', pid: r.id }));
    OD.need.forEach(([t, d, w]) => { if (T[t] && T[t].lines.some(l => l.status === 'measured')) need(t, d, w); });
    if (T.electrical.lines.some(l => /^ol-/.test(l.pid || ''))) { T.electrical.lines = T.electrical.lines.filter(l => l.desc !== 'Electrical devices'); need('electrical', 'Outdoor circuits and switches', 'not on the drawing: the electrician figures them'); }
  }

  // ---- every trade: labor is a sub's ----
  /* patch WALLSTOP2: a plan read from a sheet that nobody checked yet: the number stays on the screen, marked; the draft gets the line without it */
  const held = levels.filter(floorRead), opens = levels.filter(opensRead), ofOpen = (id, l) => (id === 'doors' && l.desc !== 'Baseboard') || /^Headers over |^Doors \(paint\)/.test(l.desc);   /* patch TICKKEEP */
  const out = LIST.map(([id]) => {
    const t = T[id];
    if (held.length || opens.length) t.lines.forEach(l => { if (l.status !== 'measured' || (!held.length && !ofOpen(id, l))) return; l.read = l.qty; l.status = 'needs-info'; l.qty = 0; l.why = NOT_PROVEN + ' · ' + l.why; });
    t.lines.forEach(l => { if (l.status === 'measured' && !l.price) { const p = (l.pid && typeof opts.linked === 'function' && opts.linked(l.pid, l.unit)) || priceLine(l, opts.prices); if (p) l.price = p; } });
    t.measured = t.lines.filter(l => l.status === 'measured').length;
    t.needs = t.lines.filter(l => l.status === 'needs-info' && l.read == null).length; t.read = t.lines.filter(l => l.read != null).length;
    t.lines.push({ desc: `${t.name} labor`, qty: 1, unit: 'LS', status: 'sub-needed', why: 'Sub needed — labor stays with the sub; no labor price is made up' });
    return t;
  });
  return { trades: out, remodel, heights: H, opens: opens.map(L => ({ id: L.id, sheet: (L.planSrc && L.planSrc.sheet) || L.name })), held: held.map(L => ({ id: L.id, sheet: (L.planSrc && L.planSrc.sheet) || L.name })) };
}

// GElecCalc's input from the plan: rooms (size and place from the drawing), devices counted inside each room, appliances placed,
// the ceiling height only when answered, the panel where it is placed. Nothing typed in for the person.
export function elecInput(P, catalog, A, items, newRooms, H) {
  const rooms = newRooms.map(({ r, L }) => {
    const b = bbox(r.points), d = {}, pos = { recep: [], light: [] };
    items.filter(x => x.L === L && pointInPoly({ x: x.it.x, y: x.it.y }, r.points)).forEach(x => { const k = ELEC_DEVICES[x.p.id] || (x.p.category === 'electrical' && /light|lamp|sconce/i.test(x.p.name) ? 'light' : ''); if (!k) return; d[k] = (d[k] || 0) + 1; if (k === 'recep' || k === 'gfci') pos.recep.push({ x: x.it.x, y: x.it.y }); if (k === 'light') pos.light.push({ x: x.it.x, y: x.it.y }); });
    return { name: r.name || 'Room', w: r1(b.w), l: r1(b.h), x: r1(b.x), y: r1(b.y), workType: r.phase === 'existing' ? 'old' : 'new', devices: d, pos };
  });
  const appliances = items.filter(x => ELEC_APPL[x.p.id]).map(x => { const rm = newRooms.find(({ r, L }) => L === x.L && pointInPoly({ x: x.it.x, y: x.it.y }, r.points)); return { kind: ELEC_APPL[x.p.id], room: rm ? rm.r.name : '' }; });
  const panel = items.find(x => x.p.id === 'el-panel');
  const L0 = (P.levels || [])[0];
  const ca = A.ceilingHeight && A.ceilingHeight.value !== 'unknown' ? parseFtIn(String(A.ceilingHeight.value)) : 0;
  const ceilingFt = ca > 3 ? ca : (L0 && H[L0.id]) || null;
  const sa = A.serviceAmps && +A.serviceAmps.value > 0 ? +A.serviceAmps.value : null;   // ❓ Setup questions: Electrical service (amps)
  return { jobType: /^commercial/.test(P.type) ? 'commercial' : 'residential', wiring: 'NM', ceilingFt, serviceAmps: sa, panel: panel ? { x: panel.it.x, y: panel.it.y } : null, rooms, appliances };
}

/** The Estimate Builder lines of one trade (what is sent): measured → material lines priced only from the Rate Book / Products
 *  (else "price needed", $0); needs info → $0 "Needs info" lines; labor → one $0 "Sub needed" line. */
export function ebTradeLines(t) {
  return t.lines.map(l => {
    if (l.status === 'needs-info') return { desc: 'Needs info: ' + l.desc, qty: 0, unit: '', cost: 0, type: 'material', cat: t.name, notes: 'Needs info — ' + l.why, calcNote: 'Needs info' };
    if (l.status === 'sub-needed') return { desc: `${t.name} labor — Sub needed`, qty: 1, unit: 'LS', cost: 0, type: 'sub', cat: t.name, laborNeeded: true, notes: 'Sub needed: labor stays with the sub (no labor price is guessed)', calcNote: 'Sub needed' };
    const p = l.price;
    return { ok: 1, desc: l.desc + (l.room ? ' — ' + l.room : ''), qty: l.qty, unit: l.unit, cost: p ? p.cost : 0, type: 'material', cat: t.name,
      notes: (p ? `${p.from}: ${p.name}${p.per ? ' (' + p.per + ')' : ''}` : 'price needed — not in the Rate Book / Products') + ' · ' + l.why, calcNote: p ? 'from the drawing · ' + p.from : 'price needed' };
  });
}
