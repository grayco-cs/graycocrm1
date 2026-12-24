/* patch ESTFIX5 — the estimate-review fixes the blind test of the automated estimating asked for (owner 12/14), shared by the CRM
   page (window.GCEstFix), PlanBuilder's auto takeoff (planbuilder/js/autotakeoff.js) and the server (module.exports):
     1. (the scope sell-price book from sent proposals was REMOVED by patch ESTFIX6 — owner 12/14: no price book from past estimates.)
     2. statedQuantities(pages): quantities PRINTED on the plans (building SF / floor area, parking SF / acres, "100 SF EIFS") — the
        sheet is the source; nothing measured, nothing guessed.
     3. TEMPLATES: site / civil, metal building (kit, insulation, erection), CMU, EIFS patch / repair, the GC block (precon /
        management, mobilization, demob / clean-up — only when GrayCo is the PRIME, patch ESTFIX6). Template lines carry a quantity only when the plans state one (else blank).
     4. readability(text): empty or garbled (bad font map) page text → "⚠ Unreadable plans — scan/OCR needed", never a silent 0.
     5. isSentence(text) (legend / notes noise), wallSystems(text) (CMU / metal building / EIFS before stud rules), inLegend().
     review: markOf(item) → '✅' sure (stated with a source, or a person's number / approved price) · '⚠' guessed or missing.
   Pure: no DOM, no network, never a made-up quantity, labor or price. */
(function(root, f){ var M = f(); if (typeof module === 'object' && module.exports) module.exports = M; else root.GCEstFix = M; })(typeof self !== 'undefined' ? self : this, function(){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function r2(v){ return Math.round(v * 100) / 100; }
function num(t){ var n = parseFloat(s(t).replace(/,/g, '')); return isFinite(n) ? n : null; }

/* ── scope types (order matters: the first that matches wins) ── trade = the auto takeoff trade id, master = the bid trade name ── */
var SCOPES = [
  ['precon', 'Preconstruction / project management', /\bpre-?con(struction)?\b|project\s+management|\bmanagement\b|supervision|general\s+conditions|\bgc\s+fee\b/i, 'gc', 'General contracting'],
  ['mobilization', 'Mobilization', /\bmobiliz/i, 'gc', 'General contracting'],
  ['demob', 'Demobilization / clean-up', /\bdemobiliz|\bdemob\b|clean[\s-]?up|final\s+clean/i, 'gc', 'General contracting'],
  ['metal-erection', 'Metal building erection', /\berect(ion|ing)?\b.*\b(metal|steel|pemb|building)\b|\b(metal|steel)\s+building\b.*\berect/i, 'metal', 'Metal buildings (pre-engineered)'],
  ['metal-insulation', 'Metal building insulation', /\b(metal|pemb|steel)\s+building\b.*\binsulat|\binsulat\w*\b.*\b(metal|pemb)\s+building|\bvinyl[\s-]+faced|\blong[\s-]?tab|\bliner\s+system/i, 'metal', 'Metal buildings (pre-engineered)'],
  ['metal-kit', 'Metal building kit', /\bpre-?engineered\b|\bpemb\b|\bmetal\s+building\b|\bsteel\s+building\b|\bbuilding\s+(kit|package)\b|\bmetal\s+(wall|roof)\s+panels?\b|\bgirts?\b|\bpurlins?\b/i, 'metal', 'Metal buildings (pre-engineered)'],
  ['eifs', 'EIFS', /\beifs\b|exterior\s+insulation\s+(and|&)\s+finish|\bdryvit\b|\bstucco\b/i, 'eifs', 'EIFS & stucco'],
  ['cmu', 'CMU / masonry', /\bcmu\b|concrete\s+masonry|\bblock\s+walls?\b|\bmasonry\b|\bbrick\b/i, 'masonry', 'Masonry (CMU / brick)'],
  ['paving', 'Paving / parking', /\bpav(ing|ement)\b|\basphalt\b|\bparking\b|\bcurb(s|ing)?\b|\bstriping\b|\bdrive(way)?\b/i, 'site', 'Paving & asphalt'],
  ['site', 'Site / civil', /\bsite\s?work\b|\bsite\b|\bgrading\b|\bearth\s?work\b|\bexcavat|\bclearing\b|\berosion\b|\bcivil\b|\bstorm\b|\butilit(y|ies)\b|\bsewer\b|\bwater\s+line\b|\bdetention\b|\bswppp\b/i, 'site', 'Sitework & earthwork'],
  ['demolition', 'Demolition', /\bdemo(lition)?\b|\btear[\s-]?out\b/i, 'specialties', 'Demolition'],
  ['concrete', 'Concrete', /\bconcrete\b|\bslab\b|\bfooting|\bfoundation|\bflatwork\b|\bsidewalk/i, 'concrete', 'Concrete'],
  ['roofing', 'Roofing', /\broof(ing)?\b|\bshingle|\btpo\b|\bepdm\b/i, 'specialties', 'Roofing'],
  ['framing', 'Framing', /\bfram(ing|e)\b|\bstuds?\b|\btruss/i, 'framing', 'Framing (wood)'],
  ['insulation', 'Insulation', /\binsulat|\bbatts?\b/i, 'insulation', 'Insulation'],
  ['drywall', 'Drywall', /\bdrywall\b|\bgyp(sum)?\b|\bsheetrock\b|\bgwb\b/i, 'drywall', 'Drywall'],
  ['paint', 'Paint', /\bpaint|\bprimer\b|\bcoating/i, 'paint', 'Paint'],
  ['flooring', 'Flooring', /\bfloor(ing)?\b|\bcarpet\b|\blv[pt]\b|\bvct\b|\btile\b/i, 'flooring', 'Flooring'],
  ['ceilings', 'Ceilings', /\bceiling|\bact\b|\bacoustical\b/i, 'ceilings', 'Acoustic ceilings'],
  ['doors', 'Doors & hardware', /\bdoors?\b|\bhardware\b|\bframes?\b|\boverhead\b/i, 'doors', 'Doors & hardware'],
  ['windows', 'Windows / storefront', /\bwindows?\b|\bstorefront\b|\bglaz/i, 'windows', 'Windows & doors'],
  ['plumbing', 'Plumbing', /\bplumb|\bgas\s+(line|pip)|\bwater\s+heater|\bfixtures?\b|\btrench\s+drain|\bsanitary/i, 'plumbing', 'Plumbing — new construction'],
  ['hvac', 'HVAC', /\bhvac\b|\bmechanical\b|\bduct|\brtu\b|\bexhaust\s+fan|\bheater\b/i, 'hvac', 'HVAC'],
  ['electrical', 'Electrical', /\belectric|\blight(ing|s)?\b|\bpanel\b|\breceptacle|\bconduit/i, 'electrical', 'Electrical'],
  ['fire', 'Fire protection', /\bsprinkler|\bfire\s+(protection|alarm)/i, 'fire', 'Fire protection'],
  ['casework', 'Casework', /\bcasework|\bcabinet|\bcountertop|\bmillwork/i, 'casework', 'Cabinets'],
  ['specialties', 'Specialties', /\bspecialt|\btoilet\s+accessor|\bsignage\b|\bfire\s+extinguisher/i, 'specialties', 'Specialties (toilet accessories & signage)']
];
var SCOPE = {}; SCOPES.forEach(function(x){ SCOPE[x[0]] = { key: x[0], label: x[1], trade: x[3], master: x[4] }; });
function scopeOf(text){ var t = s(text); if (!t) return null; for (var i = 0; i < SCOPES.length; i++) if (SCOPES[i][2].test(t)) return SCOPE[SCOPES[i][0]]; return null; }

/* ── units ── */
function unitOf(u){ var x = low(u).replace(/^per\s+/, '').replace(/[.\s]+/g, ''); var M = { sf: 'SF', sqft: 'SF', squarefeet: 'SF', squarefoot: 'SF', lf: 'LF', linft: 'LF', sy: 'SY', cy: 'CY', ea: 'EA', each: 'EA', ac: 'AC', acre: 'AC', acres: 'AC', ls: 'LS', lump: 'LS', lumpsum: 'LS', lot: 'LS' }; return M[x] || s(u).toUpperCase(); }

/* ── 4. is this page text readable? (an empty page = a scan; a broken font map = letters that make no words) ── */
var DICT = /^(the|and|of|to|for|with|plan|plans|sheet|floor|wall|walls|notes?|scale|door|doors|roof|site|elevations?|details?|sections?|new|existing|typ|typical|see|concrete|steel|metal|building|area|project|drawn|date|room|first|second|level|grade|finish|foundation|electrical|plumbing|mechanical|general|cover|index|legend|schedule|window|ceiling|parking|paving|north|east|west|south|ft|sf|lf|no|by|all|in|on|at|be|shall|provide|contractor|owner|architect|engineer|revision|issue|construction|bid|permit|existing|proposed|line|lines|pipe|gas|water|sewer|storm|curb|asphalt|stud|block|cmu|eifs|insulation|drywall|paint|tile|base|top|bottom|max|min|clear|height|width|dia|exterior|interior)$/i;
function readability(text){
  var t = s(text), letters = (t.match(/[A-Za-z]/g) || []).length;
  if (letters < 20) return { ok: false, why: t ? 'almost no words on the page' : 'no words on the page (a scanned picture)', chars: t.length, dict: 0 };
  var toks = t.split(/[^A-Za-z]+/).filter(function(w){ return w.length >= 2; }), hits = toks.filter(function(w){ return DICT.test(w); }).length;
  var odd = (t.match(/[\u0000-\u0008\u000e-\u001f\u007f-\u009f�-]/g) || []).length;
  var vowelless = toks.filter(function(w){ return w.length >= 4 && !/[aeiouy]/i.test(w); }).length;
  if (odd > t.length * 0.1) return { ok: false, why: 'garbled text (the PDF\'s font has no letter map)', chars: t.length, dict: hits };
  if (toks.length >= 30 && hits / toks.length < 0.02) return { ok: false, why: 'garbled text (letters that make no words — a font with no letter map)', chars: t.length, dict: hits };
  if (toks.length >= 30 && vowelless / toks.length > 0.45) return { ok: false, why: 'garbled text (letters that make no words)', chars: t.length, dict: hits };
  return { ok: true, why: '', chars: t.length, dict: hits };
}
var UNREADABLE = '⚠ Unreadable plans — scan/OCR needed';

/* ── 5. legend / notes noise ── */
function isSentence(text){
  var t = s(text).replace(/\s+/g, ' '), w = t.split(' ').filter(Boolean);
  if (w.length >= 12) return true;
  if (w.length >= 4 && /[.;:]$/.test(t)) return true;
  var verbs = (t.match(/\b(shall|provide|contractor|refer|verify|install(ed)?|coordinate|unless|otherwise|where|which|must|per\s+spec|see\s+(sheet|detail|spec))\b/gi) || []).length;
  return verbs >= 1 && w.length >= 5;
}
function normDesc(t){ return low(t).replace(/[^a-z0-9]+/g, ' ').replace(/\b(symbol|legend|typ|typical|new|existing)\b/g, ' ').replace(/\s+/g, ' ').trim(); }
/* a text item that sits inside a LEGEND / MATERIAL KEY / SYMBOLS block (a header above it, close by) */
function inLegend(t, texts){
  var x = t.cx != null ? t.cx : t.x, y = t.cy != null ? t.cy : t.y;
  return arr(texts).some(function(h){ if (h === t || !/^(MATERIAL\s+)?(LEGEND|KEY|SYMBOLS?|HATCH(ING)?\s+PATTERNS?|MATERIALS?\s+LEGEND|WALL\s+LEGEND)\b/i.test(s(h.text))) return false;
    var hx = h.cx != null ? h.cx : h.x, hy = h.cy != null ? h.cy : h.y; return y > hy && y - hy < 320 && Math.abs(x - hx) < 260; });
}
/* the exterior wall system the set states (before any stud rule) */
/* + ESTFIX6: a line that says by others / existing / NIC / future does not call for its work */
var NEG = /\b(BY\s+OTHERS|BY\s+OWNER|BY\s+TENANT|N\.?I\.?C\.?|NOT\s+IN\s+(THE\s+)?CONTRACT|NOT\s+INCLUDED|EXISTING|\(E\)|FUTURE|OFOI|OFCI)\b/i;
function liveText(text){ return s(text).split(/\n+/).filter(function(l){ return !NEG.test(l); }).join('\n'); }
function wallSystems(text){
  var T = liveText(text).toUpperCase();
  var o = { metal: /PRE-?ENGINEERED\s+(METAL|STEEL)\s+BUILDING|METAL\s+BUILDING\s+(SYSTEM|MANUFACTURER|SUPPLIER|PACKAGE)|\bPEMB\b|\b\d[\d,]*\s*S\.?F\.?\s+(PRE-?ENGINEERED\s+)?METAL\s+BUILDING|METAL\s+WALL\s+PANELS?|\bR-PANEL\b|\bPBR\s+PANEL|\bWALL\s+GIRTS?\b/.test(T),
    cmu: /\b\d{1,2}"\s*CMU\b|\bCMU\s+(WALL|BLOCK)|CONCRETE\s+MASONRY\s+UNITS?|\bBLOCK\s+WALL\b|\bCMU\b/.test(T),
    eifs: /\bEIFS\b|EXTERIOR\s+INSULATION\s+(AND|&)\s+FINISH|\bDRYVIT\b/.test(T),
    studs: /\b(METAL|WOOD|STEEL)\s+STUDS?\b|\b2X[46]\s+STUDS?|\bSTUD\s+WALL/.test(T) };
  o.notStud = (o.metal || o.cmu) && !o.studs;
  return o;
}

/* ── 2. quantities printed on the plans ── pages: [{ sheet, text }] → [{ kind, scope, trade, item, qty, unit, ref, quote, sf? }] ── */
var Q_NUM = '(\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?)';
var Q_SF = '(?:S\\.?\\s?F\\.?|SQ\\.?\\s?FT\\.?|SQUARE\\s+FEET|SQ\\.?\\s?FEET)';
var RX_BLDG = [
  new RegExp('\\b(?:BUILDING|BLDG\\.?|GROSS|TOTAL|FLOOR|HEATED|CONDITIONED|FOOTPRINT)\\s+(?:FLOOR\\s+|BUILDING\\s+)?(?:AREA|SIZE|SQ\\.?\\s?FT\\.?|SQUARE\\s+FOOTAGE)\\s*[:=\\-]?\\s*' + Q_NUM + '\\s*' + Q_SF + '?', 'i'),
  new RegExp('\\b' + Q_NUM + '\\s*' + Q_SF + '\\s+(?:NEW\\s+)?(?:(?:PRE-?ENGINEERED\\s+)?(?:METAL|STEEL)\\s+)?(?:BUILDING|BLDG|WASH\\s+BUILDING|FACILITY)\\b', 'i')
];
var RX_PARK = [
  new RegExp('\\bPARKING(?:\\s+(?:LOT|AREA|PAVEMENT))?\\s*(?:AREA)?\\s*[:=\\-]?\\s*(?:\\+\\/-\\s*|±\\s*)?' + Q_NUM + '\\s*(AC(?:RES?)?\\b|' + Q_SF + ')', 'i'),
  new RegExp('\\b' + Q_NUM + '\\s*(?:\\+\\/-\\s*|±\\s*)?(AC(?:RES?)?\\b|' + Q_SF + ')\\s+(?:OF\\s+)?(?:NEW\\s+)?(?:ASPHALT\\s+|CONCRETE\\s+|GRAVEL\\s+)?(?:PARKING|PAVING|PAVEMENT)\\b', 'i')
];
var RX_NOTED = new RegExp('\\b' + Q_NUM + '\\s*(' + Q_SF + '|L\\.?F\\.?|S\\.?Y\\.?|C\\.?Y\\.?)\\s+(?:OF\\s+)?(?:NEW\\s+)?([A-Z][A-Z0-9\\-\\/& ]{2,40})', 'i');
var RX_NOTED2 = new RegExp('\\b(EIFS|STUCCO|CMU|BLOCK\\s+WALL|ASPHALT|CONCRETE\\s+PAVING|SIDEWALK|CURB)\\b[A-Z \\-\\/&]{0,30}?\\s*[:=\\-]?\\s*' + Q_NUM + '\\s*(' + Q_SF + '|L\\.?F\\.?|S\\.?Y\\.?)\\b', 'i');
function unitTxt(u){ var x = s(u).toUpperCase().replace(/[.\s]/g, ''); if (/^(SF|SQFT|SQUAREFEET|SQFEET)$/.test(x)) return 'SF'; if (/^AC/.test(x)) return 'AC'; if (x === 'LF') return 'LF'; if (x === 'SY') return 'SY'; if (x === 'CY') return 'CY'; return x; }
/* patch COUNTSTOP: a printed estimate (an adjuster's, or ours from the estimating program) is not a plan. Its room lines ("812.46 SF Walls & Ceiling",
   "32.50 SY Flooring") and its sums were read as amounts printed on a plan: the floor counted twice, the walls went to the ceilings. */
var RX_EST = [/\bSF\s+WALLS\s*(&|AND)\s*CEILING\b/i, /\bSY\s+FLOORING\b/i, /\bLF\s+(FLOOR|CEIL(ING)?\.?)\s+PERIMETER\b/i, /\bSF\s+(WALLS|CEILING|FLOOR|SHORT\s+WALL|LONG\s+WALL)\b/i, /\bRCV\b[\s\S]{0,60}\bACV\b|\bDEPREC(IATION|\.)/i, /\bREPLACEMENT\s+COST\s+VALUE\b|\bACTUAL\s+CASH\s+VALUE\b/i, /\bLINE\s+ITEM\s+TOTAL/i, /\bQUANTITY\s+UNIT\s+PRICE\b|\bUNIT\s+PRICE\b[\s\S]{0,40}\bTOTAL\b/i, /\b(OVERHEAD|PROFIT)\b[\s\S]{0,40}\b(OVERHEAD|PROFIT)\b/i, /\bGRAND\s+TOTAL\s+AREAS\b/i];
function isEstimatePage(text){ var t = s(text), n = 0; RX_EST.forEach(function(r){ if (r.test(t)) n++; }); return n >= 2; }
/* pages: [{ sheet, text }] → the ones that belong to a printed estimate: when most pages with words are estimate pages, all of them */
function estimatePages(pages){ var P = arr(pages).filter(function(p){ return s(p.text).length > 20; }), hit = P.filter(function(p){ return isEstimatePage(p.text); }); return hit.length && hit.length * 2 >= P.length ? arr(pages).slice() : hit; }
function statedQuantities(pages){
  var out = [], seen = {};
  var put = function(o){ var k = o.kind + '|' + (o.kind === 'building' ? '' : o.scope || '') + '|' + o.qty + '|' + o.unit, x = seen[k];
    if (x) { if (x.refs.indexOf(o.ref) < 0) x.refs.push(o.ref); if (!x.scope && o.scope) { x.scope = o.scope; x.quote = o.quote; } return; }   /* the same number printed twice = counted once */
    o.refs = [o.ref]; seen[k] = o; out.push(o); };
  arr(pages).forEach(function(pg){
    var sheet = s(pg.sheet) || 'plans';
    s(pg.text).split(/\n+/).forEach(function(line){
      var L = line.replace(/\s+/g, ' ').trim(); if (L.length < 5 || L.length > 400) return;
      if (NEG.test(L) && !/\b(BUILDING|BLDG|FLOOR)\s+AREA\b/i.test(L)) return;   /* + ESTFIX6: "EXISTING 2,000 SF PAVING TO REMAIN" is not our quantity */
      var m, i, done = false;
      for (i = 0; i < RX_BLDG.length && !done; i++) if ((m = RX_BLDG[i].exec(L))) { var q = num(m[1]); if (q >= 100 && q < 2e6) { put({ kind: 'building', scope: /METAL|STEEL|PRE-?ENG/i.test(L) ? 'metal-kit' : '', trade: 'gc', item: 'Building area (stated on the plans)', qty: q, unit: 'SF', ref: sheet, quote: L.slice(0, 140) }); done = true; } }
      for (i = 0; i < RX_PARK.length; i++) if ((m = RX_PARK[i].exec(L))) { var qp = num(m[1]), u = unitTxt(m[2]); if (qp > 0 && (u !== 'SF' || qp >= 100)) { put({ kind: 'parking', scope: 'paving', trade: 'site', item: 'Parking / paving area (stated on the plans)', qty: qp, unit: u, ref: sheet, quote: L.slice(0, 140), sf: u === 'AC' ? Math.round(qp * 43560) : qp }); done = true; break; } }
      if (done) return;
      var hit = RX_NOTED.exec(L), what, qn, un;
      if (hit) { qn = num(hit[1]); un = unitTxt(hit[2]); what = s(hit[3]).replace(/\s+(AT|ON|TO|PER|IN|SEE|AND)\b.*$/i, '').trim(); }
      else if ((hit = RX_NOTED2.exec(L))) { what = s(hit[1]); qn = num(hit[2]); un = unitTxt(hit[3]); }
      if (!hit || !(qn > 0) || isSentence(what)) return;
      var sc = scopeOf(what); if (!sc || sc.trade === 'gc') return;
      if (/^(ROOM|SPACE|OFFICE|STORAGE|UNIT|LOT|TOTAL)$/i.test(what) || /\bAREA\b/i.test(what)) return;   /* "3,148 SQ.FT. OF FLOOR AREA" is a sizing basis, not a scope quantity */
      put({ kind: 'noted', scope: sc.key, trade: sc.trade, item: titleCase(what) + ' (noted quantity)', qty: qn, unit: un, ref: sheet, quote: L.slice(0, 140) });
    });
  });
  out.forEach(function(o){ o.ref = o.refs.join(', '); delete o.refs; });
  return out;
}
function titleCase(t){ return low(t).replace(/\b(eifs|cmu|sf|lf|hvac|gc)\b/g, function(w){ return w.toUpperCase(); }).replace(/(^|\s)([a-z])/g, function(m, a, b){ return a + b.toUpperCase(); }); }

/* ── 3. templates (scope lines a bid of that kind carries; quantity only from a stated one) ── */
var TEMPLATES = {
  gc: [['precon', 'Preconstruction / project management', 'LS'], ['mobilization', 'Mobilization', 'LS'], ['demob', 'Demobilization & final clean-up', 'LS']],
  site: [['site', 'Site clearing & grading', 'LS'], ['site', 'Erosion control (SWPPP)', 'LS'], ['paving', 'Parking / paving', 'SF', 'parking'], ['paving', 'Curb & striping', 'LS'], ['site', 'Site utilities (storm / water / sewer)', 'LS']],
  metal: [['metal-kit', 'Metal building kit (pre-engineered)', 'SF', 'building'], ['metal-insulation', 'Metal building insulation', 'SF', 'building'], ['metal-erection', 'Metal building erection', 'SF', 'building']],
  masonry: [['cmu', 'CMU walls', 'SF']],
  eifs: [['eifs', 'EIFS patch / repair', 'SF', 'eifs']]
};
var TEMPLATE_NAME = { gc: 'General conditions (GC block)', site: 'Site / civil', metal: 'Metal building', masonry: 'CMU / masonry', eifs: 'EIFS' };
/* which templates a set calls for: { text (all words), sheets: [{number, disc, title}], stated } → ['gc', 'site', …] */
function templatesFor(o){
  o = o || {}; var T = s(o.text), W = wallSystems(T), st = arr(o.stated), sh = arr(o.sheets), out = [];
  if (sh.some(function(x){ return /^C/i.test(s(x.number)) || s(x.disc) === 'C' || /\b(SITE|GRADING|PAVING|UTILITY|CIVIL|DRAINAGE)\s+PLAN\b/i.test(s(x.title)); }) || st.some(function(q){ return q.kind === 'parking'; })) out.push('site');
  if (W.metal || st.some(function(q){ return q.scope === 'metal-kit'; })) out.push('metal');
  if (W.cmu) out.push('masonry');
  if (W.eifs || st.some(function(q){ return q.scope === 'eifs'; })) out.push('eifs');
  /* + ESTFIX6 (owner 12/14): the GC block (precon / mobilization / demob) ONLY when GrayCo is the PRIME on the bid (o.role === 'prime').
     Unknown role → no GC lines (the caller shows "⚠ Are we the prime? Add GC items"); a sub bid → never. */
  if (o.role === 'prime') out.unshift('gc');
  return out;
}
/* template → lines: [{ trade, scope, item, qty|null, unit, from: 'template' | stated ref, method, confidence }] */
function templateLines(key, stated){
  var st = arr(stated), bldg = st.filter(function(q){ return q.kind === 'building'; })[0], park = st.filter(function(q){ return q.kind === 'parking'; })[0], eifs = st.filter(function(q){ return q.scope === 'eifs'; })[0];
  var trade = key === 'gc' ? 'gc' : key === 'site' ? 'site' : key;
  return arr(TEMPLATES[key]).map(function(t){
    var src = t[3] === 'building' ? bldg : t[3] === 'parking' ? park : t[3] === 'eifs' ? eifs : null, q = null, unit = t[2], method, conf = null;
    if (unit === 'LS') { q = 1; method = 'template line (' + TEMPLATE_NAME[key] + ') — one lump sum; confirm it is in scope'; conf = 'yellow'; }
    else if (src) { q = src.unit === 'AC' && unit === 'SF' ? src.sf : src.qty; unit = src.unit === 'AC' && unit === 'SF' ? 'SF' : src.unit;
      method = 'stated on ' + src.ref + ': “' + s(src.quote).slice(0, 90) + '”' + (src.unit === 'AC' && t[2] === 'SF' ? ' (' + src.qty + ' AC × 43,560 SF)' : '') + (t[3] === 'building' ? ' — the building area' : '');
      conf = src.unit === 'AC' && t[2] === 'SF' ? 'yellow' : t[3] === 'building' ? 'yellow' : 'blue'; }
    else method = 'template line (' + TEMPLATE_NAME[key] + ') — no quantity printed on the plans; enter value';
    return { trade: trade, scope: t[0], item: t[1], qty: q, unit: unit, ref: src ? src.ref : 'template', method: method, confidence: q == null ? null : conf, template: key };
  });
}

/* ── 1. (removed by patch ESTFIX6, owner 12/14: NO price book from past estimates / proposals.) The stored book (gc_kv BOOK_KEY) is kept
   untouched — never read, never added to, never suggested from. Prices come only from GrayCo's own books / the material price search
   (/estfix6-core.js). ── */
var BOOK_KEY = 'gc_autotakeoff_scopebook';
var PRICE_NEEDED = 'Price needed', SUB_NEEDED = '🔎 Sub needed';

/* ── review marks: ✅ sure (with its source) · ⚠ guessed or missing ── */
function markOf(it, price){
  var why = '';
  if (!it || it.qty == null) why = 'quantity missing';
  else if (it.confidence === 'blue' && s(it.ref)) why = '';
  else if (it.confidence === 'manual') why = '';
  else if (it.confidence === 'yellow') why = /^template/.test(s(it.method)) ? 'template line — confirm it is in scope' : 'measured / derived — check';
  else why = 'not sure';
  if (!why && price) { if (price.state === 'sub') why = SUB_NEEDED; else if (price.state === 'needed') why = 'price needed'; }   /* + ESTFIX6: labor → a sub quote; never a suggestion */
  return why ? { mark: '⚠', why: why } : { mark: '✅', why: it.confidence === 'manual' ? 'entered by staff' : 'stated on ' + s(it.ref) };
}

return { SCOPES: SCOPES, SCOPE: SCOPE, scopeOf: scopeOf, unitOf: unitOf, readability: readability, UNREADABLE: UNREADABLE, isSentence: isSentence, normDesc: normDesc, inLegend: inLegend,
  isEstimatePage: isEstimatePage, estimatePages: estimatePages, wallSystems: wallSystems, statedQuantities: statedQuantities, TEMPLATES: TEMPLATES, TEMPLATE_NAME: TEMPLATE_NAME, templatesFor: templatesFor, templateLines: templateLines,
  BOOK_KEY: BOOK_KEY, PRICE_NEEDED: PRICE_NEEDED, SUB_NEEDED: SUB_NEEDED, markOf: markOf, liveText: liveText };
});
