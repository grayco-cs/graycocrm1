/* __GC_PATCH_ESTTYPES__ — ESTIMATE JOB TYPES (patch ESTTYPES, owner 12/9).
   "The estimate builder is basically commercial right now. I need different types of jobs: estimates, prices, tools, etc. …
   restoration or residential people might be using these calculators to build estimates. It needs to handle all types of jobs:
   different tools, calculations, estimate ways for types of jobs, different margins, etc."
   • ONE config object per type (window._gcEstTypes.TYPES) — Commercial, Residential (remodel / repair), Insurance restoration,
     Roofing, New construction. Each says: its target margin (what the builder prices a NEW estimate to), its alert low (the margin
     under which the estimate shows a warning), the calculators it shows and their order, the line categories' order, the proposal
     template kind it prints with (patch PORTALTPL / PROPTERMS pick it from the estimate's job type — no new legal wording here),
     and the AI estimate guidance. Owner (12/9): targets Commercial 25 · Residential 40 · Insurance 40 · Roofing 50 · New
     construction 25; alert lows Insurance 30, all others 20; a job's own expected margin % (job.expectedMargin) replaces the alert low.
   • The builder: the picker strip at the top of 📐 Estimate (the same value as the Job info "Job type" select, which keeps its old
     values Residential / Commercial / Insurance — saved estimates read exactly as before), the summary line "Target 40% · alert below
     30%", the Calculators tab shows the type's tools (📂 Show all tools shows every one), new QUANTITY calculators (rooms, mitigation
     equipment days, demo & haul, cabinets & fixtures, roof squares by pitch & waste). PRICES ARE NEVER MADE UP: a calculator line takes
     its price from the Rate Book (or, for drying equipment, the mitigation price list), else it is added at $0 as "❓ … — price needed"
     with a "set price" button that opens the Rate Book filled in.
   • A new type is picked from the job / lead: an insurance claim → Insurance; the job's / lead's type words → Commercial / Roofing /
     New construction / Residential (_gcJobTypeOf). Saved estimates keep their margin; COMMERCIAL works exactly as before.
   • ⚙ Settings → "Estimate types" (tabs, no pop-ups): owners / executives (admin role, never names) change each type's target, alert
     low and tools; everyone else reads them. Stored in the builder settings (settings.estTypes, cloud-synced with the rest).
   • Calculator registry: _gcEstTypes.register(key, { title, mount(el), types:[…] }) plugs a calculator in per type (PlanBuilder merge,
     a new framing calculator, …).
   API: window._gcEstTypes = { TYPES, ORDER, keyOf, cfg, label, short, cur, multFor, targetFor, alertFor, autoMargin, badge, fromLead,
        typeOfRec, aiSystem, register, apply, tools, missingPrices, priceFor } */
(function(){
'use strict';
if (window.__GC_PATCH_ESTTYPES__) return; window.__GC_PATCH_ESTTYPES__ = true;
var W = window, D = document;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function num(v){ var n = parseFloat(s(v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x != null; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function r1(v){ return Math.round(num(v) * 10) / 10; }
function r2(v){ return Math.round(num(v) * 100) / 100; }
function warn(e){ try { console.warn('[GC ESTTYPES]', e && e.message || e); } catch (x) {} }
function $(id){ return D.getElementById(id); }
/* the builder's own globals (classic-script lets) */
function G(name){ try { switch (name) {
  case 'lines': return typeof lines !== 'undefined' ? lines : null;                 // eslint-disable-line no-undef
  case 'rates': return typeof rates !== 'undefined' ? rates : [];                   // eslint-disable-line no-undef
  case 'settings': return typeof settings !== 'undefined' ? settings : null;        // eslint-disable-line no-undef
  case 'slot': return (typeof openSlots !== 'undefined' && typeof activeSlot !== 'undefined') ? openSlots[activeSlot] : null;   // eslint-disable-line no-undef
  case 'jobMult': return typeof jobMult !== 'undefined' ? jobMult : 'mat';          // eslint-disable-line no-undef
  case 'useOvr': return typeof useOvr !== 'undefined' ? !!useOvr : false;           // eslint-disable-line no-undef
  case 'estimates': return typeof estimates !== 'undefined' ? estimates : null;   // eslint-disable-line no-undef
  case 'cc2': return typeof cc2 !== 'undefined' ? cc2 : null;                       // eslint-disable-line no-undef
} } catch (e) {} return null; }
function setJobMult(m){ try { jobMult = m; } catch (e) { warn(e); } }             // eslint-disable-line no-undef
function multOfPct(p){ return Math.round(1e4 / (1 - p / 100)) / 1e4; }
function isAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }

/* ── the tools (calculator cards) — existing cards are found by their title ── */
var TOOL = [
  ['rooms', 'Rooms — floor / wall / ceiling SF, perimeter (new)', null],
  ['mitig', 'Mitigation equipment days (new)', null],
  ['demo', 'Demo & haul (new)', null],
  ['cabfix', 'Cabinets & fixtures (new)', null],
  ['roofsq', 'Roof squares — pitch & waste (new)', null],
  ['roofm', '🏠 Roof from address', null],
  ['uni', 'Universal calculator', /^Universal calculator/i],
  ['drywall', 'Drywall', /^Drywall/i],
  ['framing', 'Framing', /^Framing/i],
  ['act', 'ACT ceiling grid + tile', /^ACT Ceiling/i],
  ['paint', 'Paint', /^Paint calculator/i],
  ['flooring', 'Flooring', /^Flooring/i],
  ['tile', 'Tile', /^Tile estimate/i],
  ['frp', 'FRP', /^FRP/i],
  ['plywood', 'Plywood / decking sheets', /^Plywood/i],
  ['crew', 'Crew day rate', /^Crew day rate/i],
  ['insulation', 'Insulation', /^Insulation/i],
  ['metalbldg', 'Metal building install', /^Metal building/i],
  ['concrete', 'Concrete', /^Concrete/i],
  ['windows', 'Windows', /^Windows/i],
  ['doors', 'Doors', /^Door calculator/i],
  ['stucco', 'Stucco', /^Stucco/i],
  ['travel', 'Travel & lodging', /^Travel/i],
  ['gutters', 'Gutters & downspouts', /^Gutters/i],
  ['masonry', 'Masonry', /^Masonry/i],
  ['tpo', 'TPO roofing', /^TPO/i],
  ['trim', 'Trim / fascia / soffit', /^Trim/i],
  ['granite', 'Granite / stone counters', /Granite/i]
];
var TOOL_LABEL = {}; TOOL.forEach(function(t){ TOOL_LABEL[t[0]] = t[1]; });
var OLD_TOOLS = ['roofm', 'uni', 'drywall', 'framing', 'act', 'paint', 'flooring', 'tile', 'frp', 'plywood', 'crew', 'insulation', 'metalbldg', 'concrete', 'windows', 'doors', 'stucco', 'travel', 'gutters', 'masonry', 'tpo', 'trim', 'granite'];
var CATS0 = ['Drywall', 'Framing', 'Paint', 'Flooring', 'Siding', 'Roofing', 'HVAC', 'Electrical', 'Plumbing', 'Concrete', 'Masonry', 'Windows & Doors', 'Gutters', 'Insulation', 'Ceilings', 'Tile & Bath', 'Cabinets', 'Landscaping', 'Demolition', 'Sub', 'General'];

/* ── THE CONFIG: one object per type (the value is what the builder stores in estimate.jobType) ── */
var TYPES = {
  'Commercial': { key: 'Commercial', label: 'Commercial', short: 'Commercial', tpl: 'commercial', target: 25, alert: 20, bidCats: [],
    tools: OLD_TOOLS.slice(), cats: CATS0.slice(), proposal: 'Commercial proposal (unchanged): GC / subcontractor terms, bond exclusion, retainage where the job has it.',
    plain: false, ai: '' },
  'Residential': { key: 'Residential', label: 'Residential (remodel / repair)', short: 'Residential', tpl: 'residential', target: 40, alert: 20, bidCats: [],
    tools: ['rooms', 'demo', 'drywall', 'paint', 'flooring', 'tile', 'trim', 'cabfix', 'granite', 'doors', 'windows', 'insulation', 'framing', 'plywood', 'gutters', 'uni', 'crew'],
    cats: ['Demolition', 'Drywall', 'Paint', 'Flooring', 'Tile & Bath', 'Cabinets', 'Windows & Doors', 'Plumbing', 'Electrical', 'HVAC', 'Framing', 'Insulation', 'Ceilings', 'Siding', 'Roofing', 'Gutters', 'Concrete', 'Masonry', 'Landscaping', 'Sub', 'General'],
    proposal: 'Homeowner proposal: plain language, the customer portal, no GC / retainage / bond wording.', plain: true,
    ai: 'This is a RESIDENTIAL remodel / repair estimate for a homeowner. GrayCo is a licensed contractor in Memphis / Shelby County TN. Think room by room: demolition and haul, drywall, paint, flooring, trim, cabinets, counters, fixtures, doors and windows.' },
  'Insurance': { key: 'Insurance', label: 'Insurance restoration', short: 'Insurance', tpl: 'insurance', target: 40, alert: 30, bidCats: [],
    tools: ['mitig', 'demo', 'rooms', 'drywall', 'paint', 'flooring', 'trim', 'insulation', 'cabfix', 'tile', 'roofsq', 'roofm', 'framing', 'plywood', 'uni', 'crew'],
    cats: ['Mitigation', 'Demolition', 'Drywall', 'Insulation', 'Paint', 'Flooring', 'Ceilings', 'Tile & Bath', 'Cabinets', 'Windows & Doors', 'Roofing', 'Gutters', 'Siding', 'Framing', 'Plumbing', 'Electrical', 'HVAC', 'Concrete', 'Masonry', 'Landscaping', 'Sub', 'General'],
    proposal: 'Insurance proposal: plain homeowner language, the deductible and insurance payment lines, direction to pay — no GC / retainage / bond wording.', plain: true,
    ai: 'This is an INSURANCE RESTORATION estimate (water / fire / mold / storm) for a homeowner and their carrier. Mitigation first (drying equipment days, antimicrobial, monitoring), then demolition and haul, then the rebuild room by room (drywall, insulation, paint, flooring, trim, cabinets). The homeowner pays the deductible; the carrier pays the rest.' },
  'Roofing': { key: 'Roofing', label: 'Roofing', short: 'Roofing', tpl: 'roofing', target: 50, alert: 20, bidCats: [],
    tools: ['roofm', 'roofsq', 'gutters', 'plywood', 'trim', 'tpo', 'demo', 'uni', 'crew', 'travel'],
    cats: ['Roofing', 'Gutters', 'Demolition', 'Siding', 'Framing', 'Sub', 'General', 'Drywall', 'Paint', 'Flooring', 'HVAC', 'Electrical', 'Plumbing', 'Concrete', 'Masonry', 'Windows & Doors', 'Insulation', 'Ceilings', 'Tile & Bath', 'Cabinets', 'Landscaping'],
    proposal: 'Roofing proposal: plain language, the roofing notes (decking at the listed price per sheet only with the owner OK); a commercial roof job keeps the commercial draws.', plain: true,
    ai: 'This is a ROOFING estimate. Work in squares (roof SF / 100) with pitch and waste: tear-off and disposal, underlayment, ice & water shield, starter, shingles, ridge cap, drip edge, vents, and decking only when stated.' },
  'New construction': { key: 'New construction', label: 'New construction', short: 'New construction', tpl: 'newcon', target: 25, alert: 20, bidCats: ['Framing'],
    tools: ['concrete', 'framing', 'plywood', 'roofsq', 'roofm', 'windows', 'doors', 'insulation', 'drywall', 'trim', 'paint', 'flooring', 'tile', 'cabfix', 'granite', 'gutters', 'masonry', 'stucco', 'uni', 'crew', 'travel'],
    cats: ['Concrete', 'Framing', 'Roofing', 'Windows & Doors', 'Siding', 'Insulation', 'Drywall', 'Ceilings', 'Paint', 'Flooring', 'Tile & Bath', 'Cabinets', 'Plumbing', 'Electrical', 'HVAC', 'Masonry', 'Gutters', 'Landscaping', 'Demolition', 'Sub', 'General'],
    proposal: 'New construction proposal: draw schedule by stage (the new-construction split), plain language.', plain: true,
    ai: 'This is a NEW CONSTRUCTION (ground-up) estimate. Go in build order: sitework and concrete, framing and sheathing, roofing, windows and doors, insulation, drywall, trim, paint, flooring, tile, cabinets and counters, fixtures.' }
};
var ORDER = ['Commercial', 'Residential', 'Insurance', 'Roofing', 'New construction'];

/* owner settings (settings.estTypes[key] = { target, alert, tools }) over the defaults */
function stored(k){ var st = G('settings'), o = st && st.estTypes && st.estTypes[k]; return o && typeof o === 'object' ? o : {}; }
function pctOk(v){ var n = parseFloat(v); return isFinite(n) && n > 0 && n < 95 ? n : null; }
function keyOf(v){
  var t = s(v); if (TYPES[t]) return t;
  if (!t) return '';
  if (/commercial|industrial/i.test(t)) return 'Commercial';
  if (/insur|restor|water|fire|claim|mold|storm|mitigat/i.test(t)) return 'Insurance';
  if (/\broof|re-?roof|shingle/i.test(t)) return 'Roofing';
  if (/new construction|new build|new home/i.test(t)) return 'New construction';
  return 'Residential';
}
function cfg(v){
  var k = keyOf(v) || 'Residential', d = TYPES[k], o = stored(k);
  var tools = Array.isArray(o.tools) ? o.tools.filter(function(x){ return TOOL_LABEL[x] || REG[x]; }) : d.tools.slice();
  Object.keys(REG).forEach(function(x){ if (!Array.isArray(o.tools) && arr(REG[x].types).indexOf(k) >= 0 && tools.indexOf(x) < 0) tools.push(x); });
  return Object.assign({}, d, { target: pctOk(o.target) || d.target, alert: pctOk(o.alert) || d.alert, tools: tools, bidCats: Array.isArray(o.bidCats) ? o.bidCats.map(s).filter(Boolean) : d.bidCats.slice(), edited: !!(o.target || o.alert || o.tools || o.bidCats) });
}
function cur(){ var el = $('ej-type'); return keyOf(el ? el.value : '') || 'Residential'; }
function label(v){ return cfg(v).label; }
function short(v){ return cfg(v).short; }

/* ── margins: the target prices a new estimate; the alert low warns ── */
function targetFor(v){
  var k = keyOf(v) || 'Residential';
  if (k === 'Commercial') { try { if (typeof _gcComPct === 'function') return _gcComPct(); } catch (e) {} return cfg(k).target; }   // eslint-disable-line no-undef
  return cfg(k).target;
}
function multFor(v){
  var k = keyOf(v) || 'Residential';
  if (k === 'Commercial') { try { if (typeof _gcComMult === 'function') return _gcComMult(); } catch (e) {} }   // eslint-disable-line no-undef
  return multOfPct(cfg(k).target);
}
function linkedJob(){ try { return typeof _gcLinkedProject === 'function' ? _gcLinkedProject() : null; } catch (e) { return null; } }   // eslint-disable-line no-undef
function alertFor(v, job){
  var k = keyOf(v) || 'Residential', j = job === undefined ? linkedJob() : job, e = j ? parseFloat(j.expectedMargin) : NaN;
  if (isFinite(e) && e > 0 && e < 100) return { pct: e, why: 'this job’s expected margin' };
  return { pct: cfg(k).alert, why: '' };
}
/* the commercial target the owner sets replaces the "$500k or less" 25 % (over $500k keeps Settings' commercial margin) */
var origDef = W._gcDefaultMargin;
if (typeof origDef === 'function' && !origDef.__et) {
  W._gcDefaultMargin = function(type, total){
    var k = keyOf(type);
    if (k === 'Commercial' && !((parseFloat(total) || 0) > 500000) && /commercial|industrial/i.test(s(type))) return cfg('Commercial').target / 100;
    if (k && k !== 'Commercial') return cfg(k).target / 100;
    return origDef.apply(this, arguments);
  };
  W._gcDefaultMargin.__et = true;
}
var autoBusy = false;
function knownDefault(m){
  if (m === 'mat' || m == null || m === '') return true;
  var x = parseFloat(m); if (!isFinite(x)) return false;
  return ORDER.some(function(k){ return k !== 'Commercial' && Math.abs(multOfPct(cfg(k).target) - x) < 1e-9; });
}
/* a NEW estimate (never saved, no draft record, margin not picked by hand) prices to its type's target */
function autoMargin(){
  try { if (!autoMargin.q) { autoMargin.q = 1; later(function(){ autoMargin.q = 0; try { syncType(); } catch (e) { warn(e); } }, 0); } } catch (e) {}   /* the builder redrew: check the type follows the job */
  if (autoBusy) return;
  var sl = G('slot'), el = $('ej-type'); if (!sl || !el) return;
  if (sl._savedEstId || sl._draftId || sl._priceByHand || sl._pinned || G('useOvr')) return;
  var k = keyOf(el.value); if (!k || k === 'Commercial') return;   /* commercial: patch MARGIN500's own rule, unchanged */
  var m = G('jobMult'), want = multFor(k);
  if (!knownDefault(m) || (m !== 'mat' && Math.abs(parseFloat(m) - want) < 1e-9)) return;
  autoBusy = true;
  try { setJobMult(want); sl.jobMult = want; try { if (typeof updJM === 'function') updJM(); } catch (e) {} try { if (typeof renderLines === 'function') renderLines(); } catch (e) {} }   // eslint-disable-line no-undef
  finally { autoBusy = false; }
}
function badge(b){
  try {
    var k = cur(); if (!b || k === 'Commercial' || G('useOvr')) return;
    var m = parseFloat(G('jobMult')); if (!isFinite(m)) return;
    var t = cfg(k).target; if (Math.abs(multOfPct(t) - m) < 1e-9) b.textContent = (W._gcEstShape ? W._gcEstShape.label(multOfPct(t)) : t + '% margin (x' + multOfPct(t) + ')') + ' — ' + short(k).toLowerCase() + ' target';
  } catch (e) {}
}
/* "Target 40% · alert below 30%" under the summary, red when the estimate is under the alert low */
var origRule = W._gcMarginRuleHTML;
if (typeof origRule === 'function' && !origRule.__et) {
  W._gcMarginRuleHTML = function(tc, tch){
    var out = ''; try { out = origRule.apply(this, arguments) || ''; } catch (e) {}
    try {
      var k = cur(), a = alertFor(k), t = targetFor(k), m = tch > 0 ? (tch - tc) / tch * 100 : null, under = m != null && m < a.pct - 0.05;
      out += '<div id="ej-type-margin" data-under="' + (under ? 1 : 0) + '" style="font-size:11px;margin-bottom:.35rem;color:' + (under ? '#b91c1c' : 'var(--text2)') + ';font-weight:' + (under ? 700 : 400) + '">' +
        esc(short(k)) + ': Target ' + r1(t) + '% · alert below ' + r1(a.pct) + '%' + (a.why ? ' (' + esc(a.why) + ')' : '') +
        (under ? ' — this estimate is at ' + r1(m) + '%, under the alert line' : '') + '</div>';
    } catch (e) { warn(e); }
    return out;
  };
  W._gcMarginRuleHTML.__et = true;
}

/* ── the type a new estimate starts on: the job, else the lead ── */
function typeOfRec(r){
  if (!r) return '';
  if (r.isInsurance === true || s(r.claimNumber) || (r.claim && typeof r.claim === 'object' && s(r.claim.number || r.claim.claimNumber))) return 'Insurance';
  var t = [r.type, r.jobType, r.leadKind, r.projectType, r.category, r.service].map(s).filter(Boolean).join(' ');
  if (r.isCommercial === true || r.commercial === true) return 'Commercial';
  return t ? keyOf(t) : '';
}
function fromLead(){
  try {
    var L = arr(W._crm && W._crm.leads); if (!L.length) return '';
    var sl = G('slot') || {}, f = sl.fields || {}, id = s(sl.leadId || f.leadId || sl.pid || f.pid);
    var hit = id ? L.filter(function(l){ return s(l.id) === id; }) : [];
    if (!hit.length) {
      var nm = low(($('ej-name') || {}).value), ad = low(($('ej-address') || {}).value);
      if (!nm && !ad) return '';
      hit = L.filter(function(l){ return l && !l.deleted && ((nm && low(l.name) === nm) || (ad && ad.length > 6 && low(l.address) === ad)); });
    }
    return hit.length === 1 ? typeOfRec(hit[0]) : '';
  } catch (e) { return ''; }
}

/* ── AI estimate: the type's guidance replaces the commercial (Division 9 specialty sub) wording; commercial unchanged ── */
function aiSystem(sp){
  var k = cur(), c = cfg(k); sp = String(sp || '');
  if (k === 'Commercial' || !c.ai) return sp;
  var a = sp.indexOf('You understand GrayCo\'s standard Division 9'), b = sp.indexOf('extract every line item across all tabs.');
  if (a >= 0 && b > a) sp = sp.slice(0, a) + sp.slice(b + 'extract every line item across all tabs.'.length);
  sp = sp.replace(/GrayCo is a Division 9 specialty contractor[^\n]*?Memphis\/Shelby County TN\./, c.ai);
  sp = sp.replace(/- Include realistic exclusions for a specialty sub[^\n]*/, '- Write plain homeowner language. No GC, retainage, bond or CSI-division wording.');
  sp += '\n- PRICES: use ONLY rate book costs. When no rate book entry fits, set cost 0 and put "price needed" in calcNote — never guess a price.';
  return sp;
}

/* ── calculator registry (other patches / PlanBuilder plug in here) ── */
var REG = {};
function register(key, def){ key = s(key); if (!key || !def) return false; REG[key] = def; TOOL_LABEL[key] = s(def.title) || key; later(apply, 0); return true; }

/* ── prices: Rate Book first; drying equipment also the mitigation price list; else "set price" ── */
var UNIT_RX = { SHEET: /sheet/i, SF: /\bsf\b|sq\.?\s*f|square\s*f/i, LF: /\blf\b|lin|\bft\b|foot|feet/i, EA: /unit|each|\bea\b|piece|\bpc|fixture|job|load/i, DAY: /day|\bda\b|24\s*h/i, SQ: /square|\bsq\b(?!\.?\s*f)/i };
function unitOk(r, u){ var x = s(r && r.unit); if (!x) return true; return UNIT_RX[u] ? UNIT_RX[u].test(x) : true; }
function candidates(row){
  return arr(G('rates')).filter(function(r){ return r && s(r.desc) && row.rx.test(s(r.desc)) && !(row.not && row.not.test(s(r.desc))) && unitOk(r, row.unit) && (!row.cats || !s(r.cat) || row.cats.indexOf(s(r.cat)) >= 0) && (!row.types || row.types.indexOf(s(r.type) || 'material') >= 0); })
    .sort(function(a, b){ return (num(b.cost) > 0) - (num(a.cost) > 0); }).slice(0, 12);
}
function mitRates(){
  try {
    var C = W._gcClaims; if (!C || !C.p2 || !C.p2.mitigationLines) return {};
    var day = function(n){ return '2026-01-0' + n; }, eq = ['dehu', 'airmover', 'scrubber'].map(function(k){ return { kind: k, qty: 1, placedAt: day(1), removedAt: day(2) }; });
    var out = {}, base = C.p2.mitigationLines({ equipment: eq, moisture: [{ date: day(1) }] });
    var R = {}; try { var st = C.settings ? C.settings() : null; R = (st && st.drying && st.drying.rates) || {}; } catch (e) {}
    arr(base).forEach(function(l){ var k = /dehu/i.test(l.desc) ? 'dehu' : /air mover/i.test(l.desc) ? 'airmover' : /scrubber/i.test(l.desc) ? 'scrubber' : /monitor/i.test(l.desc) ? 'monitor' : ''; if (k) out[k] = num(R[k]) > 0 ? num(R[k]) : num(l.unitPrice); });
    return out;
  } catch (e) { return {}; }
}
var PICK = {};   /* calc|row → chosen rate key ('' = none) — this page only */
function rateKey(r){ return low(r.desc) + '|' + low(r.unit); }
function priceFor(calc, row){
  var C = candidates(row), want = PICK[calc + '|' + row.k];
  if (want === '') return { none: true, choices: C };
  var r = want ? C.filter(function(x){ return rateKey(x) === want; })[0] : null; r = r || C[0];
  if (r && num(r.cost) > 0) return { rate: r, cost: num(r.cost), src: 'Rate Book', choices: C };
  if (row.mit) { var m = mitRates()[row.mit]; if (m > 0) return { cost: m, src: 'mitigation price list', desc: row.label, choices: C, rate: r || null }; }
  return { rate: r || null, cost: 0, src: '', choices: C };
}

/* ── the new QUANTITY calculators ── */
var CS = { rooms: { list: [], waste: 10, coats: 2 }, mitig: { am: '', dehu: '', scrub: '', days: '', anti: '', mon: '' }, demo: {}, cabfix: {}, roofsq: { foot: '', area: '', pitch: '', waste: '', ridge: '', hip: '', valley: '', eave: '', rake: '' } };
var OFF = {};   /* calc|row unticked */
function rid(){ return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function roomTotals(){
  var t = { floor: 0, wall: 0, ceil: 0, perim: 0 };
  CS.rooms.list.forEach(function(r){ var l = num(r.l), w = num(r.w), h = num(r.h); if (!(l > 0 && w > 0)) return; var p = 2 * (l + w);
    t.floor += l * w; t.ceil += l * w; t.perim += p; t.wall += Math.max(0, p * h - num(r.open)); });
  Object.keys(t).forEach(function(k){ t[k] = Math.round(t[k]); }); return t;
}
var CALCS = {
  rooms: { title: 'Rooms — floor, wall & ceiling SF, perimeter', intro: 'One row per room (feet). Walls = perimeter × height, less openings (doors / windows SF). Quantities only — each line takes its price from the Rate Book.',
    rows: function(){ var t = roomTotals(), w = num(CS.rooms.waste), co = Math.max(1, Math.round(num(CS.rooms.coats) || 2)), dsf = t.wall + t.ceil;
      return [
        { k: 'flrmat', label: 'Flooring material', qty: Math.ceil(t.floor * (1 + w / 100)), unit: 'SF', how: t.floor + ' SF floor + ' + w + '% waste', cat: 'Flooring', type: 'material', cats: ['Flooring', 'Tile & Bath'], types: ['material'], rx: /lvp|lvt|carpet|laminate|hardwood|vinyl plank|plank|floor/i, not: /adhesive|base|freight|grout|thinset|cove|mortar|underlay|transition/i },
        { k: 'flrlab', label: 'Flooring install labor', qty: t.floor, unit: 'SF', how: t.floor + ' SF floor', cat: 'Flooring', type: 'labor', cats: ['Flooring'], types: ['labor', 'sub'], rx: /install/i, not: /base|demo|remove/i },
        { k: 'dwb', label: 'Drywall board 4x12 (sheets)', qty: Math.ceil(dsf / 48), unit: 'SHEET', how: t.wall + ' SF walls + ' + t.ceil + ' SF ceilings ÷ 48 SF', cat: 'Drywall', type: 'material', cats: ['Drywall'], types: ['material'], rx: /4\s*x\s*12|4x12/i, not: /labor|bead|tape|compound|screw|per SF/i },
        { k: 'dwh', label: 'Drywall hang labor 4x12 (sheets)', qty: Math.ceil(dsf / 48), unit: 'SHEET', how: Math.ceil(dsf / 48) + ' sheets', cat: 'Drywall', type: 'labor', cats: ['Drywall'], types: ['labor', 'sub'], rx: /4\s*x\s*12.*hang|hang.*4\s*x\s*12/i },
        { k: 'dwf', label: 'Drywall tape & finish', qty: dsf, unit: 'SF', how: dsf + ' SF', cat: 'Drywall', type: 'labor', cats: ['Drywall'], types: ['labor', 'sub'], rx: /tape.*finish|finish.*(labor|level)|mud.*tape/i },
        { k: 'ptw', label: 'Paint walls (' + co + ' coats)', qty: t.wall * co, unit: 'SF', how: t.wall + ' SF walls × ' + co + ' coats', cat: 'Paint', type: 'labor', cats: ['Paint'], types: ['labor', 'sub'], rx: /paint interior/i },
        { k: 'ptc', label: 'Paint ceilings (' + co + ' coats)', qty: t.ceil * co, unit: 'SF', how: t.ceil + ' SF ceilings × ' + co + ' coats', cat: 'Paint', type: 'labor', cats: ['Paint'], types: ['labor', 'sub'], rx: /paint interior|ceiling.*paint|paint.*ceiling/i },
        { k: 'ptm', label: 'Paint material', qty: dsf * co, unit: 'SF', how: dsf + ' SF × ' + co + ' coats', cat: 'Paint', type: 'material', cats: ['Paint'], types: ['material'], rx: /paint material/i },
        { k: 'base', label: 'Baseboard', qty: t.perim, unit: 'LF', how: t.perim + ' LF perimeter', cat: 'Millwork', type: 'material', cats: ['Flooring', 'Millwork'], types: ['material'], rx: /base\s*mold|baseboard/i, not: /shoe|rubber|cove/i },
        { k: 'basei', label: 'Baseboard install labor', qty: t.perim, unit: 'LF', how: t.perim + ' LF perimeter', cat: 'Millwork', type: 'labor', cats: ['Flooring', 'Millwork'], types: ['labor', 'sub'], rx: /base.*install|install.*base/i }
      ]; } },
  mitig: { title: 'Mitigation equipment days', intro: 'How many of each unit and for how many days (the technician’s count). Prices: the Rate Book, else the mitigation price list (Insurance → ⚙ drying rates).',
    rows: function(){ var c = CS.mitig, d = num(c.days);
      return [
        { k: 'am', label: 'Air mover (per 24 hour period)', qty: num(c.am) * d, unit: 'DAY', how: num(c.am) + ' × ' + d + ' days', cat: 'Mitigation', type: 'equipment', rx: /air\s*mover/i, mit: 'airmover' },
        { k: 'dehu', label: 'Dehumidifier (per 24 hour period)', qty: num(c.dehu) * d, unit: 'DAY', how: num(c.dehu) + ' × ' + d + ' days', cat: 'Mitigation', type: 'equipment', rx: /dehu/i, mit: 'dehu' },
        { k: 'scrub', label: 'Air scrubber / negative air (per 24 hour period)', qty: num(c.scrub) * d, unit: 'DAY', how: num(c.scrub) + ' × ' + d + ' days', cat: 'Mitigation', type: 'equipment', rx: /scrubber|negative\s*air|\bafd\b/i, mit: 'scrubber' },
        { k: 'anti', label: 'Antimicrobial application', qty: num(c.anti), unit: 'SF', how: num(c.anti) + ' SF', cat: 'Mitigation', type: 'labor', rx: /antimicrob|biocide|anti-?microb/i },
        { k: 'mon', label: 'Moisture monitoring / equipment check (per day)', qty: num(c.mon), unit: 'DAY', how: num(c.mon) + ' visits', cat: 'Mitigation', type: 'labor', rx: /moisture\s*monitor|equipment\s*check/i, mit: 'monitor' }
      ]; } },
  demo: { title: 'Demo & haul', intro: 'What comes out and how it leaves. Quantities only.',
    rows: function(){ var c = CS.demo;
      return [
        { k: 'dwd', label: 'Demo drywall walls (flood cut / tear-out)', qty: num(c.dw), unit: 'SF', how: num(c.dw) + ' SF', cat: 'Demolition', type: 'labor', cats: ['Demolition'], rx: /(demo|remove|tear|flood\s*cut).*(drywall|sheetrock).*wall|flood\s*cut/i, not: /ceiling/i },
        { k: 'dwc', label: 'Demo drywall ceilings', qty: num(c.dwc), unit: 'SF', how: num(c.dwc) + ' SF', cat: 'Demolition', type: 'labor', cats: ['Demolition'], rx: /(demo|remove|tear).*drywall.*ceiling/i },
        { k: 'insd', label: 'Demo insulation', qty: num(c.ins), unit: 'SF', how: num(c.ins) + ' SF', cat: 'Demolition', type: 'labor', cats: ['Demolition', 'Insulation'], rx: /(demo|remove|tear).*insul/i },
        { k: 'flrd', label: 'Demo flooring', qty: num(c.flr), unit: 'SF', how: num(c.flr) + ' SF', cat: 'Demolition', type: 'labor', cats: ['Demolition', 'Flooring'], rx: /(demo|remove|tear).*(floor|carpet|tile|vinyl)/i },
        { k: 'cabd', label: 'Demo cabinets', qty: num(c.cab), unit: 'LF', how: num(c.cab) + ' LF', cat: 'Demolition', type: 'labor', cats: ['Demolition', 'Cabinets'], rx: /(demo|remove|tear).*cabinet/i },
        { k: 'dump', label: 'Dumpster / roll-off', qty: num(c.dump), unit: 'EA', how: num(c.dump) + ' dumpster(s)', cat: 'Demolition', type: 'sub', rx: /dumpster|roll[\s-]*off/i },
        { k: 'haul', label: 'Haul-off load (dump trailer)', qty: num(c.haul), unit: 'EA', how: num(c.haul) + ' load(s)', cat: 'Demolition', type: 'sub', rx: /haul|dump\s*trailer|debris|disposal/i, not: /dumpster|roll[\s-]*off|tear[\s-]*off/i }
      ]; } },
  cabfix: { title: 'Cabinets & fixtures', intro: 'Counts and lengths. Counters: the 🪨 Granite / Stone calculator. Quantities only.',
    rows: function(){ var c = CS.cabfix;
      return [
        { k: 'basec', label: 'Base cabinets', qty: num(c.basec), unit: 'LF', how: num(c.basec) + ' LF', cat: 'Cabinets', type: 'material', cats: ['Cabinets'], types: ['material'], rx: /cabinet/i, not: /install|labor|screw/i },
        { k: 'wallc', label: 'Wall / upper cabinets', qty: num(c.wallc), unit: 'LF', how: num(c.wallc) + ' LF', cat: 'Cabinets', type: 'material', cats: ['Cabinets'], types: ['material'], rx: /cabinet/i, not: /install|labor|screw/i },
        { k: 'cabi', label: 'Cabinet install labor', qty: num(c.basec) + num(c.wallc), unit: 'LF', how: (num(c.basec) + num(c.wallc)) + ' LF', cat: 'Cabinets', type: 'labor', cats: ['Cabinets'], types: ['labor', 'sub'], rx: /cabinet.*install|install.*cabinet/i },
        { k: 'van', label: 'Vanity', qty: num(c.van), unit: 'EA', how: num(c.van) + ' each', cat: 'Tile & Bath', type: 'material', rx: /vanit/i },
        { k: 'toil', label: 'Toilet', qty: num(c.toil), unit: 'EA', how: num(c.toil) + ' each', cat: 'Plumbing', type: 'material', rx: /toilet|commode/i },
        { k: 'sink', label: 'Sink', qty: num(c.sink), unit: 'EA', how: num(c.sink) + ' each', cat: 'Plumbing', type: 'material', rx: /\bsink\b/i, not: /cutout/i },
        { k: 'fauc', label: 'Faucet', qty: num(c.fauc), unit: 'EA', how: num(c.fauc) + ' each', cat: 'Plumbing', type: 'material', rx: /faucet/i },
        { k: 'lite', label: 'Light fixture', qty: num(c.lite), unit: 'EA', how: num(c.lite) + ' each', cat: 'Electrical', type: 'material', rx: /light\s*fixture/i },
        { k: 'fan', label: 'Ceiling fan', qty: num(c.fan), unit: 'EA', how: num(c.fan) + ' each', cat: 'Electrical', type: 'material', rx: /ceiling\s*fan/i },
        { k: 'fixi', label: 'Fixture install labor', qty: num(c.van) + num(c.toil) + num(c.sink) + num(c.fauc) + num(c.lite) + num(c.fan), unit: 'EA', how: 'all fixtures above', cat: 'General', type: 'labor', rx: /fixture.*install|install.*fixture/i }
      ]; } }
};
var ROWFIELDS = {
  mitig: [['am', 'Air movers (count)'], ['dehu', 'Dehumidifiers (count)'], ['scrub', 'Air scrubbers (count)'], ['days', 'Days on site'], ['anti', 'Antimicrobial (SF)'], ['mon', 'Monitoring visits']],
  demo: [['dw', 'Wall drywall out (SF)'], ['dwc', 'Ceiling drywall out (SF)'], ['ins', 'Insulation out (SF)'], ['flr', 'Flooring out (SF)'], ['cab', 'Cabinets out (LF)'], ['dump', 'Dumpsters (count)'], ['haul', 'Haul-off loads']],
  cabfix: [['basec', 'Base cabinets (LF)'], ['wallc', 'Wall cabinets (LF)'], ['van', 'Vanities'], ['toil', 'Toilets'], ['sink', 'Sinks'], ['fauc', 'Faucets'], ['lite', 'Light fixtures'], ['fan', 'Ceiling fans']]
};
function money(n){ return '$' + r2(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function rowsHtml(key){
  var R = CALCS[key].rows().filter(function(r){ return r.qty > 0; });
  if (!R.length) return '<div class="etc-m">Type the quantities above — the lines show here.</div>';
  return '<table class="etc-t"><thead><tr><th></th><th>Line</th><th style="text-align:right">Qty</th><th>Price (Rate Book)</th></tr></thead><tbody>' + R.map(function(r){
    var p = priceFor(key, r), id = key + '|' + r.k, on = !OFF[id];
    var opts = p.choices.map(function(c){ return '<option value="' + esc(rateKey(c)) + '"' + (p.rate && rateKey(p.rate) === rateKey(c) ? ' selected' : '') + '>' + esc(c.desc) + (num(c.cost) > 0 ? ' — ' + money(c.cost) + ' ' + esc(c.unit || '') : ' — no price') + '</option>'; }).join('');
    var pr = p.cost > 0 ? '<b>' + money(p.cost) + '</b> / ' + esc(r.unit) + (p.src === 'mitigation price list' ? ' <span class="etc-m">(mitigation price list)</span>' : '') :
      '<span class="etc-need">price needed</span> <button type="button" class="etc-b" data-etc-setprice="' + esc(id) + '">set price</button>';
    return '<tr data-etc-row="' + esc(id) + '"><td><input type="checkbox" data-etc-on="' + esc(id) + '"' + (on ? ' checked' : '') + ' aria-label="Use this line"></td><td>' + esc(r.label) + '<div class="etc-m">' + esc(r.how) + '</div></td><td style="text-align:right;white-space:nowrap">' + r.qty.toLocaleString('en-US') + ' ' + esc(r.unit) + '</td><td>' +
      (p.choices.length ? '<select data-etc-pick="' + esc(id) + '" aria-label="Rate Book item"><option value="">— none (set price) —</option>' + opts + '</select><br>' : '') + pr + '</td></tr>';
  }).join('') + '</tbody></table>';
}
function inputsHtml(key){
  if (key === 'rooms') {
    var L = CS.rooms.list;
    return '<table class="etc-t"><thead><tr><th>Room</th><th>Length ft</th><th>Width ft</th><th>Height ft</th><th>Openings SF</th><th></th></tr></thead><tbody>' + L.map(function(r, i){
      var f = function(n, ph){ return '<input type="' + (n === 'name' ? 'text' : 'number') + '" data-etc-room="' + i + '" data-f="' + n + '" value="' + esc(r[n]) + '"' + (ph ? ' placeholder="' + ph + '"' : '') + ' aria-label="' + n + '">'; };
      return '<tr><td>' + f('name', 'Kitchen') + '</td><td>' + f('l') + '</td><td>' + f('w') + '</td><td>' + f('h') + '</td><td>' + f('open', '0') + '</td><td><button type="button" class="etc-b" data-etc-delroom="' + i + '" aria-label="Remove room">✕</button></td></tr>'; }).join('') +
      '</tbody></table><div class="etc-r"><button type="button" class="etc-b" data-etc-addroom="1">+ Add room</button> <label>Flooring waste % <input type="number" min="0" max="50" data-etc-waste="1" value="' + esc(CS.rooms.waste) + '" style="width:70px"></label> <label>Paint coats <input type="number" min="1" max="4" data-etc-coats="1" value="' + esc(CS.rooms.coats) + '" style="width:60px"></label></div>';
  }
  if (key === 'roofsq') {
    var c = CS.roofsq, F = function(n, l){ return '<label>' + l + '<input type="number" min="0" data-etc-roof="' + n + '" value="' + esc(c[n]) + '"></label>'; };
    return '<div class="etc-g">' + F('foot', 'Footprint SF (with overhangs)') + F('pitch', 'Pitch (x / 12)') + F('area', 'or roof SF measured') + F('waste', 'Waste %') +
      F('ridge', 'Ridge LF') + F('hip', 'Hip LF') + F('valley', 'Valley LF') + F('eave', 'Eave LF') + F('rake', 'Rake LF') + '</div>';
  }
  return '<div class="etc-g">' + ROWFIELDS[key].map(function(f){ return '<label>' + esc(f[1]) + '<input type="number" min="0" data-etc-in="' + key + '|' + f[0] + '" value="' + esc(CS[key][f[0]]) + '"></label>'; }).join('') + '</div>';
}
function roofCalc(){
  var c = CS.roofsq, p = num(c.pitch), f = Math.sqrt(1 + Math.pow(p / 12, 2)), area = num(c.area) > 0 ? num(c.area) : num(c.foot) * f;
  var st = G('settings'), wd = st && st.roofWaste && num(st.roofWaste.simple) > 0 ? num(st.roofWaste.simple) : 10;
  var w = c.waste === '' ? wd : num(c.waste);
  return { factor: Math.round(f * 1000) / 1000, area: Math.round(area), sq: Math.round(area / 10) / 10, sqw: Math.round(area * (1 + w / 100) / 10) / 10, waste: w };
}
function roofHtml(){
  var r = roofCalc(), api = W._gcRoofMeasure;
  return '<div class="etc-m" style="margin:6px 0">' + (r.area > 0 ? 'Roof <b>' + r.area.toLocaleString('en-US') + ' SF</b>' + (num(CS.roofsq.area) > 0 ? '' : ' (pitch factor ' + r.factor + ')') + ' = <b>' + r.sq + ' squares</b>, with ' + r.waste + '% waste <b>' + r.sqw + ' squares</b>.' : 'Type the footprint and pitch (or the measured roof SF).') + '</div>' +
    '<div class="etc-r"><button type="button" class="etc-b etc-pri" data-etc-rooffill="1"' + (r.area > 0 && api && api.fill ? '' : ' disabled') + '>Fill roofing lines (Rate Book / Price Log)</button> <span class="etc-m">Same lines as 🏠 Roof from address: shingles, underlayment, starter, ridge cap, drip edge, ice &amp; water, nails, vents, tear-off, labor — unpriced parts come in as “❓ price needed”.</span></div><div data-etc-msg="roofsq" class="etc-m"></div>';
}
function cardHtml(key){
  if (key === 'roofsq') return '<div class="sect">Roof squares — pitch &amp; waste (measured on site)</div><div class="info" style="margin-bottom:8px">Squares from the footprint × the pitch factor (or the measured roof SF), plus waste. Uses the CRM’s own price list; nothing is priced by guess.</div>' + inputsHtml('roofsq') + '<div data-etc-out="roofsq">' + roofHtml() + '</div>';
  var C = CALCS[key];
  return '<div class="sect">' + esc(C.title) + '</div><div class="info" style="margin-bottom:8px">' + esc(C.intro) + '</div>' + inputsHtml(key) + '<div data-etc-out="' + key + '">' + rowsHtml(key) + '</div>' +
    '<div class="rb"><button type="button" class="btn pri" data-etc-add="' + key + '">+ Add to estimate</button><span data-etc-msg="' + key + '" class="etc-m" style="margin-left:8px"></span></div>';
}
function redrawOut(key){ var o = D.querySelector('[data-etc-out="' + key + '"]'); if (o) o.innerHTML = key === 'roofsq' ? roofHtml() : rowsHtml(key); }
function redrawCard(key){ var c = D.querySelector('[data-et-calc="' + key + '"]'); if (c) c.innerHTML = cardHtml(key); }
function linesOf(key){
  return CALCS[key].rows().filter(function(r){ return r.qty > 0 && !OFF[key + '|' + r.k]; }).map(function(r){
    var p = priceFor(key, r), it = p.rate && num(p.rate.cost) > 0 ? p.rate : null, cost = p.cost > 0 ? p.cost : 0;
    var L = { desc: cost > 0 ? (it ? s(it.desc) + ' — ' + r.label : r.label) : '❓ ' + r.label + ' — price needed', cost: cost, qty: r.qty, unit: r.unit === 'DAY' ? 'per day' : r.unit === 'EA' ? 'per unit' : r.unit === 'SHEET' ? 'per sheet' : 'per ' + r.unit,
      cat: (it && s(it.cat)) || r.cat, type: (it && s(it.type)) || r.type, mult: 'type', supplier: it ? s(it.supplier) : '',
      calcNote: CALCS[key].title + ': ' + r.how + (cost > 0 ? ' · ' + (p.src || 'Rate Book') : ' · no price in the Rate Book yet'), estType: { calc: key, row: r.k } };
    if (!(cost > 0)) L.unpriced = true;
    return L;
  });
}
function msg(key, t, bad){ var m = D.querySelector('[data-etc-msg="' + key + '"]'); if (m) { m.textContent = t; m.style.color = bad ? '#b91c1c' : '#15803d'; } }
function addToEstimate(key){
  var L = linesOf(key), cc = G('cc2');
  if (!L.length) { msg(key, 'Nothing to add yet — type the quantities first.', true); return 0; }
  if (!cc || typeof addCalc !== 'function') { msg(key, 'Open the 📐 Estimate Builder first.', true); return 0; }   // eslint-disable-line no-undef
  cc['et_' + key] = { lines: L };
  try { addCalc('et_' + key); } catch (e) { warn(e); msg(key, 'Could not add: ' + (e && e.message), true); return 0; }   // eslint-disable-line no-undef
  return L.length;
}
function roofFill(){
  var api = W._gcRoofMeasure, r = roofCalc(), c = CS.roofsq;
  if (!api || !api.fill || !(r.area > 0)) { msg('roofsq', 'Type the footprint and pitch first.', true); return null; }
  var picks = {}; try { picks = JSON.parse(localStorage.getItem('gc_roofm_picks_v1') || '{}') || {}; } catch (e) {}
  var o = { complexity: 'simple', wastePct: r.waste, lengths: { ridge: s(c.ridge), hip: s(c.hip), valley: s(c.valley), eave: s(c.eave), rake: s(c.rake) }, picks: picks, on: {}, cover: {} };
  var res = null; try { res = api.fill({ areaSqft: r.area, facets: [], source: 'on site' }, o); } catch (e) { warn(e); }
  if (!res || !res.ok) { msg('roofsq', (res && res.why) || 'Could not fill the roof lines.', true); return res; }
  try { arr(G('lines')).forEach(function(l){ if (l && l.roofm && l.roofm.source === 'Google Solar' && /Google Solar satellite data/.test(s(l.calcNote)) && !l.roofm.at0) { l.calcNote = s(l.calcNote).replace(/Google Solar satellite data[^·]*$/, 'measured on site (Roof squares)'); l.roofm.source = 'on site'; } }); } catch (e) {}
  try { if (typeof renderLines === 'function') renderLines(); if (typeof renderSummary === 'function') renderSummary(); } catch (e) {}   // eslint-disable-line no-undef
  msg('roofsq', res.added + ' roof line' + (res.added === 1 ? '' : 's') + ' added' + (res.price ? ' · ' + res.price + ' need a price' : '') + (res.qty ? ' · ' + res.qty + ' need a length' : '') + '.', false);
  return res;
}
function setPrice(id){
  var k = id.split('|'), key = k[0], row = (CALCS[key] ? CALCS[key].rows() : []).filter(function(r){ return r.k === k[1]; })[0]; if (!row) return;
  try { var t = null; D.querySelectorAll('#gc-est-wrap .tab, .tab').forEach(function(b){ if (!t && /'rates'/.test(b.getAttribute('onclick') || '')) t = b; }); if (typeof sw === 'function') sw('rates', t); } catch (e) { warn(e); }   // eslint-disable-line no-undef
  var set = function(i, v){ var el = $(i); if (!el) return; if (el.tagName === 'SELECT') { var o = [].slice.call(el.options).filter(function(x){ return (x.value || x.text) === v; })[0]; if (o) el.value = o.value || o.text; } else el.value = v; };
  set('rf-desc', row.label); set('rf-unit', row.unit === 'DAY' ? 'per day' : row.unit === 'EA' ? 'per unit' : row.unit === 'SHEET' ? 'per sheet' : 'per ' + row.unit); set('rf-cat', row.cat); set('rf-type', row.type);
  try { var c = $('rf-cost'); if (c) { c.value = ''; c.focus(); } } catch (e) {}
}

/* ── the Calculators tab: tag the cards, add ours, show the type's tools in its order ── */
var SHOW_ALL = false;
function tagCards(){
  var tab = $('tab-calcs'); if (!tab) return null;
  var i = 0;
  [].slice.call(tab.querySelectorAll('.card')).forEach(function(c){
    if (c.hasAttribute('data-et-calc') || c.closest('[data-et-calc]')) return;
    var t = s((c.querySelector('.sect') || {}).textContent), hit = TOOL.filter(function(x){ return x[2] && x[2].test(t); })[0];
    if (hit && c.parentNode === tab) { c.setAttribute('data-et-calc', hit[0]); c.setAttribute('data-et-i', String(100 + i++)); }
  });
  ['rooms', 'mitig', 'demo', 'cabfix', 'roofsq'].concat(Object.keys(REG)).forEach(function(k, j){
    if (tab.querySelector('[data-et-calc="' + k + '"]')) return;
    var c = D.createElement('div'); c.className = 'card'; c.setAttribute('data-et-calc', k); c.setAttribute('data-et-i', String(j)); c.setAttribute('data-gc-keep', '1');
    if (REG[k]) { c.innerHTML = '<div class="sect">' + esc(REG[k].title || k) + '</div><div data-et-mount="1"></div>'; try { if (REG[k].mount) REG[k].mount(c.querySelector('[data-et-mount]')); } catch (e) { warn(e); } }
    else c.innerHTML = cardHtml(k);
    tab.appendChild(c);
  });
  var bar = $('et-calc-bar');
  if (!bar) { bar = D.createElement('div'); bar.id = 'et-calc-bar'; bar.className = 'etc-bar'; bar.setAttribute('data-gc-keep', '1'); tab.insertBefore(bar, tab.firstChild); }
  return tab;
}
function tools(k){ return cfg(k).tools; }
function apply(){
  try {
    css();
    var k = cur(), c = cfg(k), tab = tagCards(), wrap = $('gc-est-wrap') || D.body;
    var T = c.tools, order = k === 'Commercial' ? null : T;
    if (tab) {
      var cards = [].slice.call(tab.querySelectorAll(':scope > [data-et-calc]'));
      cards.sort(function(a, b){
        var ka = a.getAttribute('data-et-calc'), kb = b.getAttribute('data-et-calc');
        var ia = order ? order.indexOf(ka) : -1, ib = order ? order.indexOf(kb) : -1;
        if (ia < 0) ia = 1000 + +a.getAttribute('data-et-i'); if (ib < 0) ib = 1000 + +b.getAttribute('data-et-i');
        return ia - ib; });
      var want = cards.map(function(x){ return x.getAttribute('data-et-calc'); }).join(','), have = [].slice.call(tab.querySelectorAll(':scope > [data-et-calc]')).map(function(x){ return x.getAttribute('data-et-calc'); }).join(',');
      if (want !== have) cards.forEach(function(x){ tab.appendChild(x); });
      var shown = 0;
      cards.forEach(function(x){ var on = SHOW_ALL || T.indexOf(x.getAttribute('data-et-calc')) >= 0; x.classList.toggle('et-off', !on); if (on) shown++; });
      var bar = $('et-calc-bar');
      if (bar) { var h = 'Tools for <b>' + esc(c.label) + '</b> — ' + shown + ' of ' + cards.length + ' shown · <button type="button" class="etc-b" data-etc-all="1" aria-pressed="' + SHOW_ALL + '">' + (SHOW_ALL ? 'Show only this type’s tools' : '📂 Show all tools') + '</button> <span class="etc-m">Calculators give quantities; prices come from the Rate Book.</span>';
        if (bar.__h !== h) { bar.innerHTML = h; bar.__h = h; } }
    }
    if (wrap && wrap.setAttribute) wrap.setAttribute('data-et-roofm', T.indexOf('roofm') >= 0 || SHOW_ALL ? '1' : '0');
    cats(k, c);
    strip(k, c);
    try { if (typeof paintBI === 'function') paintBI(); } catch (e) { warn(e); }
    try { if (typeof framingWords === 'function') framingWords(k); } catch (e) { warn(e); }
  } catch (e) { warn(e); }
}
var CAT_DONE = '';
function cats(k, c){
  var sel = $('nl-cat'); if (!sel) return;
  var want = (k === 'Commercial' ? CATS0 : c.cats).slice(); CATS0.forEach(function(x){ if (want.indexOf(x) < 0) want.push(x); });
  var have = [].slice.call(sel.options).map(function(o){ return o.text; });
  have.forEach(function(x){ if (want.indexOf(x) < 0 && x !== 'Mitigation') want.push(x); });
  if (have.join('|') === want.join('|')) return;
  var v = sel.value; sel.innerHTML = want.map(function(x){ return '<option>' + esc(x) + '</option>'; }).join(''); if (want.indexOf(v) >= 0) sel.value = v; else if (k !== 'Commercial') sel.value = want[0];
}
function payInfo(k){
  try { var P = W._gcPropTerms; if (P && P.rules) { var R = P.rules(), tplKey = { commercial: 'grayco-commercial', residential: 'grayco-resi-portal', insurance: 'grayco-insurance', roofing: 'grayco-roofing', newcon: 'grayco-newcon' }[cfg(k).tpl];
    var pk = (R.payTpl && R.payTpl[tplKey]) || R.payDefault, row = arr(P.PAY).filter(function(x){ return x[0] === pk; })[0]; if (k === 'Insurance') return 'as the carrier pays (deductible at the start)'; if (row) return row[1]; } } catch (e) {}
  return k === 'Insurance' ? 'as the carrier pays (deductible at the start)' : '';
}
/* the picker strip at the top of 📐 Estimate */
function strip(k, c){
  var est = $('tab-est'); if (!est) return;
  var el = $('et-strip');
  if (!el) { el = D.createElement('div'); el.id = 'et-strip'; el.className = 'etc-strip'; el.setAttribute('data-gc-keep', '1'); var tabs = $('est-slot-tabs'); est.insertBefore(el, tabs ? tabs.nextSibling : est.firstChild); }
  var a = alertFor(k), pay = payInfo(k);
  var h = '<div class="etc-sl">Estimate type</div><div class="etc-chips" role="radiogroup" aria-label="Estimate type">' + ORDER.map(function(x){ return '<button type="button" role="radio" class="etc-chip' + (x === k ? ' on' : '') + '" aria-checked="' + (x === k) + '" data-etc-type="' + esc(x) + '">' + esc(TYPES[x].label) + '</button>'; }).join('') + '</div>' +
    '<div class="etc-m" id="et-strip-info">Target ' + r1(targetFor(k)) + '% · alert below ' + r1(a.pct) + '%' + (a.why ? ' (' + esc(a.why) + ')' : '') + (pay ? ' · Payment: ' + esc(pay) : '') + ' · ' + c.tools.length + ' tools · ' + esc(c.proposal) + '</div>';
  if (el.__h !== h) { el.innerHTML = h; el.__h = h; }
}
function css(){
  if ($('gc-esttypes-css')) return;
  var st = D.createElement('style'); st.id = 'gc-esttypes-css';
  st.textContent = '#tab-calcs .et-off{display:none!important}[data-et-roofm="0"] #gc-roofm-panel{display:none!important}' +
    '.etc-strip{box-sizing:border-box;max-width:100%;margin:0 0 10px;padding:10px 12px;border:1px solid #d1d5db;border-left:4px solid #0f766e;border-radius:10px;background:#fff;color:#111827}' +
    '.etc-sl{font-size:11px;font-weight:700;color:#4b5563;margin-bottom:6px;text-transform:uppercase;letter-spacing:.03em}.etc-chips{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:6px}' +
    '.etc-chip{min-height:34px;padding:6px 12px;border:1px solid #d1d5db;border-radius:18px;background:#fff;color:#111827;font:600 13px Inter,Arial,sans-serif;cursor:pointer}.etc-chip.on{background:#0f766e;border-color:#0f766e;color:#fff}' +
    '.etc-m{font-size:11px;color:#4b5563}.etc-need{color:#b45309;font-weight:700}.etc-b{min-height:28px;padding:3px 9px;border:1px solid #d1d5db;border-radius:7px;background:#fff;color:#0f766e;font:600 12px Inter,Arial,sans-serif;cursor:pointer}.etc-b[disabled]{opacity:.5;cursor:default}.etc-pri{background:#0f766e;color:#fff;border-color:#0f766e}' +
    '.etc-bar{margin:0 0 10px;padding:8px 10px;border:1px solid #d1d5db;border-radius:8px;background:#f8fafc;font-size:12px;color:#111827}' +
    '.etc-t{width:100%;border-collapse:collapse;font-size:12px;margin-bottom:6px}.etc-t th{text-align:left;font-size:10px;color:#4b5563;font-weight:600;padding:3px 4px;border-bottom:1px solid #e5e7eb}.etc-t td{padding:4px;border-bottom:1px solid #f1f5f9;vertical-align:top}.etc-t input[type=number],.etc-t input[type=text]{width:100%;box-sizing:border-box;min-width:54px}.etc-t select{max-width:260px;font-size:11px}' +
    '.etc-g{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;margin-bottom:8px}.etc-g label{display:flex;flex-direction:column;font-size:11px;color:#4b5563;gap:3px}.etc-g input{box-sizing:border-box;width:100%}.etc-r{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:6px 0}.bi-row{margin-top:3px;display:flex;gap:6px;align-items:center;flex-wrap:wrap}' +
    '.ets-tabs{display:flex;flex-wrap:wrap;gap:4px;margin-bottom:10px;border-bottom:1px solid #e5e7eb}.ets-tab{padding:7px 12px;border:0;border-bottom:3px solid transparent;background:none;color:#374151;font:600 13px Inter,Arial,sans-serif;cursor:pointer}.ets-tab.on{border-bottom-color:#0f766e;color:#0f766e}' +
    '.ets-tools{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:4px 12px;margin:6px 0}.ets-tools label{font-size:12px;display:flex;gap:6px;align-items:center}' +
    '@media (max-width:600px){.etc-strip .etc-chips{display:none}#et-strip-info{font-size:11px}}';
  D.head.appendChild(st);
}

/* patch ESTREVIEW (owner 12/13): ONE margin config — these targets + the large-commercial margin are what every screen reads */
function largePct(){ var st = G('settings'), v = parseFloat(st && st.comMarginPct); return isFinite(v) && v > 0 && v < 95 ? v : 20; }
function marginSummary(){ var E = W._gcEstShape; if (!E) return ''; var c = E.cfgFrom(G('settings'));
  return '<div class="etc-m" data-ets-summary="1" style="margin:4px 0 8px"><b>Margin defaults (one source of truth):</b> ' + ORDER.map(function(k){ return esc(TYPES[k].short) + ' ' + esc(E.label(E.multOf(c[k]))) + (k === 'Commercial' ? ' — over $500,000: ' + esc(E.label(E.multOf(c.CommercialLarge))) : ''); }).join(' · ') + '. Price = cost ÷ (1 − margin). Saved estimates keep their own numbers.</div>'; }
/* ── ⚙ Settings → Estimate types (tabs; owners / executives edit) ── */
var SET_TAB = 'Commercial';
function settingsCard(){
  var tab = $('tab-settings'); if (!tab) return;
  var card = $('et-settings');
  if (!card) { card = D.createElement('div'); card.className = 'card'; card.id = 'et-settings'; card.setAttribute('data-gc-keep', '1'); tab.insertBefore(card, tab.firstChild); }
  var k = SET_TAB, c = cfg(k), ed = isAdmin(), dis = ed ? '' : ' disabled';
  var allTools = TOOL.map(function(t){ return t[0]; }).concat(Object.keys(REG).filter(function(x){ return !TOOL_LABEL[x] || TOOL.every(function(t){ return t[0] !== x; }); }));
  var h = '<div class="sect">Estimate types</div>' +
    '<div class="info" style="margin-bottom:8px">Each job type prices to its own target margin and warns under its alert low (a job’s own expected margin % replaces the alert low). The Calculators tab shows each type’s tools. ' + (ed ? 'Owners and executives change these.' : 'Only owners and executives change these — shown read-only.') + '</div>' +
    '<div class="ets-tabs" role="tablist">' + ORDER.map(function(x){ return '<button type="button" role="tab" class="ets-tab' + (x === k ? ' on' : '') + '" aria-selected="' + (x === k) + '" data-ets-tab="' + esc(x) + '">' + esc(TYPES[x].label) + '</button>'; }).join('') + '</div>' +
    '<div class="etc-g"><label>Target margin % (new estimates price to this)<input type="number" id="ets-target" min="1" max="90" step="0.5" value="' + esc(c.target) + '"' + dis + '></label>' +
    '<label>Alert low % (warn under this)<input type="number" id="ets-alert" min="1" max="90" step="0.5" value="' + esc(c.alert) + '"' + dis + '></label></div>' +
    (k === 'Commercial' ? '<div class="etc-g"><label>Large commercial margin % (contract over $500,000)<input type="number" id="ets-large" min="1" max="90" step="0.5" value="' + esc(largePct()) + '"' + dis + '></label></div>' : '') + marginSummary() +
    '<div class="etc-m" style="margin-bottom:6px">Proposal: ' + esc(c.proposal) + (payInfo(k) ? ' Payment terms: ' + esc(payInfo(k)) + ' (from the proposal ⚙ Rules).' : '') + '</div>' +
    '<div style="font-size:12px;font-weight:700;margin-top:6px">Tools shown for ' + esc(c.label) + '</div><div class="ets-tools">' + allTools.map(function(t){ return '<label><input type="checkbox" data-ets-tool="' + esc(t) + '"' + (c.tools.indexOf(t) >= 0 ? ' checked' : '') + dis + '>' + esc(TOOL_LABEL[t] || t) + '</label>'; }).join('') + '</div>' +
    '<div style="font-size:12px;font-weight:700;margin-top:10px">Bid items by default for ' + esc(c.label) + '</div><div class="etc-m">Lines in these trades go out for sub bids — no internal price; the estimator can still flip any line.</div><div class="ets-tools">' + CATS0.map(function(t){ return '<label><input type="checkbox" data-ets-bid="' + esc(t) + '"' + (c.bidCats.indexOf(t) >= 0 ? ' checked' : '') + dis + '>' + esc(t) + '</label>'; }).join('') + '</div>' +
    (ed ? '<div class="rb"><button type="button" class="btn pri" data-ets-save="1">Save ' + esc(c.short) + '</button> <button type="button" class="btn" data-ets-reset="1">Back to defaults</button> <span id="ets-msg" class="etc-m"></span></div>' : '');
  if (card.__h !== h) { card.innerHTML = h; card.__h = h; }
}
function saveType(k, o){
  if (!isAdmin()) return { ok: false, error: 'Only owners and executives change estimate types.' };
  var st = G('settings'); if (!st) return { ok: false, error: 'Open the 📐 Estimate Builder first.' };
  st.estTypes = Object.assign({}, st.estTypes || {});
  if (o === null) { delete st.estTypes[k]; if (k === 'Commercial') st.comMarginPct = 20; }
  else if (k === 'Commercial' && o.large != null && s(o.large) !== '') { var lg = pctOk(o.large); if (!lg) return { ok: false, error: 'Margins are between 1 and 90 %.' }; st.comMarginPct = lg; }
  else { var t = pctOk(o.target), a = pctOk(o.alert); if (!t || !a) return { ok: false, error: 'Margins are between 1 and 90 %.' };
    st.estTypes[k] = { target: t, alert: a, tools: arr(o.tools).map(s).filter(Boolean), bidCats: o.bidCats ? arr(o.bidCats).map(s).filter(Boolean) : TYPES[k].bidCats.slice(), by: (function(){ try { return s(W.__GC_AUTH__.email()); } catch (e) { return ''; } })(), at: new Date().toISOString() }; }
  try { if (typeof saveSettingsDB === 'function') saveSettingsDB(); } catch (e) { warn(e); }   // eslint-disable-line no-undef
  try { if (typeof renderSummary === 'function') renderSummary(); } catch (e) {}   // eslint-disable-line no-undef
  apply(); return { ok: true };
}

/* ── events (one listener) ── */
D.addEventListener('click', function(ev){
  var t = ev.target && ev.target.closest ? ev.target.closest('[data-etc-type],[data-etc-all],[data-etc-add],[data-etc-addroom],[data-etc-delroom],[data-etc-setprice],[data-etc-rooffill],[data-ets-tab],[data-ets-save],[data-ets-reset]') : null;
  if (!t) return;
  try {
    if (t.hasAttribute('data-etc-type')) { var v = t.getAttribute('data-etc-type'); if (typeof W._gcSetJobType === 'function') W._gcSetJobType(v, true); else { var el = $('ej-type'); if (el) el.value = v; } apply(); try { if (typeof renderSummary === 'function') renderSummary(); } catch (e) {} return; }   // eslint-disable-line no-undef
    if (t.hasAttribute('data-etc-all')) { SHOW_ALL = !SHOW_ALL; apply(); return; }
    if (t.hasAttribute('data-etc-add')) { var n = addToEstimate(t.getAttribute('data-etc-add')); if (n) msg(t.getAttribute('data-etc-add'), n + ' line' + (n === 1 ? '' : 's') + ' added.', false); return; }
    if (t.hasAttribute('data-etc-addroom')) { CS.rooms.list.push({ name: '', l: '', w: '', h: 8, open: '' }); redrawCard('rooms'); return; }
    if (t.hasAttribute('data-etc-delroom')) { CS.rooms.list.splice(+t.getAttribute('data-etc-delroom'), 1); redrawCard('rooms'); return; }
    if (t.hasAttribute('data-etc-setprice')) { setPrice(t.getAttribute('data-etc-setprice')); return; }
    if (t.hasAttribute('data-etc-rooffill')) { roofFill(); return; }
    if (t.hasAttribute('data-ets-tab')) { SET_TAB = t.getAttribute('data-ets-tab'); settingsCard(); return; }
    if (t.hasAttribute('data-ets-save')) {
      var tl = [].slice.call(D.querySelectorAll('[data-ets-tool]')).filter(function(x){ return x.checked; }).map(function(x){ return x.getAttribute('data-ets-tool'); });
      var bc = [].slice.call(D.querySelectorAll('[data-ets-bid]')).filter(function(x){ return x.checked; }).map(function(x){ return x.getAttribute('data-ets-bid'); });
      var r = saveType(SET_TAB, { target: ($('ets-target') || {}).value, alert: ($('ets-alert') || {}).value, large: ($('ets-large') || {}).value, tools: tl, bidCats: bc });
      settingsCard(); var m = $('ets-msg'); if (m) { m.textContent = r.ok ? 'Saved.' : r.error; m.style.color = r.ok ? '#15803d' : '#b91c1c'; } return; }
    if (t.hasAttribute('data-ets-reset')) { var r2_ = saveType(SET_TAB, null); settingsCard(); var m2 = $('ets-msg'); if (m2) { m2.textContent = r2_.ok ? 'Back to the defaults.' : r2_.error; m2.style.color = r2_.ok ? '#15803d' : '#b91c1c'; } return; }
  } catch (e) { warn(e); }
}, true);
D.addEventListener('input', function(ev){
  var t = ev.target; if (!t || !t.getAttribute) return;
  try {
    var a = t.getAttribute('data-etc-in'); if (a) { var p = a.split('|'); CS[p[0]][p[1]] = t.value; redrawOut(p[0]); return; }
    var i = t.getAttribute('data-etc-room'); if (i != null) { var r = CS.rooms.list[+i]; if (r) { r[t.getAttribute('data-f')] = t.value; redrawOut('rooms'); } return; }
    if (t.hasAttribute('data-etc-waste')) { CS.rooms.waste = t.value; redrawOut('rooms'); return; }
    if (t.hasAttribute('data-etc-coats')) { CS.rooms.coats = t.value; redrawOut('rooms'); return; }
    var f = t.getAttribute('data-etc-roof'); if (f) { CS.roofsq[f] = t.value; redrawOut('roofsq'); return; }
  } catch (e) { warn(e); }
}, true);
D.addEventListener('change', function(ev){
  var t = ev.target; if (!t || !t.getAttribute) return;
  try {
    var on = t.getAttribute('data-etc-on'); if (on) { if (t.checked) delete OFF[on]; else OFF[on] = 1; return; }
    var pk = t.getAttribute('data-etc-pick'); if (pk) { PICK[pk] = t.value; redrawOut(pk.split('|')[0]); return; }
    if (t.id === 'ej-type') later(apply, 0);
  } catch (e) { warn(e); }
}, true);

/* the builder is drawn and redrawn by other patches: a light look every 1.5 s while it is on the screen (this page only, no cloud) */
var lastSig = '';
/* an estimate started here follows ITS job's (or lead's) type until a person picks a type by hand (the builder's own one-time pick can run
   before the job is linked, and its autosave can come first) — an estimate opened from the list keeps its own */
function syncType(){
  var sl = G('slot'); if (!sl) return;
  if (!sl._etSeen) sl._etSeen = (!sl._savedEstId && !sl._draftId && !arr(sl.lines).length) ? 'new' : 'old';   /* the slot's own lines (the builder's list can still be the last slot's) */
  if (sl._typeByHand || (sl._etSeen !== 'new' && (sl._savedEstId || sl._draftId))) return;
  var p = linkedJob(), t = p && p.id ? typeOfRec(p) : fromLead();
  if (t && t !== cur() && typeof W._gcSetJobType === 'function') W._gcSetJobType(t, false);
}
function tick(){
  try {
    try { syncType(); } catch (e) { warn(e); }
    if ($('tab-est') || $('tab-calcs')) {
      var sig = cur() + '|' + SHOW_ALL + '|' + JSON.stringify(stored(cur())) + '|' + !!$('et-strip') + '|' + !!$('et-calc-bar') + '|' + ($('nl-cat') ? $('nl-cat').options[0].text : '') + '|' + (G('settings') && G('settings').estTypes ? 1 : 0);
      if (sig !== lastSig || !$('et-strip')) { lastSig = sig; apply(); }
      if ($('tab-settings') && (!$('et-settings') || ($('tab-settings').offsetParent && !$('et-settings').__h))) settingsCard();
    }
  } catch (e) { warn(e); }
  later(tick, 1500);
}
later(tick, 800);

/* ══ BID ITEMS (owner 12/9) ══════════════════════════════════════════════════════════════════════════════════════════════════════════
   "New construction framing is a BID ITEM: we don't price it internally — it goes out for sub bids." · per job type the Owner marks trades as
   bid items by default (⚙ Estimate types); the estimator flips any line (or a whole trade) to a bid item. A bid-item line shows "Bid item —
   waiting on sub bids" at $0 (never a made-up price) until a sub bid is picked: then the line carries the sub's amount (one lump sum per trade)
   and the type's margin like any sub line. 📢 Post bid items: ONLY the selected trades / scopes (and the plans / specs picked) go to the bid
   site through bid-hub's own postjob — the same posting path as 📢 Put on bid portal, no second system. Who posts: Owners, executives, the
   office, estimators and ANY project manager (any job) — by role. Who picks a sub bid: Owners, the office, estimators, the job's PM.
   The sub's name and price stay staff-only: the proposal prints our marked-up line (its own words), never the sub. */
var PMRX = /project\s*manager|\bpm\b|\bapm\b|senior\s*pm/i, FIELDRX = /superintendent|\bsuper\b|foreman|field|crew|laborer|technician|\btech\b|helper/i;
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function meU(){ var e = myEmail(); return arr(W._crm && W._crm.users).filter(function(u){ return u && low(u.email) === e && u.active !== false; })[0] || null; }
function roleTxt(){ var u = meU(); return low(u ? [u.role, u.title, u.profile].map(s).join(' ') : ''); }
function isOffice(){ try { if (W._gcIsOfficeFull && W._gcIsOfficeFull()) return true; } catch (e) {} return /^office/.test(roleTxt()); }
function isEstimator(){ return /estimat/.test(roleTxt()); }
function isPMRole(){ var t = roleTxt(); return PMRX.test(t) && !(FIELDRX.test(t) && !/project\s*manager/.test(t)); }
function canPostBI(){ return isAdmin() || isOffice() || isEstimator() || isPMRole(); }
function mine(v){ v = low(v); var u = meU(); return !!v && (v === myEmail() || (u && v === low(u.name))); }
function canPickBI(p){ return isAdmin() || isOffice() || isEstimator() || !!(p && (mine(p.pm) || mine(p.pmEmail))); }
function hubFn(path, body){
  if (W._gcSys && W._gcSys.fn) return W._gcSys.fn(path, body);
  return W.fetch('/.netlify/functions/' + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ if (!r.ok) throw new Error(j.error || ('The server answered ' + r.status)); return j; }); });
}
function persist(){
  try { var sl = G('slot'), L = G('lines'); if (sl && L) sl.lines = L.slice(); } catch (e) {}
  try { if (typeof _gcPersistLineEdit === 'function') _gcPersistLineEdit(); } catch (e) { warn(e); }   // eslint-disable-line no-undef
}
function redraw(){ try { if (typeof renderLines === 'function') renderLines(); if (typeof renderSummary === 'function') renderSummary(); } catch (e) { warn(e); } paintBI(); }   // eslint-disable-line no-undef
function locked(){ try { return typeof _gcMfLocked === 'function' && _gcMfLocked(typeof _gcMfRec === 'function' ? _gcMfRec() : null); } catch (e) { return false; } }   // eslint-disable-line no-undef
function tradeOf(l){ return s(l && l.bidItem && l.bidItem.trade) || s(l && l.cat) || 'General'; }
function flag(l, by){
  if (!l || (l.bidItem && l.bidItem.on)) return false;
  l.bidItem = { on: true, trade: s(l.cat) || 'General', by: by || 'person', at: new Date().toISOString(), cost0: num(l.cost), qty0: num(l.qty), type0: s(l.type) || 'labor', unit0: s(l.unit) };
  delete l.bidItemOff; l.cost = 0; l.type = 'sub'; return true;
}
function unflag(l){
  var b = l && l.bidItem; if (!b || !b.on) return false;
  l.cost = num(b.cost0); l.qty = num(b.qty0) || l.qty; l.type = s(b.type0) || 'labor'; if (b.unit0) l.unit = b.unit0; else if (b.pick) delete l.unit;
  delete l.bidItem; l.bidItemOff = true; return true;
}
/* the type's default bid-item trades: new lines in them are flagged (a line the estimator turned back is left alone) */
function autoFlag(){
  var L = G('lines'); if (!L || !L.length || locked()) return 0;
  var bc = cfg(cur()).bidCats, n = 0; if (!bc.length) return 0;
  L.forEach(function(l){ if (l && !l.bidItemOff && !(l.bidItem && l.bidItem.on) && bc.indexOf(s(l.cat)) >= 0 && flag(l, 'type')) n++; });
  if (n) persist();
  return n;
}
function groups(){
  var out = {}, L = arr(G('lines'));
  L.forEach(function(l){ if (!l || !l.bidItem || !l.bidItem.on) return; var t = tradeOf(l), g = out[t] || (out[t] = { trade: t, lines: [], pick: null, jobId: '' });
    g.lines.push(l); if (l.bidItem.pick && !l.bidItem.inPick) g.pick = l.bidItem.pick; if (l.bidItem.jobId) g.jobId = l.bidItem.jobId; });
  return Object.keys(out).sort().map(function(k){ return out[k]; });
}
function scopeText(g){ return g.lines.map(function(l){ var b = l.bidItem || {}, q = num(b.qty0) || num(l.qty); return '• ' + s(l.desc).replace(/^❓\s*/, '').replace(/\s+—\s+price needed.*$/, '') + (q ? ' — ' + q.toLocaleString('en-US') + ' ' + s(b.unit0 || l.unit || '').replace(/^per\s+/i, '') : ''); }).join('\n'); }
/* pick a sub bid for a trade: one lump sum on the trade's first line, the type's margin on top; the other lines of the trade are "in the bid" */
function pickBid(trade, bid){
  var g = groups().filter(function(x){ return low(x.trade) === low(trade); })[0]; if (!g) return { ok: false, error: 'No bid item for ' + trade + '.' };
  var p = linkedJob(); if (!canPickBI(p)) return { ok: false, error: 'Owners, the office, estimators and the job’s PM pick sub bids.' };
  var amt = num(bid && bid.amount); if (!(amt > 0)) return { ok: false, error: 'That bid has no amount yet.' };
  var at = new Date().toISOString(), pk = { source: s(bid.source), id: s(bid.id), amount: amt, sub: s(bid.company || bid.sub), at: at, by: myEmail() };
  g.lines.forEach(function(l, i){ var b = l.bidItem; if (i === 0) { l.qty = 1; l.cost = amt; l.type = 'sub'; l.unit = 'lump sum'; b.pick = pk; delete b.inPick; } else { l.cost = 0; l.type = 'sub'; b.inPick = true; delete b.pick; } });
  persist(); redraw(); return { ok: true, amount: amt };
}
function unpick(trade){
  var g = groups().filter(function(x){ return low(x.trade) === low(trade); })[0]; if (!g) return false;
  g.lines.forEach(function(l){ var b = l.bidItem; l.cost = 0; l.qty = num(b.qty0) || l.qty; if (b.unit0) l.unit = b.unit0; else delete l.unit; delete b.pick; delete b.inPick; });
  persist(); redraw(); return true;
}
var BIUI = { sel: {}, bids: {}, files: {}, msg: '', busy: false, job: '' };
function jobFiles(pid){
  if (!pid) return [];
  var seen = {}; return arr(W._gcProjectDocs).concat(arr(W._crm && W._crm.projectDocs)).filter(function(d){ if (!d || s(d.pid) !== s(pid) || d.deleted) return false; var r = /^sb:crm-files\//.test(s(d.ref)) ? s(d.ref) : /^sb:crm-files\//.test(s(d.data)) ? s(d.data) : ''; if (!r || seen[r]) return false; seen[r] = 1; d.__ref = r; return true; })
    .map(function(d){ return { ref: d.__ref, name: s(d.name || d.label) || 'File', type: s(d.type), size: Number(d.size) || 0, category: s(d.cat || d.category) }; });
}
function postBidItems(opts){
  opts = opts || {};
  if (!canPostBI()) return Promise.resolve({ ok: false, error: 'Owners, executives, the office, estimators and project managers post bid items.' });
  var G2 = opts.groups || groups().filter(function(g){ return BIUI.sel[g.trade]; });
  if (!G2.length) return Promise.resolve({ ok: false, error: 'Tick the bid items to post first.' });
  var p = opts.project || linkedJob(), sl = G('slot') || {};
  var title = s(opts.title) || (p ? s(p.name) : s(($('ej-name') || {}).value)); if (!title) return Promise.resolve({ ok: false, error: 'Give the estimate a project name first.' });
  var body = { op: 'postjob', jobId: s(opts.jobId) || (G2.map(function(g){ return g.jobId; }).filter(Boolean)[0] || ''), pid: p ? s(p.id) : '', estId: s(opts.estId) || s(sl._savedEstId), title: title,
    address: s(opts.address) || (p ? s(p.address) : s(($('ej-address') || {}).value)), trades: G2.map(function(g){ return g.trade; }),
    bidItems: G2.map(function(g){ return { trade: g.trade, scope: g.scope != null ? g.scope : scopeText(g), lines: g.lines.length }; }),
    projectName: p ? [s(p.autoPO), s(p.name)].filter(Boolean).join(' · ') : '', po: p ? s(p.autoPO) : '', files: arr(opts.files), links: [] };
  if (p && s(p.pm)) { var pu = arr(W._crm && W._crm.users).filter(function(u){ return u && low(u.name) === low(p.pm); })[0]; body.pmName = s(p.pm); body.pmEmail = low(pu && pu.email) || low(p.pmEmail); }
  if (p && /^(approved|won|active|contract|signed|awarded|in[ _-]?progress)/i.test(s(p.status || p.stage))) body.takeBids = true;   /* patch WONPOST */
  return hubFn('bid-hub', body).then(function(r){
    if (!opts.groups || opts.mark !== false) G2.forEach(function(g){ arr(g.lines).forEach(function(l){ if (l.bidItem) { l.bidItem.jobId = s(r.jobId); l.bidItem.postedAt = new Date().toISOString(); } }); });
    if (!opts.groups) { persist(); }
    return Object.assign({ ok: true }, r);
  }, function(e){ return { ok: false, error: s(e && e.message) || 'Could not post.' }; });
}
function loadBids(jobId){
  if (!jobId) return Promise.resolve({ ok: false, error: 'Post the bid items first.' });
  return hubFn('bid-hub?subbids=' + encodeURIComponent(jobId)).then(function(r){ BIUI.bids[jobId] = arr(r && r.bids); return { ok: true, bids: BIUI.bids[jobId] }; }, function(e){ return { ok: false, error: s(e && e.message) }; });
}
function bidsFor(g){ var L = arr(BIUI.bids[g.jobId]), t = low(g.trade); return L.filter(function(b){ var bt = low(b.trade); return !bt || bt === t || bt.indexOf(t) >= 0 || t.indexOf(bt) >= 0; }); }
function panelHtml(){
  var G2 = groups(), c = cfg(cur()), can = canPostBI();
  var cats = []; arr(G('lines')).forEach(function(l){ var t = s(l && l.cat); if (t && cats.indexOf(t) < 0) cats.push(t); });
  var h = '<div class="sect" style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><span>📢 Bid items' + (G2.length ? ' (' + G2.length + ' trade' + (G2.length === 1 ? '' : 's') + ')' : '') + '</span>' +
    (c.bidCats.length ? '<span class="etc-m">' + esc(c.short) + ': ' + esc(c.bidCats.join(', ')) + ' go out for sub bids by default</span>' : '') + '</div>';
  h += '<div class="etc-r"><label class="etc-m">Make a trade a bid item <select data-bi-cat aria-label="Trade"><option value="">— trade —</option>' + cats.map(function(t){ return '<option>' + esc(t) + '</option>'; }).join('') + '</select></label><button type="button" class="etc-b" data-bi-catgo="1">Mark as bid item</button><span class="etc-m">or use “Bid item” on any line.</span></div>';
  if (!G2.length) return h + '<div class="etc-m">No bid items on this estimate.</div>';
  h += '<table class="etc-t"><thead><tr><th></th><th>Trade</th><th>Lines</th><th>Status</th><th>Sub bids (staff only)</th></tr></thead><tbody>' + G2.map(function(g){
    var bids = bidsFor(g), pk = g.pick;
    var st = pk ? '<b>Sub bid picked</b> — ' + money(pk.amount) + ' (our price adds the ' + esc(c.short.toLowerCase()) + ' margin)' : '<span class="etc-need">Bid item — waiting on sub bids</span>' + (g.jobId ? ' <span class="etc-m">· on the bid site</span>' : '');
    var bl = !g.jobId ? '<span class="etc-m">not posted yet</span>' : (BIUI.bids[g.jobId] ? (bids.length ? bids.map(function(b, i){ return '<div>' + esc(s(b.company || b.sub) || 'Sub') + ' — ' + (b.amount != null ? money(b.amount) : 'no amount') + (b.amount != null ? ' <button type="button" class="etc-b" data-bi-pick="' + esc(g.trade) + '|' + i + '">Use this bid</button>' : '') + '</div>'; }).join('') : '<span class="etc-m">no bids yet</span>') : '<button type="button" class="etc-b" data-bi-load="' + esc(g.jobId) + '">Load sub bids</button>') +
      (pk ? ' <button type="button" class="etc-b" data-bi-unpick="' + esc(g.trade) + '">Undo pick</button>' : '');
    return '<tr><td><input type="checkbox" data-bi-sel="' + esc(g.trade) + '"' + (BIUI.sel[g.trade] ? ' checked' : '') + ' aria-label="Select ' + esc(g.trade) + '"></td><td><b>' + esc(g.trade) + '</b></td><td>' + g.lines.length + '</td><td>' + st + '</td><td>' + bl + '</td></tr>'; }).join('') + '</tbody></table>';
  var p = linkedJob(), F = jobFiles(p && p.id);
  if (F.length) h += '<div class="etc-m" style="margin-top:4px">Plans / specs for these scopes:</div><div class="ets-tools">' + F.map(function(f){ var on = BIUI.files[f.ref] != null ? BIUI.files[f.ref] : /plan|drawing|spec/i.test(f.name + ' ' + f.category); return '<label><input type="checkbox" data-bi-file="' + esc(f.ref) + '"' + (on ? ' checked' : '') + '>' + esc(f.name) + '</label>'; }).join('') + '</div>';
  h += '<div class="etc-r">' + (can ? '<button type="button" class="etc-b etc-pri" data-bi-post="1"' + (BIUI.busy ? ' disabled' : '') + '>📢 Post selected to the bid site</button>' : '<span class="etc-m">Owners, executives, the office, estimators and PMs post bid items.</span>') + '<span id="bi-msg" class="etc-m">' + esc(BIUI.msg) + '</span></div>';
  return h;
}
function paintBI(){
  var est = $('tab-est'); if (!est) return;
  var el = $('bi-panel');
  if (!el) { var st = $('et-strip'); if (!st || !st.parentNode) return;   /* drawn once the type picker is up, right under it */
    el = D.createElement('div'); el.id = 'bi-panel'; el.className = 'card'; el.setAttribute('data-gc-keep', '1'); st.parentNode.insertBefore(el, st.nextSibling); }
  var h = panelHtml(); if (el.__h !== h) { el.innerHTML = h; el.__h = h; }
}
/* the line rows: a "Bid item" switch and the waiting / picked badge (drawn after the builder's own renderLines) */
function decorate(){
  arr(G('lines')).forEach(function(l){
    if (!l) return; var row = D.querySelector('[data-lineid="' + (W.CSS && CSS.escape ? CSS.escape(String(l.id)) : String(l.id)) + '"]'); if (!row || row.querySelector('[data-bi-toggle]')) return;
    var b = l.bidItem && l.bidItem.on ? l.bidItem : null, w = D.createElement('div'); w.className = 'bi-row'; w.setAttribute('data-gc-keep', '1');
    w.innerHTML = '<button type="button" class="etc-b" data-bi-toggle="' + esc(l.id) + '" aria-pressed="' + !!b + '">' + (b ? '✓ Bid item' : 'Bid item') + '</button>' +
      (b ? ' <span class="' + (b.pick || b.inPick ? 'etc-m' : 'etc-need') + '" data-bi-badge="1">' + (b.pick ? 'Bid item — sub bid picked' : b.inPick ? 'Bid item — in the ' + esc(tradeOf(l)) + ' sub bid' : 'Bid item — waiting on sub bids') + '</span>' : '');
    row.appendChild(w);
  });
}
var origRL = W.renderLines;
if (typeof origRL === 'function' && !origRL.__bi) {
  W.renderLines = function(){ var r; try { autoFlag(); } catch (e) { warn(e); } r = origRL.apply(this, arguments); try { decorate(); paintBI(); } catch (e) { warn(e); } return r; };   /* the 📢 Bid items list follows the lines */
  W.renderLines.__bi = true;
}
/* framing: renovation walls at the owner's $/LF of wall; new-construction framing goes out for sub bids */
function framingWords(k){
  var o = D.querySelector('#fr-labor-opt option[value="wall"]'), want = 'Renovation walls / partitions (tenant build-out, remodel, insurance rebuild) — $ per LF of wall (owner default)';
  if (o && o.text !== want) o.text = want;
  var lb = $('set-fr-wall-lf'), lab = lb && lb.parentNode && lb.parentNode.querySelector('label'), lw = 'Framing labor — renovation walls / partitions: $ per LF of WALL (tenant build-outs, remodel, insurance rebuild)';
  if (lab && lab.textContent !== lw) lab.textContent = lw;
  var card = D.querySelector('[data-et-calc="framing"]'); if (!card) return;
  var n = card.querySelector('#et-fr-note'), bid = cfg(k).bidCats.indexOf('Framing') >= 0;
  if (!bid) { if (n) n.remove(); return; }
  if (!n) { n = D.createElement('div'); n.id = 'et-fr-note'; n.className = 'etc-bar'; n.setAttribute('data-gc-keep', '1'); var sct = card.querySelector('.sect'); card.insertBefore(n, sct ? sct.nextSibling : card.firstChild); }
  var t = esc(cfg(k).short) + ' framing is a bid item — we don’t price it here. Use the calculator for the quantities; the framing lines go out for sub bids (📢 Bid items on the Estimate tab).';
  if (n.__t !== t) { n.innerHTML = t; n.__t = t; }
}
D.addEventListener('click', function(ev){
  var t = ev.target && ev.target.closest ? ev.target.closest('[data-bi-toggle],[data-bi-catgo],[data-bi-post],[data-bi-load],[data-bi-pick],[data-bi-unpick]') : null; if (!t) return;
  try {
    var L = arr(G('lines'));
    if (t.hasAttribute('data-bi-toggle')) { var id = t.getAttribute('data-bi-toggle'), l = L.filter(function(x){ return x && String(x.id) === id; })[0]; if (!l) return; if (l.bidItem && l.bidItem.on) unflag(l); else flag(l, 'person'); persist(); redraw(); return; }
    if (t.hasAttribute('data-bi-catgo')) { var sel = D.querySelector('[data-bi-cat]'), c = sel && sel.value; if (!c) return; L.forEach(function(x){ if (x && s(x.cat) === c) flag(x, 'person'); }); persist(); redraw(); return; }
    if (t.hasAttribute('data-bi-post')) {
      var p = linkedJob(), files = jobFiles(p && p.id).filter(function(f){ var b = BIUI.files[f.ref]; return b != null ? b : /plan|drawing|spec/i.test(f.name + ' ' + f.category); });
      BIUI.busy = true; BIUI.msg = 'Posting…'; paintBI();
      postBidItems({ files: files }).then(function(r){ BIUI.busy = false; BIUI.msg = r.ok ? '📢 On the bid site (private, invited subs) — ' + arr(r.trades).join(', ') : r.error; if (r.ok) BIUI.sel = {}; redraw(); });
      return; }
    if (t.hasAttribute('data-bi-load')) { loadBids(t.getAttribute('data-bi-load')).then(function(r){ if (!r.ok) BIUI.msg = r.error; paintBI(); }); return; }
    if (t.hasAttribute('data-bi-pick')) { var a = t.getAttribute('data-bi-pick').split('|'), g = groups().filter(function(x){ return x.trade === a[0]; })[0]; if (!g) return; var r = pickBid(a[0], bidsFor(g)[+a[1]]); BIUI.msg = r.ok ? 'Sub bid picked for ' + a[0] + '.' : r.error; paintBI(); return; }
    if (t.hasAttribute('data-bi-unpick')) { unpick(t.getAttribute('data-bi-unpick')); return; }
  } catch (e) { warn(e); }
}, true);
D.addEventListener('change', function(ev){
  var t = ev.target; if (!t || !t.getAttribute) return;
  var sl = t.getAttribute('data-bi-sel'); if (sl) { BIUI.sel[sl] = !!t.checked; return; }
  var f = t.getAttribute('data-bi-file'); if (f) { BIUI.files[f] = !!t.checked; return; }
}, true);

/* ── the job page: a PM (any PM), the office, estimators, Owners pick line items / trades of the job's estimate and post them ── */
var JBI = { open: false, sel: {}, msg: '', pid: '', est: '' };
function jobEstimates(pid){
  var seen = {}, all = arr(G('estimates')).concat(arr(W._crm && W._crm.estimates));
  return all.filter(function(e){ if (!e || s(e.pid) !== s(pid) || !arr(e.lines).length || e.deleted || seen[e.id]) return false; seen[e.id] = 1; return true; })
    .sort(function(a, b){ return s(b.savedAt || b.updatedAt).localeCompare(s(a.savedAt || a.updatedAt)); });
}
function jobEstimate(pid){ var L = jobEstimates(pid); return L.filter(function(e){ return s(e.id) === JBI.est; })[0] || L[0] || null; }
function jobPanelHtml(p){
  var e = jobEstimate(p.id);
  if (!e) return '<div class="sect">📢 Bid items</div><div class="etc-m">No estimate with lines on this job yet.</div>';
  var by = {}; arr(e.lines).forEach(function(l, i){ var t = tradeOf(l); (by[t] = by[t] || []).push({ l: l, i: i }); });
  var EL = jobEstimates(p.id);
  return '<div class="sect">📢 Bid items — pick the line items / trades to send for sub bids</div><div class="etc-m">' + (EL.length > 1 ? '<label>From the estimate <select data-jbi-est aria-label="Estimate">' + EL.map(function(x){ return '<option value="' + esc(x.id) + '"' + (x.id === e.id ? ' selected' : '') + '>' + esc(x.name || x.num || 'Estimate') + '</option>'; }).join('') + '</select></label>' : 'From the estimate “' + esc(e.name || 'Estimate') + '”.') + ' Only what you tick goes to the bid site.</div>' +
    Object.keys(by).sort().map(function(t){ return '<div style="margin-top:6px"><label><input type="checkbox" data-jbi-trade="' + esc(t) + '"> <b>' + esc(t) + '</b></label>' + by[t].map(function(x){ var k = e.id + ':' + x.i; return '<div style="margin-left:22px"><label class="etc-m"><input type="checkbox" data-jbi-line="' + esc(k) + '"' + (JBI.sel[k] ? ' checked' : '') + '> ' + esc(s(x.l.desc)) + '</label></div>'; }).join('') + '</div>'; }).join('') +
    '<div class="etc-r"><button type="button" class="etc-b etc-pri" data-jbi-post="' + esc(e.id) + '">📢 Post selected to the bid site</button><span id="jbi-msg" class="etc-m">' + esc(JBI.msg) + '</span></div>';
}
function paintJobBI(){
  var op = W._gcOpenProject, p = op && op.id ? arr(W._crm && W._crm.projects).filter(function(x){ return x && s(x.id) === s(op.id); })[0] : null, main = D.querySelector('main');
  var btn = $('jbi-btn'), pan = $('jbi-panel');
  if (!p || !main || !canPostBI()) { if (btn) btn.remove(); if (pan) pan.remove(); return; }
  var ed = null, bs = main.getElementsByTagName('button'); for (var i = 0; i < bs.length && i < 160; i++) if (/^\s*(✏️\s*)?Edit Project\s*$/.test(bs[i].textContent || '')) { ed = bs[i]; break; }
  if (!ed) return;
  if (JBI.pid !== s(p.id)) { JBI = { open: false, sel: {}, msg: '', pid: s(p.id), est: '' }; }
  css();
  if (!btn) { btn = D.createElement('button'); btn.type = 'button'; btn.id = 'jbi-btn'; btn.className = 'etc-b'; btn.setAttribute('data-gc-keep', '1'); btn.textContent = '📢 Bid items'; btn.addEventListener('click', function(ev){ ev.stopPropagation(); JBI.open = !JBI.open; paintJobBI(); }); }
  if (W._gcTopSlots) W._gcTopSlots(ed, btn); else if (btn.previousSibling !== ed) ed.parentNode.insertBefore(btn, ed.nextSibling);   /* patch WONPOST */   /* after ✏️ Edit Project (📢 Put on bid portal sits before it) */
  if (!JBI.open) { if (pan) pan.remove(); return; }
  if (!pan) { pan = D.createElement('div'); pan.id = 'jbi-panel'; pan.className = 'etc-strip'; pan.setAttribute('data-gc-keep', '1'); var host = ed.parentNode; host.parentNode.insertBefore(pan, host.nextSibling); }
  var h = jobPanelHtml(p); if (pan.__h !== h) { pan.innerHTML = h; pan.__h = h; }
}
function postFromJob(estId){
  var op = W._gcOpenProject, p = op && arr(W._crm && W._crm.projects).filter(function(x){ return x && s(x.id) === s(op.id); })[0], e = p ? jobEstimate(p.id) : null;
  if (!p || !e) return Promise.resolve({ ok: false, error: 'No estimate on this job.' });
  var by = {}; arr(e.lines).forEach(function(l, i){ if (!JBI.sel[e.id + ':' + i]) return; var t = tradeOf(l); (by[t] = by[t] || { trade: t, lines: [] }).lines.push(l); });
  var G2 = Object.keys(by).map(function(k){ return by[k]; }); if (!G2.length) return Promise.resolve({ ok: false, error: 'Tick the line items to post first.' });
  var files = jobFiles(p.id).filter(function(f){ return /plan|drawing|spec/i.test(f.name + ' ' + f.category); });
  return postBidItems({ groups: G2, project: p, estId: s(estId || e.id), files: files, mark: false });
}
D.addEventListener('change', function(ev){
  var t = ev.target; if (!t || !t.getAttribute) return;
  var k = t.getAttribute('data-jbi-line'); if (k) { JBI.sel[k] = !!t.checked; return; }
  if (t.hasAttribute('data-jbi-est')) { JBI.est = s(t.value); JBI.sel = {}; var pn = $('jbi-panel'); if (pn) pn.__h = ''; paintJobBI(); return; }
  var tr = t.getAttribute('data-jbi-trade'); if (tr) { var pan = $('jbi-panel'); if (!pan) return; var p = arr(W._crm && W._crm.projects).filter(function(x){ return x && s(x.id) === JBI.pid; })[0], e = p ? jobEstimate(p.id) : null; if (!e) return;
    arr(e.lines).forEach(function(l, i){ if (tradeOf(l) === tr) JBI.sel[e.id + ':' + i] = !!t.checked; }); pan.__h = ''; paintJobBI(); }
}, true);
D.addEventListener('click', function(ev){
  var t = ev.target && ev.target.closest ? ev.target.closest('[data-jbi-post]') : null; if (!t) return;
  JBI.msg = 'Posting…'; paintJobBI();
  postFromJob(t.getAttribute('data-jbi-post')).then(function(r){ JBI.msg = r.ok ? '📢 On the bid site (private, invited subs) — ' + arr(r.trades).join(', ') : r.error; if (r.ok) JBI.sel = {}; var pan = $('jbi-panel'); if (pan) pan.__h = ''; paintJobBI(); });
}, true);
(function jobTick(){ try { if (!D.hidden) paintJobBI(); } catch (e) { warn(e); } later(jobTick, 1500); })();
var BIDS = { flag: flag, unflag: unflag, autoFlag: autoFlag, groups: groups, pick: pickBid, unpick: unpick, post: postBidItems, load: loadBids, bidsFor: bidsFor, canPost: canPostBI, canPick: canPickBI, paint: paintBI, decorate: decorate, scopeText: scopeText, job: { paint: paintJobBI, post: postFromJob, state: function(){ return JBI; } }, state: BIUI };

W._gcEstTypes = { TYPES: TYPES, ORDER: ORDER, TOOL: TOOL, keyOf: keyOf, cfg: cfg, label: label, short: short, cur: cur, multFor: multFor, targetFor: targetFor, alertFor: alertFor,
  autoMargin: autoMargin, badge: badge, fromLead: fromLead, typeOfRec: typeOfRec, aiSystem: aiSystem, register: register, apply: apply, tools: tools, priceFor: priceFor,
  linesOf: linesOf, add: addToEstimate, roofCalc: roofCalc, roofFill: roofFill, state: CS, saveType: saveType, settingsCard: settingsCard, mitRates: mitRates,
  showAll: function(on){ SHOW_ALL = !!on; apply(); return SHOW_ALL; }, bids: BIDS, redraw: redrawOut };
try { console.log('[GC] 📐 Estimate types: Commercial · Residential · Insurance · Roofing · New construction — own margins, tools, proposals (patch ESTTYPES) — _gcEstTypes.cfg(type)'); } catch (e) {}
})();
