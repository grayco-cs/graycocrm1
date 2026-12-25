// What each sheet of a plan set is, from its text: the sheet number and title from the title block (A101 "FIRST
// FLOOR PLAN"), the discipline (Architectural, Structural, Civil, Mechanical, Plumbing, Electrical, Fire protection,
// Landscape), the kind (floor plan, reflected ceiling plan, elevation, section, schedule, foundation / framing plan,
// site plan, MEP plan …) and the level it shows. Also the sheet index on a cover sheet, level elevations from
// sections / elevations, and ceiling heights from reflected ceiling plans. Pure functions: the tests run them in Node.

import { parseDim } from './planscale.js';

export const DISCIPLINES = [
  ['A', 'Architectural', '#ff9f43'], ['S', 'Structural', '#ff4a3d'], ['C', 'Civil / site', '#a98a5f'], ['M', 'Mechanical', '#9fb3c8'],
  ['P', 'Plumbing', '#3b82f6'], ['E', 'Electrical', '#ffd23f'], ['FP', 'Fire protection', '#ff5f7e'], ['L', 'Landscape', '#6fae5a'], ['G', 'General', '#8a94a6'],
];
export const DISC_NAME = Object.fromEntries(DISCIPLINES.map(d => [d[0], d[1]]));
export const DISC_COLOR = Object.fromEntries(DISCIPLINES.map(d => [d[0], d[2]]));
// prefixes used on real sets → our layers
const PREFIX = { A: 'A', AD: 'A', AE: 'A', D: 'A', ID: 'A', I: 'A', Q: 'A', K: 'A', S: 'S', SD: 'S', C: 'C', CS: 'C', CG: 'C', CU: 'C', CE: 'C', V: 'C', M: 'M', MH: 'M', H: 'M', MP: 'P', P: 'P', PL: 'P', E: 'E', EL: 'E', EP: 'E', LT: 'E', T: 'E', TN: 'E', FA: 'E', FP: 'FP', F: 'FP', FS: 'FP', L: 'L', LP: 'L', LI: 'L', G: 'G', GI: 'G', T0: 'G', CV: 'G', X: 'G' };
export const SHEET_NO = /^([A-Z]{1,3})[-.\s]?(\d{1,3}(?:\.\d{1,2})?[A-Z]?)$/;

const KINDS = [
  ['rcp', /REFLECTED\s+CEILING|\bR\.?C\.?P\.?\b|CEILING\s+PLAN/],
  ['demo', /DEMO(LITION)?\s+PLAN/],
  ['foundation', /FOUNDATION\s+PLAN|FOOTING\s+PLAN/],
  ['framing', /FRAMING\s+PLAN|FRAMING\b/],
  ['site', /SITE\s+PLAN|GRADING|UTILITY\s+PLAN|PAVING|EROSION|CIVIL|SITE\s+UTILIT/],
  ['landscape', /LANDSCAPE|PLANTING|IRRIGATION/],
  ['roof', /ROOF\s+PLAN/],
  ['enlarged', /ENLARGED|PARTIAL\s+PLAN|\bDETAIL(ED)?\s+PLAN/],
  ['finishplan', /FINISH\s+PLAN|FURNITURE|SIGNAGE|EQUIPMENT\s+PLAN|FLOOR\s+PATTERN/],   // (AUTOTAKEOFF: interiors' finish / furniture plans are not the floor plan)
  ['schedule', /SCHEDULES?\b/],
  ['elevation', /ELEVATIONS?\b/],
  ['section', /SECTIONS?\b/],
  ['detail', /DETAILS?\b/],
  ['cover', /COVER|TITLE\s+SHEET|SHEET\s+INDEX|DRAWING\s+INDEX/],
  ['notes', /NOTES|LEGEND|CODE|ABBREVIATION|SPECIFICATION|LIFE\s+SAFETY|ACCESSIBILITY|RISER|DIAGRAM|PHOTOS?\b/],
  ['plan', /PLANS?\b/],
];

/** Level number from words: FIRST / 1ST / GROUND / MAIN / LEVEL 2 / SECOND / BASEMENT / MEZZANINE … (null if none). */
export function levelFromText(s) {
  const t = String(s || '').toUpperCase();
  const W = [['BASEMENT', 0], ['CELLAR', 0], ['LOWER LEVEL', 0], ['GROUND', 1], ['FIRST', 1], ['1ST', 1], ['MAIN', 1], ['SECOND', 2], ['2ND', 2], ['UPPER', 2], ['THIRD', 3], ['3RD', 3], ['FOURTH', 4], ['4TH', 4], ['FIFTH', 5], ['5TH', 5], ['SIXTH', 6], ['6TH', 6], ['SEVENTH', 7], ['EIGHTH', 8], ['MEZZANINE', 1.5]];
  let m = t.match(/\b(?:LEVEL|LVL|FLOOR|FLR)\s*(\d{1,2})\b/); if (m) return +m[1];
  m = t.match(/\b(\d{1,2})(?:ST|ND|RD|TH)\s+(?:FLOOR|FLR|LEVEL)\b/); if (m) return +m[1];
  for (const [w, n] of W) if (new RegExp('\\b' + w + '\\b').test(t)) return n;
  return null;
}
export function levelName(n) {
  if (n === 0) return 'Basement';
  if (n === 1.5) return 'Mezzanine';
  return ['', 'First floor', 'Second floor', 'Third floor', 'Fourth floor', 'Fifth floor', 'Sixth floor', 'Seventh floor', 'Eighth floor'][n] || 'Level ' + n;
}
export function disciplineOf(number, title = '') {
  const t = String(title).toUpperCase();
  if (/\bSTRUCTURAL|FOUNDATION|FRAMING\b/.test(t) && !/^ARCHITECTURAL\b/.test(t.trim())) return 'S';   /* + PBSWEEP: "ARCHITECTURAL FOUNDATION PLAN" is the architect's sheet */
  if (/\bFIRE\s+(SPRINKLER|PROTECTION|SUPPRESSION)/.test(t)) return 'FP';
  if (/\bPLUMBING\b/.test(t)) return 'P';
  if (/\bMECHANICAL|HVAC\b/.test(t)) return 'M';
  if (/\bELECTRICAL|LIGHTING|POWER\s+PLAN|PANEL\s+SCHED/.test(t)) return 'E';
  if (/\bLANDSCAPE|PLANTING|IRRIGATION/.test(t)) return 'L';
  if (/\bSITE\s+PLAN|GRADING|UTILITY\s+PLAN|CIVIL|PAVING/.test(t)) return 'C';
  if (/^SD/i.test(String(number || '')) && /FLOOR\s+PLAN|LAYOUT|SPACE\s+PLAN/.test(t)) return 'A';   /* PLANEXACT: SD-1 on a tenant's layout = schematic design; structural details carry no floor plan */
  const m = String(number || '').toUpperCase().match(SHEET_NO);
  if (m) { const p = m[1]; if (PREFIX[p]) return PREFIX[p]; if (PREFIX[p[0]]) return PREFIX[p[0]]; }
  return t ? 'A' : 'G';
}
export function kindOf(title, disc) {
  const t = String(title || '').toUpperCase();
  for (const [k, re] of KINDS) if (re.test(t)) {
    if (k === 'plan') return ['M', 'P', 'E', 'FP'].includes(disc) ? 'mep' : disc === 'S' ? 'framing' : disc === 'C' ? 'site' : disc === 'L' ? 'landscape' : 'plan';
    return k;
  }
  return 'other';
}

/**
 * The title block: sheet number (the biggest text that looks like A101 / S-2.1, favouring the lower right) and title.
 * texts: textRuns of the sheet (points, y down). index: Map(number → title) from the cover, if read.
 */
export function sheetIdentity(texts, pageW, pageH, index = null) {
  const hs = texts.map(t => t.h).sort((a, b) => a - b), med = hs[hs.length >> 1] || 8;
  let num = null, best = 0;
  texts.forEach(t => {
    const s = t.text.toUpperCase().replace(/\s+/g, '');
    const m = s.match(SHEET_NO); if (!m) return;
    if (/^(SF|W|WC|LAV|UR|SD|RD|CD|RTU|AHU|VAV|EF|F|CF|L|LP|DP|P|D|T|MS|SK|DF|EWC|WH|FD)$/.test(m[1]) && t.h < med * 2.5) return;   // tags, not sheet numbers
    const pos = (t.x / pageW) * 0.6 + (t.y / pageH) * 0.4;
    const score = t.h * (0.6 + pos);
    if (t.h >= med * 1.3 && score > best) { best = score; num = { text: m[1] + m[2], raw: t.text, t }; }
  });
  let title = '';
  if (num && index && index.has(num.text)) title = index.get(num.text);
  if (!title) {
    // the biggest text with a drawing word, nearest the sheet number (title block), else anywhere
    const cands = texts.filter(t => t !== (num && num.t) && /PLAN|ELEVATION|SECTION|SCHEDULE|DETAIL|NOTES|COVER|INDEX|CEILING|SITE|FOUNDATION|FRAMING|ROOF|LEGEND|DIAGRAM|PHOTOS|ANALYSIS/i.test(t.text) && t.text.length < 60 && !/^SEE\b|\bSEE\b.*\bFOR\b/i.test(t.text));
    const near = t => num ? Math.hypot(t.x - num.t.x, t.y - num.t.y) : 0;
    /* + PBSWEEP: a run printed 3+ times on the sheet is a level marker or a callout ("ROOF BEARING" on every elevation), not the title */
    const reps = new Map(); texts.forEach(t => { const k = t.text.toUpperCase().trim(); reps.set(k, (reps.get(k) || 0) + 1); });
    const rep = t => (reps.get(t.text.toUpperCase().trim()) || 0) >= 3 ? 5 : 0;
    cands.sort((a, b) => (near(a) - near(b)) / 200 - (b.h - a.h) + rep(a) - rep(b));
    const inBlock = num ? cands.filter(t => near(t) < Math.max(pageW, pageH) * 0.25) : [];
    const pick = inBlock[0] || cands[0];
    title = (pick || {}).text || '';
    /* + PBSWEEP: a title block stacks a title on two runs ("EXTERIOR" over "ELEVATIONS", "ARCHITECTURAL" over "FOUNDATION PLAN") */
    if (pick && num && near(pick) < Math.max(pageW, pageH) * 0.25) {
      const cx = t => (t.cx ?? (t.x + (t.w || t.text.length * t.h * 0.6) / 2));
      const up = texts.find(u => u !== pick && u !== num.t && u.y < pick.y && pick.y - u.y < pick.h * 1.9 && Math.abs(u.h - pick.h) < pick.h * 0.2 && Math.abs(cx(u) - cx(pick)) < Math.max(pick.h * 3, (pick.w || 0) / 2) && /^[A-Z][A-Z &\/-]{2,30}$/.test(u.text.trim()) && !/REVISED|PROJECT|DATE|DRAWN|SHEET|CLUB|ISSUE/.test(u.text.toUpperCase()));
      if (up && !title.toUpperCase().includes(up.text.toUpperCase().trim())) title = up.text.trim() + ' ' + title;
    }
  }
  title = title.toUpperCase().replace(/\s+/g, ' ').trim();
  const number = num ? num.text : '';
  const disc = disciplineOf(number, title), kind = kindOf(title, disc);
  return { number, title, disc, kind, level: levelFromText(title) };
}

/** The sheet index on a cover: rows of "A101   FIRST FLOOR PLAN" → Map(number → title). */
export function sheetIndex(texts) {
  const map = new Map();
  texts.forEach(t => {
    const s = t.text.toUpperCase().replace(/\s+/g, '');
    if (!SHEET_NO.test(s)) return;
    const m = s.match(SHEET_NO), num = m[1] + m[2];
    // the title: text on the same row to the right
    const row = texts.filter(u => u !== t && Math.abs(u.y - t.y) < Math.max(2, t.h * 0.4) && u.x > t.x && u.x - t.x < 400 && /[A-Z]{3,}/i.test(u.text)).sort((a, b) => a.x - b.x);
    if (row[0] && !SHEET_NO.test(row[0].text.toUpperCase().replace(/\s+/g, ''))) map.set(num, row[0].text.toUpperCase().trim());
  });
  return map.size >= 2 ? map : new Map();
}

/**
 * Level elevations from sections / elevations: "LEVEL 2" (or SECOND FLOOR, ROOF, TOP OF PLATE) with "EL. 14'-0"" next to it.
 * Returns [{ name, level (number|null), top (roof / plate), elev (ft) }] sorted by elevation.
 */
export function levelMarks(texts) {
  const marks = [];
  texts.forEach(t => {
    const s = t.text.toUpperCase();
    const isTop = /\bROOF\b|TOP\s+OF\s+(PLATE|WALL|STEEL|PARAPET)|T\.?\s*O\.?\s*(PLATE|STEEL|WALL)|\bPLATE\b|BEARING/.test(s);
    const lv = levelFromText(s);
    if (lv === null && !isTop) return;
    if (s.length > 40 || /PLAN|ELEVATION|SECTION|SCHEDULE/.test(s)) return;
    if (isTop && lv === null && (/\.\s*$|UNDER|ABOVE|BELOW|SEE\b|REF\b|VENT|REWORK|EXIST/.test(s) || s.split(/\s+/).length > 4)) return;   /* + ROUND 5: a note, not a level mark */
    // the elevation value: in the same text or the nearest text just below / beside it
    let v = valueIn(s);
    if (!isFinite(v)) {
      let best = null, bd = Infinity;
      texts.forEach(u => { if (u === t) return; const val = valueIn(u.text.toUpperCase()); if (!isFinite(val)) return; const d = Math.hypot(u.x - t.x, (u.y - t.y) * 1.2); if (d < Math.max(30, t.h * 4) && d < bd && u.y >= t.y - t.h) { bd = d; best = val; } });
      /* + ROUND 5: the value printed under the mark's right end (SECOND FLOOR / 9' - 2") — one line down, within the label's width */
      if (best === null) texts.forEach(u => { if (u === t) return; const val = valueIn(u.text.toUpperCase()); if (!isFinite(val)) return; const dy = u.y - t.y, w = t.w || t.text.length * t.h * 0.6; if (dy > 0 && dy < t.h * 2.2 && u.x > t.x - t.h && u.x < t.x + w + t.h * 2 && dy < bd) { bd = dy; best = val; } });
      // the datum floor ("FIRST FLOOR (280.00 FF)", "LEVEL 1") printed with no relative value is 0'-0"
      if (best === null && lv === 1 && !isTop && /^(FIRST|1ST|GROUND)\s+FLOOR\b|^LEVEL\s*(1|ONE)\b/.test(s.replace(/\(.*\)/, '').trim()) && s.replace(/\(.*\)/, '').trim().split(/\s+/).length <= 3) best = 0;
      v = best === null ? NaN : best;
    }
    if (isFinite(v)) marks.push({ name: t.text.trim(), level: isTop && lv === null ? null : lv, top: isTop && lv === null, elev: v });
  });
  // one mark per name (first wins), sorted
  const seen = new Set();
  return marks.filter(m => { const k = m.name.toUpperCase() + (m.top ? '|' + m.elev.toFixed(2) : ''); if (seen.has(k)) return false; seen.add(k); return true; }).sort((a, b) => a.elev - b.elev);
}
function valueIn(s) {
  const m = s.match(/(?:EL\.?|ELEV\.?|\+)?\s*(-?\d+\s*'\s*-?\s*\d*(?:\s+\d+\/\d+)?\s*"?)\s*(?:A\.?F\.?F\.?)?$/);
  return m ? parseDim(m[1]) : NaN;
}
/** Floor-to-floor heights per level number from level marks: Map(level → { elev, f2f }). */
export function levelHeights(marks) {
  const floors = marks.filter(m => m.level !== null).sort((a, b) => a.elev - b.elev);
  const tops = marks.filter(m => m.top).sort((a, b) => a.elev - b.elev);
  const out = new Map();
  floors.forEach((f, i) => {
    const up = floors.find(g => g.elev > f.elev + 0.01), next = up ? up.elev : (tops.find(t => t.elev > f.elev) || {}).elev;
    if (!out.has(f.level)) out.set(f.level, { elev: f.elev, f2f: next > f.elev ? next - f.elev : null });
  });
  return out;
}

/** Ceiling tags on a reflected ceiling plan: "ACT 2x4" + "9'-0" AFF" → [{ x, y, height, type }] (sheet points). */
export function ceilingTags(texts) {
  const out = [];
  texts.forEach(t => {
    const s = t.text.toUpperCase();
    const m = s.match(/(\d+\s*'\s*-?\s*\d*(?:\s+\d+\/\d+)?\s*"?)\s*(A\.?F\.?F\.?|CLG|CEILING|CEIL\.?)|(?:CLG\.?|CEILING)\s*(?:HT\.?|HEIGHT)?\s*[:=]?\s*(\d+\s*'\s*-?\s*\d*\s*"?)/);
    if (!m) return;
    const h = parseDim(m[1] || m[3]); if (!(h > 6 && h < 40)) return;
    // the ceiling type: a text right above it (ACT 2x4, GYP BD, OPEN TO STRUCTURE)
    const above = texts.filter(u => u !== t && Math.abs(u.x - t.x) < Math.max(40, t.w) && u.y < t.y && t.y - u.y < t.h * 3 && /ACT|ACOUSTIC|GYP|GWB|DRYWALL|OPEN|EXPOSED|WOOD|METAL|TILE|2\s*X\s*[24]/i.test(u.text)).sort((a, b) => b.y - a.y)[0];
    out.push({ x: t.cx ?? t.x, y: t.cy ?? t.y, height: h, type: above ? above.text.toUpperCase() : (s.match(/ACT[^']*|GYP[^']*/) || [''])[0].trim() });
  });
  return out;
}
