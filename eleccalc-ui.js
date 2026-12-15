/* eleccalc-ui.js — patch ELECCALC (__GC_PATCH_ELECCALC__): ⚡ Electrical takeoff in the Estimate Builder's Calculators tab.
   Owner 12/15: "Calculate amount of electrical wire needed, boxes, switches, breakers, etc." + "the rules I set are the county codes around me".
   • A card in Calculators → "⚡ Open electrical calculator": rooms (device counts, sizes / plan positions), panel location, ceiling height,
     service size, appliances; every setting SHOWN with its rule and editable; the code rules come from the job's place (codeprofiles-core.js:
     city → county → state → model code), unconfirmed ones labeled "model code — confirm with <place>".
   • Results: circuits, wire per type / gauge, boxes (+ box fill), devices, plates, breakers, panel spaces, supplies, code checks, Needs info.
   • Prices only from the CRM's own sources (Rate Book, Products, store prices when present) — otherwise "price needed"; labor "Sub needed".
   • "+ Add to estimate" → the builder's own addCalc('elec'). Commercial jobs: 🧾 ADA & fire checklist (reminders with references, no quantities).
   • Who: admins, estimators, PMs / APMs, the office (not marketing) — by role, never by name. Prices: the same people.
   No alert / confirm / prompt; no timer reaches the cloud (the code profiles are read once when the calculator opens).
   Plan builder later: window.GElecCalcUI.open({ input: { rooms, panel, ceilingFt, … } }) — devices counted on the plan. */
(function(W, D){
'use strict';
if (!W || !D || W.GElecCalcUI) return;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(v){ return '$' + (+v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function E(){ return W.GElecCalc; }
function CP(){ return W.GCCodeProfiles; }
var LS = 'gc_eleccalc_draft_v1';
var FN = '/.netlify/functions/code-ask';

/* ── who ── */
function isAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function me(){ var e = myEmail(); return e ? arr(W._crm && W._crm.users).filter(function(u){ return u && low(u.email) === e; })[0] || W._gcMeNow || null : (W._gcMeNow || null); }
function canUse(){
  if (isAdmin()) return true;
  var u = me(); if (!u || u.active === false) return false;
  try { if (W._gcVAS && W._gcVAS.active && W._gcVAS.active()) return false; } catch (e) {}
  if (/marketing|crew|field|sub|customer|portal/i.test(s(u.role) + ' ' + s(u.profile)) && !/estimat|manager|\bpm\b/i.test(s(u.role))) return false;
  var R = W._gcPickRoles; if (R) { var k = R.kinds(u); if (R.canEstimate(u) || k.office) return true; }
  return /estimat|project manager|\bpm\b|apm|office|admin|owner/i.test(s(u.role) + ' ' + s(u.profile));
}
W._gcElecCanUse = canUse;

/* ── the CRM's price sources (read only) ── */
function prices(){
  var out = [];
  try { if (typeof rates !== 'undefined' && Array.isArray(rates)) rates.forEach(function(r){ if (r && +r.cost > 0) out.push({ name: s(r.desc), sku: s(r.sku), cost: +r.cost, unit: s(r.unit), src: 'Rate Book' }); }); } catch (e) {}   /* the builder's own Rate Book */
  try { var P = W._gcAllProducts || (typeof W._gcGetProducts === 'function' ? W._gcGetProducts() : null); arr(P).forEach(function(p){ if (p && +p.cost > 0) out.push({ name: s(p.name), sku: s(p.sku), cost: +p.cost, unit: s(p.unit), src: 'Products' }); }); } catch (e) {}
  try { var SP = W._gcStorePrices; var L = SP && typeof SP.list === 'function' ? SP.list() : arr(SP); arr(L).forEach(function(p){ if (p && +(p.cost || p.price) > 0) out.push({ name: s(p.name || p.desc), sku: s(p.sku), cost: +(p.cost || p.price), unit: s(p.unit), src: 'Store prices' + (p.store ? ' (' + s(p.store) + ')' : '') }); }); } catch (e) {}
  return out;
}

/* ── the code profile for this estimate (one read of the saved profiles when the calculator opens) ── */
var ST = { store: null, loading: false, input: null, res: null, layerId: '', commercial: null, open: false };
function hdr(){ var h = { 'Content-Type': 'application/json' }; try { var t = W.__GC_AUTH__ && W.__GC_AUTH__.token && W.__GC_AUTH__.token(); if (t) h.Authorization = 'Bearer ' + t; } catch (e) {} return h; }
function loadStore(){
  if (ST.store || ST.loading) return Promise.resolve(ST.store);
  if (W._gcCodeStore) { ST.store = W._gcCodeStore; return Promise.resolve(ST.store); }
  ST.loading = true;
  return W.fetch(FN + '?profiles=1', { headers: hdr(), cache: 'no-store' }).then(function(r){ return r && r.ok ? r.json() : null; }, function(){ return null; }).then(function(j){
    ST.loading = false; ST.store = (j && j.store) || (CP() ? CP().emptyStore() : {}); W._gcCodeStore = ST.store; return ST.store;
  });
}
function val(id){ var e = D.getElementById(id); return e ? s(e.value) : ''; }
function jobOf(){
  var j = { address: val('ej-address'), state: val('ej-state'), type: val('ej-type'), name: val('ej-name') };
  try { var op = W._gcOpenProject; if (!j.address && op) { j.address = s(op.address); j.type = j.type || s(op.type); j.county = s(op.county); j.permitDate = s(op.permitDate); } } catch (e) {}
  return j;
}
function profile(){
  if (!CP()) return null;
  var o = {}; if (ST.layerId) o.layerId = ST.layerId; if (ST.commercial != null) o.commercial = ST.commercial;
  return CP().resolve(jobOf(), ST.store || {}, o);
}

/* ── input (a draft per viewer in this browser only) ── */
var TYPES = ['bedroom', 'living', 'family', 'dining', 'kitchen', 'bath', 'hall', 'closet', 'laundry', 'garage', 'outdoor', 'den', 'rec', 'sunroom', 'basement', 'office', 'other'];
var DEV = [['recep', 'Receptacles'], ['gfci', 'GFCI (counted)'], ['wp', 'Outdoor WP'], ['switch1', 'Switch'], ['switch3', '3-way'], ['switch4', '4-way'], ['dimmer', 'Dimmer'], ['light', 'Lights'], ['fan', 'Ceiling fans'], ['bathfan', 'Bath fans'], ['smoke', 'Smoke'], ['co', 'CO'], ['smokeco', 'Smoke/CO']];
var APPS = [['range', 'Range'], ['dryer', 'Dryer'], ['waterHeater', 'Water heater'], ['hvac', 'HVAC condenser'], ['airHandler', 'Air handler / furnace'], ['dishwasher', 'Dishwasher'], ['disposal', 'Disposal'], ['microwave', 'Microwave'], ['fridge', 'Refrigerator'], ['ev', 'EV charger'], ['cooktop', 'Cooktop'], ['wallOven', 'Wall oven'], ['other', 'Other dedicated']];
function blank(){ return { wiring: 'NM', ceilingFt: '', serviceAmps: '', panel: { x: '', y: '' }, workType: 'new', rooms: [], appliances: [], boxChecks: [], settings: {} }; }
function load(){ try { var v = JSON.parse(W.localStorage.getItem(LS) || 'null'); if (v && Array.isArray(v.rooms)) return v; } catch (e) {} return blank(); }
function save(){ try { W.localStorage.setItem(LS, JSON.stringify(ST.input)); } catch (e) {} }

/* ── styles (light; orange accent like the builder) ── */
function css(){
  if (D.getElementById('gc-elec-css')) return;
  var st = D.createElement('style'); st.id = 'gc-elec-css';
  st.textContent = [
    '#gc-elec{position:fixed;inset:0;z-index:100050;background:#f7f7f5;color:#1f2328;display:flex;flex-direction:column;font:14px/1.4 -apple-system,BlinkMacSystemFont,Segoe UI,Inter,Arial,sans-serif}',
    '#gc-elec *{box-sizing:border-box}',
    '#gc-elec .ec-bar{display:flex;align-items:center;gap:8px;padding:10px 14px;background:#fff;border-bottom:2px solid #e67e22;flex-wrap:wrap}',
    '#gc-elec .ec-bar b{font-size:16px;flex:1;min-width:150px}',
    '#gc-elec .ec-body{flex:1;overflow:auto;padding:12px 16px 80px;max-width:1100px;width:100%;margin:0 auto}',
    '#gc-elec .ec-card{background:#fff;border:1px solid #e5e2dc;border-radius:10px;padding:12px;margin-bottom:12px}',
    '#gc-elec h3{margin:0 0 8px;font-size:14px;color:#7f4513}',
    '#gc-elec .ec-btn{min-height:40px;padding:8px 14px;border-radius:8px;border:1px solid #d6d0c4;background:#fff;color:#1f2328;font-weight:700;cursor:pointer}',
    '#gc-elec .ec-pri{background:#e67e22;border-color:#e67e22;color:#fff}',
    '#gc-elec .ec-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px}',
    '#gc-elec label{display:flex;flex-direction:column;gap:3px;font-size:12px;color:#57606a;min-width:0}',
    '#gc-elec input,#gc-elec select{min-height:38px;padding:6px 8px;border:1px solid #d0d7de;border-radius:6px;font-size:14px;width:100%;background:#fff;color:#1f2328}',
    '#gc-elec .ec-room{border:1px solid #eee5d8;border-radius:8px;padding:10px;margin-bottom:10px;background:#fffdf9}',
    '#gc-elec .ec-note{font-size:12px;color:#57606a}',
    '#gc-elec .ec-warn{color:#9a3412}',
    '#gc-elec table{width:100%;border-collapse:collapse;font-size:13px;table-layout:fixed}',
    '#gc-elec table[data-ec-table] th:nth-child(1){width:90px}#gc-elec table[data-ec-table] th:nth-child(2){width:26%}#gc-elec table[data-ec-table] th:nth-child(3){width:80px}#gc-elec table[data-ec-table] th:nth-child(5){width:20%}',
    '#gc-elec td,#gc-elec th{overflow-wrap:anywhere;white-space:normal!important}#gc-elec td.q{white-space:nowrap!important}',
    '#gc-elec th,#gc-elec td{border-bottom:1px solid #eee;padding:6px 6px;text-align:left;vertical-align:top}',
    '#gc-elec td.q{white-space:nowrap;text-align:right;font-weight:700}',
    '#gc-elec .ec-rule{font-size:11.5px;color:#57606a;word-break:break-word}',
    '#gc-elec .ec-tag{display:inline-block;padding:1px 7px;border-radius:999px;font-size:11px;font-weight:700}',
    '#gc-elec .t-needs{background:#fff1e6;color:#9a3412}#gc-elec .t-sub{background:#f3e8ff;color:#6b21a8}#gc-elec .t-price{background:#fef9c3;color:#854d0e}#gc-elec .t-check{background:#fee2e2;color:#991b1b}#gc-elec .t-ok{background:#dcfce7;color:#166534}',
    '#gc-elec details summary{cursor:pointer;font-weight:700;color:#7f4513;min-height:32px}',
    '@media (max-width:640px){#gc-elec .ec-body{padding:10px 12px 80px}#gc-elec table,#gc-elec tbody,#gc-elec tr,#gc-elec td{display:block;width:100%}#gc-elec thead{display:none}#gc-elec tr{border-bottom:1px solid #e5e2dc;padding:6px 0}#gc-elec td{border:0;padding:2px 0}#gc-elec td.q{text-align:left}}',
    '.gc-elec-card .ec-open{background:#e67e22;color:#fff;border:0;border-radius:8px;padding:9px 14px;font-weight:700;cursor:pointer;min-height:40px}'
  ].join('');
  D.head.appendChild(st);
}

/* ── the sheet ── */
function sheet(){
  var el = D.getElementById('gc-elec'); if (el) return el;
  el = D.createElement('div'); el.id = 'gc-elec'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Electrical takeoff');
  D.body.appendChild(el);
  el.addEventListener('input', onInput); el.addEventListener('change', onInput); el.addEventListener('click', onClick);
  el.addEventListener('keydown', function(ev){ if (ev.key === 'Escape') close(); });
  return el;
}
function num(v){ var x = parseFloat(v); return isFinite(x) ? x : ''; }
function field(path, label, value, type, opts){
  if (type === 'select') return '<label>' + esc(label) + '<select data-ec="' + esc(path) + '">' + opts.map(function(o){ return '<option value="' + esc(o[0]) + '"' + (s(value) === s(o[0]) ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select></label>';
  return '<label>' + esc(label) + '<input data-ec="' + esc(path) + '" type="' + (type || 'number') + '" inputmode="decimal" value="' + esc(value) + '"></label>';
}
function render(){
  var el = sheet(), I = ST.input, prof = profile(), Cp = CP();
  var layerOpts = [['', 'From the job address']].concat((Cp ? Cp.layers(ST.store || {}) : []).filter(function(l){ return l.id !== 'fallback'; }).map(function(l){ return [l.id, l.name + ', ' + l.state + ' (' + l.kind + ')']; }));
  var code = prof && Cp ? function(k){ return Cp.rule(prof, k); } : null;
  var h = '<div class="ec-bar"><b>⚡ Electrical takeoff</b><button type="button" class="ec-btn" data-act="ask">📘 Ask a code question</button>' + (prof && prof.commercial ? '<button type="button" class="ec-btn" data-act="checklist">🧾 ADA &amp; fire checklist</button>' : '') + '<button type="button" class="ec-btn" data-act="close" aria-label="Close">✕ Close</button></div><div class="ec-body">';
  /* place + code */
  h += '<div class="ec-card"><h3>Job &amp; code profile</h3><div class="ec-grid">' + field('_layer', 'Jurisdiction', ST.layerId, 'select', layerOpts) + field('_com', 'Building code', ST.commercial == null ? '' : ST.commercial ? 'c' : 'r', 'select', [['', 'From the job type'], ['r', 'Residential (IRC)'], ['c', 'Commercial (IBC)']]) + '</div>';
  if (prof) {
    h += '<div class="ec-note" style="margin-top:6px"><b>' + esc(prof.label) + '</b> — layers: ' + esc(prof.chain.map(function(l){ return l.name; }).join(' → ')) + ' → model code</div>';
    var eds = Cp.editionsFor(prof).filter(function(e){ return /^(IRC|IBC|NEC)$/.test(e.family); });
    h += '<div class="ec-note">' + eds.map(function(e){ return '<div' + (e.confirmed ? '' : ' class="ec-warn"') + '>' + esc(e.label) + '</div>'; }).join('') + '</div>';
    ['elec.afciRooms', 'elec.gfciRooms', 'elec.smallApplianceCircuits'].forEach(function(k){ var r = Cp.rule(prof, k); h += '<div class="ec-note' + (r.confirmed ? '' : ' ec-warn') + '">' + esc(r.label) + ': ' + esc(Array.isArray(r.value) ? r.value.join(', ') : r.value) + '</div>'; });
  } else h += '<div class="ec-note ec-warn">Code profiles are not loaded — the model-code values are used and labeled.</div>';
  h += '</div>';
  /* basics */
  h += '<div class="ec-card"><h3>Basics (from the plan or typed)</h3><div class="ec-grid">' + field('ceilingFt', 'Ceiling height (ft)', I.ceilingFt) + field('serviceAmps', 'Service size (A)', I.serviceAmps) + field('panel.x', 'Panel location x (ft)', I.panel.x) + field('panel.y', 'Panel location y (ft)', I.panel.y) +
    field('wiring', 'Wiring', I.wiring, 'select', [['NM', 'NM-B (Romex)'], ['MC', 'MC cable (commercial)'], ['THHN', 'THHN in EMT (commercial)']]) + field('workType', 'Boxes', I.workType, 'select', [['new', 'New work'], ['old', 'Old work (remodel)']]) + '</div>' +
    '<div class="ec-note">x / y = feet from the plan\'s corner (the same for rooms). No panel location → each home run is a Needs info line unless you type its length.</div></div>';
  /* rooms */
  h += '<div class="ec-card"><h3>Rooms &amp; devices</h3>';
  I.rooms.forEach(function(r, i){
    var p = 'rooms.' + i + '.';
    h += '<div class="ec-room"><div class="ec-grid">' + field(p + 'name', 'Room', r.name, 'text') + field(p + 'type', 'Type', r.type, 'select', TYPES.map(function(t){ return [t, t]; })) + field(p + 'w', 'Width (ft)', r.w) + field(p + 'l', 'Length (ft)', r.l) + field(p + 'x', 'x (ft)', r.x) + field(p + 'y', 'y (ft)', r.y) + field(p + 'homeRunFt', 'Home run (ft, typed)', r.homeRunFt) + '</div>' +
      '<div class="ec-grid" style="margin-top:6px">' + DEV.map(function(d){ return field(p + 'devices.' + d[0], d[1], (r.devices || {})[d[0]] || ''); }).join('') + '</div>' +
      '<div style="margin-top:6px"><button type="button" class="ec-btn" data-act="delroom" data-i="' + i + '">✕ Remove room</button></div></div>';
  });
  h += '<button type="button" class="ec-btn" data-act="addroom">＋ Add a room</button></div>';
  /* appliances */
  h += '<div class="ec-card"><h3>Dedicated circuits</h3>';
  I.appliances.forEach(function(a, i){ var p = 'appliances.' + i + '.'; h += '<div class="ec-grid" style="margin-bottom:6px">' + field(p + 'kind', 'Appliance', a.kind, 'select', APPS) + field(p + 'room', 'Room', a.room, 'text') + field(p + 'amps', 'Amps (nameplate)', a.amps) + field(p + 'homeRunFt', 'Home run (ft, typed)', a.homeRunFt) + '<label>&nbsp;<button type="button" class="ec-btn" data-act="delapp" data-i="' + i + '">✕</button></label></div>'; });
  h += '<button type="button" class="ec-btn" data-act="addapp">＋ Add a dedicated circuit</button><div class="ec-note">Blank amps = the setting below (shown); HVAC / EV / cooktop / oven need the nameplate (else Needs info).</div></div>';
  /* box checks */
  h += '<div class="ec-card"><h3>Box fill check (a box from the field)</h3>';
  I.boxChecks.forEach(function(b, i){ var p = 'boxChecks.' + i + '.'; h += '<div class="ec-grid" style="margin-bottom:6px">' + field(p + 'name', 'Box', b.name, 'text') + field(p + 'volume', 'Volume (cu in, marked)', b.volume) + field(p + 'gauge', 'AWG', b.gauge || 12, 'select', [[14, '14'], [12, '12'], [10, '10']]) + field(p + 'cables2', '/2 cables', b.cables2) + field(p + 'cables3', '/3 cables', b.cables3) + field(p + 'devices', 'Devices', b.devices) + field(p + 'clamps', 'Internal clamps (0/1)', b.clamps) + '</div>'; });
  h += '<button type="button" class="ec-btn" data-act="addbox">＋ Check a box</button></div>';
  /* settings */
  var EC = E(), S = Object.assign({}, EC.DEFAULTS, I.settings || {});
  h += '<div class="ec-card"><details' + (ST.showSet ? ' open' : '') + ' data-set><summary>Settings — defaults shown, every one editable (rule beside it)</summary><div class="ec-grid" style="margin-top:8px">';
  Object.keys(EC.DEFAULTS).forEach(function(k){
    var inf = EC.INFO[k] || [k, ''], v = S[k], changed = I.settings && I.settings[k] !== undefined && s(I.settings[k]) !== s(EC.DEFAULTS[k]);
    var sel = { bathCircuitPer: [['each', 'each'], ['shared', 'shared']], smokeCircuit: [['dedicated', 'dedicated'], ['lighting', 'lighting']], gfciMethod: [['receptacle', 'receptacle'], ['breaker', 'breaker']], recepRating: [['15', '15 A'], ['match', 'match breaker']] }[k];
    h += '<div>' + (sel ? field('settings.' + k, inf[0], v, 'select', sel) : field('settings.' + k, inf[0], v)) + '<div class="ec-rule">' + esc(inf[1]) + (changed ? ' · <b>changed</b> (default ' + esc(EC.DEFAULTS[k]) + ')' : '') + '</div></div>';
  });
  h += '</div></details></div>';
  /* results */
  h += '<div class="ec-card"><div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="ec-btn ec-pri" data-act="calc">Calculate</button><button type="button" class="ec-btn" data-act="add"' + (ST.res ? '' : ' disabled') + '>＋ Add to estimate</button><span class="ec-note" data-ec-msg>' + esc(ST.msg || '') + '</span></div><div data-ec-res style="margin-top:10px">' + resHtml(prof) + '</div></div>';
  h += '</div>';
  el.innerHTML = h;
}
function tag(l){ return l.status === 'needs-info' ? '<span class="ec-tag t-needs">Needs info</span>' : l.status === 'sub-needed' ? '<span class="ec-tag t-sub">Sub needed</span>' : l.status === 'check' ? '<span class="ec-tag t-check">Check</span>' : (l.status === 'price-needed' || l.priceNeeded || l.status === 'selection') ? '<span class="ec-tag t-price">' + (l.status === 'selection' ? 'Owner selection — price needed' : 'price needed') + '</span>' : ''; }
function resHtml(prof){
  var r = ST.res; if (!r) return '<div class="ec-note">Add rooms (device counts from the plan), then Calculate.</div>';
  var showPrice = canUse();
  var h = '<div class="ec-note" style="margin-bottom:6px"><b>' + r.circuits.length + ' circuits</b> · ' + r.totals.spaces + ' panel spaces before spares · <span class="ec-warn">' + r.totals.needsInfo + ' Needs info</span>' + (showPrice ? ' · priced lines ' + r.totals.priced + (r.totals.cost ? ' = ' + money(r.totals.cost) : '') : '') + '</div>';
  h += '<table data-ec-table><thead><tr><th>Group</th><th>Item</th><th>Qty</th><th>Rule</th>' + (showPrice ? '<th>Price</th>' : '') + '</tr></thead><tbody>';
  r.lines.forEach(function(l){
    h += '<tr data-status="' + esc(l.status) + '"><td>' + esc(l.group) + '</td><td><b>' + esc(l.item) + '</b> ' + tag(l) + '</td><td class="q">' + (l.qty == null ? '—' : esc(l.qty) + ' ' + esc(l.unit)) + '</td><td class="ec-rule">' + esc(l.rule) + '</td>' +
      (showPrice ? '<td class="ec-rule">' + (l.price ? money(l.price.total) + '<br>' + esc(l.price.per) + ' · ' + esc(l.price.src) + ': ' + esc(l.price.name) : (l.status === 'ok' ? 'price needed' : '')) + '</td>' : '') + '</tr>';
  });
  h += '</tbody></table>';
  h += '<details style="margin-top:8px"><summary>Circuits (' + r.circuits.length + ')</summary><table><tbody>' + r.circuits.map(function(c){ return '<tr><td><b>' + esc(c.id) + '</b> ' + esc(c.label) + '</td><td>' + esc(c.amps) + ' A ' + (c.poles === 2 ? '2-pole' : '1-pole') + ' · ' + esc(c.wire) + (c.afci ? ' · AFCI' : '') + (c.gfci ? ' · GFCI' : '') + '</td><td class="ec-rule">' + esc(c.rooms.join(', ')) + ' — ' + esc(c.rules.concat([c.lengthRule]).filter(Boolean).join(' · ')) + '</td></tr>'; }).join('') + '</tbody></table></details>';
  return h;
}
function setPath(o, path, v){ var p = path.split('.'), cur = o; for (var i = 0; i < p.length - 1; i++) { var k = /^\d+$/.test(p[i]) ? +p[i] : p[i]; if (cur[k] == null) cur[k] = /^\d+$/.test(p[i + 1]) ? [] : {}; cur = cur[k]; } cur[p[p.length - 1]] = v; }
function onInput(ev){
  var t = ev.target; if (!t || !t.getAttribute) return; var path = t.getAttribute('data-ec'); if (!path) return;
  if (path === '_layer') { ST.layerId = t.value; if (ev.type === 'change') render(); return; }
  if (path === '_com') { ST.commercial = t.value === '' ? null : t.value === 'c'; if (ev.type === 'change') render(); return; }
  var v = t.type === 'number' ? (t.value === '' ? '' : num(t.value)) : t.value;
  if (/^settings\./.test(path) && t.tagName !== 'SELECT' && v === '') { delete ST.input.settings[path.slice(9)]; save(); return; }
  setPath(ST.input, path, v); save();
}
function compute(){
  var prof = profile(), Cp = CP();
  ST.res = E().compute(ST.input, { code: prof && Cp ? function(k){ return Cp.rule(prof, k); } : null, prices: canUse() ? prices() : [] });
  return ST.res;
}
function onClick(ev){
  var b = ev.target && ev.target.closest ? ev.target.closest('[data-act]') : null; if (!b) return;
  var a = b.getAttribute('data-act'), i = +b.getAttribute('data-i');
  ST.showSet = !!(D.querySelector('#gc-elec details[data-set]') || {}).open;
  if (a === 'close') return close();
  if (a === 'addroom') { ST.input.rooms.push({ name: 'Room ' + (ST.input.rooms.length + 1), type: 'bedroom', devices: {} }); save(); return render(); }
  if (a === 'delroom') { ST.input.rooms.splice(i, 1); save(); return render(); }
  if (a === 'addapp') { ST.input.appliances.push({ kind: 'range', room: '' }); save(); return render(); }
  if (a === 'delapp') { ST.input.appliances.splice(i, 1); save(); return render(); }
  if (a === 'addbox') { ST.input.boxChecks.push({ name: 'Box ' + (ST.input.boxChecks.length + 1), gauge: 12, devices: 1 }); save(); return render(); }
  if (a === 'calc') { compute(); ST.msg = ''; return render(); }
  if (a === 'add') return addToEstimate();
  if (a === 'ask') { try { if (W._gcCodeAsk) W._gcCodeAsk.open({ trade: 'electrical', job: jobOf(), layerId: ST.layerId }); } catch (e) {} return; }
  if (a === 'checklist') return showChecklist();
}
function lineOf(l){
  var priced = !!l.price, desc = l.item + (l.qty != null ? ' — ' + l.qty + ' ' + l.unit : '');
  if (l.status === 'sub-needed') return { desc: desc + ' — Sub needed', cost: 0, qty: 1, cat: 'Electrical', type: 'sub', calcNote: l.rule };
  return { desc: desc + (priced ? ' (' + l.price.per + ')' : ' — price needed'), cost: priced ? l.price.total : 0, qty: 1, cat: 'Electrical', type: 'material', calcNote: l.rule + (priced ? ' · price: ' + l.price.src + ' — ' + l.price.name : '') };
}
function addToEstimate(){
  if (!ST.res) compute();
  var L = ST.res.lines.filter(function(l){ return l.status === 'ok' || l.status === 'sub-needed' || l.status === 'selection' || l.status === 'price-needed'; }).map(lineOf);
  var skipped = ST.res.lines.filter(function(l){ return l.status === 'needs-info' || l.status === 'check'; }).length;
  try {
    if (typeof cc2 === 'undefined' || typeof W.addCalc !== 'function') throw new Error('Open the Estimate Builder first');
    cc2.elec = { lines: L, total: L.reduce(function(a, x){ return a + x.cost; }, 0) };
    W.addCalc('elec');
    ST.msg = '✓ ' + L.length + ' lines added to the estimate' + (skipped ? ' — ' + skipped + ' Needs info / check lines are not added (answer them first)' : '');
  } catch (e) { ST.msg = 'Not added: ' + s(e && e.message); }
  var m = D.querySelector('#gc-elec [data-ec-msg]'); if (m) m.textContent = ST.msg;
}
function showChecklist(){
  var prof = profile(), Cp = CP(); if (!prof || !Cp) return;
  var list = Cp.checklist(prof), host = D.querySelector('#gc-elec [data-ec-res]'); if (!host) return;
  host.innerHTML = '<h3>🧾 ADA &amp; fire checklist — ' + esc(prof.place) + ' (reminders, not quantities)</h3><table><tbody>' + list.map(function(c){ return '<tr><td>' + esc(c.area) + '</td><td><b>' + esc(c.item) + '</b></td><td class="ec-rule">' + esc(c.label) + '</td></tr>'; }).join('') + '</tbody></table>';
}
function open(o){
  o = o || {};
  if (!canUse()) return false;
  css(); ST.input = o.input ? Object.assign(blank(), JSON.parse(JSON.stringify(o.input))) : load(); ST.res = null; ST.msg = ''; ST.open = true;
  render();
  loadStore().then(function(){ if (ST.open) render(); });
  return true;
}
function close(){ ST.open = false; var el = D.getElementById('gc-elec'); if (el) el.remove(); }

/* ── the card in Calculators (a local look at the page; no cloud) ── */
function mountCard(){
  var anchor = D.getElementById('gut-res'); if (!anchor || D.getElementById('gc-elec-card')) return;
  if (!canUse()) return;
  var card = anchor.closest('.card'); if (!card || !card.parentNode) return;
  css();
  var c = D.createElement('div'); c.className = 'card gc-elec-card'; c.id = 'gc-elec-card';
  c.innerHTML = '<div class="sect">⚡ Electrical takeoff — wire, boxes, devices, breakers</div><div class="cb"><div style="font-size:12px;color:var(--text2);margin-bottom:8px">Device counts per room from the plan (or typed), panel location, ceiling height → circuits, wire by gauge, boxes + box fill, plates, breakers, panel spaces. Code rules from the job\'s city / county. Labor: Sub needed.</div>' +
    '<div class="rb" style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="ec-open" data-elec-open>⚡ Open electrical calculator</button><button type="button" class="btn" data-elec-ask>📘 Ask a code question</button></div></div>';
  card.parentNode.insertBefore(c, card);
  c.querySelector('[data-elec-open]').onclick = function(){ open({}); };
  c.querySelector('[data-elec-ask]').onclick = function(){ try { if (W._gcCodeAsk) W._gcCodeAsk.open({ job: jobOf() }); } catch (e) {} };
}
setInterval(function(){ try { mountCard(); } catch (e) {} }, 1500);
D.addEventListener('click', function(ev){ var tb = ev.target && ev.target.closest ? ev.target.closest('#gc-est-wrap .tab') : null; if (tb && /calc/i.test(tb.textContent)) setTimeout(function(){ try { mountCard(); } catch (e) {} }, 60); }, true);   /* the Calculators tab opened: place the card at once */

W.GElecCalcUI = { open: open, close: close, compute: function(){ return compute(); }, state: function(){ return { open: ST.open, res: ST.res, input: ST.input, layerId: ST.layerId }; }, mountCard: mountCard, prices: prices, profile: profile, canUse: canUse };
try { console.log('[GC] ⚡ Electrical takeoff (patch ELECCALC) — GElecCalcUI.open()'); } catch (e) {}
})(typeof window !== 'undefined' ? window : null, typeof document !== 'undefined' ? document : null);
