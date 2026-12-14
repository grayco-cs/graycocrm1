/* patch ESTFIX5 — the estimate-review fixes the blind test of the automated estimating asked for (owner 12/14), shared by the CRM
   page (window.GCEstFix), PlanBuilder's auto takeoff (planbuilder/js/autotakeoff.js) and the server (module.exports):
     1. the SCOPE SELL-PRICE BOOK from the owner's own SENT proposals / estimates: scopeOf(text) names the scope type; bookAdd keeps
        the lines; priceScope(item, book) suggests a price ONLY by matching a prior sent line of the same scope type — lump sum per scope
        (labor in it, as the owner prices) or per unit where that proposal stated units — with its source ("from your <job> proposal,
        <date>") and a confidence. It is a SUGGESTION: never a price until staff approve it. No match → null → "Price needed".
     2. statedQuantities(pages): quantities PRINTED on the plans (building SF / floor area, parking SF / acres, "100 SF EIFS") — the
        sheet is the source; nothing measured, nothing guessed.
     3. TEMPLATES: site / civil, metal building (kit, insulation, erection), CMU, EIFS patch / repair, the GC block (precon /
        management, mobilization, demob / clean-up). Template lines carry a quantity only when the plans state one (else blank).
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
function wallSystems(text){
  var T = s(text).toUpperCase();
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
function statedQuantities(pages){
  var out = [], seen = {};
  var put = function(o){ var k = o.kind + '|' + (o.kind === 'building' ? '' : o.scope || '') + '|' + o.qty + '|' + o.unit, x = seen[k];
    if (x) { if (x.refs.indexOf(o.ref) < 0) x.refs.push(o.ref); if (!x.scope && o.scope) { x.scope = o.scope; x.quote = o.quote; } return; }   /* the same number printed twice = counted once */
    o.refs = [o.ref]; seen[k] = o; out.push(o); };
  arr(pages).forEach(function(pg){
    var sheet = s(pg.sheet) || 'plans';
    s(pg.text).split(/\n+/).forEach(function(line){
      var L = line.replace(/\s+/g, ' ').trim(); if (L.length < 5 || L.length > 400) return;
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
  /* the GC block (precon / mobilization / demob) on a commercial set: civil / structural / MEP sheets, a scope template, or the caller says so */
  if (o.commercial || out.length || sh.some(function(x){ return /^(C|S|M|E|P|FP)$/.test(s(x.disc)); }) || st.some(function(q){ return q.kind === 'building'; })) out.unshift('gc');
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

/* ── 1. the scope sell-price book ── an entry: { scope, desc, kind: 'lump' | 'unit', qty, unit, sell (the line's amount), unitSell,
   job, jobName, date, estId, src } — kept newest first, ≤ 3000 ── */
var BOOK_KEY = 'gc_autotakeoff_scopebook';   /* the gc_autotakeoff prefix: staff-only (autotakeoff-core isInternalKey), never a portal */
var SKIP_LINE = /\b(sub-?total|total|tax|deposit|retainage|balance|payment|discount|grand|draw|invoice|amount\s+due|price\s+valid|terms)\b/i;
/* a sent proposal's words → its priced lines ("Metal building erection ...... $12,345.00", "Parking 43,560 SF @ $4.10/SF") */
function proposalLines(text){
  var out = [];
  s(text).split(/\n+/).forEach(function(line){
    var L = line.replace(/\s+/g, ' ').trim(), m = /^(.{3,400}?)[\s.\-–—:]*\$\s?(\d{1,3}(?:,\d{3})+(?:\.\d{2})?|\d+(?:\.\d{2})?)\s*$/.exec(L); if (!m) return;
    var desc = m[1].replace(/[\s.\-–—:]+$/, '').trim(), sell = num(m[2]); if (!(sell > 0) || SKIP_LINE.test(desc) || desc.length < 3) return;
    var u = new RegExp(Q_NUM + '\\s*(' + Q_SF + '|L\\.?F\\.?|S\\.?Y\\.?|C\\.?Y\\.?|EA|AC(?:RES?)?)\\b', 'i').exec(desc), at = /@\s*\$\s?(\d+(?:\.\d+)?)\s*\/?\s*(SF|LF|SY|CY|EA|AC)?/i.exec(desc);
    var qty = u ? num(u[1]) : null, unit = u ? unitTxt(u[2]) : 'LS';
    out.push({ desc: desc.replace(/@\s*\$\s?[\d.,]+\s*\/?\s*\w*/, '').trim().slice(0, 160), sell: sell, qty: qty, unit: unit, unitSell: qty > 0 ? r2(at ? num(at[1]) : sell / qty) : null, kind: qty > 0 ? 'unit' : 'lump' });
  });
  return out;
}
/* an estimate's lines → the customer-facing amount of each line (only an amount the estimate states — never cost × a guessed markup) */
function linesFromEstimate(est){
  var e = est || {}, L = arr(e.lines).length ? e.lines : arr(e.items).length ? e.items : arr(e.lineItems).length ? e.lineItems : arr(e.rows);
  var mult = num(e.markupMult || (e.settings && e.settings.markupMult));
  return arr(L).map(function(l){
    if (!l || typeof l !== 'object') return null;
    var desc = s(l.desc || l.name || l.item || l.description), qty = num(l.qty), sell = num(l.charge != null ? l.charge : l.sell != null ? l.sell : l.amount != null ? l.amount : l.total != null ? l.total : null);
    if (sell == null && l.mult && l.mult !== 'type' && num(l.mult) > 0 && num(l.cost) > 0) sell = r2(num(l.cost) * (qty || 1) * num(l.mult));   /* the line's own stated multiplier */
    if (sell == null && mult > 0 && num(l.cost) > 0) sell = r2(num(l.cost) * (qty || 1) * mult);
    if (!desc || !(sell > 0)) return null;
    var unit = unitOf(l.unit || ''), unitLine = qty > 0 && unit && !/^(LS|EA|HR|HOUR|HRS|)$/.test(unit);
    return { desc: ((l.cat && !/^general$/i.test(s(l.cat)) ? s(l.cat) + ': ' : '') + desc).slice(0, 160), sell: sell, qty: unitLine ? qty : null, unit: unitLine ? unit : 'LS', unitSell: unitLine ? r2(sell / qty) : null, kind: unitLine ? 'unit' : 'lump' };
  }).filter(Boolean);
}
/* lines of one sent proposal → book entries (each scope once as a lump sum + every per-unit line), meta { job, jobName, date, estId, src } */
function bookEntries(lines, meta){
  meta = meta || {}; var out = [], by = {};
  arr(lines).forEach(function(l){
    var sc = scopeOf(l.desc); if (!sc) return;
    var base = { scope: sc.key, job: s(meta.job), jobName: s(meta.jobName).slice(0, 80), date: s(meta.date).slice(0, 10), estId: s(meta.estId), src: s(meta.src) || 'proposal' };
    if (l.kind === 'unit' && l.unitSell > 0) out.push(Object.assign({ desc: s(l.desc).slice(0, 160), kind: 'unit', qty: l.qty, unit: unitOf(l.unit), sell: l.sell, unitSell: l.unitSell }, base));
    var g = by[sc.key] || (by[sc.key] = Object.assign({ desc: '', kind: 'lump', qty: null, unit: 'LS', sell: 0, unitSell: null, parts: [] }, base));
    g.sell = r2(g.sell + l.sell); g.parts.push(s(l.desc).slice(0, 60));
  });
  Object.keys(by).forEach(function(k){ var g = by[k]; g.desc = g.parts.slice(0, 4).join(' + ').slice(0, 160); delete g.parts; out.push(g); });
  return out;
}
function bookAdd(list, entries){
  var L = arr(list).slice();
  arr(entries).forEach(function(e){ if (!e || !e.scope || !(e.sell > 0)) return; L = L.filter(function(x){ return !(x.job === e.job && x.estId === e.estId && x.scope === e.scope && x.kind === e.kind && x.desc === e.desc); }); L.unshift(e); });
  return L.slice(0, 3000);
}
function words(t){ return low(t).replace(/[^a-z0-9]+/g, ' ').split(' ').filter(function(w){ return w.length > 2 && !/^(and|the|for|with|new|all|per|lump|sum|sf|lf|of)$/.test(w); }); }
function overlap(a, b){ var A = words(a), B = {}; words(b).forEach(function(w){ B[w] = 1; }); if (!A.length) return 0; return A.filter(function(w){ return B[w]; }).length / A.length; }
function srcText(e){ return 'from your ' + (s(e.jobName) || 'past') + ' ' + (e.src === 'estimate' ? 'estimate' : 'proposal') + (e.date ? ', ' + e.date : ''); }
/* item { item, qty, unit, scope? } + book → { mode: 'unit' | 'lump', unitPrice?, lump?, amount, source, confidence: 'high'|'medium'|'low', entry, needsApproval } | null */
function priceScope(it, book, opt){
  opt = opt || {}; var sc = it && it.scope && SCOPE[it.scope] ? SCOPE[it.scope] : scopeOf(it && it.item); if (!sc) return null;
  var c = arr(book).filter(function(e){ return e && e.scope === sc.key && e.sell > 0 && (!opt.excludeJob || (e.job !== opt.excludeJob && e.jobName !== opt.excludeJob)); });
  if (!c.length) return null;
  var rank = function(L){ return L.map(function(e){ return { e: e, o: overlap(it.item, e.desc) }; }).sort(function(a, b){ return b.o - a.o || s(b.e.date).localeCompare(s(a.e.date)); })[0]; };
  var u = unitOf(it.unit), q = +it.qty;
  if (q > 0 && u && u !== 'LS') { var bu = rank(c.filter(function(e){ return e.kind === 'unit' && unitOf(e.unit) === u && e.unitSell > 0; }));
    if (bu) return { mode: 'unit', unitPrice: r2(bu.e.unitSell), amount: r2(bu.e.unitSell * q), source: srcText(bu.e) + ' — ' + s(bu.e.desc).slice(0, 80) + ' (' + bu.e.unitSell + '/' + u + ')', confidence: bu.o >= 0.5 ? 'high' : 'medium', entry: bu.e, needsApproval: true }; }
  var bl = rank(c.filter(function(e){ return e.kind === 'lump'; })); if (!bl) return null;
  return { mode: 'lump', lump: r2(bl.e.sell), amount: r2(bl.e.sell), source: srcText(bl.e) + ' — ' + s(bl.e.desc).slice(0, 80) + ' (lump sum, labor included)', confidence: bl.o >= 0.5 ? 'medium' : 'low', note: 'a lump sum from another job — check the size before you approve', entry: bl.e, needsApproval: true };
}
var PRICE_NEEDED = 'Price needed';

/* ── review marks: ✅ sure (with its source) · ⚠ guessed or missing ── */
function markOf(it, price){
  var why = '';
  if (!it || it.qty == null) why = 'quantity missing';
  else if (it.confidence === 'blue' && s(it.ref)) why = '';
  else if (it.confidence === 'manual') why = '';
  else if (it.confidence === 'yellow') why = /^template/.test(s(it.method)) ? 'template line — confirm it is in scope' : 'measured / derived — check';
  else why = 'not sure';
  if (!why && price) { if (price.state === 'needed') why = 'price needed'; else if (price.state === 'suggested') why = 'price suggested — approve it'; }
  return why ? { mark: '⚠', why: why } : { mark: '✅', why: it.confidence === 'manual' ? 'entered by staff' : 'stated on ' + s(it.ref) };
}

return { SCOPES: SCOPES, SCOPE: SCOPE, scopeOf: scopeOf, unitOf: unitOf, readability: readability, UNREADABLE: UNREADABLE, isSentence: isSentence, normDesc: normDesc, inLegend: inLegend,
  wallSystems: wallSystems, statedQuantities: statedQuantities, TEMPLATES: TEMPLATES, TEMPLATE_NAME: TEMPLATE_NAME, templatesFor: templatesFor, templateLines: templateLines,
  BOOK_KEY: BOOK_KEY, proposalLines: proposalLines, linesFromEstimate: linesFromEstimate, bookEntries: bookEntries, bookAdd: bookAdd, priceScope: priceScope, PRICE_NEEDED: PRICE_NEEDED, overlap: overlap, markOf: markOf };
});
