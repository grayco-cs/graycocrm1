/* patch ESTFIX6 — the owner's pricing + accuracy rules for the automated estimating (owner 12/14, binding), shared by the CRM page
   (window.GCEstFix6), PlanBuilder's auto takeoff and the server (module.exports):
     A. NO price book from past estimates / proposals. Nothing here learns from, or suggests, another job's price.
     B. A price comes ONLY from GrayCo's own prices already in the CRM (Rate Book, Products, the Estimate Builder's Price Log, supplier
        quotes / price lists on file) or a MATERIAL price saved by the CRM's existing web price search (Products tab → 🔍) — always with
        its source and date. Never another job's lump sum.
     C. LABOR is never priced or guessed: a labor / install / sub-trade line is "🔎 Sub needed" (no number) and is filled by a sub's
        quote through the existing 📢 Put on bid portal → ✉️ Invite subs flow. A mixed line ("furnish and install …") splits into a
        material line (priced per B) + a labor line (Sub needed).
     D. The GC block (precon / management, mobilization, demob / clean-up) only when GrayCo is the PRIME on the bid (the lead's
        PRIMESUB role). Unknown → no GC lines, one "⚠ Are we the prime? Add GC items" toggle. GC lines are scope only — never a price.
     E. A scope line only when the plans / specs / bid documents call for it, citing its sheet / section; anything weaker (a sheet
        prefix, a CSI division with no section title, a geometry guess against the stated wall system) is a ⚠ question, not a line.
     F. Plans → the Estimate Builder's scope sections (trade heading, inclusions, exclusions / clarifications, each line citing its sheet,
        ✅ / ⚠) — written into the builder's own scope fields (scope.text / scope.inc / scope.exc), editable.
     G. scoreBench(expected, got): scope match %, quantity hits, false extras — the accuracy bench (tools/tests/test_ESTBENCH.mjs) and the
        admin 🧪 Accuracy check use the same scoring. No prices compared, ever.
   Pure: no DOM, no network. */
(function(root, f){ var M = f(); if (typeof module === 'object' && module.exports) module.exports = M; else root.GCEstFix6 = M; })(typeof self !== 'undefined' ? self : this, function(){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function r2(v){ return Math.round(v * 100) / 100; }
function norm(v){ return low(v).replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim(); }

var SUB_NEEDED = '🔎 Sub needed';
var PRICE_NEEDED = 'Price needed';

/* ── C. what a line is ── */
var MIXED_RX = /\b(furnish(ed)?\s*(and|&|\/)\s*install(ed)?|supply\s*(and|&|\/)\s*install|f\s*&\s*i|f\/i|complete\s+system|turn-?key|material\s*(and|&|\/)\s*labor|labor\s*(and|&|\/)\s*material)\b/i;
var LABOR_RX = /\b(labor|labour|install(ation|ed|ing)?|erect(ion|ing)?|hang(ing)?|tape\s*(and|&)\s*finish|finish(ing)?\s+labor|crew|subcontract(or)?|sub\b|demo(lition)?|tear[\s-]?out|haul(ing)?|clean[\s-]?up|mobiliz|demobiliz|supervision|management|pre-?con|grading|excavat|paint(ing)?\b(?!\s+(gal|gallon|5\s*gal))|apply|application|repair|patch(ing)?|service|testing|balanc(e|ing)|commission|permit|inspection|startup)\b/i;
var MATERIAL_RX = /\b(material|materials|sheets?|boards?|panels?|studs?|track|lumber|plywood|osb|batts?|rolls?|bags?|box(es)?|gal(lon)?s?|pails?|buckets?|tubes?|screws?|nails?|fasteners?|anchors?|bolts?|block|cmu\s+units?|brick|mortar|grout|rebar|wire\s+mesh|ready-?mix|concrete\s*\(cy\)|\bcy\b|asphalt\s+mix|aggregate|gravel|stone|pipe|fittings?|conduit|wire|cable|fixtures?|lamps?|tile|carpet|lvp|lvt|vct|base\s+cove|trim|casing|moulding|doors?\s+slab|hardware\s+set|kit|package|insulation\s+(roll|bag|batt)|sealant|caulk|primer|paint\s+\(gal|joint\s+compound|tape\b|corner\s+bead|membrane|shingles?|underlayment|flashing)\b/i;
/* trade scope names (a whole trade as one line) are sub-trade work */
var TRADE_RX = /^(plumbing|electrical|hvac|mechanical|fire\s+(protection|sprinkler|alarm)|roofing|drywall|framing|paint(ing)?|flooring|masonry|concrete|site\s*work|sitework|paving|landscap\w*|metal\s+building\s+erection|eifs|stucco|insulation|acoustic(al)?\s+ceilings?|ceilings?|doors?\s*(and|&)\s*hardware|windows?|storefront|glazing|casework|cabinets|specialties|demolition|general\s+conditions?)(\s*(—|-|:).*)?$/i;
function kindOf(desc, type){
  var d = s(desc), t = low(type);
  if (t === 'labor' || t === 'sub') return 'labor';
  if (MIXED_RX.test(d)) return 'mixed';
  if (/\bgc\b|general\s+conditions?|pre-?con(struction)?|project\s+management|\bmobiliz|\bdemobiliz|final\s+clean/i.test(d)) return 'gc';
  var lab = LABOR_RX.test(d), mat = MATERIAL_RX.test(d) || t === 'material' || t === 'equipment';
  if (TRADE_RX.test(d) && !MATERIAL_RX.test(d)) return 'labor';
  if (lab && mat) return t === 'material' && !/\binstall|\berect|\blabor/i.test(d) ? 'material' : 'mixed';
  if (lab) return 'labor';
  if (mat) return 'material';
  return t === 'material' ? 'material' : 'labor';   /* not sure → never priced (a sub quote fills it) */
}
/* a mixed line → [material part, labor part] (ids suffixed) */
function split(line){
  var l = line || {}, base = s(l.desc).replace(/\s*—\s*price needed$/i, '').replace(MIXED_RX, '').replace(/\s+/g, ' ').replace(/^[\s,–—-]+|[\s,–—-]+$/g, '') || s(l.desc);
  var m = Object.assign({}, l, { id: s(l.id) ? l.id + '_m' : '', desc: base + ' — material', type: 'material', kind: 'material', splitFrom: s(l.desc) });
  var b = Object.assign({}, l, { id: s(l.id) ? l.id + '_l' : '', desc: base + ' — labor / install', type: 'sub', kind: 'labor', cost: 0, splitFrom: s(l.desc) });
  return [m, b];
}

/* ── B. allowed price sources ── an entry: { desc, cost, unit, from, date?, store?, type? } ── */
var ALLOWED_FROM = /^(rate book|products?|price log|supplier quote|supplier price list|price list|web price search|catalog|typed)/i;
function allowed(e){ return !!(e && +e.cost > 0 && ALLOWED_FROM.test(s(e.from)) && low(e.type) !== 'labor' && !/^(past|job|proposal|estimate|scope book|sent)/i.test(s(e.from))); }
function srcLabel(e){
  var d = s(e.date || e.updatedAt || e.priceDate || e.at).slice(0, 10);
  return s(e.from).replace(/^./, function(c){ return c.toUpperCase(); }) + (s(e.store) ? ' (' + s(e.store) + ')' : '') + ' — ' + s(e.desc).slice(0, 80) + (d ? ', ' + d : ', date not recorded');
}
function cleanBook(book){
  return arr(book).filter(allowed).map(function(e){ return { desc: s(e.desc).slice(0, 120), cost: r2(+e.cost), unit: s(e.unit).slice(0, 20), cat: s(e.cat).slice(0, 40), type: s(e.type) || 'material', from: s(e.from).slice(0, 30), date: s(e.date || e.updatedAt || e.priceDate || e.at).slice(0, 10), store: s(e.store).slice(0, 40) }; });
}

/* ── C + B. the 🤖 auto-estimate lines after the reader matched them to the book (planscope.js aeClean) ──
   line: { desc, cost, qty, unit, cat, type, book (matched desc), from, date, priceNeeded, qtyStated } → lines with
   { kind, subNeeded, priceSrc, mark, markWhy } — labor never carries a price; a mixed line is split. */
function classify(lines){
  var out = [];
  arr(lines).forEach(function(l0){
    var l = Object.assign({}, l0), d0 = String(l.desc || '').replace(/\s*—\s*price needed$/i, ''), k = l.kind || (/^(labor|sub)$/i.test(s(l.aiType)) && !MIXED_RX.test(d0) ? 'labor' : kindOf(d0, l.type));
    if (k === 'mixed') { split(l).forEach(function(p){ p.cost = p.kind === 'labor' ? 0 : l.cost; p.priceNeeded = p.kind === 'labor' ? true : l.priceNeeded; out.push(finish(p, p.kind)); }); return; }
    out.push(finish(l, k));
  });
  return out;
}
function finish(l, k){
  l.kind = k;
  l.desc = s(l.desc).replace(/\s*—\s*price needed$/i, '');
  if (k === 'labor' || k === 'gc') {   /* never priced: a sub quote (or, for a GC line, staff) fills it */
    l.cost = 0; l.priceNeeded = true; l.subNeeded = k === 'labor'; l.type = k === 'labor' ? 'sub' : (l.type === 'labor' ? 'other' : l.type || 'other'); l.priceSrc = null;
    l.mark = '⚠'; l.markWhy = k === 'labor' ? SUB_NEEDED : 'GC line — scope only; staff price it';
    return l;
  }
  if (!(+l.cost > 0) || l.priceNeeded) { l.cost = 0; l.priceNeeded = true; l.priceSrc = null; l.mark = '⚠'; l.markWhy = PRICE_NEEDED + ' — not in your Rate Book / Products / Price Log; 🔍 find a material price'; return l; }
  l.priceSrc = { from: s(l.from) || 'rate book', label: s(l.srcLabel) || srcLabel({ from: l.from || 'rate book', desc: l.book || l.desc, date: l.date, store: l.store }), date: s(l.date).slice(0, 10) };
  l.mark = l.qtyStated === false ? '⚠' : '✅'; l.markWhy = l.qtyStated === false ? 'quantity not stated — check' : 'material price: ' + l.priceSrc.label;
  return l;
}

/* ── D. the GC block, by the bid role ── role: 'prime' | 'sub' | '' ── */
var GC_LINES = [['precon', 'Preconstruction / project management'], ['mobilization', 'Mobilization'], ['demob', 'Demobilization & final clean-up']];
function gcDecision(role){ var r = low(role); return { add: r === 'prime', ask: r !== 'prime' && r !== 'sub', role: r === 'prime' || r === 'sub' ? r : '' }; }
var GC_ASK = '⚠ Are we the prime? Add GC items';
function gcLines(){ return GC_LINES.map(function(x){ return { scope: x[0], desc: x[1], kind: 'gc', qty: 1, unit: 'LS', cost: 0, priceNeeded: true, subNeeded: false, type: 'other', cat: 'General conditions', mark: '⚠', markWhy: 'GC line — scope only; staff price it', ref: 'GrayCo is the prime on this bid' }; }); }

/* ── E. evidence ── */
var NEG_RX = /\b(by\s+others|by\s+owner|by\s+tenant|by\s+(the\s+)?(pemb|metal\s+building)\s+(supplier|manufacturer)|n\.?i\.?c\.?|not\s+in\s+(the\s+)?contract|not\s+included|existing\s+to\s+remain|\(e\)|future|ofoi|ofci|alternate\s+only|no\s+(?:[a-z'\/&-]+\s+){0,3}(?:work|scope)|for\s+reference\s+only|not\s+in\s+(?:this|the)\s+(?:contract|scope)|not\s+part\s+of\s+(?:this|the)\s+(?:contract|work|scope)|owner[\s-]+(?:furnished|supplied|provided)|excluded)\b/i;   /* patch SCOPEACC: "NO ROOFING WORK", "ARCHITECTURAL: NO WORK", "FOR REFERENCE ONLY", "OWNER FURNISHED" */
/* patch SCOPEACC: "EXISTING HVAC SYSTEM TO REMAIN" / "(E) DOORS AND FRAMES TO REMAIN" — kept work, not ours (removal lines are demolition, not this) */
var REMAIN_RX = /\b(existing|\(e\))[^\n]{0,60}\bto\s+remain\b/i;
function notOurs(t){ return NEG_RX.test(s(t)) || REMAIN_RX.test(s(t)); }
var EXIST_RX = /\bexisting\b[^\n]{0,60}\bto\s+(remain|be\s+removed)\b|\b(remove|removal\s+of|demo(lish)?|tear[\s-]?out|dispose\s+of)\b[^\n]{0,40}\bexisting\b|\bexisting\b[^\n]{0,40}\b(removed|demolished)\b/i;
function negated(t){ return NEG_RX.test(s(t)) || EXIST_RX.test(s(t)); }
/* a stated wall system that rules out stud + gypsum walls unless the documents say gyp / drywall / studs */
var GYP_RX = /\b(gyp(sum)?\s*(board|bd)?|gwb|drywall|sheetrock|(metal|wood|steel)\s+studs?|stud\s+(wall|partition)|2x[46]\s+studs?)\b/i;
function statesGyp(text){ return s(text).split(/\n+/).some(function(l){ return GYP_RX.test(l) && !negated(l); }); }
/* explicit material / work callouts on a sheet (a wall section, a general note, a scope of work) → the master trade names they call for.
   Strong evidence only — the words name the work ("2X4 WOOD STUDS", "1/2\" GYPSUM BOARD", "60 MIL TPO"); never a guess from a sheet number. */
var CALLOUTS = [
  ['Metal framing', /\b(METAL|STEEL|LIGHT[\s-]GAUGE)\s+STUDS?\b|\bCOLD[\s-]FORMED\s+(METAL\s+)?FRAMING\b/i],
  ['Framing (wood)', /\b(2X\d{1,2}|WOOD)\s+(STUDS?|RAFTERS|JOISTS)\b|\b(ROOF|FLOOR)\s+TRUSSES\b|\bLVL\b|\bENGINEERED\s+(WOOD\s+)?JOISTS?\b/i],
  ['Drywall', GYP_RX_ONLY = /\b(GYP(SUM)?\.?\s*(BOARD|BD)\b|GWB\b|DRYWALL\b|SHEETROCK\b)/i],
  ['Insulation', /\bR-?\d{1,2}\b[^\n]{0,30}\b(BATT|INSUL)|\bBATT\s+INSUL|\bSPRAY\s+FOAM\s+INSUL|\bRIGID\s+INSUL|\b(SOUND|ACOUSTIC(AL)?)\s+(ATTENUATION\s+)?BATTS?\b/i],   /* patch SCOPEACC: + sound batts */
  ['TPO roofing', /\bTPO\b/i], ['EPDM roofing', /\bEPDM\b/i], ['Shingle roofing', /\bSHINGLES?\b/i], ['Metal roofing', /\bSTANDING\s+SEAM\b/i],
  ['Fiber cement siding', /\b(FIBER\s*CEMENT|HARDIE)\b[^\n]{0,20}\bSIDING\b|\bLAP\s+SIDING\b/i], ['Vinyl siding', /\bVINYL\s+SIDING\b/i],
  ['Concrete', /\b\d+"\s*(THICK\s+)?(CONC(RETE)?\.?\s+)?SLAB(\s+ON\s+GRADE)?\b|\bCONC(RETE|\.)?\s+(SLAB|FOOTINGS?|FOUNDATIONS?|SIDEWALKS?|STOOP|PIERS?)\b|\bSLAB\s+ON\s+GRADE\b/i],
  ['Gutters', { test: function(t){ return /\bGUTTERS?\b|\bDOWNSPOUTS?\b/i.test(s(t).replace(/CURB (AND|&) GUTTERS?\b/gi, 'CURB ')); } }],   /* a road's curb and gutter is none; no look-behind (older iPhones) */
  ['Demolition', /\bDEMOLISH\b|\bDEMOLITION\b/i],
  /* patch SCOPEACC (the labelled benchmark, owner 12/16): the plain words a sheet uses for the other trades — each names the WORK, never a
     sheet number; a line that gives the work to others is skipped (callouts() → negated) */
  ['Flooring', /\b(LUXURY\s+VINYL|LVP|LVT|VCT|SHEET\s+VINYL|CARPET(\s+TILE)?|RESILIENT\s+(FLOORING|BASE)|RUBBER\s+BASE|HARDWOOD\s+FLOOR(ING)?|EPOXY\s+FLOOR(ING)?)\b/i],
  ['Tile', /\b(CERAMIC|PORCELAIN|QUARRY|MOSAIC)\s+TIL(E|ING)\b|\bTILE\s+(BACKSPLASH|SURROUND|SHOWER)\b/i],
  ['Paint', /\bPATCH\s+(AND|&)\s+PAINT\b|\b(RE)?PAINT\s+(ALL|NEW|EXISTING|WALLS?|CEILINGS?|TRIM|EXTERIOR|INTERIOR)\b|\b(INTERIOR|EXTERIOR)\s+PAINT(ING)?\b/i],
  ['Cabinets', /\b(CABINETS?|CASEWORK|MILLWORK|COUNTERTOPS?|VANIT(Y|IES))\b/i],
  ['Windows & doors', /\b(STOREFRONT|CURTAIN\s*WALL|OVERHEAD\s+(COILING\s+)?DOORS?|ROLL[\s-]?UP\s+DOORS?|HOLLOW\s+METAL\s+(DOORS?|FRAMES?)|DOOR\s+HARDWARE|(VINYL|ALUMINUM|WOOD|CLAD)\s+WINDOWS?)\b|\b(NEW|REPLACE(MENT)?)\s+(EXTERIOR\s+|INTERIOR\s+|ENTRY\s+)?(DOORS?|WINDOWS?)\b/i],
  ['HVAC', /\b(DUCTWORK|FLEX\s+DUCT|ROOFTOP\s+UNITS?|RTU-\d+|VAV\s+BOX(ES)?|DIFFUSERS?|AIR\s+HANDL(ER|ING)\s+UNITS?|CONDENSING\s+UNITS?|SPLIT\s+SYSTEM|TEST\s+AND\s+BALANCE|EXHAUST\s+FANS?)\b/i],
  ['Plumbing', /\b(TUB\s+AND\s+VALVE|(ACRYLIC|CAST\s+IRON|SOAKING|ALCOVE)\s+TUB|SHOWER\s+VALVES?|TOILETS?|(KITCHEN|MOP|SERVICE|BAR)\s+SINKS?|NEW\s+SINKS?|WATER\s+HEATERS?|PLUMBING\s+FIXTURES?|RESTROOM\s+FIXTURES|WATER\s+CLOSETS?|DOMESTIC\s+WATER|WASTE\s+(AND\s+VENT\s+)?PIPING|GAS\s+PIPING|FLOOR\s+DRAINS?)\b/i],
  ['Electrical', /\b(RECEPTACLES?|NEW\s+PANEL|PANEL\s+[A-Z]{1,3}-?\d|\d{2,4}\s?A\s+(SERVICE|PANEL)|ELECTRICAL\s+SERVICE|LIGHT\s+FIXTURES?|(LED|RECESSED)\s+(LIGHTS?|FIXTURES?|TROFFERS?|DOWNLIGHTS?)|DEDICATED\s+CIRCUITS?|FEEDERS?)\b/i],
  ['Fire protection', /\b(FIRE\s+SPRINKLERS?|SPRINKLER\s+(SYSTEM|HEADS?|PIPING)|WET[\s-]PIPE|DRY[\s-]PIPE|NFPA\s+13|STANDPIPES?|FIRE\s+PUMP)\b/i],
  ['Metal buildings (pre-engineered)', /\bPRE-?ENGINEERED\s+METAL\s+BUILDING\b|\bMETAL\s+BUILDING\s+(SYSTEM|PACKAGE)\b/i],
  ['Sitework', /\b(STRIP\s+TOPSOIL|CUT\s+AND\s+FILL|MASS\s+GRADING|FINE\s+GRADING|SILT\s+FENCE|EROSION\s+CONTROL)\b/i],
  ['Paving & asphalt', /\b(ASPHALT\s+(PAVING|PAVEMENT|PARKING)|NEW\s+ASPHALT|MILL\s+AND\s+OVERLAY)\b/i],
  ['Masonry (CMU / brick)', /\b(\d+"\s*)?CMU\s+WALLS?\b|\bBRICK\s+VENEER\b|\bSTONE\s+VENEER\b/i],
  ['Acoustic ceilings', /\bACOUSTICAL?\s+(CEILING|PANEL)S?\b|\bSUSPENDED\s+(CEILING|GRID)\b|\bLAY-?IN\s+(CEILING\s+)?PANELS?\b|\bCEILING\s+TILES?\b/i]
];
var GYP_RX_ONLY;
function callouts(line){ var L = s(line); if (!L || L.length > 220 || negated(L)) return []; return CALLOUTS.filter(function(c){ return c[1].test(L); }).map(function(c){ return c[0]; }); }
var SOW_HEAD = /^\s*(SCOPE\s+OF\s+(THE\s+)?WORK|WORK\s+INCLUDED|THE\s+WORK\s+(INCLUDES|CONSISTS\s+OF)|BASE\s+BID(\s+SCOPE)?|SUMMARY\s+OF\s+WORK)\b/i;
var SOW_END = /^\s*(PROPOSALS?|BIDS?\s+(ARE|SHALL|DUE)|SUBMIT|SUBMITTAL|SCHEDULE\b|INSURANCE|GENERAL\s+CONDITIONS|SPECIAL\s+CONDITIONS|DUE\s|QUESTIONS|CONTACT|ALTERNATES?|EXCLUSIONS|PAYMENT|BONDS?)\b/i;
/* a page's SCOPE OF WORK block → its lines (each one a candidate inclusion, cited to the page) */
function scopeOfWork(text){
  var L = s(text).split(/\n+/).map(function(x){ return x.replace(/\s+/g, ' ').trim(); }), out = [], on = false, n = 0;
  for (var i = 0; i < L.length; i++) {
    if (SOW_HEAD.test(L[i])) { on = true; n = 0; var rest = L[i].replace(SOW_HEAD, '').replace(/^[\s:.-]+/, ''); if (rest.length > 6) out.push(rest); continue; }
    if (!on) continue;
    if (SOW_END.test(L[i]) || ++n > 20) { on = false; continue; }
    if (L[i].length >= 6) out.push(L[i].replace(/^[\s\d.)•-]+/, ''));
  }
  return out.slice(0, 40);
}
/* a draft / line has a citation? */
function cited(x){ return !!s(x && (x.ref || x.source || x.sheet)); }

/* ── F. the Estimate Builder's scope sections from the Plans → Scopes drafts ──
   drafts: [{ trade, inclusions:[{text, ref}], exclusions:[{text, ref}], counts:[{item, qty, unit, source, conf}], question?, why?, skip? }]
   → { text, inc, exc, questions, n } — the owner's style: a TRADE heading, then lines; each line ✅ (cited) or ⚠ (no source / a question). */
/* patch COUNTSTOP: the takeoff's gate (autotakeoff-core.js): what may leave a plans draft */
function AC(){ return typeof module === 'object' && module.exports ? require('./autotakeoff-core.js') : (typeof self !== 'undefined' ? self : this).GCAutoTakeoffCore; }
/* a line staff typed (own, or an old draft that staff edited, without a sheet) is not touched */
function outLine(x, d){ x = typeof x === 'string' ? { text: x } : x || {}; return AC().gate('words', { text: x.text, quote: !!x.quote, typed: !!(x.own || x.rule || s(x.ref) === '⚙ rule' || (!x.by && !x.quote && !s(x.ref) && d && d.editedAt)) }); }
function lineOut(x, d){ var ref = AC().gate('words', { text: x.ref || x.source, ref: true }); return (ref && ref !== '⚙ rule' ? '✅ ' : x.rule ? '✅ ' : '⚠ ') + outLine(x, d) + (ref && ref !== '⚙ rule' ? ' (' + ref + ')' : x.rule ? ' (your scope rule)' : ' (no sheet cited — check)'); }
function scopeSections(drafts, opt){
  opt = opt || {}; var T = [], I = [], X = [], Q = [], n = 0;
  arr(drafts).forEach(function(d){
    if (!d || !s(d.trade)) return;
    if (d.question) { Q.push('⚠ ' + s(d.trade) + ': ' + (s(d.why) || 'not called for clearly by the documents — is it in our scope?')); return; }
    if (d.skip) return;
    var head = s(d.trade).toUpperCase(), inc = arr(d.inclusions), exc = arr(d.exclusions), cs = arr(d.counts).filter(function(c){ return c && c.qty != null && (c.conf === 'stated' || c.conf === 'derived'); });
    if (!inc.length && !cs.length && !exc.length) { Q.push('⚠ ' + s(d.trade) + ': named on ' + (arr(d.refs).map(function(r){ return r.ref; }).slice(0, 3).join(', ') || 'the documents') + ' — no inclusions read; what is in our scope?'); return; }
    n++;
    T.push(head);
    inc.forEach(function(x){ T.push('  ' + lineOut(x, d)); });
    cs.forEach(function(c){ if (AC().gate('count', c) == null) { T.push('  ⚠ ' + AC().gate('words', { text: c.item, name: true }) + ': count on the drawings (' + AC().gate('words', { text: c.source, ref: true }) + ')'); return; } T.push('  ' + (c.conf === 'stated' ? '✅ ' : '⚠ ') + s(c.item) + ': ' + c.qty + (c.unit ? ' ' + s(c.unit) : '') + ' (' + s(c.source) + (c.conf === 'derived' ? ', added up — check' : '') + ')'); });
    T.push('');
    inc.forEach(function(x){ I.push(head + ' — ' + lineOut(x, d)); });
    exc.forEach(function(x){ X.push(head + ' — ' + lineOut(x, d)); });
  });
  arr(opt.questions).forEach(function(q){ Q.push('⚠ ' + s(q.text || q)); });
  if (opt.gcAsk) Q.push(GC_ASK + ' (the bid role is not set on the lead)');
  if (Q.length) { X.push('CLARIFICATIONS / QUESTIONS (answer before the bid goes out):'); Q.forEach(function(q){ X.push(q); }); }
  return { text: T.join('\n').trim(), inc: I.join('\n'), exc: X.join('\n'), questions: Q, n: n };
}

/* ── G. scoring (scope names + stated quantities; never a price) ──
   expected: { scopes: ['Metal building', …], quantities: [{ what, qty, unit }] }   got: { scopes: [names], quantities: [{ item, qty, unit }] } */
var SYN = [['metal building', /metal\s+build|pre-?engineered|pemb/], ['masonry', /masonry|cmu|block|brick/], ['sitework', /site\s*work|sitework|earthwork|grading|civil/], ['paving', /pav|asphalt|parking/],
  ['eifs', /eifs|stucco/], ['roofing', /roof/], ['drywall', /drywall|gyp|sheetrock/], ['framing', /fram|stud/], ['concrete', /concrete|slab|footing|foundation/], ['electrical', /electric|lighting/],
  ['plumbing', /plumb/], ['hvac', /hvac|mechanical/], ['fire', /fire\s+(prot|sprink|alarm)|sprinkler/], ['demolition', /demo/], ['paint', /paint/], ['flooring', /floor|carpet|lvp|lvt|vct/],
  ['ceilings', /ceiling|acoust/], ['windows', /window|storefront|glaz/], ['doors', /door|hardware/], ['insulation', /insulat/], ['cabinets', /cabinet|casework|millwork/], ['gc', /general\s+cond|precon|mobiliz|gc\b/], ['tile', /\btile\b/], ['specialties', /specialt|toilet\s+acc/], ['siding', /siding/], ['gutters', /gutter|downspout/]];
function key(name){ var n = low(name); for (var i = 0; i < SYN.length; i++) if (SYN[i][1].test(n)) return SYN[i][0]; return norm(name); }
function scoreBench(expected, got){
  var E = {}, G = {}; arr(expected && expected.scopes).forEach(function(x){ E[key(x)] = s(x); }); arr(got && got.scopes).forEach(function(x){ G[key(x)] = s(x); });
  var ek = Object.keys(E), gk = Object.keys(G), hit = ek.filter(function(k){ return G[k] != null; }), extra = gk.filter(function(k){ return E[k] == null; }), miss = ek.filter(function(k){ return G[k] == null; });
  var eq = arr(expected && expected.quantities), gq = arr(got && got.quantities);
  var qh = eq.filter(function(q){ return gq.some(function(g){ return +g.qty === +q.qty && low(g.unit).replace(/[^a-z]/g, '') === low(q.unit).replace(/[^a-z]/g, ''); }); });
  return { scopePct: ek.length ? Math.round(hit.length / ek.length * 100) : 100, scopeHits: hit.length, scopeTotal: ek.length, missing: miss.map(function(k){ return E[k]; }), falseExtras: extra.map(function(k){ return G[k]; }),
    qtyHits: qh.length, qtyTotal: eq.length, qtyPct: eq.length ? Math.round(qh.length / eq.length * 100) : 100 };
}
/* a proposal's scope lines (words only — any amount is dropped before it is read) → scope names */
function proposalScopes(text){
  var out = [];
  s(text).split(/\n+/).forEach(function(line){
    var L = line.replace(/(?:US)?\$\s?[\d,]+(?:\.\d+)?/g, ' ').replace(/[.\s–—-]{3,}/g, ' ').replace(/\s+/g, ' ').trim();
    if (L.length < 3 || /\b(sub-?total|total|tax|deposit|retainage|terms|valid|signature|accepted|date|proposal|thank)\b/i.test(L)) return;
    if (key(L) !== norm(L) || /\b(work|scope|install|furnish)\b/i.test(L)) out.push(L.slice(0, 120));
  });
  return out;
}

return { SUB_NEEDED: SUB_NEEDED, PRICE_NEEDED: PRICE_NEEDED, kindOf: kindOf, split: split, allowed: allowed, cleanBook: cleanBook, srcLabel: srcLabel, classify: classify,
  GC_LINES: GC_LINES, GC_ASK: GC_ASK, gcDecision: gcDecision, gcLines: gcLines, NEG_RX: NEG_RX, REMAIN_RX: REMAIN_RX, notOurs: notOurs, negated: negated, statesGyp: statesGyp, cited: cited,
  CALLOUTS: CALLOUTS, callouts: callouts, scopeOfWork: scopeOfWork, scopeSections: scopeSections, outLine: outLine, scoreBench: scoreBench, scopeKey: key, proposalScopes: proposalScopes };
});
