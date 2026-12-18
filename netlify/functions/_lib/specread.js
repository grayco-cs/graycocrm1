/* ============================================================================
   GrayCo — READ THE FINISH SPECS FROM PLAN SETS, SPEC BOOKS AND TRADE SCOPES (patch P3DSPECREAD).
   netlify/functions/_lib/specread.js

   Owner: "I want the specs to be read from scopes and notes in plan sets so it adds color and material where it's supposed to go."
   Input: the words of each page of the job's plan sets (the 3D model's 🗂 Layers uploads, read in the browser with pdf.js and kept as
   text.json), the bid job's plan / spec files (read here with _lib/pdftext.js), the job's trade scopes, and the 3D model's rooms and
   doors. Output: PROPOSALS for staff to review (nothing is applied here) and FLAGS:
     · finish:<TAG>   a finish legend line / a Part 2 spec line / a scope line that defines a tag (PT-1 … MFR: … COLOR: …):
                      manufacturer, product, colour code + name, sheen, CSI section (the spec section it sits in), the hex ONLY when
                      the same line states one;
     · room:<id>      a ROOM FINISH SCHEDULE row matched to the model's room by number, else by name (floor, base, N/S/E/W walls,
                      ceiling, ceiling height);
     · door:<id>      a DOOR SCHEDULE row matched to the model's door by its mark (size, type, material, finish, hardware);
     · default:wall   a general note "ALL GYPSUM BOARD WALLS TO RECEIVE PT-1" — 🟡 derived (only rooms with nothing else get it);
     · a keynote that names a tag nobody defined (e.g. "PAINT EXPOSED STRUCTURE PT-4") → a 🟡 derived finish with that note.
   Each proposal carries its sources (file, page, sheet, the line) and 🔵 'stated' / 🟡 'derived'. Flags, never guesses:
     conflict (two sources state different values for the same tag + field — the field is left out of the proposal), unmatched-row
     (a schedule row with no room / door in the model), unmatched-tag (a tag used but defined nowhere), unmatched-model (a model door
     with no mark / no row). RULES first; then, only when the AI key is set, _lib/ai.js reads the tag lines in chunks and a value is
     kept only when its quote is in the documents and the value is in that quote (an invented tag / colour / hex is dropped). No
     model name here (ai.js reads its own settings). A line that names a price, an allowance amount or labor is dropped whole before
     anything is read: nothing returned has a price. Staff only (the caller's role rule); nothing here reaches a sub or a customer.
   Tests: tools/tests/test_P3DSPECS.mjs (section C)
   ========================================================================== */
'use strict';
const PS = require('./planscope.js');

const LIMITS = { lines: 20000, lineChars: 400, chunkChars: 24000, chunks: 3, proposals: 600, flags: 300, maxTokens: 4000, timeoutMs: 18000 };   /* the chunks are read side by side: the page's request stays inside the function's time */
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function up(v){ return s(v).toUpperCase().replace(/\s+/g, ' '); }
function clip(v, n){ v = s(v).replace(/\s+/g, ' '); return v.length > n ? v.slice(0, n - 1) + '…' : v; }
function squash(t){ return s(t).toLowerCase().replace(/[^a-z0-9#]+/g, ' ').trim(); }
function nameKey(t){ return s(t).toLowerCase().replace(/[^a-z0-9]+/g, ''); }

/* the same finish tags as the 3D model (pascal3d-app/src/specs/model.mjs) */
const TAG_SRC = '(PT|P|EP|EPX|PNT|CPT|CP|LVT|LVP|VCT|RB|VB|RF|RES|SV|SHV|RT|CT|QT|PORC|TL|WT|FT|ACT|ACP|CLG|WC|VWC|FRP|WP|SS|QZ|SSM|PLAM|HPL|SC|CONC|ESD|STN|MTL)[- ]?(\\d{1,3}[A-Z]?)';
const TAG_ANY = new RegExp('\\b' + TAG_SRC + '\\b', 'g');
function normTag(t){ const m = new RegExp('^\\s*' + TAG_SRC + '\\s*$', 'i').exec(up(t)); return m ? m[1].toUpperCase() + '-' + m[2].toUpperCase() : ''; }
function tagsIn(line){ const out = []; String(line).toUpperCase().replace(TAG_ANY, (m, a, b) => { out.push(a + '-' + b); return m; }); return out; }
const SHEENS = [['HIGH-GLOSS', 'High-gloss', /\bHIGH[- ]GLOSS\b/], ['SEMI-GLOSS', 'Semi-gloss', /\bSEMI[- ]GLOSS\b/], ['EGGSHELL', 'Eggshell', /\bEGG[- ]?SHELL\b/], ['SATIN', 'Satin', /\bSATIN\b/], ['MATTE', 'Matte', /\bMATTE?\b/], ['FLAT', 'Flat', /\bFLAT\b/], ['GLOSS', 'Gloss', /\bGLOSS\b/]];
function sheenOf(t){ const u = up(t); const h = SHEENS.find(x => x[2].test(u)); return h ? h[1] : ''; }
const HEX_RX = /#([0-9A-F]{6})\b/i;
const CODE_RX = /\b([A-Z]{1,4}-\d{3,5}[A-Z]?|\d{3,5}-[A-Z0-9]{1,4}|[A-Z]{2}\s?\d{4})\b/;   /* a colour code: DC-1001, SW 7005-like shapes (no brand list) */
const LABELS = /\b(MFR|MANUFACTURER|MANUF|PRODUCT|PROD|COLOU?R|SHEEN|FINISH|HEX|STYLE|PATTERN|SIZE)\s*[:=]/g;

/* ------------------------------------------------------------------ one tag line → its values */
function colorBits(t){
  const out = {}; let v = s(t).replace(HEX_RX, '').replace(/\s+/g, ' ').trim().replace(/[,;.]+$/, '');
  const m = CODE_RX.exec(v);
  if (m && normTag(m[1]) === '') { out.colorCode = m[1].replace(/\s+/, ' '); const rest = (v.slice(0, m.index) + ' ' + v.slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim(); if (rest) out.colorName = rest.split(',')[0].trim(); }
  else if (v) out.colorName = v.split(',')[0].trim();
  return out;
}
/** "PT-1 PAINT MFR: DEMOCOAT PAINTS PRODUCT: PROLINE 100 COLOR: DC-1001 CLOUD WHITE SHEEN: EGGSHELL HEX: #F2F0EB"
    "A. PT-3: DEMOCOAT DTM ACRYLIC, SEMI-GLOSS, COLOR: DC-3300 BRONZE #6B4F2A"  → { tag, values } (or null: not a definition) */
function defLine(line){
  const u = up(line);
  const m = new RegExp('^(?:[A-Z]\\.|\\d{1,2}\\.)?\\s*' + TAG_SRC + '\\s*[:\\-–]?\\s+(.+)$').exec(u);
  if (!m) return null;
  const tag = m[1] + '-' + m[2]; let rest = m[3].trim();
  if (rest.length < 3 || /^(SEE|REFER|PER)\b/.test(rest)) return null;
  const v = {};
  const hx = HEX_RX.exec(rest); if (hx) v.hex = '#' + hx[1].toLowerCase();
  const parts = []; let last = 0, lab = null, mm; LABELS.lastIndex = 0;
  while ((mm = LABELS.exec(rest))) { parts.push([lab, rest.slice(last, mm.index)]); lab = mm[1]; last = LABELS.lastIndex; }
  parts.push([lab, rest.slice(last)]);
  parts.forEach(([k, txt]) => {
    const t = txt.replace(HEX_RX, '').trim().replace(/[,;]+$/, '').trim(); if (!t && k !== 'HEX') return;
    if (!k) {
      /* the words before any label: "PAINT" / "CARPET TILE" (a kind) or, unlabeled, "PRODUCT, SHEEN" / "MAKER CODE NAME, SHEEN" */
      if (parts.length > 1 && txt.indexOf(',') < 0) { v.kind = t; return; }
      const segs = t.split(/\s*,\s*/).filter(Boolean);
      segs.forEach((g, i) => {
        if (SHEENS.some(x => x[2].test(g)) && g.split(' ').length <= 2) { v.sheen = sheenOf(g); return; }
        if (i === 0) { if (CODE_RX.test(g) && !normTag((CODE_RX.exec(g) || [])[1])) Object.assign(v, colorBits(g.replace(/^\S+\s+(?=\S+-\d)/, ''))); else v.product = g; }
      });
      return;
    }
    if (/^(MFR|MANUFACTURER|MANUF)$/.test(k)) v.manufacturer = t;
    else if (/^(PRODUCT|PROD|STYLE|PATTERN)$/.test(k)) v.product = v.product ? v.product + ' ' + t : t;
    else if (/^COLOU?R$/.test(k)) Object.assign(v, colorBits(t));
    else if (k === 'SHEEN' || k === 'FINISH') { const sh = sheenOf(t); if (sh) v.sheen = sh; }
    else if (k === 'SIZE') v.notes = 'size ' + t;
  });
  if (v.kind && !v.product && !v.manufacturer && !v.colorName && !v.colorCode && parts.length < 2) return null;
  if (!v.sheen) { const sh = sheenOf(rest.replace(/COLOU?R:.*$/, '')); if (sh && !v.product) v.sheen = sh; }
  ['manufacturer', 'product', 'colorName', 'colorCode', 'kind'].forEach(k => { if (v[k]) v[k] = clip(v[k], 120); });
  return Object.keys(v).length ? { tag, values: v } : null;
}

/* ------------------------------------------------------------------ the documents → lines with where they came from */
function linesOf(docs){
  const out = [];
  docs.forEach(d => arr(d.pages).forEach(pg => {
    const text = s(pg.text); if (!text) return;
    const sh = d.kind === 'scope' ? { no: '' } : PS.sheetOf(text);
    let section = '', part = 0;
    text.split('\n').forEach(raw => {
      if (out.length >= LIMITS.lines) return;
      const line = raw.replace(/\s+/g, ' ').trim(); if (!line) return;
      if (PS.hasPrice(line)) return;   /* a line that names a price / allowance amount / labor is never read */
      const sm = /\bSECTION\s+(\d{2})\s?(\d{2})\s?(\d{2})\b/i.exec(line); if (sm) { section = sm[1] + ' ' + sm[2] + ' ' + sm[3]; part = 0; }
      const pm = /^PART\s+(\d)\b/i.exec(line); if (pm) part = +pm[1];
      out.push({ line: clip(line, LIMITS.lineChars), file: d.name, page: d.kind === 'scope' ? null : pg.page || null, sheet: sh.no || '', section, part, kind: d.kind });
    });
  }));
  return out;
}
const srcOf = L => ({ file: L.file, page: L.page, sheet: L.sheet, line: L.line });

/* ------------------------------------------------------------------ schedules (rows from the words of a page) */
const HEAD = { room: /\b(ROOM\s+)?FINISH\s+SCHEDULE\b/, door: /\bDOOR\s+(AND\s+FRAME\s+)?SCHEDULE\b/ };
const STOP = /\b(SCHEDULE|LEGEND|GENERAL\s+NOTES|KEYNOTES|NOTES:)\b/;
function roomCols(h){
  const t = up(h).replace(/\bCEILING\s+(HT|HEIGHT)\b|\bCLG\.?\s+(HT|HEIGHT)\b/g, 'HEIGHTCOL').split(' ');
  const map = { FLOOR: 'floor', BASE: 'base', NORTH: 'wallN', SOUTH: 'wallS', EAST: 'wallE', WEST: 'wallW', WALLS: 'wall', WALL: 'wall', CEILING: 'ceiling', CLG: 'ceiling', HEIGHTCOL: 'height', HT: 'height', HEIGHT: 'height', N: 'wallN', S: 'wallS', E: 'wallE', W: 'wallW', REMARKS: 'notes', NOTES: 'notes' };
  return t.map(x => map[x]).filter(Boolean);
}
function doorCols(h){
  const t = up(h).replace(/\bFIRE\s+RATING\b/, 'RATING').split(' ');
  const map = { TYPE: 'type', MATERIAL: 'material', MATL: 'material', FINISH: 'tag', FIN: 'tag', HARDWARE: 'hardware', HDW: 'hardware', HW: 'hardware', FRAME: 'frame', RATING: 'rating' };
  return t.map(x => map[x]).filter(Boolean);
}
function scheduleRows(lines){
  const rooms = [], doors = [];
  for (let i = 0; i < lines.length; i++) {
    const L = lines[i]; const u = up(L.line);
    const kind = HEAD.door.test(u) ? 'door' : HEAD.room.test(u) ? 'room' : '';
    if (!kind) continue;
    let cols = null;
    for (let j = i + 1; j < lines.length && j < i + 200; j++) {
      const R = lines[j]; if (R.file !== L.file || R.page !== L.page) break;
      const t = up(R.line);
      if (j > i + 1 && STOP.test(t) && !/^\d/.test(t)) break;
      if (!cols && /\b(NO\.?|ROOM|MARK)\b/.test(t) && !/^\d/.test(t)) { cols = kind === 'room' ? roomCols(t) : doorCols(t); continue; }
      const m = /^(\d{2,4}[A-Z]?)\s+(.+)$/.exec(t); if (!m) continue;
      if (kind === 'room') {
        const c = cols && cols.length ? cols : ['floor', 'base', 'wall', 'ceiling', 'height'];
        const tok = m[2].split(' ');
        let name, vals;
        if (tok.length > c.length) { name = tok.slice(0, tok.length - c.length).join(' '); vals = tok.slice(tok.length - c.length); }
        else { const k = tok.findIndex(x => normTag(x)); name = tok.slice(0, k < 0 ? 1 : k).join(' '); vals = tok.slice(k < 0 ? 1 : k); }
        const v = {}; c.forEach((col, x) => { const val = vals[x]; if (!val || val === '-' || val === '--') return; v[col] = col === 'height' ? val : normTag(val) || val; });
        rooms.push({ number: m[1], name, values: v, L: R });
      } else {
        const sz = /(\d{1,2}'\s?-?\s?\d{1,2}(?:\s?\d\/\d)?"?)\s*[X×]\s*(\d{1,2}'\s?-?\s?\d{1,2}(?:\s?\d\/\d)?"?)/.exec(m[2]);
        const rest = sz ? (m[2].slice(0, sz.index) + ' ' + m[2].slice(sz.index + sz[0].length)).trim() : m[2];
        const c = cols && cols.length ? cols : ['type', 'material', 'tag', 'hardware'];
        const tok = rest.split(' ').filter(Boolean); const vals = tok.slice(Math.max(0, tok.length - c.length));
        const v = { mark: m[1] }; if (sz) v.size = sz[1].replace(/\s/g, '') + ' x ' + sz[2].replace(/\s/g, '');
        c.forEach((col, x) => { const val = vals[x]; if (!val || val === '-') return; v[col] = col === 'tag' ? normTag(val) || val : val; });
        delete v.rating;
        doors.push({ mark: m[1], values: v, L: R });
      }
    }
  }
  return { rooms, doors };
}

/* ------------------------------------------------------------------ the reading */
function readRules(docs, model){
  const lines = linesOf(docs);
  const defs = {};   /* tag → { values: { field: { v, src } }, src: [..], conf } */
  const conflicts = {};
  const used = {};   /* tag → first use */
  const proposals = [], flags = [];
  lines.forEach(L => {
    tagsIn(L.line).forEach(t => { if (!used[t]) used[t] = L; });
    /* a spec book: only Part 2 (Products) defines a finish; a plan sheet / a scope anywhere */
    if (L.section && L.part !== 2) return;
    if (/^\d{2,4}[A-Z]?\s/.test(L.line)) return;   /* a schedule row, not a definition */
    const d = defLine(L.line); if (!d) return;
    const D = defs[d.tag] || (defs[d.tag] = { values: {}, src: [] });
    D.src.push(srcOf(L));
    if (L.section && !D.values.csi) D.values.csi = { v: L.section, src: srcOf(L) };
    Object.keys(d.values).forEach(k => {
      const nv = d.values[k], have = D.values[k];
      if (!have) { D.values[k] = { v: nv, src: srcOf(L) }; return; }
      const a = up(have.v), b = up(nv);
      if (a === b || a.indexOf(b) > -1 || b.indexOf(a) > -1) return;   /* the same, or one says more of it */
      const key = d.tag + '|' + k; const c = conflicts[key] || (conflicts[key] = { kind: 'conflict', tag: d.tag, field: k, values: [{ v: have.v, src: have.src }] });
      if (!c.values.some(x => up(x.v) === b)) c.values.push({ v: nv, src: srcOf(L) });
    });
  });
  Object.values(conflicts).forEach(c => { flags.push(c); if (defs[c.tag]) delete defs[c.tag].values[c.field]; });
  Object.keys(defs).forEach(tag => {
    const D = defs[tag]; const values = {}; Object.keys(D.values).forEach(k => { values[k] = D.values[k].v; });
    if (!Object.keys(values).length) return;
    proposals.push({ target: 'finish:' + tag, values, src: D.src.slice(0, 6), conf: 'stated' });
  });
  /* schedules → the model's rooms and doors */
  const sch = scheduleRows(lines);
  const rooms = arr(model && model.rooms), doors = arr(model && model.doors);
  const roomHit = {};
  sch.rooms.forEach(r => {
    let hit = rooms.filter(x => s(x.number) && s(x.number) === r.number);
    if (hit.length !== 1) hit = rooms.filter(x => nameKey(x.name) && nameKey(x.name) === nameKey(r.name));
    if (hit.length !== 1) { flags.push({ kind: 'unmatched-row', text: clip(r.number + ' ' + r.name, 80), src: srcOf(r.L) }); return; }
    const id = hit[0].id; if (roomHit[id]) { flags.push({ kind: 'unmatched-row', text: clip(r.number + ' ' + r.name + ' (a second row for the same room)', 100), src: srcOf(r.L) }); return; }
    roomHit[id] = 1;
    proposals.push({ target: 'room:' + id, values: Object.assign({ number: r.number }, r.values), src: [srcOf(r.L)], conf: 'stated' });
  });
  if (sch.rooms.length) rooms.filter(x => !roomHit[x.id]).forEach(x => flags.push({ kind: 'unmatched-model', target: 'room:' + x.id, text: 'Room ' + clip([x.number, x.name].filter(Boolean).join(' '), 60) + ' is not in the room finish schedule' }));
  const doorHit = {};
  sch.doors.forEach(r => {
    const hit = doors.filter(x => s(x.mark) && s(x.mark) === r.mark);
    if (hit.length !== 1) { flags.push({ kind: 'unmatched-row', text: 'Door ' + r.mark + (hit.length > 1 ? ' (more than one door in the model has this mark)' : ''), src: srcOf(r.L) }); return; }
    doorHit[hit[0].id] = 1;
    proposals.push({ target: 'door:' + hit[0].id, values: r.values, src: [srcOf(r.L)], conf: 'stated' });
  });
  if (sch.doors.length) doors.filter(x => !doorHit[x.id]).forEach(x => flags.push({ kind: 'unmatched-model', target: 'door:' + x.id, text: s(x.mark) ? 'Door ' + x.mark + ' is not in the door schedule' : 'A door with no mark in the model (give it its mark to match the door schedule)' }));
  /* general notes → a 🟡 default for walls; keynotes that name an undefined tag → a 🟡 finish with that note */
  let inNotes = '', where = '';
  lines.forEach(L => {
    const u = up(L.line);
    if (L.file + '#' + L.page !== where) { where = L.file + '#' + L.page; inNotes = ''; }
    if (/^GENERAL\s+NOTES\b/.test(u)) { inNotes = 'general'; return; } if (/^KEYNOTES\b/.test(u)) { inNotes = 'key'; return; }
    if (/SCHEDULE\b|LEGEND\b/.test(u) && !/^\d/.test(u)) { inNotes = ''; return; }
    const gm = /\bALL\b.*\bWALLS?\b.*?\b(?:RECEIVE|BE|PAINT(?:ED)?|FINISH(?:ED)?)\b.*?\b([A-Z]{1,4}-?\d{1,3}[A-Z]?)\b/.exec(u);
    if (gm && normTag(gm[1]) && !proposals.some(p => p.target === 'default:wall')) { proposals.push({ target: 'default:wall', values: { tag: normTag(gm[1]) }, src: [srcOf(L)], conf: 'derived' }); return; }
    if (inNotes === 'key') {
      tagsIn(u).forEach(t => { if (defs[t] || proposals.some(p => p.target === 'finish:' + t)) return; const note = clip(u.replace(/^\d{1,2}\.\s*/, '').replace(new RegExp('\\b' + t.replace('-', '[- ]?') + '\\b'), '').replace(/[.\s]+$/, ''), 160);
        proposals.push({ target: 'finish:' + t, values: Object.assign({ notes: 'Keynote: ' + note }, /PAINT/.test(u) ? { kind: 'PAINT' } : {}), src: [srcOf(L)], conf: 'derived' }); });
    }
  });
  /* tags used (schedules, notes) but defined nowhere */
  Object.keys(used).forEach(t => { if (!proposals.some(p => p.target === 'finish:' + t)) flags.push({ kind: 'unmatched-tag', tag: t, src: srcOf(used[t]) }); });
  return { lines, proposals, flags };
}

/* ------------------------------------------------------------------ the AI pass: only words found in the documents */
const TOOL = { name: 'finish_specs', description: 'Finish specifications (finish tags with maker, product and colour) found in construction documents.',
  input_schema: { type: 'object', properties: { finishes: { type: 'array', items: { type: 'object', properties: {
    tag: { type: 'string', description: 'The finish tag exactly as written, e.g. PT-1, CPT-2, ACT-1.' }, manufacturer: { type: 'string' }, product: { type: 'string' },
    colorName: { type: 'string' }, colorCode: { type: 'string' }, hex: { type: 'string', description: 'Only when the text states a hex colour.' }, sheen: { type: 'string' },
    quote: { type: 'string', description: 'The exact line of the document these values come from (copied word for word).' } }, required: ['tag', 'quote'] } } }, required: ['finishes'] } };
const PROMPT = 'Below are lines from construction drawings, specifications and trade scopes that mention finish tags. For each finish tag that the text DEFINES ' +
  '(a finish legend line, a specification Part 2 line, a scope line), return its manufacturer, product, colour name, colour code, sheen and hex — only values written in the text, ' +
  'each with the exact line you read them from as "quote". Never add a value that is not written there; never return prices or labor. Return nothing for a tag the text only uses.';
function aiChunks(lines){
  const keep = lines.filter(L => tagsIn(L.line).length).map(L => '[' + L.file + (L.sheet ? ' · ' + L.sheet : '') + (L.page ? ' · p' + L.page : '') + '] ' + L.line);
  const chunks = []; let cur = '';
  keep.forEach(t => { if (chunks.length >= LIMITS.chunks) return; if (cur && cur.length + t.length > LIMITS.chunkChars) { chunks.push(cur); cur = ''; } cur += (cur ? '\n' : '') + t; });
  if (cur && chunks.length < LIMITS.chunks) chunks.push(cur);
  return chunks;
}
function verifyAi(x, lines){
  const tag = normTag(x && x.tag); const q = squash(x && x.quote);
  if (!tag || q.length < 6) return null;
  const L = lines.find(l => squash(l.line).indexOf(q) > -1); if (!L) return null;   /* the quote is in a document */
  if (tagsIn(L.line).indexOf(tag) < 0 || squash(x.quote).indexOf(squash(tag)) < 0) return null;
  const v = {};
  ['manufacturer', 'product', 'colorName', 'colorCode'].forEach(k => { const t = s(x[k]); if (t && !PS.hasPrice(t) && q.indexOf(squash(t)) > -1) v[k] = clip(t.toUpperCase(), 120); });
  const sh = sheenOf(x.sheen); if (sh && sheenOf(L.line) === sh) v.sheen = sh;
  const hx = HEX_RX.exec(s(x.hex)); if (hx && L.line.toLowerCase().indexOf('#' + hx[1].toLowerCase()) > -1) v.hex = '#' + hx[1].toLowerCase();
  return Object.keys(v).length ? { tag, values: v, src: srcOf(L) } : null;
}

/** docs: [{ name, kind: 'plan' | 'spec' | 'scope', pages: [{ page, text }] }]; model: { rooms, doors, windows }; opt: { aiReady, ask } */
async function read(docs, model, opt){
  opt = opt || {};
  const r = readRules(docs, model);
  let ai = 'rules only — the AI reading is off (no AI key is set)';
  if (opt.aiReady && opt.aiReady()) {
    const chunks = aiChunks(r.lines); let kept = 0; const asked = chunks.length;
    const answers = await Promise.all(chunks.map(c => Promise.resolve().then(() => opt.ask({ tool: TOOL, content: [{ type: 'text', text: PROMPT + '\n\n' + c }], maxTokens: LIMITS.maxTokens, effort: 'low', timeoutMs: LIMITS.timeoutMs })).catch(() => null)));
    for (const res of answers) {
      arr(res && res.ok && res.out && res.out.finishes).forEach(x => {
        const v = verifyAi(x, r.lines); if (!v) return;
        const conflictFields = r.flags.filter(f => f.kind === 'conflict' && f.tag === v.tag).map(f => f.field);
        let p = r.proposals.find(y => y.target === 'finish:' + v.tag);
        if (!p) { p = { target: 'finish:' + v.tag, values: {}, src: [v.src], conf: 'derived', ai: true }; r.proposals.push(p); }
        let add = 0; Object.keys(v.values).forEach(k => { if (!p.values[k] && conflictFields.indexOf(k) < 0) { p.values[k] = v.values[k]; add++; } });
        if (add) { kept++; if (!p.src.some(y => y.line === v.src.line)) p.src.push(v.src); }
      });
    }
    ai = 'rules + AI (' + asked + ' part' + (asked === 1 ? '' : 's') + ' read; ' + kept + ' finish' + (kept === 1 ? '' : 'es') + ' filled in from words found in the documents)';
    r.flags = r.flags.filter(f => !(f.kind === 'unmatched-tag' && r.proposals.some(p => p.target === 'finish:' + f.tag)));
  }
  const order = t => (/^finish:/.test(t) ? 0 : /^room:/.test(t) ? 1 : /^door:/.test(t) ? 2 : 3);
  const proposals = r.proposals.sort((a, b) => order(a.target) - order(b.target) || a.target.localeCompare(b.target, 'en', { numeric: true })).slice(0, LIMITS.proposals);
  const readList = docs.map(d => ({ file: d.name, kind: d.kind, pages: arr(d.pages).length }));
  return { ai, read: readList, proposals, flags: r.flags.slice(0, LIMITS.flags) };
}

/** a PDF's bytes → pages (pdftext separates pages with a form feed) */
function pdfPages(buf){ const t = require('./pdftext.js').text(buf, { maxChars: 400 * 6000 }); return t ? t.split('\f').map((x, i) => ({ page: i + 1, text: x.trim() })).filter(p => p.text) : []; }
/** the job's trade scopes → one "document" per trade */
function scopeDocs(tradeScopes){ return arr(tradeScopes).filter(x => x && s(x.scope)).slice(0, 60).map(x => ({ name: 'Trade scope: ' + clip(x.trade || 'Scope', 60), kind: 'scope', pages: [{ page: null, text: s(x.scope).slice(0, 20000) }] })); }

module.exports = { read, readRules, defLine, scheduleRows, verifyAi, pdfPages, scopeDocs, normTag, LIMITS };
