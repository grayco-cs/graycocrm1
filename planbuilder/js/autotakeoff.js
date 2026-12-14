// ⚡ Auto takeoff (patch AUTOTAKEOFF): the plan-set reader's result (planreader.buildSet) → quantities per trade, the
// internal material list per trade (assembly rules = the Estimate Builder calculators' own defaults + the company's
// rules), prices only in PlanBuilder's price order, and the approval / manual / accuracy bookkeeping.
//
// Plain functions, no DOM: the CRM page runs them in the browser (autotakeoff-run.js, the drawing work in planworker.js)
// and the tests run them in Node on synthetic plan sets.
//
// Every quantity says how sure it is:
//   confidence 'blue'   — read straight from a schedule / table / stated count or height on the plans
//   confidence 'yellow' — measured from the vector drawing at its scale (or counted from it)
//   confidence null     — not known: qty is left blank (null) and the item becomes a PlanBuilder Question
// Where two methods exist (door schedule vs. door tags vs. door swings; finish-schedule rooms vs. plan rooms; a
// schedule's stated area vs. the measured room) they are compared; when they disagree the item is left blank with
// both values in item.alt and a flag — never one picked.
//
// Material lists are INTERNAL: never sent to the bid site, never shown to subs or customers (the server refuses the
// key and strips the fields: netlify/functions/_lib/autotakeoff.js). Labor is never made up (laborHours stays null
// unless the owner's Rate Book gives hours); a price is never made up (unpriced → unitPrice null, "price needed").

import { placeTagged, applyCommercial, finishResolver, needsPricing, finishLegend, gapsOf } from './commercial.js';
/* + ESTFIX5: the shared estimate-review rules (/estfix-core.js — a UMD file: the page / worker get self.GCEstFix, Node the CommonJS export) */
import * as EFNS from '../../estfix-core.js';
const EF = (typeof self !== 'undefined' && self.GCEstFix) || (EFNS && EFNS.default) || EFNS;
/* + ESTFIX6: the owner's pricing + accuracy rules (/estfix6-core.js): labor → 🔎 Sub needed, GC block only when prime, cited scope lines */
import * as E6NS from '../../estfix6-core.js';
const E6 = (typeof self !== 'undefined' && self.GCEstFix6) || (E6NS && E6NS.default) || E6NS;

export const VERSION = 1;
const r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100, hyp = Math.hypot;
const s = v => (v == null ? '' : String(v)).trim();
const low = v => s(v).toLowerCase();
const normName = v => low(v).replace(/\broom\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim();

export const TRADES = [
  ['framing', 'Framing'], ['drywall', 'Drywall'], ['insulation', 'Insulation'], ['paint', 'Paint'], ['flooring', 'Flooring'],
  ['trim', 'Base & trim'], ['doors', 'Doors'], ['windows', 'Windows'], ['ceilings', 'ACT ceilings'], ['concrete', 'Concrete'],
  ['plumbing', 'Plumbing'], ['hvac', 'HVAC'], ['electrical', 'Electrical'], ['fire', 'Fire protection'], ['site', 'Site / civil'],
  ['specialties', 'Specialties'], ['casework', 'Casework & tops'], ['stairs', 'Stairs, decks & railings'],
  ['gc', 'General conditions'], ['metal', 'Metal building'], ['masonry', 'CMU / masonry'], ['eifs', 'EIFS']   /* + ESTFIX5 templates */
];
export const TRADE_NAME = Object.fromEntries(TRADES);

// ---------------------------------------------------------------- assembly rules
// The Estimate Builder calculators' own defaults (index.html: waste = {fr: 5, dw: 5}, addDwZone sizeId '48' = 4×12,
// _gcScrewsPerBoard 48, calcFr 16" OC + 4 studs per opening + 15 % corners + plates 3 × LF, addPtZone cov 350 / 2 coats /
// 1 primer, addFlrZone waste 5, addActZone 2×4 waste 5, addTrimRow 16 ft sticks + trimWaste 10). The page overlays the
// live calculator settings and the company's "Assembly rules" (gc_kv gc_assembly_rules) on these.
export const DEFAULT_RULES = {
  drywall: { sheetSF: 48, wastePct: 5, screwsPerSheet: 48, screwsPerBox: 5000, sfPerMudBox: 450, sfPerTapeRoll: 1000 },
  framing: { spacingIn: 16, wastePct: 5, studsPerOpening: 4, cornerPct: 15, platesPerLF: 3 },
  paint: { sfPerGal: 350, coats: 2, primerCoats: 1, wastePct: 0 },
  flooring: { wastePct: 5, carpetWastePct: 10, tileWastePct: 10 },
  trim: { stickFt: 16, wastePct: 10, casingSides: 2 },
  ceilings: { tileSF: 8, wastePct: 5 },
  insulation: { sfPerBag: 40, wastePct: 5 },
  concrete: { wastePct: 5 }
};
// which rules the Estimate Builder already keeps (read live on the page) vs. the ones only the Assembly rules editor keeps
export const RULE_FROM_CALC = { 'drywall.wastePct': 'waste.dw', 'framing.wastePct': 'waste.fr', 'trim.wastePct': 'trimWaste' };
export const RULE_LABELS = {
  'drywall.sheetSF': 'Drywall sheet size (SF: 32 = 4×8, 48 = 4×12)', 'drywall.wastePct': 'Drywall waste %', 'drywall.screwsPerSheet': 'Screws per sheet',
  'drywall.screwsPerBox': 'Screws per box', 'drywall.sfPerMudBox': 'SF of board per box of joint compound', 'drywall.sfPerTapeRoll': 'SF of board per roll of tape',
  'framing.spacingIn': 'Stud spacing (inches on center)', 'framing.wastePct': 'Framing waste %', 'framing.studsPerOpening': 'Extra studs per door / window',
  'framing.cornerPct': 'Corners / blocking (% of studs)', 'framing.platesPerLF': 'Plate LF per wall LF (2 top + 1 bottom = 3)',
  'paint.sfPerGal': 'Paint coverage (SF per gallon per coat)', 'paint.coats': 'Finish coats', 'paint.primerCoats': 'Primer coats', 'paint.wastePct': 'Paint waste %',
  'flooring.wastePct': 'Flooring waste % (plank / sheet goods)', 'flooring.carpetWastePct': 'Carpet waste %', 'flooring.tileWastePct': 'Tile waste %',
  'trim.stickFt': 'Trim stick length (ft)', 'trim.wastePct': 'Trim waste %', 'trim.casingSides': 'Door casing: sides per door',
  'ceilings.tileSF': 'Ceiling tile size (SF: 8 = 2×4, 4 = 2×2)', 'ceilings.wastePct': 'Ceiling waste %',
  'insulation.sfPerBag': 'Insulation coverage (SF per bag)', 'insulation.wastePct': 'Insulation waste %', 'concrete.wastePct': 'Concrete waste %'
};
/** DEFAULT_RULES ← calculator settings ← company rules (only finite, positive-or-zero numbers are taken). */
export function mergeRules(...layers) {
  const out = JSON.parse(JSON.stringify(DEFAULT_RULES));
  layers.forEach(L => {
    if (!L || typeof L !== 'object') return;
    Object.keys(out).forEach(t => { const src = L[t]; if (!src || typeof src !== 'object') return; Object.keys(out[t]).forEach(k => { const v = Number(src[k]); if (src[k] !== '' && src[k] != null && isFinite(v) && v >= 0) out[t][k] = v; }); });
  });
  return out;
}
/** The Estimate Builder's live settings (page globals) → a rules layer. */
export function rulesFromCalculators(g) {
  const L = {}; if (!g) return L;
  const w = g.waste || {};
  if (isFinite(+w.dw)) (L.drywall = L.drywall || {}).wastePct = +w.dw;
  if (isFinite(+w.fr)) (L.framing = L.framing || {}).wastePct = +w.fr;
  if (isFinite(+g.trimWaste)) (L.trim = L.trim || {}).wastePct = +g.trimWaste;
  return L;
}

// ---------------------------------------------------------------- geometry helpers (building feet)
const polyArea = pts => { let a = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p.x * q.y - q.x * p.y; } return Math.abs(a / 2); };
const polyPerim = pts => pts.reduce((t, p, i) => { const q = pts[(i + 1) % pts.length]; return t + hyp(q.x - p.x, q.y - p.y); }, 0);
const segDist = (p, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy || 1e-9, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2)); return hyp(p.x - a.x - dx * t, p.y - a.y - dy * t); };
const xf = (m, x, y) => ({ x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] });
function exterior(P, w) {
  if (typeof P.outside !== 'function') return !!w.ext;
  const L = hyp(w.b.x - w.a.x, w.b.y - w.a.y) || 1, n = { x: -(w.b.y - w.a.y) / L, y: (w.b.x - w.a.x) / L }, m = { x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 }, o = (w.t || 0.4) / 2 + 0.6;
  return P.outside(m.x + n.x * o, m.y + n.y * o) !== P.outside(m.x - n.x * o, m.y - n.y * o);
}
function parseSize(t) {
  const v = s(t).replace(/[″]/g, '"').replace(/[′]/g, "'");
  const ftin = x => { const m = String(x).trim().match(/^(\d+)\s*'?\s*[-\s]?\s*(\d+(?:\.\d+)?)?\s*"?$/); return m ? +m[1] + (m[2] ? +m[2] / 12 : 0) : NaN; };
  const m = v.match(/(\d+\s*'\s*-?\s*\d*\s*"?|\d+-\d+)\s*[x×X]\s*(\d+\s*'\s*-?\s*\d*\s*"?|\d+-\d+)/);
  if (m) { const w = ftin(m[1].replace(/'/, ' ').replace(/-/, ' ')), h = ftin(m[2].replace(/'/, ' ').replace(/-/, ' ')); if (w > 0 && h > 0) return { w, h }; }
  return null;
}
const qtyOf = v => { const n = parseFloat(s(v).replace(/[^0-9.]/g, '')); return isFinite(n) && n > 0 ? n : null; };
const STD_DOOR_H = 6 + 8 / 12, STD_WIN_H = 4;

// ---------------------------------------------------------------- items
function item(trade, name, qty, unit, ref, method, confidence, extra) {
  const ok = qty != null && isFinite(qty);
  return Object.assign({ trade, item: name, qty: ok ? r1(qty) : null, unit, ref: ref || '', method, confidence: ok ? confidence : null }, extra || {});
}
/* + AUTOTAKEOFF round 4 */
/** casework runs from interior elevations, decks / porches, railings and stairs from the plans → lines (drawn lengths and counts only).
 *  Pure on set.casework / set.autoSite / sheet texts. → [{ trade, item, qty, unit, ref, method, extra } | { trade, kind, flag }] */
export function siteLines(set) {
  const tc = v => String(v).replace(/\b[a-z]/g, c => c.toUpperCase());
  const out = [], railName = (() => { for (const sh of set.sheets || []) for (const t of sh.texts || []) { const m = /\b(CABLE RAILING|GLASS RAILING|WOOD(?:\/METAL)? RAILING|METAL RAILING|STAINED WOOD RAIL|PIPE RAIL(?:ING)?|GUARDRAIL)\b/i.exec(String(t.text || '')); if (m) return { name: tc(m[1].toLowerCase()), sheet: sh.number }; } return null; })();
  (set.casework || []).forEach(c => {
    const ref = `${c.sheet} ${c.num}/${c.title}`;
    if (c.counted === false) return;
    if (c.counterLF == null && c.upperLF == null) { out.push({ trade: 'casework', kind: 'casework', flag: `Interior elevation ${c.num}/${c.sheet} (${c.title}): ${c.why || 'nothing measured'} — casework there is not counted.` }); return; }
    const how = `measured: drawn length on interior elevation ${c.num}/${c.sheet} at ${c.scale} (a freestanding appliance under a counter line is left out only when it is named — check)`;
    if (c.counterLF != null) out.push({ trade: 'casework', item: `Countertop / base cabinets — ${tc(c.title.toLowerCase())}`, qty: c.counterLF, unit: 'LF', ref, method: how });
    if (c.upperLF != null) out.push({ trade: 'casework', item: `Upper cabinets — ${tc(c.title.toLowerCase())}`, qty: c.upperLF, unit: 'LF', ref, method: how });
  });
  const A = set.autoSite || { decks: [], stairs: [] };
  A.decks.forEach(d => {
    const ref = `${d.sheet} ${d.levelName}`;
    out.push({ trade: 'stairs', item: `Deck / porch surface — ${tc(d.label.toLowerCase())}`, qty: d.sf, unit: 'SF', ref, method: `measured: the plank lines drawn (${d.spacing}" apart) × their drawn length, at the plan's scale` });
    if (d.railLF != null) out.push({ trade: 'stairs', item: 'Deck railing' + (railName ? ' — ' + railName.name : ''), qty: d.railLF, unit: 'LF', ref, method: 'measured: the railing lines drawn along the decking' + (railName ? ` (type as called out on ${railName.sheet})` : '') + ' — stair rails not included' });
    else out.push({ trade: 'stairs', kind: 'railing', flag: `${d.sheet}: no railing lines found along the ${d.label.toLowerCase()} — check whether it has a railing.` });
  });
  A.stairs.forEach(s => {
    const ref = `${s.sheet} ${s.levelName}`, w = `${s.widthFt}' wide`;
    out.push({ trade: 'stairs', item: `Stair risers — ${w}, ${s.treadIn}" treads`, qty: s.risers, unit: 'EA', ref, method: `counted: ${s.lines} tread lines drawn in plan (a riser at each; check the top / bottom)` + (s.alsoOn.length ? ' — the same stair on the other floor’s plan is not counted again' : ''), extra: { treads: s.treads, runFt: s.runFt } });
    out.push({ trade: 'stairs', item: `Stair treads — ${w}`, qty: s.treads, unit: 'EA', ref, method: `counted: the spaces between the ${s.lines} tread lines drawn in plan` });
  });
  return out;
}
const DIM_RE = /^\s*(\d{1,2})'\s*-?\s*(\d{1,2}(?:\s+\d\/\d)?)?"?\s*$/;
/** stone / brick veneer named on the sheets → [{ item, ref, method, height, needsInfo }]. Pure on set.sheets[].texts. */
export function stoneLines(set) {
  const kinds = new Map();
  (set.sheets || []).forEach(sh => { const T = sh.texts || [];
    T.forEach(t => { const m = /\b(CULTURED STONE|NATURAL (?:THIN )?STONE|THIN STONE|STONE VENEER|MANUFACTURED STONE|BRICK VENEER|STONE WAINSCOT)\b/i.exec(String(t.text || '')); if (!m) return;
      if (EF.inLegend(t, T) || /LEGEND|SYMBOL/i.test(String(sh.title || ''))) return;
      if (sh.disc === 'C' || EF.isSentence(t.text) || /CRUSHED|BEDDING|BACKFILL|AGGREGATE|GRAVEL|RIP-?\s?RAP|LIMESTONE/i.test(String(t.text || ''))) return;   /* + ESTFIX5: "crushed or natural stone" in a civil / pipe-bedding note is not a veneer */   /* + ESTFIX5: a hatch / material legend names every material it COULD use — no veneer from a legend alone */
      const k = m[1].toUpperCase(), e = kinds.get(k) || { name: k, sheets: new Set(), interior: false }; e.sheets.add(sh.number || '?'); if (/HEARTH|FIREPLACE|INTERIOR/i.test(String(sh.title || '') + ' ' + T.filter(q => Math.hypot((q.cx ?? q.x) - (t.cx ?? t.x), (q.cy ?? q.y) - (t.cy ?? t.y)) < 50).map(q => q.text).join(' '))) e.interior = true; kinds.set(k, e); });
  });
  if (!kinds.size) return [];
  let height = null;   // a T.O. STONE / WAINSCOT label with a feet-inches dimension right beside it (≤ 40 pt)
  (set.sheets || []).forEach(sh => { const T = sh.texts || []; T.forEach(t => { if (height || !/T\.?\s*O\.?\s*(STONE|WAINSCOT)|WAINSCOT\s*HEIGHT/i.test(String(t.text || ''))) return;
    const d = T.map(q => ({ q, m: DIM_RE.exec(String(q.text || '')), dist: Math.hypot((q.cx ?? q.x) - (t.cx ?? t.x), (q.cy ?? q.y) - (t.cy ?? t.y)) })).filter(o => o.m && o.dist <= 40).sort((a, b) => a.dist - b.dist)[0];
    if (d) { const ft = +d.m[1], inch = d.m[2] ? d.m[2].split(/\s+/).reduce((s, x) => s + (x.includes('/') ? +x.split('/')[0] / +x.split('/')[1] : +x), 0) : 0; if (ft < 20) height = { ft: Math.round((ft + inch / 12) * 100) / 100, text: String(d.q.text).trim(), sheet: sh.number }; } }); });
  return [...kinds.values()].map(e => ({ item: 'Stone / masonry veneer — ' + e.name.toLowerCase() + (e.interior ? ' (interior: hearth / surround)' : ' (exterior elevations)'), ref: [...e.sheets].join(', '),
    height: !e.interior && height ? height.ft : null,
    method: 'named on the sheets; the area is not measured here' + (!e.interior && height ? ' — height printed: ' + height.text + ' at T.O. STONE (' + height.sheet + ')' : ''),
    needsInfo: e.interior ? 'the surround size (an interior elevation dimension)' : height ? 'the wall lengths that get stone (elevations)' : 'the stone height — no T.O. STONE / wainscot height is printed' }));
}
const flag = (kind, text, extra) => Object.assign({ kind, text }, extra || {});
/* + ESTFIX5: one sheet's words as printed lines (text runs on the same baseline joined, top to bottom) — what the stated-quantity
   and readability rules read */
export function sheetLines(sh) {
  const T = (sh && sh.texts || []).filter(t => s(t.text) && !t.rot).slice().sort((a, b) => (a.y - b.y) || (a.x - b.x)), rows = [];
  T.forEach(t => { const r = rows.length ? rows[rows.length - 1] : null; if (r && Math.abs(r.y - t.y) <= Math.max(1.5, (t.h || 8) * 0.45)) r.parts.push(t); else rows.push({ y: t.y, parts: [t] }); });
  return rows.map(r => r.parts.sort((a, b) => a.x - b.x).map(t => s(t.text)).join(' ')).join('\n');
}
/** + ESTFIX5: what a set states and which sheets cannot be read → { pages, unreadable: [{sheet, why}], allUnreadable, walls, stated, templates } */
export function setFacts(set, role) {
  const sheets = set.sheets || [], pages = sheets.map(sh => ({ sheet: s(sh.number) || 'page ' + ((sh.i ?? 0) + 1), text: sheetLines(sh), sh }));
  const unreadable = pages.map(p => { const r = EF.readability(p.text); return p.sh.scan && !r.ok ? { sheet: p.sheet, why: 'a scanned picture (no words in the PDF)' } : !r.ok && (/garbled/.test(r.why) || !s(p.text)) ? { sheet: p.sheet, why: r.why } : null; }).filter(Boolean);
  const all = pages.map(p => p.text).join('\n'), stated = EF.statedQuantities(pages.filter(p => EF.readability(p.text).ok));
  const walls = EF.wallSystems(all);
  /* + ESTFIX6: the GC block only when GrayCo is the PRIME (role); unknown → no GC lines + "⚠ Are we the prime? Add GC items" */
  const gc = E6.gcDecision(role), commercial = sheets.some(x => /^(C|S|M|E|P|FP)$/.test(s(x.disc))) || stated.some(q => q.kind === 'building');
  return { pages, unreadable, allUnreadable: !pages.length || unreadable.length === pages.length, walls, stated, gyp: E6.statesGyp(all), all,
    gcAsk: gc.ask && commercial && unreadable.length !== pages.length, role: gc.role,
    templates: unreadable.length === pages.length ? [] : EF.templatesFor({ text: all, sheets: sheets.map(x => ({ number: x.number, disc: x.disc, title: x.title })), stated, role: gc.role }) };
}

/**
 * set: planreader.buildSet(...) output. opts: { answers }. → { trades: { <trade>: { items, flags } }, flags, questions, levels }
 * Only what the drawing / schedules give; everything else blank (null) with a flag.
 */
export function tradesFromSet(set, opts = {}) {
  const T = {}; TRADES.forEach(([k]) => { T[k] = { items: [], flags: [] }; });
  const xt = opts.types || [], fk = finishResolver(set, xt);
  const top = [];
  const add = it => { T[it.trade].items.push(it); return it; };
  const fl = (trade, f) => { (trade ? T[trade].flags : top).push(f); return f; };
  const sp = set.spec || { rooms: [], doors: [], windows: [] };
  const sheets = set.sheets || [];
  const levels = set.levels || [];
  /* + ESTFIX5: scanned / garbled sheets are said out loud ("⚠ Unreadable plans — scan/OCR needed"), never a silent 0 trades */
  const FX = setFacts(set, opts.role != null ? opts.role : set.role);
  if (FX.unreadable.length) fl(null, flag('unreadable', `${EF.UNREADABLE}: ${FX.allUnreadable ? 'no sheet of this set has readable words' : FX.unreadable.length + ' of ' + FX.pages.length + ' sheets have no readable words'} — ${FX.unreadable.slice(0, 12).map(u => u.sheet + ' (' + u.why + ')').join('; ')}${FX.unreadable.length > 12 ? ' …' : ''}. Nothing is taken off those sheets; OCR them (or upload a text PDF) and run it again.`, { sheets: FX.unreadable.map(u => u.sheet).slice(0, 200), all: FX.allUnreadable }));
  if (FX.gcAsk) fl(null, flag('gcAsk', `${E6.GC_ASK} — the bid role (prime / sub) is not set on the lead, so no precon / mobilization / demob lines were added.`));   /* + ESTFIX6 */
  if (!levels.length && !FX.allUnreadable) fl(null, flag('noPlan', (set.cantRead && set.cantRead[0]) || 'No floor plan could be read from this set — nothing was measured.'));

  // the schedules (blue when a row states a count)
  const doorRows = sp.doors.filter(r => r.mark), winRows = sp.windows.filter(r => r.mark);
  const markSet = rows => new Map(rows.map(r => [s(r.mark).toUpperCase(), r]));
  const doorMarks = markSet(doorRows), winMarks = markSet(winRows);

  // per level: walls, openings, rooms in building feet
  const geomDoors = [], geomWins = [], unknownOpenings = [], allRooms = [];
  let extLF = 0, intLF = 0, wallSFext = 0, wallSFint = 0, openExt = 0, openInt = 0, hUnknownLF = 0, shortWalls = 0, stdHeightOpenings = 0;
  const tagTexts = { door: new Map(), window: new Map() };
  const noHeight = [];
  levels.forEach(L => {
    const P = L.plan || { walls: [], openings: [], rooms: [] }, ref = L.sheet;
    const scaleBad = L.scale && L.scale.mismatch;
    const sheet = sheets.find(x => x.number === L.sheet && (L.page == null || x.i === L.page)) || sheets.find(x => x.number === L.sheet);
    const heightKnown = !!L.height && !/standard|not on plans/i.test(s(L.heightSrc));
    const H = heightKnown ? L.height : null;
    if (scaleBad) { fl(null, flag('scale', `${ref}: the scale note and the dimensions disagree — nothing on ${L.name} is measured until the scale question is answered.`, { sheet: ref })); return; }
    // heights (stated → blue)
    if (!heightKnown) { noHeight.push(L); }
    else add(item('framing', `Wall height — ${L.name}`, H, 'FT', ref, heightKnown ? (/less|minus|assum/i.test(L.heightSrc) ? 'derived: ' : 'stated: ') + L.heightSrc : 'not on the plans', heightKnown && /less|minus|assum/i.test(L.heightSrc) ? 'yellow' : 'blue', { level: L.n }));   // floor-to-floor less the floor framing = derived (🟡)
    /* + ROUND 5: an unknown height is ONE review item for the set ("Confirm wall height"), added after the levels */
    // walls
    const live = P.walls.filter(w => !w.deleted);
    live.forEach(w => {
      const len = hyp(w.b.x - w.a.x, w.b.y - w.a.y), ext = exterior(P, w);
      if (w._q && w._q.length) shortWalls++;
      if (ext) extLF += len; else intLF += len;
      if (H) { if (ext) wallSFext += len * H; else wallSFint += len * H; } else hUnknownLF += len;
    });
    // openings
    const texts = (sheet && sheet.texts) || [];
    const m = L.m || (sheet && sheet.m);
    // a room number printed in the room ("101") is not a door tag "101": text inside a room with that number, away from its walls, is left out
    const inPoly = (p, pts) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const a = pts[i], b = pts[j]; if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) c = !c; } return c; };
    const roomNo = (t, p) => P.rooms.some(r => r.no && s(r.no).toUpperCase() === t && r.points && inPoly(p, r.points) && Math.min(...r.points.map((q, i) => segDist(p, q, r.points[(i + 1) % r.points.length]))) > 3);
    const tagged = texts.map(t => ({ t: s(t.text).toUpperCase(), p: m ? xf(m, t.cx ?? t.x, t.cy ?? t.y) : null })).filter(x => x.p && (doorMarks.has(x.t) || winMarks.has(x.t)) && !roomNo(x.t, x.p));
    // tags inside the building (all of them: the second method for the counts)
    const bx = set.baseBox || null, inside = p => !bx || (p.x > bx.x0 - 4 && p.x < bx.x1 + 4 && p.y > bx.y0 - 4 && p.y < bx.y1 + 4);
    tagged.filter(x => inside(x.p)).forEach(x => { const kind = doorMarks.has(x.t) ? 'door' : 'window'; tagTexts[kind].set(x.t, (tagTexts[kind].get(x.t) || 0) + 1); });
    P.openings.forEach(o => {
      const w = P.walls[o.wall]; const ext = w ? exterior(P, w) : false;
      const isUnknown = o.cased && !o.casedOk;
      const rec = { level: L.n, sheet: ref, width: o.width, at: o.at, ext };
      if (isUnknown) { unknownOpenings.push(rec); return; }
      if (o.cased) return;   // answered: a cased opening, no door
      const want = o.type === 'window' ? winMarks : doorMarks;
      let best = null, bd = 4.5; tagged.forEach(x => { if (!want.has(x.t)) return; const d = hyp(x.p.x - o.at.x, x.p.y - o.at.y); if (d < bd) { bd = d; best = x; } });
      rec.mark = best ? best.t : '';
      const row = rec.mark ? want.get(rec.mark) : null, size = row ? parseSize(row.size) || (qtyOf(row.width) && qtyOf(row.height) ? { w: qtyOf(row.width), h: qtyOf(row.height) } : null) : null;
      const oh = size ? size.h : (o.type === 'window' ? STD_WIN_H : STD_DOOR_H); if (!size) stdHeightOpenings++;
      const area = (o.width || 0) * oh; rec.area = area;
      if (H) { if (ext) openExt += area; else openInt += area; }
      (o.type === 'window' ? geomWins : geomDoors).push(rec);
    });
    // rooms
    P.rooms.forEach(r => {
      const pts = r.points || []; const area = pts.length >= 3 ? polyArea(pts) : (r.area || 0), perim = pts.length >= 3 ? polyPerim(pts) : 0;
      const doorsOn = geomDoors.filter(d => d.level === L.n && pts.some((p, i) => segDist(d.at, p, pts[(i + 1) % pts.length]) < 0.8));
      const opsOn = geomDoors.concat(geomWins).filter(d => d.level === L.n && pts.some((p, i) => segDist(d.at, p, pts[(i + 1) % pts.length]) < 0.8));
      allRooms.push({ level: L.n, levelName: L.name, sheet: ref, name: r.name || '', no: r.no || '', named: r.named !== false, area, perim, H, doorW: doorsOn.reduce((a, d) => a + (d.width || 0), 0), openArea: opsOn.reduce((a, d) => a + (d.area || 0), 0), ceiling: r.ceiling || null });
    });
  });
  if (shortWalls) fl('framing', flag('wall', `${shortWalls} short wall piece${shortWalls > 1 ? 's are' : ' is'} unsure (a Question in PlanBuilder) — counted for now.`));
  const levelRef = levels.map(L => L.sheet).join(', ');
  const WAIT_H = noHeight.length ? ' — waits on “Confirm wall height”' : '';
  if (noHeight.length) {
    add(item('framing', 'Confirm wall height', null, 'FT', noHeight.map(L => L.sheet).join(', '), `no level-to-level / top-of-plate height found on the sections, elevations, RCP or notes for ${noHeight.map(L => L.name).join(', ')} — one answer fills drywall, insulation, paint and wall areas`, null, { review: true, levels: noHeight.map(L => L.n) }));
    fl('framing', flag('height', `Confirm wall height: ${noHeight.map(L => L.name).join(', ')} — not on the plans; wall areas wait on this one answer.`, { sheet: noHeight.map(L => L.sheet).join(', ') }));
  }

  // ---- framing / drywall / insulation (from the walls)
  if (levels.length) {
    add(item('framing', 'Exterior wall', extLF, 'LF', levelRef, 'measured: wall lines in the vector drawing at scale', 'yellow'));
    add(item('framing', 'Interior wall', intLF, 'LF', levelRef, 'measured: wall lines in the vector drawing at scale (built-ins / casework drawn as double lines can be counted as walls — check)', 'yellow'));
    add(item('framing', 'Doors + windows (framed openings)', geomDoors.length + geomWins.length, 'EA', levelRef, 'counted: swings / glass lines in the drawing', 'yellow'));
    const hOk = hUnknownLF === 0;
    const dwWall = hOk ? wallSFint * 2 + wallSFext - openInt * 2 - openExt : null;
    add(item('drywall', 'Wall board (both faces of interior walls, inside face of exterior walls, less openings)', dwWall, 'SF', levelRef, 'measured: wall LF × stated height − openings' + (hOk ? '' : WAIT_H), 'yellow'));
    add(item('insulation', 'Exterior wall insulation (less openings)', hOk ? wallSFext - openExt : null, 'SF', levelRef, 'measured: exterior wall LF × stated height − openings' + (hOk ? '' : WAIT_H), 'yellow', { note: 'insulated exterior walls assumed — check the wall types' }));
    /* + ESTFIX5: the wall system the plans state comes BEFORE the stud rules — metal building panels / CMU exterior walls are not
       stud framed (and a metal building's wall insulation comes with its package) */
    if (FX.walls.notStud) {
      const sys = FX.walls.metal ? 'metal building wall panels' : 'CMU', tr = FX.walls.metal ? 'metal' : 'masonry', ex = T.framing.items.find(i => i.item === 'Exterior wall');
      if (ex) { T.framing.items.splice(T.framing.items.indexOf(ex), 1); add(Object.assign({}, ex, { trade: tr, item: `Exterior wall length — ${sys} (not stud framed)`, method: ex.method + ' — the plans call the exterior walls ' + sys })); }
      const dwi = T.drywall.items.find(i => /^Wall board/.test(i.item)); if (dwi) Object.assign(dwi, { item: 'Wall board (both faces of interior walls, less openings)', qty: hOk ? r1(Math.max(0, wallSFint * 2 - openInt * 2)) : null, method: 'measured: interior wall LF × stated height − openings (the exterior walls are ' + sys + ')' + (hOk ? '' : WAIT_H) });
      if (FX.walls.metal) { T.insulation.items = T.insulation.items.filter(i => !/^Exterior wall insulation/.test(i.item)); fl('insulation', flag('walls', 'Exterior wall insulation is part of the metal building package (see Metal building) — not taken off as batts.')); }
      fl('framing', flag('walls', `The plans call the exterior walls ${sys}${FX.walls.eifs ? ' (with EIFS)' : ''} — exterior studs / plates are not taken off; only interior walls are framed.`));
      /* + ESTFIX6 (blind test: drywall on a metal building + CMU wash building): with that wall system and NO gypsum / stud words on
         the documents, interior walls are not assumed to be studs + drywall — a ⚠ question, not a line */
      if (!FX.gyp) {
        const iw = T.framing.items.find(i => i.item === 'Interior wall'), lf = iw && iw.qty;
        T.framing.items = T.framing.items.filter(i => i.item !== 'Interior wall');
        T.drywall.items = T.drywall.items.filter(i => !/^Wall board/.test(i.item));
        fl(null, flag('question', `⚠ Question: the plans state ${sys}${FX.walls.cmu && FX.walls.metal ? ' and CMU' : ''} and never call for gypsum board or studs — ${lf ? 'the ' + lf + ' LF of interior walls measured are' : 'interior walls are'} not taken off as stud + drywall. What are the interior walls?`, { sheet: levelRef }));
      }
    }
    if (stdHeightOpenings) fl('drywall', flag('openingHeight', `${stdHeightOpenings} opening${stdHeightOpenings > 1 ? 's have' : ' has'} no scheduled size — a standard height (doors 6'-8", windows 4'-0") was taken off the wall area.`));
  }

  // ---- doors and windows: schedule vs. tags vs. swings / glass
  const openingTrade = (trade, kind, rows, marks, geom, tags) => {
    const label = kind === 'door' ? 'Door' : 'Window';
    const schedQty = new Map(rows.map(r => [s(r.mark).toUpperCase(), qtyOf(r.qty)]));
    marks.forEach((row, mark) => {
      const geomN = geom.filter(g => g.mark === mark).length, tagN = tags.get(mark) || 0, sq = schedQty.get(mark);
      const name = `${label} ${mark} — ${[row.size, row.type, row.material].filter(Boolean).join(' ')}`.trim();
      const alt = [{ method: `${kind === 'door' ? 'door swings' : 'glass lines'} in the drawing tagged ${mark}`, qty: geomN }, { method: `tags "${mark}" on the plan`, qty: tagN }];
      if (sq != null) alt.unshift({ method: 'schedule QTY column', qty: sq });
      const vals = [...new Set(alt.map(a => a.qty))];
      if (vals.length > 1) {
        add(item(trade, name, null, 'EA', row.sheet, 'cross-check failed', null, { alt, mark }));
        fl(trade, flag('mismatch', `${label} ${mark}: ${alt.map(a => a.method + ' = ' + a.qty).join(', ')} — they disagree, left blank (answer it in PlanBuilder).`, { mark, sheet: row.sheet }));
      } else if (sq != null) add(item(trade, name, sq, 'EA', row.sheet, 'schedule QTY column (matches the plan)', 'blue', { alt, mark, size: row.size || '' }));
      else add(item(trade, name, geomN, 'EA', row.sheet + (levelRef ? ' / ' + levelRef : ''), `counted on the plan: tag ${mark} + ${kind === 'door' ? 'swing' : 'glass'} in the drawing`, 'yellow', { alt, mark, size: row.size || '' }));
    });
    const untagged = geom.filter(g => !g.mark);
    if (untagged.length) {
      add(item(trade, `${label}s with no tag on the plan`, null, 'EA', levelRef, 'type unknown', null, { found: untagged.length }));
      fl(trade, flag('untagged', `${untagged.length} ${kind}${untagged.length > 1 ? 's' : ''} drawn with no ${kind} tag — size / type unknown, left blank.`));
    }
    const tagTotal = [...tags.values()].reduce((a, b) => a + b, 0), schedTotal = [...schedQty.values()].every(v => v != null) && schedQty.size ? [...schedQty.values()].reduce((a, b) => a + b, 0) : null;
    if (geom.length || tagTotal || schedTotal != null) {
      const alt = [{ method: kind === 'door' ? 'door swings in the drawing' : 'glass lines in the drawing', qty: geom.length }];
      if (marks.size) alt.push({ method: `${kind} tags on the plan`, qty: tagTotal });
      if (schedTotal != null) alt.push({ method: 'schedule QTY total', qty: schedTotal });
      const vals = [...new Set(alt.map(a => a.qty))];
      if (vals.length > 1) { add(item(trade, `${label}s — total`, null, 'EA', levelRef, 'cross-check failed', null, { alt, total: true })); fl(trade, flag('mismatch', `${label}s in total: ${alt.map(a => a.method + ' = ' + a.qty).join(', ')} — they disagree, left blank.`)); }
      else add(item(trade, `${label}s — total`, geom.length, 'EA', levelRef, alt.length > 1 ? 'counted, and the methods agree' : alt[0].method, schedTotal != null ? 'blue' : 'yellow', { alt, total: true }));
    }
  };
  if (levels.length) {
    openingTrade('doors', 'door', doorRows, doorMarks, geomDoors, tagTexts.door);
    openingTrade('windows', 'window', winRows, winMarks, geomWins, tagTexts.window);
    if (!doorRows.length && geomDoors.length) fl('doors', flag('noSchedule', 'No door schedule was read — doors are counted from the drawing only (types / sizes unknown).'));
    if (!winRows.length && geomWins.length) fl('windows', flag('noSchedule', 'No window schedule was read — windows are counted from the drawing only.'));
    if (unknownOpenings.length) { add(item('doors', 'Openings with nothing drawn (door? cased? window?)', null, 'EA', levelRef, 'a Question in PlanBuilder', null, { found: unknownOpenings.length })); fl('doors', flag('opening', `${unknownOpenings.length} gap${unknownOpenings.length > 1 ? 's' : ''} in walls with no swing or glass — left blank until answered.`)); }
  }

  // ---- rooms vs. the room finish schedule
  const fin = sp.rooms || [];
  const match = (r, row) => (row.no && r.no && s(row.no) === s(r.no)) || (normName(row.name) && normName(row.name) === normName(r.name)) || (normName(row.name).length > 3 && normName(r.name).length > 3 && (normName(r.name).includes(normName(row.name)) || normName(row.name).includes(normName(r.name))));
  const roomRow = new Map(); const usedRows = new Set();
  allRooms.forEach(r => { const row = fin.find(x => !usedRows.has(x) && match(r, x)); if (row) { usedRows.add(row); roomRow.set(r, row); } });
  if (levels.length && fin.length) {
    const frag = allRooms.filter(r => !roomRow.has(r) && (!r.named || /^(room|\d.*hr|ac)$/i.test(r.name))).length;   // + AUTOTAKEOFF: unnamed pieces are counted, not listed
    const notOnSched = allRooms.filter(r => !roomRow.has(r) && r.named && !/^(room|\d.*hr|ac)$/i.test(r.name)), tagged = new Set(((set.roomMatch || {}).tagsNoRoom) || []);
    const notOnPlan = fin.filter(x => !usedRows.has(x) && !tagged.has(s(x.no).toUpperCase())), openTag = fin.filter(x => !usedRows.has(x) && tagged.has(s(x.no).toUpperCase()));
    if (frag) fl('flooring', flag('rooms', `${frag} space${frag > 1 ? 's' : ''} on the plans read with no room tag (pieces between walls the reader closed) — not measured for finishes.`));
    if (openTag.length) fl('flooring', flag('rooms', `${openTag.length} room${openTag.length > 1 ? 's are' : ' is'} tagged on the plan but the outline did not close (doors / openings not read): ${openTag.slice(0, 40).map(x => x.no + ' ' + x.name).join(', ')} — finishes for these are left blank.`, { rows: openTag.map(x => x.no) }));
    if (notOnSched.length) fl('flooring', flag('rooms', `${notOnSched.length} room${notOnSched.length > 1 ? 's' : ''} on the plan ${notOnSched.length > 1 ? 'are' : 'is'} not on the room finish schedule: ${notOnSched.map(r => r.name || 'unnamed').join(', ')} — finishes left blank.`, { rooms: notOnSched.map(r => r.name) }));
    if (notOnPlan.length) fl('flooring', flag('rooms', `${notOnPlan.length} finish schedule row${notOnPlan.length > 1 ? 's are' : ' is'} not a room on the plans read: ${notOnPlan.map(x => x.name || x.no).join(', ')}.`, { rows: notOnPlan.map(x => x.name || x.no) }));
  } else if (levels.length && allRooms.length) fl('flooring', flag('noSchedule', 'No room finish schedule was read — floor, base, wall and ceiling finishes are left blank.'));
  // stated room area vs. measured: disagree → that room is blank
  const areaOf = r => { const row = roomRow.get(r), st = row ? qtyOf(row.sf) : null; if (st == null) return { v: r.area, c: 'yellow' }; if (Math.abs(st - r.area) / Math.max(1, st) <= 0.05) return { v: st, c: 'blue' }; return { v: null, c: null, alt: [{ method: 'room finish schedule SF', qty: st }, { method: 'measured on the plan', qty: r1(r.area) }] }; };
  const groups = (trade, field, unit, fn, filter) => {
    const by = new Map(), blank = [];
    allRooms.forEach(r => {
      const row = roomRow.get(r); const txt = row ? s(row[field]) : '';
      if (!row || !txt) { blank.push(r); return; }
      if (/^(none|n\/?a|-+|exist\w*|by others)$/i.test(txt)) return;
      if (filter && !filter(txt)) return;
      const v = fn(r); if (!by.has(txt.toUpperCase())) by.set(txt.toUpperCase(), { qty: 0, conf: 'blue', rooms: [], bad: [], sheet: row.sheet });
      const g = by.get(txt.toUpperCase());
      if (v.v == null) { g.bad.push({ room: r.name, alt: v.alt }); return; }
      g.qty += v.v; g.rooms.push(r.name); if (v.c !== 'blue') g.conf = 'yellow';
    });
    return { by, blank };
  };
  const roomRef = r => r.sheet;
  const finishTrade = (trade, field, unit, what, fn, filter, method) => {
    if (!levels.length) return;
    const { by, blank } = groups(trade, field, unit, fn, filter);
    by.forEach((g, txt) => {
      if (g.bad.length) {
        add(item(trade, `${what} — ${txt}`, null, unit, g.sheet, 'cross-check failed', null, { alt: g.bad, finish: txt }));
        fl(trade, flag('mismatch', `${what} ${txt}: ${g.bad.map(b => b.room + ' (' + b.alt.map(a => a.method + (a.qty == null ? '' : ' ' + a.qty)).join(' vs. ') + ')').join('; ')} — left blank.`));
      } else add(item(trade, `${what} — ${txt}`, g.qty, unit, g.sheet + ' / ' + [...new Set(allRooms.filter(r => g.rooms.includes(r.name)).map(roomRef))].join(', '), method, g.conf, { finish: txt, rooms: g.rooms }));
    });
    if (blank.length && fin.length) add(item(trade, `${what} — rooms with no ${field} finish on the schedule`, null, unit, levelRef, 'not on the schedule', null, { rooms: blank.map(r => r.name) }));
  };
  finishTrade('flooring', 'floor', 'SF', 'Floor', r => areaOf(r), null, 'room areas measured on the plan × the finish schedule');
  finishTrade('trim', 'base', 'LF', 'Base', r => ({ v: Math.max(0, r.perim - r.doorW), c: 'yellow' }), null, 'room perimeters measured on the plan − door widths');
  finishTrade('paint', 'wall', 'SF', 'Wall paint', r => (r.H ? { v: Math.max(0, r.perim * r.H - r.openArea), c: 'yellow' } : { v: null, alt: [{ method: 'no wall height on the plans', qty: null }] }), t => /paint|eggshell|semi|satin|flat|gloss|epoxy/i.test(t) || (fk(t).length > 0 && fk(t).every(ty => ty && ty.id === 'fin-paint')), 'room perimeter × stated height − openings');
  /* + ROUND 5: no room finish schedule — the plan's general notes say what is in scope ("1 COAT OF PRIMER ON ALL INTERIOR
     WALLS. NO OTHER INTERIOR FINISHES …"): the primer is measured per room (perimeter × height − openings) and the finishes the
     note leaves out are flagged out of scope instead of left blank */
  let finScopeOut = null;
  if (levels.length && !fin.length) {
    const lvSheets = new Set(levels.map(L => L.sheet)), runs = sheets.filter(x => lvSheets.has(x.number) || (x.disc === 'A' && /notes/.test(x.kind || ''))).flatMap(x => (x.texts || []).map(t => ({ ...t, sheet: x.number })));
    const para = t => { const nx = runs.filter(u => u.sheet === t.sheet && u !== t && u.y > t.y && u.y - t.y < (t.h || 10) * 3.5 && Math.abs((u.cx ?? u.x) - (t.cx ?? t.x)) < 900).sort((p1, p2) => p1.y - p2.y)[0]; return s(t.text) + (nx ? ' ' + s(nx.text) : ''); };
    const PRIMER = /(\d+|ONE|TWO)\s+COATS?\s+OF\s+(PRIMER|PAINT)\s+(ON|TO)\s+ALL\s+INTERIOR\s+WALLS|(PRIME|PAINT)\s+ALL\s+INTERIOR\s+WALLS/i, NOFIN = /NO\s+OTHER\s+INTERIOR\s+FINISHES|INTERIOR\s+FINISHES\s+(ARE\s+)?(NOT\s+IN\s+SCOPE|BY\s+(OWNER|OTHERS)|N\.?I\.?C)/i;
    const hitP = runs.find(t => PRIMER.test(para(t))), hitN = runs.find(t => NOFIN.test(para(t)));
    if (hitP) {
      const txt = para(hitP), coats = ((txt.match(/(\d+|ONE|TWO)\s+COATS?/i) || [])[1] || '1').replace(/ONE/i, '1').replace(/TWO/i, '2'), word = /PRIMER|PRIME/i.test(txt) ? 'Primer' : 'Paint';
      const rooms = allRooms.filter(r => r.perim > 0), noH = rooms.filter(r => !r.H);
      const per = rooms.filter(r => r.H).map(r => ({ room: r.name, level: r.levelName, sf: Math.round(Math.max(0, r.perim * r.H - r.openArea)) }));
      add(item('paint', `${word} — all interior walls (${coats} coat${coats > 1 ? 's' : ''})`, noH.length ? null : per.reduce((a2, x) => a2 + x.sf, 0), 'SF', hitP.sheet, `general note on ${hitP.sheet} (“${txt.slice(0, 110)}”) × each room's perimeter × wall height − openings (${per.length} rooms)` + (noH.length ? WAIT_H : ''), 'yellow', { perRoom: per.slice(0, 200), coats: +coats }));
    }
    if (hitN) { finScopeOut = { sheet: hitN.sheet, text: para(hitN).slice(0, 160) };
      T.flooring = T.flooring || { items: [], flags: [] }; T.flooring.flags = T.flooring.flags.filter(f => f.kind !== 'noSchedule');
      fl('flooring', flag('scope', `${hitN.sheet}: “${finScopeOut.text}” — floor, base and ceiling finishes are not taken off (out of scope per the plans).`, { sheet: hitN.sheet })); }
  }
  // ceilings: the RCP (room.ceiling) first, else the schedule
  if (levels.length) {
    const gyp = new Map(), act = new Map(), none = [];
    allRooms.forEach(r => {
      const row = roomRow.get(r), rcp = r.ceiling && r.ceiling.type ? s(r.ceiling.type) : '', txt = rcp || (row ? s(row.ceiling) : '');
      if (!txt) { none.push(r); return; }
      const v = areaOf(r); const into = /act|acoust|lay.?in|2\s*x\s*[24]/i.test(txt) ? act : /gyp|gwb|drywall|sheetrock|gyp\.? ?bd/i.test(txt) ? gyp : null;
      if (!into) return;
      const g = into.get(txt.toUpperCase()) || { qty: 0, conf: rcp ? 'yellow' : v.c || 'yellow', rooms: [], bad: [], sheet: rcp ? r.ceiling.sheet : row.sheet };
      if (v.v == null) g.bad.push({ room: r.name, alt: v.alt }); else { g.qty += v.v; g.rooms.push(r.name); if (v.c !== 'blue') g.conf = 'yellow'; }
      into.set(txt.toUpperCase(), g);
    });
    gyp.forEach((g, txt) => add(item('drywall', `Ceiling board — ${txt}`, g.bad.length ? null : g.qty, 'SF', g.sheet, g.bad.length ? 'cross-check failed' : 'room areas measured on the plan × ceiling finish', g.bad.length ? null : g.conf, { rooms: g.rooms, alt: g.bad.length ? g.bad : undefined })));
    act.forEach((g, txt) => add(item('ceilings', `ACT ceiling — ${txt}`, g.bad.length ? null : g.qty, 'SF', g.sheet, g.bad.length ? 'cross-check failed' : 'room areas measured on the plan × ceiling type', g.bad.length ? null : g.conf, { rooms: g.rooms, alt: g.bad.length ? g.bad : undefined })));
    if (none.length && finScopeOut) fl('drywall', flag('ceiling', `${none.length} rooms have no ceiling finish on a schedule or the RCP — finishes are out of scope per ${finScopeOut.sheet}; ceiling board, if any, is on the RCP / sections (check).`));
    else if (none.length) { add(item('drywall', 'Ceilings with no finish on the schedule / RCP', null, 'SF', levelRef, 'not on the plans', null, { rooms: none.map(r => r.name) })); fl('drywall', flag('ceiling', `${none.length} room${none.length > 1 ? 's have' : ' has'} no ceiling finish on the schedule or an RCP: ${none.map(r => r.name || 'unnamed').join(', ')} — left blank.`)); }
  }

  // ---- the other disciplines (layers): counts from the drawing
  const Lr = set.layers || {};
  const cnt = (d, type) => (Lr[d] ? Lr[d].items.filter(i => i.type === type) : []);
  const refs = d => (Lr[d] ? Lr[d].sheets.filter(x => x.aligned !== false).map(x => x.number).join(', ') : '');
  const byTag = (trade, d, type, label, re) => {
    const L = cnt(d, type); if (!L.length) return;
    const by = new Map(); L.forEach(i => { const k = s(i.tag || i.size || label).toUpperCase().replace(re || /-?\d+$/, '') || label; by.set(k, (by.get(k) || 0) + 1); });
    by.forEach((n, k) => add(item(trade, `${label} ${k}`.trim(), n, 'EA', refs(d), `counted: ${type} symbols / tags on the ${TRADE_NAME[trade]} sheets`, 'yellow')));
  };
  byTag('plumbing', 'P', 'fixture', 'Fixture');
  byTag('hvac', 'M', 'unit', 'Unit', /^$/);
  byTag('hvac', 'M', 'diffuser', 'Diffuser / grille');
  const ducts = cnt('M', 'duct'); if (ducts.length) add(item('hvac', 'Duct (main runs)', ducts.reduce((a, d) => a + hyp(d.b.x - d.a.x, d.b.y - d.a.y), 0), 'LF', refs('M'), 'measured: parallel duct lines at scale', 'yellow'));
  const pipes = cnt('P', 'pipe'); if (pipes.length) add(item('plumbing', 'Pipe (labelled runs)', pipes.reduce((a, d) => a + hyp(d.b.x - d.a.x, d.b.y - d.a.y), 0), 'LF', refs('P'), 'measured: labelled pipe runs at scale', 'yellow'));
  byTag('electrical', 'E', 'light', 'Light fixture', /^$/);
  byTag('electrical', 'E', 'panel', 'Panel', /^$/);
  /* + ROUND 5: symbols counted from the discipline's own SYMBOL legend — a filled dot matched by size is counted (🟡); an open
     ring / circle is a common shape, so its count goes to review (blank with the count shown); other line work is not counted */
  const SYM_TRADE = { FP: 'fire', P: 'plumbing', E: 'electrical', M: 'hvac' }, symDisc = new Set();
  /* + ESTFIX5: legend noise — a legend row that is a sentence (a note) is not a symbol; the same symbol in two legends (the gas line on
     the plumbing AND the mechanical legend) is counted ONCE (the discipline whose trade it names, else the bigger count) */
  const symOnce = new Map();
  (set.symbols || []).filter(x => x && s(x.desc) && !EF.isSentence(x.desc)).forEach(x => { const k = EF.normDesc(x.desc), o = symOnce.get(k), sc = EF.scopeOf(x.desc);
    const better = !o || (sc && SYM_TRADE[x.disc] === sc.trade && SYM_TRADE[o.disc] !== sc.trade) || (!(sc && SYM_TRADE[o.disc] === sc.trade) && (x.n || 0) > (o.n || 0));
    if (better) { if (o) x = Object.assign({}, x, { alsoIn: [o.legendSheet].concat(o.alsoIn || []) }); symOnce.set(k, x); } else symOnce.set(k, Object.assign({}, o, { alsoIn: (o.alsoIn || []).concat([x.legendSheet]) })); });
  const symDropped = (set.symbols || []).length - symOnce.size; if (symDropped > 0) fl(null, flag('legend', `${symDropped} legend row${symDropped > 1 ? 's' : ''} left out — a note / sentence, or the same symbol on a second legend (counted once).`));
  const symSig = new Map();   /* + ESTFIX5: two legend rows matched to the SAME marks (same shape, same count, same sheets) cannot both be right — count once, the other to review */
  [...symOnce.values()].forEach(x => {
    const sig = x.kind === 'dot' && x.n ? [x.disc, x.n, (x.per || []).join(',')].join('|') : '';
    if (sig && symSig.has(sig)) { symDisc.add(x.disc); const tr0 = SYM_TRADE[x.disc], nm = x.desc.charAt(0) + x.desc.slice(1).toLowerCase();
      add(item(tr0, nm, null, 'EA', [x.legendSheet, ...x.sheets].join(' / '), `the same ${x.n} marks also matched "${symSig.get(sig)}" — counted once there; count this one by hand`, null, { symbol: true, review: true, alt: [{ method: 'the same marks as ' + symSig.get(sig), qty: x.n }] }));
      fl(tr0, flag('legend', `"${nm}" and "${symSig.get(sig)}" matched the same ${x.n} marks — counted once (not ${x.n} + ${x.n}).`)); return; }
    if (sig) symSig.set(sig, x.desc.charAt(0) + x.desc.slice(1).toLowerCase());
    symDisc.add(x.disc); const tr = SYM_TRADE[x.disc], name = x.desc.charAt(0) + x.desc.slice(1).toLowerCase(), ref = [x.legendSheet, ...x.sheets].join(' / ');
    const skip = x.skipped.length ? `; left out (they repeat a floor): ${x.skipped.join(', ')}` : '';
    if (x.kind === 'dot' && x.n) add(item(tr, name, x.n, 'EA', ref, `legend symbol (${x.legendSheet}) matched on the plans by shape and size: ${x.per.join(', ')}${skip}`, 'yellow', { symbol: true }));
    else if (x.n) add(item(tr, name, null, 'EA', ref, `legend symbol is a plain ${x.kind} — ${x.n} found (${x.per.join(', ')}) but other marks look the same; confirm the count${skip}`, null, { symbol: true, review: true, alt: [{ method: 'open rings / circles of the legend size on the plans', qty: x.n }] }));
    else add(item(tr, name, null, 'EA', ref, x.kind === 'other' ? `legend symbol (${x.legendSheet}) is line work that is not matched automatically — count it` : `legend symbol (${x.legendSheet}) not found on the plans read — count it`, null, { symbol: true, review: true }));
  });
  ['P', 'E', 'FP'].forEach(d => { if (symDisc.has(d) || !sheets.some(x => x.disc === d && ['mep', 'plan'].includes(x.kind))) return; const tr = SYM_TRADE[d];
    if (!T[tr].items.length) fl(tr, flag('symbols', `No symbol legend was found on the ${d} sheets — ${d === 'P' ? 'fixtures' : d === 'E' ? 'devices / lights / panels' : 'sprinkler heads'} are not counted from symbols (review the sheets).`)); });
  const heads = cnt('FP', 'head'); if (heads.length && !(set.symbols || []).some(x => x.disc === 'FP' && x.n)) add(item('fire', 'Sprinkler head', heads.length, 'EA', refs('FP'), 'counted: head symbols on the fire protection sheets', 'yellow'));
  const cols = cnt('S', 'column'); if (cols.length) add(item('concrete', 'Column (footing locations)', cols.length, 'EA', refs('S') || levelRef, 'counted: columns in the drawing', 'yellow'));
  const ftg = cnt('S', 'footing'); if (ftg.length) { const unsized = ftg.filter(f => !f.size); add(item('concrete', 'Spread footing', ftg.length, 'EA', refs('S'), 'counted: footing marks on the foundation plan', 'yellow')); if (unsized.length) fl('concrete', flag('footing', `${unsized.length} footing${unsized.length > 1 ? 's have' : ' has'} no size in a footing schedule.`)); }
  const slabSaid = FX.pages.some(p => p.text.split('\n').some(l => /\bSLAB\b/i.test(l) && !E6.negated(l)));   /* + ESTFIX6: "SLAB BY OTHERS" / "EXISTING SLAB" is not ours */
  if (Lr.S && Lr.S.slab && !slabSaid && FX.pages.some(p => /\bSLAB\b/i.test(p.text))) fl(null, flag('question', '⚠ Question: the only slab notes say by others / existing — no slab taken off. Is any slab in our scope?'));
  if (Lr.S && Lr.S.slab && (slabSaid || !FX.pages.some(p => /\bSLAB\b/i.test(p.text)))) {
    const area = allRooms.filter(r => r.level === (levels[0] && levels[0].n)).reduce((a, r) => a + r.area, 0);
    add(item('concrete', `Slab on grade ${Lr.S.slab}" (first floor rooms)`, area || null, 'SF', refs('S'), 'thickness stated on the structural sheets × first floor room areas', 'yellow', { thicknessIn: Lr.S.slab }));
  }
  const paving = cnt('C', 'paving'); if (paving.length) add(item('site', 'Paving', paving.reduce((a, p) => a + (p.area || 0), 0), 'SF', refs('C'), 'measured: paving outlines on the site plan', 'yellow'));
  if (Lr.C && Lr.C.counts && Lr.C.counts.parking) add(item('site', 'Parking spaces', Lr.C.counts.parking, 'EA', refs('C'), 'stated count on the site plan', 'blue'));

  /* + AUTOTAKEOFF round 3: stone / brick veneer and wainscots named on the sheets — a blank line (the area is not measured here);
     the height only when a dimension is printed beside a "T.O. STONE" / "WAINSCOT" label, else it stays Needs info — never guessed */
  try { siteLines(set).forEach(x => x.flag ? fl(x.trade, flag(x.kind, x.flag)) : add(item(x.trade, x.item, x.qty, x.unit, x.ref, x.method, 'yellow', x.extra))); } catch (e) { /* none read */ }   /* + AUTOTAKEOFF round 4 */
  try { stoneLines(set).forEach(x => add(item('specialties', x.item, null, 'SF', x.ref, x.method, null, { needsInfo: x.needsInfo, height: x.height }))); } catch (e) { /* no stone */ }
  /* + ESTFIX5: quantities printed on the plans (🔵 with the sheet) and the scope templates the set calls for (site / civil, metal
     building, CMU, EIFS, the GC block) — a template line has a quantity only when the plans state one, else it is blank ("enter value") */
  try {
    const bl = FX.stated.find(q => q.kind === 'building');
    if (bl) add(item('gc', 'Building area (stated on the plans)', bl.qty, bl.unit, bl.ref, `stated on ${bl.ref}: “${bl.quote}”`, 'blue', { stated: true, info: true }));
    const tl = FX.templates.flatMap(k => EF.templateLines(k, FX.stated)), used = new Set(tl.filter(x => x.qty != null && x.unit !== 'LS').map(x => x.scope));
    FX.stated.filter(q => q.kind === 'noted' && !used.has(q.scope)).forEach(q => add(item(q.trade, q.item, q.qty, q.unit, q.ref, `stated on ${q.ref}: “${q.quote}”`, 'blue', { stated: true, scope: q.scope })));
    tl.forEach(x => add(item(x.trade, x.item, x.qty, x.unit, x.ref, x.method, x.confidence, { scope: x.scope, template: x.template })));
    if (FX.templates.length > 1) fl(null, flag('templates', `Scope templates added from what the plans show: ${FX.templates.map(k => EF.TEMPLATE_NAME[k]).join(', ')} — blank lines need a value; material lines are priced from your books, labor lines need a sub quote (🔎 Sub needed).`));
  } catch (e) { top.push(flag('templates', 'The scope templates could not be added: ' + s(e && e.message))); }
  try { applyCommercial(T, set, xt); if (set.layers) placeTagged(set, T); } catch (e) { top.push(flag('commercial', 'The commercial schedules could not be merged: ' + s(e && e.message))); }
  // question ids for blank items (PlanBuilder shows them under ❓ Questions)
  TRADES.forEach(([k]) => T[k].items.forEach((it, i) => { it.id = k + ':' + i + ':' + low(it.item).replace(/[^a-z0-9]+/g, '-').slice(0, 40); if (it.qty == null) it.question = true; }));
  return { trades: T, flags: top, questions: (set.questions || []).filter(q => q.answer == null).map(q => ({ id: q.id, kind: q.kind, sheet: q.sheet, text: q.text })), rooms: allRooms.length, levels: levels.length,
    facts: { unreadable: FX.unreadable, allUnreadable: FX.allUnreadable, walls: FX.walls, stated: FX.stated, templates: FX.templates, gcAsk: FX.gcAsk, role: FX.role } };
}

// ---------------------------------------------------------------- materials from quantities + rules
const ceilDiv = (a, b) => (b > 0 ? Math.ceil(a / b - 1e-9) : null);
const mat = (item, qty, unit, basis, key) => ({ item, qty: qty == null ? null : (unit === 'EA' || unit === 'SHEET' || unit === 'BOX' || unit === 'ROLL' || unit === 'BAG' || unit === 'PC' || unit === 'GAL' ? Math.ceil(qty - 1e-9) : r1(qty)), unit, basis, key: key || '' });
const usable = it => it && it.qty != null && it.confidence;   // blank or unsure items never feed materials

/** items of one trade + rules → [{ item, qty, unit, basis, key, from:[item ids] }]; blank items are skipped (listed in skipped). */
export function materialsFor(trade, items, rules = DEFAULT_RULES) {
  const R = mergeRules(rules), out = [], skipped = items.filter(i => i.qty == null).map(i => i.item);
  const sum = (re, unit) => items.filter(i => usable(i) && (!unit || i.unit === unit) && re.test(i.item)).reduce((a, i) => a + i.qty, 0);
  const push = (m, from) => { m.from = from; out.push(m); };
  if (trade === 'drywall') {
    const d = R.drywall, sf = sum(/board/i, 'SF');
    if (sf > 0) {
      const sheets = ceilDiv(sf * (1 + d.wastePct / 100), d.sheetSF);
      push(mat(`Drywall board ${d.sheetSF === 48 ? '4×12' : d.sheetSF === 32 ? '4×8' : d.sheetSF === 40 ? '4×10' : d.sheetSF + ' SF'} sheet`, sheets, 'SHEET', `${r1(sf)} SF × (1 + ${d.wastePct}% waste) ÷ ${d.sheetSF} SF per sheet`, 'drywall sheet ' + d.sheetSF), 'board');
      push(mat('Drywall screws (box)', ceilDiv(sheets * d.screwsPerSheet, d.screwsPerBox), 'BOX', `${sheets} sheets × ${d.screwsPerSheet} screws ÷ ${d.screwsPerBox} per box`, 'drywall screw box'), 'board');
      push(mat('Joint compound (box)', ceilDiv(sf, d.sfPerMudBox), 'BOX', `${r1(sf)} SF ÷ ${d.sfPerMudBox} SF per box`, 'joint compound'), 'board');
      push(mat('Joint tape (roll)', ceilDiv(sf, d.sfPerTapeRoll), 'ROLL', `${r1(sf)} SF ÷ ${d.sfPerTapeRoll} SF per roll`, 'drywall tape'), 'board');
    }
  } else if (trade === 'framing') {
    const f = R.framing, lf = sum(/wall$/i, 'LF'), hs = items.filter(i => usable(i) && /wall height/i.test(i.item)).map(i => i.qty), ops = sum(/openings/i, 'EA');
    if (lf > 0) {
      const spacing = f.spacingIn / 12, base = Math.ceil(lf / spacing) + 1, corner = Math.ceil(base * f.cornerPct / 100), extra = ops * f.studsPerOpening, studs = Math.ceil((base + corner + extra) * (1 + f.wastePct / 100));
      const h = hs.length ? Math.max(...hs) : null;
      push(mat(`Studs${h ? ' (' + r1(h) + ' ft walls)' : ''}`, studs, 'EA', `${r1(lf)} LF at ${f.spacingIn}" OC = ${base} + ${f.cornerPct}% corners ${corner} + ${ops} openings × ${f.studsPerOpening} = ${base + corner + extra}, + ${f.wastePct}% waste (the Estimate Builder's framing math)`, 'stud'), 'walls');
      push(mat('Plates / track (2 top + 1 bottom)', lf * f.platesPerLF * (1 + f.wastePct / 100), 'LF', `${r1(lf)} LF × ${f.platesPerLF} × (1 + ${f.wastePct}% waste)`, 'plate track'), 'walls');
    }
  } else if (trade === 'insulation') {
    const n = R.insulation, sf = sum(/insulation/i, 'SF');
    if (sf > 0) push(mat('Insulation (bag)', ceilDiv(sf * (1 + n.wastePct / 100), n.sfPerBag), 'BAG', `${r1(sf)} SF × (1 + ${n.wastePct}%) ÷ ${n.sfPerBag} SF per bag`, 'insulation batt'), 'walls');
  } else if (trade === 'paint') {
    const p = R.paint, sf = sum(/paint/i, 'SF');
    if (sf > 0) {
      push(mat('Wall paint (gal)', sf * p.coats * (1 + p.wastePct / 100) / p.sfPerGal, 'GAL', `${r1(sf)} SF × ${p.coats} coats ÷ ${p.sfPerGal} SF/gal${p.wastePct ? ' + ' + p.wastePct + '%' : ''}`, 'paint interior'), 'walls');
      if (p.primerCoats > 0) push(mat('Primer (gal)', sf * p.primerCoats * (1 + p.wastePct / 100) / p.sfPerGal, 'GAL', `${r1(sf)} SF × ${p.primerCoats} coat ÷ ${p.sfPerGal} SF/gal`, 'primer'), 'walls');
    }
  } else if (trade === 'flooring') {
    const fr = R.flooring;
    items.filter(i => usable(i) && i.unit === 'SF').forEach(i => {
      const t = low(i.finish || i.item), carpet = /carpet/.test(t), tile = /tile|porcelain|ceramic/.test(t) && !/vinyl|lvt|carpet tile/.test(t), w = carpet ? fr.carpetWastePct : tile ? fr.tileWastePct : fr.wastePct;
      if (carpet) push(mat(`${i.finish || i.item} (SY)`, i.qty * (1 + w / 100) / 9, 'SY', `${i.qty} SF × (1 + ${w}%) ÷ 9`, 'carpet ' + t), i.id);
      else push(mat(`${i.finish || i.item}`, i.qty * (1 + w / 100), 'SF', `${i.qty} SF × (1 + ${w}% waste)`, t), i.id);
    });
  } else if (trade === 'trim') {
    const tr = R.trim;
    items.filter(i => usable(i) && i.unit === 'LF').forEach(i => push(mat(`Base — ${i.finish || i.item} (${tr.stickFt} ft pieces)`, ceilDiv(i.qty * (1 + tr.wastePct / 100), tr.stickFt), 'PC', `${i.qty} LF × (1 + ${tr.wastePct}%) ÷ ${tr.stickFt} ft`, 'base ' + low(i.finish)), i.id));
  } else if (trade === 'doors' || trade === 'windows') {
    const tr = R.trim;
    let casingLF = 0;
    items.filter(i => usable(i) && i.mark).forEach(i => {
      push(mat(i.item.replace(/^(Door|Window) /, trade === 'doors' ? 'Door ' : 'Window '), i.qty, 'EA', 'one per opening', low(i.item)), i.id);
      const sz = parseSize(i.size); if (trade === 'doors' && sz) casingLF += i.qty * (2 * sz.h + sz.w) * tr.casingSides;
    });
    if (casingLF > 0) push(mat(`Door casing (${tr.stickFt} ft pieces)`, ceilDiv(casingLF * (1 + tr.wastePct / 100), tr.stickFt), 'PC', `${r1(casingLF)} LF (2 legs + head × ${tr.casingSides} sides of each scheduled door) × (1 + ${tr.wastePct}%) ÷ ${tr.stickFt} ft`, 'door casing'), 'doors');
  } else if (trade === 'ceilings') {
    const c = R.ceilings, sf = sum(/act/i, 'SF');
    if (sf > 0) { push(mat(`Ceiling tile ${c.tileSF === 4 ? '2×2' : '2×4'}`, ceilDiv(sf * (1 + c.wastePct / 100), c.tileSF), 'EA', `${r1(sf)} SF × (1 + ${c.wastePct}%) ÷ ${c.tileSF} SF`, 'ceiling tile'), 'act'); push(mat('Suspended grid (SF of ceiling)', sf * (1 + c.wastePct / 100), 'SF', `${r1(sf)} SF × (1 + ${c.wastePct}%)`, 'ceiling grid'), 'act'); }
  } else if (trade === 'concrete') {
    const c = R.concrete;
    items.filter(i => usable(i) && i.thicknessIn).forEach(i => push(mat(`Concrete for ${i.item} (CY)`, i.qty * i.thicknessIn / 12 / 27 * (1 + c.wastePct / 100), 'CY', `${i.qty} SF × ${i.thicknessIn}" ÷ 12 ÷ 27 × (1 + ${c.wastePct}%)`, 'concrete'), i.id));
  } else {
    // counts (fixtures, units, lights, heads …) are the material list as they are: one each
    items.filter(i => usable(i) && i.unit === 'EA').forEach(i => push(mat(i.item, i.qty, 'EA', 'one each (counted)', low(i.item)), i.id));
  }
  return { materials: out.filter(m => m.qty != null && m.qty > 0), skipped };
}

// ---------------------------------------------------------------- prices (PlanBuilder's order; never invented)
// sources: { plan: { <key>: price }, rateBook: [{desc, cost, unit, type}], products: [{name, cost, unit}], catalog: [{name, price, unit, placeholder}], list: [{desc, price, unit}] }
const UNIT = u => { const x = low(u).replace(/^per\s+/, '').replace(/\.$/, ''); const M = { sf: 'SF', 'sq ft': 'SF', sqft: 'SF', lf: 'LF', 'lin ft': 'LF', ft: 'LF', sheet: 'SHEET', sht: 'SHEET', sh: 'SHEET', gal: 'GAL', gallon: 'GAL', ea: 'EA', each: 'EA', pc: 'PC', piece: 'PC', box: 'BOX', bx: 'BOX', roll: 'ROLL', rl: 'ROLL', bag: 'BAG', bg: 'BAG', sy: 'SY', cy: 'CY', yd: 'CY' }; return M[x] || x.toUpperCase(); };
const unitOk = (a, b) => { const A = UNIT(a), B = UNIT(b); return A === B || (A === 'PC' && B === 'EA') || (A === 'EA' && B === 'PC'); };
const words = t => low(t).replace(/[^a-z0-9×]+/g, ' ').split(' ').filter(w => w.length > 1 && !/^(and|the|with|for|per|of|in|to|sheet|box|roll|bag|gal|pieces?|ft|ea|sf|lf|sy|cy|pc)$/.test(w));
function bestLine(m, lines, priceOf) {
  const want = words(m.key || m.item); if (!want.length) return null;
  let best = null, bs = 0;
  (lines || []).forEach(l => {
    const p = priceOf(l); if (!(p > 0) || !unitOk(l.unit, m.unit)) return;
    const have = new Set(words(l.desc || l.name)); const hit = want.filter(w => have.has(w)).length / want.length;
    if (hit >= 0.6 && hit > bs) { bs = hit; best = l; }
  });
  return best;
}
export const PRICE_ORDER = ['typed for this plan', 'CRM Rate Book', 'CRM Products', 'catalog price', 'price list'];   /* + ESTFIX6: no past-job prices */
/* + ROUND 5: the pricing DRAFT — only a price typed for this plan is a price; a match in the Rate Book / Products / a past job's
   approved line / the catalog / a price list is a SUGGESTION ("suggested — source: …") that staff approve per line or all at
   once (server-side, the price role). No match → "price needed", never a made-up number. */
export function suggestPrice(m, src = {}) {
  /* + ESTFIX6 (owner 12/14): only GrayCo's own prices (Rate Book, Products — incl. prices saved from the web price search —, the catalog,
     a supplier price list) with the source and its date; never a past job's price */
  const dt = e => { const d = s(e && (e.date || e.updatedAt || e.priceDate || e.at)).slice(0, 10); return d ? ', ' + d : ', date not recorded'; };
  const rb = bestLine(m, (src.rateBook || []).filter(r => !r.type || r.type === 'material'), l => +l.cost); if (rb) return { unitPrice: r2(+rb.cost), source: 'Rate Book ' + s(rb.desc) + dt(rb) };
  const pr = bestLine(m, src.products, l => +l.cost); if (pr) return { unitPrice: r2(+pr.cost), source: 'Products ' + s(pr.name) + (s(pr.store || pr.vendor) ? ' (' + s(pr.store || pr.vendor) + ')' : '') + dt(pr) };
  const ca = bestLine(m, (src.catalog || []).filter(p => !p.placeholder), l => +l.price); if (ca) return { unitPrice: r2(+ca.price), source: 'Catalog ' + s(ca.name) + dt(ca) };
  const li = bestLine(m, src.list, l => +l.price); if (li) return { unitPrice: r2(+li.price), source: 'Price list ' + s(li.desc) + dt(li) };
  return null;
}
export function priceMaterial(m, src = {}) {
  const plan = src.plan && src.plan[m.key]; if (plan > 0) return { unitPrice: r2(+plan), priceSource: PRICE_ORDER[0] };
  const sg = suggestPrice(m, src);
  return sg ? { unitPrice: null, priceSource: null, need: 'price needed', suggested: sg } : { unitPrice: null, priceSource: null, need: 'price needed' };
}
/** laborHours only from the owner's Rate Book lines priced per hour that name the trade with "hrs per <unit>" — otherwise null. */
export function laborFromRateBook(trade, items, rateBook) {
  const L = (rateBook || []).filter(r => r && r.type === 'labor' && +r.hoursPer > 0 && new RegExp(TRADE_NAME[trade] || trade, 'i').test(s(r.cat) + ' ' + s(r.desc)));
  if (!L.length) return null;
  const r = L[0], q = items.filter(i => usable(i) && unitOk(i.unit, r.unit)).reduce((a, i) => a + i.qty, 0);
  return q > 0 ? { hours: r1(q * +r.hoursPer), from: 'CRM Rate Book: ' + s(r.desc), per: s(r.unit) } : null;
}

// ---------------------------------------------------------------- the stored record (gc_kv gc_autotakeoff_<jobId>)
export function tradeRecord(trade, part, rules, prices) {
  const { materials, skipped } = materialsFor(trade, part.items, rules);
  const priced = materials.map(m => Object.assign({ item: m.item, qty: m.qty, unit: m.unit }, priceMaterial(m, prices), { basis: m.basis, key: m.key }));
  const need = priced.filter(m => m.unitPrice == null).length, sug = priced.filter(m => m.unitPrice == null && m.suggested).length;
  const flags = part.flags.slice();
  if (sug) flags.push(flag('priceDraft', `${sug} material price${sug > 1 ? 's are' : ' is'} suggested (Rate Book / Products / price list) — approve each line or “Approve all suggested”.`));
  if (need - sug > 0) flags.push(flag('price', `${need - sug} material${need - sug > 1 ? 's need' : ' needs'} a price (no match in the plan, the CRM Rate Book / Products, the catalog or a price list) — 🔍 find a material price.`));
  if (skipped.length) flags.push(flag('blank', `${skipped.length} quantit${skipped.length > 1 ? 'ies are' : 'y is'} blank and not in the material list until answered: ${skipped.join('; ')}.`));
  const sp = scopePricesFor(trade, part.items, prices);   /* + ESTFIX5 */
  const subN = sp.filter(x => x.state === 'sub').length;   /* + ESTFIX6 */
  if (subN) flags.push(flag('subNeeded', `${subN} labor / install line${subN > 1 ? 's' : ''}: ${E6.SUB_NEEDED} — never priced here; request sub quotes (📢 Put on bid portal → ✉️ Invite subs).`));
  return { items: part.items, materials: priced, laborHours: laborFromRateBook(trade, part.items, prices && prices.rateBook), total: priced.length && !need ? r2(priced.reduce((a, m) => a + m.qty * m.unitPrice, 0)) : null, approved: null, flags, scopePrices: sp, scopeTotal: null };
}
/* + ESTFIX6 (owner 12/14, replaces ESTFIX5's sent-proposal price suggestions): each scope line says HOW it is priced —
   'material' (its materials come from the trade's material list: Rate Book / Products / price list, with source + date),
   'sub' (labor / install / a sub trade: "🔎 Sub needed", no number — a sub's quote fills it), 'gc' (scope only; staff price it).
   A mixed line ("Metal building insulation" = material + install) is two lines. Nothing is ever suggested from another job. */
const SCOPE_LINE_TRADES = new Set(['gc', 'site', 'metal', 'masonry', 'eifs']);
const TEMPLATE_KIND = { 'metal-kit': 'material', 'metal-insulation': 'mixed', 'metal-erection': 'labor', precon: 'gc', mobilization: 'gc', demob: 'gc', cmu: 'mixed', eifs: 'labor', paving: 'mixed', site: 'labor' };
export function scopePricesFor(trade, items, prices) {
  const out = [];
  const one = (id, name, qty, unit, scope, kind) => {
    const k = kind || E6.kindOf(name);
    if (k === 'mixed') { one(id + ':m', name + ' — material', qty, unit, scope, 'material'); one(id + ':l', name + ' — labor / install', qty, unit, scope, 'labor'); return; }
    out.push({ id, item: name, qty: qty == null ? null : qty, unit, scope: scope || ((EF.scopeOf(name) || {}).key) || '', kind: k, state: k === 'material' ? 'material' : k === 'gc' ? 'gc' : 'sub', sellPrice: null,
      need: k === 'material' ? '' : k === 'gc' ? 'staff price' : E6.SUB_NEEDED });
  };
  if (SCOPE_LINE_TRADES.has(trade)) (items || []).filter(i => !i.info && !/^Exterior wall length/.test(i.item)).forEach(i => one(i.id || i.item, i.item, i.qty, i.unit, i.scope, TEMPLATE_KIND[i.scope]));
  else if ((items || []).length) one(trade + ':scope', (TRADE_NAME[trade] || trade) + ' — labor / install', null, 'LS', (EF.scopeOf(TRADE_NAME[trade] || trade) || {}).key, 'labor');
  return out;
}
/** buildSet output → the whole record. meta: { jobId, planFiles, by, at, ms, sheets } */
export function buildRecord(set, meta = {}, rules = DEFAULT_RULES, prices = {}) {
  const T = tradesFromSet(set, meta);
  const trades = {};
  TRADES.forEach(([k]) => { const p = T.trades[k]; if (p.items.length || p.flags.length) trades[k] = tradeRecord(k, p, rules, prices); });
  const xt = meta.types || [];
  const rec = { v: VERSION, at: meta.at || new Date().toISOString(), jobId: s(meta.jobId), planFiles: (meta.planFiles || []).map(String), by: s(meta.by), trades, flags: T.flags, questions: T.questions,
    source: { sheets: (set.sheets || []).length, levels: T.levels, rooms: T.rooms, ms: meta.ms || null, scale: (set.levels || []).map(L => ({ sheet: L.sheet, label: L.scale && L.scale.label, source: L.scale && L.scale.source })) },
    rulesUsed: mergeRules(rules) };
  /* + AUTOTAKEOFF round 3: which PDF layers each sheet has, and where each level's walls came from (the 📑 PDF layers report) */
  rec.pdfLayers = { total: +set.pdfLayerCount || 0, sheets: (set.sheets || []).filter(x => x.pdfLayers).slice(0, 200).map(x => { const by = {}; Object.entries(x.pdfLayers).forEach(([n, c]) => { const b = String(n).split('|').pop().trim().toUpperCase(); by[b] = (by[b] || 0) + c; });
      return { sheet: s(x.number), title: s(x.title).slice(0, 80), layers: Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 60).map(([n, c]) => ({ name: n, lines: c })), wallLines: (x.ocWalls || []).length }; }),
    levels: (set.levels || []).map(L => ({ level: s(L.name), sheet: s(L.sheet), wallsFrom: s(L.plan && L.plan.wallsFrom) || 'the floor plan’s line weights (the plan has no PDF layers)', check: L.wallCheck || null })) };
  try { rec.finishLegend = finishLegend(set, xt); rec.gaps = gapsOf(set, meta, xt); rec.needsPricing = needsPricing(rec, set, xt); } catch (e) { rec.flags.push(flag('commercial', 'Finish legend / gaps / pricing review not built: ' + s(e && e.message))); }
  /* + ESTFIX5: the review — every line ✅ (sure, with its source) or ⚠ (guessed / missing): the owner reviews only the ⚠ lines */
  markRecord(rec);
  if (T.facts) rec.facts = { unreadable: T.facts.unreadable.slice(0, 200), allUnreadable: !!T.facts.allUnreadable, walls: T.facts.walls, stated: T.facts.stated.slice(0, 60), templates: T.facts.templates, gcAsk: !!T.facts.gcAsk, role: T.facts.role || '' };
  return rec;
}
/** + ESTFIX5: ✅ / ⚠ on every item and scope price line; rec.review = { sure, check } */
export function markRecord(rec) {
  let sure = 0, check = 0;
  Object.values(rec.trades || {}).forEach(tr => {
    (tr.items || []).forEach(it => { const m = EF.markOf(it); it.mark = m.mark; it.markWhy = m.why; if (m.mark === '✅') sure++; else check++; });
    (tr.scopePrices || []).forEach(x => { x.mark = '⚠'; x.markWhy = x.state === 'sub' ? E6.SUB_NEEDED : x.state === 'gc' ? 'GC line — scope only; staff price it' : 'material — priced from the material list'; });   /* + ESTFIX6 */
  });
  rec.review = { sure, check };
  return rec;
}
/** recompute a trade's materials after its items changed (manual edits): approvals drop (the numbers changed). */
export function repriceTrade(trade, tr, rules, prices) {
  const fresh = tradeRecord(trade, { items: tr.items, flags: (tr.flags || []).filter(f => f.kind !== 'price' && f.kind !== 'blank') }, rules, prices);
  return Object.assign({}, tr, fresh, { approved: null });
}

// ---------------------------------------------------------------- manual wins
/** a person's edits: [{ id, qty, unit?, note? }] or new items [{ item, qty, unit }] → method 'manual' (kept on every re-run). */
export function applyManual(record, trade, edits, who, at) {
  const rec = JSON.parse(JSON.stringify(record || { trades: {} })); rec.trades = rec.trades || {};
  const tr = rec.trades[trade] = rec.trades[trade] || { items: [], materials: [], laborHours: null, total: null, approved: null, flags: [] };
  const stamp = { by: s(who), at: at || new Date().toISOString() };
  (edits || []).forEach(e => {
    const q = e.qty === '' || e.qty == null ? null : Number(e.qty);
    let it = e.id ? tr.items.find(i => i.id === e.id) : null;
    if (!it) { it = { id: trade + ':m:' + (tr.items.length + 1) + ':' + low(e.item).replace(/[^a-z0-9]+/g, '-').slice(0, 30), trade, item: s(e.item) || 'Manual item', unit: s(e.unit) || 'EA', ref: s(e.ref) || 'PlanBuilder (manual)' }; tr.items.push(it); }
    if (!it.auto && it.method !== 'manual') it.auto = { qty: it.qty, method: it.method, confidence: it.confidence };
    it.qty = q != null && isFinite(q) ? q : null; if (e.unit) it.unit = s(e.unit);
    it.method = 'manual'; it.confidence = it.qty != null ? 'manual' : null; it.manual = Object.assign({}, stamp, e.note ? { note: s(e.note) } : {});
    delete it.question; delete it.alt;
  });
  tr.approved = null;
  return rec;
}
/** a fresh auto run merged with the stored record: items a person set by hand stay as they are (manual wins), new auto items come in. */
export function mergeRun(stored, fresh) {
  if (!stored || !stored.trades) return fresh;
  const out = JSON.parse(JSON.stringify(fresh));
  Object.entries(stored.trades).forEach(([k, old]) => {
    const manual = (old.items || []).filter(i => i.method === 'manual');
    if (!manual.length) { if (old.approved && out.trades[k] && sameMaterials(old.materials, out.trades[k].materials)) out.trades[k].approved = old.approved; return; }
    const tr = out.trades[k] = out.trades[k] || { items: [], materials: [], laborHours: null, total: null, approved: null, flags: [] };
    manual.forEach(m => { const i = tr.items.findIndex(x => x.id === m.id || (x.item === m.item && x.unit === m.unit)); if (i > -1) tr.items[i] = Object.assign({}, m, { auto: { qty: tr.items[i].qty, method: tr.items[i].method, confidence: tr.items[i].confidence } }); else tr.items.push(m); });
    tr.manualKept = manual.length;
  });
  if (stored.accuracy) out.accuracy = stored.accuracy;
  return out;
}
const matSig = L => JSON.stringify((L || []).map(m => [m.item, m.qty, m.unit, m.unitPrice == null ? null : m.unitPrice]));
export const sameMaterials = (a, b) => matSig(a) === matSig(b);
export { matSig };

// accuracy (listed vs. bought) lives in /autotakeoff-core.js (shared with the server: accuracyFor, accuracyScore).
