<script id="gc-patch-pbmanual">
/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════
   patch PBMANUAL (owner 12/2): "the manual estimate builder we been using should be a button on here that saves all our
   estimates still uses same calculators use those calculators in this plan builder too but i want both ways to make
   estimates but sharing data pricing etc"

   ONE ESTIMATE BUILDER — PlanBuilder's "📋 Estimate Builder" button opens THIS page's Estimate Builder (the same
   component, the same saved estimates): openBuilder({ planId, planName, pid, kind, jobName, client, estId, embedded }).
   A plan with an estimate → that estimate; otherwise the Saved Estimates tab with a panel for the job / client
   (its estimates, "🔗 Link to this plan", "+ New estimate"). Every saved estimate stays in the list below it, as always.
   PlanBuilder in its own window opens /?pbmanual=<job>&plan=<plan>[&pbest=<estimate>]#estimates (same sign-in).

   ONE ESTIMATE RECORD — an estimate made by hand can be linked to a plan later (link): the plan's lines then go INTO
   that estimate (patch PBEST's upsertEstimate is pointed at it), tagged line.pb = { planId, key, … }. A line with no
   pb tag (typed by hand, a calculator's line) is never changed or removed by the plan; patch PBEST only touches its own
   plan's tagged lines. A plan's estimate stays editable in the builder like any other.

   THE SAME CALCULATORS — run(key, { values }) runs the Estimate Builder's own calculator function (calcDw, calcPaint,
   calcFlr, calcFr, …) on the builder's own zone / field inputs, reads its result (cc2[key]) and puts the builder back as
   it was. No calculator math is copied. Prices inside the calculators come from the Estimate Builder Rate Book (the one
   price book). addLines(target, lines) adds the result to the estimate record (line.calc = { key, from: 'planbuilder' }).
   LABOR is never guessed: a labor field PlanBuilder shows is filled only from the owner's Rate Book labor line; left
   blank, every labor line of that run costs $0 and says "labor rate needed". A price typed in a calculator is for that
   line only; "💲 Propose" sends it to 💲 Price changes (approval) — nothing here writes a Rate Book price.
   Roles, not names: admins, the office, estimators and project managers / sales (canEstimate).
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
(function(){
'use strict';
if (window.__GC_PBMANUAL__) return; window.__GC_PBMANUAL__ = true;
var W = window, D = document, PB = W._gcPBEST;
if (!PB || !PB.upsertEstimate) return;
var later = function(f, ms){ return (W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout).call(W, f, ms || 0); };
function s(v){ return (v == null ? '' : String(v)).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function num(v){ var n = parseFloat(String(v == null ? '' : v).replace(/[^0-9.\-]/g, '')); return isFinite(n) ? n : 0; }
function blank(v){ return v == null || s(v) === ''; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(v){ return '$' + (+v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function clone(v){ return v == null ? v : JSON.parse(JSON.stringify(v)); }
function nowIso(){ return new Date().toISOString(); }
function warn(e){ try { console.warn('[GC PBMANUAL]', e && e.message || e); } catch (x) {} }
function rid(p){ return (p || 'e') + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
var M = W._gcPBMANUAL = W._gcPBMANUAL || {};
var LOCKED = /submitted|won|lost|sent|signed|accepted|approved|awarded/i;

/* ── who (roles only) ── */
function authEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function meUser(){ var e = authEmail(); if (!e) return null; var L = []; try { L = arr(W._crm && W._crm.users); } catch (x) {} return L.filter(function(u){ return low(u.email) === e; })[0] || null; }
function canEst(){
  try { if (PB.canView && PB.canView()) return true; } catch (e) {}
  try { if (W._gcVAS && W._gcVAS.active && W._gcVAS.active()) return false; } catch (e) {}
  var u = meUser(); if (!u || u.active === false) return false;
  return /manager|\bpm\b|estimat|sales|superintend/i.test(s(u.role) + ' ' + s(u.profile));
}
M.canEstimate = canEst;
var NOPE = 'Estimates are for admins, the office, estimators and project managers.';

/* ── the Estimate Builder (opened hidden once when it never opened, so its calculators exist) ── */
function ready(){ try { return !!(PB.ebReady && PB.ebReady()); } catch (e) { return false; } }
function wait(fn, ms){ var t0 = Date.now(); return new Promise(function(res){ (function go(){ var v = false; try { v = fn(); } catch (e) {} if (v || Date.now() - t0 > (ms || 20000)) return res(!!v); later(go, 120); })(); }); }
/* the builder's own open / close as a plain overlay (never the CRM's Estimate Builder tab, which would switch screens
   and take PlanBuilder's tab away) */
function EBo(){ return W.gcEstBuilder; }
function plainOpen(){ var b = EBo(); (b.__rpOpen || b.open).call(b); }
function plainClose(){ var b = EBo(); (b.__rpClose || b.close).call(b); }
M.ensure = function(){
  if (ready()) return Promise.resolve(true);
  try { if (EBo() && !EBo()._inited) { var shown = !!W.__GC_EST_BUILDER_OPEN__; plainOpen(); if (!shown) plainClose(); } } catch (e) { warn(e); }
  return wait(ready, 30000);
};
/* the builder's own tables (its globals), or undefined */
var GL = {
  DW_TYPE_LABELS: function(){ return typeof DW_TYPE_LABELS !== 'undefined' ? DW_TYPE_LABELS : undefined; },
  DW_SIZES: function(){ return typeof DW_SIZES !== 'undefined' ? DW_SIZES : undefined; },
  PT_TYPES: function(){ return typeof PT_TYPES !== 'undefined' ? PT_TYPES : undefined; },
  PT_SUBSTRATES: function(){ return typeof PT_SUBSTRATES !== 'undefined' ? PT_SUBSTRATES : undefined; },
  FLR_TYPES: function(){ return typeof FLR_TYPES !== 'undefined' ? FLR_TYPES : undefined; },
  ACT_LABOR: function(){ return typeof ACT_LABOR !== 'undefined' ? ACT_LABOR : undefined; },
  ACT_LABOR_LABELS: function(){ return typeof ACT_LABOR_LABELS !== 'undefined' ? ACT_LABOR_LABELS : undefined; },
  TRIM_PROFILES: function(){ return typeof TRIM_PROFILES !== 'undefined' ? TRIM_PROFILES : undefined; }
};
function g(name){ try { return GL[name] ? GL[name]() : undefined; } catch (e) { return undefined; } }

/* ── the calculators: the builder's own state, add / render / calc functions ── */
var Z = {
  dw:   { get: function(){ return dwZones; }, set: function(v){ dwZones = v; }, add: function(){ addDwZone(); }, render: function(){ renderDwZones(); }, calc: function(){ calcDw(); } },
  pt:   { get: function(){ return ptZones; }, set: function(v){ ptZones = v; }, add: function(){ addPtZone(); }, render: function(){ renderPtZones(); }, calc: function(){ calcPaint(); } },
  flr:  { get: function(){ return flrZones; }, set: function(v){ flrZones = v; }, add: function(){ addFlrZone(); }, render: function(){ renderFlrZones(); }, calc: function(){ calcFlr(); } },
  act:  { get: function(){ return actZones; }, set: function(v){ actZones = v; }, add: function(){ addActZone(); }, render: function(){ renderActZones(); }, calc: function(){ calcAct(); } },
  ins:  { get: function(){ return insWallZones; }, set: function(v){ insWallZones = v; }, add: function(k){ addInsZone(k || 'wall'); }, render: function(){ renderInsZones(); }, calc: function(){ calcIns(); } },
  ply:  { get: function(){ return plyZones; }, set: function(v){ plyZones = v; }, add: function(){ addPlyZone(); }, render: function(){ renderPlyZones(); }, calc: function(){ calcPly(); } },
  tile: { get: function(){ return tlZones; }, set: function(v){ tlZones = v; }, add: function(k){ addTlZone(k || 'floor'); }, render: function(){ renderTlZones(); }, calc: function(){ calcTile(); } },
  door: { get: function(){ return doorEntries; }, set: function(v){ doorEntries = v; }, add: function(){ addDoorEntry(); }, render: function(){ renderDoorList(); }, calc: function(){ calcDoor(); } },
  uni:  { get: function(){ return uniLines; }, set: function(v){ uniLines = v; }, add: function(k){ uniAddLine(k || 'labor'); }, render: function(){ renderUniLines(); }, calc: function(){ calcUni(); } },
  trim: { get: function(){ return trimRows; }, set: function(v){ trimRows = v; }, add: function(){ addTrimRow(); }, render: function(){ renderTrimRows(); }, calc: function(){ calcTrim(); } }
};
/* zones a field calculator would use instead of its fields: emptied for the run */
var ZOFF = {
  fr: { get: function(){ return frZones; }, set: function(v){ frZones = v; }, render: function(){ try { renderFrZones(); } catch (e) {} } },
  con: { get: function(){ return conZones; }, set: function(v){ conZones = v; }, render: function(){ try { renderConZones(); } catch (e) {} } }
};
var FN = { fr: function(){ calcFr(); }, cr: function(){ calcCr(); }, mb: function(){ calcMB(); }, con: function(){ calcCon(); }, win: function(){ calcWin(); }, stu: function(){ calcStu(); }, tv: function(){ calcTravel(); },
  gutter: function(){ calcGutter(); }, mas: function(){ calcMas(); }, tpo: function(){ calcTpo(); }, gr: function(){ calcGranite(); }, frp: function(){ calcFrp(); } };
var RES = { gutter: 'gut-res', tile: 'tl-res', trim: 'trim-res' };

function opts(o){ if (!o) return []; if (Array.isArray(o)) return o; return Object.keys(o).map(function(k){ var v = o[k]; return [k, typeof v === 'string' ? v : (v && v.label) || k]; }); }
/* field: [id, label, type, from (a drawing measure PlanBuilder fills), options, extra] — id "z:prop" (the zone), "f:dom-id"
   (the builder's input), "x:name" (a labor rate the calculator keeps in a table: set for the run, put back after) */
function F(id, label, type, from, options, extra){ return Object.assign({ id: id, label: label, type: type || 'number', from: from || '', options: options || null }, extra || {}); }
var LAB = function(rb, hint){ return { labor: true, rb: rb, hint: hint || '' }; };
function curated(){
  var DWT = g('DW_TYPE_LABELS'), DWS = g('DW_SIZES'), PTT = g('PT_TYPES'), PTS = g('PT_SUBSTRATES'), FLT = g('FLR_TYPES'), ACL = g('ACT_LABOR_LABELS'), TRP = g('TRIM_PROFILES');
  return [
    { key: 'dw', label: 'Drywall', icon: '🧱', z: 'dw', drawing: ['room', 'wall', 'plan'], fields: [
      F('z:areaDesc', 'Area', 'text', 'name'), F('z:sf', 'Square feet (walls, less openings)', 'number', 'wallArea'),
      F('z:typeKey', 'Board', 'select', '', opts(DWT)), F('z:sizeId', 'Sheet', 'select', '', (DWS || []).map(function(x){ return [x.id, x.label]; })),
      F('z:matCost', 'Board $/sheet (blank = Rate Book price)', 'number', '', null, { price: true, zeroBlank: true, unit: 'sheet' }),
      F('z:labor', 'Hang labor $/sheet', 'number', '', null, LAB({ cat: /drywall/i, unit: /sheet/i, desc: /hang|labor|install/i, bySize: true })),
      F('z:waste', 'Waste %', 'number'), F('z:cornerBdLF', 'Corner bead (8 ft sticks)', 'number')] },
    { key: 'pt', label: 'Paint', icon: '🎨', z: 'pt', drawing: ['room', 'wall', 'plan'], fields: [
      F('z:name', 'Area', 'text', 'name'), F('z:sf', 'Square feet (walls, less openings)', 'number', 'wallArea'),
      F('z:type', 'Paint', 'select', '', opts(PTT)), F('z:substrate', 'Surface', 'select', '', opts(PTS)),
      F('z:coats', 'Coats', 'number'), F('z:primer', 'Primer coats', 'number'), F('z:cov', 'SF per gallon', 'number'),
      F('z:matRate', 'Paint $/gal', 'number', '', null, { price: true, unit: 'gal' }),
      F('z:laborRate', 'Labor $/gal', 'number', '', null, LAB({ cat: /paint/i, unit: /gal/i }))] },
    { key: 'flr', label: 'Flooring', icon: '🪵', z: 'flr', drawing: ['room', 'plan'], fields: [
      F('z:name', 'Area', 'text', 'name'), F('z:sf', 'Floor square feet', 'number', 'floorSF'),
      F('z:type', 'Floor', 'select', '', (FLT || []).map(function(t){ return [t.id, t.label]; })),
      F('z:matCost', 'Material $/SF', 'number', '', null, { price: true, unit: 'SF' }), F('z:matDesc', 'Material name', 'text'), F('z:waste', 'Waste %', 'number'),
      F('x:flrLabor', 'Install labor $/SF', 'number', '', null, LAB({ cat: /floor/i, unit: /sf|sq/i, byType: true }))] },
    { key: 'act', label: 'ACT ceiling', icon: '⬜', z: 'act', drawing: ['room', 'plan'], fields: [
      F('z:name', 'Area', 'text', 'name'), F('z:sf', 'Ceiling square feet', 'number', 'ceilingSF'), F('z:type', 'Grid', 'select', '', [['2x4', '2×4'], ['2x2', '2×2']]),
      F('z:gridCost', 'Grid $/SF', 'number', '', null, { price: true, unit: 'SF' }), F('z:tileDesc', 'Tile', 'text'), F('z:tileCost', 'Tile $/SF', 'number', '', null, { price: true, unit: 'SF' }),
      F('z:laborType', 'Finish', 'select', '', opts(ACL)), F('x:actLabor', 'Install labor $/SF', 'number', '', null, LAB({ cat: /ceiling/i, unit: /sf/i, desc: /act|acoustic|grid|ceiling/i }))] },
    { key: 'fr', label: 'Framing', icon: '🪚', drawing: ['wall', 'room', 'plan'], fields: [
      F('f:fr-lf', 'Wall length (LF)', 'number', 'wallLF'), F('f:fr-ht', 'Wall height (ft)', 'number', 'height'), F('f:fr-oc', 'Stud spacing (in)', 'number'),
      F('f:fr-doors', 'Doors', 'number', 'doors'), F('f:fr-wins', 'Windows', 'number', 'windows'),
      F('f:fr-type', 'Framing', 'select', '', [['metal', 'Metal studs'], ['wood', 'Wood studs']]),
      F('x:frLabor', 'Labor $/LF of framing material', 'number', '', null, LAB({ cat: /fram/i, unit: /lf|lin/i, desc: /material/i }))] },
    { key: 'ins', label: 'Insulation', icon: '🧶', z: 'ins', zkind: 'wall', drawing: ['wall', 'room', 'plan'], fields: [
      F('z:wallType', 'Where', 'select', '', [['exterior', 'Exterior wall'], ['interior', 'Interior wall'], ['ceiling', 'Ceiling']]),
      F('z:sf', 'Square feet', 'number', 'wallArea'), F('z:rate', 'Installed $/SF', 'number', '', null, { price: true, unit: 'SF' })] },
    { key: 'trim', label: 'Trim / base', icon: '📏', z: 'trim', drawing: ['room', 'plan'], fields: [
      F('z:type', 'Profile', 'select', '', (TRP || []).map(function(t){ return [t.id, t.label]; })), F('z:lf', 'Linear feet', 'number', 'baseLF'),
      F('z:stickLen', 'Stick length (ft)', 'number'), F('z:matLF', 'Material $/LF', 'number', '', null, { price: true, unit: 'LF' }),
      F('f:trim-labor-lf', 'Install labor $/LF', 'number', '', null, LAB({ cat: /mill|trim|carp|floor/i, unit: /lf|lin/i, desc: /base|trim|casing|mold/i }))] },
    { key: 'door', label: 'Doors', icon: '🚪', z: 'door', drawing: ['room', 'wall', 'plan'], fields: [
      F('z:desc', 'Door', 'text'), F('z:qty', 'How many', 'number', 'doors'), F('z:matCost', 'Door $/ea', 'number', '', null, { price: true, unit: 'EA' }),
      F('z:laborCost', 'Install labor $/ea', 'number', '', null, LAB({ cat: /door/i, desc: /door.*install|install.*door/i }))] },
    { key: 'win', label: 'Windows', icon: '🪟', drawing: ['room', 'wall', 'plan'], fields: [
      F('f:win-desc', 'Window', 'text'), F('f:win-qty', 'How many', 'number', 'windows'), F('f:win-mat', 'Window $/ea', 'number', '', null, { price: true, unit: 'EA' }),
      F('f:win-lab', 'Install labor $/ea', 'number', '', null, LAB({ cat: /window/i, desc: /window.*install|install.*window/i }))] },
    { key: 'tpo', label: 'Roofing (TPO)', icon: '🏠', drawing: ['roof', 'plan'], fields: [F('f:tpo-sq', 'Squares', 'number', 'roofSQ')] },
    { key: 'gutter', label: 'Gutters', icon: '🌧', drawing: ['roof', 'plan'], fields: [F('f:gut-lf', 'Gutter LF (eaves)', 'number', 'eavesLF')] },
    { key: 'con', label: 'Concrete', icon: '🧱', drawing: ['room', 'plan'], fields: [F('f:con-sf', 'Slab square feet', 'number', 'floorSF'), F('f:con-lab', 'Labor', 'number', '', null, LAB({ cat: /concrete/i }))] },
    { key: 'frp', label: 'FRP', icon: '🧽', drawing: ['room', 'wall'], fields: [F('f:frp-sf', 'Square feet', 'number', 'wallArea')] },
    { key: 'stu', label: 'Stucco', icon: '🏚', drawing: ['wall', 'plan'], fields: [F('f:stu-sf', 'Square feet', 'number', 'wallArea')] },
    { key: 'mas', label: 'Masonry', icon: '🧱', drawing: ['wall', 'plan'], fields: [F('f:mas-lf', 'Wall LF', 'number', 'wallLF'), F('f:mas-ht', 'Height (ft)', 'number', 'height')] },
    { key: 'mb', label: 'Metal building', icon: '🏭', drawing: ['plan'], fields: [F('f:mb-sf', 'Square feet', 'number', 'floorSF'), F('f:mb-rate', 'Install labor $/SF', 'number', '', null, LAB({ cat: /general|metal/i, desc: /metal building/i }))] },
    { key: 'tile', label: 'Tile', icon: '◻', z: 'tile', zkind: 'floor', drawing: ['room'], fields: [F('z:name', 'Area', 'text', 'name'), F('z:sf', 'Square feet', 'number', 'floorSF'), F('z:tilePrice', 'Tile $/SF', 'number', '', null, { price: true, unit: 'SF' }), F('z:labor', 'Labor $/SF', 'number', '', null, LAB({ cat: /tile/i, unit: /sf/i }))] },
    { key: 'ply', label: 'Plywood', icon: '🪵', z: 'ply', drawing: ['plan'], fields: [] },
    { key: 'gr', label: 'Granite / stone', icon: '🪨', drawing: ['room'], fields: [F('f:gr-labor', 'Labor', 'number', '', null, LAB({ cat: /granite|stone|counter/i }))] },
    { key: 'cr', label: 'Crew day rate', icon: '👷', drawing: [], fields: [] },
    { key: 'tv', label: 'Travel & lodging', icon: '🚚', drawing: [], fields: [] },
    { key: 'uni', label: 'Universal (any trade)', icon: '🧮', z: 'uni', zkind: 'labor', drawing: [], fields: [F('z:desc', 'Description', 'text'), F('z:qty', 'Quantity', 'number', 'floorSF'), F('z:unit', 'Unit', 'text'), F('z:rate', '$ per unit', 'number'), F('z:kind', 'Kind', 'select', '', [['labor', 'Labor'], ['material', 'Material']])] }
  ];
}
var DEFS = null;
function defs(){ if (!DEFS) DEFS = curated(); return DEFS; }
function defOf(key){ return defs().filter(function(d){ return d.key === key; })[0] || null; }
function card(key){ var r = D.getElementById(RES[key] || (key + '-res')); return r && r.closest ? r.closest('.card') : null; }
/* the rest of a field calculator's inputs, read from its card in the builder (label + id + current value) */
function domFields(key, known){
  var c = card(key); if (!c) return [];
  var out = [];
  c.querySelectorAll('input[id],select[id]').forEach(function(el){
    var id = el.id; if (!id || known.indexOf('f:' + id) >= 0 || /-mult$|-search$|-check$/.test(id) || el.type === 'file' || el.type === 'hidden') return;
    if (key === 'fr' && /^fr-(labor-opt|labor-rate|custom-labor|rafter|bldg|pitch|soffit|ridge|plate|defl|hat|block|rc1|floorsf|stud-size|track-size|deflect)/.test(id)) return;
    var wrap = el.closest('.f') || el.parentNode, lab = wrap && wrap.querySelector('label');
    var t = s(lab && lab.textContent) || s(el.getAttribute('placeholder')) || id;
    var f = F('f:' + id, t.slice(0, 60), el.tagName === 'SELECT' ? 'select' : (el.type === 'number' ? 'number' : (el.type === 'checkbox' ? 'check' : 'text')), '', el.tagName === 'SELECT' ? Array.prototype.map.call(el.options, function(o){ return [o.value, s(o.textContent).slice(0, 70)]; }) : null);
    if (/labor|labour/i.test(t)) { f.labor = true; f.rb = { cat: null }; }
    out.push(f);
  });
  return out;
}

/* ── the Rate Book (the one price book): the owner's own labor line for a calculator, never a made-up one ── */
function rbRates(){ try { return Array.isArray(rates) ? rates : []; } catch (e) { return []; } }
function rbLabor(rb, catHint, typeWord){
  if (!rb) return null;
  var L = rbRates().filter(function(r){ return r && (r.type || '') === 'labor' && +r.cost > 0; });
  var c = L.filter(function(r){
    if (rb.cat && !rb.cat.test(s(r.cat) + ' ' + s(r.desc))) return false;
    if (!rb.cat && catHint && !catHint.test(s(r.cat))) return false;
    if (rb.unit && !rb.unit.test(s(r.unit))) return false;
    if (rb.desc && !rb.desc.test(s(r.desc))) return false;
    return true;
  });
  if (rb.bySize && typeWord) { var sz = low(typeWord).replace(/[×*]/g, 'x').replace(/\s+/g, '').match(/\d+(?:\.\d+)?x\d+/); if (sz) { var bs = c.filter(function(r){ return low(r.desc).replace(/\s+/g, '').indexOf(sz[0]) >= 0; }); if (bs.length) { var plain = bs.filter(function(r){ return !/small|large/i.test(r.desc); }); c = plain.length ? plain : bs; } } }
  if (rb.byType && typeWord) { var w = low(typeWord).split(/[^a-z0-9]+/).filter(function(x){ return x.length > 2; })[0]; var t = c.filter(function(r){ return w && low(r.desc).indexOf(w) >= 0; }); if (t.length) c = t; else if (w) c = []; }
  if (!c.length) return null;
  c.sort(function(a, b){ return s(b.date || b.updatedAt).localeCompare(s(a.date || a.updatedAt)); });
  return { cost: +c[0].cost, desc: s(c[0].desc), unit: s(c[0].unit) };
}
var CATS = { dw: /drywall/i, pt: /paint/i, flr: /floor/i, act: /ceiling/i, fr: /fram/i, ins: /insul/i, trim: /mill|trim/i, door: /door/i, win: /window/i, tpo: /roof/i, gutter: /gutter/i, con: /concrete/i, frp: /frp|wall/i, stu: /stucco|general/i, mas: /mason/i, mb: /general|metal/i, tile: /tile/i, gr: /granite|stone|counter/i, cr: /general/i, tv: /general/i, ply: /fram|ply/i, uni: /./ };

/* ── sandbox: put the builder's calculator state back exactly as it was ── */
function domVal(el){ return el.type === 'checkbox' ? el.checked : el.value; }
function setDom(el, v){ if (el.type === 'checkbox') el.checked = v === true || v === 'true' || v === 1 || v === '1'; else el.value = v == null ? '' : String(v); }
function sandbox(key, body){
  var d = defOf(key) || { key: key, fields: [] }, z = d.z ? Z[d.z] : null, off = ZOFF[key], undo = [], c0;
  try { c0 = clone(cc2[key]); } catch (e) { c0 = null; }
  var keep = function(f){ undo.push(f); };
  try {
    if (z) { var z0 = clone(z.get()); keep(function(){ z.set(z0); try { z.render(); } catch (e) {} }); }
    if (off) { var o0 = clone(off.get()); keep(function(){ off.set(o0); off.render(); }); off.set([]); }
    var fx = {}; var touch = function(id){ var el = D.getElementById(id); if (!el || fx[id]) return el; fx[id] = 1; var v0 = domVal(el); keep(function(){ setDom(el, v0); }); return el; };
    if (key === 'trim') { try { var w0 = trimWaste; keep(function(){ trimWaste = w0; }); } catch (e) {} }
    return body({ d: d, z: z, touch: touch, keep: keep });
  } finally {
    undo.reverse().forEach(function(f){ try { f(); } catch (e) { warn(e); } });
    try { var fn = d.z ? Z[d.z].calc : FN[key]; if (typeof fn === 'function') fn(); } catch (e) {}
    try { cc2[key] = c0; } catch (e) {}
  }
}

/* the inputs of a calculator for PlanBuilder: its fields with the builder's own defaults, labor from the Rate Book only */
M.schema = function(key, ctx){
  return M.ensure().then(function(){
    var d = defOf(key); if (!d) return { ok: false, why: 'no such calculator' };
    ctx = ctx || {};
    var fields = d.fields.slice();
    if (!d.z) fields = fields.concat(domFields(key, fields.map(function(f){ return f.id; })));
    var defZone = {};
    if (d.z) sandbox(key, function(x){ x.z.set([]); x.z.add(d.zkind); var L = x.z.get(); defZone = clone(L[L.length - 1] || {}); });
    var ty = '';
    if (d.key === 'dw') { try { ty = s(((g('DW_SIZES') || []).filter(function(x){ return x.id === defZone.sizeId; })[0] || {}).label); } catch (e) {} }
    fields = fields.map(function(f){
      f = Object.assign({}, f); var p = f.id.slice(2);
      if (f.id.charAt(0) === 'z') f.value = defZone[p] == null ? '' : defZone[p];
      else if (f.id.charAt(0) === 'f') { var el = D.getElementById(p); f.value = el ? domVal(el) : ''; }
      else f.value = '';
      if (p === 'type' && !ty) ty = s(f.value);
      if (f.zeroBlank) f.value = '';   /* blank = the price the calculator finds in the Rate Book */
      return f;
    });
    fields.forEach(function(f){
      if (!f.labor) return;
      var hit = rbLabor(f.rb, CATS[key], ctx.type || ty || (d.key === 'flr' ? 'lvp' : ''));
      f.value = hit ? hit.cost : '';   /* never the calculator's own default: only the owner's Rate Book labor line */
      f.rbLine = hit; f.hint = hit ? 'Rate Book: ' + hit.desc + ' ' + money(hit.cost) + ' ' + hit.unit : 'No labor rate in the Rate Book for this — enter yours. Blank = "labor rate needed" ($0).';
      delete f.rb;
    });
    fields.forEach(function(f){ delete f.rb; });
    return { ok: true, key: key, label: d.label, icon: d.icon, drawing: d.drawing, fields: fields };
  });
};
M.list = function(){ return defs().map(function(d){ return { key: d.key, label: d.label, icon: d.icon, drawing: d.drawing.slice(), zone: !!d.z }; }); };

/* run one calculator: the Estimate Builder's own function on these inputs; the builder is put back after */
M.run = function(key, input){
  input = input || {};
  return M.ensure().then(function(ok){
    if (!ok) return { ok: false, why: 'the Estimate Builder is not ready on this page' };
    var d = defOf(key); if (!d) return { ok: false, why: 'no such calculator' };
    var vals = input.values || {}, laborBlank = false, laborField = null;
    var out = sandbox(key, function(x){
      var zone = null, temp = [];
      if (x.z) { x.z.set([]); x.z.add(input.zkind || d.zkind); var L = x.z.get(); zone = L[L.length - 1]; }
      var all = d.fields.concat(d.z ? [] : domFields(key, d.fields.map(function(f){ return f.id; })));
      var typeOf = function(id){ var f = all.filter(function(y){ return y.id === id; })[0]; return f ? f.type : 'text'; };
      Object.keys(vals).forEach(function(id){
        var v = vals[id], p = id.slice(2), f = all.filter(function(y){ return y.id === id; })[0] || {};
        if (f.labor) { laborField = f; if (blank(v)) { laborBlank = true; v = 0; } }
        if (id.charAt(0) === 'z' && zone) { if (blank(v) && !f.labor) { if (f.zeroBlank) zone[p] = 0; return; } zone[p] = typeOf(id) === 'number' ? num(v) : v; }
        else if (id.charAt(0) === 'f') {
          var el = x.touch(p);
          if (!el) { el = D.createElement('input'); el.id = p; el.type = 'hidden'; (card(key) || D.body).appendChild(el); temp.push(el); }
          setDom(el, f.labor && laborBlank && f === laborField ? '' : v);
        }
      });
      /* labor rates the calculator keeps in a table / its own select: set for this run, put back after */
      var lab = vals['x:flrLabor'], ft;
      if ('x:flrLabor' in vals && zone) { ft = (g('FLR_TYPES') || []).filter(function(t){ return t.id === zone.type; })[0] || (g('FLR_TYPES') || [])[0]; if (ft) { var r0 = ft.laborRate; x.keep(function(){ ft.laborRate = r0; }); ft.laborRate = blank(lab) ? 0 : num(lab); } }
      if ('x:actLabor' in vals && zone) { var AL = g('ACT_LABOR'), lt = zone.laborType || 'regular'; if (AL) { var a0 = AL[lt]; x.keep(function(){ AL[lt] = a0; }); AL[lt] = blank(vals['x:actLabor']) ? 0 : num(vals['x:actLabor']); } }
      if ('x:frLabor' in vals) {   /* the builder's "$ per LF of material" labor: its own custom rate field (made for the run when the page has none) */
        var o = x.touch('fr-labor-opt'), lf = x.touch('fr-labor-lf');
        if (!lf) { lf = D.createElement('input'); lf.id = 'fr-labor-lf'; lf.type = 'hidden'; (card('fr') || D.body).appendChild(lf); temp.push(lf); }
        if (o) setDom(o, blank(vals['x:frLabor']) ? 'none' : 'partition'); setDom(lf, blank(vals['x:frLabor']) ? '' : num(vals['x:frLabor']));
      }
      x.keep(function(){ temp.forEach(function(el){ try { el.remove(); } catch (e) {} }); });
      var lines = [], text = '';
      if (key === 'trim') {
        /* the trim calculator builds its lines in addTrimToEstimate (into the open estimate): collected from a spare list */
        try { if (typeof trimWaste !== 'undefined' && vals['z:waste'] != null && !blank(vals['z:waste'])) trimWaste = num(vals['z:waste']); } catch (e) {}
        try { calcTrim(); var rs = D.getElementById('trim-res'); text = s(rs && rs.innerText); } catch (e) {}
        var sl = openSlots[activeSlot] || openSlots[0], L0 = sl && sl.lines, spare = [];
        if (sl) { try { sl.lines = spare; addTrimToEstimate(); } catch (e) { /* its last step (the add button) may be missing: the lines are made by then */ } finally { sl.lines = L0; } }
        lines = spare.slice();
        try { var sm = D.getElementById('save-msg'); if (sm) sm.textContent = ''; } catch (e) {}
      } else {
        try { (d.z ? x.z.calc : FN[key])(); } catch (e) { warn(e); }
        if (key === 'fr') { try { calcFrExtras(); } catch (e) {} }
        var c = cc2[key] || {};
        lines = arr(c.lines).concat(key === 'fr' ? arr(c.extras).concat(arr(c.rafterLines)) : []);
        try { var rs2 = D.getElementById(RES[key] || (key + '-res')); text = s(rs2 && rs2.innerText); } catch (e) {}
      }
      return { lines: clone(lines), text: text };
    });
    var lines = out.lines.map(function(l){
      var o = { desc: s(l.desc).replace(/\s+-{2,}\s+/g, ' - '), cost: +l.cost || 0, qty: +l.qty || 0, unit: l.unit || '', cat: l.cat || d.label, type: l.type || 'labor', mult: l.mult || 'type', calcNote: l.calcNote || '' };
      if (l.notes) o.notes = l.notes;
      return o;
    });
    if (laborBlank) {
      var any = false;
      lines.forEach(function(l){ if (l.type === 'labor') { any = true; l.cost = 0; l.laborNeeded = true; if (!/labor rate needed/.test(l.desc)) l.desc += ' — labor rate needed'; l.notes = 'labor rate needed: enter the labor rate (no rate is guessed)'; l.calcNote = 'labor rate needed'; } });
      if (!any && lines.length) lines.push({ desc: d.label + ' labor — labor rate needed', cost: 0, qty: 1, unit: '', cat: lines[0].cat, type: 'labor', mult: 'type', laborNeeded: true, notes: 'labor rate needed: enter the labor rate (no rate is guessed)', calcNote: 'labor rate needed' });
    }
    var st = {}; try { st = Object.assign({}, settings); } catch (e) {}
    var T = PB.totalsOf ? PB.totalsOf(lines, st) : {};
    return { ok: true, key: key, label: d.label, lines: lines, text: out.text, laborNeeded: laborBlank, totals: { cost: Math.round((T.totalCost || 0) * 100) / 100, charge: Math.round((T.totalCharge || 0) * 100) / 100 } };
  });
};

/* ── the estimate records (the same ones the builder saves) ── */
function stGet(k){ try { return Promise.resolve(W.storage && W.storage.get ? W.storage.get(k, true) : null).then(function(r){ return r && r.value != null ? arr(r.value) : []; }, function(){ return []; }); } catch (e) { return Promise.resolve([]); } }
function idbList(){ try { return Promise.resolve(typeof W.idbGet === 'function' ? W.idbGet('estimates') : null).then(arr, function(){ return []; }); } catch (e) { return Promise.resolve([]); } }
function allEsts(){
  return Promise.all([ready() ? Promise.resolve(estimates) : stGet('gc_ests_v2'), idbList()]).then(function(r){
    var by = {}, order = [];
    arr(r[0]).concat(arr(r[1])).forEach(function(e){ var id = s(e.id); if (!id) return; var tomb = false; try { tomb = typeof W._gcIsTombstoned === 'function' && W._gcIsTombstoned('estimates', id); } catch (x) {} if (tomb) return; if (!by[id]) { by[id] = e; order.push(id); } else if (s(e.savedAt || e.updatedAt) > s(by[id].savedAt || by[id].updatedAt)) by[id] = e; });
    return order.map(function(id){ return by[id]; });
  });
}
function forJob(list, o){
  var pid = s(o.pid), cl = low(o.client), jn = low(o.jobName);
  return list.filter(function(e){
    if (pid && [e.pid, e.leadId, e.jobId, e.projectId].map(s).indexOf(pid) >= 0) return true;
    if (o.planId && e.fromPlan === o.planId) return true;
    if (cl && (low(e.gc) === cl || low(e.client) === cl)) return true;
    return !!(jn && low(e.name).indexOf(jn) >= 0);
  });
}
function brief(e, planId){
  var L = arr(e.lines), plan = L.filter(function(l){ return l.pb && l.pb.planId; }).length, calc = L.filter(function(l){ return l.calc; }).length;
  return { id: e.id, name: s(e.name) || s(e.num) || 'Estimate', num: s(e.num), status: s(e.status) || 'Draft', total: +e.totalCharge || 0, lines: L.length, planLines: plan, calcLines: calc, handLines: L.length - plan,
    fromPlan: s(e.fromPlan), planName: s(e.pbPlanName), linked: !!planId && e.fromPlan === planId, pid: s(e.pid || e.leadId), savedAt: s(e.savedAt || e.updatedAt), locked: LOCKED.test(s(e.status)) };
}
M.estimates = function(o){ o = o || {}; return allEsts().then(function(L){ return (o.all ? L : forJob(L, o)).filter(function(e){ return !e._isDraft || arr(e.lines).length; }).map(function(e){ return brief(e, o.planId); }); }); };

/* the estimate a plan goes into: one made by hand and linked to it (the newest link), else patch PBEST's own */
function estIdFor(plan){
  return allEsts().then(function(L){
    var c = L.filter(function(e){ return e.fromPlan === plan.id && e.pbLinked; }).sort(function(a, b){ return s(b.pbLinkedAt).localeCompare(s(a.pbLinkedAt)); });
    return c.length ? c[0].id : '';
  });
}
M.estIdFor = estIdFor;
var up0 = PB.upsertEstimate, LQ = Promise.resolve();
PB.upsertEstimate = function(plan){
  var p = LQ.then(function(){ return estIdFor(plan).catch(function(){ return ''; }); }).then(function(id){ return up0(id ? Object.assign({}, plan, { _estId: id }) : plan); });
  LQ = p.catch(function(){}); return p;
};
/* write one estimate record: the builder's screen copy is the newest when it is open on it */
function edit(id, fn){
  var go = LQ.then(function(){
    return Promise.resolve(PB._newestEst ? PB._newestEst(id) : null).then(function(est){
      if (!est) return { ok: false, why: 'that estimate is not on this computer' };
      if (ready()) { try { openSlots.forEach(function(sl, ix){ if (sl && sl._savedEstId === id) est.lines = clone(ix === activeSlot ? lines : (sl.lines || [])); }); } catch (e) {} }
      var r = fn(est); if (r && r.ok === false) return r;
      var st = {}; try { st = Object.assign({}, settings); } catch (e) {}
      Object.assign(est, PB.totalsOf(arr(est.lines), st));
      var t = Math.max(Date.now(), (Date.parse(s(est.updatedAt || est.savedAt)) || 0) + 1), at = new Date(t).toISOString();
      est.pbRev = (+est.pbRev || 0) + 1; est.savedAt = est.updatedAt = at;
      return PB._writeEst(est).then(function(){ return Object.assign({ ok: true, id: est.id, name: est.name, total: Math.round((+est.totalCharge || 0) * 100) / 100, lines: arr(est.lines).length }, r || {}); });
    });
  });
  LQ = go.catch(function(){}); return go;
}
M.link = function(estId, plan){
  if (!canEst()) return Promise.resolve({ ok: false, why: NOPE });
  plan = plan || {}; if (!plan.id) return Promise.resolve({ ok: false, why: 'no plan' });
  return edit(estId, function(est){
    if (LOCKED.test(s(est.status))) return { ok: false, why: 'the estimate is ' + est.status + ': it is not changed' };
    est.fromPlan = plan.id; est.pbPlanName = s(plan.name); est.pbLinked = true; est.pbLinkedAt = nowIso(); est.pbLinkedBy = meName();
    if (!est.pid && !est.leadId && plan.pid) { if (plan.kind === 'lead') est.leadId = plan.pid; else { est.pid = plan.pid; est.jobId = plan.pid; } }
    est.pbWritten = est.pbWritten && est.fromPlan === plan.id ? est.pbWritten : {}; est.pbDeleted = arr(est.pbDeleted); est.pbArchived = arr(est.pbArchived);
    return { linked: plan.id };
  });
};
function meName(){ var u = meUser(); return s(u && u.name) || authEmail() || 'GrayCo'; }
M.newEstimate = function(o){
  o = o || {};
  if (!canEst()) return Promise.resolve({ ok: false, why: NOPE });
  var at = nowIso(), id = rid('est_'), st = {}; try { st = Object.assign({}, settings); } catch (e) {}
  var job = null; try { job = arr(W._crm && (o.kind === 'lead' ? W._crm.leads : W._crm.projects)).filter(function(p){ return s(p.id) === s(o.pid); })[0] || null; } catch (e) {}
  var est = { id: id, _isDraft: false, name: s(o.name) || s(o.jobName) || 'New estimate', gc: s(o.client || (job && job.client)), num: s(job && job.po), estimator: meName(), date: at.slice(0, 10), status: 'Draft', notes: '',
    address: s(job && job.address), po: s(job && job.po), scope: { text: '', inc: '', exc: '', notes: '' }, settings: st, jobMult: 'mat', ovrMult: 1.5, useOvr: false, lines: [], versions: [], versionNo: 1,
    firstSavedAt: at, createdAt: at, savedAt: at, updatedAt: at, source: 'estimate_builder' };
  if (o.pid) { if (o.kind === 'lead') est.leadId = o.pid; else { est.pid = o.pid; est.jobId = o.pid; } }
  if (o.planId) { est.fromPlan = o.planId; est.pbPlanName = s(o.planName); est.pbLinked = true; est.pbLinkedAt = at; est.pbLinkedBy = meName(); est.pbWritten = {}; est.pbDeleted = []; est.pbArchived = []; }
  Object.assign(est, PB.totalsOf([], st));
  return PB._writeEst(est).then(function(){ return { ok: true, id: id, name: est.name }; });
};
/* a calculator's lines into the estimate (from PlanBuilder): tagged, never touched by the plan */
M.addLines = function(estId, list, meta){
  meta = meta || {};
  if (!canEst()) return Promise.resolve({ ok: false, why: NOPE });
  var add = arr(list).filter(function(l){ return s(l.desc); });
  if (!add.length) return Promise.resolve({ ok: false, why: 'nothing to add' });
  return edit(estId, function(est){
    if (LOCKED.test(s(est.status))) return { ok: false, why: 'the estimate is ' + est.status + ': it is not changed' };
    var at = nowIso(), who = meName();
    add.forEach(function(l){
      var n = { id: rid('c'), desc: s(l.desc), cost: +l.cost || 0, qty: +l.qty || 0, cat: s(l.cat) || 'General', type: s(l.type) || 'labor', mult: s(l.mult) || 'type', calcNote: s(l.calcNote),
        calc: { key: s(meta.key), label: s(meta.label), from: 'planbuilder', planId: s(meta.planId), room: s(meta.room), at: at, by: who } };
      if (l.unit) n.unit = /^per /.test(l.unit) ? l.unit : 'per ' + l.unit;
      if (l.notes) n.notes = s(l.notes);
      if (l.laborNeeded) n.laborNeeded = true;
      est.lines = arr(est.lines).concat([n]);
    });
    return { added: add.length };
  });
};
/* 💲 a price typed in a calculator → a proposal (approved in 💲 Price changes; nothing changes before) */
M.propose = function(p){
  p = p || {};
  if (!(+p.newCost > 0)) return Promise.resolve({ ok: false, why: 'not a price' });
  return Promise.resolve(PB.matches ? PB.matches(p.name, p.unit) : []).then(function(m){
    var best = m && m[0] && m[0].score >= 0.75 ? m[0] : null;
    return PB.propose([{ kind: 'planbuilder', name: s(p.name), unit: s(p.unit) || 'EA', newCost: +p.newCost, cat: s(p.cat), target: best ? { key: best.key } : { newRate: { desc: s(p.name), unit: 'per ' + (s(p.unit) || 'EA'), cat: s(p.cat) || 'General', type: 'material' } }, source: { kind: 'planbuilder', calc: s(p.calc) } }], { kind: 'planbuilder', label: 'PlanBuilder calculator' });
  });
};
/* the same proposal templates (patch PORTALTPL): what the estimate uses, and the choice */
M.templates = function(estId){
  return Promise.resolve(PB._newestEst ? PB._newestEst(estId) : null).then(function(e){
    var T = W._gcEstTpl, L = []; try { L = T ? T.list().map(function(t){ return { id: t.id, name: t.name }; }) : []; } catch (x) {}
    var use = null; try { use = e && T ? T.forEst(e) : null; } catch (x) {}
    return { list: L, chosen: s(e && e.proposalTemplate), using: use ? use.name : 'GrayCo standard' };
  });
};
M.setTemplate = function(estId, tplId){ return edit(estId, function(est){ est.proposalTemplate = s(tplId); return {}; }); };

/* ── open the builder for PlanBuilder ── */
var CTX = null;
function tabBtn(name){ var b = null; D.querySelectorAll('#gc-est-wrap .tab').forEach(function(t){ if (!b && (t.getAttribute('onclick') || '').indexOf("'" + name + "'") >= 0) b = t; }); return b; }
function showSaved(){ try { sw('saved', tabBtn('saved')); } catch (e) { warn(e); } }
/* an estimate on the screen (the builder already open: no screen change) */
function openEst(id){
  return wait(ready, 30000).then(function(){
    if (estimates.some(function(e){ return e.id === id; })) { try { loadEst(id); } catch (e) { warn(e); } return true; }
    return Promise.resolve(PB._newestEst ? PB._newestEst(id) : null).then(function(e){ if (!e) return false; estimates.unshift(e); try { loadEst(id); } catch (x) { warn(x); } return true; });
  });
}
/* PlanBuilder in the CRM's 📐 tab: the builder opens OVER the PlanBuilder panel, under PlanBuilder's own top bar
   (📋 Estimate Builder there closes it again); PlanBuilder stays open underneath, exactly as it was */
function pbFrameEl(){ var out = null; D.querySelectorAll('iframe').forEach(function(f){ if (out) return; try { var r = f.getBoundingClientRect(); if (/\/planbuilder\//.test(f.src || '') && r.width > 200 && r.height > 200) out = f; } catch (e) {} }); return out; }
function place(){
  var ov = D.getElementById('gc-est-overlay'); if (!ov || !ov.classList.contains('gc-pbm-over')) return;
  var f = pbFrameEl(), top = 0, left = 0, w = innerWidth;
  if (f) { var r = f.getBoundingClientRect(), tb = 0; try { var t = f.contentDocument.querySelector('.topbar'); tb = t ? t.getBoundingClientRect().bottom : 0; } catch (e) {} top = Math.max(0, Math.round(r.top + tb)); left = Math.round(r.left); w = Math.round(r.width); }
  var want = { top: top + 'px', left: left + 'px', width: w + 'px', height: Math.max(320, innerHeight - top) + 'px', right: 'auto', bottom: 'auto' };
  Object.keys(want).forEach(function(k){ if (ov.style[k] !== want[k]) ov.style[k] = want[k]; });
  if (ov.style.getPropertyValue('padding-top') !== '0px') ov.style.setProperty('padding-top', '0px', 'important');   /* the room the full-screen builder keeps for the CRM's header */
}
function clearOver(){ var ov = D.getElementById('gc-est-overlay'); if (!ov || !ov.classList.contains('gc-pbm-over')) return; ov.classList.remove('gc-pbm-over'); ['top', 'left', 'width', 'height', 'right', 'bottom'].forEach(function(k){ ov.style[k] = ''; }); ov.style.removeProperty('padding-top'); }
W.addEventListener('resize', function(){ try { place(); } catch (e) {} });
/* any other way the builder is opened or closed puts it back to normal */
function wrapEB(){
  var b = EBo(); if (!b || b.__pbm) return;
  var o = b.open, c = b.close;
  b.open = function(){ if (!OPENING) clearOver(); return o.apply(this, arguments); };
  b.close = function(){ var r = c.apply(this, arguments); clearOver(); notify({ closed: true }); return r; };
  b.__pbm = true;
}
var OPENING = false;
M.isOpen = function(){ var ov = D.getElementById('gc-est-overlay'); return !!(ov && ov.classList.contains('gcv') && ov.classList.contains('gc-pbm-over')); };
M.closeBuilder = function(){ try { plainClose(); } catch (e) {} clearOver(); notify({ closed: true }); return true; };
M.openBuilder = function(o){
  o = o || {};
  if (!canEst()) return { ok: false, why: NOPE };
  CTX = Object.assign({}, o);
  wrapEB();
  try {
    if (o.embedded) { OPENING = true; plainOpen(); OPENING = false; var ov = D.getElementById('gc-est-overlay'); if (ov) { ov.classList.add('gc-pbm-over'); place(); } }
    else { clearOver(); EBo().open(); }
  } catch (e) { OPENING = false; warn(e); return { ok: false, why: 'the Estimate Builder did not open' }; }
  backBtn();
  wait(ready, 30000).then(function(){
    backBtn(); place();
    if (o.estId) openEst(o.estId).then(function(){ later(paintJob, 300); });
    else { showSaved(); paintJob(); }
  });
  return { ok: true, estId: o.estId || '' };
};
M.context = function(){ return CTX ? Object.assign({}, CTX) : null; };
function backBtn(){
  var bar = D.getElementById('gc-est-bar'); if (!bar) return;
  var b = D.getElementById('gc-pbm-back');
  if (!CTX || !CTX.embedded) { if (b) b.remove(); return; }
  if (!b) { b = D.createElement('button'); b.id = 'gc-pbm-back'; b.type = 'button'; b.style.cssText = 'background:#0e7490;border:1px solid #0e7490;color:#fff;border-radius:6px;padding:6px 14px;cursor:pointer;font-size:13px;font-weight:700;margin-left:6px'; b.onclick = function(){ M.closeBuilder(); }; bar.insertBefore(b, bar.children[1] || null); }
  b.textContent = '📐 Back to PlanBuilder';
}
/* the panel on Saved Estimates: this job's / client's estimates, link one to the plan, or start a new one */
function paintJob(){
  var tab = D.getElementById('tab-saved'); if (!tab || !CTX) return;
  backBtn();
  var box = D.getElementById('gc-pbm-job');
  if (!box) { box = D.createElement('div'); box.id = 'gc-pbm-job'; box.className = 'card'; box.style.cssText = 'border:2px solid #0e7490;margin-bottom:10px'; tab.insertBefore(box, tab.firstChild); }
  var o = CTX;
  box.innerHTML = '<div class="sect">📐 From PlanBuilder' + (o.jobName ? ' — ' + esc(o.jobName) : '') + '</div><div style="font-size:12px;color:var(--text2)">Reading the estimates…</div>';
  M.estimates(o).then(function(list){
    var h = '<div class="sect" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">📐 From PlanBuilder' + (o.jobName ? ' — ' + esc(o.jobName) : '') + (o.planName ? ' <span style="font-weight:400;font-size:12px;color:var(--text2)">plan "' + esc(o.planName) + '"</span>' : '') + '</div>';
    h += '<div style="font-size:12px;color:var(--text2);margin:0 0 6px">' + (o.pid ? 'Estimates for this ' + (o.kind === 'lead' ? 'lead' : 'job') + (o.client ? ' / client ' + esc(o.client) : '') : 'This plan is not tied to a CRM job yet: pick the job on PlanBuilder\'s Estimate screen, or start an estimate here and link it') + '. Every saved estimate is still in the list below.</div>';
    if (!list.length) h += '<div style="font-size:12px;padding:6px 0">No estimates for it yet.</div>';
    list.forEach(function(e){
      h += '<div class="mr" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap" data-pbm-est="' + esc(e.id) + '"><div style="flex:1;min-width:180px"><b>' + esc(e.name) + '</b>' + (e.num ? ' <span style="color:var(--text2)">#' + esc(e.num) + '</span>' : '') +
        '<div style="font-size:11px;color:var(--text2)">' + esc(e.status) + ' · ' + e.lines + ' lines (' + e.planLines + ' 📐 from the plan · ' + e.handLines + ' ✋ by hand' + (e.calcLines ? ', ' + e.calcLines + ' 🧮 calculator' : '') + ')' + (e.fromPlan && !e.linked ? ' · plan "' + esc(e.planName) + '"' : '') + '</div></div>' +
        '<b style="color:var(--green)">' + money(e.total) + '</b>' +
        (e.linked ? '<span class="btn sm" style="background:#ecfeff;color:#0e7490;cursor:default">🔗 this plan</span>' : (o.planId && !e.locked ? '<button class="btn sm" data-pbm-link="' + esc(e.id) + '" title="The plan\'s lines go into this estimate; the lines typed by hand stay as they are">🔗 Link to this plan</button>' : '')) +
        '<button class="btn sm pri" data-pbm-open="' + esc(e.id) + '">Open</button></div>';
    });
    h += '<div class="rb" style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap"><button class="btn pri" data-pbm-new>+ New estimate' + (o.jobName ? ' for ' + esc(o.jobName) : '') + '</button>' + (o.embedded ? '<button class="btn" data-pbm-back>📐 Back to PlanBuilder</button>' : '') + '<span id="gc-pbm-msg" style="font-size:12px;align-self:center"></span></div>';
    box.innerHTML = h;
  });
}
D.addEventListener('click', function(e){
  var t = e.target; if (!t || !t.closest) return;
  var op = t.closest('[data-pbm-open]'), lk = t.closest('[data-pbm-link]'), nw = t.closest('[data-pbm-new]'), bk = t.closest('[data-pbm-back]'), all = t.closest('[data-pbm-list]');
  if (!op && !lk && !nw && !bk && !all) return;
  e.preventDefault(); e.stopPropagation();
  var msg = function(m, bad){ var el = D.getElementById('gc-pbm-msg'); if (el) { el.textContent = m; el.style.color = bad ? 'var(--red)' : 'var(--green)'; } };
  if (bk) { M.closeBuilder(); return; }
  if (all) { showSaved(); paintJob(); return; }
  if (op) { var id = op.getAttribute('data-pbm-open'); if (CTX) CTX.estId = id; openEst(id); return; }
  if (lk && CTX) { lk.disabled = true; var eid = lk.getAttribute('data-pbm-link'); M.link(eid, { id: CTX.planId, name: CTX.planName, pid: CTX.pid, kind: CTX.kind }).then(function(r){ if (r && r.ok) { CTX.estId = eid; msg('Linked: the plan\'s lines go into it next time the plan is saved.'); notify({ linked: eid }); } else msg('Not linked: ' + ((r && r.why) || ''), true); paintJob(); }); return; }
  if (nw) { nw.disabled = true; var o = CTX || {}; M.newEstimate({ pid: o.pid, kind: o.kind, jobName: o.jobName, client: o.client, planId: o.planId, planName: o.planName, name: o.jobName ? o.jobName + ' — estimate' : '' }).then(function(r){ if (r && r.ok) { if (CTX) CTX.estId = r.id; notify({ linked: o.planId ? r.id : '' }); openEst(r.id); } else msg('Not made: ' + ((r && r.why) || ''), true); }); }
}, true);
/* PlanBuilder hears about a link (it saves the plan into that estimate) */
var LS = [];
M.on = function(f){ if (typeof f === 'function') LS.push(f); };
function notify(d){ LS.slice().forEach(function(f){ try { f(Object.assign({ planId: CTX && CTX.planId }, d)); } catch (e) {} }); }

/* ── the builder: plan lines, lines by hand and calculator lines, told apart ── */
function marks(){
  try {
    if (!ready()) return;
    var sl = openSlots[activeSlot], e = sl && estimates.filter(function(x){ return x.id === sl._savedEstId; })[0];
    var w = D.getElementById('est-lines'), old = D.getElementById('gc-pbm-banner');
    var L = Array.isArray(lines) ? lines : [], plan = L.filter(function(l){ return l.pb && l.pb.planId; }), calc = L.filter(function(l){ return l.calc && l.calc.from === 'planbuilder'; });
    D.querySelectorAll('#est-lines .el[data-lineid]').forEach(function(row){
      var id = row.getAttribute('data-lineid'), l = L.filter(function(x){ return x.id === id; })[0];
      if (!l) return;
      if (l.pb && l.pb.planId) { row.style.boxShadow = 'inset 4px 0 0 #0e7490'; row.title = '📐 From the plan: it follows the plan (what you change here is kept)'; }
      else if (l.calc) { row.style.boxShadow = 'inset 4px 0 0 #d97706'; row.title = '🧮 From the ' + (l.calc.label || 'calculator') + ' in PlanBuilder: the plan never changes it'; }
      if (l.laborNeeded && !(+l.cost > 0)) row.style.outline = '1px dashed #dc2626';
    });
    if (!e || (!e.fromPlan && !calc.length) || !w) { if (old) old.remove(); return; }
    if (!old) { old = D.createElement('div'); old.id = 'gc-pbm-banner'; old.style.cssText = 'display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:0 0 8px;padding:6px 10px;border:1px dashed #0e7490;border-radius:8px;font-size:12px'; w.parentNode.insertBefore(old, w); }
    var need = L.filter(function(l){ return l.laborNeeded && !(+l.cost > 0); }).length;
    old.innerHTML = '<span><b style="color:#0e7490">▌📐 ' + plan.length + '</b> from the plan</span><span><b>✋ ' + (L.length - plan.length - calc.length) + '</b> by hand (the plan never changes them)</span>' + (calc.length ? '<span><b style="color:#d97706">▌🧮 ' + calc.length + '</b> calculator lines from PlanBuilder</span>' : '') +
      (need ? '<span style="color:#dc2626;font-weight:700">' + need + ' labor rate' + (need > 1 ? 's' : '') + ' needed</span>' : '') + (CTX ? '<button class="btn sm" data-pbm-list>📋 All estimates for this job</button>' : '');
  } catch (x) {}
}
try { if (typeof renderLines === 'function' && !renderLines.__pbm) { var _rl = renderLines; renderLines = function(){ var r = _rl.apply(this, arguments); marks(); return r; }; renderLines.__pbm = true; } } catch (e) { warn(e); }

/* ── PlanBuilder in its own window: /?pbmanual=<job>&plan=<plan>[&name=…] opens the builder here (same sign-in) ── */
var routed = false;
function route(){
  if (routed) return; var q; try { q = new URLSearchParams(location.search); } catch (e) { return; }
  if (!q.has('pbmanual')) { routed = true; return; }
  if (!authEmail() || !(W._crm && arr(W._crm.users).length)) return;
  routed = true;
  var pid = s(q.get('pbmanual')); if (pid === 'all') pid = '';
  M.openBuilder({ pid: pid, kind: s(q.get('kind')), planId: s(q.get('plan')), planName: s(q.get('planName')), jobName: s(q.get('name')), client: s(q.get('client')), estId: s(q.get('pbest')), embedded: false });
}
(function first(n){ route(); if (!routed && n < 200) later(function(){ first(n + 1); }, 500); })(0);
D.addEventListener('visibilitychange', function(){ if (!D.hidden) route(); });

try { console.log('[GC] 📋 Estimate Builder ↔ 📐 PlanBuilder: one builder, the same calculators (patch PBMANUAL) — _gcPBMANUAL'); } catch (e) {}
})();
</script>