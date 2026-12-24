/* ============================================================================
   GrayCo — PLANS → TRADE SCOPES, BID COVERAGE, BID-DUE ALERTS, AUTO ESTIMATE DRAFT (patch PLANSCOPE, phase 1).
   netlify/functions/_lib/planscope.js

   Owner (12/11): "losing the in-house estimator — I want a plans-to-bid assistant": plans → trade scopes → the bid site, who is
   covering each trade, alerts before the bid is due, and an estimate draft built from the sub bids. (Phase 2 later: our own takeoffs
   + material lists — internal only, approved while estimating; NOTHING here makes a material list or an internal quantity.)

   A) BUILD SCOPES FROM PLANS (build): the bid job's plan / spec files (the bid site's plan list — sp_rows plans:<job> — PDFs only)
      → the words of each page (_lib/pdftext.js; a scan only through doc-post's existing reader, ≤ LIMITS.scans files, ≤ 15 MB)
      → RULES first (no AI): the sheet number / title of each page, the sheet index, spec sections ("SECTION 09 29 00 – GYPSUM BOARD"),
        schedules (door / window / room finish / plumbing fixture / lighting fixture) with what they STATE (rows listed, a QTY column),
        the trades they name (_lib/tradeguess.js CSI divisions + sheet prefixes, the master list in /trades-core.js)
      → then ai.ask() (_lib/ai.js: no model name here — it reads its own settings) over the text in ≤ LIMITS.chunks chunks for each
        trade's inclusions, exclusions / by others, sheet & spec references and a bid checklist (what a sub's bid must cover).
      Every count carries its source and a confidence: 🔵 'stated' — read straight from a schedule / table / a stated count (and the
      number is FOUND in that text), 🟡 'derived' — added up from stated items (e.g. the sum of a QTY column), blank — not known
      (the item stays, the number does not). Never a guessed number, never a price, never labor, never a material list.
      The result is a DRAFT (sp_rows planscope:<job>, staff only — the bid site never serves this collection to a sub). Staff edit it
      and "Publish to bid site" copies each trade into the job's tradeScopes (mode 'claude'), price-scrubbed. Nothing reaches a sub
      before that click.
      ⚙ "Trades our crews do" (settings.selfPerform, default empty): those trades are STILL posted to subs (owner 12/11: to compare
      pricing / when the crews are busy) — marked "🏠 We also self-perform" for staff only (never in the scope text, never to a sub).
      ⚙ "Scope rules" (settings.rules[trade] = { include, exclude, checklist }): staff-written lines applied on top of every reading.
   B) COVERAGE (coverage): per trade — invited, viewed, bids, low / high, checklist coverage; 0 bids → red.
   C) ALERTS (alertSweep — the 10-minute bid-alerts.js run): to the Owners / admins only (by role), a 🔔 CRM notice + a staff text
      (smsalert staffDirect: quiet hours 6 PM employees / 9 PM owners → 7 AM, held, never dropped). Once per job per alert per due date:
        'subdue'  the sub bid due time passed;      'ourdue2d'  2 days before GrayCo's bid due.
      Content: ❌ no bids · ⚠ one bid · 📉 far below the others (⚙ lowPct, 25 %) or covering fewer than a 🔵 stated count · 📈 far above
      (⚙ highPct, 40 %) · 📋 scope gaps vs the checklist (the bid read's inclusions / exclusions) · 🔁 bid in before the latest addendum ·
      (+ 2-day) the estimate status and the 🟡 items to check. Never a sub, never a customer.
   D) AUTO ESTIMATE DRAFT (autoDraft): per trade the chosen bid (awarded / selected → the low bid with no scope gaps → the low bid
      flagged), self-perform trades with "🏠 Our price — takeoff needed" (no price until phase 2 or the builder fills it) and the
      choice "Use ours / Use <sub>" (staff, any time; default ours when ours has a price), missing trades "No bid — $0, needs pricing".
      Stored on the planscope row; the CRM applies the company's own markup (settings.subMult …) and "Adopt as my estimate" copies it
      into a real estimate — the auto draft never writes or overwrites an estimate a person made. 3 days before GrayCo's due it is
      refreshed and marked "Ready for review", and both owner seats get "📋 Review bid: <job> — due <date>" on their 📅 schedule
      (stable ids — one row per owner, updated in place, like the pre-bid rows of _lib/prebid.js).
   Tests: tools/tests/test_PLANSCOPE.mjs
   ========================================================================== */
'use strict';
const crypto = require('crypto');

/* ── cost controls (per build run) ── */
const LIMITS = { files: 12, fileBytes: 60 * 1048576, totalBytes: 150 * 1048576, pages: 400, pageChars: 6000, scans: 2, chunkChars: 60000, chunks: 3, maxTokens: 6000, timeoutMs: 120000 };
const KIND = 'planscope', SET_ID = 'planscope', ALERT_KEY = 'gc_planscope_alerts';
const DEFAULTS = { selfPerform: [], lowPct: 25, highPct: 40, rules: {} };

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function clip(v, n){ v = s(v).replace(/\s+/g, ' '); return v.length > n ? v.slice(0, n - 1) + '…' : v; }
function norm(v){ return low(v).replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim(); }
function nowIso(t){ return new Date(t == null ? Date.now() : t).toISOString(); }
function uid(p){ return p + '_' + crypto.randomBytes(5).toString('hex'); }
function TC(){ return require('./trades.js'); }
function TG(){ return require('./tradeguess.js'); }
function EF(){ return require('../../../estfix-core.js'); }
function E6(){ return require('../../../estfix6-core.js'); }   /* patch ESTFIX6: cited scope lines, GC only when prime */   /* patch ESTFIX5: stated quantities, templates, readability, the scope book */
function SA(){ return require('../../../scopeacc-core.js'); }   /* patch SCOPEACC: the honest % + evidence per trade */

/* ── never a price, never labor (the scope a sub sees; the draft too) ── */
const PRICE_RX = /[$€£]\s?-?\d|\b\d[\d,]*(\.\d+)?\s*(dollars|usd)\b|\b(unit\s*(price|cost)s?|prices?|pricing|costs?|budget|allowance\s*of\s*\d|markup|margin|overhead(?!\s+(?:coiling\s+|sectional\s+|rolling\s+)?doors?)|profit|o\s?&\s?p|labor\s*(rates?|hours?|costs?)|man[- ]?hours?|crew[- ]?hours?|hourly|per\s*hour|\/\s?hr\b|wages?)\b/i;
/* patch SCOPEACC: "OVERHEAD DOORS" is a door, not overhead & profit (the line used to be dropped from the scope) */
function hasPrice(t){ return PRICE_RX.test(s(t)); }
function scrub(t){ return s(t).split('\n').map(x => x.trim()).filter(x => x && !hasPrice(x)).join('\n'); }   /* a line that names a price / labor is dropped whole (never half a price) */

/* ── trades: the master list (/trades-core.js) ── */
const SCHED_TRADE = { door: 'Doors & hardware', window: 'Windows & doors', finish: 'Flooring', plumbing: 'Plumbing — new construction', lighting: 'Electrical' };
const FIX = { plumbing: 'Plumbing — new construction', roofing: 'Roofing', 'windows and doors': 'Windows & doors' };
function masterList(){ const out = []; try { TC().groups(null, 'sub').forEach(g => arr(g.trades).forEach(t => { if (t && t.en) out.push(t.en); })); } catch (e) {} return out; }
function master(name){
  const n = norm(name); if (!n) return '';
  if (FIX[n]) return FIX[n];
  try { const c = TC().canon([s(name)]); if (c.ids.length) return TC().label(c.ids[0], 'en') || s(name); } catch (e) {}
  return s(name).slice(0, 60);
}
/* two trade names for the same work: equal, one inside the other, or the same master trade */
function tmatch(a, b){
  const x = norm(a), y = norm(b); if (!x || !y) return false;
  if (x === y || x.indexOf(y) > -1 || y.indexOf(x) > -1) return true;
  try { return TC().same([s(a)], [s(b)]); } catch (e) { return false; }
}
function selfPerf(trade, set){ return arr(set && set.selfPerform).some(t => tmatch(t, trade)); }
function ruleFor(trade, set){ const R = obj(set && set.rules); const k = Object.keys(R).find(t => tmatch(t, trade)); return k ? obj(R[k]) : null; }

/* ════════════ A. rule-based reading (no AI) ════════════ */
const SHEET_RX = /\b(FP|AD|ID|EL|MP|PL|CS|CG|CU|[ASCMPEGLDIHTF])[-.]?(\d{1,3}(?:\.\d{1,2})?[A-Z]?)\b/;
const DISC = { A: 'Architectural', AD: 'Architectural', ID: 'Interiors', I: 'Interiors', S: 'Structural', C: 'Civil', CS: 'Civil', CG: 'Civil', CU: 'Civil', M: 'Mechanical', H: 'Mechanical', P: 'Plumbing', PL: 'Plumbing', MP: 'Plumbing', E: 'Electrical', EL: 'Electrical', FP: 'Fire protection', F: 'Fire protection', L: 'Landscape', G: 'General', T: 'General', D: 'Demolition' };
const TITLE_RX = /(PLAN|SCHEDULES?|ELEVATIONS?|SECTIONS?|DETAILS?|NOTES|INDEX|COVER|LEGEND|DIAGRAMS?|RISER|SITE)\b/;
function sheetOf(pageText){
  const lines = s(pageText).split('\n').map(x => x.trim()).filter(Boolean);
  let no = '', title = '';
  /* "SHEET A-501" / "SHEET NO.: A-501" first, else a short line that is only a sheet number (title blocks sit at the end) */
  for (const l of lines) { const m = /\bSHEET(?:\s*(?:NO\.?|NUMBER|#))?\s*[:.]?\s*([A-Z]{1,3}[-.]?\d{1,3}(?:\.\d{1,2})?[A-Z]?)\b/.exec(l); if (m) { no = m[1]; break; } }
  if (!no) for (const l of lines.slice().reverse()) { if (l.length <= 9) { const m = SHEET_RX.exec(l); if (m && m[0].length >= l.length - 1) { no = m[0]; break; } } }
  if (no) no = no.replace(/^([A-Z]{1,3})[.\s]?(\d)/, '$1-$2');
  for (const l of lines) { if (l.length >= 6 && l.length <= 60 && TITLE_RX.test(l) && l === l.toUpperCase() && !/^SHEET\b/.test(l)) { title = l; break; } }
  const pre = (/^([A-Z]{1,3})/.exec(no) || [])[1] || '';
  return { no, title, disc: DISC[pre] || (pre ? DISC[pre[0]] || '' : '') };
}
function sheetIndex(pageText){
  const t = s(pageText); if (!/(SHEET|DRAWING)\s+(INDEX|LIST)|INDEX\s+OF\s+DRAWINGS|LIST\s+OF\s+DRAWINGS/i.test(t)) return [];
  const out = [];
  t.split('\n').forEach(l => { const m = /^\s*([A-Z]{1,3}[-.]?\d{1,3}(?:\.\d{1,2})?[A-Z]?)\s+(.{4,80}?)\s*$/.exec(l); if (m && !/^SHEET/i.test(m[2])) out.push({ no: m[1].replace(/^([A-Z]{1,3})[.]?(\d)/, '$1-$2'), title: clip(m[2], 80) }); });
  return out.slice(0, 300);
}
function specSections(text){
  const out = [], seen = {};
  const add = (a, b, c, title, where) => { const code = a + ' ' + b + ' ' + c; if (seen[code] || +a > 49) return; seen[code] = 1; out.push({ code, div: a, title: clip(title.replace(/\s+/g, ' ').replace(/[-–—:\s]+$/, ''), 70), where }); };
  s(text).replace(/SECTION\s+(\d{2})\s?(\d{2})\s?(\d{2})\s*[-–—:]?\s*([A-Z][A-Z0-9 ,&\/'-]{3,60})/g, (m, a, b, c, t) => { add(a, b, c, t, 'section'); return m; });
  s(text).split('\n').forEach(l => { const m = /^\s*(\d{2})\s(\d{2})\s(\d{2})\s+[-–—]?\s*([A-Z][A-Za-z ,&\/'-]{3,60})\s*$/.exec(l); if (m) add(m[1], m[2], m[3], m[4], 'toc'); });
  return out.slice(0, 200);
}
const SCHED_HEAD = [['door', /\bDOOR\s+(AND\s+FRAME\s+)?SCHEDULE\b/i], ['window', /\bWINDOW\s+SCHEDULE\b/i], ['finish', /\b(ROOM\s+)?FINISH\s+SCHEDULE\b/i],
  ['plumbing', /\bPLUMBING\s+FIXTURE\s+SCHEDULE\b/i], ['lighting', /\bLIGHT(ING)?\s+FIXTURE\s+SCHEDULE\b/i]];
const ROW_RX = { door: /^\s*(\d{2,4}[A-Z]?(?:\.\d)?)\s+\S/, window: /^\s*([A-Z]{1,2}-?\d{0,3}|\d{1,3}[A-Z]?)\s+\S/, finish: /^\s*(\d{2,4}[A-Z]?)\s+[A-Z]/, plumbing: /^\s*([A-Z]{1,3}-?\d{1,2}[A-Z]?)\s+\S/, lighting: /^\s*([A-Z]{1,3}-?\d{0,2}[A-Z]?)\s+\S/ };
const ITEM = { door: ['Doors', 'door marks listed'], window: ['Windows', 'window marks listed'], finish: ['Rooms with finishes', 'rooms listed'], plumbing: ['Plumbing fixture types', 'fixture types listed'], lighting: ['Light fixture types', 'fixture types listed'] };
/* one page → its schedules: what they state (rows listed; a QTY column's numbers → each 🔵, their sum 🟡) */
function schedules(pageText, sheet){
  const lines = s(pageText).split('\n'), out = [];
  for (let i = 0; i < lines.length; i++) {
    const hit = SCHED_HEAD.find(h => h[1].test(lines[i])); if (!hit) continue;
    const kind = hit[0], rows = [], rx = ROW_RX[kind];
    let qtyCol = false, j = i + 1;
    for (; j < lines.length && j < i + 160; j++) {
      const l = lines[j]; if (SCHED_HEAD.some(h => h[1].test(l)) || /^\s*(GENERAL\s+NOTES|NOTES:|KEYNOTES)/i.test(l)) break;
      if (/\b(MARK|NO\.|ROOM|TYPE|TAG)\b/.test(l) && /\b(QTY|QUANTITY|COUNT)\b/i.test(l)) { qtyCol = true; continue; }
      if (/\b(MARK|NO\.|ROOM\s+NAME|TAG|TYPE)\b/.test(l) && !rx.test(l)) continue;
      if (!l.trim()) { if (rows.length) break; continue; }
      if (rx.test(l) && !/SCHEDULE/i.test(l)) rows.push(l.trim());
    }
    if (!rows.length) continue;
    const ref = (sheet && sheet.no ? sheet.no + ' ' : '') + kind.replace('plumbing', 'plumbing fixture').replace('lighting', 'lighting fixture').replace('finish', 'room finish') + ' schedule';
    const sc = { kind, ref, rows: rows.slice(0, 400), trade: SCHED_TRADE[kind], counts: [] };
    sc.counts.push({ trade: sc.trade, item: ITEM[kind][0], qty: rows.length, unit: ITEM[kind][1], source: ref, conf: 'stated', quote: rows.length + ' rows in the ' + ref });
    if (kind === 'finish') {
      /* rooms with finishes: the finish words each row names (floor / base / wall / ceiling) → the trades that carry them */
      const words = rows.join(' ').toUpperCase(), also = [];
      if (/\b(CPT|CARPET|LVT|LVP|VCT|TILE|SEALED|POLISHED|RUBBER|EPOXY)\b/.test(words)) also.push('Flooring');
      if (/\b(PT|PAINT|EPX)\b/.test(words)) also.push('Paint');
      if (/\b(ACT|ACOUSTIC|GYP\s*CLG|GWB\s*CLG)\b/.test(words)) also.push('Acoustic ceilings');
      if (/\b(CT|PORC|CERAMIC|QT)\b/.test(words)) also.push('Tile');
      sc.alsoTrades = also;
      also.filter(t => t !== 'Flooring').forEach(t => sc.counts.push({ trade: t, item: 'Rooms with finishes', qty: rows.length, unit: 'rooms listed', source: ref, conf: 'stated', quote: rows.length + ' rows in the ' + ref }));
    }
    if (qtyCol) {
      let sum = 0, n = 0;
      rows.forEach(r => { const m = /(\d{1,4})\s*$/.exec(r); if (m) { sum += +m[1]; n++; } });
      if (n === rows.length && sum > 0) sc.counts.push({ trade: sc.trade, item: kind === 'plumbing' ? 'Plumbing fixtures (total)' : kind === 'lighting' ? 'Light fixtures (total)' : ITEM[kind][0] + ' (total)', qty: sum, unit: 'each', source: ref, conf: 'derived', quote: 'sum of the QTY column (' + n + ' rows)' });
    }
    out.push(sc); i = j - 1;
  }
  return out;
}
/* patch ESTFIX6: a section title names ONE kind of work — "CONCRETE UNIT MASONRY" is masonry (not concrete), "TILE CARPETING" / "CARPET
   TILE" is carpet, "RESILIENT TILE FLOORING" is flooring (not tile) */
function specWords(t){ return s(t).replace(/CONCRETE\s+(UNIT\s+)?MASONRY/ig, 'MASONRY').replace(/TILE\s+CARPET(ING)?|CARPET\s+TILE/ig, 'CARPET').replace(/(VINYL|RESILIENT|RUBBER|VINYL\s+COMPOSITION|LUXURY\s+VINYL)\s+TILE(\s+FLOORING)?/ig, 'RESILIENT FLOORING').replace(/CONCRETE\s+FLOOR\s+(SEALER|FINISH(ES)?)/ig, 'FLOOR FINISH').replace(/ASPHALT\s+(SHINGLES?|ROOF(ING)?)/ig, 'ROOF SHINGLES').replace(/ACOUSTICAL?\s+CEILING\s+TILES?/ig, 'ACOUSTICAL CEILING'); }   /* patch SCOPEACC: "ASPHALT SHINGLES" is roofing, not paving */
/* patch SCOPEACC: a spec SECTION NUMBER belongs to one trade (MasterFormat level 2) — "09 65 13 RESILIENT BASE" is flooring, "23 05 93
   TESTING ADJUSTING AND BALANCING" is HVAC, "26 51 00 INTERIOR LIGHTING" is electrical; '' = a section that is no bid trade of its own
   (07 92 joint sealants, 05 50 metal fabrications, Division 01) → no trade, not even a weak one. null = not known → the division's guess. */
const SPEC2 = { '06 1': 'Framing', '06 2': 'Cabinets', '06 4': 'Cabinets', '07 1': '', '07 2': 'Insulation', '07 3': 'Roofing', '07 4': 'Siding', '07 41': 'Roofing', '07 5': 'Roofing', '07 6': 'Roofing', '07 7': 'Roofing', '07 8': '', '07 9': '',
  '08 1': 'Windows & doors', '08 3': 'Windows & doors', '08 4': 'Windows & doors', '08 5': 'Windows & doors', '08 6': 'Windows & doors', '08 7': 'Windows & doors', '08 8': 'Windows & doors', '08 9': '',
  '09 2': 'Drywall', '09 3': 'Tile', '09 5': 'Acoustic ceilings', '09 6': 'Flooring', '09 7': 'Paint', '09 8': 'Acoustic ceilings', '09 9': 'Paint', '12 3': 'Cabinets', '13 34': 'Metal buildings (pre-engineered)',
  '32 1': 'Paving & asphalt', '32 3': '', '32 8': 'Landscaping', '32 9': 'Landscaping', '01': '', '05': '', '10': '', '11': '', '14': '' };
const ONE_TRADE = { '03': 'Concrete', '04': 'Masonry (CMU / brick)', '21': 'Fire protection', '22': 'Plumbing', '23': 'HVAC', '26': 'Electrical', '27': 'Electrical', '28': 'Electrical', '31': 'Sitework & earthwork', '33': 'Sitework & earthwork' };
function specTrade(code){
  const m = /^(\d{2}) (\d)(\d)/.exec(s(code)); if (!m) return null;
  const k4 = m[1] + ' ' + m[2] + m[3], k3 = m[1] + ' ' + m[2];
  if (k4 in SPEC2) return SPEC2[k4]; if (k3 in SPEC2) return SPEC2[k3]; if (m[1] in SPEC2) return SPEC2[m[1]];
  return ONE_TRADE[m[1]] || null;
}
/* files [{ name, pages: [text] }] → what the rules read */
/* patch ESTFIX6 (owner 12/14, accuracy): a trade is CALLED FOR only by strong evidence — a schedule, a spec section whose own title
   names it, a quantity printed on the plans, a stated wall system / template, a sheet whose TITLE names the work. A sheet-number prefix
   alone (S-1 → Concrete) or a CSI division with no matching section title is weak → a ⚠ question ("is it in our scope?"), not a line. */
function ruleRead(files, opt){
  opt = opt || {};
  const sheets = [], index = [], sections = [], scheds = [], tradeRefs = {}, strong = {}, kinds = {}, incl = {};
  /* patch SCOPEACC: the evidence behind each trade — { kind, quote, sheet, file, page, ocr } — for the % and the jump-to-page; a scanned
     file's OCR words are cleaned first (B0ARD → BOARD) */
  const ev = {};
  files = arr(files).map(f => f && f.ocr ? Object.assign({}, f, { pages: arr(f.pages).map(pg => SA().ocrClean(pg)) }) : f);
  /* kind: 'prefix' | 'division' (weak) · 'title' | 'spec' | 'schedule' | 'callout' | 'scope' | 'stated' | 'template' (strong); inc = a cited inclusion line */
  const addT = (tr, ref, weak, kind, inc, at0) => { tr = master(tr); if (!tr) return; const k0 = Object.keys(tradeRefs).find(x => tmatch(x, tr)); if (k0) tr = k0;
    const l = tradeRefs[tr] || (tradeRefs[tr] = []); if (ref && l.indexOf(ref) < 0 && l.length < 20) l.push(ref); if (!weak) strong[tr] = true;
    (kinds[tr] || (kinds[tr] = {}))[kind || (weak ? 'prefix' : 'title')] = 1;
    if (inc && s(inc.text)) { const L = incl[tr] || (incl[tr] = []); if (L.length < 25 && !L.some(x => squash(x.text) === squash(inc.text))) L.push(Object.assign({ text: clip(inc.text, 240), ref: clip(inc.ref, 80) }, kind === 'callout' || kind === 'scope' ? { quote: true } : {})); }
    const at = at0; if (at) { const E = ev[tr] || (ev[tr] = []), q = clip(scrub(at.quote || (inc && inc.text) || ref), 160);
      if (q && E.length < 12 && !E.some(x => x.kind === (kind || 'prefix') && x.quote === q)) E.push({ kind: kind || (weak ? 'prefix' : 'title'), quote: q, sheet: clip(at.sheet, 40), file: clip(at.file, 120), page: at.page || 0, ocr: !!at.ocr }); } };
  arr(files).forEach(f => {
    arr(f.pages).forEach((pg, i) => {
      const sh = sheetOf(pg); sh.file = f.name; sh.page = i + 1;
      if (sh.no || sh.title) sheets.push(sh);
      const here = q => ({ quote: q, sheet: sh.no, file: f.name, page: i + 1, ocr: !!f.ocr });
      sheetIndex(pg).forEach(x => index.push(x));
      schedules(pg, sh).forEach(sc => { scheds.push(sc); addT(sc.trade, sc.ref, false, 'schedule', { text: 'Per the ' + sc.ref, ref: sc.ref }, here(sc.ref)); arr(sc.alsoTrades).forEach(t => addT(t, sc.ref, false, 'schedule', { text: 'Finishes per the ' + sc.ref, ref: sc.ref }, here(sc.ref))); });
      /* patch ESTFIX6: explicit callouts and a SCOPE OF WORK block name the work in words — strong, each line cited to its sheet / page */
      const pref = sh.no || (f.name + ' p' + (i + 1));
      try { const E = E6(), sow = E.scopeOfWork(pg);
        /* patch SCOPEACC: a scope-of-work line names ONE kind of work — its lead trade ("PAINT ALL WALLS AND DOOR FRAMES" is paint, not doors;
           "CARPET TILE" is carpet) — plus the explicit callouts in it */
        sow.forEach(line => { if (E.negated(line) || E.notOurs(line) || hasPrice(line)) return; const ts = TG().tradesIn(specWords(line)).slice(0, 1).concat(E.callouts(line)); ts.forEach(t => addT(t, pref + ' scope of work', false, 'scope', { text: line, ref: pref + ' scope of work' }, here(line))); });
        s(pg).split('\n').forEach(line => { const L = line.replace(/\s+/g, ' ').trim(); if (L.length < 6 || sow.indexOf(L) > -1 || E.notOurs(L)) return; E.callouts(L).forEach(t => addT(t, pref, false, 'callout', { text: L, ref: pref }, here(L))); });
      } catch (e) {}
      if (sh.no) { try { TG().sheetTrades(sh.no).forEach(t => { const titled = TG().tradesIn(sh.title).some(x => tmatch(x, t)); addT(t, sh.no + (sh.title ? ' ' + clip(sh.title, 40) : ''), !titled, titled ? 'title' : 'prefix', titled ? { text: 'Per ' + sh.no + ' ' + clip(sh.title, 60).toLowerCase(), ref: sh.no } : null, here(sh.no + (sh.title ? ' ' + sh.title : ''))); }); } catch (e) {} }   /* patch ESTFIX6: the prefix alone is weak */
    });
    specSections(arr(f.pages).join('\n')).forEach(sec => { sections.push(Object.assign({ file: f.name }, sec)); let tl = []; try { tl = TG().tradesIn(specWords(sec.title)); } catch (e) { tl = []; }
      /* patch SCOPEACC: the page the section sits on (jump to it); the section NUMBER names its trade when the title's words do not */
      const pi = arr(f.pages).findIndex(pg => s(pg).indexOf(sec.code) > -1 || s(pg).replace(/\s+/g, ' ').indexOf(sec.code) > -1), at = { quote: sec.code + ' ' + sec.title, sheet: '', file: f.name, page: pi + 1 || 1, ocr: !!f.ocr };
      const st = specTrade(sec.code);
      if (st === '' && !tl.length) return;
      const num = !tl.length && st ? [st] : [];
      (tl.length ? tl : num.length ? num : arr(TG().CSI[sec.div]).slice(0, 1)).forEach(t => addT(t, sec.code + ' ' + sec.title, !tl.length && !num.length, tl.length ? 'spec' : num.length ? 'specnum' : 'division', tl.length || num.length ? { text: 'Per spec section ' + sec.code + ' ' + sec.title, ref: sec.code } : null, at)); });   /* patch ESTFIX6: a division guess is weak */   /* the section's own title first ("GYPSUM BOARD" → Drywall), else the division's first trade — never the whole division */
  });
  const counts = []; scheds.forEach(sc => sc.counts.forEach(c => counts.push(c)));
  /* patch ESTFIX5: quantities PRINTED on the plans (building SF, parking SF / acres, "100 SF EIFS") — 🔵 stated, the sheet the source;
     C-sheets → Site / civil; the templates the plans call for (site / civil, metal building, CMU, EIFS, the GC block) name their trades */
  const pages = []; arr(files).forEach(f => arr(f.pages).forEach((pg, i) => { const sh = sheets.find(x => x.file === f.name && x.page === i + 1); pages.push({ sheet: (sh && sh.no) || (f.name + ' p' + (i + 1)), text: s(pg) }); }));
  let stated = [], templates = [];
  const atSheet = (ref, quote) => { const no = s(ref).split(' ')[0], sh = sheets.find(x => x.no && x.no === no) || null, pg = sh ? null : pages.findIndex(p => p.sheet === s(ref));
    if (sh) return { quote, sheet: sh.no, file: sh.file, page: sh.page, ocr: !!(arr(files).find(f => f.name === sh.file) || {}).ocr };
    const m = /^(.*) p(\d+)$/.exec(s(ref)); return m ? { quote, sheet: '', file: m[1], page: +m[2], ocr: !!(arr(files).find(f => f.name === m[1]) || {}).ocr } : pg > -1 ? { quote, sheet: '', file: arr(files)[0] && arr(files)[0].name, page: pg + 1 } : null; };   /* patch SCOPEACC */
  try {
    const E = EF(); stated = E.statedQuantities(pages);
    const TR = { gc: '', site: 'Sitework & earthwork', paving: 'Paving & asphalt', metal: 'Metal buildings (pre-engineered)', masonry: 'Masonry (CMU / brick)', eifs: 'EIFS & stucco' };
    stated.forEach(q => { const sc = q.scope && E.SCOPE[q.scope]; const tr = q.kind === 'parking' ? TR.paving : q.kind === 'building' ? (q.scope === 'metal-kit' ? TR.metal : '') : sc ? sc.master : '';
      if (tr) { addT(tr, q.ref, false, 'stated', { text: q.item.replace(/ \((stated on the plans|noted quantity)\)$/, '') + ': ' + q.qty + ' ' + q.unit + ' — stated', ref: q.ref }, atSheet(q.ref, q.quote || q.item)); counts.push({ trade: master(tr), item: q.item.replace(/ \((stated on the plans|noted quantity)\)$/, ''), qty: q.qty, unit: q.unit, source: q.ref, conf: 'stated', quote: q.quote }); } });
    templates = E.templatesFor({ text: pages.map(p => p.text).join('\n'), sheets: sheets.map(x => ({ number: x.no, disc: /^C/.test(x.no) ? 'C' : '', title: x.title })), stated, role: opt.role });   /* patch ESTFIX6: GC only when prime */
    /* patch ESTFIX6: a template line cites the sheet whose words call for it */
    const W1 = { metal: 'metal', masonry: 'cmu', eifs: 'eifs' };
    templates.forEach(k => { if (!TR[k]) return; let ref = '';
      if (W1[k]) { const pg = pages.find(p => E.wallSystems(p.text)[W1[k]]); ref = pg ? pg.sheet : ''; }
      else if (k === 'site') { const c = sheets.find(x => /^C/.test(x.no)); const pk = stated.find(q => q.kind === 'parking'); ref = c ? c.no + (c.title ? ' ' + clip(c.title, 40) : '') : pk ? pk.ref : ''; }
      addT(TR[k], ref || 'plans (' + E.TEMPLATE_NAME[k] + ')', !ref, ref ? 'template' : 'prefix', ref ? { text: E.TEMPLATE_NAME[k] + ' — called for on ' + ref, ref } : null, ref ? atSheet(ref, E.TEMPLATE_NAME[k] + ' — called for on ' + ref) : null); });
  } catch (e) { stated = []; templates = []; }
  /* patch ESTFIX6: the wall system the set states rules out stud + drywall unless the documents name gypsum / studs (the blind test's
     metal building + CMU wash building got a drywall line from a "09" division and a slab line from an S-sheet prefix) */
  let walls = {}, gyp = true; try { const all = pages.map(p => p.text).join('\n'); walls = EF().wallSystems(all); gyp = E6().statesGyp(all); } catch (e) { walls = {}; }
  const questions = [];
  /* patch ESTFIX6: work the documents give to others ("CONCRETE SLAB AND FOUNDATIONS BY OTHERS") outweighs a sheet title / template */
  /* patch SCOPEACC: + "existing … to remain" / "no … work" lines (E6 notOurs); the callouts are read from the line with the giving-away words
     taken out; the line is kept as the trade's 🚫 evidence (the review shows it) */
  const negT = {}; pages.forEach((p, pi) => s(p.text).split('\n').forEach(l => { if (!E6().notOurs(l)) return; const bare = l.replace(E6().NEG_RX, ' ').replace(E6().REMAIN_RX, ' ').replace(/\b(existing|\(e\)|to\s+remain)\b/ig, ' ');
    TG().tradesIn(l).concat(arr(E6().CALLOUTS).filter(c => c[1].test(bare)).map(c => c[0])).forEach(t => { const m = master(t); negT[m] = negT[m] || { line: clip(l.trim(), 100), ref: p.sheet, at: atSheet(p.sheet, l.trim()) }; }); }));
  const negQ = {};
  Object.keys(tradeRefs).forEach(t => { const nk = Object.keys(negT).find(x => tmatch(x, t)); if (!nk) return;
    const K = obj(kinds[t]); if (K.spec || K.specnum || K.schedule || K.callout || K.scope || K.stated) return;
    negQ[t] = negT[nk]; const at = negT[nk].at; (ev[t] = ev[t] || []).unshift({ kind: 'neg', quote: clip(negT[nk].line, 160), sheet: clip(negT[nk].ref, 40), file: clip(at && at.file, 120), page: (at && at.page) || 0, ocr: !!(at && at.ocr) });
    if (!strong[t]) return;
    delete strong[t]; questions.push({ trade: t, neg: true, text: t + ': ' + negT[nk].ref + ' says “' + negT[nk].line + '” — not taken as our scope. Confirm.' }); });
  Object.keys(tradeRefs).forEach(t => { if (questions.some(q => q.trade === t)) return;
    if (walls.notStud && !gyp && /drywall|framing/i.test(t) && !arr(scheds).some(sc => tmatch(sc.trade, t))) { delete strong[t]; questions.push({ trade: t, text: t + ': the plans state ' + (walls.metal ? 'a metal building' : 'CMU') + (walls.metal && walls.cmu ? ' + CMU' : '') + ' and never call for gypsum board / studs — is any ' + low(t) + ' in our scope?' }); return; }
    if (!strong[t]) questions.push({ trade: t, text: t + ': only ' + tradeRefs[t].slice(0, 3).join(', ') + ' points to it (a sheet number / spec division, no words calling for the work) — is it in our scope?' });
  });
  return { sheets: sheets.slice(0, 600), index: index.slice(0, 300), sections: sections.slice(0, 200), schedules: scheds.map(x => ({ kind: x.kind, ref: x.ref, trade: x.trade, rows: x.rows.length })), counts, tradeRefs, stated, templates, strong, questions, walls, gyp, kinds, inclusions: incl, evidence: ev, negs: negQ };
}

/* ════════════ A. the AI part ════════════ */
const TOOL = { name: 'plan_scopes', description: 'Per-trade draft bid scopes read from construction plans and specifications.',
  input_schema: { type: 'object', properties: { trades: { type: 'array', items: { type: 'object', properties: {
    trade: { type: 'string', description: 'The trade, exactly one name from the master list given.' },
    inclusions: { type: 'array', items: { type: 'object', properties: { text: { type: 'string' }, ref: { type: 'string', description: 'sheet number / spec section it comes from, e.g. "A-501 door schedule" or "09 29 00"' } }, required: ['text'] } },
    exclusions: { type: 'array', items: { type: 'object', properties: { text: { type: 'string' }, ref: { type: 'string' } }, required: ['text'] }, description: 'Work the documents say is by others / not in contract / by owner (NIC, OFCI) — only what the documents say.' },
    refs: { type: 'array', items: { type: 'object', properties: { ref: { type: 'string' }, what: { type: 'string' } }, required: ['ref'] } },
    counts: { type: 'array', items: { type: 'object', properties: { item: { type: 'string' }, qty: { type: ['number', 'null'] }, unit: { type: 'string' }, source: { type: 'string', description: 'sheet / schedule / spec where the number is written' }, basis: { type: 'string', enum: ['stated', 'derived', 'unknown'] }, quote: { type: 'string', description: 'the exact words from the document that state the number' } }, required: ['item', 'basis'] } },
    checklist: { type: 'array', items: { type: 'string' }, description: 'What a sub\'s bid for this trade must cover / state to be complete.' },
    specMaterials: require('./specmats.js').AI_SCHEMA }, required: ['trade'] } } }, required: ['trades'] } };   /* patch SPECMATS: the specified materials, same call */
const PROMPT = 'You are helping a general contractor turn plans and specifications into bid scopes for subcontractors. Read the document text below ' +
  '(pages are marked [file · page · sheet]) and call plan_scopes with one entry per trade that has work in these documents.\n' +
  'RULES — follow every one:\n' +
  '1. trade: pick ONLY from this master list: {LIST}\n' +
  '2. inclusions / exclusions: short lines in the documents\' own words, each with the sheet number or spec section it comes from (ref). Exclusions only when the documents say "by others", "NIC", "by owner", "not in contract" or similar — never invent "typical" exclusions.\n' +
  '3. counts: ONLY numbers written in the documents (a schedule, a table, a note that states a quantity). basis "stated" with the exact quote that states it; "derived" only when you added up stated numbers (say so in quote); otherwise basis "unknown" and qty null. NEVER estimate, scale or guess a quantity. No material lists, no takeoff.\n' +
  '4. NEVER write a price, a cost, a dollar amount, labor hours, labor rates or crew sizes.\n' +
  '5. checklist: what that trade\'s bid must cover or state (items, schedule references, alternates, submittals, testing, warranty) — from the documents.\n' +
  '6. If the documents do not mention something, leave it out.\n' + require('./specmats.js').AI_RULE;   /* patch SPECMATS */
function chunksOf(files, sheetsBy){
  const parts = [];
  arr(files).forEach(f => arr(f.pages).forEach((pg, i) => { const sh = sheetsBy[f.name + '#' + (i + 1)]; const t = s(pg).slice(0, LIMITS.pageChars); if (t) parts.push('[' + f.name + ' · p' + (i + 1) + (sh && sh.no ? ' · ' + sh.no + (sh.title ? ' ' + sh.title : '') : '') + ']\n' + t); }));
  const chunks = []; let cur = '';
  for (const p of parts) { if (cur && cur.length + p.length > LIMITS.chunkChars) { chunks.push(cur); cur = ''; if (chunks.length >= LIMITS.chunks) break; } cur += (cur ? '\n\n' : '') + p.slice(0, LIMITS.chunkChars); }
  if (cur && chunks.length < LIMITS.chunks) chunks.push(cur);
  const used = chunks.reduce((n, c) => n + c.length, 0), all = parts.reduce((n, c) => n + c.length, 0);
  return { chunks, capped: used < all - 10, chars: used };
}
/* a count from the AI: kept 🔵 only when its quote is in the text and holds the number; 🟡 when it says it added up stated numbers; else no number */
function squash(t){ return low(t).replace(/[^a-z0-9]+/g, ' ').trim(); }
function verifyCount(c, corpus){
  const qty = typeof c.qty === 'number' && isFinite(c.qty) && c.qty > 0 && c.qty < 100000 ? Math.round(c.qty * 100) / 100 : null;
  const q = squash(c.quote), inText = q.length >= 4 && corpus.indexOf(q) > -1, numIn = qty != null && new RegExp('(^|\\D)' + String(qty).replace('.', '\\.') + '(\\D|$)').test(s(c.quote));
  const base = { item: clip(c.item, 120), unit: clip(c.unit, 30), source: clip(c.source, 120) };
  if (qty != null && c.basis === 'stated' && inText && numIn) return Object.assign(base, { qty, conf: 'stated', quote: clip(c.quote, 200) });
  if (qty != null && c.basis === 'derived' && s(c.quote)) return Object.assign(base, { qty, conf: 'derived', quote: clip(c.quote, 200) });
  return Object.assign(base, { qty: null, conf: '', quote: '' });
}
const BASE_CHECK = ['States every exclusion in writing', 'Covers all inclusions listed in this scope', 'Acknowledges every addendum issued'];
const TRADE_CHECK = { drywall: ['Level of finish stated', 'Fire-rated assemblies per the drawings'], paint: ['Number of coats / system per the finish schedule'], flooring: ['Floor prep / leveling stated', 'Base included as scheduled'],
  'doors and hardware': ['Frames, doors and hardware per the door schedule'], electrical: ['Fixtures per the lighting fixture schedule', 'Permit and inspections'], 'plumbing new construction': ['Fixtures per the plumbing fixture schedule', 'Permit and inspections'],
  hvac: ['Equipment per the mechanical schedule', 'Test and balance stated'], 'acoustic ceilings': ['Grid and tile per the reflected ceiling plan'],
  /* patch ESTFIX5: the templates the blind test missed */
  sitework: ['Clearing, grading and erosion control per the civil sheets', 'Site utilities (storm / water / sewer) per the civil sheets', 'Testing / compaction stated'],
  paving: ['Paving area / section per the civil sheets (stated SF / acres)', 'Curb, striping and signage stated'],
  'metal buildings': ['Building kit per the stated size (building SF)', 'Wall / roof insulation stated', 'Erection, anchor bolts and sealed drawings stated'],
  masonry: ['CMU walls per the plans (size, reinforcing, grout)', 'Lintels and control joints stated'],
  eifs: ['EIFS patch / repair area per the plans (stated SF)', 'Color / texture match and sealant joints stated'] };
function checklistFor(trade, counts){
  const k = norm(trade), extra = Object.keys(TRADE_CHECK).filter(x => k === x || k.indexOf(x) > -1).map(x => TRADE_CHECK[x]).reduce((a, b) => a.concat(b), []);
  const fromCounts = arr(counts).filter(c => c.qty != null && c.conf === 'stated').map(c => 'Covers all ' + c.qty + ' ' + low(c.item) + ' (' + c.source + ')');
  return BASE_CHECK.concat(extra, fromCounts);
}
function uniqBy(l, f){ const seen = {}; return arr(l).filter(x => { const k = f(x); if (!k || seen[k]) return false; seen[k] = 1; return true; }); }
function cleanLine(x){ const t = scrub(typeof x === 'string' ? x : s(x && x.text)).replace(/\n/g, ' '); return t ? { text: clip(t, 300), ref: clip(scrub(x && x.ref), 80) } : null; }
/* the rules + the AI answers + the job's trades + ⚙ settings → the draft trades */
function mergeDrafts(rule, ai, jobTrades, set, corpus){
  const by = {}, order = [];
  const get = tr => { const m = master(tr); if (!m) return null; let k = Object.keys(by).find(x => tmatch(x, m)); if (!k) { k = m; by[k] = { trade: m, inclusions: [], exclusions: [], refs: [], counts: [], checklist: [], src: [] }; order.push(k); } return by[k]; };
  arr(jobTrades).forEach(t => { const d = get(t); if (d) d.src.push('job'); });
  const strong = obj(rule && rule.strong), hasStrong = !!(rule && rule.strong);   /* patch ESTFIX6 */
  Object.keys(obj(rule && rule.tradeRefs)).forEach(t => { const d = get(t); if (!d) return; d.src.push(hasStrong && !strong[master(t)] && !strong[t] ? 'weak' : 'plans'); rule.tradeRefs[t].forEach(r => d.refs.push({ ref: r, what: 'named on the plans / specs' })); });
  Object.keys(obj(rule && rule.inclusions)).forEach(t => { if (hasStrong && !strong[t]) return; const d = get(t); if (d) rule.inclusions[t].forEach(x => d.inclusions.push(Object.assign({ text: x.text, ref: x.ref, by: 'rules' }, x.quote ? { quote: true } : {}))); });   /* patch ESTFIX6: cited rule lines */
  arr(rule && rule.counts).forEach(c => { const d = get(c.trade); if (d) d.counts.push({ item: c.item, qty: c.qty, unit: c.unit, source: c.source, conf: c.conf, quote: c.quote, by: 'rules' }); });
  arr(ai).forEach(t => {
    const d = get(t && t.trade); if (!d) return; d.src.push('ai');
    arr(t.inclusions).forEach(x => { const l = cleanLine(x); if (l && !E6().negated(l.text)) d.inclusions.push(Object.assign(l, { by: 'ai' })); });   /* patch ESTFIX6: "by others" is never an inclusion */
    arr(t.exclusions).forEach(x => { const l = cleanLine(x); if (l) d.exclusions.push(Object.assign(l, { by: 'ai' })); });
    arr(t.refs).forEach(x => { const r = clip(scrub(x && x.ref), 80); if (r) d.refs.push({ ref: r, what: clip(scrub(x.what), 120) }); });
    arr(t.counts).forEach(c => { if (!c || !s(c.item) || hasPrice(c.item)) return; const v = verifyCount(c, corpus || ''); if (!d.counts.some(y => y.by === 'rules' && tmatch(y.item, v.item) && y.qty != null)) d.counts.push(Object.assign(v, { by: 'ai' })); });
    arr(t.checklist).forEach(x => { const l = scrub(x).replace(/\n/g, ' '); if (l) d.checklist.push(clip(l, 200)); });
  });
  return order.map(k => {
    const d = by[k], R = ruleFor(d.trade, set);
    const out = { id: 'psd_' + crypto.createHash('sha1').update(norm(d.trade)).digest('hex').slice(0, 10), trade: d.trade, mode: 'claude', status: 'draft', selfPerform: selfPerf(d.trade, set),
      inclusions: uniqBy(d.inclusions, x => squash(x.text)).slice(0, 40), exclusions: uniqBy(d.exclusions, x => squash(x.text)).slice(0, 30), refs: uniqBy(d.refs, x => low(x.ref)).slice(0, 30),
      counts: uniqBy(d.counts, x => squash(x.item) + '|' + x.source).slice(0, 40), checklist: [], from: uniqBy(d.src, x => x) };
    out.checklist = uniqBy(checklistFor(d.trade, out.counts).concat(d.checklist).map(x => ({ text: x })), x => squash(x.text)).slice(0, 30);
    /* patch ESTFIX6: called for = the job's own trade list, strong plan evidence, a stated count, or AI inclusions that cite a sheet. Anything
       else is a ⚠ QUESTION (kept on the review, unticked — never published, never a scope line until staff say so). Each draft ✅ / ⚠. */
    const q = arr(rule && rule.questions).find(x => tmatch(x.trade, d.trade));
    const citedInc = out.inclusions.filter(x => s(x.ref)).length, statedCt = out.counts.filter(c => c.qty != null && c.conf === 'stated').length;
    const called = d.src.indexOf('job') > -1 || d.src.indexOf('plans') > -1 || statedCt > 0 || citedInc > 0;
    if (hasStrong && (!called || (q && /never call for gypsum/.test(q.text) && d.src.indexOf('job') < 0 && !statedCt))) { out.question = true; out.skip = true; out.why = q ? q.text.replace(/^[^:]+:\s*/, '') : 'not called for clearly by the documents — is it in our scope?'; }
    out.mark = !out.question && (citedInc || statedCt) && out.inclusions.every(x => s(x.ref)) ? '✅' : '⚠';
    /* patch SCOPEACC: the honest % — the evidence tier's hit rate on the labelled benchmark (scopeacc-core.js TIERS) — and WHY */
    try { const A = SA(), rk = Object.keys(obj(rule && rule.kinds)).filter(x => tmatch(x, d.trade)), K = {}, E = [];
      rk.forEach(x => { Object.assign(K, obj(rule.kinds[x])); arr(obj(rule && rule.evidence)[x]).forEach(e => E.push(e)); });
      const negd = Object.keys(obj(rule && rule.negs)).some(x => tmatch(x, d.trade)), sE = E.filter(e => e.kind !== 'neg' && e.kind !== 'prefix' && e.kind !== 'division');
      if (d.src.indexOf('ai') > -1 && !sE.length && citedInc) K.ai = 1;
      const pagesN = new Set(sE.map(e => e.file + '#' + e.page)).size;
      const r = A.rate({ kinds: K, neg: negd && !!out.question, ocr: sE.length > 0 && sE.every(e => e.ocr), pages: pagesN, job: d.src.indexOf('job') > -1, question: !!out.question });
      out.conf = r.pct; out.tier = r.tier; out.confLabel = r.label; out.confRule = r.rule; out.confBasis = r.basis;
      out.evidence = E.filter(e => s(e.quote)).sort((a, b) => (a.kind === 'neg' ? -1 : 0) - (b.kind === 'neg' ? -1 : 0)).slice(0, 8);
      out.confWhy = A.evidenceText(out.evidence, 3) || (out.why ? clip(out.why, 160) : '');
    } catch (e) {}
    return applyRules(out, R);
  });
}
/* ⚙ Scope rules: a trade's always-include / always-exclude / checklist lines, on top of the reading (marked rule) */
function applyRules(d, R){
  if (!R) return d;
  const has = (l, t) => l.some(x => squash(x.text) === squash(t));
  arr(R.include).forEach(t => { t = scrub(t); if (t && !has(d.inclusions, t)) d.inclusions.push({ text: clip(t, 300), ref: '⚙ rule', rule: true }); });
  arr(R.exclude).forEach(t => { t = scrub(t); if (t && !has(d.exclusions, t)) d.exclusions.push({ text: clip(t, 300), ref: '⚙ rule', rule: true }); });
  arr(R.checklist).forEach(t => { t = scrub(t); if (t && !has(d.checklist, t)) d.checklist.push({ text: clip(t, 200), rule: true }); });
  return d;
}
/* the text a sub reads (published): inclusions, by others, the counts the plans state, the references, what the bid must cover.
   Never the 🏠 self-perform mark, never a price, never a material list. */
/* patch COUNTSTOP: a count the computer read from the plans is not proven, so it is not in what a sub reads; the item stays, the sub counts on the
   drawings. An amount staff typed stays. (Also for drafts made before: their lines already hold the words "Doors: 14 EA — stated".) */
const readCount = c => ATC().gate('count', c) == null, out1 = (x, d) => E6().outLine(x, d), ref1 = t => ATC().gate('words', { text: t, ref: true });
function ATC(){ return require('../../../autotakeoff-core.js'); }
function scopeText(d){
  const L = [];
  if (arr(d.inclusions).length) { L.push('INCLUDES:'); d.inclusions.forEach(x => L.push('• ' + out1(x, d) + (x.ref && x.ref !== '⚙ rule' ? ' (' + ref1(x.ref) + ')' : ''))); }
  if (arr(d.exclusions).length) { L.push('', 'EXCLUDED / BY OTHERS:'); d.exclusions.forEach(x => L.push('• ' + out1(x, d) + (x.ref && x.ref !== '⚙ rule' ? ' (' + ref1(x.ref) + ')' : ''))); }
  const read = arr(d.counts).filter(c => c.qty != null && readCount(c)), cs = arr(d.counts).filter(c => c.qty != null && !readCount(c) && (c.conf === 'stated' || c.conf === 'derived'));
  if (read.length) { L.push('', 'COUNT THESE ON THE DRAWINGS:'); Array.from(new Set(read.map(c => '• ' + ATC().gate('words', { text: c.item, name: true }) + (c.source ? ' — ' + ref1(c.source) : '')))).forEach(x => L.push(x)); }
  if (cs.length) { L.push('', 'COUNTS STATED ON THE PLANS (verify on the drawings):'); cs.forEach(c => L.push('• ' + c.item + ': ' + c.qty + (c.unit ? ' ' + c.unit : '') + ' — ' + c.source + (c.conf === 'derived' ? ' (added up)' : ''))); }
  if (arr(d.refs).length) L.push('', 'REFERENCES: ' + d.refs.map(r => ref1(r.ref)).slice(0, 20).join(' · '));
  if (arr(d.checklist).length) { L.push('', 'YOUR BID MUST COVER / STATE:'); d.checklist.forEach(x => L.push('☐ ' + out1(x, d))); }
  return scrub(L.join('\n')).slice(0, 20000);
}
/* staff edits of the draft (the review screen) → a clean draft row */
function cleanDraft(x, old, who, at){
  x = obj(x); old = obj(old);
  /* patch COUNTSTOP: a line that is still as it was read keeps where it came from; any other line is staff's own words */
  const lines = (l, n, was) => arr(l).map(cleanLine).filter(Boolean).slice(0, n).map(y => { const o = arr(was).find(z => squash(s(z && z.text)) === squash(y.text)); return Object.assign(y, !o ? { own: true } : { ...(o.by ? { by: s(o.by) } : {}), ...(o.quote ? { quote: true } : {}), ...(o.own ? { own: true } : {}) }); });
  const counts = arr(x.counts).map(c => { c = obj(c); const qty = c.qty === '' || c.qty == null ? null : Number(c.qty); const src = clip(scrub(c.source), 120);
    /* a number needs a source; a number staff typed with no source is dropped (never a guess) */
    const ok = qty != null && isFinite(qty) && qty > 0 && !!src;
    return s(c.item) && !hasPrice(c.item) ? { item: clip(scrub(c.item), 120), qty: ok ? qty : null, unit: clip(scrub(c.unit), 30), source: src, conf: ok ? (c.conf === 'derived' ? 'derived' : 'stated') : '', quote: clip(c.quote, 200), by: (c.by === 'rules' || c.by === 'ai') && !arr(old.counts).some(o => o.item === c.item && o.source === c.source && o.qty !== c.qty) ? c.by : 'staff' } : null; }).filter(Boolean).slice(0, 40);
  return { id: s(x.id) || s(old.id) || uid('psd'), trade: master(x.trade || old.trade), mode: 'claude', status: 'draft', selfPerform: !!old.selfPerform,
    inclusions: lines(x.inclusions, 60, old.inclusions), exclusions: lines(x.exclusions, 40, old.exclusions), refs: arr(x.refs).map(r => ({ ref: clip(scrub(r && r.ref), 80), what: clip(scrub(r && r.what), 120) })).filter(r => r.ref).slice(0, 30),
    counts, checklist: arr(x.checklist).map(c => { const tx = clip(scrub(typeof c === 'string' ? c : c && c.text), 200), o = arr(old.checklist).find(z => squash(s(z && z.text)) === squash(tx)); return Object.assign({ text: tx, rule: !!(c && c.rule) }, !o || o.own ? { own: true } : {}); }).filter(c => c.text).slice(0, 40), from: arr(old.from),
    editedAt: at, editedBy: who, publishedAt: s(old.publishedAt), skip: x.skip === true, ...keepConf(x, old) };
}
/* patch SCOPEACC: a saved draft keeps the reader's %, tier, why and evidence (staff only — never published) and the reviewer's decision */
const TIER_IDS = /^(multi|doc|words|title|ocr|ai|job|weak|neg)$/;
function keepConf(x, old){
  const src = typeof x.conf === 'number' ? x : old, o = {};
  if (typeof src.conf === 'number' && isFinite(src.conf)) { o.conf = Math.max(0, Math.min(100, Math.round(src.conf))); o.tier = TIER_IDS.test(s(src.tier)) ? s(src.tier) : '';
    o.confLabel = clip(scrub(src.confLabel), 60); o.confRule = clip(scrub(src.confRule), 160); o.confBasis = clip(scrub(src.confBasis), 60); o.confWhy = clip(scrub(src.confWhy), 300);
    o.evidence = arr(src.evidence).map(e => obj(e)).filter(e => s(e.quote) && !hasPrice(e.quote)).slice(0, 8).map(e => ({ kind: clip(e.kind, 12), quote: clip(e.quote, 160), sheet: clip(e.sheet, 40), file: clip(e.file, 120), page: Math.max(0, Math.min(5000, Math.round(+e.page || 0))), ocr: !!e.ocr })); }
  const q = 'question' in x ? x.question : old.question; if (q) { o.question = true; o.why = clip(scrub(x.why || old.why), 300); }
  const rv = obj(x.review); if (/^(keep|no|rename)$/.test(s(rv.decision))) { const w = obj(rv.was);
    o.review = { decision: s(rv.decision), to: clip(scrub(rv.to), 60), at: clip(rv.at, 30), by: clip(scrub(rv.by), 80), was: { trade: clip(scrub(w.trade), 60), conf: Math.max(0, Math.min(100, Math.round(+w.conf || 0))), tier: TIER_IDS.test(s(w.tier)) ? s(w.tier) : '', question: !!w.question } };
    if (o.review.decision !== 'no') delete o.question; }
  return o;
}
/* PUBLISH: the drafts → the job's tradeScopes (mode 'claude'); a trade already on the job keeps its id / files / closed state */
function publish(job, ps, ids, who, at){
  job = Object.assign({}, job); ps = Object.assign({}, ps);
  const pick = arr(ps.drafts).filter(d => d && !d.skip && (!arr(ids).length || ids.indexOf(d.id) > -1));
  if (!pick.length) return { err: 'Nothing to publish — every trade is unticked.' };
  const ts = arr(job.tradeScopes).map(x => Object.assign({}, x)), done = [];
  pick.forEach(d => {
    const text = scopeText(d); if (!text) return;
    let row = ts.find(x => x && tmatch(x.trade, d.trade));
    if (!row) { row = { id: 'ts_' + crypto.randomBytes(4).toString('hex'), trade: d.trade, files: [] }; ts.push(row); }
    if (row.mode === 'manual' && s(row.scope) && s(row.scope) !== s(row.psText)) row.scopeBefore = s(row.scope).slice(0, 8000);   /* a typed scope is kept beside it */
    Object.assign(row, { scope: text, psText: text, mode: 'claude', psDraftId: d.id, at, by: who });
    done.push(d.trade);
  });
  job.tradeScopes = ts;
  const want = arr([]).concat(s(job.tradesSought).split(/\s*[,;]\s*/).filter(Boolean));
  done.forEach(t => { if (!want.some(w => tmatch(w, t))) want.push(t); });
  job.tradesSought = want.join(', '); job.tradesPicked = true;
  job.log = arr(job.log).concat([{ at, by: who, what: clip('📐 Scopes from plans published to the bid site: ' + done.join(', '), 300) }]).slice(-300);
  ps.drafts = arr(ps.drafts).map(d => pick.indexOf(d) > -1 ? Object.assign({}, d, { status: 'published', publishedAt: at, publishedBy: who }) : d);
  ps.status = 'published'; ps.publishedAt = at; ps.publishedBy = who;
  return { job, ps, published: done };
}

/* ════════════ B. coverage ════════════ */
const STOP = new Set('the a an and or of for to in on at by with all any per each bid bids must covers cover covered include includes included including state states stated listed shown this that scope work provide furnish install new existing as be is are from its it our your item items every'.split(' '));
function keyWords(t){ return Array.from(new Set(low(t).replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(w => w.length >= 3 && !STOP.has(w) && !/^\d+$/.test(w)).map(w => w.replace(/(ies)$/, 'y').replace(/s$/, '')))); }
function overlap(a, b){ const A = keyWords(a), B = keyWords(b); if (!A.length || !B.length) return 0; const bs = new Set(B); return A.filter(w => bs.has(w)).length / A.length; }
function bidTexts(b){
  const rd = obj(b && b.read), q = obj(b && b.quote);
  const inc = arr(rd.inclusions).concat(arr(rd.scopeItems), arr(rd.lines).map(l => s(l && l.desc)), [s(b && b.scope)]).filter(Boolean);
  const exc = arr(rd.exclusions).concat(s(b && b.notes).split('\n').filter(l => /exclud|not included|by others|n\.?i\.?c/i.test(l))).filter(Boolean);
  return { inc, exc, lines: arr(rd.lines), read: rd.status === 'read' || !!arr(rd.inclusions).length || !!q.scopeText };
}
/* one bid against the trade's checklist and inclusions → { covered, total, gaps: [text], hits: [ {exc, ours} ] } */
function checkBid(b, d){
  const t = bidTexts(b), inc = t.inc.join('\n'), out = { covered: 0, total: 0, gaps: [], hits: [], read: t.read };
  arr(d && d.checklist).forEach(c => {
    const text = s(c.text); if (/^(states every exclusion|acknowledges every addendum|covers all inclusions listed)/i.test(text)) return;   /* paperwork items: not read from a price */
    out.total++;
    const excl = t.exc.find(e => overlap(text, e) >= 0.5), inn = t.inc.some(l => overlap(text, l) >= 0.5) || overlap(text, inc) >= 0.67;
    if (inn && !excl) out.covered++; else out.gaps.push(text);
  });
  arr(d && d.inclusions).forEach(x => { const e = t.exc.find(y => Math.max(overlap(x.text, y), overlap(y, x.text)) >= 0.6); if (e) out.hits.push({ exc: clip(e, 160), ours: clip(x.text, 160) }); });
  return out;
}
function liveBids(bids, trade){ return arr(bids).filter(b => b && !b.withdrawn && !b.notSelected && tmatch(b.trade, trade)); }
function money(n){ return n == null || !isFinite(n) ? '—' : '$' + Math.round(n).toLocaleString('en-US'); }
function median(l){ const x = l.slice().sort((a, b) => a - b); if (!x.length) return null; const m = Math.floor(x.length / 2); return x.length % 2 ? x[m] : (x[m - 1] + x[m]) / 2; }
/* trades = the draft / scope rows; audience = bid-hub audience(job) [{ email, trades, how, userId }]; activity = [{ userId, kind }]; bids = bid-hub subBids */
function coverage(trades, ctx){
  ctx = ctx || {}; const set = Object.assign({}, DEFAULTS, ctx.settings || {});
  const aud = arr(ctx.audience), act = arr(ctx.activity), bids = arr(ctx.bids);
  const viewers = {}; act.forEach(a => { if (a && a.kind === 'view' || a && a.kind === 'download') viewers[s(a.userId)] = 1; });
  return arr(trades).map(d => {
    const tr = s(d.trade), inTr = x => !arr(x.trades).length || arr(x.trades).some(t => tmatch(t, tr));
    const inv = aud.filter(x => x.how === 'invited' && inTr(x)), seen = aud.filter(x => inTr(x) && x.userId && viewers[x.userId]);
    const lb = liveBids(bids, tr), amts = lb.map(b => b.amount).filter(a => a != null && isFinite(a) && a > 0);
    const checks = lb.map(b => Object.assign({ key: s(b.source || 'portal') + ':' + s(b.id), company: s(b.company || b.sub || b.email) || 'Sub', amount: b.amount }, checkBid(b, d)));
    const best = checks.slice().sort((a, b) => (b.total ? b.covered / b.total : 0) - (a.total ? a.covered / a.total : 0))[0];
    return { trade: tr, selfPerform: !!d.selfPerform || selfPerf(tr, set), invited: inv.length, viewed: seen.length, bids: lb.length, low: amts.length ? Math.min.apply(null, amts) : null, high: amts.length ? Math.max.apply(null, amts) : null,
      checklist: best ? { covered: best.covered, total: best.total, company: best.company } : { covered: 0, total: arr(d.checklist).length, company: '' }, red: lb.length === 0, checks };
  });
}

/* ════════════ C. alert content ════════════ */
function latestAddendum(job){ return arr(job && job.addenda).filter(a => a && a.publishedAt).map(a => ({ num: a.num, at: s(a.publishedAt) })).sort((a, b) => b.at.localeCompare(a.at))[0] || null; }
/* the flags of one job (pure): trades (drafts or scope rows), bids, settings, the job (addenda) */
function flags(trades, bids, set, job){
  set = Object.assign({}, DEFAULTS, set || {}); const lowPct = +set.lowPct || 25, highPct = +set.highPct || 40, add = latestAddendum(job);
  const F = { none: [], one: [], low: [], high: [], gap: [], addendum: [], yellow: [] };
  arr(trades).forEach(d => {
    const tr = s(d.trade), lb = liveBids(bids, tr), priced = lb.filter(b => b.amount != null && isFinite(b.amount) && b.amount > 0);
    if (!lb.length) F.none.push(tr); else if (lb.length === 1) F.one.push({ trade: tr, company: s(lb[0].company || lb[0].sub) || 'one sub' });
    priced.forEach(b => {
      const others = priced.filter(x => x !== b).map(x => x.amount), m = median(others), co = s(b.company || b.sub) || 'Sub';
      if (m != null && b.amount < m * (1 - lowPct / 100)) F.low.push({ trade: tr, company: co, amount: b.amount, vs: m, pct: Math.round((1 - b.amount / m) * 100) });
      if (m != null && b.amount > m * (1 + highPct / 100)) F.high.push({ trade: tr, company: co, amount: b.amount, vs: m, pct: Math.round((b.amount / m - 1) * 100) });
    });
    /* below a 🔵 stated count: the bid's own lines name the item with a smaller number */
    lb.forEach(b => arr(d.counts).filter(c => c.conf === 'stated' && c.qty != null).forEach(c => {
      const words = keyWords(c.item); if (!words.length) return;
      bidTexts(b).lines.concat(arr(obj(b.read).scopeItems).map(x => ({ desc: x }))).forEach(l => {
        const desc = s(l && l.desc); if (!words.some(w => keyWords(desc).indexOf(w) > -1)) return;
        const n = l && l.qty != null && l.qty !== '' ? Number(String(l.qty).replace(/[^0-9.]/g, '')) : Number((/(\d{1,5})\s*(ea|each|pcs?|units?|doors?|windows?|fixtures?|rooms?)\b/i.exec(desc) || [])[1]);
        if (isFinite(n) && n > 0 && n < c.qty && !F.low.some(x => x.trade === tr && x.company === (s(b.company || b.sub) || 'Sub') && x.count)) F.low.push({ trade: tr, company: s(b.company || b.sub) || 'Sub', count: true, item: c.item, has: n, stated: c.qty, source: c.source, ...(readCount(c) ? { read: true } : {}) });
      });
    }));
    lb.forEach(b => { const c = checkBid(b, d); if (c.read && (c.gaps.length || c.hits.length)) F.gap.push({ trade: tr, company: s(b.company || b.sub) || 'Sub', gaps: c.gaps.slice(0, 4), hits: c.hits.slice(0, 3) }); });
    if (add) lb.forEach(b => { if (s(b.at) && s(b.at) < add.at) F.addendum.push({ trade: tr, company: s(b.company || b.sub) || 'Sub', num: add.num }); });
    arr(d.counts).filter(c => c.conf === 'derived').forEach(c => F.yellow.push({ trade: tr, item: c.item, qty: c.qty, source: c.source, ...(readCount(c) ? { read: true } : {}) }));
  });
  return F;
}
/* kind 'subdue' | 'ourdue2d' → { title, lines, text (SMS ≤ 300), notice } */
function alertContent(kind, job, F, est, link){
  const title = s(job && job.title) || 'Bid job';
  const head = kind === 'subdue' ? '⏰ Sub bids were due — ' + title : '📅 Our bid is due in 2 days — ' + title + (s(job && job.ourDue) ? ' (' + s(job.ourDue) + (s(job.ourDueTime) ? ' ' + s(job.ourDueTime) : '') + ')' : '');
  const L = [];
  if (F.none.length) L.push('❌ No bids: ' + F.none.join(', '));
  F.one.forEach(x => L.push('⚠ Only one bid: ' + x.trade + ' (' + x.company + ')'));
  F.low.forEach(x => L.push(x.count ? '📉 ' + x.trade + ' — ' + x.company + ' lists ' + x.has + ' ' + low(x.item) + (x.read ? ': count them on ' + ref1(x.source) : '; ' + x.source + ' states ' + x.stated) : '📉 ' + x.trade + ' — ' + x.company + ' ' + money(x.amount) + ' is ' + x.pct + '% below the others (' + money(x.vs) + ')'));
  F.high.forEach(x => L.push('📈 ' + x.trade + ' — ' + x.company + ' ' + money(x.amount) + ' is ' + x.pct + '% above the others (' + money(x.vs) + ')'));
  F.gap.forEach(x => L.push('📋 ' + x.trade + ' — ' + x.company + ': ' + x.gaps.concat(x.hits.map(h => 'excludes "' + h.exc + '"')).slice(0, 4).join('; ')));
  F.addendum.forEach(x => L.push('🔁 ' + x.trade + ' — ' + x.company + ' bid before addendum #' + x.num));
  if (kind === 'ourdue2d') {
    if (est) L.push('🧮 Estimate: ' + (est.adoptedEstId ? 'adopted into estimate ' + (est.adoptedName || est.adoptedEstId) : est.status === 'ready' ? 'auto draft READY FOR REVIEW' : 'auto draft (not adopted yet)') + (est.missing ? ' · ' + est.missing + ' trade' + (est.missing === 1 ? '' : 's') + ' need pricing' : '') + (est.takeoff ? ' · ' + est.takeoff + ' takeoff needed' : ''));
    if (F.yellow.length) L.push('🟡 Check: ' + F.yellow.slice(0, 4).map(y => y.trade + ' ' + low(y.item) + (y.read ? '' : ' ' + y.qty) + ' (' + ref1(y.source) + ')').join('; '));
  }
  if (!L.length) L.push('✅ Every trade has 2+ bids and nothing is flagged.');
  const counts = [F.none.length ? '❌' + F.none.length : '', F.one.length ? '⚠' + F.one.length : '', F.low.length ? '📉' + F.low.length : '', F.high.length ? '📈' + F.high.length : '', F.gap.length ? '📋' + F.gap.length : '', F.addendum.length ? '🔁' + F.addendum.length : ''].filter(Boolean).join(' ');
  const tail = link ? ' — open: ' + s(link).replace(/^https?:\/\//, '') : '';
  let text = 'GrayCo ' + head + ': ' + (F.none.length ? 'no bids: ' + F.none.join(', ') + '. ' : '') + (counts || '✅ all covered') + tail;
  if (text.length > 300) text = text.slice(0, 300 - tail.length - 1) + '…' + tail;
  return { title: head, lines: L, text, notice: head + '\n' + L.join('\n') + (link ? '\nOpen: ' + link : '') };
}

/* ════════════ D. auto estimate draft ════════════ */
function keyOf(b){ return s(b && b.source || 'portal') + ':' + s(b && b.id); }
/* trades (drafts / scope rows), bids, settings, prev (the stored autoDraft: picks, ours, adopted) → the draft */
/* tk = phase 2's takeoff (gc_kv gc_autotakeoff_<job>, _lib/autotakeoff.js — may not exist yet): { trades: { <trade>: { total, approved } } } —
   "Our crews" = that trade's total once APPROVED; not approved → "draft — needs approval"; absent → "takeoff needed". A price staff typed wins. */
function oursOf(tr, ours, tk){
  const typed = ours[norm(tr)] != null && isFinite(+ours[norm(tr)]) && +ours[norm(tr)] > 0 ? +ours[norm(tr)] : null;
  if (typed != null) return { amount: typed, status: 'priced', from: 'typed on the review' };
  const T = obj(tk && tk.trades), k = Object.keys(T).find(x => tmatch(x, tr)), e = k ? obj(T[k]) : null;
  if (e && e.measure) return { amount: null, status: 'measure or confirm the amounts first', from: 'our takeoff' };   /* patch WALLSTOP2 (autotakeoff-core.js provenOnly) */
  if (e && e.approved && isFinite(+e.total) && +e.total > 0) return { amount: +e.total, status: 'priced', from: 'our takeoff (approved ' + s(obj(e.approved).by) + ')' };
  if (e) return { amount: null, status: 'draft — needs approval', from: 'our takeoff' };
  return { amount: null, status: 'takeoff needed', from: '' };
}
function autoDraft(trades, bids, set, prev, t, tk){
  set = Object.assign({}, DEFAULTS, set || {}); prev = obj(prev); const picks = obj(prev.picks), ours = obj(prev.ours);
  const rows = arr(trades).filter(d => d && s(d.trade)).map(d => {
    const tr = s(d.trade), sp = !!d.selfPerform || selfPerf(tr, set), lb = liveBids(bids, tr).filter(b => b.amount != null && isFinite(b.amount) && b.amount > 0);
    const opts = lb.map(b => { const c = checkBid(b, d); return { key: keyOf(b), company: s(b.company || b.sub || b.email) || 'Sub', amount: b.amount, awarded: !!b.awarded, selected: !!b.selected, gaps: c.gaps.length + c.hits.length, gapList: c.gaps.slice(0, 6), excl: arr(obj(b.read).exclusions).slice(0, 8), incl: arr(obj(b.read).inclusions).slice(0, 8), lines: arr(obj(b.read).lines).slice(0, 30).map(l => ({ desc: clip(l && l.desc, 160), qty: l && l.qty, unit: s(l && l.unit), amount: l && l.amount })), at: s(b.at) }; }).sort((a, b) => a.amount - b.amount);
    const ourO = oursOf(tr, ours, tk), ourAmt = ourO.amount;
    const auto = opts.find(o => o.awarded) || opts.find(o => o.selected) || opts.find(o => !o.gaps) || opts[0] || null;
    let choice = s(picks[norm(tr)]), sub = null;
    if (choice && choice !== 'ours' && !opts.some(o => 'sub:' + o.key === choice)) choice = '';   /* the picked bid is gone */
    if (!choice) choice = sp && ourAmt != null ? 'ours' : auto ? 'sub:' + auto.key : sp ? 'ours' : 'none';
    if (choice.indexOf('sub:') === 0) sub = opts.find(o => 'sub:' + o.key === choice) || null;
    const row = { trade: tr, selfPerform: sp, choice, picked: !!s(picks[norm(tr)]), options: opts, ours: sp ? ourO : null };
    if (choice === 'ours') Object.assign(row, { source: 'ours', cost: ourAmt, status: ourAmt != null ? '🏠 Our crews' : '🏠 Our crews — ' + ourO.status });
    else if (sub) Object.assign(row, { source: 'sub', sub, cost: sub.amount, status: (sub.awarded ? '🏆 Awarded' : sub.selected ? '✔ Selected' : sub === opts[0] ? 'Low bid' : 'Picked bid') + (sub.gaps ? ' · ⚠ ' + sub.gaps + ' scope gap' + (sub.gaps === 1 ? '' : 's') : '') });
    else Object.assign(row, { source: 'none', cost: 0, status: 'No bid — $0, needs pricing' });
    return row;
  });
  const total = rows.reduce((n, r) => n + (r.cost || 0), 0);
  return { at: nowIso(t), status: prev.adoptedEstId ? 'adopted' : prev.status === 'ready' ? 'ready' : 'auto', readyAt: s(prev.readyAt), rows, cost: Math.round(total * 100) / 100,
    missing: rows.filter(r => r.source === 'none').length, takeoff: rows.filter(r => r.source === 'ours' && r.cost == null).length,
    picks, ours, adoptedEstId: s(prev.adoptedEstId), adoptedName: s(prev.adoptedName), adoptedAt: s(prev.adoptedAt), adoptedBy: s(prev.adoptedBy) };
}
/* the GrayCo due moment (Central): the job's ourDue (+ ourDueTime), else the linked CRM lead's bid due */
function chiOff(day){ try { const d = new Date(day + 'T12:00:00Z'); const z = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', timeZoneName: 'short' }).formatToParts(d).find(p => p.type === 'timeZoneName'); return z && /CDT/.test(z.value) ? '-05:00' : '-06:00'; } catch (e) { return '-06:00'; } }
function ourDueAt(job, lead){
  let d = s(job && job.ourDue).slice(0, 10), tm = s(job && job.ourDueTime);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) { const b = s(lead && (lead.bidDue || lead.bidDueDate)); d = b.slice(0, 10); tm = /T(\d{2}:\d{2})/.test(b) ? b.slice(11, 16) : s(lead && lead.bidDueTime); }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return 0;
  return Date.parse(d + 'T' + (/^\d{2}:\d{2}$/.test(tm) ? tm + ':00' : '17:00:00') + chiOff(d)) || 0;
}
function subDueAt(job){
  const d = s(job && job.bidDueDate).slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return 0;
  return Date.parse(d + 'T' + (/^\d{2}:\d{2}$/.test(s(job.bidDueTime)) ? s(job.bidDueTime) + ':00' : '23:59:59') + chiOff(d)) || 0;
}
function dayOf(ms){ try { return new Date(ms).toLocaleString('en-CA', { timeZone: 'America/Chicago' }).slice(0, 10); } catch (e) { return new Date(ms - 6 * 3600e3).toISOString().slice(0, 10); } }


/* ════════════ D2. General conditions (owner 12/11) — commercial / multifamily / blank job type AND GrayCo is prime (grayCoRole not 'sub');
   residential and sub-role jobs: none unless staff turn it on ("We're prime" toggle → gc.on).
   GC = the superintendent's monthly cost (filled in — patch OWNERANS) × the job's duration in months + the company's basic items (per month × months, or lump sum)
   + a cushion % (⚙ default 10 %, of the GC items — or of the job cost, the owner's choice, labelled). Nothing is invented: no super $ / month →
   "needs a price", no duration → "needs duration", an unpriced item → "needs a price" ($0, left out of the total and listed). ════════════ */
const GC_ITEMS = [['Preconstruction / project management', 'lump'], ['Mobilization', 'lump'], ['Demobilization', 'lump'], ['Dumpsters', 'month'],   /* patch ESTFIX5: the GC block */ ['Portable toilet', 'month'], ['Temporary power & water', 'month'], ['Temporary fencing', 'lump'], ['Final clean', 'lump'],
  ['Permits & fees', 'lump'], ['Insurance & bonds', 'lump'], ['Small tools', 'month'], ['Project signage', 'lump'], ['Travel', 'month']].map(x => ({ name: x[0], basis: x[1], price: null }));
const GC_DEFAULT = { cushionPct: 10, cushionOn: 'gc', items: GC_ITEMS };
/* PRIME or SUB (patch PRIMESUB — the same rule as the CRM's window._gcPrimeSub.of: a person's choice, else the stamped bidRole, else
   _lib/bid-role.js roleOf) on the job's CRM lead; no lead → the bid job's own grayCoRole 'sub'; else '' (unknown → treated as prime) */
function roleOf(job, lead){
  if (lead && typeof lead === 'object') {
    try { const BR = require('./bid-role.js');
      if (lead.bidRoleManual) return s(BR.roleOf(lead).role);
      const st = low(lead.bidRole); if (st === 'prime' || st === 'sub') return st;
      return s(BR.roleOf(lead).role); } catch (e) {}
  }
  return low(job && job.grayCoRole) === 'sub' ? 'sub' : low(job && job.primeSub) === 'prime' ? 'prime' : '';
}
/* insurance work is bid in Xactimate — no auto estimate draft */
function isInsurance(job, lead){ return /insurance|claim|restoration|mitigation/i.test(s(job && job.projectType)) || !!(lead && (lead.isInsurance || s(lead.claimId) || s(lead.claimNumber) || /insurance|claim/i.test(s(lead.type) + ' ' + s(lead.leadKind)))); }
function gcApplies(job, st, role){
  st = obj(st); if (st.on === true) return true; if (st.on === false) return false;
  const pt = low(job && job.projectType), r = role != null ? role : roleOf(job);
  /* patch ESTFIX6 (owner 12/14): ONLY when GrayCo is the PRIME — an unknown role no longer counts as prime (the review asks instead) */
  return r === 'prime' && (!pt || /commercial|multi|apartment|mixed|retail|office|industrial|institution|government|public/.test(pt));
}
/* "90 days" → 3 (🟡 derived), "4 months" → 4 (🔵 stated), "26 weeks" → 6 (🟡) */
function monthsOf(t){
  const x = low(t); let m;
  if ((m = /(\d+(?:\.\d+)?)\s*(months?|mos?)\b/.exec(x))) return { months: +m[1], conf: 'stated', from: s(t) };
  if ((m = /(\d+)\s*(calendar\s+|working\s+)?days?\b/.exec(x))) return { months: Math.round((+m[1] / 30.4) * 10) / 10, conf: 'derived', from: s(t) };
  if ((m = /(\d+)\s*weeks?\b/.exec(x))) return { months: Math.round((+m[1] / 4.33) * 10) / 10, conf: 'derived', from: s(t) };
  return null;
}
/* the super's monthly cost — patch OWNERANS (owner 12/15, the Superintendent line: "show a spot to fill in the general conditions pricing"):
   ONLY what staff fill in on the review (the ⓖ General conditions fill-in field). Never pulled from Team pay or a labor rate; blank → no
   amount ($0 in the total) and "needs a price". `people` is kept in the signature for the callers. */
function superMonthly(st, people){
  st = obj(st);
  if (st.superMonthly != null && isFinite(+st.superMonthly) && +st.superMonthly > 0) return { amount: +st.superMonthly, conf: 'stated', from: 'filled in on the review' };
  return { amount: null, conf: '', from: 'fill in the super $ / month' };
}
function generalConditions(job, st, set, people, jobCost, role){
  st = obj(st); const G = Object.assign({}, GC_DEFAULT, obj(set && set.gc)); const r = role != null ? role : roleOf(job);
  if (!gcApplies(job, st, r)) return { on: false, why: r === 'sub' ? 'GrayCo bids as a sub — no general conditions' : !r ? E6().GC_ASK + ' — the lead does not say prime or sub, so no GC items were added' : 'residential job — no general conditions', total: 0, ask: !r };   /* patch ESTFIX6 */
  const sup = superMonthly(st, people);
  const dur = st.months != null && isFinite(+st.months) && +st.months > 0 ? { months: +st.months, conf: 'stated', from: 'typed on the review' } : monthsOf(job && job.duration) || { months: null, conf: '', from: 'needs duration' };
  const lines = [], needs = [];
  const superAmt = sup.amount != null && dur.months != null ? Math.round(sup.amount * dur.months * 100) / 100 : null;
  lines.push({ name: 'Superintendent', basis: 'month', price: sup.amount, months: dur.months, amount: superAmt, conf: sup.conf, from: sup.from, needs: sup.amount == null ? 'needs a price' : dur.months == null ? 'needs duration' : '' });   /* patch OWNERANS: blank = $0, "needs a price" */
  const over = obj(st.items);
  arr(G.items).forEach(it => {
    const ov = obj(over[norm(it.name)]); if (ov.off === true) return;
    const price = ov.price != null && isFinite(+ov.price) && +ov.price > 0 ? +ov.price : it.price != null && +it.price > 0 ? +it.price : null;
    const amount = price == null ? null : it.basis === 'month' ? (dur.months == null ? null : Math.round(price * dur.months * 100) / 100) : price;
    lines.push({ name: it.name, basis: it.basis, price, months: it.basis === 'month' ? dur.months : null, amount, needs: price == null ? 'needs a price' : amount == null ? 'needs duration' : '' });
  });
  lines.forEach(l => { if (l.needs) needs.push(l.name + ': ' + l.needs); });
  const items = Math.round(lines.reduce((n, l) => n + (l.amount || 0), 0) * 100) / 100;
  const pct = isFinite(+G.cushionPct) ? +G.cushionPct : 10, onJob = G.cushionOn === 'job';
  const cushion = Math.round((onJob ? (+jobCost || 0) + items : items) * pct) / 100;
  return { on: true, superMonthly: sup, duration: dur, lines, items, cushion: { pct, on: onJob ? 'job' : 'gc', label: pct + '% of ' + (onJob ? 'the job cost' : 'the GC items'), amount: cushion }, total: Math.round((items + cushion) * 100) / 100, needs };
}

/* ════════════ D3. Mississippi contractor's tax + the job state's license (owner 12/11) — by the JOB SITE's state, never a global setting.
   claude/statelic's _lib/statetax.js ({ state, msPct, applies } + a per-state license table) when this build has it; else the state from
   the job (state fields, then the address: ", MS 38671" / "Mississippi") — MS → 3.5 %. Built into the cost like the Estimate Builder (every
   line), shown as "Mississippi Contractor's Tax (3.5%), included". A GrayCo OFFER to a sub is what we pay the sub — never taxed here. ════════════ */
function optReq(p){ try { return require(p); } catch (e) { return null; } }
const ST_NAMES = { mississippi: 'MS', tennessee: 'TN', arkansas: 'AR', alabama: 'AL', kentucky: 'KY', missouri: 'MO', louisiana: 'LA', georgia: 'GA' };
function stateOf(job, lead){
  const fld = [job && (job.state || job.jobState || job.siteState || job.projectState), lead && (lead.state || lead.jobState || lead.siteState)].map(x => s(x).toUpperCase()).find(x => /^[A-Z]{2}$/.test(x));
  if (fld) return fld;
  const addr = [job && (job.address || job.siteAddress || job.location), lead && (lead.address || lead.jobAddress || lead.siteAddress)].map(s).filter(Boolean).join(' | ');
  let m = /,\s*([A-Z]{2})\b(?:\s+\d{5})?/.exec(addr) || /\b([A-Z]{2})\s+\d{5}(?:-\d{4})?\b/.exec(addr); if (m) return m[1];
  m = /\b(mississippi|tennessee|arkansas|alabama|kentucky|missouri|louisiana|georgia)\b/i.exec(addr); return m ? ST_NAMES[m[1].toLowerCase()] : '';
}
function stateTax(job, lead){
  const T = optReq('./statetax.js'); let r = null;
  try { if (T && typeof T.forJob === 'function') r = T.forJob(Object.assign({}, lead || {}, job || {})); } catch (e) { r = null; }
  const state = s(r && r.state).toUpperCase() || stateOf(job, lead);
  const pct = r && r.applies != null ? (r.applies ? (+r.msPct > 0 ? +r.msPct : 3.5) : 0) : state === 'MS' ? 3.5 : 0;
  let license = '';
  try { if (T) { const f = T.licenseFor || T.license; license = s(typeof f === 'function' ? f(state) : obj(T.LICENSES || T.licenses)[state]); if (r && r.license) license = s(r.license); } } catch (e) { license = ''; }
  if (!license && state) license = s(process.env['GC_LICENSE_' + state]);
  return { state, applies: pct > 0, pct, label: pct > 0 ? 'Mississippi Contractor\'s Tax (' + pct + '%), included' : '', license, from: r ? 'statetax' : 'job address' };
}
/* the review's totals (the CRM page uses the same order): subtotal + GC → + MS tax (built in) → × markup (prime only) */
function reviewTotals(subtotal, gc, mult, tax){
  const base = Math.round(((+subtotal || 0) + (+gc || 0)) * 100) / 100, tx = tax && tax.applies ? Math.round(base * tax.pct) / 100 : 0;
  const m = +mult > 0 ? +mult : 1, withTax = base + tx, markup = Math.round(withTax * (m - 1) * 100) / 100;
  return { base, tax: tx, markup, total: Math.round((withTax + markup) * 100) / 100 };
}

module.exports = { stateOf, stateTax, reviewTotals, roleOf, isInsurance, oursOf, GC_DEFAULT, GC_ITEMS, gcApplies, monthsOf, superMonthly, generalConditions, LIMITS, KIND, SET_ID, ALERT_KEY, DEFAULTS, s, low, arr, obj, clip, norm, scrub, hasPrice, master, masterList, tmatch, selfPerf, ruleFor,
  specWords, sheetOf, sheetIndex, specSections, schedules, ruleRead, TOOL, PROMPT, chunksOf, verifyCount, squash, checklistFor, mergeDrafts, applyRules, scopeText, cleanDraft, keepConf, specTrade, publish,
  keyWords, overlap, checkBid, coverage, latestAddendum, flags, alertContent, autoDraft, ourDueAt, subDueAt, dayOf, money, keyOf };
