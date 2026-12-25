// Commercial plan sets: the schedules a commercial CD set carries and the residential reader (planspec.readPlanText) does not
// parse — the multi-row OPENING / DOOR schedule (door + frame groups, pair, fire rating, hardware remarks), the room finish
// schedule with N / S / E / W wall columns and finish CODES (CPT-1, LVT-2, PT-1 …), the FINISH KEY / legend that says what
// each code is (description, manufacturer, product), and every other "… SCHEDULE" with a tag column (toilet accessories,
// light fixtures, plumbing fixtures, air devices, equipment).
//
// What it gives:
//   readCommercial(texts)        → { rooms, doors, finishKey, schedules, remarks } for one sheet (pure, text only)
//   TYPES                        → the typed objects PlanBuilder knows (trade, takeoff unit, 3D look, catalog words)
//   typeOf(text, kind)           → a TYPES entry or null (null = a gap: "missing from PlanBuilder")
//   commercialTrades(set, rec)   → the takeoff items those schedules add (🔵 when the schedule names it; never a guessed count)
//   gapsOf(set, rec, meta)       → the gaps (things on the plans we have no type for) — auto-built when the plans size them
//   autoBuild(entry) — the shared list's merge / promote / Markdown are in autotakeoff-core.js
// Prices are never here: material lines go through the pricing order (autotakeoff.priceMaterial) like any other line.

const s = v => (v == null ? '' : String(v)).trim();
const up = v => s(v).toUpperCase();
/* + ESTFIX5: a schedule / legend row that is a NOTE (a sentence: "CONTRACTOR SHALL VERIFY …") is not an item */
export const noteLike = t => { const x = s(t), w = x.split(/\s+/).filter(Boolean).length; return /\b(SHALL|CONTRACTOR|VERIFY|REFER\s+TO|SEE\s+(SHEET|DETAIL|SPEC)|COORDINATE|UNLESS\s+OTHERWISE|PROVIDE\s+ALL|ALL\s+WORK)\b/i.test(x) || (w >= 6 && /[.;]$/.test(x)) || w >= 16; };
const norm = v => s(v).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export const CODE_RE = /^[A-Z]{1,6}-\d{1,3}[A-Z]?$/;
const MARK_RE = /^[A-Z]?\d{1,4}[A-Z]?(\.\d{1,2})?[A-Z]?$/;
const ROOMNO_RE = /^[A-Z]?\d{2,4}(\.\d{1,2})?[A-Z]?$/;
const TAG_RE = /^[A-Z]{0,4}-?\d{0,3}(\.\d{1,2})?[A-Z]?$/;

// ---------------------------------------------------------------- rows / headers
const cx = t => t.x + (t.w || s(t.text).length * (t.h || 8) * 0.55) / 2;
function rowsOf(texts, tol = 3) {
  const list = texts.filter(t => s(t.text) && !t.rot).slice().sort((a, b) => a.y - b.y || a.x - b.x), rows = [];
  for (const t of list) { const r = rows.length && Math.abs(rows[rows.length - 1].y - t.y) <= tol ? rows[rows.length - 1] : null; if (r) r.cells.push(t); else rows.push({ y: t.y, cells: [t] }); }
  rows.forEach(r => r.cells.sort((a, b) => a.x - b.x));
  return rows;
}
/** a header cell's full label: the words stacked above it (two-line headers) */
function label(rows, ri, cell, up1 = 40, dx = 60) {
  const parts = [];
  for (let k = ri - 1; k >= 0 && rows[ri].y - rows[k].y <= up1; k--) {
    const near = rows[k].cells.filter(c => Math.abs(cx(c) - cx(cell)) <= dx).sort((a, b) => Math.abs(cx(a) - cx(cell)) - Math.abs(cx(b) - cx(cell)))[0];
    if (near) parts.unshift(s(near.text));
  }
  return [...parts, s(cell.text)].join(' ').replace(/\s+/g, ' ');
}
const wOf = t => t.w || s(t.text).length * (t.h || 8) * 0.55;
/** the column a data cell belongs to: the header it overlaps most, else the nearest header center */
const nearestCol = (cols, t) => {
  let best = null, ov = 0; const a0 = t.x, a1 = t.x + wOf(t);
  cols.forEach(c => { const o = Math.min(a1, c.cell.x + wOf(c.cell)) - Math.max(a0, c.cell.x); if (o > ov) { ov = o; best = c; } });
  if (best) return best;
  let d = 1e9; cols.forEach(c => { const e = Math.abs(cx(c.cell) - cx(t)); if (e < d) { d = e; best = c; } }); return best;
};

// ---------------------------------------------------------------- the opening (door) schedule
function doorKey(lab, group) {
  const L = up(lab);
  if (/OPENING|\bMARK\b|DOOR\s*(NO|NUM|#)|^NO\.?$/.test(L) && !/TYPE|MTL|MAT/.test(L)) return 'mark';
  if (/SINGLE|PAIR|LEAF/.test(L)) return 'pair';
  if (/^(DOOR\s+)?W(IDTH)?$/.test(L.replace(/^(DOOR|FRAME)\s+/, '')) || /\bW$/.test(L) || /WIDTH/.test(L)) return 'width';
  if (/\bH$/.test(L) || /HEIGHT/.test(L)) return 'height';
  if (/THK|THICK/.test(L)) return 'thk';
  if (/FIRE|RATING|LABEL/.test(L)) return 'fire';
  if (/ACCESS|CARD|CONTROL/.test(L)) return 'access';
  if (/REMARK|NOTE|COMMENT/.test(L)) return 'remarks';
  if (/HARDWARE|HDW|HW\b|SET/.test(L)) return 'hardware';
  if (/HEAD/.test(L)) return 'head'; if (/JAMB/.test(L)) return 'jamb'; if (/SILL|THRESH/.test(L)) return 'sill';
  const g = group === 'FRAME' ? 'frame' : 'door';
  if (/MTL|MAT/.test(L)) return g === 'frame' ? 'frameMaterial' : 'material';
  if (/GLAZ|GLASS|LITE/.test(L)) return g === 'frame' ? 'frameGlazing' : 'glazing';
  if (/FINISH|^FIN\.?$/.test(L)) return g === 'frame' ? 'frameFinish' : 'finish';   /* + ROUND 5 */
  if (/TYPE|STYLE|ELEV/.test(L)) return g === 'frame' ? 'frameType' : 'type';
  return '';
}
function readDoorTables(rows) {
  const out = [];
  rows.forEach((r, ri) => {
    const words = r.cells.map(c => up(c.text));
    if (!(words.some(w => /^W(IDTH)?$/.test(w)) && words.some(w => /^H(EIGHT)?$/.test(w)) && words.some(w => /^(MTL|MATL?|MATERIAL|TYPE)$/.test(w)))) return;
    const groups = [];
    for (let k = ri - 1; k >= 0 && r.y - rows[k].y <= 50; k--) rows[k].cells.forEach(c => { const w = up(c.text); if (w === 'DOOR' || w === 'FRAME' || w === 'DOORS' || w === 'FRAMES') groups.push({ x: cx(c), g: w.replace(/S$/, '') }); });
    const cols = r.cells.map(c => { const lab = label(rows, ri, c, 24, 30); const gg = groups.slice().sort((a, b) => Math.abs(a.x - cx(c)) - Math.abs(b.x - cx(c)))[0]; return { cell: c, label: lab, key: doorKey(lab, gg && Math.abs(gg.x - cx(c)) < 260 ? gg.g : '') }; }).filter(c => c.key);
    if (!cols.find(c => c.key === 'mark')) {
      /* + ROUND 5: the DOOR # header is often printed sideways (not in the row) — the mark column is then the tags just left of the
         first header cell on the next rows (E1, G2 …) */
      const first = r.cells[0], nx = rows.slice(ri + 1, ri + 4).flatMap(q => q.cells).find(c => MARK_RE.test(up(c.text)) && c.x < first.x - 8 && first.x - c.x < 140);
      cols.unshift(nx ? { cell: { x: nx.x, y: r.y, text: 'DOOR #' }, label: 'DOOR #', key: 'mark' } : { cell: first, label: s(first.text), key: 'mark' });
    }
    const x0 = Math.min(...cols.map(c => c.cell.x)) - 40, x1 = Math.max(...cols.map(c => c.cell.x)) + 120, markCol = cols.find(c => c.key === 'mark');
    let last = r.y;
    for (let k = ri + 1; k < rows.length && rows[k].y - last < 140; k++) {
      const row = rows[k]; const cells = row.cells.filter(c => c.x >= x0 && c.x <= x1);
      const mk = cells.find(c => MARK_RE.test(up(c.text)) && nearestCol(cols, c) === markCol);
      if (cells.filter(c => /^(W|H|MTL)$/.test(up(c.text))).length > (mk ? 1 : 0)) break;   // the next table (PLANEXACT: a row with its door number and ONE such letter is a door of type H / W, not a header)
      if (!mk) continue;
      last = row.y;
      const d = { mark: up(mk.text) };
      const other = cols.filter(c => c.key !== 'mark');
      cells.forEach(c => { if (c === mk) return; const col = nearestCol(other, c); if (!col) return; const v = s(c.text); if (/^-{2,}$|^—$/.test(v)) return; d[col.key] = d[col.key] ? d[col.key] + ' ' + v : v; });
      if (d.width && d.height) d.size = `${d.width} x ${d.height}`;
      out.push(d);
    }
  });
  return out;
}
/** numbered remarks ("7. ADA DOOR OPENER W/ WIRELESS PUSHBUTTON") — what a door's REMARKS numbers mean */
function readRemarks(rows) {
  const out = {};
  rows.forEach(r => r.cells.forEach((c, i) => { const m = s(c.text).match(/^(\d{1,2})\.$/); const nx = r.cells[i + 1]; if (m && nx && nx.x - c.x < 60 && /[A-Z]{3}/.test(up(nx.text)) && !out[m[1]]) out[m[1]] = s(nx.text); }));
  /* + ROUND 5: "3) DOORS TO HAVE WEATHER STRIPPING" / "12)SILL DETAILS …" — the number and the note in one run */
  rows.forEach(r => r.cells.forEach(c => { const m = s(c.text).match(/^(\d{1,2})\)\s*(.{6,})$/); if (m && /[A-Z]{3}/.test(up(m[2])) && !out[m[1]]) out[m[1]] = s(m[2]); }));
  return out;
}

// ---------------------------------------------------------------- the room finish schedule (N/S/E/W walls, codes)
function roomKey(lab) {
  const L = up(lab);
  if (/MILLWORK.*TOP|COUNTER|^TOP\b/.test(L)) return 'top';
  if (/MILLWORK.*BASE|CASEWORK/.test(L)) return 'casework';
  if (/CEIL.*FIN/.test(L)) return 'ceilingFinish';
  if (/CEIL/.test(L)) return 'ceiling';
  if (/FLOOR/.test(L)) return 'floor';
  if (/\bBASE\b/.test(L)) return 'base';
  if (/NORTH/.test(L)) return 'wallN'; if (/SOUTH/.test(L)) return 'wallS'; if (/EAST/.test(L)) return 'wallE'; if (/WEST/.test(L)) return 'wallW';
  if (/WALL/.test(L)) return 'wall';
  if (/NAME/.test(L)) return 'name';
  if (/\bNO\b|NUMBER|#/.test(L)) return 'no';
  if (/REMARK|NOTE/.test(L)) return 'remarks';
  if (/AREA|\bSF\b|SQ/.test(L)) return 'sf';
  if (/HEIGHT|HT/.test(L)) return 'height';
  return '';
}
function readRoomTables(rows) {
  const out = [];
  rows.forEach((r, ri) => {
    const words = r.cells.map(c => up(c.text));
    if (!(words.some(w => /NAME/.test(w)) && words.some(w => /FLOOR/.test(w)) && words.some(w => /^BASE$|NORTH|WALL/.test(w)))) return;
    // side-by-side tables: a new table starts at a NO. that is followed by a NAME cell
    const starts = []; r.cells.forEach((c, i) => { if (/^(ROOM\s+)?(NO\.?|NUMBER|#)$/.test(up(c.text)) && r.cells[i + 1] && /NAME/.test(up(r.cells[i + 1].text))) starts.push(i); });
    if (!starts.length) starts.push(0);
    starts.forEach((st, si) => {
      const end = si + 1 < starts.length ? starts[si + 1] : r.cells.length;
      const cols = r.cells.slice(st, end).map(c => ({ cell: c, key: roomKey(label(rows, ri, c, 40, 60)) })).filter(c => c.key);
      // a trailing "ROOM NO." repeated at the table's right edge is not the key column
      const noCols = cols.filter(c => c.key === 'no'); if (noCols.length > 1) noCols.slice(1).forEach(c => { c.key = 'no2'; });
      const noCol = cols.find(c => c.key === 'no'); if (!noCol) return;
      const x0 = noCol.cell.x - 30, x1 = (end < r.cells.length ? r.cells[end].x - 20 : Math.max(...cols.map(c => c.cell.x)) + 120);
      let last = r.y;
      for (let k = ri + 1; k < rows.length && rows[k].y - last < 140; k++) {
        const cells = rows[k].cells.filter(c => c.x >= x0 && c.x < x1);
        if (cells.some(c => /NAME/.test(up(c.text)))) break;
        const no = cells.find(c => ROOMNO_RE.test(up(c.text)) && nearestCol(cols, c) === noCol);
        if (!no) continue;
        last = rows[k].y;
        const d = { no: up(no.text) };
        const other = cols.filter(c => c.key !== 'no');
        cells.forEach(c => { if (c === no) return; const col = nearestCol(other, c); if (!col || col.key === 'no2') return; const v = s(c.text); d[col.key] = d[col.key] ? d[col.key] + ' ' + v : v; });
        if (!d.name) continue;
        const walls = ['wallN', 'wallS', 'wallE', 'wallW'].map(k2 => d[k2]).filter(v => v && !/^-+$/.test(v));
        if (!d.wall && walls.length) d.wall = [...new Set(walls.flatMap(codesIn))].join(', ') || walls[0];
        out.push(d);
      }
    });
  });
  return out;
}
/** "LVT-1,2,4; CPT-1" → ['LVT-1','LVT-2','LVT-4','CPT-1'] · "PLAM-1-4" → PLAM-1..4 */
export function codesIn(v) {
  const out = [];
  s(v).toUpperCase().split(/[;/]|\bAND\b/).forEach(part => {
    const m = part.trim().match(/^([A-Z]{1,6})-(\d{1,3}[A-Z]?)((?:\s*[,-]\s*\d{1,3}[A-Z]?)*)/); if (!m) return;
    out.push(m[1] + '-' + m[2]);
    const rest = m[3] || '';
    const range = rest.match(/^\s*-\s*(\d+)$/);
    if (range) { for (let i = +m[2] + 1; i <= +range[1] && i < +m[2] + 20; i++) out.push(m[1] + '-' + i); return; }
    rest.split(',').map(x => x.trim()).filter(Boolean).forEach(n => out.push(m[1] + '-' + n));
  });
  return [...new Set(out)];
}

// ---------------------------------------------------------------- the finish key / legend
function readFinishKey(rows) {
  const out = [];
  rows.forEach(r => r.cells.forEach((c, i) => {
    const code = up(c.text); if (!CODE_RE.test(code)) return;
    const pv = r.cells[i - 1]; if (pv && c.x - pv.x < 160 && (CODE_RE.test(up(pv.text)) || codesIn(pv.text).length || ROOMNO_RE.test(up(pv.text)) || /^-{2,}$/.test(s(pv.text)))) return;   /* a code inside a schedule row, not a key */
    const nx = r.cells[i + 1]; if (!nx || nx.x - c.x > 220 || nx.x <= c.x) return;
    const d = up(nx.text); if (CODE_RE.test(d) || codesIn(d).length || !/[A-Z]{3}/.test(d) || /^(SEE|---)|^(TAG|TYPE|MARK|MODEL|SYMBOL|SIZE)\b|SCHEDULE/.test(d)) return;
    const more = []; for (let j = i + 2; j < r.cells.length && r.cells[j].x - c.x < 1000 && more.length < 3; j++) { const t = s(r.cells[j].text); if (CODE_RE.test(up(t)) || ROOMNO_RE.test(up(t))) break; if (t !== '-') more.push(t); }
    out.push({ code, desc: s(nx.text), mfr: more[0] || '', product: more[1] || '' });
  }));
  const byCode = new Map(); out.forEach(k => { if (!byCode.has(k.code)) byCode.set(k.code, k); });
  return byCode.size >= 3 ? [...byCode.values()] : [];
}

// ---------------------------------------------------------------- any other "… SCHEDULE" with a tag column
function schedKey(lab) {
  const L = up(lab);
  if (/^(TAG|MARK|SYMBOL|TYPE|ID|NO\.?|UNIT|FIXTURE\s*(TYPE|MARK|TAG)?|PLAN\s*MARK|DESIGNATION|TYPE\s*MARK|MARK\s*TYPE)$/.test(L)) return 'tag';
  if (/DESCR|ACCESSORY|ITEM|SERVICE|FIXTURE|EQUIPMENT|NAME/.test(L)) return 'desc';
  if (/MANUF|MFR|MAKE/.test(L)) return 'mfr';
  if (/MODEL|CATALOG|CAT\.?\s*NO|BASIS/.test(L)) return 'model';
  if (/QTY|QUANT|COUNT/.test(L)) return 'qty';
  if (/SIZE|DIMENS|W\s*X\s*H|NECK|FACE|LENGTH/.test(L)) return 'size';
  if (/MOUNT/.test(L)) return 'mount';
  if (/CFM|TONS?|MBH|BTU|KW|AMPS?|VOLT|WATT|LUMEN/.test(L)) return 'rating';
  if (/REMARK|NOTE/.test(L)) return 'remarks';
  return '';
}
function readSchedules(rows) {
  const out = [];
  rows.forEach((r, ri) => r.cells.forEach(t => {
    const T = up(t.text); if (!/SCHEDULE\b/.test(T) || /^SEE\b|\bSEE\b.*SCHEDULE|SCHEDULE\s+\d{2}|OPENING|\bDOORS?\b|\bWINDOWS?\b|\bFINISH|LINTEL|HEADER|FOOTING|^PANEL\s+SCHEDULES?$/.test(T) || T.length > 90) return;
    // the header: the first row below (≤ 80) with a tag-like column and ≥ 2 other labels near the title
    for (let k = ri + 1; k < rows.length && rows[k].y - r.y <= 140; k++) {
      // (a title centered over its table: the table can start well left of it — the tag column nearest the title's left wins)
      const hc0 = rows[k].cells.filter(c => c.x >= t.x - 650 && c.x <= t.x + 900);
      const cols0 = hc0.map(c => ({ cell: c, key: schedKey(label(rows, k, c, 18, 30)) })).filter(c => c.key);
      const tags = cols0.filter(c => c.key === 'tag').sort((a, b) => Math.abs(a.cell.x - (t.x - 20)) - Math.abs(b.cell.x - (t.x - 20)));
      const tag0 = tags.find(c => c.cell.x >= t.x - 60) || tags[0]; if (!tag0) continue;
      const left = tag0.cell.x - 20, hc = hc0.filter(c => c.x >= left);
      const cols = cols0.filter(c => c.cell.x >= left);
      const tagCol = tag0; if (cols.length < 2) continue;
      // + AUTOTAKEOFF: a second tag-like header (TYPE beside TAG) is the description; header words staggered a few points
      // above / below the header row ("MANUFACTURER" over "& MODEL NO.") are columns too
      cols.forEach(c => { if (c.key === 'tag' && c !== tagCol) c.key = 'desc'; });
      [k - 1, k + 1].forEach(j => { if (!rows[j] || Math.abs(rows[j].y - rows[k].y) > 8) return; rows[j].cells.filter(c => c.x >= left && c.x <= t.x + 900).forEach(c => { const key = schedKey(label(rows, j, c, 18, 30)) || schedKey(s(c.text).replace(/^&\s*/, '')); if (key && key !== 'tag' && !cols.some(o => Math.abs(cx(o.cell) - cx(c)) < 30)) cols.push({ cell: c, key }); }); });
      const x0 = tagCol.cell.x - 30, x1 = Math.max(...hc.map(c => c.x)) + 160, entries = [];
      // + AUTOTAKEOFF: rows of an MEP schedule wrap (the maker on the line above the tag, the model below): first the tag rows,
      // then each entry takes the cells between the midpoints to its neighbours
      const tagRows = []; let last = rows[k].y; const k0 = rows[k + 1] && rows[k + 1].y - rows[k].y <= 8 ? k + 1 : k;
      for (let j = k0 + 1; j < rows.length && rows[j].y - last < 70 && tagRows.length < 120; j++) {
        const cells = rows[j].cells.filter(c => c.x >= x0 && c.x <= x1);
        if (cells.some(c => /SCHEDULE\b/.test(up(c.text)))) break;
        if (cells.length) last = rows[j].y;
        const tg = cells.find(c => TAG_RE.test(up(c.text)) && /[A-Z0-9]/.test(up(c.text)) && up(c.text).length <= 8 && nearestCol(cols, c) === tagCol);
        if (tg) tagRows.push({ j, tg, y: rows[j].y });
      }
      const gapY = tagRows.length > 1 ? (tagRows[tagRows.length - 1].y - tagRows[0].y) / (tagRows.length - 1) : 14;
      const what = s(t.text).replace(/\s+/g, ' ').replace(/\s*SCHEDULE\b.*$/i, '').trim();
      tagRows.forEach((tr, i) => {
        const lo = i ? (tagRows[i - 1].y + tr.y) / 2 : Math.max(rows[k0].y + 2, tr.y - gapY / 2), hi = i < tagRows.length - 1 ? (tr.y + tagRows[i + 1].y) / 2 : tr.y + gapY / 2;
        const e = { tag: up(tr.tg.text) };
        const other = cols.filter(c => c.key !== 'tag');
        rows.filter(r2 => r2.y > lo && r2.y <= hi).forEach(r2 => r2.cells.filter(c => c.x >= x0 && c.x <= x1).forEach(c => { if (c === tr.tg) return; const col = nearestCol(other, c); if (!col) return; const v = s(c.text); if (v === '-') return; e[col.key] = e[col.key] ? e[col.key] + ' ' + v : v; }));
        if (!e.desc && !e.model && !e.mfr && !e.rating) return;
        if (!e.desc && what) e.desc = what;   // an equipment schedule's rows are what its title says (cut from the title)
        if (/^NOT USED$/i.test(s(e.desc)) || /^(TAG|MARK|TYPE|NO\.?)$/.test(e.tag)) return;
        entries.push(e);
      });
      if (entries.length) out.push({ title: s(t.text).replace(/\s+/g, ' '), entries });
      break;
    }
  }));
  return out;
}

/** One sheet's commercial schedules (pure). texts: [{x, y, w?, h?, text, rot?}] in page points, y down. */
/* + ROUND 5: a WINDOW TYPES legend drawn as elevations (no table): the letter under each window and the words under it
   (A — NAILFIN SINGLE HUNG / EXTERIOR WINDOW). → [{ mark, desc }] */
export function readWindowTypes(texts) {
  const T = (texts || []).filter(t => s(t.text) && !t.rot), head = T.find(t => /^WINDOW\s+TYPES?$/.test(up(t.text)));
  if (!head) return [];
  const letters = T.filter(t => /^[A-Z]$/.test(up(t.text)) && t.y > head.y + 20 && t.y < head.y + 700 && t.x > head.x - 150 && t.x < head.x + 1100);
  const out = [];
  letters.forEach(l => {
    const below = T.filter(t => t !== l && t.y > l.y + 4 && t.y < l.y + 60 && Math.abs(t.x - l.x) < 110 && /[A-Z]{4}/.test(up(t.text))).sort((a, b) => a.y - b.y);
    if (T.some(t => t !== l && Math.abs(t.y - l.y) < 4 && t.x > l.x && t.x - l.x < 40 && /^=/.test(s(t.text)))) return;   // "T = TEMPERED GLAZING" is a legend key
    if (!below.length || /^NOTE/.test(up(below[0].text)) || out.some(o => o.mark === up(l.text))) return;
    out.push({ mark: up(l.text), desc: below.slice(0, 2).map(t => s(t.text)).join(' / '), y: l.y });
  });
  return out.length >= 2 ? out.map(({ mark, desc }) => ({ mark, desc })) : [];
}
/* + ROUND 5: "ALL INTERIOR [LABELED G1-5] NOT IN SCOPE …" → the marks named (G1 … G5) and the note */
export function notInScopeMarks(texts) {
  const out = { marks: [], note: '' };
  (texts || []).forEach(t => { const v = up(t.text); if (!/NOT\s+IN\s+SCOPE|BY\s+OTHERS|N\.?I\.?C\.?\b/.test(v)) return;
    const m = v.match(/\b([A-Z]{1,2})(\d{1,2})\s*(?:-|THRU|TO)\s*\1?(\d{1,2})\b/); if (!m) return;
    for (let i = +m[2]; i <= +m[3] && i - +m[2] < 40; i++) out.marks.push(m[1] + i);
    out.note = s(t.text); });
  return out;
}
export function readCommercial(texts) {
  const rows = rowsOf(texts || []);
  const fin = rows.some(r => r.cells.some(c => /FINISH\s*(KEY|LEGEND|SCHEDULE)|MATERIAL\s*LEGEND|FINISH\s*MATERIALS/.test(up(c.text))));
  const doors = readDoorTables(rows), rooms = readRoomTables(rows), finishKey = fin ? readFinishKey(rows) : [], schedules = readSchedules(rows);
  const remarks = doors.length ? readRemarks(rows) : {};
  let windowTypes = [], scope = { marks: [], note: '' }; try { windowTypes = readWindowTypes(texts); if (doors.length) scope = notInScopeMarks(texts); } catch (e) { /* none */ }
  return { doors, rooms, finishKey, schedules, remarks, windowTypes, scope };
}

// ---------------------------------------------------------------- the typed objects PlanBuilder knows
// look: the 3D material key trade3d draws it with · unit: the takeoff unit · cat: catalog words (planspec.matchProduct)
export const TYPES = [
  // doors (kind 'door') — matched on the door's material / type / glazing / remarks text
  { id: 'door-storefront', kind: 'door', trade: 'doors', label: 'Storefront aluminum entrance', unit: 'EA', look: 'storefront', re: /\bAL\b|ALUM|STORE\s*FRONT|\bSF\b/, cat: 'storefront' },
  { id: 'door-allglass', kind: 'door', trade: 'doors', label: 'All-glass door', unit: 'EA', look: 'glassdoor', re: /ALL[\s-]*GLASS|FRAMELESS|\bGL\b\s*DOOR/ },
  { id: 'door-coiling', kind: 'door', trade: 'doors', label: 'Overhead coiling / rolling steel door', unit: 'EA', look: 'coiling', re: /COIL|ROLL(ING)?[\s-]*(UP|STEEL|DOOR)|\bOHC\b|SHUTTER/ },
  { id: 'door-sectional', kind: 'door', trade: 'doors', label: 'Sectional overhead (garage) door', unit: 'EA', look: 'sectional', re: /SECTIONAL|GARAGE|OVERHEAD|\bOH\b|\bOHD\b/ },
  { id: 'door-service', kind: 'door', trade: 'doors', label: 'Roll-up service door', unit: 'EA', look: 'coiling', re: /SERVICE\s*DOOR|COUNTER\s*(DOOR|SHUTTER)/ },
  { id: 'door-vinylglass', kind: 'door', trade: 'doors', label: 'Vinyl glass patio door', unit: 'EA', look: 'glassdoor', re: /VINYL\s*W\/|VINYL.*GLAZ|PATIO\s*DOOR/ },   /* + ROUND 5 */
  { id: 'door-sliding', kind: 'door', trade: 'doors', label: 'Sliding / pocket / barn door', unit: 'EA', look: 'wooddoor', re: /SLID|POCKET|BARN|BYPASS/ },
  { id: 'door-hm', kind: 'door', trade: 'doors', label: 'Hollow metal door', unit: 'EA', look: 'hmdoor', re: /\bG?HM\b|HOLLOW\s*METAL|\bSTL\b|STEEL|\bINS(ULATED)?\s*METAL/ },
  { id: 'door-wood', kind: 'door', trade: 'doors', label: 'Wood door (solid core)', unit: 'EA', look: 'wooddoor', re: /\bWD\b|WOOD|\bSCW?\b|SOLID[\s-]*CORE|\bHC\b|BIRCH|OAK|MAPLE|VENEER/ },
  { id: 'door-frp', kind: 'door', trade: 'doors', label: 'FRP door', unit: 'EA', look: 'hmdoor', re: /\bFRP\b/ },
  // frames
  { id: 'frame-hm', kind: 'frame', trade: 'doors', label: 'Hollow metal frame', unit: 'EA', look: 'hmframe', re: /\bG?HM\b|HOLLOW\s*METAL|STEEL|\bSTL\b/ },
  { id: 'frame-al', kind: 'frame', trade: 'doors', label: 'Aluminum frame', unit: 'EA', look: 'storefront', re: /\bAL\b|ALUM/ },
  { id: 'frame-wood', kind: 'frame', trade: 'doors', label: 'Wood frame', unit: 'EA', look: 'wooddoor', re: /\bWD\b|WOOD/ },
  // hardware (from the remarks / hardware schedule)
  { id: 'hw-ada', kind: 'hardware', trade: 'doors', label: 'ADA door operator', unit: 'EA', look: '', re: /ADA\s*(DOOR\s*)?OPERATOR|ADA\s*DOOR\s*OPENER|POWER\s*(ASSIST|OPERATOR)|AUTO(MATIC)?\s*OPERATOR/ },
  { id: 'hw-holdopen', kind: 'hardware', trade: 'doors', label: 'Magnetic hold-open (releases on alarm)', unit: 'EA', look: '', re: /HOLD\s*OPEN/ },
  { id: 'hw-kick', kind: 'hardware', trade: 'doors', label: 'Kick / mop plate', unit: 'EA', look: '', re: /KICK|MOP\s*PLATE/ },
  { id: 'hw-peep', kind: 'hardware', trade: 'doors', label: 'Door viewer (peephole)', unit: 'EA', look: '', re: /PEEP|VIEWER/ },
  { id: 'hw-access', kind: 'hardware', trade: 'doors', label: 'Access control (card reader)', unit: 'EA', look: '', re: /^AC$|ACCESS\s*CONTROL|CARD\s*READER/ },
  { id: 'hw-alarm', kind: 'hardware', trade: 'doors', label: 'Door prop alarm', unit: 'EA', look: '', re: /PROP\s*OPEN\s*ALARM|DOOR\s*ALARM/ },
  { id: 'hw-hook', kind: 'hardware', trade: 'doors', label: 'Robe hook', unit: 'EA', look: '', re: /ROBE\s*HOOK/ },
  // windows / glazing
  { id: 'win-curtainwall', kind: 'window', trade: 'windows', label: 'Curtain wall', unit: 'SF', look: 'curtainwall', re: /CURTAIN\s*WALL|\bCW\b/ },
  { id: 'win-storefront', kind: 'window', trade: 'windows', label: 'Storefront glazing system', unit: 'SF', look: 'storefront', re: /STORE\s*FRONT|\bSF\b/ },
  { id: 'win-clerestory', kind: 'window', trade: 'windows', label: 'Clerestory window', unit: 'EA', look: 'window', re: /CLERESTORY/ },
  { id: 'win-transaction', kind: 'window', trade: 'windows', label: 'Transaction window', unit: 'EA', look: 'window', re: /TRANSACTION|PASS[\s-]*THRU|TELLER/ },
  { id: 'win-hung', kind: 'window', trade: 'windows', label: 'Hung window', unit: 'EA', look: 'window', re: /SINGLE[\s-]*HUNG|DOUBLE[\s-]*HUNG|\bSH\b|\bDH\b/ },
  { id: 'win-casement', kind: 'window', trade: 'windows', label: 'Casement / awning window', unit: 'EA', look: 'window', re: /CASEMENT|AWNING/ },
  { id: 'win-slider', kind: 'window', trade: 'windows', label: 'Slider window', unit: 'EA', look: 'window', re: /SLIDER|SLIDING/ },
  { id: 'win-fixed', kind: 'window', trade: 'windows', label: 'Fixed / punched window', unit: 'EA', look: 'window', re: /FIXED|PICTURE|PUNCHED|\bFX\b/ },
  { id: 'glass-insul', kind: 'glass', trade: 'windows', label: 'Insulated glass', unit: '', look: '', re: /INSUL|\bIGU?\b|\bGL-1\b/ },
  { id: 'glass-temp', kind: 'glass', trade: 'windows', label: 'Tempered glass', unit: '', look: '', re: /TEMP/ },
  // finishes (kind 'finish') — matched on the finish key's description
  { id: 'fin-carpet-tile', kind: 'finish', trade: 'flooring', field: 'floor', label: 'Carpet tile', unit: 'SF', look: 'carpet', re: /CARPET\s*TILE|WALK[\s-]*OFF/, cat: 'carpet tile' },
  { id: 'fin-carpet', kind: 'finish', trade: 'flooring', field: 'floor', label: 'Broadloom carpet', unit: 'SF', look: 'carpet', re: /CARPET|BROADLOOM/, cat: 'carpet' },
  { id: 'fin-lvt', kind: 'finish', trade: 'flooring', field: 'floor', label: 'Luxury vinyl tile (LVT)', unit: 'SF', look: 'lvt', re: /LUXURY\s*VINYL|\bLVT\b|\bLVP\b/, cat: 'lvt' },
  { id: 'fin-vct', kind: 'finish', trade: 'flooring', field: 'floor', label: 'Vinyl composition tile (VCT)', unit: 'SF', look: 'vct', re: /\bVCT\b|VINYL\s*COMP/, cat: 'vct' },
  { id: 'fin-sheetvinyl', kind: 'finish', trade: 'flooring', field: 'floor', label: 'Sheet vinyl', unit: 'SF', look: 'vct', re: /SHEET\s*VINYL|STATIC\s*DISSIP|\bSDT\b/ },
  { id: 'fin-tile-floor', kind: 'finish', trade: 'flooring', field: 'floor', label: 'Porcelain / ceramic tile', unit: 'SF', look: 'tile', re: /PORCELAIN|CERAMIC|QUARRY|MOSAIC|\bTILE\b(?!\s*BASE)/, cat: 'porcelain tile' },
  { id: 'fin-polished', kind: 'finish', trade: 'flooring', field: 'floor', label: 'Polished concrete', unit: 'SF', look: 'concretefloor', re: /POLISH/ },
  { id: 'fin-sealed', kind: 'finish', trade: 'flooring', field: 'floor', label: 'Sealed concrete', unit: 'SF', look: 'concretefloor', re: /CONCRETE|SEAL(ER|ED)|\bSCONC\b/, cat: 'sealed concrete' },
  { id: 'fin-epoxy', kind: 'finish', trade: 'flooring', field: 'floor', label: 'Epoxy floor / coating', unit: 'SF', look: 'epoxy', re: /EPOXY|RESINOUS|URETHANE\s*CEMENT/ },
  { id: 'fin-rubber-floor', kind: 'finish', trade: 'flooring', field: 'floor', label: 'Rubber flooring / treads', unit: 'SF', look: 'rubber', re: /RUBBER\s*(TREAD|FLOOR|TILE|SHEET)|TREAD\s*(AND|&)\s*RISER/ },
  { id: 'fin-wood-floor', kind: 'finish', trade: 'flooring', field: 'floor', label: 'Wood flooring', unit: 'SF', look: 'wood', re: /HARDWOOD|WOOD\s*FLOOR|ENGINEERED\s*WOOD/ },
  { id: 'fin-rubber-base', kind: 'finish', trade: 'trim', field: 'base', label: 'Rubber base', unit: 'LF', look: 'rubberbase', re: /RUBBER\s*BASE|VINYL\s*BASE|COVE\s*BASE|\bRB\b/, cat: 'rubber base' },
  { id: 'fin-tile-base', kind: 'finish', trade: 'trim', field: 'base', label: 'Tile base', unit: 'LF', look: 'tile', re: /TILE\s*BASE/ },
  { id: 'fin-wood-base', kind: 'finish', trade: 'trim', field: 'base', label: 'Wood base', unit: 'LF', look: 'wood', re: /WOOD\s*BASE|MDF\s*BASE/ },
  { id: 'fin-paint', kind: 'finish', trade: 'paint', field: 'wall', label: 'Paint', unit: 'SF', look: 'paint', re: /PAINT|EGGSHELL|SATIN|SEMI[\s-]*GLOSS|FLAT|STAIN\b/, cat: 'paint' },
  { id: 'fin-wallcovering', kind: 'finish', trade: 'paint', field: 'wall', label: 'Wallcovering (vinyl Type I / II)', unit: 'SF', look: 'wallpaper', re: /WALL\s*COVERING|WALLPAPER|VINYL\s*WALL|TYPE\s*I{1,2}\b/ },
  { id: 'fin-frp', kind: 'finish', trade: 'paint', field: 'wall', label: 'FRP wall panels', unit: 'SF', look: 'frp', re: /\bFRP\b|FIBERGLASS\s*REINF/ },
  { id: 'fin-tile-wall', kind: 'finish', trade: 'flooring', field: 'wall', label: 'Wall tile', unit: 'SF', look: 'tile', re: /WALL\s*TILE|PORCELAIN|CERAMIC/ },
  { id: 'fin-veneer', kind: 'finish', trade: 'paint', field: 'wall', label: 'Wood / stone veneer', unit: 'SF', look: 'wood', re: /VENEER|STONE|WOOD\s*PANEL|SLAT/ },
  { id: 'fin-accent', kind: 'finish', trade: 'paint', field: 'wall', label: 'Accent wall panels', unit: 'SF', look: 'wood', re: /ACCENT\s*PANEL|ACOUSTIC(AL)?\s*(WALL\s*)?PANEL|FELT/ },
  { id: 'fin-corner', kind: 'finish', trade: 'specialties', field: 'wall', label: 'Corner guards / crash rail', unit: 'EA', look: 'rubberbase', re: /CORNER\s*GUARD|CRASH|WALL\s*GUARD|HANDRAIL\s*BUMPER/ },
  { id: 'fin-act', kind: 'finish', trade: 'ceilings', field: 'ceiling', label: 'Acoustic ceiling tile (ACT)', unit: 'SF', look: 'act', re: /\bACT\b|ACOUSTIC(AL)?\s*(CEILING|TILE|PANEL)|LAY[\s-]*IN|SUSPENSION/, cat: 'act' },
  { id: 'fin-gwb-ceiling', kind: 'finish', trade: 'drywall', field: 'ceiling', label: 'Gypsum board ceiling', unit: 'SF', look: 'drywall', re: /\bGYP|\bGWB\b|DRYWALL|GYPSUM/ },
  { id: 'fin-exposed', kind: 'finish', trade: 'paint', field: 'ceiling', label: 'Exposed structure (painted)', unit: 'SF', look: 'paint', re: /^EXP(OSED)?\b/ },
  { id: 'fin-plam', kind: 'finish', trade: 'casework', field: 'top', label: 'Plastic laminate', unit: 'SF', look: 'plam', re: /PLASTIC\s*LAM|\bP\.?LAM\b|LAMINATE/ },
  { id: 'fin-solidsurface', kind: 'finish', trade: 'casework', field: 'top', label: 'Solid surface', unit: 'SF', look: 'solidsurface', re: /SOLID\s*SURF/ },
  { id: 'fin-quartz', kind: 'finish', trade: 'casework', field: 'top', label: 'Quartz countertop', unit: 'SF', look: 'solidsurface', re: /QUARTZ|GRANITE|STONE\s*TOP/ },
  { id: 'fin-transition', kind: 'finish', trade: 'trim', field: 'base', label: 'Transition strip / profile', unit: 'LF', look: '', re: /TRANSITION|THRESHOLD|SCHLUTER|EDGE\s*PROFILE|NOSING/ },
  { id: 'fin-grout', kind: 'finish', trade: 'flooring', field: 'floor', label: 'Grout', unit: '', look: '', re: /GROUT/ },
  // specialties / equipment (kind 'item') — matched on schedule title + description
  { id: 'sp-grabbar', kind: 'item', trade: 'specialties', label: 'Grab bar', unit: 'EA', look: 'steelbar', re: /GRAB\s*BAR/ },
  { id: 'sp-tp', kind: 'item', trade: 'specialties', label: 'Toilet paper dispenser', unit: 'EA', look: 'accessory', re: /TOILET\s*(PAPER|TISSUE)|\bTP\b\s*DISP/ },
  { id: 'sp-towel', kind: 'item', trade: 'specialties', label: 'Paper towel dispenser', unit: 'EA', look: 'accessory', re: /(PAPER\s*)?TOWEL\s*(DISP|UNIT)/ },
  { id: 'sp-soap', kind: 'item', trade: 'specialties', label: 'Soap dispenser', unit: 'EA', look: 'accessory', re: /SOAP/ },
  { id: 'sp-mirror', kind: 'item', trade: 'specialties', label: 'Mirror', unit: 'EA', look: 'mirror', re: /MIRROR/ },
  { id: 'sp-hook', kind: 'item', trade: 'specialties', label: 'Clothes / robe hook', unit: 'EA', look: 'accessory', re: /HOOK/ },
  { id: 'sp-napkin', kind: 'item', trade: 'specialties', label: 'Sanitary napkin disposal', unit: 'EA', look: 'accessory', re: /NAPKIN|SANITARY/ },
  { id: 'sp-babychange', kind: 'item', trade: 'specialties', label: 'Baby changing station', unit: 'EA', look: 'accessory', re: /BABY|CHANGING/ },
  { id: 'sp-shower', kind: 'item', trade: 'specialties', label: 'Shower rod / curtain / seat', unit: 'EA', look: 'steelbar', re: /SHOWER\s*(ROD|CURTAIN|SEAT)/ },
  { id: 'sp-partition', kind: 'item', trade: 'specialties', label: 'Toilet partition', unit: 'EA', look: 'partition', re: /PARTITION|TOILET\s*COMPART|URINAL\s*SCREEN/ },
  { id: 'sp-locker', kind: 'item', trade: 'specialties', label: 'Locker', unit: 'EA', look: 'locker', re: /LOCKER/ },
  { id: 'sp-signage', kind: 'item', trade: 'specialties', label: 'Signage', unit: 'EA', look: 'sign', re: /SIGN(AGE)?\b|LETTERS/ },
  { id: 'sp-fec', kind: 'item', trade: 'specialties', label: 'Fire extinguisher cabinet', unit: 'EA', look: 'fec', re: /EXTINGUISHER|\bFEC\b/ },
  { id: 'sp-mailbox', kind: 'item', trade: 'specialties', label: 'Mailboxes', unit: 'EA', look: 'locker', re: /MAIL\s*BOX|MAILBOX/ },
  { id: 'sp-bikerack', kind: 'item', trade: 'site', label: 'Bike rack', unit: 'EA', look: 'steelbar', re: /BIKE|BICYCLE/ },
  { id: 'sp-bollard', kind: 'item', trade: 'site', label: 'Bollard', unit: 'EA', look: 'bollard', re: /BOLLARD/ },
  { id: 'sp-blinds', kind: 'item', trade: 'specialties', label: 'Window treatment (blinds / shades)', unit: 'EA', look: 'accessory', re: /BLIND|SHADE|WINDOW\s*TREAT/ },
  { id: 'sp-casework', kind: 'item', trade: 'casework', label: 'Casework / millwork', unit: 'LF', look: 'casework', re: /CASEWORK|MILLWORK|CABINET|VANITY/ },
  { id: 'sp-elevator', kind: 'item', trade: 'specialties', label: 'Elevator', unit: 'EA', look: 'box', re: /ELEVATOR/ },
  // MEP
  { id: 'mep-rtu', kind: 'item', trade: 'hvac', label: 'Rooftop unit (RTU)', unit: 'EA', look: 'rtu', re: /ROOF\s*TOP\s*UNIT|\bRTU\b|PACKAGED\s*UNIT/ },
  { id: 'mep-doas', kind: 'item', trade: 'hvac', label: 'Dedicated outdoor air unit (DOAS / ERV)', unit: 'EA', look: 'rtu', re: /DEDICATED\s*OUTDOOR|\bDOAS\b|\bERV\b|ENERGY\s*RECOVERY/ },
  { id: 'mep-vrf-odu', kind: 'item', trade: 'hvac', label: 'VRF outdoor unit', unit: 'EA', look: 'rtu', re: /OUTDOOR\s*(EQUIPMENT|UNIT)|\bODU\b|CONDENS/ },
  { id: 'mep-vrf-idu', kind: 'item', trade: 'hvac', label: 'VRF / fan coil indoor unit', unit: 'EA', look: 'box', re: /INDOOR\s*(EQUIPMENT|UNIT)|FAN\s*COIL|\bFCU\b|\bIDU\b|CASSETTE|DUCTED/ },
  { id: 'mep-bs', kind: 'item', trade: 'hvac', label: 'VRF branch selector', unit: 'EA', look: 'box', re: /BRANCH\s*SELECTOR|\bBS-/ },
  { id: 'mep-vav', kind: 'item', trade: 'hvac', label: 'VAV box', unit: 'EA', look: 'box', re: /\bVAV\b|VARIABLE\s*AIR\s*VOLUME\s*(BOX|TERMINAL)/ },
  { id: 'mep-fan', kind: 'item', trade: 'hvac', label: 'Exhaust / power ventilator fan', unit: 'EA', look: 'box', re: /EXHAUST\s*FAN|POWER\s*VENT|\bEF-|\bPV-|VENTILATOR/ },
  { id: 'mep-diffuser', kind: 'item', trade: 'hvac', label: 'Diffuser / grille / register', unit: 'EA', look: 'diffuser', re: /DIFFUSER|GRILLE|REGISTER|AIR\s*DISTRIBUTION|\bSD\b|\bRG\b|\bEG\b|LINEAR\s*SLOT/ },
  { id: 'mep-roofcap', kind: 'item', trade: 'hvac', label: 'Roof exhaust / intake cap', unit: 'EA', look: 'box', re: /ROOF\s*(EXHAUST|INTAKE|CAP)|GOOSENECK/ },
  { id: 'mep-waterheater', kind: 'item', trade: 'plumbing', label: 'Water heater', unit: 'EA', look: 'tank', re: /WATER\s*HEATER|\bWH-|BOILER/ },
  { id: 'mep-wc', kind: 'item', trade: 'plumbing', label: 'Water closet', unit: 'EA', look: 'wc', re: /WATER\s*CLOSET|TOILET\b(?!\s*(PAPER|ACCESS|PART))|\bWC-/ },
  { id: 'mep-urinal', kind: 'item', trade: 'plumbing', label: 'Urinal', unit: 'EA', look: 'wc', re: /URINAL(?!\s*SCREEN)/ },
  { id: 'mep-lav', kind: 'item', trade: 'plumbing', label: 'Lavatory', unit: 'EA', look: 'lav', re: /LAVATORY|\bLAV\b|\bL-\d/ },
  { id: 'mep-sink', kind: 'item', trade: 'plumbing', label: 'Sink', unit: 'EA', look: 'lav', re: /\bSINK\b|\bS-\d/ },
  { id: 'mep-mop', kind: 'item', trade: 'plumbing', label: 'Mop / service sink', unit: 'EA', look: 'lav', re: /MOP|SERVICE\s*SINK|\bMS-/ },
  { id: 'mep-df', kind: 'item', trade: 'plumbing', label: 'Drinking fountain / bottle filler', unit: 'EA', look: 'lav', re: /DRINKING|FOUNTAIN|BOTTLE\s*FILL|\bEWC\b|\bDF-/ },
  { id: 'mep-shower', kind: 'item', trade: 'plumbing', label: 'Shower', unit: 'EA', look: 'box', re: /SHOWER(?!\s*(ROD|CURTAIN|SEAT))/ },
  { id: 'mep-tmv', kind: 'item', trade: 'plumbing', label: 'Mixing valve', unit: 'EA', look: 'box', re: /MIXING\s*VALVE|\bTMV\b/ },
  { id: 'mep-wha', kind: 'item', trade: 'plumbing', label: 'Water hammer arrestor', unit: 'EA', look: 'box', re: /HAMMER\s*ARREST|\bWHA\b/ },
  { id: 'mep-pump', kind: 'item', trade: 'plumbing', label: 'Pump', unit: 'EA', look: 'box', re: /\bPUMP\b|\bRP-|\bCP-/ },
  { id: 'mep-troffer', kind: 'item', trade: 'electrical', label: 'Troffer (2x4 / 2x2)', unit: 'EA', look: 'troffer', re: /TROFFER|2\s*X\s*[42]\b|LAY[\s-]*IN\s*(LED|FIXTURE)|FLAT\s*PANEL/ },
  { id: 'mep-downlight', kind: 'item', trade: 'electrical', label: 'Downlight', unit: 'EA', look: 'downlight', re: /DOWN\s*LIGHT|RECESSED\s*(CAN|ROUND)|\bCAN\b/ },
  { id: 'mep-exit', kind: 'item', trade: 'electrical', label: 'Exit / emergency light', unit: 'EA', look: 'exit', re: /\bEXIT\b|EMERGENCY|EGRESS|BUG\s*EYE/ },
  { id: 'mep-strip', kind: 'item', trade: 'electrical', label: 'Strip / linear light', unit: 'EA', look: 'troffer', re: /STRIP|LINEAR|WRAP(AROUND)?|VAPOR\s*TIGHT|LIGHT\s*BAR/ },
  { id: 'mep-pendant', kind: 'item', trade: 'electrical', label: 'Pendant / decorative light', unit: 'EA', look: 'downlight', re: /PENDANT|DECORATIVE|CHANDELIER|SCONCE|BAFFLE/ },
  { id: 'mep-sitelight', kind: 'item', trade: 'electrical', label: 'Site / wall pack light', unit: 'EA', look: 'downlight', re: /WALL\s*PACK|POLE|AREA\s*LIGHT|SITE\s*LIGHT|BOLLARD\s*LIGHT/ },
  { id: 'mep-panel', kind: 'item', trade: 'electrical', label: 'Panelboard / switchgear', unit: 'EA', look: 'panel', re: /PANEL\s*BOARD|PANELBOARD|SWITCHBOARD|SWITCHGEAR|\bPANEL\b|\bMDP\b/ },
  { id: 'mep-relay', kind: 'item', trade: 'electrical', label: 'Lighting relay / control panel', unit: 'EA', look: 'panel', re: /RELAY|LIGHTING\s*CONTROL/ },
  { id: 'mep-sprinkler', kind: 'item', trade: 'fire', label: 'Sprinkler head', unit: 'EA', look: 'sprinkler', re: /SPRINKLER\s*HEAD|PENDENT|UPRIGHT|SIDEWALL/ },
  { id: 'mep-riser', kind: 'item', trade: 'fire', label: 'Fire riser / FDC', unit: 'EA', look: 'tank', re: /RISER|\bFDC\b|STANDPIPE/ },
  { id: 'mep-fa', kind: 'item', trade: 'firealarm', label: 'Fire alarm device', unit: 'EA', look: 'fa', re: /SMOKE\s*DET|HORN|STROBE|PULL\s*STATION|FACP|HEAT\s*DET/ },
];
const BY_KIND = TYPES.reduce((a, t) => ((a[t.kind] = a[t.kind] || []).push(t), a), {});
/** the typed object for a piece of plan text, or null */
export function typeOf(text, kind, extra = []) {
  const T = up(text); if (!T) return null;
  const list = [...extra.filter(e => e.kind === kind), ...(BY_KIND[kind] || [])];
  return list.find(t => (t.re instanceof RegExp ? t.re : new RegExp(t.re, 'i')).test(T)) || null;
}
/** "36" GRAB BAR", "18\" x 36\"", "6'-0\" x 7'-0\"" → { w, h, d } in feet (null when the text sizes nothing) */
export function dimsOf(text) {
  const T = up(text).replace(/[”″]/g, '"').replace(/[’′]/g, "'");
  const one = v => { const m = v.match(/(\d+)\s*'\s*-?\s*(\d+(?:\s+\d\/\d)?)?\s*"?/); if (m && /'/.test(v)) return +m[1] + (m[2] ? evalIn(m[2]) / 12 : 0); const n = v.match(/(\d+(?:\.\d+)?(?:\s+\d\/\d)?)\s*("|IN\b)/); return n ? evalIn(n[1]) / 12 : null; };
  const parts = T.split(/\s*[X×]\s*/).map(one).filter(v => v != null && v > 0 && v < 200);
  if (!parts.length) return null;
  return { w: parts[0], h: parts[1] != null ? parts[1] : null, d: parts[2] != null ? parts[2] : null };
}
function evalIn(v) { const m = s(v).match(/^(\d+(?:\.\d+)?)(?:\s+(\d)\/(\d))?$/); return m ? +m[1] + (m[2] ? +m[2] / +m[3] : 0) : +v || 0; }
const ftIn = ft => { const t = Math.round(ft * 12); return `${Math.floor(t / 12)}'-${t % 12}"`; };

// ---------------------------------------------------------------- set-level merge (all sheets)
/** Everything the commercial reader found on the set's sheets, merged (sheet refs kept). */
export function commercialOf(set) {
  const all = { doors: [], rooms: [], finishKey: {}, schedules: [], remarks: {}, windowTypes: [], scope: { marks: [], note: '', sheet: '' } };
  // the sheet with the longest finish key is the legend; codes seen only on finish-plan tags fill in after it
  const list = (set.sheets || []).map(sh => ({ sh, c: sh.commercial || (sh.texts ? readCommercial(sh.texts) : null) })).filter(x => x.c);
  const keyOrder = list.slice().sort((a, b) => b.c.finishKey.length - a.c.finishKey.length);
  keyOrder.forEach(({ sh, c }) => c.finishKey.forEach(k => { if (!all.finishKey[k.code]) all.finishKey[k.code] = { ...k, sheet: sh.number }; }));
  list.forEach(({ sh, c }) => {
    c.doors.forEach(d => all.doors.push({ ...d, sheet: sh.number }));
    c.rooms.forEach(r => all.rooms.push({ ...r, sheet: sh.number }));
    c.schedules.forEach(t => all.schedules.push({ ...t, sheet: sh.number }));
    Object.entries(c.remarks || {}).forEach(([n, v]) => { if (!all.remarks[n]) all.remarks[n] = v; });
    (c.windowTypes || []).forEach(w => { if (!all.windowTypes.some(o => o.mark === w.mark)) all.windowTypes.push({ ...w, sheet: sh.number }); });
    if (c.scope && c.scope.marks.length && !all.scope.marks.length) all.scope = { ...c.scope, sheet: sh.number };
  });
  // the same mark on two sheets (a schedule repeated on an enlarged plan): keep the first
  const seen = new Set(); all.doors = all.doors.filter(d => (seen.has(d.mark) ? false : (seen.add(d.mark), true)));
  const seenR = new Set(); all.rooms = all.rooms.filter(r => { const k = r.no + '|' + norm(r.name); return seenR.has(k) ? false : (seenR.add(k), true); });
  return all;
}
/** the finish key entry + its type for a code ("LVT-2") */
export function finishOf(code, key, extra = []) {
  const k = key[up(code)];
  const t = k ? typeOf(k.desc + ' ' + (k.product || ''), 'finish', extra) : null;
  return { code: up(code), key: k || null, type: t, label: k ? `${up(code)} · ${titleCase(k.desc)}${k.mfr ? ' — ' + titleCase(k.mfr) : ''}${k.product ? ' ' + k.product : ''}` : up(code) };
}
const titleCase = v => s(v).toLowerCase().replace(/\b[a-z]/g, c => c.toUpperCase()).replace(/\b(Lvt|Vct|Act|Frp|Gwb|Hm|Ada|Ss)\b/g, m => m.toUpperCase());

/** a door row → { door, frame, hardware[], fire, pair, glazing } with types */
export function doorTypeOf(d, remarks = {}, extra = []) {
  const text = [d.material, d.type, d.glazing].filter(Boolean).join(' ');
  const remarkTxt = s(d.remarks).split(/[,\s]+/).map(n => remarks[n]).filter(Boolean);
  let door = typeOf(text, 'door', extra);
  if (door && door.id === 'door-storefront' && /GL/.test(up(d.glazing)) && /^AL/.test(up(d.material))) door = TYPES.find(t => t.id === 'door-storefront');
  const frame = d.frameMaterial ? typeOf(d.frameMaterial, 'frame', extra) : null;
  const hw = [];
  remarkTxt.forEach(r => { const t = typeOf(r, 'hardware', extra); if (t) hw.push(t); });
  if (d.access && /AC|CARD/.test(up(d.access))) hw.push(TYPES.find(t => t.id === 'hw-access'));
  const fire = (s(d.fire).match(/(\d{2,3})\s*MIN/i) || [])[1] || (s(d.fire).match(/(\d)\s*HR/i) ? String(+RegExp.$1 * 60) : '');
  return { door, frame, hardware: hw, fire: fire ? +fire : 0, pair: /^P/i.test(s(d.pair)), remarks: remarkTxt };
}

// ---------------------------------------------------------------- takeoff items (merged into the record's trades)
/**
 * The items the commercial schedules give. Doors: one line per type group (🔵 count of schedule rows — each row is one opening;
 * a pair is 2 leaves), frames, fire-rated labels, hardware from the numbered remarks. Specialties / MEP: one line per schedule
 * entry — 🔵 type named by the schedule; the quantity only from a QTY column (else blank → a question; we never count
 * single-letter symbols on a plan). Returns { trades: { trade: { items, flags } }, finishNames: { CODE: label } }.
 */
export function commercialTrades(set, extra = []) {
  const C = commercialOf(set), trades = {}, T = k => (trades[k] = trades[k] || { items: [], flags: [] });
  let n = 0; const id = () => 'cm' + (++n);
  const add = (trade, o) => T(trade).items.push({ id: id(), trade, ...o });
  // doors
  /* + ROUND 5: a door TYPE schedule (E1, G1 … each used many times) is not an opening schedule (one row per opening): when the
     marks are tagged on the floor plans more than once, each row counts its tags (per floor, the plan showing it most) */
  const dTags = new Map(C.doors.map(d => [d.mark, tagCount(set, d.mark, ['A', 'I'])]));
  const typeSched = C.doors.length > 0 && [...dTags.values()].filter(c => c && c.n > 1).length >= Math.max(1, C.doors.length / 2);
  const outScope = new Set((C.scope && C.scope.marks) || []);
  if (typeSched) {
    const groups = new Map(), frames = new Map(), hw = new Map(), fire = new Map(); let leaves = 0, leavesKnown = true; const short = new Set();   /* PLANEXACT: what a door type with a doubtful count belongs to has no total either */
    const tot = (k, q) => short.has(k) ? { qty: null, confidence: null } : { qty: q, confidence: 'yellow' };
    C.doors.forEach(d => {
      const ct = dTags.get(d.mark), n = ct && !ct.doubt ? ct.n : null, ty = doorTypeOf(d, C.remarks, extra), size = d.width && d.height ? `${d.width} x ${d.height}` : '';
      const where = ct ? ct.per.join(', ') + (ct.doubt ? ` — ${ct.doubt}` : '') : 'no tag found on the floor plans';
      if (outScope.has(d.mark)) {   // the door itself is by others; the framed opening is ours
        add('framing', { item: `Rough opening — door ${d.mark}${size ? ' ' + size : ''} (door not in scope)`, qty: n, unit: 'EA', ref: [d.sheet, ...(ct ? ct.sheets : [])].join(' / '), method: n != null ? `tags "${d.mark}" counted on the plans: ${where} — ${C.scope.sheet}: ${C.scope.note.slice(0, 120)}` : `${where} — count it`, confidence: n != null ? 'yellow' : null, mark: d.mark, size, commercial: true, at: ct ? ct.at : undefined });
        return;
      }
      if (n == null) leavesKnown = false; else leaves += (ty.pair || /^(\d{2,})'/.test(s(d.width)) && +RegExp.$1 >= 5 && /PAIR|DOUBLE/.test(up(d.type + ' ' + d.remarks)) ? 2 : 1) * n;
      add('doors', { item: `Door ${d.mark} — ${ty.door ? ty.door.label : titleCase([d.material, d.type && 'type ' + d.type].filter(Boolean).join(' ') || 'type not named')}${size ? ' — ' + size : ''}${ty.fire ? ` — ${ty.fire} min` : ''}`, qty: n, unit: 'EA', ref: [d.sheet, ...(ct ? ct.sheets : [])].join(' / '), method: n != null ? `door type schedule ${d.sheet} × tags "${d.mark}" counted on the plans: ${where}` : `in the door schedule (${d.sheet}); ${where} — count it`, confidence: n != null ? 'yellow' : null, type: ty.door ? ty.door.id : '', look: ty.door ? ty.door.look : '', mark: d.mark, size, fire: ty.fire || 0, commercial: true, at: ct ? ct.at : undefined, tagCount: true });
      if (n == null) { if (ct) { if (ty.frame) short.add(ty.frame.label); ty.hardware.forEach(h => short.add(h.label)); if (ty.fire) short.add(ty.fire); } return; }
      if (ty.frame) { const f = frames.get(ty.frame.label) || { qty: 0, type: ty.frame, sheet: d.sheet, marks: [] }; f.qty += n; f.marks.push(d.mark); frames.set(ty.frame.label, f); }
      ty.hardware.forEach(h => { const x = hw.get(h.label) || { qty: 0, type: h, marks: [], sheet: d.sheet }; x.qty += n; x.marks.push(d.mark); hw.set(h.label, x); });
      if (ty.fire) { const x = fire.get(ty.fire) || { qty: 0, sheet: d.sheet }; x.qty += n; fire.set(ty.fire, x); }
    });
    const untag = C.doors.filter(d => !outScope.has(d.mark) && (!dTags.get(d.mark) || dTags.get(d.mark).doubt)).map(d => d.mark), sure = !C.doors.some(d => (dTags.get(d.mark) || {}).doubt);
    add('doors', { item: 'Door leaves — total (pairs count 2)', qty: sure ? leaves : null, unit: 'EA', ref: C.doors[0].sheet, method: 'the door types in scope × their tags on the plans' + (leavesKnown ? '' : ` (${untag.join(', ')}: ${sure ? 'no tag found on the plans — not counted' : 'not sure'}, see that line)`), confidence: sure ? 'yellow' : null, commercial: true });
    frames.forEach((f, k) => add('doors', { item: k, ...tot(k, f.qty), unit: 'EA', ref: f.sheet, method: `door schedule FRAME column × tags (${f.marks.join(', ')})`, type: f.type.id, look: f.type.look, commercial: true }));
    fire.forEach((f, min) => add('doors', { item: `Fire-rated label — ${min} min (door + frame)`, ...tot(min, f.qty), unit: 'EA', ref: f.sheet, method: 'door schedule LABEL column × tags', commercial: true }));
    hw.forEach((h, k) => add('doors', { item: k, ...tot(k, h.qty), unit: 'EA', ref: h.sheet, method: `door schedule remarks (${h.marks.join(', ')}) × tags`, type: h.type.id, commercial: true }));
  } else if (C.doors.length) {
    const groups = new Map(), frames = new Map(), hw = new Map(), fire = new Map(); let leaves = 0;
    C.doors.forEach(d => {
      const ty = doorTypeOf(d, C.remarks, extra), size = d.width && d.height ? `${d.width} x ${d.height}` : '';
      const key = (ty.door ? ty.door.label : 'Door type ' + (d.material || d.type || '?')) + (ty.pair ? ' — pair' : '') + (size ? ' — ' + size : '') + (ty.fire ? ` — ${ty.fire} min` : '');
      const g = groups.get(key) || { qty: 0, marks: [], type: ty.door, sheet: d.sheet, size, fire: ty.fire, pair: ty.pair, unknown: !ty.door, text: [d.material, d.type, d.glazing].filter(Boolean).join(' / ') };
      g.qty++; g.marks.push(d.mark); groups.set(key, g); leaves += ty.pair ? 2 : 1;
      if (ty.frame) { const f = frames.get(ty.frame.label) || { qty: 0, type: ty.frame, sheet: d.sheet }; f.qty++; frames.set(ty.frame.label, f); }
      ty.hardware.forEach(h => { const x = hw.get(h.label) || { qty: 0, type: h, marks: [], sheet: d.sheet }; x.qty++; x.marks.push(d.mark); hw.set(h.label, x); });
      if (ty.fire) { const x = fire.get(ty.fire) || { qty: 0, sheet: d.sheet }; x.qty++; fire.set(ty.fire, x); }
    });
    groups.forEach((g, key) => add('doors', { item: key, qty: g.unknown ? null : g.qty, unit: 'EA', ref: g.sheet, method: g.unknown ? `door type "${g.text}" — not a PlanBuilder type yet (see 🧩 Build plan)` : `opening schedule rows (${g.marks.slice(0, 12).join(', ')}${g.marks.length > 12 ? ' …' : ''})`, confidence: g.unknown ? null : 'blue', type: g.type ? g.type.id : '', look: g.type ? g.type.look : '', marks: g.marks, size: g.size, fire: g.fire || 0, commercial: true }));
    const said = C.doors.every(d => /^[SP12]/i.test(s(d.pair)));   /* PLANEXACT: no SINGLE / PAIR column (or not filled in) = not known which doors are pairs */
    add('doors', { item: 'Door leaves — total (pairs count 2)', qty: said ? leaves : null, unit: 'EA', ref: C.doors[0].sheet, method: said ? 'opening schedule SINGLE / PAIR column' : `the schedule does not say for each door if it is single or a pair — count the leaves (${C.doors.length} openings listed)`, confidence: said ? 'blue' : null, commercial: true });
    frames.forEach((f, k) => add('doors', { item: k, qty: f.qty, unit: 'EA', ref: f.sheet, method: 'opening schedule FRAME MTL column', confidence: 'blue', type: f.type.id, look: f.type.look, commercial: true }));
    fire.forEach((f, min) => add('doors', { item: `Fire-rated label — ${min} min (door + frame)`, qty: f.qty, unit: 'EA', ref: f.sheet, method: 'opening schedule FIRE RATING column', confidence: 'blue', commercial: true }));
    hw.forEach((h, k) => add('doors', { item: k, qty: h.qty, unit: 'EA', ref: h.sheet, method: `opening schedule remarks / access column (${h.marks.slice(0, 10).join(', ')}${h.marks.length > 10 ? ' …' : ''})`, confidence: 'blue', type: h.type.id, commercial: true }));
  }
  // + ROUND 5: windows from a WINDOW TYPES legend (A, B, C …) × the letter tags on the floor plans (small text — a grid bubble
  // letter is bigger and is left out); sizes are on the type elevations (left blank, a review item)
  (C.windowTypes || []).forEach(w => {
    const ct = letterTagCount(set, w.mark), ty = typeOf(w.desc, 'window', extra);
    add('windows', { item: `Window ${w.mark} — ${titleCase(w.desc)}`, qty: ct && !ct.doubt ? ct.n : null, unit: 'EA', ref: [w.sheet, ...(ct ? ct.sheets : [])].join(' / '), method: ct && ct.doubt ? `window types legend ${w.sheet}; tag "${w.mark}": ${ct.per.join(', ')} — ${ct.doubt} (count it)` : ct ? `window types legend ${w.sheet} × tags "${w.mark}" counted on the plans: ${ct.per.join(', ')} (size: on the type elevation — confirm)` : `window types legend ${w.sheet}; tag "${w.mark}" not found on the floor plans — count it`, confidence: ct && !ct.doubt ? 'yellow' : null, type: ty ? ty.id : '', look: ty ? ty.look : 'window', mark: w.mark, commercial: true, at: ct ? ct.at : undefined, tagCount: true });
  });
  // schedules (specialties, MEP)
  C.schedules.forEach(sc => sc.entries.forEach(e => {
    const text = [e.desc, e.model, sc.title].filter(Boolean).join(' '), ty = typeOf(e.desc || e.model || '', 'item', extra) || typeOf(sc.title, 'item', extra);
    const trade = ty ? ty.trade : tradeOfTitle(sc.title);
    const q = e.qty != null && /^\d+$/.test(s(e.qty)) ? +e.qty : null;
    // + AUTOTAKEOFF: the tag printed on the discipline's floor plans, counted (per floor: the sheet showing it most — the
    // sanitary and the supply plan both tag the same fixture), and where each one is (for the 3D)
    const ct = tagCount(set, e.tag, DISC_OF[trade]);
    const base = { item: `${e.tag} — ${titleCase(e.desc || e.model || ty && ty.label || 'item')}`, unit: ty ? ty.unit || 'EA' : 'EA', ref: sc.sheet, type: ty ? ty.id : '', look: ty ? ty.look : '', tag: e.tag, size: e.size || '', schedule: sc.title, commercial: true, unknownType: !ty, text, brand: s(e.mfr), model: s(e.model) };
    if (ct && q != null && ct.n !== q) add(trade, { ...base, qty: null, confidence: null, method: `the schedule's QTY and the tags on the plans disagree — left blank`, alt: [{ method: `${sc.title} — QTY column`, qty: q }, { method: `tag "${e.tag}" printed on ${ct.sheets.join(', ')}`, qty: ct.n }] });
    else if (q != null) add(trade, { ...base, qty: q, confidence: 'blue', method: `${sc.title} — QTY column${ct ? ' (the plan tags agree)' : ''}`, at: ct ? ct.at : undefined });
    else if (ct && ct.doubt) add(trade, { ...base, qty: null, confidence: null, method: `tag "${e.tag}" on the plans: ${ct.per.join(', ')} — ${ct.doubt} (count it)`, ref: [sc.sheet, ...ct.sheets].join(' / ') });
    else if (ct) add(trade, { ...base, qty: ct.n, confidence: 'blue', method: `tag "${e.tag}" printed on the plans, counted: ${ct.per.join(', ')}`, ref: [sc.sheet, ...ct.sheets].join(' / '), at: ct.at });
    else add(trade, { ...base, qty: null, confidence: null, method: `${sc.title} names it — count it from the plans (the tag "${e.tag}" ${tagCountable(e.tag) ? 'is not found on the floor plans read' : 'is too short to count automatically'})` });
  }));
  C.typeSched = typeSched;
  return { trades, C };
}
const DISC_OF = { hvac: ['M'], plumbing: ['P'], electrical: ['E', 'M'], fire: ['FP'], specialties: [] };
// a tag we count on a plan: letters + a number (EF-1, B1, DSI-1.1) — a single letter or a bare number is not counted
export const tagCountable = tag => /^[A-Z]{1,5}-?\d{1,3}(\.\d{1,2})?[A-Z]?$/.test(s(tag).toUpperCase()) && s(tag).length >= 2;
/* PLANEXACT: is this tag count safe? The same tag printed twice at one opening, a W and a D side by side (washer and dryer), or a sheet
   with several views that can show one unit twice → the reason (no count is given), else '' */
function tagDoubt(rows, openings) {
  const c = t => ({ x: t.cx ?? (t.x + (t.w || 0) / 2), y: t.cy ?? t.y });
  for (const { sh, hits } of rows) {
    const k = (sh.scale && sh.scale.ftPerPt) || 0, P = hits.map(c);
    if (openings && k) {
      if (P.some((p, i) => P.slice(i + 1).some(q => Math.hypot(p.x - q.x, p.y - q.y) * k < 2.5))) return `the same tag is printed twice within 2'-6" on ${sh.number}: one opening or two`;
      const T = up(hits[0] && hits[0].text), mate = T === 'D' ? 'W' : T === 'W' ? 'D' : ''; if (mate && sh.texts.some(t => up(t.text) === mate && P.some(p => { const q = c(t); return Math.hypot(p.x - q.x, p.y - q.y) * k < 4.5; }))) return `a W and a D stand side by side on ${sh.number}: a washer and dryer, not window tags`;
    } else if (!openings && hits.length > 1) {
      const views = new Set(sh.texts.filter(t => /\bPLAN\b/i.test(t.text) && !/[.,]|\b(SEE|REFER|NOTE|TO|ON|PER)\b/i.test(t.text) && s(t.text).length < 60 && sh.texts.some(q => q !== t && /=\s*1\s*'|\b1\s*:\s*\d{2,3}\b/.test(q.text) && Math.abs(q.x - t.x) < 200 && Math.abs(q.y - t.y) < 40)).map(t => up(t.text)));
      if (views.size > 1) return `${sh.number} has ${views.size} plan views that can show the same unit twice`;
    }
  }
  return '';
}
/** a schedule tag on the floor plans of one discipline → { n, per: ['First floor 12 (E200)'], sheets, at: [{x, y, level, sheet}] } | null */
export function tagCount(set, tag, disc) {
  if (!disc || ![].concat(disc).length || !tagCountable(tag)) return null;
  const T = s(tag).toUpperCase(), byLevel = new Map();
  (set.sheets || []).filter(sh => [].concat(disc).includes(sh.disc) && ['mep', 'plan'].includes(sh.kind) && sh.texts).forEach(sh => {
    const hits = sh.texts.filter(t => s(t.text).toUpperCase() === T); if (!hits.length) return;
    const lv = sh.level == null ? 1 : sh.level, cur = byLevel.get(lv);
    if (!cur || hits.length > cur.hits.length) byLevel.set(lv, { sh, hits });
  });
  if (!byLevel.size) return null;
  const at = [], per = [], sheets = []; let n = 0;
  [...byLevel.entries()].sort((a, b) => a[0] - b[0]).forEach(([lv, { sh, hits }]) => {
    n += hits.length; per.push(`floor ${lv}: ${hits.length} (${sh.number})`); sheets.push(sh.number);
    if (Array.isArray(sh.m)) hits.forEach(t => { const x = t.cx ?? (t.x + (t.w || 0) / 2), y = t.cy ?? t.y; at.push({ x: sh.m[0] * x + sh.m[2] * y + sh.m[4], y: sh.m[1] * x + sh.m[3] * y + sh.m[5], level: lv, sheet: sh.number }); });
  });
  return { n, per, sheets: [...new Set(sheets)], at: at.slice(0, 600), doubt: tagDoubt([...byLevel.values()], [].concat(disc).includes('A')) };
}
/* + ROUND 5: a one-letter window tag on the architectural floor plans: exact text, no bigger than the smallest tag text on the
   sheet × 1.4 (grid bubbles are printed bigger), per floor the plan showing it most → same shape as tagCount */
export function letterTagCount(set, letter) {
  const T = s(letter).toUpperCase(); if (!/^[A-Z]$/.test(T)) return null;
  const byLevel = new Map();
  (set.sheets || []).filter(sh => ['A', 'I'].includes(sh.disc) && sh.kind === 'plan' && sh.texts).forEach(sh => {
    const small = sh.texts.filter(t => /^[A-Z]{1,2}\d{0,2}$/.test(s(t.text)) && t.h).map(t => t.h).sort((a, b) => a - b);
    const lim = small.length ? small[Math.floor(small.length * 0.25)] * 1.4 : Infinity;
    const hits = sh.texts.filter(t => s(t.text) === T && (!t.h || t.h <= lim) && t.x > sh.W * 0.06 && t.x < sh.W * 0.88);   /* exact capital; not the title strip */ if (!hits.length) return;
    const lv = sh.level == null ? 1 : sh.level, cur = byLevel.get(lv);
    if (!cur || hits.length > cur.hits.length) byLevel.set(lv, { sh, hits });
  });
  if (!byLevel.size) return null;
  const at = [], per = [], sheets = []; let n = 0;
  [...byLevel.entries()].sort((a, b) => a[0] - b[0]).forEach(([lv, { sh, hits }]) => {
    n += hits.length; per.push(`floor ${lv}: ${hits.length} (${sh.number})`); sheets.push(sh.number);
    if (Array.isArray(sh.m)) hits.forEach(t => { const x = t.cx ?? (t.x + (t.w || 0) / 2), y = t.cy ?? t.y; at.push({ x: sh.m[0] * x + sh.m[2] * y + sh.m[4], y: sh.m[1] * x + sh.m[3] * y + sh.m[5], level: lv, sheet: sh.number }); });
  });
  return { n, per, sheets: [...new Set(sheets)], at, doubt: tagDoubt([...byLevel.values()], true) };
}
/** the counted schedule items → layer items the 3D draws (a unit / diffuser / light / fixture box where its tag is) */
export function placeTagged(set, trades) {
  const KIND = it => it.trade === 'electrical' ? (/panel/.test(it.look || '') ? 'panel' : 'light') : it.trade === 'plumbing' ? 'fixture' : it.trade === 'fire' ? 'head' : /diffuser/.test(it.look || '') ? 'diffuser' : 'unit';
  const LD = { hvac: 'M', plumbing: 'P', electrical: 'E', fire: 'FP' }; let n = 0;
  Object.values(trades).forEach(t => (t.items || []).forEach(it => {
    if (!it.at || !it.at.length || !LD[it.trade] || noteLike(String(it.item || '').replace(/^.*? — /, ''))) return;   /* + ESTFIX5: a note is never placed */
    const L = set.layers[LD[it.trade]] = set.layers[LD[it.trade]] || { disc: LD[it.trade], items: [], sheets: [], counts: {}, notes: [] };
    const f = set.footprint;
    it.at.forEach(p => { if (f && (p.x < f.x0 || p.x > f.x1 || p.y < f.y0 || p.y > f.y1)) return; if (L.items.some(o => o.tag === it.tag && Math.hypot(o.x - p.x, o.y - p.y) < 1.5)) return; L.items.push({ type: KIND(it), x: p.x, y: p.y, level: p.level, sheet: p.sheet, tag: it.tag, typeId: it.type || '', label: it.item, fromSchedule: true }); n++; });
  }));
  return n;
}
function tradeOfTitle(t) {
  const T = up(t);
  if (/LIGHT|PANEL|ELECTR|RELAY|POWER/.test(T)) return 'electrical';
  if (/PLUMB|FIXTURE|WATER|VALVE|PUMP|DRAIN/.test(T)) return 'plumbing';
  if (/AIR|FAN|HVAC|MECH|VENT|DIFFUS|UNIT|EQUIPMENT|REFRIG/.test(T)) return 'hvac';
  if (/SPRINK|FIRE/.test(T)) return 'fire';
  return 'specialties';
}
/** finish codes on the room schedule → their finish key labels (so "Floor — LVT-2" reads "Floor — LVT-2 · Luxury Vinyl Tile — Mohawk …") */
export function finishNames(set, extra = []) {
  const C = commercialOf(set), out = {};
  Object.keys(C.finishKey).forEach(code => { out[code] = finishOf(code, C.finishKey, extra); });
  return out;
}

// ---------------------------------------------------------------- gaps: "Missing from PlanBuilder"
export const GAPS_KEY = 'gc_pb_gaps';
export const PROMOTED_KEY = 'gc_pb_catalog_promoted';
const gapKey = (kind, what) => kind + ':' + norm(what).replace(/\b(\d+)\b/g, n => n).slice(0, 80);
/**
 * The things this plan set has that PlanBuilder has no type for. Each: { key, what, kind, trade, sheets[], text, dims, status,
 * object? } — status 'auto-built' when the plans size it (a parametric box from the stated dimensions, its takeoff unit, 🔵 per
 * stated dimension / 🟡 derived), else 'needs build' (a hatched placeholder at its plan location when it has one).
 */
export function gapsOf(set, meta = {}, extra = []) {
  const C = commercialOf(set), out = new Map();
  const put = g => { const k = gapKey(g.kind, g.what); const o = out.get(k); if (o) { o.n += 1; if (!o.sheets.includes(g.sheet)) o.sheets.push(g.sheet); return; } out.set(k, { key: k, what: g.what, kind: g.kind, trade: g.trade, sheets: [g.sheet].filter(Boolean), text: s(g.text).slice(0, 240), dims: g.dims || null, n: 1, unit: g.unit || 'EA' }); };
  C.doors.forEach(d => { const ty = doorTypeOf(d, C.remarks, extra); if (!ty.door) put({ kind: 'door', what: 'Door type ' + [d.material, d.type].filter(Boolean).join(' '), trade: 'doors', sheet: d.sheet, text: `opening ${d.mark}: ${[d.material, d.type, d.glazing].filter(Boolean).join(' / ')}`, dims: d.width && d.height ? dimsOf(`${d.width} x ${d.height}`) : null }); if (d.frameMaterial && !ty.frame) put({ kind: 'frame', what: 'Frame ' + d.frameMaterial, trade: 'doors', sheet: d.sheet, text: `opening ${d.mark} frame ${d.frameMaterial}` }); });
  Object.values(C.finishKey).forEach(k => { if (!typeOf(k.desc + ' ' + (k.product || ''), 'finish', extra)) put({ kind: 'finish', what: `${k.code} ${titleCase(k.desc)}`, trade: 'finishes', sheet: k.sheet, text: [k.desc, k.mfr, k.product].filter(Boolean).join(' — '), unit: 'SF' }); });
  // codes on the room schedule that the finish key does not define
  const keyed = new Set(Object.keys(C.finishKey));
  if (keyed.size) C.rooms.forEach(r => ['floor', 'base', 'wall', 'ceiling', 'top', 'casework'].forEach(f => codesIn(r[f]).forEach(code => { if (!keyed.has(code)) put({ kind: 'finish-code', what: `Finish code ${code} (not in the finish key)`, trade: 'finishes', sheet: r.sheet, text: `room ${r.no} ${r.name} ${f}: ${r[f]}` }); })));
  C.schedules.forEach(sc => sc.entries.forEach(e => { if (!typeOf(e.desc || e.model || '', 'item', extra) && !typeOf(sc.title, 'item', extra)) put({ kind: 'item', what: titleCase(e.desc || e.model || e.tag), trade: tradeOfTitle(sc.title), sheet: sc.sheet, text: `${sc.title} ${e.tag}: ${[e.desc, e.mfr, e.model, e.size].filter(Boolean).join(' — ')}`, dims: dimsOf(e.size || e.desc || '') }); }));
  // disciplines on the plans with nothing read (a symbol legend we do not understand)
  Object.entries(set.layers || {}).forEach(([d, L]) => { const sh = (L && L.sheets) || []; if (sh.length && !((L.items || []).length)) put({ kind: 'symbols', what: `${d} sheet symbols (on the plans — none read)`, trade: tradeOfTitle(d === 'E' ? 'ELECTR' : d === 'P' ? 'PLUMB' : d === 'M' ? 'MECH' : d === 'FP' ? 'FIRE' : d), sheet: sh.map(x => x.number || x).join(', '), text: `${sh.length} ${d} sheet${sh.length > 1 ? 's' : ''}: devices / fixtures drawn as symbols this reader does not recognize` }); });
  (set.cantRead || []).forEach(c => put({ kind: 'symbols', what: `${c.disc || c.layer || 'Sheet'} symbols (${c.why || 'not read'})`, trade: 'other', sheet: c.sheet || c.number, text: s(c.why) }));
  return [...out.values()].map(g => { const b = autoBuild(g); return { ...g, status: b ? 'auto-built' : 'needs build', object: b, job: meta.jobId || '', needs: b ? '' : needsOf(g) }; });
}
function needsOf(g) { if (g.kind === 'finish' || g.kind === 'finish-code') return 'a material type (what it is) — the finish key text did not name one we know'; if (g.kind === 'symbols') return 'a symbol legend we can read'; if (!g.dims) return 'dimensions (a schedule size, or a detail / elevation with dimensions)'; if (g.dims.h == null) return 'a second dimension (height or depth)'; return 'a depth (a section / detail with dimensions)'; }
/**
 * A parametric object from stated dimensions: { shape:'box', w, h, d, conf:{w,h,d}, unit, trade, label }. 🔵 for a stated
 * dimension, 🟡 for a derived one (depth of a door / panel = its standard thickness). null when the plans size nothing.
 */
export function autoBuild(g) {
  const dm = g.dims; if (!dm || dm.w == null || dm.h == null) return null;
  const thin = /door|frame|panel|mirror|sign|board|finish/i.test(g.kind + ' ' + g.what + ' ' + (g.text || ''));
  const d = dm.d != null ? dm.d : thin ? 1.75 / 12 : null; if (d == null) return null;
  return { shape: 'box', w: +dm.w.toFixed(3), h: +dm.h.toFixed(3), d: +d.toFixed(3), conf: { w: 'blue', h: 'blue', d: dm.d != null ? 'blue' : 'yellow' }, unit: g.unit || 'EA', trade: g.trade, label: g.what, size: `${ftIn(dm.w)} x ${ftIn(dm.h)}${dm.d != null ? ' x ' + ftIn(dm.d) : ''}` };
}
// mergeGaps / promote / gapsMarkdown live in autotakeoff-core.js (the server and the page share them).

// ---------------------------------------------------------------- merge into autotakeoff.tradesFromSet's trades
// the plan rooms matched to schedule rows (planreader.matchRooms) → each room's N / S / E / W side lengths (feet; plan y down =
// north up, as drawn) and its height (the RCP's ceiling, else the level's wall height)
export function sideLengths(set) {
  const rows = new Map(); (commercialOf(set).rooms || []).forEach(r => { const k = String(r.no || '').toUpperCase(); if (k && !rows.has(k)) rows.set(k, r); });
  const out = [];
  (set.levels || []).forEach(L => ((L.plan && L.plan.rooms) || []).forEach(r => {
    const row = r.schedNo && rows.get(r.schedNo); if (!row || !r.points || r.points.length < 3) return;
    const P = r.points, A = P.reduce((a, p, i) => { const q = P[(i + 1) % P.length]; return a + p.x * q.y - q.x * p.y; }, 0), sg = A > 0 ? 1 : -1;
    const len = { wallN: 0, wallS: 0, wallE: 0, wallW: 0 };
    P.forEach((p, i) => { const q = P[(i + 1) % P.length], dx = q.x - p.x, dy = q.y - p.y, l = Math.hypot(dx, dy); if (l < 0.1) return;
      const nx = sg * dy / l, ny = -sg * dx / l;   // outward normal (y down)
      if (Math.abs(ny) >= Math.abs(nx)) len[ny < 0 ? 'wallN' : 'wallS'] += l; else len[nx > 0 ? 'wallE' : 'wallW'] += l; });
    out.push({ row, len, H: (r.ceiling && r.ceiling.height) || L.height || null, level: L.n });
  }));
  return out;
}
/** a resolver: text with finish codes → their types (for the paint filter etc.) */
export function finishResolver(set, extra = []) {
  const key = commercialOf(set).finishKey;
  return t => codesIn(t).map(c => finishOf(c, key, extra).type);
}
/**
 * T: tradesFromSet's { <trade>: { items, flags } } (mutated). Doors: the per-mark cross-check lines give way to the typed
 * groups from the opening schedule (each schedule row is one opening — the plan's tags still cross-check the total).
 * Finishes: codes get their finish-key names and types; a group naming several codes is blank (the split is on the finish
 * plan). Wall finishes that are not paint (wallcovering, wall tile, FRP …) are listed by code with the rooms — blank SF
 * (which wall gets it is on the plan / interior elevations). Specialties / MEP schedule entries are added by type.
 */
export function applyCommercial(T, set, extra = []) {
  const { trades, C } = commercialTrades(set, extra);
  const B = k => (T[k] = T[k] || { items: [], flags: [] });
  const flag = (k, kind, text) => B(k).flags.push({ kind, text });
  if (C.doors.length && trades.doors) {
    B('doors').items = B('doors').items.filter(i => !i.mark);
    B('doors').flags = B('doors').flags.filter(f => f.kind !== 'noSchedule' && !(f.kind === 'mismatch' && f.mark));
    const leaves = trades.doors.items.find(i => /leaves — total/.test(i.item)), tot = B('doors').items.find(i => i.total);
    if (tot && tot.alt) { tot.alt.push({ method: 'opening schedule rows', qty: C.doors.length }); }
    if (C.typeSched) flag('doors', 'schedule', `Door type schedule read on ${[...new Set(C.doors.map(d => d.sheet))].join(', ')}: ${C.doors.map(d => d.mark).join(', ')} — each type counted from its tags on the floor plans. Hardware from the numbered notes.`);
    else if (leaves) flag('doors', 'schedule', `Opening schedule read: ${C.doors.length} openings (${leaves.qty} leaves) on ${[...new Set(C.doors.map(d => d.sheet))].join(', ')}. Hardware from the numbered remarks; a full hardware schedule (sets) is not read yet.`);
  }
  if (C.typeSched) reconcileOpenings(B, trades, C, set);
  else if ((C.windowTypes || []).length && trades.windows) reconcileOpenings(B, trades, C, set, true);
  Object.entries(trades).forEach(([k, t]) => { const keep = t.items.filter(i => !noteLike(String(i.item || '').replace(/^.*? — /, ''))); B(k).items.push(...keep); B(k).flags.push(...t.flags);
    if (keep.length < t.items.length) B(k).flags.push({ kind: 'legend', text: `${t.items.length - keep.length} schedule row${t.items.length - keep.length > 1 ? 's' : ''} read as a note (a sentence) — left out.` }); });   /* + ESTFIX5 */
  // finish codes → names / types
  const key = C.finishKey; if (!Object.keys(key).length) return { C };
  ['flooring', 'trim', 'paint', 'ceilings', 'drywall'].forEach(k => (T[k] ? T[k].items : []).forEach(it => {
    const txt = s(it.finish || ''); const codes = codesIn(txt); if (!codes.length) return;
    const fs = codes.map(c => finishOf(c, key, extra)), types = [...new Set(fs.map(f => f.type && f.type.id))];
    it.finishCodes = codes; it.finishLabel = fs.map(f => f.label).join(' + ');
    if (codes.length === 1) { it.item = it.item.replace(txt, fs[0].label); it.type = fs[0].type ? fs[0].type.id : ''; it.look = fs[0].type ? fs[0].type.look : ''; it.brand = fs[0].key ? [fs[0].key.mfr, fs[0].key.product].filter(Boolean).join(' — ') : ''; }
    else if (it.qty != null && (types.length > 1 || k !== 'paint')) { it.alt = [{ method: `the schedule names ${codes.join(', ')} for these rooms`, qty: it.qty }]; it.qty = null; it.confidence = null; it.method = 'several finishes in one room — the split is on the finish plan (left blank)'; }
    if (/\bGYP/i.test(txt) && /\bACT/i.test(txt) && it.qty != null) { it.alt = [{ method: 'GYP + ACT in the same rooms', qty: it.qty }]; it.qty = null; it.confidence = null; it.method = 'gypsum and ACT in the same rooms — the split is on the RCP (left blank)'; }
  }));
  // wall finishes that are not paint
  const walls = new Map();
  C.rooms.forEach(r => ['wallN', 'wallS', 'wallE', 'wallW', 'wall'].forEach(f => codesIn(r[f]).forEach(code => { const fo = finishOf(code, key, extra); if (fo.type && fo.type.id === 'fin-paint') return; const w = walls.get(code) || { fo, rooms: new Set(), sheet: r.sheet }; w.rooms.add(r.no + ' ' + r.name); walls.set(code, w); })));
  // + AUTOTAKEOFF: SF where the plan room is matched to its schedule row: each side (N/S/E/W) naming only this code →
  // that side's length on the room outline × the ceiling height (🟡); a side naming two codes (wainscot + paint) stays blank
  const sides = sideLengths(set);
  walls.forEach(w => { w.sf = 0; w.got = []; w.miss = []; });
  sides.forEach(({ row, len, H }) => ['wallN', 'wallS', 'wallE', 'wallW'].forEach(f => {
    const codes = codesIn(row[f] || ''); codes.forEach(code => { const w = walls.get(code); if (!w) return;
      if (codes.length === 1 && H) { w.sf += len[f] * H; w.got.push(row.no); } else w.miss.push(row.no); });
  }));
  walls.forEach((w, code) => { const it = { trade: w.fo.type ? w.fo.type.trade : 'paint', item: `Wall finish — ${w.fo.label}`, qty: null, unit: w.fo.type && w.fo.type.unit || 'SF', ref: w.sheet, method: `room finish schedule names it on ${w.rooms.size} room${w.rooms.size > 1 ? 's' : ''} — which walls / how high is on the plans + interior elevations (left blank)`, confidence: null, type: w.fo.type ? w.fo.type.id : '', look: w.fo.type ? w.fo.type.look : '', finishCodes: [code], finishLabel: w.fo.label, rooms: [...w.rooms].slice(0, 60), commercial: true, brand: w.fo.key ? [w.fo.key.mfr, w.fo.key.product].filter(Boolean).join(' — ') : '' };
    if (w.sf > 0 && !w.miss.length) Object.assign(it, { qty: Math.round(w.sf), confidence: 'yellow', method: `room outline side lengths × ceiling height on ${new Set(w.got).size} rooms matched to the schedule by number` });
    else if (w.sf > 0) it.alt = [{ method: `measured on ${new Set(w.got).size} rooms (the sides naming only ${code}); ${new Set(w.miss).size} rooms name it with another finish on the same wall (wainscot) — split on the interior elevations`, qty: Math.round(w.sf) }];
    B(it.trade).items.push(it); });
  // casework tops from the millwork columns
  const tops = new Map();
  C.rooms.forEach(r => ['top', 'casework'].forEach(f => codesIn(r[f]).forEach(code => { const fo = finishOf(code, key, extra); const t = tops.get(code) || { fo, rooms: new Set(), sheet: r.sheet, f }; t.rooms.add(r.no + ' ' + r.name); tops.set(code, t); })));
  tops.forEach((t, code) => B('casework').items.push({ trade: 'casework', item: `${t.f === 'top' ? 'Countertop' : 'Casework'} — ${t.fo.label}`, qty: null, unit: 'SF', ref: t.sheet, method: `room finish schedule millwork column (${t.rooms.size} rooms) — sizes are on the interior elevations (left blank)`, confidence: null, type: t.fo.type ? t.fo.type.id : '', look: t.fo.type ? t.fo.type.look : '', finishCodes: [code], finishLabel: t.fo.label, rooms: [...t.rooms].slice(0, 60), commercial: true, brand: t.fo.key ? [t.fo.key.mfr, t.fo.key.product].filter(Boolean).join(' — ') : '' }));
  return { C };
}
/* + ROUND 5: door / window tags counted on the plans vs. the openings drawn in the walls → one total per kind and the
   difference as ONE review item (never a guessed number) */
function reconcileOpenings(B, trades, C, set, winOnly = false) {
  const sum = (list, f) => (list || []).filter(f).reduce((a, i) => a + (i.qty || 0), 0);
  const dIt = ((trades.doors || {}).items || []).filter(i => i.tagCount), wIt = ((trades.windows || {}).items || []).filter(i => i.tagCount), rIt = ((trades.framing || {}).items || []).filter(i => /^Rough opening — door/.test(i.item));
  const dN = sum(dIt, () => true), wN = sum(wIt, () => true), rN = sum(rIt, () => true), blanks = [...dIt, ...wIt, ...rIt].filter(i => i.qty == null).length;
  const drawn = (set.levels || []).reduce((a, L) => a + ((L.plan && L.plan.openings) || []).filter(o => !o.deleted).length, 0);
  const swap = (k, label, n, mark) => { const t = B(k), tot = t.items.find(i => i.total); const alt = tot && tot.alt ? tot.alt.slice() : [];
    t.items = t.items.filter(i => !i.total && !/with no tag on the plan/.test(i.item));
    t.flags = t.flags.filter(f => !(f.kind === 'mismatch' && !f.mark) && f.kind !== 'noSchedule' && f.kind !== 'untagged');
    /* PLANEXACT: a total is given only when every type was counted and the drawing does not show another number (the same rule as without a type schedule) */
    const part = (k === 'doors' ? dIt : wIt).some(i => i.qty == null && !/no tag found|not found on the floor plans/.test(i.method)), drew = alt.find(a => /in the drawing/.test(a.method)), off = !!(drew && drew.qty > 0 && drew.qty !== n), ok = !part && !off;
    if (!ok && !alt.some(a => /^tags/.test(a.method))) alt.push({ method: 'tags on the plans' + (part ? ' (one type not sure)' : ''), qty: n });
    t.items.push({ trade: k, item: `${label} — total (tags on the plans)`, qty: ok ? n : null, unit: 'EA', ref: tot ? tot.ref : '', method: `${mark} tags counted on the floor plans; the drawing shows ${alt.map(a => a.method + ' = ' + a.qty).join(', ') || 'no other count'}${ok ? '' : ' — left blank: count them'}`, confidence: ok ? 'yellow' : null, total: true, alt }); };
  if (!winOnly && dIt.length) swap('doors', 'Doors in scope', dN, 'door');
  if (wIt.length) swap('windows', 'Windows', wN, 'window');
  const tagged = (winOnly ? 0 : dN + rN) + wN, diff = drawn - tagged;
  if (!winOnly) {
    B('doors').flags.push({ kind: 'reconcile', text: `Openings: ${dN} door tags in scope + ${rN} rough openings (doors by others) + ${wN} window tags = ${tagged} on the plans; ${drawn} openings found in the wall drawing${diff ? ` — ${Math.abs(diff)} ${diff > 0 ? 'gaps have no tag' : 'tags have no gap found'} (review)` : ' — they agree'}.${blanks ? ` ${blanks} schedule type${blanks > 1 ? 's have' : ' has'} no tag found (blank).` : ''}` });
    if (diff) B('doors').items.push({ trade: 'doors', item: 'Openings to reconcile (tags vs. gaps in the walls)', qty: null, unit: 'EA', ref: (set.levels || []).map(L => L.sheet).join(', '), method: `${tagged} tags vs. ${drawn} wall openings — check each in PlanBuilder (the unresolved gaps are questions)`, confidence: null, found: Math.abs(diff), question: true, review: true });
    if (C.scope && C.scope.marks.length) B('doors').flags.push({ kind: 'scope', text: `${C.scope.sheet}: ${C.scope.note} — doors ${C.scope.marks.join(', ')} are framing only (rough openings under Framing).` });
  }
}
/** the finish legend for the 3D panel / the auto takeoff panel: [{ code, label, desc, mfr, product, type, look, field, sheet }] */
export function finishLegend(set, extra = []) {
  const key = commercialOf(set).finishKey;
  return Object.values(key).filter(k => !noteLike(k.desc)).map(k => { const t = typeOf(k.desc + ' ' + (k.product || ''), 'finish', extra);   /* + ESTFIX5: notes are not finishes */ return { code: k.code, label: finishOf(k.code, key, extra).label, desc: k.desc, mfr: k.mfr, product: k.product, type: t ? t.id : '', look: t ? t.look : '', field: t ? t.field : '', sheet: k.sheet }; });
}

// ---------------------------------------------------------------- 🔎 Needs pricing (brand + what it is + where to find it)
/**
 * Every line that needs a price asked for: unpriced materials, typed specialty / schedule items, finish-key products.
 * Brand / model ONLY from the plans (finish key, schedules) — else "brand not specified — basis of design needed".
 * whereToFind starts with what the plans name (source 'spec'); the CRM page adds our suppliers / past POs / subs (whereToFind()).
 */
export const NO_BRAND = 'brand not specified — basis of design needed';
export function needsPricing(record, set, extra = []) {
  const C = set ? commercialOf(set) : { finishKey: {}, schedules: [] }, out = [], seen = new Set();
  const push = o => { const k = norm(o.trade + ' ' + o.item); if (seen.has(k)) return; seen.add(k); out.push(o); };
  const brandOf = codes => { const k = (codes || []).map(c => C.finishKey[c]).find(Boolean); return k ? { brand: k.mfr || '', model: k.product || '', desc: k.desc, ref: k.sheet } : null; };
  Object.entries((record && record.trades) || {}).forEach(([trade, t]) => {
    (t.items || []).forEach(it => {
      if (!(it.commercial || it.finishCodes || it.type)) return;
      const b = brandOf(it.finishCodes);
      const mfrSched = it.schedule ? findSchedEntry(C, it) : null;
      const brand = (b && b.brand) || (mfrSched && mfrSched.mfr) || '', model = (b && b.model) || (mfrSched && mfrSched.model) || '';
      push({ item: it.item, trade, specSection: '', brand: brand || NO_BRAND, model, basisOfDesign: brand ? [brand, model].filter(Boolean).join(' ') : '', orEqual: /or\s+equal|approved\s+equal/i.test(s(mfrSched && mfrSched.remarks)), description: (b && b.desc) || it.item.replace(/^.*? — /, ''), qty: it.qty, unit: it.unit, refs: [it.ref, b && b.ref].filter(Boolean).join(' / '), whereToFind: brand ? [{ type: 'manufacturer rep', name: brand, source: 'spec' }] : [], status: 'new', assignedTo: '', stated: !!brand });
    });
    (t.materials || []).filter(m => m.unitPrice == null).forEach(m => push({ item: m.item, trade, specSection: '', brand: NO_BRAND, model: '', basisOfDesign: '', orEqual: false, description: m.basis || m.item, qty: m.qty, unit: m.unit, refs: '', whereToFind: [], status: 'new', assignedTo: '', stated: false }));
  });
  return out;
}
function findSchedEntry(C, it) { for (const sc of C.schedules) if (sc.title === it.schedule) { const e = sc.entries.find(x => x.tag === it.tag); if (e) return e; } return null; }
