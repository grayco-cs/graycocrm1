// patch P3DLAYERS: plan layers — the sheets of an uploaded plan set (or a picture) laid on the model's levels as Pascal "guide"
// underlays. Saved inside the job's scene as "gcLayers" (the sheet list, discipline, lock, order, archive); the picture's place
// (position / rotation / scale / opacity / shown) is Pascal's own guide node. Pure: no React, no Pascal (node tests import it).
//
//   A guide is drawn as a plane 10 m × scale wide, centred on its position, turned about the vertical axis by rotation[1].
//   A pixel (u, v) of the W × H sheet picture lands at   local = ((u/W − ½)·10s, (v/H − ½)·10s·H/W)   then turned and moved.
//   Scale is only ever set from two clicked points and a typed real length that a person confirms — never guessed.
import { FT, IN, fmtFtIn } from './units.mjs';

export const DISCIPLINES = ['Arch', 'Structural', 'MEP', 'Civil', 'Site', 'Other'];
export const SHEET_MAX_PAGES = 60;          // pages made into sheets from one PDF
export const LIMITS = { pdfBytes: 60 * 1048576, imageBytes: 25 * 1048576, sheetBytes: 15 * 1048576 };

let seq = 0;
/** a sheet id that is also its picture's handle in the editor (asset://<id>): 16 letters / digits */
export function newSheetId() {
  seq = (seq + 1) % 1296;
  const r = (Date.now().toString(36) + seq.toString(36).padStart(2, '0') + Math.random().toString(36).slice(2, 12)).replace(/[^0-9a-z]/g, '');
  return ('gs' + r).slice(0, 16).padEnd(16, '0');
}
export function newUploadId() { return 'up' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

export function emptyLayers() { return { v: 1, uploads: [], sheets: [] }; }
export function normalizeLayers(m) {
  const e = emptyLayers();
  if (!m || typeof m !== 'object') return e;
  e.uploads = (Array.isArray(m.uploads) ? m.uploads : []).filter((u) => u && u.id).map((u) => Object.assign({}, u));
  e.sheets = (Array.isArray(m.sheets) ? m.sheets : []).filter((s) => s && s.id).map((s, i) => Object.assign({
    name: 'Sheet', no: '', title: '', disc: 'Other', levelId: null, nodeId: null, visible: true, opacity: 60, locked: false, order: i, archived: false,
  }, s, { disc: DISCIPLINES.includes(s.disc) ? s.disc : 'Other' }));
  return e;
}
/** the sheets in drawing order (bottom first), archived ones left out unless asked */
export function ordered(layers, opt) {
  const all = (layers && layers.sheets) || [];
  return all.filter((s) => (opt && opt.archived) || !s.archived).slice().sort((a, b) => (a.order - b.order) || String(a.id).localeCompare(String(b.id)));
}
/** move one sheet up / down the stack (dir +1 = toward the top); orders are rewritten 0..n-1 */
export function reorder(layers, id, dir) {
  const L = ordered(layers);
  const i = L.findIndex((s) => s.id === id); const j = i + (dir > 0 ? 1 : -1);
  if (i < 0 || j < 0 || j >= L.length) return layers;
  const t = L[i]; L[i] = L[j]; L[j] = t;
  const pos = {}; L.forEach((s, k) => { pos[s.id] = k; });
  return Object.assign({}, layers, { sheets: layers.sheets.map((s) => (s.id in pos ? Object.assign({}, s, { order: pos[s.id] }) : s)) });
}
/** the little height each layer sits above its level so a sheet higher in the stack draws over the one below */
export const lift = (order) => 0.002 + 0.002 * (+order || 0);
export function filterByDisc(layers, disc) { return ordered(layers).filter((s) => !disc || disc === 'All' || s.disc === disc); }
export function guessDisc(no) {
  const p = (/^([A-Z]{1,3})/.exec(String(no || '').toUpperCase()) || [])[1] || '';
  if (/^(A|AD|ID|I|G|T)$/.test(p)) return 'Arch';
  if (/^S$/.test(p)) return 'Structural';
  if (/^(M|P|E|FP|F|MP|PL|EL|H)$/.test(p)) return 'MEP';
  if (/^(C|CS|CG|CU)$/.test(p)) return 'Civil';
  if (/^(L|SP|ST)$/.test(p)) return 'Site';
  return 'Other';
}

/* ------------------------------------------------------------------ the sheet number / title from the page's own words */
const SHEET_RX = /\b(FP|AD|ID|EL|MP|PL|CS|CG|CU|[ASCMPEGLDIHTF])[-.]?(\d{1,3}(?:\.\d{1,2})?[A-Z]?)\b/;
const TITLE_RX = /(PLAN|PLANS|SCHEDULES?|ELEVATIONS?|SECTIONS?|DETAILS?|NOTES|INDEX|COVER|LEGEND|DIAGRAMS?|RISER|SITE|FINISH(ES)?)\b/;
/** page text (lines) → { no: 'A-101', title: 'FIRST FLOOR PLAN' } — empty strings when the text does not say */
export function sheetLabel(text) {
  const lines = String(text || '').split('\n').map((x) => x.trim()).filter(Boolean);
  let no = '', title = '';
  for (const l of lines) { const m = /\bSHEET(?:\s*(?:NO\.?|NUMBER|#))?\s*[:.]?\s*([A-Z]{1,3}[-.]?\d{1,3}(?:\.\d{1,2})?[A-Z]?)\b/.exec(l); if (m) { no = m[1]; break; } }
  if (!no) for (const l of lines.slice().reverse()) { if (l.length <= 9) { const m = SHEET_RX.exec(l); if (m && m[0].length >= l.length - 1) { no = m[0]; break; } } }
  if (no) no = no.replace(/^([A-Z]{1,3})[.\s]?(\d)/, '$1-$2');
  for (const l of lines) { if (l.length >= 6 && l.length <= 60 && TITLE_RX.test(l) && l === l.toUpperCase() && !/^SHEET\b/.test(l) && !/\bSCHEDULE\b.*\b(NO|MARK)\b/.test(l)) { title = l; break; } }
  return { no, title };
}
export function sheetName(lbl, fallback) { return [lbl && lbl.no, lbl && lbl.title].filter(Boolean).join(' ') || fallback || 'Sheet'; }

/* ------------------------------------------------------------------ the picture ↔ the model (metres, the level's plan) */
/** a pixel of a W × H picture → its place on a scale-1 guide, before turning */
export function localOf(sheet, u, v) {
  const W = +sheet.w || 1, H = +sheet.h || 1;
  return [(u / W - 0.5) * 10, (v / H - 0.5) * 10 * (H / W)];
}
function turn(p, phi) { const c = Math.cos(phi), s = Math.sin(phi); return [p[0] * c + p[1] * s, -p[0] * s + p[1] * c]; }
/** guide = { position: [x, y, z], rotation: [0, phi, 0], scale } → a pixel's (x, z) on the level */
export function pixToWorld(guide, sheet, u, v) {
  const s = +guide.scale || 1, phi = (guide.rotation && +guide.rotation[1]) || 0;
  const l = localOf(sheet, u, v), t = turn([l[0] * s, l[1] * s], phi);
  return [(guide.position ? +guide.position[0] : 0) + t[0], (guide.position ? +guide.position[2] : 0) + t[1]];
}
export function worldToPix(guide, sheet, x, z) {
  const s = +guide.scale || 1, phi = (guide.rotation && +guide.rotation[1]) || 0;
  const d = turn([x - (guide.position ? +guide.position[0] : 0), z - (guide.position ? +guide.position[2] : 0)], -phi);
  const W = +sheet.w || 1, H = +sheet.h || 1;
  return [((d[0] / s) / 10 + 0.5) * W, ((d[1] / s) / (10 * H / W) + 0.5) * H];
}
const ang = (d) => Math.atan2(d[1], d[0]);
/** align: B's two clicked pixels must land on the two (x, z) points clicked on A → B's new { position, rotation, scale } */
export function solveAlign(guideB, sheetB, pixB, worldA) {
  const l1 = localOf(sheetB, pixB[0][0], pixB[0][1]), l2 = localOf(sheetB, pixB[1][0], pixB[1][1]);
  const dL = [l2[0] - l1[0], l2[1] - l1[1]], dT = [worldA[1][0] - worldA[0][0], worldA[1][1] - worldA[0][1]];
  const nL = Math.hypot(dL[0], dL[1]), nT = Math.hypot(dT[0], dT[1]);
  if (nL < 1e-9 || nT < 1e-9) return null;
  const s = nT / nL, phi = ang(dL) - ang(dT);
  const t = turn([l1[0] * s, l1[1] * s], phi);
  const y = guideB.position ? +guideB.position[1] : 0;
  return { position: [worldA[0][0] - t[0], y, worldA[0][1] - t[1]], rotation: [0, phi, 0], scale: s };
}
/** align by A's pixels: A's pixels → points on the level → solveAlign */
export function solveAlignToSheet(guideA, sheetA, pixA, guideB, sheetB, pixB) {
  return solveAlign(guideB, sheetB, pixB, [pixToWorld(guideA, sheetA, pixA[0][0], pixA[0][1]), pixToWorld(guideA, sheetA, pixA[1][0], pixA[1][1])]);
}
/** scale: the two clicked pixels are realM metres apart → the new scale; the first point stays where it is on the level */
export function solveScale(guide, sheet, p1, p2, realM) {
  if (!(realM > 0)) return null;
  const l1 = localOf(sheet, p1[0], p1[1]), l2 = localOf(sheet, p2[0], p2[1]);
  const d = Math.hypot(l2[0] - l1[0], l2[1] - l1[1]); if (d < 1e-9) return null;
  const s = realM / d, phi = (guide.rotation && +guide.rotation[1]) || 0;
  const w1 = pixToWorld(guide, sheet, p1[0], p1[1]);
  const t = turn([l1[0] * s, l1[1] * s], phi);
  const y = guide.position ? +guide.position[1] : 0;
  const pxLen = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
  return { position: [w1[0] - t[0], y, w1[1] - t[1]], rotation: [0, phi, 0], scale: s, pxLen, realM,
    /* what the person confirms: "1 inch on this sheet = …" is not known (no print size); the clicked distance is shown instead */
    label: fmtFtIn(realM) + ' over ' + Math.round(pxLen) + ' px' };
}
/** what a guide's scaleReference (Pascal) holds for a confirmed scale */
export function scaleReference(sheet, p1, p2, realM) {
  const l1 = localOf(sheet, p1[0], p1[1]), l2 = localOf(sheet, p2[0], p2[1]);
  const units = Math.hypot(l2[0] - l1[0], l2[1] - l1[1]);
  return { start: l1, end: l2, realLengthMeters: realM, measuredLengthUnits: units, metersPerUnit: realM / units, displayLength: Math.round((realM / FT) * 100) / 100, displayUnit: 'feet', label: fmtFtIn(realM) };
}
export const distM = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
export { FT, IN };
