// Reading a whole plan set (one PDF of 1–150+ sheets, every discipline mixed, or several uploads of one job):
//  pass 1, every sheet: its text → sheet number, title, discipline, kind, level; schedules, level marks, scale notes.
//  pass 2, only the sheets that hold geometry we use (floor plans, RCPs, foundation / framing plans, MEP / site plans):
//          the vector drawing → walls, openings, rooms, grid, and each discipline's items.
//  then:   one PlanBuilder level per floor plan sheet, aligned to each other (grid → outline → where it sits on its
//          sheet), heights from sections / elevations, ceilings from the RCPs, schedules from any sheet, and every
//          discipline as a layer on the same building. Whatever is unsure or missing becomes a QUESTION (never a
//          silent guess); the suggestion is labelled as one.
// The page-by-page work (pdf.js) is in planset.js; this module is plain functions, also run by the tests in Node.

import { geometryFromOps, textRuns, isScan, setLayerNames, layerNamesOf } from './pdfvector.js';
import { readRoofPlan } from './roofplan.js';
import { readElevationVeneer } from './elevwalls.js';
import { fixtureShapes, squaresOfSize } from './fixtures.js';
import { sheetScale, scaleLabel, parseDim } from './planscale.js';
import { sheetIdentity, sheetIndex, levelMarks, levelHeights, ceilingTags, levelName, levelFromText, DISC_NAME } from './plansheets.js';
import { readFloorPlan, readDisciplineSheet, findGrid, alignByGrid, alignByOutline, xf, titleCase } from './vectorplan.js';
import { readPlanText, matchProduct } from './planspec.js';
import { readCommercial } from './commercial.js';
import { smallPrims, hasSymbolLegend, legendSymbols, countOnSheet } from './symbols.js';   /* + ROUND 5 */   /* + AUTOTAKEOFF: commercial schedules (opening / finish key / … SCHEDULE) */
import { normalizePlan, findRooms } from './planimport.js';
import { readCasework, readDecks, readStairs } from './casework.js';   /* + AUTOTAKEOFF round 4 */
import { wallsSure, floorsWhy } from './wallsure.js';   /* patch WALLSTOP */
import * as EFNS from '../../estfix-core.js';   /* + ESTFIX5: readability (scans / garbled font text) */
const EF = (typeof self !== 'undefined' && self.GCEstFix) || (EFNS && EFNS.default) || EFNS;

const hyp = Math.hypot;
export function hashText(t) { let h = 5381; t = String(t); for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
export const GEOM_KINDS = new Set(['plan', 'rcp', 'foundation', 'framing', 'mep', 'site', 'landscape', 'roof']);

// ---------------------------------------------------------------- pass 1: one sheet's text
/** items: getTextContent().items; vt: viewport.transform (scale 1). */
export function sheetFromText(i, items, vt, W, H) {
  const texts = textRuns(items, vt);
  const id = sheetIdentity(texts, W, H);
  const spec = readPlanText(texts.filter(t => !t.rot).map(t => ({ x: t.x, y: t.y, text: t.text })), 3);
  let commercial = null; try { commercial = readCommercial(texts); } catch (e) { commercial = null; }   /* + AUTOTAKEOFF */
  return { i, W, H, texts, ...id, idSure: !!id.number, spec, commercial, marks: levelMarks(texts), index: sheetIndex(texts), hash: hashText(texts.map(t => t.text).join('|')), words: texts.length };
}
/** After pass 1: titles from the cover's sheet index win (the title block may say less), and kinds follow. */
export function useIndex(sheets) {
  const index = new Map(); sheets.forEach(s => s.index.forEach((v, k) => { if (!index.has(k)) index.set(k, v); }));
  if (!index.size) return index;
  sheets.forEach(s => {
    if (s.number && index.has(s.number)) {
      const t = index.get(s.number);
      if (t !== s.title) { const id = sheetIdentity(s.texts, s.W, s.H, index); Object.assign(s, { title: id.title, disc: id.disc, kind: id.kind, level: id.level }); }
    }
  });
  return index;
}
/** Which sheets need their drawing read (pass 2). */
const SYM_DISC = ['P', 'E', 'FP', 'M'];
export function needsGeometry(s) { return s.disc !== 'G' && ((SYM_DISC.includes(s.disc) && hasSymbolLegend(s.texts)) || GEOM_KINDS.has(s.kind) || (s.kind === 'elevation' && /INTERIOR|CASEWORK|MILLWORK|CABINET|KITCHEN/i.test(s.title || '')) || (s.kind === 'elevation' && s.disc === 'A' && /EXTERIOR|ELEVATIONS?$/i.test(s.title || '') && !/INTERIOR/i.test(s.title || ''))); }   /* + PBSWEEP round 3: exterior elevations → stone veneer */   /* + AUTOTAKEOFF round 4: interior elevations for casework */

// ---------------------------------------------------------------- pass 2: one sheet's drawing
export function sheetGeometry(s, fnArray, argsArray, OPS, vt) { return sheetFromGeom(s, geometryFromOps(fnArray, argsArray, OPS, vt)); }
/** The same read from geometry already taken off the page (a sheet split into its views reads each view's part). */
export function sheetFromGeom(s, geom) {
  s.scan = isScan(geom, s.W, s.H);
  /* + ROUND 5: a discipline sheet's SYMBOL legend, and the small marks of its plans (counted against the legend in buildSet) */
  if (SYM_DISC.includes(s.disc) && !s.scan) {
    try { if (hasSymbolLegend(s.texts)) { const lg = legendSymbols(smallPrims(geom), s.texts); if (lg.length) s.legend = lg; }
      if (['mep', 'plan'].includes(s.kind)) s.prims = smallPrims(geom); } catch (e) { /* no symbols read */ }
    if (s.legend && !GEOM_KINDS.has(s.kind)) return s;   // a legend / schedule sheet: nothing else to read from its drawing
  }
  if (s.kind === 'roof') { if (!s.scan) try { const r = readRoofPlan(geom, s.texts, s.W, s.H); if (r) s.roofPlan = r; } catch (e) { /* no roof outline read */ } return s; }   /* + PBSWEEP round 3: the roof plan's outline, ridges, eaves, rakes */
  if (s.kind === 'elevation') { if (!s.scan && !/INTERIOR/i.test(s.title || '') && /EXTERIOR|ELEVATIONS?$/i.test(s.title || '')) { try { const v = readElevationVeneer(geom, s.texts, s.W, s.H); if (v) s.veneer = v; } catch (e) { /* no veneer read */ } return s; }   /* + PBSWEEP round 3 */
    if (!s.scan) try { s.casework = readCasework(s, geom); } catch (e) { /* no casework read */ } return s; }   /* + AUTOTAKEOFF round 4: interior elevations → casework runs */
  // the scale: the note nearest the heavy drawing
  const heavy = geom.segs.filter(g => g.w >= 1); const near = heavy.length ? { x: heavy.reduce((a, g) => a + g.x1, 0) / heavy.length, y: heavy.reduce((a, g) => a + g.y1, 0) / heavy.length } : null;
  s.scale = sheetScale(s.texts, geom.segs, near);
  if (s.scaleOverride) s.scale = { ...s.scale, ftPerPt: s.scaleOverride, source: 'answer', label: scaleLabel(s.scaleOverride), mismatch: false };
  s.grid = findGrid(geom, s.texts);
  const k = s.scale.ftPerPt;
  if (!k || s.scan) return s;
  // + AUTOTAKEOFF round 3: the PDF's own layers classify the lines first (walls / doors / glazing vs. notes, hatch, grid);
  // line weight only when the set has no layers
  const pl = pdfLayerInfo(geom, k); if (pl) { s.pdfLayers = pl.counts; if (pl.walls.length) s.ocWalls = pl.walls; }
  if (s.disc === 'A' && (s.kind === 'plan' || s.kind === 'demo')) s.plan = readFloorPlan(pl && pl.wallSegs >= 50 ? { ...geom, segs: planSegs(geom) } : geom, s.texts, k, s.W, s.H);
  if (s.plan && pl && pl.wallSegs >= 50) s.plan.byLayers = true;
  if (s.disc === 'A' && s.kind === 'plan') try { s.decks = readDecks(s.texts, geom, k); s.stairs = readStairs(geom, k); } catch (e) { /* none read */ }   /* + AUTOTAKEOFF round 4 */
  if (s.disc === 'A' && s.kind === 'plan') try { s.fixtures = fixtureShapes(geom, k, s.W, s.H).counts; } catch (e) { /* none read */ }   /* + PBSWEEP round 3: toilets / sinks drawn as symbols */
  if (s.disc === 'A' && s.kind === 'plan') try { const T = s.texts || [], lab = T.map(t => { const up = T.find(q => q !== t && Math.abs((q.x) - (t.x)) < 30 && (t.y - q.y) > 0 && (t.y - q.y) < 16); return /\b(\d{1,2})\s*[X×]\s*(\d{1,2})\b.*\b(POST|COLUMN)S?\b/i.exec((up ? up.text + ' ' : '') + String(t.text || '')); }).find(m => m && m[1] === m[2]);   /* a label wrapped onto two lines */ if (lab) s.posts = { size: lab[1] + 'x' + lab[2], n: squaresOfSize(geom, k, +lab[1] / 12, s.W).length }; } catch (e) { /* none read */ }   /* + PBSWEEP round 3: posts drawn as squares of the labelled size */
  if (s.disc !== 'A' && s.disc !== 'G' && pl && pl.wallSegs >= 200 && ['mep', 'plan', 'enlarged'].includes(s.kind)) {   /* the architect's walls as this sheet's background */
    try { const lp = readFloorPlan({ ...geom, segs: planSegs(geom) }, [], k, s.W, s.H); if (lp && lp.walls.length >= 20) { delete lp.outside; s.layerPlan = lp; } } catch (e) { /* keep the sheet without it */ }
  }
  /* + AUTOTAKEOFF round 4: a discipline plan's long straight lines (sheet-scaled feet) — its walls line it up with the floor plan, not the grid */
  if (s.disc !== 'A' && s.disc !== 'G' && s.disc !== 'C' && s.disc !== 'L' && ['mep', 'plan', 'enlarged', 'structural', 'foundation', 'framing'].includes(s.kind)) s.bgLines = s.layerPlan ? s.layerPlan.walls.map(w => [w.a.x, w.a.y, w.b.x, w.b.y]) : longLines(geom, k);
  if (s.disc === 'A' && s.kind === 'rcp') { s.ceil = ceilingTags(s.texts); s.box = outlineBox(geom, k, s.W, s.H); }
  else if (s.disc !== 'A' && s.disc !== 'G') s.layer = readDisciplineSheet(s.disc, s.kind, geom, s.texts, k, s.W, s.H);
  else if (s.disc === 'A' && s.kind === 'foundation') s.layer = readDisciplineSheet('S', s.kind, geom, s.texts, k, s.W, s.H);   /* + PBSWEEP: the architect's foundation plan feeds the structure layer */
  if (s.disc !== 'A' || s.kind !== 'plan') s.box = s.box || outlineBox(geom, k, s.W, s.H);
  return s;
}
/* PDF layer names: "26.001 - 1ST FLOOR PLAN|A-WALL" (an xref'd background) → "A-WALL" */
export const layerBase = n => String(n || '').split('|').pop().trim().toUpperCase();
export const WALL_LAYER = /^[AI]-WALL(?!-(PATT|HTCH|PRHT|ANNO|IDEN|NPLT))/;
const PLAN_LAYER = /^([AI]-(WALL(?!-(PATT|HTCH|PRHT|ANNO|IDEN|NPLT))|DOOR|GLAZ|COLS?|FLOR-HRAL)|S-COLS?)/;
/* layered lines that make walls: the plan layers, without long lines a few degrees off square (leaders / match lines drawn on a wall
   layer would pair into walls that cross the building) */
const skewed = g => { const dx = Math.abs(g.x2 - g.x1), dy = Math.abs(g.y2 - g.y1), a = Math.atan2(Math.min(dx, dy), Math.max(dx, dy)) * 180 / Math.PI; return a > 0.3 && a < 12 && Math.max(dx, dy) > 60; };
const planSegs = geom => geom.segs.filter(g => g.ly && PLAN_LAYER.test(layerBase(g.ly)) && !skewed(g));
/** A sheet's layers: { counts: {name: strokes}, walls: [[x1,y1,x2,y2]] (wall-layer lines ≥ 1 ft, sheet points), wallSegs } or null */
export function pdfLayerInfo(geom, k) {
  const counts = {}; let any = false; const walls = []; let wallSegs = 0;
  for (const g of geom.segs) { if (!g.ly) continue; any = true; counts[g.ly] = (counts[g.ly] || 0) + 1;
    if (WALL_LAYER.test(layerBase(g.ly))) { wallSegs++; if (walls.length < 30000 && hyp(g.x2 - g.x1, g.y2 - g.y1) * (k || 0) >= 1) walls.push([g.x1, g.y1, g.x2, g.y2]); } }
  return any ? { counts, walls, wallSegs } : null;
}
// the building's outline box on a sheet (points): the extent of its heaviest long lines
function outlineBox(geom, k, W, H) {
  // the biggest closed rectangle inside the drawing area (not the border), else the heaviest long lines
  const A = { x0: W * 0.03, y0: H * 0.03, x1: W * 0.85, y1: H * 0.97 };
  const rects = (geom.boxes || []).map(b => { const xs = b.pts.map(p => p[0]), ys = b.pts.map(p => p[1]); return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) }; })
    .filter(r => r.x0 > A.x0 && r.y0 > A.y0 && r.x1 < A.x1 && r.y1 < A.y1 && (r.x1 - r.x0) * k > 20 && (r.y1 - r.y0) * k > 20);
  if (rects.length) return rects.sort((a, b) => (b.x1 - b.x0) * (b.y1 - b.y0) - (a.x1 - a.x0) * (a.y1 - a.y0))[0];
  const ls = geom.segs.filter(g => !g.d && hyp(g.x2 - g.x1, g.y2 - g.y1) * k > 10 && g.x1 < W * 0.85 && g.x2 < W * 0.85 && g.y1 > H * 0.03 && g.y1 < H * 0.97);
  if (!ls.length) return null;
  const wmax = Math.max(...ls.map(g => g.w)), hv = ls.filter(g => g.w >= wmax * 0.8);
  const xs = hv.flatMap(g => [g.x1, g.x2]), ys = hv.flatMap(g => [g.y1, g.y2]);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}

// ---------------------------------------------------------------- questions
let QN = 0;
function Q(list, o) {
  const id = 'q' + hashText([o.kind, o.sheet || '', o.key || o.text].join('|'));
  if (list.some(q => q.id === id)) return null;
  const q = { id, n: ++QN, answer: null, ...o }; list.push(q); return q;
}

// ---------------------------------------------------------------- the whole set
/**
 * sheets: pass-1 + pass-2 results (every upload of the job). answers: { [questionId]: value } given before (re-used).
 * Returns { levels, grid, spec, layers, questions, cantRead, summary }.
 */
export function buildSet(sheets, answers = {}, opts = {}) {
  const questions = [], cantRead = [];
  const live = sheets.filter(s => !s.archived && !s.skip);
  // sheets we could not identify
  live.forEach(s => {
    if (!s.idSure) { const q = Q(questions, { kind: 'sheet', sheet: 'page ' + s.i, page: s.i, upload: s.upload, text: `Page ${s.i}: no sheet number found in a title block. Which discipline is it?`, suggestion: { label: `${DISC_NAME[s.disc] || 'Architectural'} (${s.kind})`, value: s.disc }, choices: ['A', 'S', 'C', 'M', 'P', 'E', 'FP', 'L', 'G'].map(d => ({ label: DISC_NAME[d], value: d })) }); if (q && answers[q.id]) s.disc = answers[q.id]; }
    if (s.scan) cantRead.push(`${s.number || 'Page ' + s.i}: a scanned picture — read it with “Read as a picture” (walls only; type the overall width).`);
    /* + ESTFIX5: words that are there but make no sense (a font with no letter map) are as unreadable as a scan — said, never silent */
    else { try { const r = EF.readability((s.texts || []).map(t => t.text).join(' ')); if (!r.ok && /garbled/.test(r.why)) { s.unreadable = r.why; cantRead.push(`${s.number || 'Page ' + s.i}: ${EF.UNREADABLE} — ${r.why}.`); } } catch (e) { /* keep going */ } }
  });
  // floor plans → levels
  const plans = live.filter(s => s.disc === 'A' && s.kind === 'plan');
  plans.forEach(s => {
    if ((s.level === null || s.level === undefined) && plans.length === 1) s.levelN = 1;
    else if (s.level === null || s.level === undefined) {
      const q = Q(questions, { kind: 'level', sheet: s.number, page: s.i, text: `${s.number} “${s.title}”: which floor is this plan?`, suggestion: { label: plans.length === 1 ? 'First floor (the only floor plan)' : `${levelName(plans.indexOf(s) + 1)} (by sheet order)`, value: plans.indexOf(s) + 1 }, choices: [1, 2, 3, 4, 0].map(n => ({ label: levelName(n), value: n })).concat([{ label: 'Not a level (leave it out)', value: -1 }]) });
      const a = q ? answers[q.id] : null;
      s.levelN = a != null ? +a : plans.indexOf(s) + 1; s.levelGuess = a == null; s.levelQ = q && q.id;
    } else s.levelN = s.level;
  });
  const byLevel = new Map();
  plans.filter(s => s.levelN >= 0 && s.plan && s.plan.walls.length).forEach(s => { const L = byLevel.get(s.levelN) || []; L.push(s); byLevel.set(s.levelN, L); });
  plans.filter(s => !s.plan || !s.plan.walls.length).forEach(s => cantRead.push(`${s.number} ${s.title}: ${s.scan ? 'scanned' : !s.scale || !s.scale.ftPerPt ? 'no scale could be read' : 'no walls found'}.`));
  // scale questions
  live.filter(s => needsGeometry(s) && s.scale).forEach(s => {
    if (!s.scale.ftPerPt && !s.scan) Q(questions, { kind: 'scale', sheet: s.number, page: s.i, where: null, text: `${s.number} “${s.title}”: no drawing scale could be read (no scale note, scale bar or dimensions).`, suggestion: null, choices: [`1/4" = 1'-0"`, `1/8" = 1'-0"`, `3/16" = 1'-0"`, `1/2" = 1'-0"`, `1" = 20'`].map(l => ({ label: l, value: l })), input: 'scale' });
    else if (s.scale.mismatch) Q(questions, { kind: 'scale', sheet: s.number, page: s.i, text: s.scale.why, suggestion: { label: scaleLabel(s.scale.dims.ftPerPt) + ' (what the dimensions measure)', value: scaleLabel(s.scale.dims.ftPerPt) }, choices: [{ label: s.scale.label + ' (the note)', value: s.scale.label }, { label: scaleLabel(s.scale.dims.ftPerPt) + ' (the dimensions)', value: scaleLabel(s.scale.dims.ftPerPt) }], input: 'scale', affects: [{ level: s.levelN }] });
  });
  // the levels, lowest first; two sheets for one level: ask
  const levelNs = [...byLevel.keys()].sort((a, b) => a - b);
  const levels = [];
  levelNs.forEach(n => {
    let list = byLevel.get(n), picked = false; const all = list;
    if (list.length > 1) {
      const q = Q(questions, { kind: 'twoPlans', sheet: list.map(s => s.number).join(' / '), text: `${levelName(n)} has ${list.length} floor plan sheets (${list.map(s => s.number + ' ' + s.title).join('; ')}). Which one is the plan to build?`, suggestion: { label: list[0].number + ' (most walls)', value: list.slice().sort((a, b) => b.plan.walls.length - a.plan.walls.length)[0].number }, choices: list.map(s => ({ label: s.number + ' ' + s.title, value: s.number })) });
      const a = q && answers[q.id]; const pick = list.find(s => s.number === a) || list.slice().sort((x, y) => y.plan.walls.length - x.plan.walls.length)[0];
      list = [pick]; picked = !!a;
    }
    levels.push({ n, name: levelName(n), sheet: list[0], list: all, picked });
  });
  // the building frame: the lowest level's plan, moved to (0, 0)
  const out = { levels: [], grid: null, spec: mergeSpecs(live), layers: {}, questions, cantRead, sheets: live };
  if (levels.length) {
    const base = levels[0].sheet, k0 = base.scale.ftPerPt, P0 = normalizePlan(base.plan);
    const sh = P0.shift;   // sheet feet → building feet: x·k − shift
    const baseM = [k0, 0, 0, k0, -sh.x, -sh.y];
    base.m = baseM; base.alignBy = 'base';
    const gridFt = base.grid && base.grid.xs.length >= 2 ? { xs: base.grid.xs.map(g => ({ label: g.label, x: g.x * k0 - sh.x })), ys: base.grid.ys.map(g => ({ label: g.label, y: g.y * k0 - sh.y })) } : null;
    // + AUTOTAKEOFF: the base's bubbles whose line was not found join the axis whose labels they look like (numbers / letters)
    if (gridFt && base.grid.loose && base.grid.loose.length) {
      const num = l => /^\d/.test(l), xsNum = gridFt.xs.every(g => num(g.label)), ysNum = gridFt.ys.every(g => num(g.label));
      if (xsNum !== ysNum) base.grid.loose.forEach(g => { if (num(g.label) === xsNum) { if (!gridFt.xs.some(x => x.label === g.label)) gridFt.xs.push({ label: g.label, x: g.cx * k0 - sh.x, loose: true }); } else if (!gridFt.ys.some(y => y.label === g.label)) gridFt.ys.push({ label: g.label, y: g.cy * k0 - sh.y, loose: true }); });
      gridFt.xs.sort((a, b) => a.x - b.x); gridFt.ys.sort((a, b) => a.y - b.y);
    }
    out.grid = gridFt;
    const extBox = P => { const e = P.walls.filter(w => isExteriorish(P, w)); const pts = (e.length ? e : P.walls).flatMap(w => [w.a, w.b]); return { x0: Math.min(...pts.map(p => p.x)), y0: Math.min(...pts.map(p => p.y)), x1: Math.max(...pts.map(p => p.x)), y1: Math.max(...pts.map(p => p.y)) }; };
    const baseBoxFt = extBox(P0);
    out.baseBox = baseBoxFt;
    levels.forEach((L, li) => {
      const s = L.sheet, k = s.scale.ftPerPt;
      let m = li === 0 ? baseM : null, by = li === 0 ? 'base' : '';
      if (!m && gridFt && s.grid) { const a = alignByGrid(gridFt, s.grid, k); if (a && a.residual < 1) { m = a.m; by = 'grid'; } }
      if (!m) {
        // outline: this plan's exterior box (sheet feet) onto the base's
        const bx = extBox(s.plan), boxPt = { x0: bx.x0 / k, y0: bx.y0 / k, x1: bx.x1 / k, y1: bx.y1 / k };
        const a = alignByOutline(baseBoxFt, boxPt, k); if (a) { m = a.m; by = 'outline'; }
      }
      if (!m) {
        m = [k, 0, 0, k, -sh.x, -sh.y]; by = 'sheet';
        const q = Q(questions, { kind: 'align', sheet: s.number, page: s.i, text: `${s.number}: ${L.name} could not be lined up with ${levels[0].sheet.number} by grid lines or by its outline (it is a different shape). I placed it where it sits on its sheet.`, suggestion: { label: 'Keep it where it sits on the sheet', value: 'sheet' }, choices: [{ label: 'That is right', value: 'sheet' }, { label: 'Line it up by two points (in the review)', value: 'points' }], affects: [{ level: L.n }] });
        L.alignQ = q && q.id;
      }
      if (s.mAnswer) { m = s.mAnswer; by = 'points'; }
      s.m = m; s.alignBy = by;
      L.plan = planToFrame(s.plan, m, k);
      L.alignBy = by;
    });
    // + AUTOTAKEOFF round 3: when the floor plan has no PDF layers but another sheet of the same level carries the architect's wall
    // layer as its background (plumbing / fire plans: "…1ST FLOOR PLAN|A-WALL"), the walls, doors and rooms come from that layer —
    // lined up on the grid — and the plan's own lines that no layer wall backs are kept as DOUBTFUL (drawn faint, not counted)
    levels.forEach(L => {
      if (L.plan.byLayers) return;
      const cands = live.filter(s => s.layerPlan && s.scale && s.scale.ftPerPt && (s.level ?? levels[0].n) === L.n)
        .map(s => ({ s, a: alignByWalls(L.plan.walls, s.layerPlan.walls, s.scale.ftPerPt) })).filter(c => c.a);
      const best = cands.sort((x, y) => y.a.score * y.s.layerPlan.walls.length - x.a.score * x.s.layerPlan.walls.length)[0];
      if (!best || best.s.layerPlan.walls.length < Math.max(20, L.plan.walls.length * 0.4)) return;
      const LP = planToFrame(best.s.layerPlan, best.a.m, best.s.scale.ftPerPt), old = L.plan; best.s.m = best.s.m || best.a.m;
      { const keep = new Map(), ws = [], ob = extentOf(old.walls, 10); LP.walls.forEach((w, i) => { const dx = Math.abs(w.b.x - w.a.x), dy = Math.abs(w.b.y - w.a.y), ang = Math.atan2(Math.min(dx, dy), Math.max(dx, dy)) * 180 / Math.PI;
          if (ob && !inExtent(w.a, ob) && !inExtent(w.b, ob) && !inExtent({ x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 }, ob)) return;   /* wholly off the plan (a border / match line on the wall layer) */
          if (!(ang > 0.3 && ang < 12 && Math.max(dx, dy) > 8)) { keep.set(i, ws.length); ws.push(w); } });   /* a long wall a few degrees off square: lines of two walls paired across */
        LP.openings = LP.openings.filter(o => keep.has(o.wall)).map(o => ({ ...o, wall: keep.get(o.wall) })); LP.walls = ws; }
      L.doubtful = old.walls.filter(w => !backedBy(w, LP.walls)).map(w => ({ a: w.a, b: w.b, t: w.t }));
      L.oldRooms = old.rooms; L.plan = Object.assign(LP, { columns: old.columns && old.columns.length ? old.columns : LP.columns, wallsFrom: best.s.number + ' — the architect’s wall layer (A-WALL / I-WALL)', byLayers: true });
      L.wallCheck = { from: best.s.number, walls: LP.walls.length, planWalls: old.walls.length, doubtful: L.doubtful.length };
    });
    // + AUTOTAKEOFF: whatever lies outside the building's footprint (a callout box, a stray line, a detail drawn beside the plan)
    // is not drawn floating: it is parked as "not placed" with the sheet it came from
    try { const P = levels.map(L => L.plan), acc = P.map(() => []); for (let pass = 0; pass < 8; pass++) { const tr = trimDangling(P); if (!tr.some(x => x.length)) break; tr.forEach((x, i) => acc[i].push(...x)); } levels.forEach((L, i) => { if (acc[i].length) L.notPlacedTrim = acc[i]; }); }   /* until nothing changes: a chain of strays peels off end by end; a closed outline has no loose end */ catch (e) { /* keep the walls */ }
    out.footprint = footprintOf(levels.map(L => L.plan));
    if (out.footprint) levels.forEach(L => { L.notPlaced = parkOutside(L.plan, out.footprint, L.sheet.number); L.notPlaced.push(...dropHatch(L.plan, L.sheet.number)); if (L.notPlacedTrim) L.notPlaced.push(...L.notPlacedTrim.map(x => ({ ...x, sheet: L.sheet.number }))); });
    try { levels.forEach(L => { const r = openAir(L); if (r.length) (L.notPlaced = L.notPlaced || []).push(...r); }); } catch (e) { /* none */ }   /* + PBSWEEP round 3 */
    try { levels.forEach(L => { const r = dimensionWalls(L); if (r.length) (L.notPlaced = L.notPlaced || []).push(...r); }); } catch (e) { /* none */ }   /* + PBSWEEP round 3: dimension strings paired into walls */
    /* + AUTOTAKEOFF round 4: rooms found again on the walls as they now stand (layer walls filtered, loose ends cut, strays parked),
       with gaps up to a wall thickness and door gaps closed; names carried over from the plan read */
    out.roomsClosed = levels.map(L => { if (!L.plan.byLayers && !L.notPlacedTrim) return null; try { return { level: L.name, ...reroom(L.plan, L.oldRooms || [], L.sheet.m) }; } catch (e) { return null; } }).filter(Boolean);
    // + AUTOTAKEOFF: plan room tags → the room finish schedule, by number first (the tag text inside the room), then by name
    out.roomMatch = matchRooms(levels, out.spec.rooms || []);
    /* + AUTOTAKEOFF round 4: decks / porches, their railings and stairs from the plans (into building feet), casework from interior elevations */
    try {
      const F = (m, x, y) => xf(m, x, y), seen = [];
      out.autoSite = { decks: [], stairs: [] };
      levels.forEach(L => { const sh = L.sheet, m = sh.m; if (!m) return;
        (sh.decks || []).forEach(d => { const [x0, y0, x1, y1] = d.box; out.autoSite.decks.push({ li: levels.indexOf(L), level: L.n, levelName: L.name, sheet: sh.number, label: d.label, sf: d.sf, railLF: d.railLF, spacing: d.spacing, pts: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(q => F(m, q[0], q[1])), rails: (d.rails || []).map(r => [F(m, r[0], r[1]), F(m, r[2], r[3])]) }); });
        (sh.stairs || []).forEach(st => { const [x0, y0, x1, y1] = st.box, pts = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(q => F(m, q[0], q[1])), c = { x: pts.reduce((a, q) => a + q.x, 0) / 4, y: pts.reduce((a, q) => a + q.y, 0) / 4 };
          const dup = seen.find(o => Math.abs(o.c.x - c.x) < 1.5 && Math.abs(o.c.y - c.y) < 1.5 && o.lines === st.lines);   /* the same stair drawn on both floors' plans */
          const row = { li: levels.indexOf(L), level: L.n, levelName: L.name, sheet: sh.number, risers: st.risers, treads: st.treads, widthFt: st.widthFt, runFt: st.runFt, treadIn: st.treadIn, pts, c, lines: st.lines, alsoOn: [], inside: (() => { try { if (!L.plan || typeof L.plan.outside !== 'function') return null; if (!L.plan.outside(c.x, c.y)) return true; const B = extentOf(L.plan.walls.filter(w => !w.deleted), -1), inOpen = (L.plan.openAir || []).some(r => r.points && r.points.length > 2 && ptInPoly(c, r.points)); return !!B && inExtent(c, B) && !inOpen; } catch (e) { return null; } })() };   /* an open-to-below stair well reads as outside the walls: inside the walls' extent (and not on a porch / deck) counts as interior */   /* + PBSWEEP round 3: inside the walls = an interior stair */
          if (dup) dup.alsoOn.push(L.n); else { seen.push(row); out.autoSite.stairs.push(row); } }); });
      /* + PBSWEEP round 3: one stair drawn on two floors' plans with a different number of treads showing (cut by the plan's cut line):
         boxes that overlap on different floors, the same width → one stair, the fuller drawing kept */
      { const S = out.autoSite.stairs, box = st => { const xs = st.pts.map(q => q.x), ys = st.pts.map(q => q.y); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; };
        for (let i = S.length - 1; i >= 0; i--) { const a = S[i], A = box(a); const j = S.findIndex((b, jj) => jj !== i && b.level !== a.level && b.widthFt === a.widthFt && b.risers >= a.risers && (() => { const B = box(b); return A[0] < B[2] && B[0] < A[2] && A[1] < B[3] && B[1] < A[3]; })());
          if (j >= 0) { S[j].alsoOn.push(a.level); S.splice(i, 1); } } }
      out.casework = live.filter(s => s.casework && s.casework.length).flatMap(s => s.casework);
    } catch (e) { /* nothing more read */ }
    // heights: sections / elevations, then notes; never a silent default
    const marks = live.filter(s => s.disc === 'A' && (['section', 'elevation'].includes(s.kind) || (s.kind === 'other' && s.marks.filter(m => m.elev >= 10).length >= 2)) /* + AUTOTAKEOFF: an elevations sheet whose title block was misread */).flatMap(s => s.marks.map(m => ({ ...m, sheet: s.number })));
    const hs = levelHeights(marks);
    // marks that disagree between sheets
    const byName = new Map(); marks.forEach(m => { const k = m.name.toUpperCase(); (byName.get(k) || byName.set(k, []).get(k)).push(m); });
    byName.forEach((list, name) => { const vals = [...new Set(list.map(m => m.elev.toFixed(3)))]; if (vals.length > 1) Q(questions, { kind: 'conflict', sheet: list.map(m => m.sheet).join(' / '), key: name, text: `“${name}” is at different elevations on different sheets: ${list.map(m => m.sheet + ' says ' + fmt(m.elev)).join(', ')}.`, suggestion: { label: fmt(list[0].elev) + ' (' + list[0].sheet + ')', value: list[0].elev }, choices: list.map(m => ({ label: fmt(m.elev) + ' (' + m.sheet + ')', value: m.elev })) }); });
    const note = noteCeiling(live);
    const secC0 = sectionCeiling(live.filter(s => s.disc === 'A' && ['section', 'elevation'].includes(s.kind)));   /* + PBSWEEP */
    levels.forEach((L, i) => {
      const h = hs.get(L.n), top = i === levels.length - 1;
      let height = null, src = '';
      /* PLANEXACT: the top floor goes up to ONE printed plate; several plates (parts of the building at different heights) do not give one
         wall height — ask, never take the lowest */
      const T = top && h ? marks.filter(m => m.top && m.elev > h.elev + 0.01) : [], P = T.filter(m => !/ROOF|RIDGE|PEAK|PARAPET/i.test(m.name) || /BEAR|PLATE/i.test(m.name)), many = [...new Set(P.map(m => Math.round(m.elev * 4) / 4))].sort((a, b) => a - b);
      const split = many.length > 1 ? many.map(e => fmt(e - h.elev)) : null;
      if (h && h.f2f && !split) { height = top ? h.f2f : h.f2f - 1; src = `${h.f2f === height ? 'floor to top' : 'floor to floor ' + fmt(h.f2f) + ' less 1′ of floor framing'} (sections / elevations)`; L.elev = h.elev; }
      else if (note) { height = note.h; src = `general note on ${note.sheet} (“${note.text}”)`; }
      /* + PBSWEEP: a printed CEILING HEIGHT on the section beats "floor to floor less 1′" (the walls stop at the ceiling plate) */
      if (secC0 && secC0.level === L.n && (!height || /less 1/.test(src)) && (!h || !h.f2f || secC0.h < h.f2f)) { height = secC0.h; src = `ceiling height printed on ${secC0.sheet} (“${secC0.text}”)`; if (h) L.elev = h.elev; }
      let q = null;
      if (!height) q = Q(questions, { kind: 'height', sheet: L.sheet.number, key: 'L' + L.n, text: split ? `${L.name}: the sections / elevations print more than one wall height (${split.join(', ')}). Which one is it, or measure each part?` : `${L.name}: no wall / ceiling height is given on the plans (no section, elevation, RCP or note with it).`, suggestion: { label: `9'-0" (standard, not on plans)`, value: 9 }, input: 'length', affects: [{ level: L.n }] });
      const a = q && answers[q.id];
      L.height = a != null && a !== '' ? +a : (height || 9); L.heightSrc = a != null && a !== '' ? 'answer' : src || 'standard (not on plans)'; L.heightQ = q && !(a != null && a !== '') ? q.id : null;
    });
    // a "CEILING HEIGHT" dimension on a section (+ AUTOTAKEOFF): the rooms of that level with no RCP height take it
    const secC = sectionCeiling(live.filter(s => s.disc === 'A' && ['section', 'elevation'].includes(s.kind)));
    // RCPs: ceiling heights and types into the rooms of their level
    live.filter(s => s.kind === 'rcp' && s.ceil && s.ceil.length).forEach(s => {
      const L = levels.find(l => l.n === (s.level ?? 1)); if (!L) return;
      const k = s.scale && s.scale.ftPerPt; if (!k) return;
      let m = gridFt && s.grid ? (alignByGrid(gridFt, s.grid, k) || {}).m : null;
      if (!m && L.sheet.W === s.W && Math.abs(L.sheet.scale.ftPerPt - k) < 1e-9) m = L.sheet.m;   // drawn in the same spot of the same size sheet
      if (!m) { Q(questions, { kind: 'align', sheet: s.number, page: s.i, text: `${s.number} (ceilings) could not be lined up with the ${L.name} plan.`, choices: [{ label: 'Leave the RCP out', value: 'skip' }, { label: 'Line it up by two points (in the review)', value: 'points' }] }); return; }
      s.m = m; s.alignBy = gridFt && s.grid ? 'grid' : 'sheet';
      s.ceil.forEach(c => {
        const p = xf(m, c.x, c.y), r = L.plan.rooms.find(r => inPoly(p, r.points));
        if (r) { r.ceiling = { height: c.height, type: c.type, sheet: s.number }; }
      });
      if (note) L.plan.rooms.forEach(r => { if (r.ceiling && Math.abs(r.ceiling.height - note.h) > 0.01 && !note.unless) Q(questions, { kind: 'conflict', sheet: note.sheet + ' / ' + s.number, key: 'clg' + r.name, text: `${r.name}: the general note says ceilings are ${fmt(note.h)}, the RCP ${s.number} says ${fmt(r.ceiling.height)}.`, suggestion: { label: fmt(r.ceiling.height) + ' (the RCP: the more specific drawing)', value: r.ceiling.height }, choices: [{ label: fmt(r.ceiling.height) + ' (RCP)', value: r.ceiling.height }, { label: fmt(note.h) + ' (note)', value: note.h }] }); });
    });
    if (secC) { const L = levels.find(l => l.n === secC.level) || levels[0]; if (L) { L.ceiling = { height: secC.h, sheet: secC.sheet, text: secC.text }; L.plan.rooms.forEach(r => { if (!r.ceiling) r.ceiling = { height: secC.h, type: '', sheet: secC.sheet, from: 'section' }; }); } }
    // per-level questions from the floor plans (unsure walls, unnamed rooms, cased openings)
    levels.forEach(L => {
      const s = L.sheet, P = L.plan;
      P.rooms.forEach((r, ri) => {
        if (!r.named) { const q = Q(questions, { kind: 'roomName', sheet: s.number, page: s.i, key: 'R' + L.n + ':' + Math.round(r.c.x) + ',' + Math.round(r.c.y), where: r.wherePt, text: `${s.number}: a ${Math.round(r.area)} SF space has no room name on the plan.`, suggestion: { label: suggestRoomName(r, P.rooms), value: suggestRoomName(r, P.rooms) }, input: 'text', affects: [{ level: L.n, room: ri }] }); if (q) { const a = answers[q.id]; if (a) { r.name = a; r.named = true; } else (r._q = r._q || []).push(q.id); } }
        if (!r.ceiling && L.heightQ) (r._q = r._q || []).push(L.heightQ);
      });
      P.openings.forEach((o, oi) => {
        if (!o.cased) return;
        const q = Q(questions, { kind: 'opening', sheet: s.number, page: s.i, key: 'O' + L.n + ':' + Math.round(o.at.x) + ',' + Math.round(o.at.y), where: o.wherePt, text: `${s.number}: a ${fmt(o.width)} gap in a wall with no door swing or window drawn.`, suggestion: { label: 'Cased opening (no door)', value: 'cased' }, choices: [{ label: 'Cased opening (no door)', value: 'cased' }, { label: 'Door', value: 'door' }, { label: 'Pocket / sliding / bifold door', value: 'slider' }, { label: 'Window', value: 'window' }], affects: [{ level: L.n, opening: oi }] });
        if (q) { const a = answers[q.id]; if (a) applyOpeningAnswer(o, a); else (o._q = o._q || []).push(q.id); }
      });
      P.walls.forEach((w, wi) => { if (w.conf < 0.7) { const q = Q(questions, { kind: 'wall', sheet: s.number, page: s.i, key: 'W' + L.n + ':' + Math.round(w.a.x) + ',' + Math.round(w.a.y), where: w.wherePt, text: `${s.number}: a short wall piece (${fmt(hyp(w.b.x - w.a.x, w.b.y - w.a.y))}) — is it a wall?`, suggestion: { label: 'Keep it', value: 'keep' }, choices: [{ label: 'Keep it', value: 'keep' }, { label: 'Not a wall (delete)', value: 'delete' }], affects: [{ level: L.n, wall: wi }] }); if (q) { const a = answers[q.id]; if (a === 'delete') w.deleted = true; else if (!a) (w._q = w._q || []).push(q.id); } } });
      if (s.scale.source === 'dims' || s.scale.mismatch) { const qid = questions.find(q => q.kind === 'scale' && q.sheet === s.number); if (qid && !answers[qid.id]) P.walls.forEach(w => (w._q = w._q || []).push(qid.id)); }
    });
    // schedules vs. tags on the plans
    scheduleQuestions(out, levels, questions, answers);
    // demising walls (commercial): text "DEMISING" along a wall
    levels.forEach(L => {
      const s = L.sheet, k = s.scale.ftPerPt;
      s.texts.filter(t => /DEMISING/i.test(t.text)).forEach(t => {
        const p = xf(s.m, t.cx ?? t.x, t.cy ?? t.y);
        let best = null, bd = 6; L.plan.walls.forEach(w => { const d = distToSeg(p, w); if (d < bd) { bd = d; best = w; } }); if (best) best.demising = true;
      });
      void k;
    });
    // the other disciplines as layers on the same building
    out.layers = buildLayers(live, levels, gridFt, baseBoxFt, questions, answers, out.footprint);
    try { out.symbols = symbolCounts(live); } catch (e) { out.symbols = []; }   /* + ROUND 5 */
    // + AUTOTAKEOFF round 3: walls cross-checked against the wall layers of the other sheets of the same level (lined up on the grid)
    levels.forEach(L => { if (L.plan.byLayers) return; L.wallCheck = confirmWalls(L, live.filter(s => s.ocWalls && s.m && s !== L.sheet && (s.level ?? (levels[0] && levels[0].n)) === L.n)); });
    const more = floorsWhy(levels), held = (L, r) => { const y = more.get(L); if (y) { r.sure = false; r.why = r.why.concat(y); } return r; };   /* PLANEXACT */
    out.levels = levels.map(L => ({ notPlaced: L.notPlaced || [], n: L.n, name: L.name, sheet: L.sheet.number, page: L.sheet.i, view: L.sheet.view ? L.sheet.view.n : null, height: L.height, heightSrc: L.heightSrc, ceiling: L.ceiling || null, wallCheck: L.wallCheck || null, wallsRead: held(L, Object.assign({ level: L.name, sheet: L.sheet.number }, wallsSure(L.plan, L.sheet.texts, L.sheet.m, L.sheet.scale && L.sheet.scale.ftPerPt))), doubtful: L.doubtful || [], elev: L.elev, alignBy: L.alignBy, plan: L.plan, m: L.sheet.m, confidence: L.sheet.plan.confidence, scale: L.sheet.scale }));
  } else if (opts.frame) {
    // a discipline upload added to a job whose architectural plans were read before: line it up with them
    out.grid = opts.frame.grid; out.baseBox = opts.frame.baseBox;
    out.layers = buildLayers(live, [], opts.frame.grid, opts.frame.baseBox, questions, answers);
  } else if (!plans.length) cantRead.push('No floor plan sheet was found in this set (titles with “FLOOR PLAN” / “LEVEL n PLAN”). Pick the plan sheet in the list.');
  try { out.roofPitch = roofPitchFrom(live); } catch (e) { out.roofPitch = null; }   /* + PBSWEEP: for the roofing trade */
  // schedule rows / notes with no manufacturer named: ask once per kind
  specQuestions(out, questions, answers);
  // what is used from the plans vs. the standards
  out.summary = { sheets: live.length, levels: out.levels.length, questions: questions.length, open: questions.filter(q => !answers[q.id] && !q.quiet).length };
  questions.forEach(q => { if (answers[q.id] != null) q.answer = answers[q.id]; });
  return out;
}
const fmt = v => { if (!isFinite(v)) return '?'; let ft = Math.floor(v + 1e-9), i = Math.round((v - ft) * 12 * 8) / 8; if (i >= 12) { ft++; i -= 12; } return `${ft}'-${+i.toFixed(3)}"`; };
export { fmt as fmtFt };
/* + PBSWEEP round 3: a covered porch / deck drawn closed by its posts, beams and railings is not floor area: a closed space with a
   deck / porch / post / railing label (and no plain room name) counts as outside — its railings / beam lines (outside on both
   sides now) are dropped, the wall between it and the house becomes exterior. → the parked list */
function openAir(L) {
  const P = L.plan, s = L.sheet, m = s && s.m; if (!P || !m || !P.rooms || !P.rooms.length || typeof P.outside !== 'function') return [];
  const T = (s.texts || []).map(t => ({ u: String(t.text || '').toUpperCase(), p: { x: m[0] * (t.cx ?? t.x) + m[2] * (t.cy ?? t.y) + m[4], y: m[1] * (t.cx ?? t.x) + m[3] * (t.cy ?? t.y) + m[5] } }));
  const OPEN = /\bDECK(ING)?\b|\bPORCH\b|\bPATIO\b|\bBALCONY\b|\bVERANDA|CEDAR\s+POST|\bPOSTS?\b|\bRAILING\b/, ROOMY = /\b(BED|BATH|KITCHEN|LIVING|DINING|GARAGE|OFFICE|CLOSET|LAUNDRY|SHOP|ENTRY|HALL|MECH|GEAR|STOR|ROOM)/;
  const open = P.rooms.filter(r => r.points && r.points.length >= 3 && (OPEN.test(String(r.name || '').toUpperCase()) || (() => { const ins = T.filter(t => inPoly(t.p, r.points)); return ins.some(t => OPEN.test(t.u)) && !ins.some(t => ROOMY.test(t.u) && !OPEN.test(t.u)) && !ins.some(t => /\bSTAIR|OPEN\s+TO\s+BELOW|\bUP\b|\bDN\b|\bDOWN\b/.test(t.u)); })()));
  /* a porch / deck reaches the outside: a candidate with outside nowhere along its edge (a stair well with a railing) is not open air */
  for (let i = open.length - 1; i >= 0; i--) { const pts = open[i].points; let touch = false; for (let j = 0; j < pts.length && !touch; j++) { const a = pts[j], b = pts[(j + 1) % pts.length], c = centroidOf(pts); for (let t = 0.05; t < 1 && !touch; t += 0.1) { const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t, d = Math.hypot(x - c.x, y - c.y) || 1; if (P.outside(x + (x - c.x) / d * 1.2, y + (y - c.y) / d * 1.2)) touch = true; } } if (!touch) open.splice(i, 1); }
  if (!open.length) return [];
  const inOpen = p => open.some(r => inPoly(p, r.points)), out0 = P.outside, out = [];
  P.outside = (x, y) => out0(x, y) || inOpen({ x, y });
  // each wall sampled along its length: the stretches with open air on one side and outside on the other are railings / beams
  // (a house wall running on past the house along the deck is cut where the deck starts)
  const keep = [], owner = [];
  P.walls.forEach((w, i) => { const L0 = hyp(w.b.x - w.a.x, w.b.y - w.a.y) || 1, n = { x: -(w.b.y - w.a.y) / L0, y: (w.b.x - w.a.x) / L0 }, o = (w.t || 0.4) / 2 + 0.6;
    const N = Math.max(2, Math.ceil(L0 / 0.5)), rail = [];
    for (let j = 0; j < N; j++) { const f = (j + 0.5) / N, c = { x: w.a.x + (w.b.x - w.a.x) * f, y: w.a.y + (w.b.y - w.a.y) * f }, p1 = { x: c.x + n.x * o, y: c.y + n.y * o }, p2 = { x: c.x - n.x * o, y: c.y - n.y * o };
      rail.push(P.outside(p1.x, p1.y) && P.outside(p2.x, p2.y) && (inOpen(p1) || inOpen(p2))); }
    let j = 0; while (j < N) { let k = j; while (k < N && rail[k] === rail[j]) k++; const f0 = j / N, f1 = k / N, seg = { ...w, a: { x: w.a.x + (w.b.x - w.a.x) * f0, y: w.a.y + (w.b.y - w.a.y) * f0 }, b: { x: w.a.x + (w.b.x - w.a.x) * f1, y: w.a.y + (w.b.y - w.a.y) * f1 } };
      if (rail[j]) out.push({ type: 'wall', length: Math.round((f1 - f0) * L0 * 10) / 10, sheet: s.number, why: 'a porch / deck railing or beam line (open air on both sides)' });
      else if ((f1 - f0) * L0 >= 0.3) { owner.push({ i, f0, f1 }); keep.push(seg); }
      j = k; } });
  const where = o => { const w = P.walls[o.wall]; if (!w || !o.at) return -1; const L0 = hyp(w.b.x - w.a.x, w.b.y - w.a.y) || 1, f = ((o.at.x - w.a.x) * (w.b.x - w.a.x) + (o.at.y - w.a.y) * (w.b.y - w.a.y)) / (L0 * L0); let best = -1, bd = 1.5 / L0; owner.forEach((q, qi) => { if (q.i !== o.wall) return; const d = f < q.f0 ? q.f0 - f : f > q.f1 ? f - q.f1 : 0; if (d <= bd) { bd = d; best = qi; } }); return best; };
  P.openings = (P.openings || []).map(o => ({ ...o, wall: where(o) })).filter(o => o.wall >= 0); P.walls = keep;
  P.rooms = P.rooms.filter(r => { if (!open.includes(r)) return true; out.push({ type: 'room', name: r.name || 'porch / deck', sheet: s.number, why: 'a porch / deck (open air) — not floor area' }); return false; });
  P.openAir = open.map(r => ({ points: r.points, name: r.name || '' }));
  return out;
}
function inPoly(p, pts) { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const a = pts[i], b = pts[j]; if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) c = !c; } return c; }
function distToSeg(p, w) { const dx = w.b.x - w.a.x, dy = w.b.y - w.a.y, L2 = dx * dx + dy * dy || 1e-9, t = Math.max(0, Math.min(1, ((p.x - w.a.x) * dx + (p.y - w.a.y) * dy) / L2)); return hyp(p.x - w.a.x - dx * t, p.y - w.a.y - dy * t); }
function isExteriorish(P, w) { if (!P.outside) return false; const L = hyp(w.b.x - w.a.x, w.b.y - w.a.y) || 1, n = { x: -(w.b.y - w.a.y) / L, y: (w.b.x - w.a.x) / L }, m = { x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 }, o = (w.t || 0.4) / 2 + 0.6; return P.outside(m.x + n.x * o, m.y + n.y * o) !== P.outside(m.x - n.x * o, m.y - n.y * o); }
export function applyOpeningAnswer(o, a) {
  if (a === 'window') { o.type = 'window'; o.cased = false; }
  else if (a === 'door' || a === 'slider') { o.type = 'door'; o.cased = false; if (a === 'slider') o.slider = true; }
  else { o.type = 'door'; o.cased = true; o.casedOk = true; }
}
function suggestRoomName(r, rooms) {
  const xs = r.points.map(p => p.x), ys = r.points.map(p => p.y), bw = Math.max(...xs) - Math.min(...xs), bh = Math.max(...ys) - Math.min(...ys);
  if (r.area < 30) return 'Closet';
  if (Math.min(bw, bh) <= 5.5 && Math.max(bw, bh) / Math.max(0.1, Math.min(bw, bh)) >= 2.4) return 'Hall';
  if (r.area <= 60) return 'Small room';   /* + ROUND 5 */
  return 'Room';
}
// a sheet plan (sheet feet) into the building frame through m (sheet points → building feet)
function planToFrame(P, m, k) {
  const T = p => xf(m, p.x / k, p.y / k), r3 = v => Math.round(v * 1000) / 1000, R = p => ({ x: r3(p.x), y: r3(p.y) });
  const walls = P.walls.map(w => ({ ...w, a: R(T(w.a)), b: R(T(w.b)), wherePt: { x: (w.a.x + w.b.x) / 2 / k, y: (w.a.y + w.b.y) / 2 / k } }));
  const fr = findRooms(walls, { minArea: 12, bridge: true });
  const rooms = P.rooms.map(r => { const pts = r.points.map(p => R(T(p))); if (r.labelAt) r = { ...r, at: T(r.labelAt) }; if (r.unitAt) r = { ...r, unitAt: T(r.unitAt) }; const c = pts.reduce((a, p) => ({ x: a.x + p.x / pts.length, y: a.y + p.y / pts.length }), { x: 0, y: 0 }); return { ...r, points: pts, c, wherePt: { x: (r.points.reduce((a, p) => a + p.x, 0) / r.points.length) / k, y: (r.points.reduce((a, p) => a + p.y, 0) / r.points.length) / k } }; });
  const openings = P.openings.map(o => { const w = P.walls[o.wall], L = hyp(w.b.x - w.a.x, w.b.y - w.a.y), u = { x: (w.b.x - w.a.x) / L, y: (w.b.y - w.a.y) / L }; const at = { x: w.a.x + u.x * o.c, y: w.a.y + u.y * o.c }; return { ...o, at: T(at), wherePt: { x: at.x / k, y: at.y / k } }; });
  return { walls, openings, rooms, outside: fr.outside, doorBridges: (P.doorBridges || []).map(d => ({ a: R(T(d.a)), b: R(T(d.b)) })), columns: (P.columns || []).map(c => ({ ...T(c), w: c.w, h: c.h })), shift: { x: 0, y: 0 }, confidence: P.confidence };
}

function mergeSpecs(sheets) {
  const all = { rooms: [], doors: [], windows: [], notes: {}, from: {} };
  sheets.forEach(s => {
    const sp = s.spec; if (!sp) return;
    sp.rooms.forEach(r => all.rooms.push({ ...r, sheet: s.number }));
    sp.doors.forEach(r => all.doors.push({ ...r, sheet: s.number }));
    sp.windows.forEach(r => all.windows.push({ ...r, sheet: s.number }));
    const cm = s.commercial;   /* + AUTOTAKEOFF: a commercial schedule fills what the residential reader did not */
    if (cm && !sp.rooms.length) cm.rooms.forEach(r => all.rooms.push({ ...r, sheet: s.number }));
    if (cm && !sp.doors.length) cm.doors.forEach(r => all.doors.push({ ...r, sheet: s.number }));
    Object.entries(sp.notes).forEach(([k, v]) => { if (!all.notes[k]) { all.notes[k] = v; all.from[k] = s.number; } });
  });
  return all;
}
// "ALL CEILINGS 9'-0" A.F.F." in the general notes
/** "CEILING HEIGHT" printed beside a dimension on a section → { h, sheet, level, text } (the level named in the label, else the
 *  lowest floor — a section's ceiling dimension is taken from its bottom floor line). One value only: several different → null. */
export function sectionCeiling(sheets) {
  const found = [];
  for (const s of sheets) for (const t of s.texts) {
    const u = t.text.toUpperCase().trim(); if (!/^(?:(\w+)\s+(?:FLOOR|LEVEL)\s+)?(?:CEILING|CLG\.?)\s*(?:HEIGHT|HT\.?)$/.test(u)) continue;
    let best = null, bd = Infinity;
    s.texts.forEach(v => { if (v === t) return; const m = v.text.trim().match(/^(\d+\s*'\s*-?\s*\d+(?:\s+\d+\/\d+)?\s*"?)$/); if (!m) return; const h = parseDim(m[1]); if (!(h > 6 && h < 20)) return;
      const d = Math.hypot(v.x - t.x, v.y - t.y); if (d < Math.max(60, (t.h || 8) * 8) && d < bd) { bd = d; best = { h, v }; } });
    if (best) found.push({ h: best.h, sheet: s.number, level: /\b(2ND|SECOND|UPPER)\b/.test(u) ? 2 : /\b(3RD|THIRD)\b/.test(u) ? 3 : 1, text: t.text.trim() + ' ' + best.v.text.trim() });
  }
  const vals = [...new Set(found.map(f => f.h.toFixed(4) + '@' + f.level))];
  return vals.length === 1 ? found[0] : null;
}
function noteCeiling(sheets) {
  for (const s of sheets) for (const t of s.texts) {
    const m = t.text.toUpperCase().match(/CEILINGS?\s+(?:HEIGHTS?\s+)?(?:ARE\s+|AT\s+|TO\s+BE\s+)?(\d+\s*'\s*-?\s*\d*\s*"?)\s*(?:A\.?F\.?F\.?)?(\s+UNLESS|\s+U\.?N\.?O)?/);
    if (m) { const h = parseDim(m[1]); if (h > 6 && h < 30) return { h, sheet: s.number, text: t.text.trim().slice(0, 80), unless: !!m[2] }; }
  }
  return null;
}
function scheduleQuestions(out, levels, questions, answers) {
  const sp = out.spec;
  // the same mark twice with different sizes
  [['door', sp.doors], ['window', sp.windows]].forEach(([kind, rows]) => {
    const by = new Map(); rows.forEach(r => { if (!r.mark) return; const k = r.mark.toUpperCase(); (by.get(k) || by.set(k, []).get(k)).push(r); });
    by.forEach((list, mark) => { const sizes = [...new Set(list.map(r => (r.size || '') + (r.type || '')))]; if (sizes.length > 1) Q(questions, { kind: 'conflict', sheet: [...new Set(list.map(r => r.sheet))].join(' / '), key: kind + mark, text: `${kind === 'door' ? 'Door' : 'Window'} ${mark} is in the schedules twice, differently: ${list.map(r => `${r.size || ''} ${r.type || ''} (${r.sheet})`).join(' vs. ')}.`, suggestion: { label: `${list[0].size || ''} ${list[0].type || ''}`.trim(), value: 0 }, choices: list.map((r, i) => ({ label: `${r.size || ''} ${r.type || ''} (${r.sheet})`, value: i })) }); });
  });
  // tags on the plans vs. schedule rows
  const marksOnPlans = new Set();
  levels.forEach(L => L.sheet.texts.forEach(t => marksOnPlans.add(t.text.toUpperCase())));
  [['door', sp.doors], ['window', sp.windows]].forEach(([kind, rows]) => {
    const missing = rows.filter(r => r.mark && !marksOnPlans.has(String(r.mark).toUpperCase()));
    if (missing.length && levels.length) Q(questions, { kind: 'schedule', sheet: [...new Set(missing.map(r => r.sheet))].join(' / '), key: kind + 'missing', text: `${missing.length} ${kind} schedule row${missing.length > 1 ? 's are' : ' is'} not tagged on any floor plan read: ${missing.map(r => r.mark).join(', ')}.`, suggestion: { label: 'They are on sheets not read (enlarged plans, other areas)', value: 'ok' }, choices: [{ label: 'That is fine (other sheets / not in this job)', value: 'ok' }, { label: 'Check the plans — tell the architect', value: 'rfi' }], quiet: false });
  });
}
function specQuestions(out, questions, answers) {
  const sp = out.spec; if (!sp) return;
  const brand = /\b(by|mfr|manufacturer|model|series|sherwin|benjamin|mohawk|shaw|armstrong|usg|daltile|interface|marvin|andersen|pella|jeld|masonite|kawneer|ykk|tarkett|mannington|johnsonite|roppe)\b/i;
  const groups = [['finish', sp.rooms.flatMap(r => ['floor', 'base', 'wall', 'ceiling'].map(f => r[f]).filter(Boolean))], ['door', sp.doors.map(r => [r.type, r.material].filter(Boolean).join(' '))], ['window', sp.windows.map(r => [r.type, r.material].filter(Boolean).join(' '))]];
  groups.forEach(([kind, list]) => {
    const vague = [...new Set(list.map(x => x.trim().toUpperCase()).filter(x => x && !brand.test(x) && !/^(NONE|N\/A|-+|EXIST\w*)$/.test(x)))];
    if (!vague.length) return;
    Q(questions, { kind: 'spec', sheet: [...new Set((kind === 'finish' ? sp.rooms : kind === 'door' ? sp.doors : sp.windows).map(r => r.sheet))].join(' / '), key: kind, text: `The ${kind === 'finish' ? 'room finish' : kind} schedule names no manufacturer or product for: ${vague.join(', ')}.`, suggestion: { label: 'Use the closest catalog products (listed on each room / door as “from plans”)', value: 'catalog' }, choices: [{ label: 'Use the closest catalog products', value: 'catalog' }, { label: 'Ask the architect (RFI) — keep them flagged', value: 'rfi' }], items: vague });
  });
}

/* + ROUND 5: each discipline's legend symbols counted on its floor plans — per floor, the view showing it most (typical /
   enlarged unit views are left out: they repeat a floor). The marks are dropped from the sheets once counted. */
export function symbolCounts(sheets) {
  const out = [];
  SYM_DISC.forEach(d => {
    const legends = sheets.filter(s => s.disc === d && s.legend && s.legend.length), plans = sheets.filter(s => s.disc === d && s.prims);
    if (!legends.length) return;
    const entries = []; legends.forEach(s => s.legend.forEach(e => { if (!entries.some(x => x.desc === e.desc)) entries.push({ ...e, sheet: s.number }); }));
    entries.forEach(e => {
      const per = new Map(), skipped = new Set();
      plans.forEach(s => { const c = countOnSheet(s.prims, e, s, t => levelFromText(String(t).toUpperCase())); if (!c) return;
        c.byView.forEach(v => { if (v.skipped) { skipped.add(s.number + ' ' + v.title); return; } const lv = v.level ?? s.level ?? 1, cur = per.get(lv); if (!cur || v.n > cur.n) per.set(lv, { n: v.n, sheet: s.number, title: v.title }); }); });
      const rows = [...per.entries()].sort((a, b) => a[0] - b[0]);
      out.push({ disc: d, desc: e.desc, kind: e.kind, legendSheet: e.sheet, n: e.kind === 'other' ? null : rows.reduce((a, [, v]) => a + v.n, 0), per: rows.map(([lv, v]) => `floor ${lv}: ${v.n} (${v.sheet}${v.title ? ' — ' + v.title : ''})`), sheets: [...new Set(rows.map(([, v]) => v.sheet))], skipped: [...skipped] });
    });
  });
  sheets.forEach(s => { delete s.prims; });
  return out;
}
// ---------------------------------------------------------------- discipline layers on the building
function buildLayers(sheets, levels, gridFt, baseBox, questions, answers, foot) {
  const layers = {};
  const lvOf = s => { const n = s.level; if (s.kind === 'foundation') return levels.length ? levels[0].n : 1; if (n == null) return /ROOF/i.test(s.title) ? 'roof' : (levels.length ? levels[0].n : 1); return n; };
  const fits = alignPlan(sheets.filter(s => s.layer && s.layer.disc !== 'A' && !s.mAnswer), levels, gridFt, lvOf);
  sheets.filter(s => s.layer && s.layer.disc !== 'A').forEach(s => {
    const k = s.scale.ftPerPt, d = s.layer.disc || s.disc;
    let a = null;
    if (s.mAnswer) a = { m: s.mAnswer, by: 'points' };
    /* + AUTOTAKEOFF round 4: the walls / grid decision made for every sheet up front (alignPlan) */
    if (!a && fits.has(s)) a = fits.get(s);
    if (!a && gridFt && s.grid && s.grid.xs.length + s.grid.ys.length + (s.grid.loose || []).length >= 3) a = alignByGrid(gridFt, s.grid, k);   // + AUTOTAKEOFF: bubbles alone count
    if (!a && baseBox && s.layer.items.some(i => i.type === 'building')) { const b = s.layer.items.find(i => i.type === 'building'); a = alignByOutline(baseBox, { x0: Math.min(...b.pts.map(p => p[0])), y0: Math.min(...b.pts.map(p => p[1])), x1: Math.max(...b.pts.map(p => p[0])), y1: Math.max(...b.pts.map(p => p[1])) }, k); }
    if (!a && baseBox && s.box) a = alignByOutline(baseBox, s.box, k);
    const L = layers[d] = layers[d] || { disc: d, items: [], sheets: [], counts: {}, notes: [] };
    if (!a) {
      const q = Q(questions, { kind: 'align', sheet: s.number, page: s.i, text: `${s.number} “${s.title}” (${DISC_NAME[d]}) could not be lined up with the floor plans — no matching grid lines or building outline.`, suggestion: null, choices: [{ label: 'Line it up by two points (in the review)', value: 'points' }, { label: 'Leave this sheet out of the model', value: 'skip' }] });
      L.sheets.push({ number: s.number, title: s.title, page: s.i, aligned: false, q: q && q.id });
      return;
    }
    s.m = a.m; s.alignBy = a.by;
    L.sheets.push({ number: s.number, title: s.title, page: s.i, aligned: true, by: a.by, residual: a.residual });
    const lv = lvOf(s);
    const T = p => xf(a.m, p.x, p.y);
    s.layer.items.forEach(it => {
      const o = { ...it, level: lv, sheet: s.number };
      if (it.x != null) Object.assign(o, T(it));
      if (it.a) { o.a = T(it.a); o.b = T(it.b); }
      if (it.pts) o.pts = it.pts.map(p => { const q = T({ x: p[0], y: p[1] }); return [q.x, q.y]; });
      if (it.w != null && it.type !== 'duct') { o.w = it.w; o.h = it.h; }
      // + AUTOTAKEOFF: a building discipline's item outside the footprint is parked, not drawn floating (site sheets reach past it)
      if (foot && !['C', 'L'].includes(d) && it.type !== 'building' && !itemInside(o, foot)) { (L.notPlaced = L.notPlaced || []).push({ type: o.type, tag: o.tag || o.label || '', sheet: s.number, why: 'outside the building on its sheet (a detail, legend or callout)' }); return; }
      L.items.push(o);
    });
    Object.entries(s.layer.counts).forEach(([k2, v]) => { L.counts[k2] = (L.counts[k2] || 0) + v; });
    ['slab', 'joists', 'contFooting'].forEach(f => { if (s.layer[f] != null) L[f] = s.layer[f]; });
  });
  if (gridFt) { layers.S = layers.S || { disc: 'S', items: [], sheets: [], counts: {}, notes: [] }; layers.S.grid = gridFt; }
  // columns drawn on the architectural plans too (when there are no structural sheets)
  if (levels.length && (!layers.S || !layers.S.items.some(i => i.type === 'column'))) {
    const cols = levels[0].plan.columns || [];
    if (cols.length) { layers.S = layers.S || { disc: 'S', items: [], sheets: [], counts: {}, notes: [] }; cols.forEach(c => layers.S.items.push({ type: 'column', x: c.x, y: c.y, w: c.w, h: c.h, level: levels[0].n, sheet: levels[0].sheet.number })); }
  }
  // + AUTOTAKEOFF: a filled square on a structural sheet is a column only on a grid line or in a wall (hold-down / strap / tag
  // symbols are filled squares too, in clusters beside the walls): the others are parked as "not placed" (check)
  if (layers.S && levels.length) {
    const near = (v, list) => list.some(g => Math.abs(g - v) < 1.5);
    const gx = gridFt ? gridFt.xs.map(g => g.x) : [], gy = gridFt ? gridFt.ys.map(g => g.y) : [];
    const walls = new Map(levels.map(L => [L.n, L.plan.walls]));
    const inWall = c => (walls.get(c.level) || levels[0].plan.walls).some(w => distToSeg(c, w) < (w.t || 0.5) / 2 + 0.4);
    layers.S.items = layers.S.items.filter(c => {
      if (c.type !== 'column' || near(c.x, gx) || near(c.y, gy) || inWall(c)) return true;
      (layers.S.notPlaced = layers.S.notPlaced || []).push({ type: 'column', sheet: c.sheet, why: 'a filled square not on a grid line or in a wall (a hold-down / tag symbol?) — check' });
      return false;
    });
  }
  // de-duplicate (the same column on the foundation and every framing plan is one column, all floors)
  if (layers.S) {
    const seen = []; layers.S.items = layers.S.items.filter(i => { if (i.type !== 'column') return true; const d = seen.find(c => hyp(c.x - i.x, c.y - i.y) < 1); if (d) { d.levels = [...new Set([...(d.levels || [d.level]), i.level])]; return false; } i.levels = [i.level]; seen.push(i); return true; });
  }
  return layers;
}

// ---------------------------------------------------------------- + AUTOTAKEOFF round 4: dangling wall ends past the building edge
/**
 * plans: every level's plan (building feet), 3+ levels. The edge the levels agree on (the median of each level's 3rd–97th percentile
 * box). A wall with a FREE end (touching no other wall) past that edge by > 3 ft is cut back to the outermost wall it meets inside the
 * edge, or dropped if it meets none; rooms whose center is then outside the level's walls are dropped. Walls joined at both ends
 * (a real, larger ground floor) are never touched. Mutates the plans → per level [{ type, length, why }].
 */
/* + AUTOTAKEOFF round 4 */
/** Find a level's rooms again on its walls as they now stand. Gaps up to the level's wall thickness (the thickest tenth of its
 *  wall length, 6" to 1'-6") are closed, and door gaps the plan read found (a swing spanning the gap). Names come from the
 *  first read's rooms whose label falls inside. m: the plan sheet's matrix (sheet points → feet), for "where on the sheet".
 *  → { before, after, gaps, doors, thick } */
export function reroom(P, old = [], m = null) {
  if (!P.walls.length) return { before: P.rooms.length, after: P.rooms.length, gaps: 0, doors: 0 };
  const tl = P.walls.map(w => [w.t || 0.4, hyp(w.b.x - w.a.x, w.b.y - w.a.y)]).sort((a, b) => a[0] - b[0]), tot = tl.reduce((s, x) => s + x[1], 0);
  let acc = 0, thick = 0.5; for (const [t, l] of tl) { acc += l; if (acc >= tot * 0.9) { thick = t; break; } }
  thick = Math.min(1.5, Math.max(0.5, thick));
  const fr = findRooms(P.walls, { minArea: 12, bridge: { minT: thick }, extra: (P.doorBridges || []).map(d => ({ ...d, t: 0.1 })) });
  const det = m ? m[0] * m[3] - m[1] * m[2] : 0, inv = det ? p => ({ x: (m[3] * (p.x - m[4]) - m[2] * (p.y - m[5])) / det, y: (-m[1] * (p.x - m[4]) + m[0] * (p.y - m[5])) / det }) : null;
  const before = P.rooms.length;
  P.rooms = fr.rooms.map(r => { const c = centroid(r.points), o = old.find(o => o.named && o.nameSrc !== 'unit tag' && o.at && inPoly(o.at, r.points));
    const u = old.find(o => o.unit && o.unitAt && inPoly(o.unitAt, r.points));   /* + ROUND 5: unit tags (UNIT 2825-3) carry over */
    const base = { ...r, c, wherePt: inv ? inv(c) : undefined, ...(u ? { unit: u.unit, unitAt: u.unitAt } : {}) };
    if (o) return { ...base, name: o.name, named: true, no: o.no, labelAt: o.labelAt, at: o.at };
    if (u) return { ...base, name: 'Unit ' + u.unit, named: true, nameSrc: 'unit tag', at: u.unitAt };
    const g = suggestRoomName(r, fr.rooms);
    return { ...base, name: g, named: false, ...(g !== 'Room' ? { nameGuess: 'by size / shape — no label on the plan' } : {}) }; });
  P.outside = fr.outside;
  return { before, after: P.rooms.length, gaps: fr.bridges.filter(b => b.why === 'gap').length, doors: (P.doorBridges || []).length + fr.bridges.filter(b => b.why === 'door').length, thick };
}
export function trimDangling(plans, margin = 3) {
  const out = plans.map(() => []); if (plans.length < 3) return out;
  const joinedAt = (W, p, j) => W.some((q, k) => k !== j && segDist(p, q.a, q.b) <= Math.max(0.6, (q.t || 0.5) / 2 + 0.3));
  const boxes = plans.map(P => { const W = P.walls || [], J = W.filter((w, j) => hyp(w.b.x - w.a.x, w.b.y - w.a.y) >= 12 && joinedAt(W, w.a, j) && joinedAt(W, w.b, j)); return J.length >= 4 ? extentOf(J, 0) : null; }).filter(Boolean);
  if (boxes.length < 3) return out;   /* the edge: each level's long walls joined at both ends, full extent */
  const med = k => { const v = boxes.map(b => b[k]).sort((a, b) => a - b); return v[Math.floor(v.length / 2)]; };
  const E = { x0: med('x0') - margin, x1: med('x1') + margin, y0: med('y0') - margin, y1: med('y1') + margin }, inE = p => p.x >= E.x0 && p.x <= E.x1 && p.y >= E.y0 && p.y <= E.y1;
  plans.forEach((P, li) => {
    const W = P.walls, touches = (p, j) => W.some((q, k) => k !== j && segDist(p, q.a, q.b) <= Math.max(0.6, (q.t || 0.5) / 2 + 0.3));
    const drop = new Set();
    W.forEach((w, j) => {
      ['a', 'b'].forEach(end => {
        const p = w[end], o = w[end === 'a' ? 'b' : 'a'];
        if (inE(p) || touches(p, j)) return;
        const L = hyp(o.x - p.x, o.y - p.y); if (L < 0.5) return; const u = { x: (o.x - p.x) / L, y: (o.y - p.y) / L };
        let cut = null;   // the first point along p→o (from the free end) where another wall meets it, inside the edge
        W.forEach((q, k) => { if (k === j) return; [q.a, q.b, crossAt(w, q)].forEach(r => { if (!r || !inE(r)) return; const s = (r.x - p.x) * u.x + (r.y - p.y) * u.y, off = Math.abs((r.x - p.x) * u.y - (r.y - p.y) * u.x); if (s > 0.2 && s < L - 0.2 && off <= Math.max(0.6, (q.t || 0.5) / 2 + 0.3) && (cut == null || s < cut)) cut = s; }); });
        if (cut == null) { if (!inE({ x: (p.x + o.x) / 2, y: (p.y + o.y) / 2 })) drop.add(j); return; }   /* a loose piece mostly past the edge is dropped */
        const np = { x: p.x + u.x * cut, y: p.y + u.y * cut }; out[li].push({ type: 'wall end', length: Math.round(cut * 10) / 10, why: 'a loose wall end past the building edge — cut back to the wall it meets' });
        if (end === 'a') { P.openings.forEach(op => { if (op.wall === j && op.c != null) op.c -= cut; }); w.a = np; } else w.b = np;
      });
    });
    if (drop.size) { drop.forEach(j => out[li].push({ type: 'wall', length: Math.round(hyp(W[j].b.x - W[j].a.x, W[j].b.y - W[j].a.y) * 10) / 10, why: 'a loose wall past the building edge' }));
      const keep = new Map(), ws = []; W.forEach((w, j) => { if (!drop.has(j)) { keep.set(j, ws.length); ws.push(w); } }); P.walls = ws;
      P.openings = P.openings.filter(op => keep.has(op.wall)).map(op => ({ ...op, wall: keep.get(op.wall) })); }
    P.openings = P.openings.filter(op => { const w = P.walls[op.wall]; if (!w || op.c == null) return true; const L = hyp(w.b.x - w.a.x, w.b.y - w.a.y); return op.c >= 0 && op.c <= L; });
    if (out[li].length) { const B = footprintOf([P], 1); if (B) P.rooms = P.rooms.filter(r => { const c = r.c || centroid(r.points); const ok = c.x >= B.x0 && c.x <= B.x1 && c.y >= B.y0 && c.y <= B.y1; if (!ok) out[li].push({ type: 'room', name: r.name || '', why: 'outside the walls once loose ends were cut' }); return ok; }); }
  });
  return out;
}
function segDist(p, a, b) { const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy; if (L2 < 1e-9) return hyp(p.x - a.x, p.y - a.y); const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2)); return hyp(p.x - a.x - t * dx, p.y - a.y - t * dy); }
function crossAt(w, q) { const d1 = { x: w.b.x - w.a.x, y: w.b.y - w.a.y }, d2 = { x: q.b.x - q.a.x, y: q.b.y - q.a.y }, den = d1.x * d2.y - d1.y * d2.x; if (Math.abs(den) < 1e-9) return null;
  const s = ((q.a.x - w.a.x) * d2.y - (q.a.y - w.a.y) * d2.x) / den, u = ((q.a.x - w.a.x) * d1.y - (q.a.y - w.a.y) * d1.x) / den; return s >= 0 && s <= 1 && u >= -0.02 && u <= 1.02 ? { x: w.a.x + d1.x * s, y: w.a.y + d1.y * s } : null; }
function centroid(pts) { return { x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length }; }
// ---------------------------------------------------------------- + AUTOTAKEOFF: the footprint and what is not placed
// the building's footprint (feet): where most of the wall length is (the 3rd–97th percentile on each axis, all levels), plus a margin
export function footprintOf(plans, margin = 6) {
  const W = []; plans.forEach(P => (P && P.walls || []).forEach(w => { const L = hyp(w.b.x - w.a.x, w.b.y - w.a.y); if (L > 0.3) W.push({ x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2, L }); }));
  if (W.length < 8) return null;
  const tot = W.reduce((a, w) => a + w.L, 0);
  const q = (key, f) => { const s = W.slice().sort((a, b) => a[key] - b[key]); let acc = 0; for (const w of s) { acc += w.L; if (acc >= tot * f) return w[key]; } return s[s.length - 1][key]; };
  return { x0: q('x', 0.03) - margin, x1: q('x', 0.97) + margin, y0: q('y', 0.03) - margin, y1: q('y', 0.97) + margin };
}
const inBox = (b, p) => p.x >= b.x0 && p.x <= b.x1 && p.y >= b.y0 && p.y <= b.y1;
function itemInside(o, b) {
  if (o.x != null) return inBox(b, o);
  if (o.a) return inBox(b, o.a) || inBox(b, o.b);
  if (o.pts && o.pts.length) return o.pts.some(p => inBox(b, { x: p[0], y: p[1] }));
  return true;
}
/** P (a level's plan in building feet) → walls / openings / rooms / columns outside box removed; → the list of what was parked */
export function parkOutside(P, b, sheet) {
  const out = [], keep = new Map(), walls = [];
  P.walls.forEach((w, i) => { const m = { x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 }; if (inBox(b, m)) { keep.set(i, walls.length); walls.push(w); } else out.push({ type: 'wall', length: Math.round(hyp(w.b.x - w.a.x, w.b.y - w.a.y) * 10) / 10, sheet, why: 'outside the building outline on its sheet' }); });
  const openings = P.openings.filter(o => keep.has(o.wall)).map(o => ({ ...o, wall: keep.get(o.wall) }));
  P.openings.filter(o => !keep.has(o.wall)).forEach(o => out.push({ type: o.type || 'opening', sheet, why: 'in a wall outside the building outline' }));
  const rooms = P.rooms.filter(r => { const ok = inBox(b, r.c || r.points[0]); if (!ok) out.push({ type: 'room', name: r.name || '', sheet, why: 'outside the building outline' }); return ok; });
  const columns = (P.columns || []).filter(c => { const ok = inBox(b, c); if (!ok) out.push({ type: 'column', sheet, why: 'outside the building outline' }); return ok; });
  Object.assign(P, { walls, openings, rooms, columns });
  return out;
}

/**
 * A level's walls against the wall layers (A-WALL / I-WALL) of other sheets of the same level (MEP / FP backgrounds, RCP, structure),
 * each lined up with the plan on the grid (s.m). A wall with a backing line along it is confirmed; when enough of the plan is backed
 * (≥ 35 % of the walls, ≥ 150 ft of backing) a wall nothing backs is DOUBTFUL: taken out of the walls (not counted) and kept in
 * L.doubtful to be drawn faint. Without layered sheets nothing changes. → { confirmed, doubtful, sheets, backingFt } | null
 */
/**
 * Line a layer plan (walls in sheet-scaled feet: x·k) up with a level's walls (building feet) by its walls: the shift that puts the most
 * length of long vertical walls on vertical walls (x) and horizontal on horizontal (y), voted in ¼ ft bins. → { m, dx, dy, score } or null
 * (score = the share of the layer's long walls that land on a plan wall; under 0.5 → null: not the same drawing).
 */
export function alignByWalls(base, lay, k, minScore = 0.5) {
  const long = (W, vert) => W.filter(w => { const dx = Math.abs(w.b.x - w.a.x), dy = Math.abs(w.b.y - w.a.y); return (vert ? dx < 0.05 * dy : dy < 0.05 * dx) && Math.max(dx, dy) >= 6; });
  const vote = (A, B, ax) => { const bins = new Map(); A.forEach(a => B.forEach(b => { const d = (a.a[ax] + a.b[ax]) / 2 - (b.a[ax] + b.b[ax]) / 2, key = Math.round(d * 4); const wgt = Math.min(hyp(a.b.x - a.a.x, a.b.y - a.a.y), hyp(b.b.x - b.a.x, b.b.y - b.a.y)); bins.set(key, (bins.get(key) || 0) + wgt); }));
    let bk = null, bv = -1; bins.forEach((v, key) => { const s = v + (bins.get(key - 1) || 0) * 0.5 + (bins.get(key + 1) || 0) * 0.5; if (s > bv) { bv = s; bk = key; } }); if (bk == null) return null;
    let sw = 0, sd = 0; A.forEach(a => B.forEach(b => { const d = (a.a[ax] + a.b[ax]) / 2 - (b.a[ax] + b.b[ax]) / 2; if (Math.abs(d - bk / 4) <= 0.4) { const wgt = Math.min(hyp(a.b.x - a.a.x, a.b.y - a.a.y), hyp(b.b.x - b.a.x, b.b.y - b.a.y)); sw += wgt; sd += wgt * d; } }));
    return sw ? Math.round(sd / sw * 100) / 100 : bk / 4; };
  const bv = long(base, true), bh = long(base, false), lv = long(lay, true), lh = long(lay, false);
  if (bv.length < 4 || bh.length < 4 || lv.length < 4 || lh.length < 4) return null;
  const dx = vote(bv, lv, 'x'), dy = vote(bh, lh, 'y'); if (dx == null || dy == null) return null;
  const moved = lv.concat(lh).map(w => ({ a: { x: w.a.x + dx, y: w.a.y + dy }, b: { x: w.b.x + dx, y: w.b.y + dy }, t: w.t }));
  const score = moved.filter(w => backedBy(w, base)).length / moved.length;
  return score >= minScore ? { m: [k, 0, 0, k, dx, dy], dx, dy, score: Math.round(score * 100) / 100 } : null;
}
/** a wall with a parallel line of `lines` (plan feet) along ≥ half of it, within its thickness + 0.6 ft */
/** the box around a set of walls, grown by m ft (null for no walls) */
export function extentOf(walls, m = 0) { const P = (walls || []).flatMap(w => [w.a, w.b]); if (!P.length) return null; return { x0: Math.min(...P.map(p => p.x)) - m, x1: Math.max(...P.map(p => p.x)) + m, y0: Math.min(...P.map(p => p.y)) - m, y1: Math.max(...P.map(p => p.y)) + m }; }
export const inExtent = (p, b) => p.x >= b.x0 && p.x <= b.x1 && p.y >= b.y0 && p.y <= b.y1;
/**
 * Roof pitch from a PRINTED slope ratio only ("6:12", "8/12", '6" / 12"', "4 IN 12") on roof / elevation / section sheets or next
 * to the words ROOF / PITCH / SLOPE. → { rise, sheet, text } (the most-printed ratio) or null — never a default pitch.
 */
export function roofPitchFrom(sheets) {
  const re = /(?:^|[^\d.\/])(\d{1,2}(?:\.\d+)?)\s*(?:"|''|IN\.?)?\s*(?::|\/|\bIN\b)\s*12\s*(?:"|''|IN\.?)?(?![\d\/-])/i, votes = new Map();
  (sheets || []).forEach(s => {
    const roofy = /ROOF|ELEVATION|SECTION/i.test(String(s.title || '')), T = s.texts || [];
    T.forEach((t, i) => {
      /* + PBSWEEP: the rise per foot written as inches over a foot — 8" / 1'-0" (not a drawing scale: those use "=") */
      const m = re.exec(String(t.text || '')) || /^\s*(\d{1,2}(?:\.\d+)?)\s*(?:"|''|IN\.?)\s*\/\s*(?:1\s*'\s*-?\s*0\s*"?|12\s*")\s*$/i.exec(String(t.text || '')); if (!m) return; const rise = +m[1]; if (!(rise >= 1 && rise <= 24)) return;
      const near = /ROOF|PITCH|SLOPE/i.test(t.text) || T.slice(Math.max(0, i - 3), i + 4).some(q => /ROOF|PITCH|SLOPE/i.test(q.text) && Math.hypot((q.cx ?? q.x) - (t.cx ?? t.x), (q.cy ?? q.y) - (t.cy ?? t.y)) < 120);
      if (!roofy && !near) return; const v = votes.get(rise) || { rise, n: 0, sheet: s.number, text: String(t.text).trim().slice(0, 60) }; v.n++; votes.set(rise, v);
    });
  });
  const best = [...votes.values()].sort((a, b) => b.n - a.n)[0]; return best ? { rise: best.rise, sheet: best.sheet, text: best.text, others: [...votes.keys()].filter(r => r !== best.rise) } : null;
}
/**
 * + AUTOTAKEOFF round 4: how each discipline sheet lines up with its level — by its background walls or by the grid:
 *  1. a strong wall fit (≥ 0.75 of its walls land on the plan's walls) · 2. a good grid fit (residual ≤ 6 ft, ≥ 6 bubbles)
 *  3. a wall fit ≥ 0.5 · 4. a poor grid fit that is off the same way as sheets with a strong wall fit (same residual: the same
 *  misread bubble) → corrected by their median offset · 5. nothing here (the caller's grid / outline fallbacks).  → Map(sheet → { m, by })
 */
export function alignPlan(sheets, levels, gridFt, lvOf, gridFit = alignByGrid) {
  const R = new Map(), rows = [];
  sheets.forEach(s => { const k = s.scale && s.scale.ftPerPt; if (!k) return; const Lv = levels.find(x => x.n === lvOf(s));
    const w = s.bgLines && s.bgLines.length >= 30 && Lv && Lv.plan && Lv.plan.walls.length >= 8 ? alignByWalls(Lv.plan.walls, s.bgLines.map(q => ({ a: { x: q[0], y: q[1] }, b: { x: q[2], y: q[3] }, t: 0.3 })), k, 0.3) : null;
    const g = gridFt && s.grid && s.grid.xs.length + s.grid.ys.length + (s.grid.loose || []).length >= 3 ? gridFit(gridFt, s.grid, k, s) : null;
    rows.push({ s, k, w, g }); });
  const good = r => r.g && r.g.residual <= 6 && (r.g.inliers == null || r.g.inliers >= 6);
  rows.forEach(r => { if (r.w && r.w.score >= 0.75) R.set(r.s, { m: r.w.m, by: 'walls', score: r.w.score }); else if (good(r)) R.set(r.s, Object.assign({}, r.g, { by: r.g.by || 'grid' })); else if (r.w && r.w.score >= 0.5) R.set(r.s, { m: r.w.m, by: 'walls', score: r.w.score }); });
  const strong = rows.filter(r => r.w && r.w.score >= 0.75 && r.g && !good(r));
  rows.forEach(r => { if (R.has(r.s) || !r.g || good(r)) return;
    const same = strong.filter(x => Math.abs(x.g.residual - r.g.residual) <= 1); if (same.length < 2) return;
    const med = v => v.slice().sort((a, b) => a - b)[Math.floor(v.length / 2)], bx = med(same.map(x => x.w.m[4] - x.g.m[4])), by = med(same.map(x => x.w.m[5] - x.g.m[5]));
    R.set(r.s, { m: [r.g.m[0], r.g.m[1], r.g.m[2], r.g.m[3], r.g.m[4] + bx, r.g.m[5] + by], by: 'grid, corrected by the walls of ' + same.length + ' sheets' }); });
  return R;
}
/** a sheet's long horizontal / vertical lines (≥ 6 ft), in sheet-scaled feet, longest 2500 → [[x1,y1,x2,y2]] */
export function longLines(geom, k) {
  const out = []; (geom.segs || []).forEach(q => { const dx = Math.abs(q.x2 - q.x1) * k, dy = Math.abs(q.y2 - q.y1) * k, L = Math.max(dx, dy); if (L >= 6 && Math.min(dx, dy) < 0.03 * L) out.push([q.x1 * k, q.y1 * k, q.x2 * k, q.y2 * k, L]); });
  return out.sort((a, b) => b[4] - a[4]).slice(0, 2500).map(x => x.slice(0, 4));
}
export function backedBy(w, lines) {
  const L0 = hyp(w.b.x - w.a.x, w.b.y - w.a.y); if (L0 < 0.1) return false;
  const u = { x: (w.b.x - w.a.x) / L0, y: (w.b.y - w.a.y) / L0 }; let cover = 0;
  for (const q of lines) {
    const ql = hyp(q.b.x - q.a.x, q.b.y - q.a.y); if (ql < 0.3) continue;
    if (Math.abs(((q.b.x - q.a.x) * u.x + (q.b.y - q.a.y) * u.y) / ql) < 0.997) continue;
    const mx = (q.a.x + q.b.x) / 2 - w.a.x, my = (q.a.y + q.b.y) / 2 - w.a.y; if (Math.abs(mx * -u.y + my * u.x) > (w.t || 0.5) / 2 + (q.t || 0) / 2 + 0.6) continue;
    const s0 = (q.a.x - w.a.x) * u.x + (q.a.y - w.a.y) * u.y, s1 = (q.b.x - w.a.x) * u.x + (q.b.y - w.a.y) * u.y;
    cover += Math.max(0, Math.min(L0, Math.max(s0, s1)) - Math.max(0, Math.min(s0, s1))); if (cover >= L0 * 0.5) return true;
  }
  return false;
}
export function confirmWalls(L, sheets) {
  const P = L.plan; if (!P || !P.walls.length || !sheets.length) return null;
  const back = []; let backingFt = 0;
  sheets.forEach(s => s.ocWalls.forEach(q => { const a = xf(s.m, q[0], q[1]), b = xf(s.m, q[2], q[3]), len = hyp(b.x - a.x, b.y - a.y); if (len >= 1) { back.push({ a, b, len }); backingFt += len; } }));
  if (!back.length) return null;
  const ok = P.walls.map(w => {
    const L0 = hyp(w.b.x - w.a.x, w.b.y - w.a.y); if (L0 < 0.1) return false;
    const u = { x: (w.b.x - w.a.x) / L0, y: (w.b.y - w.a.y) / L0 }; let cover = 0;
    for (const q of back) {
      const cos = Math.abs(((q.b.x - q.a.x) * u.x + (q.b.y - q.a.y) * u.y) / q.len); if (cos < 0.997) continue;
      const mx = (q.a.x + q.b.x) / 2 - w.a.x, my = (q.a.y + q.b.y) / 2 - w.a.y; if (Math.abs(mx * -u.y + my * u.x) > (w.t || 0.5) / 2 + 0.6) continue;
      const s0 = (q.a.x - w.a.x) * u.x + (q.a.y - w.a.y) * u.y, s1 = (q.b.x - w.a.x) * u.x + (q.b.y - w.a.y) * u.y;
      cover += Math.max(0, Math.min(L0, Math.max(s0, s1)) - Math.max(0, Math.min(s0, s1))); if (cover >= L0 * 0.5) return true;
    }
    return false;
  });
  const n = ok.filter(Boolean).length, res = { confirmed: n, doubtful: 0, walls: P.walls.length, sheets: sheets.map(s => s.number), backingFt: Math.round(backingFt) };
  if (n < P.walls.length * 0.35 || backingFt < 150) { res.skipped = 'too little of the plan is backed by the other sheets — every wall kept'; return res; }
  const keep = new Map(), walls = []; L.doubtful = [];
  P.walls.forEach((w, i) => { if (ok[i]) { keep.set(i, walls.length); walls.push(w); } else L.doubtful.push({ a: w.a, b: w.b, t: w.t }); });
  P.openings = P.openings.filter(o => keep.has(o.wall)).map(o => ({ ...o, wall: keep.get(o.wall) }));
  P.walls = walls; res.doubtful = L.doubtful.length;
  return res;
}

/** levels (plans in building feet, sheet.m set) + schedule rows {no, name} → rooms get no / name from the schedule. → stats */
export function matchRooms(levels, rows) {
  const byNo = new Map(); rows.forEach(r => { const k = String(r.no || '').trim().toUpperCase(); if (k && !byNo.has(k)) byNo.set(k, r); });
  const st = { schedule: rows.length, byNumber: 0, byName: 0, planRooms: 0, tagsNoRoom: [] };
  if (!byNo.size) return st;
  const area = pts => Math.abs(pts.reduce((a, p, i) => { const q = pts[(i + 1) % pts.length]; return a + p.x * q.y - q.x * p.y; }, 0) / 2);
  levels.forEach(L => {
    const sh = L.sheet, P = L.plan; if (!sh.m || !sh.texts) return;
    st.planRooms += P.rooms.length;
    sh.texts.forEach(t => {
      const k = String(t.text || '').trim().toUpperCase(), row = byNo.get(k); if (!row) return;
      // a room tag has its name beside the number (a door mark numbered after the room does not): a word of the row's name within 4'
      const kf = (sh.scale && sh.scale.ftPerPt) || 0.1, nm = String(row.name || '').toUpperCase().replace(/[^A-Z]/g, ''), tx = t.cx ?? (t.x + (t.w || 0) / 2), ty = t.cy ?? t.y;
      if (nm && !sh.texts.some(u => u !== t && Math.hypot((u.cx ?? (u.x + (u.w || 0) / 2)) - tx, (u.cy ?? u.y) - ty) * kf < 4 && (w => w.length >= 2 && (nm.includes(w) || w.includes(nm)))(String(u.text).toUpperCase().replace(/[^A-Z]/g, '')))) return;
      const p = xf(sh.m, tx, ty);
      const r = P.rooms.filter(r => r.points && r.points.length >= 3 && inPoly(p, r.points)).sort((a, b) => area(a.points) - area(b.points))[0];
      if (!r) { st.tagsNoRoom.push(k); return; }
      if (r.schedNo) return;
      Object.assign(r, { no: k, schedNo: k, name: titleCase(row.name || r.name), named: true, nameSrc: 'schedule' }); st.byNumber++;
    });
    // then by name: a plan room named like exactly one schedule row of this floor that was not matched by number
    P.rooms.filter(r => !r.schedNo && r.named).forEach(r => {
      const n = String(r.name).toUpperCase().replace(/[^A-Z0-9]/g, ''); if (n.length < 4) return;
      const c = rows.filter(x => String(x.name || '').toUpperCase().replace(/[^A-Z0-9]/g, '') === n && String(x.no || '').startsWith(String(L.n)));
      if (c.length === 1 && !P.rooms.some(o => o.schedNo === String(c[0].no).toUpperCase())) { Object.assign(r, { no: String(c[0].no).toUpperCase(), schedNo: String(c[0].no).toUpperCase(), nameSrc: 'schedule (by name)' }); st.byName++; }
    });
  });
  st.tagsNoRoom = [...new Set(st.tagsNoRoom)];
  return st;
}

// a hatch read as walls (stairs, an "add alternate" area): diagonal pieces crossing two or more other diagonals, in a plan whose
// walls are square to each other → parked
export function dropHatch(P, sheet) {
  const ang = w => { const a = Math.atan2(w.b.y - w.a.y, w.b.x - w.a.x); return Math.abs(Math.sin(2 * a)); };   // 0 when square to the axes
  const diag = P.walls.map((w, i) => ({ w, i })).filter(o => ang(o.w) > 0.1);
  if (!diag.length || diag.length > P.walls.length * 0.3) return [];
  const cross = (p, q) => { const d = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x); return d(p.a, p.b, q.a) * d(p.a, p.b, q.b) < 0 && d(q.a, q.b, p.a) * d(q.a, q.b, p.b) < 0; };
  const drop = new Set(diag.filter(o => diag.filter(q => q !== o && cross(o.w, q.w)).length >= 2).map(o => o.i));
  if (!drop.size) return [];
  const keep = new Map(), walls = []; P.walls.forEach((w, i) => { if (!drop.has(i)) { keep.set(i, walls.length); walls.push(w); } });
  P.openings = P.openings.filter(o => keep.has(o.wall)).map(o => ({ ...o, wall: keep.get(o.wall) })); P.walls = walls;
  return [...drop].map(() => ({ type: 'wall', sheet, why: 'diagonal hatch lines (a stair / alternate area), not walls' }));
}

// ---------------------------------------------------------------- reading a PDF page by page (browser and Node)
/**
 * pdf: a pdf.js document; OPS: pdfjs OPS. Pass 1 over every page (text), pass 2 over the sheets with geometry we use.
 * opts: { from: first page (1), onPage(s, phase, i, n), thumb(page, s) → Promise, pause() → Promise (lets the page breathe),
 *         maxPages, upload, answers }. Pages are released (page.cleanup()) as soon as they are read: memory stays bounded.
 */
export async function readPdfSet(pdf, OPS, opts = {}) {
  const n = Math.min(pdf.numPages, opts.maxPages || 400), sheets = [];
  setLayerNames(await layerNamesOf(pdf));   /* + AUTOTAKEOFF: the PDF's own layers (OCGs), when the CAD export kept them */
  const list = Array.isArray(opts.pages) && opts.pages.length ? opts.pages.filter(i => i >= 1 && i <= pdf.numPages) : null;   /* + PBSHELL: one sheet (rough model) */
  for (let k = 1; k <= (list ? list.length : n); k++) {
    const i = list ? list[k - 1] : k;
    const page = await pdf.getPage(i), vp = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();
    const s = sheetFromText(i, tc.items, vp.transform, vp.width, vp.height);
    s.upload = opts.upload || ''; s.rotate = page.rotate || 0;
    if (opts.thumb) await opts.thumb(page, s);
    page.cleanup();
    sheets.push(s);
    if (opts.onPage) opts.onPage(s, 1, i, n);
    if (opts.pause) { const w = opts.pause(); if (w) await w; }
    if (opts.cancelled && opts.cancelled()) return { sheets, cancelled: true };
  }
  useIndex(sheets);
  if (opts.forceKind === 'plan') sheets.forEach(s => { s.kind = 'plan'; if (s.disc !== 'I') s.disc = 'A'; });   /* PLANEXACT: a person picked this page as the floor plan: also when its number says structural */
  else if (opts.forceKind) sheets.forEach(s => { if (!GEOM_KINDS.has(s.kind) || s.kind === 'roof') { s.kind = opts.forceKind; if (!s.disc || s.disc === 'G') s.disc = 'A'; } });   /* + PBSHELL: "this page is a floor plan" */
  const need = sheets.filter(needsGeometry);
  if (opts.first) need.sort((a, b) => opts.first(b) - opts.first(a));   // e.g. the floor plans first: a read stopped early still has walls to build
  for (let j = 0; j < need.length; j++) {
    const s = need[j], page = await pdf.getPage(s.i), vp = page.getViewport({ scale: 1 });
    const ol = await page.getOperatorList();
    if (opts.analyze) await opts.analyze(s, ol, vp.transform);
    else sheetGeometry(s, ol.fnArray, ol.argsArray, OPS, vp.transform);
    page.cleanup();
    if (opts.onPage) opts.onPage(s, 2, j + 1, need.length);
    if (opts.pause) { const w = opts.pause(); if (w) await w; }
    if (opts.cancelled && opts.cancelled()) return { sheets, cancelled: true };
  }
  return { sheets };
}

// ---------------------------------------------------------------- a revised upload: what changed
/** old / new sheet lists of one discipline (or the whole set) → { added, removed, changed, same } by sheet number. */
export function diffSheets(oldS, newS) {
  const o = new Map(oldS.map(s => [s.number || 'p' + s.i, s])), n = new Map(newS.map(s => [s.number || 'p' + s.i, s]));
  const added = [], removed = [], changed = [], same = [];
  n.forEach((s, k) => { if (!o.has(k)) added.push(k); else if (o.get(k).hash !== s.hash) changed.push(k); else same.push(k); });
  o.forEach((s, k) => { if (!n.has(k)) removed.push(k); });
  return { added, removed, changed, same };
}
export { scaleLabel, titleCase, matchProduct };

function ptInPoly(p, pts) { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const a = pts[i], b = pts[j]; if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) c = !c; } return c; }

function centroidOf(pts) { return { x: pts.reduce((a, p) => a + p.x, 0) / pts.length, y: pts.reduce((a, p) => a + p.y, 0) / pts.length }; }

/* + PBSWEEP round 3: a "wall" running along a dimension string — four or more feet-inch dimension texts sitting on its line (within
   1.6 ft of its face, between its ends) and no door / window on it — is a dimension line paired with a floor-pattern / furniture line, not a
   wall. Parked as "not placed". */
function dimensionWalls(L) {
  const P = L.plan, s = L.sheet, m = s && s.m; if (!P || !m || !P.walls || !P.walls.length) return [];
  const DIM = /^\s*\d{1,3}'\s*-?\s*\d{1,2}(\s+\d\/\d)?"\s*$/;
  const D = (s.texts || []).filter(t => DIM.test(String(t.text || ''))).map(t => ({ x: m[0] * (t.cx ?? t.x) + m[2] * (t.cy ?? t.y) + m[4], y: m[1] * (t.cx ?? t.x) + m[3] * (t.cy ?? t.y) + m[5] }));
  if (D.length < 3) return [];
  const used = new Set((P.openings || []).map(o => o.wall)), drop = new Set(), out = [];
  P.walls.forEach((w, i) => { if (used.has(i)) return; const L0 = hyp(w.b.x - w.a.x, w.b.y - w.a.y); if (L0 < 6) return;
    const n = D.filter(p => { const t = ((p.x - w.a.x) * (w.b.x - w.a.x) + (p.y - w.a.y) * (w.b.y - w.a.y)) / (L0 * L0); return t > 0.02 && t < 0.98 && segDist(p, w.a, w.b) <= (w.t || 0.4) / 2 + 1.6; }).length;
    if (n >= 4 && !used.has(i)) { drop.add(i); out.push({ type: 'wall', length: Math.round(L0 * 10) / 10, sheet: s.number, why: `a dimension line (${n} dimensions along it), not a wall`, a: w.a, b: w.b }); } });
  if (!drop.size) return out;
  const map = new Map(); P.walls.forEach((w, i) => { if (!drop.has(i)) map.set(i, map.size); });
  P.walls = P.walls.filter((w, i) => !drop.has(i)); P.openings = (P.openings || []).filter(o => map.has(o.wall)).map(o => ({ ...o, wall: map.get(o.wall) }));
  return out;
}
