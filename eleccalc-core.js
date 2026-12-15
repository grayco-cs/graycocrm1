/* eleccalc-core.js — patch ELECCALC: ELECTRICAL TAKEOFF (pure; no page, no network, no timers). Residential + light commercial.
   Owner 12/15: "Calculate amount of electrical wire needed, boxes, switches, breakers, etc."
   Used by the Estimate Builder's ⚡ Electrical calculator (eleccalc-ui.js) and, later, the plan builder (devices placed on a plan).

   GElecCalc.compute(input, { code, prices }) → { lines, circuits, needsInfo, boxFill, settings, totals }
   INPUT — every number is counted / measured from a plan or typed by a person; NOTHING is invented here:
     { jobType: 'residential'|'commercial', wiring: 'NM'|'MC'|'THHN', ceilingFt, serviceAmps, panel: { x, y } (ft, plan coordinates) | null,
       rooms: [{ name, type (bedroom, kitchen, bath, living, hall, garage, outdoor, laundry, closet, dining, family, office, …), w, l, x, y (ft),
                 workType: 'new'|'old', homeRunFt (typed), runFt (typed device-to-device total), pos: { recep: [{x,y}], light: [...] } (from a plan),
                 devices: { recep, gfci, wp, switch1, switch3, switch4, dimmer, light, fan, bathfan, smoke, co, smokeco } }],
       appliances: [{ kind (range, dryer, waterHeater, hvac, airHandler, dishwasher, disposal, microwave, fridge, ev, cooktop, wallOven, other), room, amps, volts, homeRunFt }],
       boxChecks: [{ name, volume, gauge, cables2, cables3, devices, clamps }], settings: { …overrides } }
   code: key → { value, ref, label, confirmed } (codeprofiles-core.js rule() for the job's place); without it the model base is used and labeled.
   prices: [{ name, sku, cost, unit, src }] — the CRM's own price sources only (Rate Book / Products / store prices). No match → "price needed".
   Anything that cannot be determined → a "Needs info" line, never a guess. Labor is always "Sub needed". */
(function(root, factory){
  var M = factory();
  if (typeof module === 'object' && module.exports) module.exports = M;
  if (root) root.GElecCalc = M;
})(typeof window !== 'undefined' ? window : null, function(){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function n(v){ var x = parseFloat(v); return isFinite(x) ? x : 0; }
function has(v){ return v !== null && v !== undefined && v !== '' && isFinite(parseFloat(v)); }
function r1(v){ return Math.round(v * 10) / 10; }
function ceil(v){ return Math.ceil(v - 1e-9); }

/* ── settings: defaults SHOWN and editable (rule = why) ── */
var DEFAULTS = {
  generalRecepAmps: 20, lightingAmps: 15, recepVA: 180, lightVA: 100, loadPct: 80,
  bathCircuitPer: 'each', smokeCircuit: 'dedicated', gfciMethod: 'receptacle', recepRating: '15',
  recepHeightIn: 16, switchHeightIn: 48, counterHeightIn: 44, makeupFt: 1, panelMakeupFt: 3, routingFactor: 1.15, wastePct: 10,
  maxGang: 3, staplesSpacingFt: 4.5, staplesPerPack: 100, nutsPerSpliceBox: 3, nutsPerEndBox: 1, nutsPerPack: 100, sparePct: 20,
  box1g: 18, box2g: 32, box3g: 49, boxRound: 20.3, boxFan: 20.3, box4sq: 30.3, boxWp: 18, internalClamps: 0,
  rangeAmps: 50, dryerAmps: 30, waterHeaterAmps: 30, dishwasherAmps: 20, disposalAmps: 20, microwaveAmps: 20, fridgeAmps: 20
};
var INFO = {
  generalRecepAmps: ['General-purpose receptacle circuits (A)', 'NEC allows 15 or 20 A (210.23) — your choice'],
  lightingAmps: ['Lighting circuits (A)', 'NEC allows 15 or 20 A (210.23) — your choice'],
  recepVA: ['VA counted per receptacle', 'NEC 220.14(I): 180 VA per receptacle (commercial load rule, used here to cap a circuit)'],
  lightVA: ['VA counted per light / fan', 'contractor setting — LED fixtures draw less; use your fixtures'],
  loadPct: ['Load a circuit to (%)', 'contractor practice: 80 % of the breaker (NEC 210.20(A) continuous loads)'],
  bathCircuitPer: ['Bath receptacle circuits', '"each" = one 20 A per bathroom (practice); "shared" = one 20 A for all bathroom receptacles (NEC 210.11(C)(3))'],
  smokeCircuit: ['Smoke / CO alarms', '"dedicated" = their own 15 A circuit; "lighting" = on the nearest lighting circuit'],
  gfciMethod: ['GFCI protection by', '"receptacle" = a GFCI receptacle first in each GFCI room; "breaker" = GFCI (or dual-function) breaker'],
  recepRating: ['Receptacle rating on 20 A circuits', '"15" = 15 A duplex allowed on 20 A circuits with 2+ outlets (NEC 210.21(B)(3)); "match" = 20 A'],
  recepHeightIn: ['Receptacle height (in)', 'typical — used for the drop from the top plate'], switchHeightIn: ['Switch height (in)', 'typical'], counterHeightIn: ['Counter receptacle height (in)', 'typical'],
  makeupFt: ['Make-up per cable end at a box (ft)', 'NEC 300.14 needs 6 in free conductor; 1 ft = practice'], panelMakeupFt: ['Make-up at the panel (ft)', 'practice'],
  routingFactor: ['Routing allowance (× straight path)', 'contractor setting — around framing / obstacles'], wastePct: ['Wire waste (%)', 'contractor setting'],
  maxGang: ['Most switches in one box', 'practice'], staplesSpacingFt: ['Staple spacing (ft)', 'NEC 334.30: within 12 in of a box and every 4.5 ft'], staplesPerPack: ['Staples per pack', 'pack size'],
  nutsPerSpliceBox: ['Wire nuts per box with a splice', 'practice: hot + neutral + ground'], nutsPerEndBox: ['Wire nuts per end-of-run box', 'practice: ground pigtail'], nutsPerPack: ['Wire nuts per pack', 'pack size'],
  sparePct: ['Spare panel spaces (%)', 'contractor setting'],
  box1g: ['1-gang box volume (cu in)', 'typical — use the volume marked in your box'], box2g: ['2-gang box volume', 'typical — marked volume'], box3g: ['3-gang box volume', 'typical — marked volume'],
  boxRound: ['Ceiling (round) box volume', 'typical — marked volume'], boxFan: ['Fan-rated box volume', 'typical — marked volume'], box4sq: ['4 in square box volume', 'NEC Table 314.16(A): 4 × 1-1/2 in square = 21.0; 4 × 2-1/8 = 30.3'], boxWp: ['Weatherproof box volume', 'typical — marked volume'],
  internalClamps: ['Internal cable clamps per box', 'NEC 314.16(B)(2): 1 if the box has any; plastic nail-on boxes: 0'],
  rangeAmps: ['Range (A)', 'typical 40–50 A — use the nameplate'], dryerAmps: ['Dryer (A)', 'typical 30 A — nameplate'], waterHeaterAmps: ['Water heater (A)', '4500 W / 240 V × 125 % (NEC 422.13) → 30 A — nameplate'],
  dishwasherAmps: ['Dishwasher (A)', 'nameplate (15 or 20 A)'], disposalAmps: ['Disposal (A)', 'nameplate'], microwaveAmps: ['Microwave (A)', 'nameplate'], fridgeAmps: ['Refrigerator (A)', 'practice: own 20 A']
};
/* NEC Table 310.16, 60 °C column (NM-B, 334.80) — breaker → copper AWG */
var WIRE_BY_AMPS = { 15: 14, 20: 12, 30: 10, 40: 8, 50: 6, 60: 4 };
var VOL_PER = { 14: 2.0, 12: 2.25, 10: 2.5, 8: 3.0, 6: 5.0 };   /* NEC Table 314.16(B) cu in per conductor */
var STD_BREAKERS = [15, 20, 25, 30, 35, 40, 45, 50, 60, 70, 80, 90, 100];

var APPL = {
  range:       { label: 'Range', volts: 240, set: 'rangeAmps', neutral: true, box: '4sq', recep: '50 A range receptacle (4-wire)' },
  dryer:       { label: 'Dryer', volts: 240, set: 'dryerAmps', neutral: true, box: '4sq', recep: '30 A dryer receptacle (4-wire)' },
  waterHeater: { label: 'Water heater', volts: 240, set: 'waterHeaterAmps', neutral: false, box: '', recep: '', note: 'hard-wired; disconnect within sight (NEC 422.31)' },
  hvac:        { label: 'HVAC condenser / heat pump', volts: 240, set: '', neutral: false, box: '', recep: '', disconnect: true, note: 'breaker = nameplate MOCP (NEC 440); disconnect within sight (440.14)' },
  airHandler:  { label: 'Air handler / furnace', volts: 240, set: '', neutral: false, box: '', recep: '', note: 'breaker = nameplate MOCP (heat strips)' },
  dishwasher:  { label: 'Dishwasher', volts: 120, set: 'dishwasherAmps', neutral: true, box: '', recep: '', gfciAppl: true },
  disposal:    { label: 'Disposal', volts: 120, set: 'disposalAmps', neutral: true, box: '1g', recep: 'switch' },
  microwave:   { label: 'Microwave', volts: 120, set: 'microwaveAmps', neutral: true, box: '1g', recep: 'receptacle' },
  fridge:      { label: 'Refrigerator', volts: 120, set: 'fridgeAmps', neutral: true, box: '1g', recep: 'receptacle' },
  ev:          { label: 'EV charger', volts: 240, set: '', neutral: false, box: '', recep: '', ev: true, note: 'breaker ≥ 125 % of the charger rating (NEC 625.40)' },
  cooktop:     { label: 'Cooktop', volts: 240, set: '', neutral: true, box: '', recep: '' },
  wallOven:    { label: 'Wall oven', volts: 240, set: '', neutral: true, box: '', recep: '' },
  other:       { label: 'Other dedicated circuit', volts: 120, set: '', neutral: true, box: '', recep: '' }
};
var ROOM_ALIASES = [['bath', /bath|powder|restroom|toilet/], ['kitchen', /kitchen|kitchenette/], ['bedroom', /bed|master|guest room|nursery/], ['laundry', /laundry|utility/], ['garage', /garage/], ['outdoor', /outdoor|exterior|porch|patio|deck|outside/],
  ['closet', /closet|wic|walk-?in/], ['hall', /hall|foyer|entry|stair|corridor/], ['dining', /dining/], ['family', /family|great room|bonus/], ['living', /living/], ['den', /den|office|study|library/], ['rec', /rec|game|media|theater/], ['sunroom', /sun ?room/], ['basement', /basement/], ['crawl', /crawl/]];
function roomType(r){ var t = low(r && (r.type || r.name)); for (var i = 0; i < ROOM_ALIASES.length; i++) if (ROOM_ALIASES[i][1].test(t)) return ROOM_ALIASES[i][0]; return t || 'room'; }

/* the code value for a key (the job's place), else the model base, labeled */
var BASE = { 'elec.afciRooms': ['kitchen', 'family', 'dining', 'living', 'parlor', 'library', 'den', 'bedroom', 'sunroom', 'rec', 'closet', 'hall', 'laundry'], 'elec.afciRooms#ref': 'NEC 210.12',
  'elec.gfciRooms': ['bath', 'garage', 'outdoor', 'crawl', 'basement', 'kitchen', 'laundry', 'boathouse'], 'elec.gfciRooms#ref': 'NEC 210.8(A)',
  'elec.gfciAppliances': ['dishwasher'], 'elec.gfciAppliances#ref': 'NEC 210.8(D)', 'elec.smallApplianceCircuits': 2, 'elec.smallApplianceCircuits#ref': 'NEC 210.11(C)(1)',
  'elec.recepSpacingFt': 12, 'elec.recepSpacingFt#ref': 'NEC 210.52(A)(1)', 'elec.smokeEachBedroom': true, 'elec.smokeEachBedroom#ref': 'IRC R314.3' };
function codeOf(opts, key){
  var c = null; try { if (opts && typeof opts.code === 'function') c = opts.code(key); } catch (e) { c = null; }
  if (c && c.value !== undefined) return c;
  return { key: key, value: BASE[key], ref: BASE[key + '#ref'] || key, confirmed: false, label: (BASE[key + '#ref'] || key) + ' — model code — confirm local' };
}

/* ── prices: CRM sources only, matched by name / SKU words; nothing invented ── */
function priceFor(item, prices){
  if (!item.match) return null;
  var best = null;
  arr(prices).forEach(function(p){
    if (!p || !(n(p.cost) > 0)) return;
    var name = low(p.name || p.desc) + ' ' + low(p.sku);
    if (!item.match.every(function(rx){ return rx.test(name); })) return;
    if (item.not && item.not.some(function(rx){ return rx.test(name); })) return;
    var total, per = null, qty = item.qty;
    if (item.unit === 'ft') { var m = /(\d{2,4})\s*(?:ft|')/.exec(name); if (!m) return; var len = +m[1], rolls = ceil(qty / len); total = rolls * n(p.cost); per = rolls + ' × ' + len + ' ft roll @ $' + n(p.cost).toFixed(2); }
    else if (item.pack) { var pk = /(\d{2,4})\s*(?:pk|pack|ct|pc)/.exec(name); var size = pk ? +pk[1] : 0; if (!size) return; var packs = ceil(qty / size); total = packs * n(p.cost); per = packs + ' × ' + size + '-pack @ $' + n(p.cost).toFixed(2); }
    else { total = qty * n(p.cost); per = qty + ' × $' + n(p.cost).toFixed(2); }
    if (!best || total < best.total) best = { total: Math.round(total * 100) / 100, unitCost: n(p.cost), per: per, src: s(p.src) || 'price list', name: s(p.name || p.desc), sku: s(p.sku) };
  });
  return best;
}

function compute(input, opts){
  input = input || {}; opts = opts || {};
  var S = Object.assign({}, DEFAULTS, input.settings || {});
  var wiring = /mc/i.test(input.wiring) ? 'MC' : /thhn|conduit|emt/i.test(input.wiring) ? 'THHN' : 'NM';
  var lines = [], needs = [], circuits = [], boxes = [], checks = [];
  function need(item, why){ needs.push({ item: item, why: why }); lines.push({ group: 'Needs info', item: item, qty: null, unit: '', rule: why, status: 'needs-info' }); }
  var ceilFt = has(input.ceilingFt) ? n(input.ceilingFt) : null;
  if (ceilFt == null) need('Ceiling height', 'used for every drop from the top plate to a box — measure it or read it from the plan');
  var panel = input.panel && has(input.panel.x) && has(input.panel.y) ? { x: n(input.panel.x), y: n(input.panel.y) } : null;
  var afci = codeOf(opts, 'elec.afciRooms'), gfci = codeOf(opts, 'elec.gfciRooms'), gfciAp = codeOf(opts, 'elec.gfciAppliances'), saMin = codeOf(opts, 'elec.smallApplianceCircuits'), spacing = codeOf(opts, 'elec.recepSpacingFt'), smokeRule = codeOf(opts, 'elec.smokeEachBedroom');
  var AF = arr(afci.value), GF = arr(gfci.value), GFA = arr(gfciAp.value);
  var maxRecep = function(a){ return Math.max(1, Math.floor(a * 120 * S.loadPct / 100 / S.recepVA)); };
  var maxLight = function(a){ return Math.max(1, Math.floor(a * 120 * S.loadPct / 100 / S.lightVA)); };
  var rooms = arr(input.rooms).map(function(r, i){ var d = r.devices || {}; return { i: i, name: s(r.name) || ('Room ' + (i + 1)), type: roomType(r), r: r, w: has(r.w) ? n(r.w) : null, l: has(r.l) ? n(r.l) : null,
    x: has(r.x) ? n(r.x) : null, y: has(r.y) ? n(r.y) : null, work: low(r.workType || input.workType || 'new') === 'old' ? 'old' : 'new', d: { recep: n(d.recep), gfci: n(d.gfci), wp: n(d.wp), switch1: n(d.switch1), switch3: n(d.switch3), switch4: n(d.switch4), dimmer: n(d.dimmer),
    light: n(d.light), fan: n(d.fan), bathfan: n(d.bathfan), smoke: n(d.smoke), co: n(d.co), smokeco: n(d.smokeco) } }; });

  /* path helpers */
  function center(rm){ return rm.x != null && rm.y != null && rm.w != null && rm.l != null ? { x: rm.x + rm.w / 2, y: rm.y + rm.l / 2 } : (rm.x != null && rm.y != null ? { x: rm.x, y: rm.y } : null); }
  function homeRun(rm, label){
    if (has(rm.r.homeRunFt)) return { ft: n(rm.r.homeRunFt), rule: 'home run typed: ' + n(rm.r.homeRunFt) + ' ft' };
    var c = center(rm);
    if (panel && c && ceilFt != null) { var flat = (Math.abs(c.x - panel.x) + Math.abs(c.y - panel.y)) * S.routingFactor; return { ft: flat + ceilFt, rule: 'home run: panel → ' + rm.name + ' along the framing (|Δx|+|Δy|) ' + r1(flat / S.routingFactor) + ' ft × ' + S.routingFactor + ' routing + ' + ceilFt + ' ft up out of the panel' }; }
    need('Home run length — ' + label, !panel ? 'panel location not on the plan / not entered (or type the home-run length for ' + rm.name + ')' : 'room position not on the plan (or type the home-run length for ' + rm.name + ')');
    return null;
  }
  /* device-to-device length in a room for k boxes of a kind (plan positions, typed, or room size) */
  function between(rm, kind, k, wall){
    if (k <= 1) return { ft: 0, rule: '' };
    var P = rm.r.pos && arr(rm.r.pos[kind]);
    if (P && P.length >= 2) { var t = 0; for (var i = 1; i < P.length; i++) t += Math.abs(n(P[i].x) - n(P[i - 1].x)) + Math.abs(n(P[i].y) - n(P[i - 1].y)); return { ft: t * S.routingFactor, rule: 'plan positions ' + r1(t) + ' ft × ' + S.routingFactor }; }
    var typed = kind === 'recep' ? rm.r.runFt : kind === 'light' ? rm.r.lightRunFt : rm.r.smokeRunFt;
    if (has(typed)) return { ft: n(typed), typed: true, rule: 'typed ' + n(typed) + ' ft' };
    if (rm.w != null && rm.l != null) {
      if (wall) { var per = 2 * (rm.w + rm.l); return { ft: per * (k - 1) / k * S.routingFactor, rule: 'room ' + rm.w + '×' + rm.l + ' perimeter ' + per + ' ft × ' + (k - 1) + '/' + k + ' × ' + S.routingFactor }; }
      var sp = Math.sqrt(rm.w * rm.l / k); return { ft: sp * (k - 1) * S.routingFactor, rule: 'room ' + rm.w + '×' + rm.l + ': ' + (k - 1) + ' spans of √(area/' + k + ')=' + r1(sp) + ' ft × ' + S.routingFactor };
    }
    return null;
  }

  /* ── 1. circuits ── */
  var cid = 0;
  function newCircuit(kind, amps, label){ var c = { id: 'C' + (++cid), kind: kind, amps: amps, poles: 1, label: label, rooms: [], recep: 0, lights: 0, devices: 0, afci: false, gfci: false, gfciRooms: {}, ft: { two: 0, three: 0 }, rules: [], boxes: 0, wallBoxes: 0, share: {} }; circuits.push(c); return c; }
  function protect(c, rm, isRecep){ if (AF.indexOf(rm.type) >= 0) c.afci = true; if (isRecep && GF.indexOf(rm.type) >= 0) { c.gfci = true; c.gfciRooms[rm.name] = 1; } }
  /* receptacles by room class */
  var general = null, bathShared = null;
  rooms.forEach(function(rm){
    var rc = rm.d.recep + rm.d.gfci + rm.d.wp; if (!rc) return;
    if (rm.type === 'kitchen') {
      var k = Math.max(n(saMin.value) || 2, ceil(rc / maxRecep(20))), per = ceil(rc / k), left = rc;
      for (var i = 0; i < k; i++) { var c = newCircuit('sa', 20, rm.name + ' small-appliance ' + (i + 1)); c.rooms.push(rm); c.recep = Math.min(per, left); c.share[rm.i] = c.recep; left -= c.recep; protect(c, rm, true); c.rules.push(saMin.label + ': at least ' + (n(saMin.value) || 2) + ' × 20 A; ' + rc + ' receptacles ÷ ' + maxRecep(20) + ' per circuit'); }
      return;
    }
    if (rm.type === 'bath') {
      if (S.bathCircuitPer === 'shared' && bathShared && bathShared.recep + rc <= maxRecep(20)) { bathShared.rooms.push(rm); bathShared.recep += rc; bathShared.share[rm.i] = rc; protect(bathShared, rm, true); return; }
      var b = newCircuit('bath', 20, rm.name + ' receptacles'); b.rooms.push(rm); b.recep = rc; b.share[rm.i] = rc; protect(b, rm, true); b.rules.push('NEC 210.11(C)(3): bathroom receptacles on a 20 A circuit (setting: ' + S.bathCircuitPer + ')'); if (S.bathCircuitPer === 'shared') bathShared = b; return;
    }
    if (rm.type === 'laundry' || rm.type === 'garage') { var lc = newCircuit(rm.type, 20, rm.name + ' receptacles'); lc.rooms.push(rm); lc.recep = rc; lc.share[rm.i] = rc; protect(lc, rm, true); lc.rules.push((rm.type === 'laundry' ? 'NEC 210.11(C)(2)' : 'NEC 210.11(C)(4)') + ': a 20 A circuit'); return; }
    var cap = maxRecep(S.generalRecepAmps), left2 = rc;
    while (left2 > 0) {
      if (!general || general.recep >= cap) { general = newCircuit('recep', S.generalRecepAmps, 'General receptacles'); general.rules.push('max ' + cap + ' receptacles per ' + S.generalRecepAmps + ' A = ' + S.generalRecepAmps + ' A × 120 V × ' + S.loadPct + ' % ÷ ' + S.recepVA + ' VA'); }
      var take = Math.min(left2, cap - general.recep); general.recep += take; general.share[rm.i] = (general.share[rm.i] || 0) + take; left2 -= take; if (general.rooms.indexOf(rm) < 0) general.rooms.push(rm); protect(general, rm, true);
    }
  });
  /* lighting (lights, fans, bath fans; smoke when the setting says so) */
  var lighting = null, lcap = maxLight(S.lightingAmps);
  rooms.forEach(function(rm){
    var k = rm.d.light + rm.d.fan + rm.d.bathfan + (S.smokeCircuit === 'lighting' ? rm.d.smoke + rm.d.co + rm.d.smokeco : 0); if (!k) return;
    var left = k;
    while (left > 0) {
      if (!lighting || lighting.lights >= lcap) { lighting = newCircuit('light', S.lightingAmps, 'Lighting'); lighting.rules.push('max ' + lcap + ' lights / fans per ' + S.lightingAmps + ' A = ' + S.lightingAmps + ' A × 120 V × ' + S.loadPct + ' % ÷ ' + S.lightVA + ' VA'); }
      var t = Math.min(left, lcap - lighting.lights); lighting.lights += t; lighting.share[rm.i] = (lighting.share[rm.i] || 0) + t; left -= t; if (lighting.rooms.indexOf(rm) < 0) lighting.rooms.push(rm); protect(lighting, rm, false);
    }
  });
  var smokeRooms = rooms.filter(function(rm){ return rm.d.smoke + rm.d.co + rm.d.smokeco > 0; });
  var smokeC = null;
  if (S.smokeCircuit !== 'lighting' && smokeRooms.length) { smokeC = newCircuit('smoke', 15, 'Smoke / CO alarms (interconnected)'); smokeRooms.forEach(function(rm){ smokeC.rooms.push(rm); protect(smokeC, rm, false); }); smokeC.lights = smokeRooms.reduce(function(a, rm){ return a + rm.d.smoke + rm.d.co + rm.d.smokeco; }, 0); smokeC.rules.push('setting: smoke / CO on their own 15 A circuit; 14/3 between alarms for the interconnect (IRC R314.4)'); }
  /* dedicated appliances */
  arr(input.appliances).forEach(function(a, i){
    var A = APPL[a.kind] || APPL.other, rm = rooms.filter(function(r){ return low(r.name) === low(a.room); })[0] || { name: s(a.room) || A.label, type: low(a.room), r: { homeRunFt: a.homeRunFt }, x: null, y: null, w: null, l: null, d: {} };
    if (has(a.homeRunFt)) rm = Object.assign({}, rm, { r: Object.assign({}, rm.r, { homeRunFt: a.homeRunFt }) });
    var amps = has(a.amps) ? n(a.amps) : (A.set ? n(S[A.set]) : null), rule = has(a.amps) ? 'typed ' + n(a.amps) + ' A' : (A.set ? 'setting ' + INFO[A.set][0] + ' = ' + S[A.set] + ' A (' + INFO[A.set][1] + ')' : '');
    if (A.ev && has(a.amps)) { var need125 = n(a.amps) * 1.25; amps = STD_BREAKERS.filter(function(b){ return b >= need125; })[0]; rule = 'charger ' + n(a.amps) + ' A × 125 % = ' + need125 + ' A → ' + amps + ' A breaker (NEC 625.40)'; }
    if (!amps) { need(A.label + ' — breaker size', (A.note || 'nameplate') + ' — read the nameplate / spec sheet and type the amps'); return; }
    var c = newCircuit('appl', amps, A.label + (a.label ? ' (' + a.label + ')' : '')); c.poles = (has(a.volts) ? n(a.volts) : A.volts) >= 208 ? 2 : 1; c.appl = a.kind; c.neutral = A.neutral; c.rooms.push(rm); c.devices = 1; c.rules.push(rule + (A.note ? '; ' + A.note : ''));
    if (A.gfciAppl && GFA.indexOf(a.kind) >= 0) { c.gfci = true; c.rules.push(gfciAp.label); }
    if (c.poles === 1 && AF.indexOf(rm.type) >= 0) c.afci = true;
    c.box = A.box; c.recepName = A.recep; c.disconnect = !!A.disconnect;
  });

  /* ── 2. wire per circuit: home run + device-to-device + drops + make-up ── */
  function gaugeFor(a){ return WIRE_BY_AMPS[a] || null; }
  var wire = {};   /* 'g/c' → ft */
  function addWire(g, c3, ft, why, circ){ if (!(ft > 0)) return; var k = g + '/' + (c3 ? 3 : 2); wire[k] = (wire[k] || 0) + ft; if (circ) circ.rules.push(why); }
  function drop(hIn){ return ceilFt == null ? 0 : Math.max(0, ceilFt - hIn / 12); }
  circuits.forEach(function(c){
    var g = gaugeFor(c.amps);
    if (!g) { need('Wire size — ' + c.label + ' (' + c.amps + ' A)', 'no NM-B size set for ' + c.amps + ' A here — the electrician picks the conductor (NEC 310.16)'); c.noWire = true; return; }
    c.gauge = g;
    var first = c.rooms[0], hr = first ? homeRun(first, c.label) : null, total = 0, parts = [];
    var three = c.kind === 'appl' && c.neutral && c.poles === 2;
    if (hr) { total += hr.ft + S.panelMakeupFt; parts.push(hr.rule + ' + ' + S.panelMakeupFt + ' ft panel make-up'); } else c.missingRun = true;
    var boxesOn = 0;
    if (c.kind === 'appl') {
      boxesOn = c.box ? 1 : 0; if (c.box || c.recepName) { total += drop(c.box === '4sq' ? 30 : S.recepHeightIn) + S.makeupFt; parts.push('drop ' + r1(drop(30)) + ' ft + ' + S.makeupFt + ' ft make-up'); }
      else { total += 3; parts.push('3 ft to the appliance / disconnect (practice)'); }
    } else if (c.kind === 'smoke') {
      var al = c.lights; boxesOn = al;
      /* home run 14/2 to the first alarm; 14/3 between alarms: room-center to room-center */
      var run3 = 0, ok = true;
      for (var i = 1; i < c.rooms.length; i++) { var a0 = center(c.rooms[i - 1]), a1 = center(c.rooms[i]); if (a0 && a1) run3 += (Math.abs(a1.x - a0.x) + Math.abs(a1.y - a0.y)) * S.routingFactor; else ok = false; }
      c.rooms.forEach(function(rm){ var k = rm.d.smoke + rm.d.co + rm.d.smokeco, b = between(rm, 'smoke', k, false); if (b && b.ft != null) run3 += b.ft; else if (k > 1) ok = false; });
      if (!ok) need('Interconnect run — ' + c.label, 'alarm rooms not placed on the plan (or type the run)');
      run3 += al * S.makeupFt * 2; addWire(g, true, run3, '14/3 interconnect ' + r1(run3) + ' ft (room to room + make-up)', c); c.ft.three += run3;
      total += S.makeupFt; parts.push('first alarm make-up ' + S.makeupFt + ' ft');
    } else {
      var isLight = c.kind === 'light';
      c.rooms.forEach(function(rm, ri){
        var k = c.share[rm.i] || 0; if (!k) return;   /* this circuit's share of the room (a room can span circuits) */
        boxesOn += k;
        var b = between(rm, isLight ? 'light' : 'recep', k, !isLight);
        if (!b || b.ft == null) { need('Device-to-device run — ' + rm.name + ' (' + c.label + ')', 'no room size, plan positions or typed run for ' + rm.name); c.missingRun = true; }
        else if (b.ft > 0) { total += b.ft; parts.push(rm.name + ': ' + b.rule); }
        if (ri > 0) { var p0 = center(c.rooms[ri - 1]), p1 = center(rm); if (p0 && p1) { var hop = (Math.abs(p1.x - p0.x) + Math.abs(p1.y - p0.y)) * S.routingFactor; total += hop; parts.push('room to room ' + r1(hop) + ' ft'); } else { need('Room-to-room run — ' + c.label, rm.name + ' not placed on the plan'); c.missingRun = true; } }
        if (!isLight) { var h = (rm.type === 'kitchen' || rm.type === 'bath') ? S.counterHeightIn : S.recepHeightIn, dd = drop(h) * (2 * k - 1); total += dd; parts.push(k + ' wall boxes: ' + (2 * k - 1) + ' drops × ' + r1(drop(h)) + ' ft (ceiling ' + ceilFt + ' ft − ' + h + ' in)'); c.wallBoxes += k; }
        else {
          /* switches: the room's switch box (one drop down, one up), switch to first light (half the room), travelers 3-way / 4-way on /3 */
          var sw = rm.d.switch1 + rm.d.dimmer + rm.d.switch3 + rm.d.switch4;
          if (sw && !rm.swDone) {
            rm.swDone = true;
            var dsw = drop(S.switchHeightIn) * 2; total += dsw; parts.push(rm.name + ' switch leg: 2 drops × ' + r1(drop(S.switchHeightIn)) + ' ft');
            if (rm.w != null && rm.l != null) { var leg = Math.max(rm.w, rm.l) / 2 * S.routingFactor; total += leg; parts.push('switch → first light ' + r1(leg) + ' ft (half the long side)'); } else { need('Switch-leg run — ' + rm.name, 'room size not given'); c.missingRun = true; }
            var trav = (rm.d.switch3 > 1 ? rm.d.switch3 - 1 : 0) + rm.d.switch4;
            if (trav) { if (rm.w != null && rm.l != null) { var tf = trav * (Math.max(rm.w, rm.l) * S.routingFactor + drop(S.switchHeightIn) * 2); addWire(g, true, tf, rm.name + ': ' + trav + ' traveler run(s) on ' + g + '/3 = long side × ' + S.routingFactor + ' + 2 drops each', c); c.ft.three += tf; } else need('Traveler run — ' + rm.name, 'room size not given'); }
            c.wallBoxes += 1;
          }
        }
        total += k * S.makeupFt * 2; parts.push(k + ' boxes × 2 cable ends × ' + S.makeupFt + ' ft make-up');
      });
    }
    c.boxes = boxesOn; c.ft.two += total; addWire(g, three, total, '', null);
    c.lengthRule = parts.join(' + ');
    c.wire = g + '/' + (three ? 3 : 2);
  });

  /* ── 3. wire lines (waste on top) ── */
  var keys = Object.keys(wire).sort(function(a, b){ return n(b) - n(a) || (a < b ? -1 : 1); });
  var typeName = function(k){ return wiring === 'MC' ? k + ' MC cable' : wiring === 'THHN' ? k + ' (THHN in EMT)' : k + ' NM-B'; };
  keys.forEach(function(k){
    var raw = wire[k], qty = ceil(raw * (1 + S.wastePct / 100)), g = +k.split('/')[0], cnd = +k.split('/')[1];
    var circs = circuits.filter(function(c){ return c.gauge === g && ((cnd === 3 && (c.ft.three > 0 || c.wire === k)) || (cnd === 2 && c.wire === k)); }).map(function(c){ return c.id; });
    if (wiring === 'THHN') {
      var cond = cnd === 3 ? 4 : 3;   /* hots + neutral + ground */
      lines.push({ group: 'Wire', item: g + ' AWG THHN (' + cond + ' conductors: hot' + (cnd === 3 ? 's' : '') + ', neutral, ground)', qty: ceil(qty * cond), unit: 'ft', rule: r1(raw) + ' ft of runs × ' + cond + ' conductors + ' + S.wastePct + ' % waste (circuits ' + circs.join(', ') + ')', status: 'ok', match: [new RegExp('thhn'), new RegExp('\\b' + g + '\\s*awg')] });
      lines.push({ group: 'Wire', item: '1/2 in EMT conduit, 10 ft sticks (for ' + g + ' AWG runs)', qty: ceil(qty / 10), unit: 'ea', rule: qty + ' ft ÷ 10 ft — size conduit for the fill (NEC Ch. 9)', status: 'ok', match: [/1\/2/, /emt/] });
      return;
    }
    lines.push({ group: 'Wire', item: typeName(k), qty: qty, unit: 'ft', rule: r1(raw) + ' ft (home runs + device-to-device + drops + make-up) + ' + S.wastePct + ' % waste = ' + qty + ' ft — circuits ' + circs.join(', '), status: 'ok',
      match: wiring === 'MC' ? [new RegExp('\\b' + g + '/' + cnd + '\\b'), /\bmc\b/] : [new RegExp('\\b' + g + '/' + cnd + '\\b'), /nm-?b|romex/] });
  });

  /* ── 4. boxes, devices, plates (+ box fill) ── */
  var B = {};   /* box name → { qty, rule } */
  function addBox(name, k, why, vol, fill){ if (!k) return; B[name] = B[name] || { qty: 0, why: [], vol: vol }; B[name].qty += k; B[name].why.push(why); if (fill) boxes.push(fill); }
  var dev = {}; function addDev(name, k, why, match, not){ if (!k) return; dev[name] = dev[name] || { qty: 0, why: [], match: match, not: not }; dev[name].qty += k; dev[name].why.push(why); }
  function circOf(rm, kind){ return circuits.filter(function(c){ return c.rooms.indexOf(rm) >= 0 && (kind === 'light' ? c.kind === 'light' : kind === 'smoke' ? c.kind === 'smoke' : /recep|sa|bath|laundry|garage/.test(c.kind)); })[0]; }
  function fill(name, vol, g, c2, c3, devices, label){
    var cond = c2 * 2 + c3 * 3, gr = (c2 + c3) ? 1 : 0, yokes = devices * 2, cl = S.internalClamps ? 1 : 0, cnt = cond + gr + yokes + cl, needV = cnt * (VOL_PER[g] || 2.25);
    return { name: name, label: label, gauge: g, volume: vol, conductors: cnt, need: Math.round(needV * 100) / 100, ok: needV <= vol + 1e-9,
      rule: 'NEC 314.16(B): ' + cond + ' insulated + ' + gr + ' (all grounds) + ' + yokes + ' (' + devices + ' device' + (devices === 1 ? '' : 's') + ' × 2) + ' + cl + ' clamp = ' + cnt + ' × ' + (VOL_PER[g] || 2.25) + ' cu in (' + g + ' AWG) = ' + r1(needV) + ' of ' + vol + ' cu in' };
  }
  rooms.forEach(function(rm){
    var d = rm.d, nw = rm.work === 'old' ? 'old work' : 'new work', rc = circOf(rm, 'recep'), lc = circOf(rm, 'light');
    var gR = rc && rc.gauge || 12, gL = lc && lc.gauge || 14, outdoor = rm.type === 'outdoor';
    var nR = d.recep + d.gfci + d.wp;
    if (nR) {
      var nm = outdoor ? 'Weatherproof box, 1-gang' : '1-gang box, ' + nw;
      addBox(nm, nR, rm.name + ': ' + nR + ' receptacle' + (nR === 1 ? '' : 's'), outdoor ? S.boxWp : S.box1g, nR > 1 ? fill(nm, outdoor ? S.boxWp : S.box1g, gR, 2, 0, 1, rm.name + ' receptacle (pass-through)') : null);
      var gfciNeeded = rc && rc.gfci && S.gfciMethod === 'receptacle';
      var gN = d.gfci || (gfciNeeded ? circuits.filter(function(c){ return c.gfci && c.share[rm.i] && /recep|sa|bath|laundry|garage/.test(c.kind); }).length : 0);   /* one GFCI first on each protected circuit in the room */
      var plain = nR - gN, r20 = rc && rc.amps === 20 && S.recepRating === 'match';
      addDev(r20 ? '20 A duplex receptacle, tamper-resistant' + (outdoor ? ', weather-resistant' : '') : '15 A duplex receptacle, tamper-resistant' + (outdoor ? ', weather-resistant' : ''), plain, rm.name + (r20 ? '' : (rc && rc.amps === 20 ? ' (15 A allowed on 20 A, NEC 210.21(B)(3))' : '')) + '; TR NEC 406.12' + (outdoor ? ', WR 406.9' : ''), [new RegExp(r20 ? '20\\s*a' : '15\\s*a'), /duplex|outlet|receptacle/], [/gfci|usb/]);
      if (gN) addDev('20 A GFCI receptacle' + (outdoor ? ', weather-resistant' : ''), gN, rm.name + (d.gfci ? ': counted on the plan' : ': first receptacle — ' + gfci.label), [/gfci/, /outlet|receptacle/]);
      addDev('Duplex cover plate', plain - (outdoor ? plain : 0), rm.name, [/duplex/, /plate/]);
      addDev('Decora / GFCI cover plate, 1-gang', outdoor ? 0 : gN, rm.name, [/single gang|decora|1-?gang/, /plate/], [/blank|duplex/]);
      addDev('Weatherproof in-use cover', outdoor ? nR : 0, rm.name + ': NEC 406.9(B)(1) in-use cover for wet locations', [/weatherproof|in-use/, /cover/]);
    }
    var sw = d.switch1 + d.dimmer + d.switch3 + d.switch4;
    if (sw) {
      var main = d.switch1 + d.dimmer + (d.switch3 ? 1 : 0), extra = sw - main, gangs = [];
      for (var left = main; left > 0; left -= S.maxGang) gangs.push(Math.min(S.maxGang, left));
      gangs.forEach(function(gk){ var nm2 = gk + '-gang box, ' + nw, vol = gk === 1 ? S.box1g : gk === 2 ? S.box2g : S.box3g; addBox(nm2, 1, rm.name + ': ' + gk + ' switch' + (gk === 1 ? '' : 'es') + ' together', vol, fill(nm2, vol, gL, 1 + gk, 0, gk, rm.name + ' switch box')); addDev(gk + '-gang switch plate', 1, rm.name, gk === 1 ? [/single gang|1-?gang/, /plate/] : [new RegExp(gk === 2 ? 'double|2-?gang' : 'triple|3-?gang'), /plate/], [/blank|duplex/]); });
      if (extra) { addBox('1-gang box, ' + nw, extra, rm.name + ': ' + extra + ' 3-way / 4-way at other doors', S.box1g, fill('1-gang box, ' + nw, S.box1g, gL, 0, 2, 1, rm.name + ' 3-way / 4-way box')); addDev('1-gang switch plate', extra, rm.name, [/single gang|1-?gang/, /plate/], [/blank|duplex/]); }
      addDev('Single-pole switch', d.switch1, rm.name, [/single pole/, /switch/], [/dimmer/]);
      addDev('3-way switch', d.switch3, rm.name, [/3-?way/, /switch/]);
      addDev('4-way switch', d.switch4, rm.name, [/4-?way/, /switch/]);
      addDev('Dimmer', d.dimmer, rm.name, [/dimmer/]);
    } else if (d.light + d.fan) { need('Switches — ' + rm.name, 'lights / fans counted but no switch on the plan (NEC 210.70 requires a switched light in habitable rooms)'); }
    if (d.light) addBox('Ceiling box (round), ' + nw, d.light, rm.name + ': ' + d.light + ' light' + (d.light === 1 ? '' : 's'), S.boxRound, d.light > 1 ? fill('Ceiling box (round), ' + nw, S.boxRound, gL, 2, 0, 0, rm.name + ' light (pass-through)') : null);
    if (d.fan) addBox('Fan-rated ceiling box, ' + nw, d.fan, rm.name + ': NEC 314.27(C) fan-rated box', S.boxFan, fill('Fan-rated ceiling box, ' + nw, S.boxFan, gL, 2, 0, 0, rm.name + ' fan'));
    if (d.bathfan) addDev('Bath exhaust fan (selection)', d.bathfan, rm.name, [/bath/, /fan/]);
    var al = d.smoke + d.co + d.smokeco;
    if (al) addBox('Ceiling box (round), ' + nw, al, rm.name + ': ' + al + ' alarm' + (al === 1 ? '' : 's'), S.boxRound, fill('Ceiling box (round), ' + nw, S.boxRound, 14, 0, 2, 0, rm.name + ' alarm (interconnect in / out)'));
    addDev('Smoke alarm, hard-wired', d.smoke, rm.name, [/smoke/, /hardwired|hard-wired/], [/co\b|combo/]);
    addDev('CO alarm, hard-wired', d.co, rm.name, [/\bco\b/, /alarm|detector/], [/smoke/]);
    addDev('Smoke / CO combo alarm, hard-wired', d.smokeco, rm.name, [/co/, /smoke/, /combo/]);
    if (d.light) addDev('Light fixture (owner selection)', d.light, rm.name, null);
    if (d.fan) addDev('Ceiling fan (owner selection)', d.fan, rm.name, null);
  });
  circuits.filter(function(c){ return c.kind === 'appl'; }).forEach(function(c){
    if (c.box === '4sq') addBox('4 in square box, 2-1/8 in deep', 1, c.label, S.box4sq, fill('4 in square box, 2-1/8 in deep', S.box4sq, c.gauge || 10, 0, 1, 1, c.label + ' receptacle'));
    else if (c.box === '1g') addBox('1-gang box, new work', 1, c.label, S.box1g, fill('1-gang box, new work', S.box1g, c.gauge || 12, 1, 0, 1, c.label));
    if (c.recepName && c.recepName !== 'switch' && c.recepName !== 'receptacle') addDev(c.recepName, 1, c.label, c.amps === 50 ? [/50\s*a/, /range|receptacle/] : [/30\s*a/, /dryer|receptacle/]);
    if (c.recepName === 'receptacle') addDev((c.amps === 20 && S.recepRating === 'match' ? '20' : '15') + ' A duplex receptacle, tamper-resistant', 1, c.label + ' (dedicated)', [/\b(15|20)\s*a/, /duplex|outlet/], [/gfci/]);
    if (c.recepName === 'switch') addDev('Single-pole switch', 1, c.label + ' (switch at the sink)', [/single pole/, /switch/], [/dimmer/]);
    if (c.disconnect) { addDev('AC disconnect, ' + c.amps + ' A (non-fused or fused per nameplate)', 1, c.label + ': NEC 440.14', [/disconnect/]); addDev('Whip, liquid-tight (disconnect → unit)', 1, c.label, [/whip/]); }
  });
  Object.keys(B).forEach(function(k){ lines.push({ group: 'Boxes', item: k, qty: B[k].qty, unit: 'ea', rule: B[k].why.join('; ') + ' — ' + B[k].vol + ' cu in (setting)', status: 'ok',
    match: /weatherproof/i.test(k) ? [/weatherproof/, /box/] : /fan/i.test(k) ? [/fan/, /box/] : /round/i.test(k) ? [/round|ceiling/, /box/] : /4 in square/.test(k) ? [/4\s*in square|4in square/, /box/] : [new RegExp(/^1-/.test(k) ? 'single gang|1-?gang' : /^2-/.test(k) ? 'double gang|2-?gang' : 'triple gang|3-?gang'), /box/, new RegExp(/old/.test(k) ? 'old work' : 'new work')] }); });
  Object.keys(dev).forEach(function(k){ var d0 = dev[k]; var sel = /owner selection|\(selection\)/.test(k);
    lines.push({ group: /disconnect|whip/i.test(k) ? 'Devices' : /plate$|cover/i.test(k) ? 'Cover plates' : /alarm|fixture|fan/i.test(k) ? 'Fixtures & alarms' : 'Devices', item: k, qty: d0.qty, unit: 'ea', rule: d0.why.join('; '), status: sel ? 'selection' : 'ok', match: d0.match, not: d0.not }); });

  /* user box-fill checks (a box from the plan / the field) */
  arr(input.boxChecks).forEach(function(b){
    var g = n(b.gauge) || 12, vol = n(b.volume);
    if (!vol) { need('Box volume — ' + (s(b.name) || 'box'), 'type the volume stamped in the box'); return; }
    var savedCl = S.internalClamps; S.internalClamps = n(b.clamps) ? 1 : 0;
    boxes.push(fill(s(b.name) || 'Box', vol, g, n(b.cables2), n(b.cables3), n(b.devices), s(b.name) || 'Box (entered)'));
    S.internalClamps = savedCl;
  });
  boxes.forEach(function(f){ if (!f.ok) lines.push({ group: 'Box fill', item: 'OVERFILLED: ' + f.label, qty: null, unit: '', rule: f.rule + ' — use a deeper / bigger box', status: 'check' }); });

  /* ── 5. breakers + panel ── */
  var BR = {};
  circuits.forEach(function(c){
    var t = c.poles === 2 ? 'Double-pole ' + c.amps + ' A breaker' + (c.gfci ? ', GFCI' : '') : (c.afci && c.gfci && S.gfciMethod === 'breaker' ? 'Single-pole ' + c.amps + ' A dual-function (AFCI/GFCI) breaker' : c.afci ? 'Single-pole ' + c.amps + ' A AFCI breaker' : (c.gfci && (S.gfciMethod === 'breaker' || c.kind === 'appl')) ? 'Single-pole ' + c.amps + ' A GFCI breaker' : 'Single-pole ' + c.amps + ' A breaker');
    if (c.afci && c.gfci && c.kind === 'appl' && c.poles === 1) t = 'Single-pole ' + c.amps + ' A dual-function (AFCI/GFCI) breaker';
    c.breaker = t;
    BR[t] = BR[t] || { qty: 0, ids: [], poles: c.poles, amps: c.amps, why: [] }; BR[t].qty++; BR[t].ids.push(c.id);
    if (c.afci) BR[t].why.push(c.id + ' AFCI: ' + c.rooms.filter(function(r){ return AF.indexOf(r.type) >= 0; }).map(function(r){ return r.name; }).join(', '));
    if (c.gfci) BR[t].why.push(c.id + ' GFCI' + (S.gfciMethod === 'receptacle' && c.kind !== 'appl' ? ' by receptacle' : '') + ': ' + (Object.keys(c.gfciRooms).join(', ') || c.label));
  });
  Object.keys(BR).forEach(function(k){
    var b = BR[k], m = [new RegExp('\\b' + b.amps + '\\s*a\\b'), /breaker/]; if (/AFCI\/GFCI|dual/.test(k)) m.push(/dual|afci\/gfci/); else if (/AFCI/.test(k)) m.push(/afci/); else if (/GFCI/.test(k)) m.push(/gfci/);
    m.push(b.poles === 2 ? /double|2-?pole/ : /single|1-?pole|afci|gfci/);
    var not = /AFCI|GFCI|dual/.test(k) ? (/dual|AFCI\/GFCI/.test(k) ? [] : /AFCI/.test(k) ? [/gfci|dual/] : [/afci|dual/]) : [/afci|gfci|dual/];
    lines.push({ group: 'Breakers', item: k, qty: b.qty, unit: 'ea', rule: 'circuits ' + b.ids.join(', ') + (b.why.length ? ' — ' + b.why.join('; ') : '') + (/AFCI/.test(k) ? ' — ' + afci.label : '') + (/GFCI/.test(k) ? ' — ' + (b.ids.every(function(id){ return circuits.some(function(c){ return c.id === id && c.kind === 'appl'; }); }) ? gfciAp.label : gfci.label) : ''), status: 'ok', match: m, not: not });
  });
  var spaces = circuits.reduce(function(a, c){ return a + c.poles; }, 0), spare = ceil(spaces * S.sparePct / 100);
  lines.push({ group: 'Panel', item: 'Panel spaces needed', qty: spaces + spare, unit: 'spaces', rule: spaces + ' (single-pole 1, double-pole 2) + ' + S.sparePct + ' % spare = ' + (spaces + spare), status: 'ok' });
  if (has(input.serviceAmps)) lines.push({ group: 'Panel', item: 'Service size (entered)', qty: n(input.serviceAmps), unit: 'A', rule: 'entered — a load calculation (NEC 220.82 / 220.83) is not done here', status: 'ok' });
  else need('Service size (A)', 'type the service size; a load calculation (NEC 220.82) is not done here');
  need('Load calculation (NEC 220)', 'not calculated here — the electrician confirms the service / panel size');

  /* ── 6. staples, connectors, wire nuts (count rules) ── */
  var totalCableFt = Object.keys(wire).reduce(function(a, k){ return a + wire[k]; }, 0);
  var allBoxes = Object.keys(B).reduce(function(a, k){ return a + B[k].qty; }, 0);
  if (wiring === 'NM') {
    var st = ceil(totalCableFt / S.staplesSpacingFt) + allBoxes * 2 + circuits.length;
    lines.push({ group: 'Supplies', item: 'NM staples', qty: st, unit: 'ea', rule: r1(totalCableFt) + ' ft ÷ ' + S.staplesSpacingFt + ' ft + 2 per box (' + allBoxes + ') + 1 per home run (' + circuits.length + ') — NEC 334.30', status: 'ok', match: [/staple/], pack: true });
    lines.push({ group: 'Supplies', item: 'NM cable connectors (panel knockouts)', qty: circuits.length, unit: 'ea', rule: '1 per home run into the panel', status: 'ok', match: [/connector/, /nm|romex|cable/] });
  } else lines.push({ group: 'Supplies', item: wiring === 'MC' ? 'MC connectors / anti-short bushings' : 'EMT connectors and couplings', qty: (allBoxes + circuits.length) * 2, unit: 'ea', rule: '2 per box + 2 per home run (practice)', status: 'ok', match: wiring === 'MC' ? [/mc/, /connector/] : [/emt/, /connector|coupling/] });
  var splice = 0, ends = 0; circuits.forEach(function(c){ if (c.boxes > 0) { splice += Math.max(0, c.boxes - 1); ends += 1; } });
  var nuts = splice * S.nutsPerSpliceBox + ends * S.nutsPerEndBox;
  lines.push({ group: 'Supplies', item: 'Wire nuts (assorted)', qty: nuts, unit: 'ea', rule: splice + ' boxes with a splice × ' + S.nutsPerSpliceBox + ' + ' + ends + ' end boxes × ' + S.nutsPerEndBox + ' (settings)', status: 'ok', match: [/wire nut/], pack: true });

  /* ── 7. code checks (counts from the plan vs. the rule; never a quantity) ── */
  var beds = rooms.filter(function(r){ return r.type === 'bedroom'; });
  if (smokeRule.value) beds.forEach(function(rm){ if (rm.d.smoke + rm.d.smokeco < 1) lines.push({ group: 'Code check', item: 'No smoke alarm counted in ' + rm.name, qty: null, unit: '', rule: smokeRule.label, status: 'check' }); });
  rooms.forEach(function(rm){
    if (rm.w == null || rm.l == null || /bath|closet|hall|outdoor|garage|kitchen|laundry|crawl|basement/.test(rm.type)) return;
    var minR = ceil(2 * (rm.w + rm.l) / n(spacing.value || 12)), have = rm.d.recep + rm.d.gfci;
    if (have < minR) lines.push({ group: 'Code check', item: rm.name + ': ' + have + ' receptacles counted; wall length suggests about ' + minR, qty: null, unit: '', rule: spacing.label + ' — perimeter ' + 2 * (rm.w + rm.l) + ' ft ÷ ' + n(spacing.value || 12) + ' ft (doors / openings not deducted: check on the plan)', status: 'check' });
  });

  /* ── 8. labor / permit ── */
  lines.push({ group: 'Labor', item: 'Electrical rough-in and trim', qty: 1, unit: 'job', rule: 'labor stays with the electrical sub', status: 'sub-needed' });
  lines.push({ group: 'Permit', item: 'Electrical permit', qty: 1, unit: 'ea', rule: 'fee from the permit office — price needed', status: 'price-needed' });

  /* ── 9. prices from the CRM's own sources ── */
  var priced = 0;
  lines.forEach(function(l){
    if (l.status !== 'ok' || !l.qty) return;
    var p = priceFor(l, opts.prices);
    if (p) { l.price = p; l.total = p.total; priced++; } else { l.priceNeeded = true; }
  });
  var cost = lines.reduce(function(a, l){ return a + (l.total || 0); }, 0);
  return { lines: lines, circuits: circuits.map(function(c){ return { id: c.id, kind: c.kind, label: c.label, amps: c.amps, poles: c.poles, afci: c.afci, gfci: c.gfci, wire: c.wire || '', breaker: c.breaker,
    rooms: c.rooms.map(function(r){ return r.name; }), recep: c.recep, lights: c.lights, rules: c.rules, lengthRule: c.lengthRule || '', missingRun: !!c.missingRun }; }),
    needsInfo: needs, boxFill: boxes, settings: S, wiring: wiring, wire: wire, totals: { priced: priced, cost: Math.round(cost * 100) / 100, spaces: spaces, needsInfo: needs.length },
    code: { afci: afci, gfci: gfci, gfciAppliances: gfciAp, smallAppliance: saMin, spacing: spacing, smoke: smokeRule } };
}

return { VERSION: 'ELECCALC-1', DEFAULTS: DEFAULTS, INFO: INFO, WIRE_BY_AMPS: WIRE_BY_AMPS, VOL_PER: VOL_PER, APPL: APPL, roomType: roomType, priceFor: priceFor, compute: compute };
});
