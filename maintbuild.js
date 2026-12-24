/* ═══════════════════════════════════════════════════════════════════════════
   GrayCo — the 🏗 PLAN BUILDER in 🛠 Maintenance (patch PLANBUILDERFIX). maintbuild.js, loaded by tools/patch_PLANBUILDERFIX.py.

   Owner 12/14: "that plan builder doesn't work and it's very confusing."
   One screen at a time with a step bar — 1 Property · 2 Services · 3 Plan level · 4 Review & save — plain words, one main
   button per step (Next / Save plan), Back on every step after the first.
   • Prices: only what staff entered (📦 Plans & prices, or an earlier quote for this job). A catalog placeholder is never
     shown as a price: the box is empty with "Price needed" until someone types one. Staff only (the Maintenance tab is).
   • A new property's job is made only when the plan is saved (never on "Next"), and the save waits for that job to reach the
     cloud (a few short tries) instead of failing with "the job is not in the cloud yet".
   • What is typed stays when another choice is made (it is kept as it is typed, not read back at the end).
   • No browser alert / confirm / prompt: the service-area and snow-area warnings are cards with "Go on anyway".
   • The one builder: the job page's 🛠 Maintenance button, 👥 Prospects → Start plan and 🏢 Portfolios → Plan for this property
     all open this same builder.
   The tab (tools/mainttab.js in index.html) hands its helpers in as K = { S, settings, projects, proj, planById, fn, toast,
   paint, load, newProject }. No timers except the short, bounded retry right after a save.
   API: window._gcPlanBuilder = { html(K), click(e, K), change(e, K), input(e, K), start(K, opts), waiting(K) },
        window._gcPlanBuilderFromJob(pid) → true when it opened the builder for that job.
   ═══════════════════════════════════════════════════════════════════════════ */
(function(){
'use strict';
if (window.__GC_PATCH_PLANBUILDERFIX__) return; window.__GC_PATCH_PLANBUILDERFIX__ = true;
var W = window, D = document;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function num(v){ var n = Number(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function usd(n){ return '$' + (Math.round(num(n) * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function later(f, ms){ return (W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout).call(W, f, ms); }
function fq(f){ return ({ yearly: 'Once a year', twice: 'Twice a year', quarterly: 'Every 3 months', winter: 'Each winter, on call' })[f] || 'Once a year'; }
var LEVELS = ['bronze', 'silver', 'gold'];
function lvName(t){ return ({ bronze: 'Bronze', silver: 'Silver', gold: 'Gold' })[t] || 'Bronze'; }
var STEPS = ['Property', 'Services', 'Plan level', 'Review & save'];
function addr(x){ return low(x).replace(/[.,#]/g, ' ').replace(/\b(street)\b/g, 'st').replace(/\b(road)\b/g, 'rd').replace(/\b(avenue)\b/g, 'ave').replace(/\b(drive)\b/g, 'dr').replace(/\b(lane)\b/g, 'ln').replace(/\s+/g, ' ').trim(); }
function marketOfJob(p){ var t = s(p && p.type) + ' ' + s(p && p.jobType); return /commercial|industrial|church|school|property|apartment|multi/i.test(t) ? 'commercial' : 'residential'; }

function css(){
  if (D.getElementById('gcpb-css')) return;
  var st = D.createElement('style'); st.id = 'gcpb-css';
  st.textContent = '#gcpb{max-width:860px}#gcpb .pbbar{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0 12px;padding:0;list-style:none}' +
    '#gcpb .pbbar li{flex:1 1 140px;display:flex;align-items:center;gap:8px;border:1px solid #d1d5db;border-radius:10px;padding:8px 10px;background:#fff;color:#4b5563;font-weight:700;font-size:13px;min-height:40px;box-sizing:border-box}' +
    '#gcpb .pbbar li b{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:50%;background:#e5e7eb;color:#374151;flex:none}' +
    '#gcpb .pbbar li.done{cursor:pointer;border-color:#86efac;background:#f0fdf4;color:#166534}#gcpb .pbbar li.done b{background:#16a34a;color:#fff}' +
    '#gcpb .pbbar li.on{border:2px solid #16a34a;background:#fff;color:#111827}#gcpb .pbbar li.on b{background:#16a34a;color:#fff}' +
    '#gcpb h2{font-size:18px;margin:2px 0 4px}#gcpb .pbhelp{color:#4b5563;font-size:13px;margin:0 0 10px}' +
    '#gcpb .pbbox{background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:14px;margin:8px 0}' +
    '#gcpb .pbsvc{border:1px solid #e5e7eb;border-radius:12px;padding:12px;margin:8px 0;background:#fff}#gcpb .pbsvc.on{border:2px solid #16a34a;background:#f7fef9}' +
    '#gcpb .pbsvc.signed{opacity:.75;background:#f9fafb}#gcpb .pbrow{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin:6px 0}' +
    '#gcpb label.pbck{display:flex;gap:10px;align-items:flex-start;cursor:pointer;font-weight:700;font-size:15px}#gcpb label.pbck input{width:22px;height:22px;flex:none;margin:0}' +
    '#gcpb .pbinc{color:#4b5563;font-size:13px;margin:4px 0 0 32px}#gcpb .pbsub{margin-left:32px}' +
    '#gcpb input[type=text],#gcpb input[type=search],#gcpb input[type=number],#gcpb input[type=email],#gcpb input[type=tel],#gcpb select,#gcpb textarea{border:1px solid #cbd5e1;border-radius:8px;padding:9px 10px;font-size:15px;max-width:100%;box-sizing:border-box;min-height:40px;background:#fff;color:#111827}' +
    '#gcpb .pbneed{display:inline-block;background:#fee2e2;color:#991b1b;border-radius:999px;padding:2px 9px;font-size:12px;font-weight:800}' +
    '#gcpb .pbok{display:inline-block;background:#dcfce7;color:#166534;border-radius:999px;padding:2px 9px;font-size:12px;font-weight:800}' +
    '#gcpb .pbinfo{display:inline-block;background:#f3f4f6;color:#374151;border-radius:999px;padding:2px 9px;font-size:12px;font-weight:700}' +
    '#gcpb .pbwarn{border-left:4px solid #f59e0b;background:#fffbeb;border-radius:10px;padding:10px 12px;margin:8px 0;color:#78350f}' +
    '#gcpb .pberr{border-left:4px solid #dc2626;background:#fef2f2;border-radius:10px;padding:10px 12px;margin:8px 0;color:#7f1d1d}' +
    '#gcpb .pbres{display:flex;flex-direction:column;gap:6px;margin:8px 0}#gcpb .pbres button{text-align:left;border:1px solid #d1d5db;background:#fff;border-radius:10px;padding:10px 12px;cursor:pointer;font-size:14px;color:#111827;min-height:44px}' +
    '#gcpb .pbres button:hover{border-color:#16a34a}#gcpb .pbpick{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;border:2px solid #16a34a;background:#f0fdf4;border-radius:10px;padding:10px 12px}' +
    '#gcpb .pbseg{display:flex;flex-wrap:wrap;gap:8px}#gcpb .pbseg button{border:1px solid #cbd5e1;background:#fff;border-radius:10px;padding:10px 14px;font-weight:700;cursor:pointer;min-height:44px;color:#111827;font-size:14px}' +
    '#gcpb .pbseg button.on{border:2px solid #16a34a;background:#f0fdf4;color:#14532d}' +
    '#gcpb .pblv{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px}#gcpb .pblv button{text-align:left;border:1px solid #d1d5db;background:#fff;border-radius:12px;padding:12px;cursor:pointer;color:#111827;font-size:14px;min-height:96px}' +
    '#gcpb .pblv button.on{border:2px solid #16a34a;background:#f0fdf4}#gcpb .pblv button b{font-size:16px;display:block;margin-bottom:4px}' +
    '#gcpb table{width:100%;border-collapse:collapse;font-size:14px}#gcpb td,#gcpb th{text-align:left;padding:8px 6px;border-bottom:1px solid #e5e7eb;vertical-align:top}#gcpb th{color:#4b5563;font-size:12px}#gcpb td.r,#gcpb th.r{text-align:right;white-space:nowrap}' +
    '#gcpb .pbfoot{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;margin:14px 0 4px;padding:12px 0 0;border-top:1px solid #e5e7eb}' +
    '#gcpb .pbtot{font-weight:800;font-size:15px}#gcpb .pbbtn{border:none;border-radius:10px;padding:11px 18px;font-weight:800;cursor:pointer;min-height:44px;font-size:15px}' +
    '#gcpb .pbbtn.main{background:#16a34a;color:#fff}#gcpb .pbbtn.main[disabled]{background:#9ca3af;cursor:default}#gcpb .pbbtn.back{background:#e5e7eb;color:#111827}#gcpb .pbbtn.link{background:none;color:#166534;text-decoration:underline;padding:6px}' +
    '#gcpb .pbmut{color:#6b7280;font-size:13px}' +
    '#gcpb input[type=checkbox]{-webkit-appearance:checkbox!important;appearance:auto!important;width:22px!important;height:22px!important;min-width:22px!important;min-height:0!important;max-height:22px!important;padding:0!important;margin:0!important;border-radius:4px!important;flex:none!important;accent-color:#16a34a}' +
    '@media (max-width:600px){#gcpb .pbbar li{flex:1 1 calc(50% - 6px);font-size:12px;padding:6px 8px}#gcpb .pbinc,#gcpb .pbsub{margin-left:0}#gcpb .pbfoot .pbbtn.main{flex:1 1 100%}#gcpb .pbfoot .pbbtn.back{flex:1 1 100%}#gcpb input[type=text],#gcpb input[type=search],#gcpb input[type=email],#gcpb input[type=tel]{width:100%}}';
  D.head.appendChild(st);
}

/* ── state ── */
function fresh(o){ return Object.assign({ v: 2, step: 1, pid: '', newProp: false, np: {}, market: 'commercial', picks: {}, hd: { on: false, days: 1, tasks: {}, other: '' }, tier: 'bronze', kits: {}, portfolioId: '', q: '' }, o || {}); }
function norm(K){
  var S = K.S, B = S.B;
  if (!B) B = S.B = fresh();
  if (B.v !== 2) { var o = B; B = S.B = fresh({ step: o.step || 1, pid: s(o.pid), market: o.market === 'residential' ? 'residential' : 'commercial', tier: o.tier || 'bronze', portfolioId: s(o.portfolioId), kits: o.kits || {} }); }
  B.np = B.np || {}; B.picks = B.picks || {}; B.kits = B.kits || {}; B.hd = B.hd || { on: false, days: 1, tasks: {}, other: '' }; B.hd.tasks = B.hd.tasks || {};
  if (B.step > 1 && !B.seeded) seedFromJob(K, B);
  return B;
}
function contractsFor(K, pid){ return arr(K.S.d && K.S.d.contracts).filter(function(c){ return pid && s(c.pid) === s(pid) && !/^(cancelled|declined)$/.test(s(c.status)); }); }
/* a job's open requests / quotes: the customer asked → ticked; an earlier quote → its price (a price staff entered) */
function seedFromJob(K, B){
  if (!K.S.d) return; B.seeded = true; if (!B.pid) return;
  contractsFor(K, B.pid).forEach(function(c){ var id = s(c.planId); if (!id || c.status === 'signed') return;
    var k = B.picks[id] = B.picks[id] || {};
    if (c.status === 'requested' && k.on == null) k.on = true;
    if (c.status === 'quoted' && num(c.price) > 0 && k.price == null) k.price = String(num(c.price) - arr(c.addOns).reduce(function(t, a){ return t + num(a.price); }, 0) - num(c.handyman && c.handyman.total));
    if (c.freq && !k.freq) k.freq = s(c.freq); });
}
function jobs(K){ return K.projects().filter(function(p){ return p && !/^(lost|dead|cancel|archiv|deleted)/i.test(s(p.status)) && !p.archived; }); }
function place(K, B){ var p = B.pid ? K.proj(B.pid) : null; return p ? (s(p.address) || s(p.name)) : s(B.np.property); }
function plansShown(K, B){ return arr(K.settings().plans).filter(function(x){ return x.on !== false && x.freq !== 'once' && (x.market || 'residential') === B.market; }); }
function addOnsFor(K, planId){ return arr(K.settings().addOns).filter(function(a){ return a.id !== 'handyman' && (arr(a.on).indexOf(planId) >= 0 || arr(a.on).indexOf('*') >= 0); }); }
function staffPrice(x){ return x && x.priceSet === true && num(x.price) > 0 ? num(x.price) : 0; }   /* never a catalog placeholder */
function basePrice(K, B, id){ var k = B.picks[id] || {}; if (k.price != null && s(k.price) !== '') return num(k.price); return staffPrice(K.planById(id)); }
function aoPrice(B, id, a){ var k = B.picks[id] || {}, v = k.aop && k.aop[a.id]; if (v != null && s(v) !== '') return num(v); return staffPrice(a); }
function handy(K){ return arr(K.settings().addOns).filter(function(x){ return x.id === 'handyman'; })[0] || null; }
function hdTasks(B){ var hd = B.hd || {}; return Object.keys(hd.tasks || {}).filter(function(t){ return hd.tasks[t]; }).concat(s(hd.other).split(/\n+/).map(s).filter(Boolean)); }
function hdTotal(K, B){ var a = handy(K); if (!B.hd.on || !a || !staffPrice(a)) return 0; var d = num(((K.settings().tiers || {})[B.tier] || {}).discount); return Math.round(staffPrice(a) * (B.hd.days || 1) * (100 - d)) / 100; }
function lines(K, B){
  return Object.keys(B.picks).filter(function(id){ return B.picks[id].on && K.planById(id); }).map(function(id){
    var x = K.planById(id), k = B.picks[id], base = basePrice(K, B, id), miss = [];
    if (!(base > 0)) miss.push(x.name);
    var ao = addOnsFor(K, id).filter(function(a){ return k.ao && k.ao[a.id]; }).map(function(a){ var pr = aoPrice(B, id, a); if (!(pr > 0)) miss.push(a.name + ' (' + x.name + ')'); return { id: a.id, name: a.name, price: pr }; });
    return { planId: id, name: x.name, freq: k.freq || x.freq, base: base, addOns: ao, price: Math.round((base + ao.reduce(function(t, a){ return t + a.price; }, 0)) * 100) / 100, missing: miss, costEst: num(x.costEst) };
  });
}
/* kits: a staff-entered price only (settings priceSet, or typed here); the built-in sample price is never used */
function kitPrice(B, k){ var v = B.kitp && B.kitp[k.id]; if (v != null && s(v) !== '') return num(v); return staffPrice(k); }
function kitLines(K, B){ return arr(K.settings().products).filter(function(k){ return num(B.kits[k.id]) > 0 && kitPrice(B, k) > 0; }).map(function(k){ var q = Math.max(1, Math.min(50, Math.round(num(B.kits[k.id])))), p = kitPrice(B, k); return { id: k.id, name: k.name, qty: q, price: p, total: Math.round(p * q * 100) / 100 }; }); }
function kitsMissing(K, B){ return arr(K.settings().products).filter(function(k){ return num(B.kits[k.id]) > 0 && !(kitPrice(B, k) > 0); }).map(function(k){ return k.name; }); }
function yearTotal(K, B){ return Math.round((lines(K, B).reduce(function(t, x){ return t + x.price; }, 0) + hdTotal(K, B)) * 100) / 100; }
function monthOf(n){ return Math.ceil(num(n) / 12 * 100) / 100; }

/* ── drawing ── */
function bar(B){
  return '<ol class="pbbar" aria-label="Steps">' + STEPS.map(function(x, i){ var n = i + 1, c = B.step === n ? 'on' : (B.step > n && B.step < 5 ? 'done' : (B.step === 5 ? 'done' : ''));
    return '<li class="' + c + '"' + (c === 'done' && B.step < 5 ? ' data-pbgo="' + n + '" role="button" tabindex="0"' : '') + (B.step === n ? ' aria-current="step"' : '') + '><b>' + (c === 'done' ? '✓' : n) + '</b>' + esc(x) + '</li>'; }).join('') + '</ol>';
}
function foot(B, main, extra){
  return '<div class="pbfoot"><span>' + (B.step > 1 && B.step < 5 ? '<button type="button" class="pbbtn back" data-pb="back">← Back</button>' : '') + '</span>' + (extra || '') + main + '</div>';
}
function html(K){
  css(); var B = norm(K);
  var h = '<div id="gcpb">' + bar(B);
  try { h += [null, step1, step2, step3, step4, done][B.step](K, B); } catch (e) { h += '<div class="pberr">This step could not draw (' + esc(e && e.message) + ').</div>' + foot(B, ''); }
  return h + '</div>';
}
function results(K, B){
  var q = low(B.q), L = jobs(K);
  if (q) L = L.filter(function(p){ return (low(p.name) + ' ' + low(p.address) + ' ' + low(p.client) + ' ' + low(p.autoPO || p.po)).indexOf(q) >= 0; });
  L = L.sort(function(a, b){ return s(b.updatedAt || b.createdAt).localeCompare(s(a.updatedAt || a.createdAt)); }).slice(0, q ? 12 : 6);
  if (!L.length) return '<div class="pbmut">No job matches “' + esc(B.q) + '”. Check the spelling, or use “New property” below.</div>';
  return (q ? '' : '<div class="pbmut">Recent jobs — or type to search:</div>') + L.map(function(p){ return '<button type="button" data-pbjob="' + esc(p.id) + '"><b>' + esc(s(p.address) || s(p.name)) + '</b><br><span class="pbmut">' + esc(s(p.name)) + (s(p.client) ? ' · ' + esc(p.client) : '') + '</span></button>'; }).join('');
}
function step1(K, B){
  var p = B.pid ? K.proj(B.pid) : null;
  var h = '<h2>Which property is this plan for?</h2><p class="pbhelp">Pick the job for the building, or add a new property.</p><div class="pbbox">';
  if (p) h += '<div class="pbpick" data-pbpicked="1"><span><b>' + esc(s(p.address) || s(p.name)) + '</b><br><span class="pbmut">' + esc(s(p.name)) + (s(p.client) ? ' · ' + esc(p.client) : '') + '</span></span><button type="button" class="pbbtn link" data-pb="unpick">Change</button></div>';
  else if (!B.newProp) h += '<label for="gcpb-q"><b>Find the job</b></label><br><input type="search" id="gcpb-q" data-pbf="q" placeholder="Type a name, address or PO" value="' + esc(B.q) + '" style="width:100%" autocomplete="off"><div class="pbres" id="gcpb-res">' + results(K, B) + '</div>' +
    '<button type="button" class="pbbtn link" data-pb="newprop">＋ New property (not in the CRM yet)</button>';
  else h += '<b>New property</b> <button type="button" class="pbbtn link" data-pb="findjob">Pick an existing job instead</button><div class="pbrow">' +
    [['property', 'Property address', 'text'], ['client', 'Customer or company', 'text'], ['email', 'E-mail (optional)', 'email'], ['phone', 'Phone (optional)', 'tel']].map(function(f){ return '<label style="flex:1 1 240px">' + esc(f[1]) + '<br><input type="' + f[2] + '" data-pbnp="' + f[0] + '" value="' + esc(B.np[f[0]] || '') + '" style="width:100%"></label>'; }).join('') +
    '</div><div class="pbmut">A job for this property is made when you save the plan, so the customer gets a portal to sign in.</div>' + (B.dup ? '<div class="pbwarn">This address is already a job: <b>' + esc(B.dup.name) + '</b>. <button type="button" class="pbbtn link" data-pbjob="' + esc(B.dup.id) + '">Use that job</button></div>' : '');
  h += '</div><div class="pbbox"><b>What kind of building?</b><div class="pbseg" style="margin-top:6px">' + [['residential', '🏠 Home'], ['commercial', '🏢 Business / multi-family']].map(function(m){ return '<button type="button" data-pbmkt="' + m[0] + '"' + (B.market === m[0] ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"') + '>' + m[1] + '</button>'; }).join('') + '</div></div>';
  if (B.areaWarn) h += '<div class="pbwarn" data-pbarea="1">⚠ <b>' + esc(place(K, B) || 'This property') + '</b> looks outside the service area (Shelby County, TN and the counties touching it). <button type="button" class="pbbtn link" data-pb="area-ok">Go on anyway</button></div>';
  var ready = !!(B.pid || (B.newProp && s(B.np.property) && s(B.np.client)));
  return h + foot(B, '<button type="button" class="pbbtn main" data-pb="next"' + (B.busy ? ' disabled' : '') + '>' + (B.busy ? 'Checking…' : 'Next') + '</button>', ready ? '' : '<span class="pbmut">' + (B.newProp ? 'Type the address and the customer.' : 'Pick a job.') + '</span>');
}
function step2(K, B){
  var L = plansShown(K, B), cs = contractsFor(K, B.pid), a = handy(K), snowOut = B.area && B.area.known && B.area.snowOk === false;
  var h = '<h2>Which services go in the plan?</h2><p class="pbhelp">' + esc(place(K, B)) + ' · ' + (B.market === 'commercial' ? '🏢 Business' : '🏠 Home') + '. Tick each service and check its yearly price.</p>';
  if (!L.length) h += '<div class="pbwarn">No ' + (B.market === 'commercial' ? 'business' : 'home') + ' services are turned on. Turn them on in 📦 Plans & prices.</div>';
  h += L.map(function(x){
    var k = B.picks[x.id] || {}, c = cs.filter(function(y){ return s(y.planId) === x.id; })[0], on = !!k.on;
    if (c && c.status === 'signed') return '<div class="pbsvc signed" data-pbsvc="' + esc(x.id) + '"><b>' + esc(x.name) + '</b> <span class="pbok">✓ Already signed</span></div>';
    var pr = basePrice(K, B, x.id), shown = k.price != null ? s(k.price) : (pr > 0 ? String(pr) : '');
    var hh = '<div class="pbsvc' + (on ? ' on' : '') + '" data-pbsvc="' + esc(x.id) + '"><label class="pbck"><input type="checkbox" data-pbon="' + esc(x.id) + '"' + (on ? ' checked' : '') + '><span>' + esc(x.name) +
      (c && c.status === 'requested' ? ' <span class="pbinfo">The customer asked for this</span>' : '') + (c && c.status === 'quoted' ? ' <span class="pbinfo">Quoted ' + esc(usd(c.price)) + ' — waiting to sign</span>' : '') + '</span></label>' +
      (s(x.includes) ? '<div class="pbinc">' + esc(s(x.includes).slice(0, 200)) + (s(x.includes).length > 200 ? '…' : '') + '</div>' : '');
    if (on) {
      hh += '<div class="pbrow pbsub"><label>How often<br><select data-pbfreq="' + esc(x.id) + '">' + ['yearly', 'twice', 'quarterly', 'winter'].map(function(f){ return '<option value="' + f + '"' + ((k.freq || x.freq) === f ? ' selected' : '') + '>' + fq(f) + '</option>'; }).join('') + '</select></label>' +
        '<label>Price per year ($)<br><input type="number" min="0" step="0.01" inputmode="decimal" data-pbprice="' + esc(x.id) + '" value="' + esc(shown) + '" placeholder="Price needed" style="width:140px"></label>' +
        '<span data-pbneed="' + esc(x.id) + '">' + (pr > 0 ? '' : '<span class="pbneed">Price needed</span>') + '</span></div>';
      var ao = addOnsFor(K, x.id);
      if (ao.length) hh += '<div class="pbsub">' + ao.map(function(o){ var aon = !!(k.ao && k.ao[o.id]), ap = aoPrice(B, x.id, o), av = k.aop && k.aop[o.id] != null ? s(k.aop[o.id]) : (ap > 0 ? String(ap) : '');
        return '<div class="pbrow"><label style="display:flex;gap:8px;align-items:center"><input type="checkbox" data-pbao="' + esc(x.id) + '|' + esc(o.id) + '"' + (aon ? ' checked' : '') + ' style="width:20px;height:20px"> Add ' + esc(o.name) + '</label>' +
          (aon ? '<label>$ <input type="number" min="0" step="0.01" inputmode="decimal" data-pbaop="' + esc(x.id) + '|' + esc(o.id) + '" value="' + esc(av) + '" placeholder="Price needed" style="width:110px"></label>' + (ap > 0 ? '' : '<span class="pbneed">Price needed</span>') : (ap > 0 ? '<span class="pbmut">+' + esc(usd(ap)) + ' a year</span>' : '')) +
          (o.id === 'infrared' ? '<span class="pbmut">(scanner on order — we schedule it when it arrives)</span>' : '') + '</div>'; }).join('') + '</div>';
      if (snowOut && /snow/i.test(x.name) && !B.snowOk) hh += '<div class="pbwarn">⚠ Snow &amp; ice service covers only Bartlett and Shelby County — this property looks outside it. <button type="button" class="pbbtn link" data-pb="snow-ok">Keep it anyway</button></div>';
    }
    return hh + '</div>';
  }).join('');
  if (a) { var hd = B.hd, hp = staffPrice(a);
    h += '<div class="pbsvc' + (hd.on ? ' on' : '') + '" data-pbhd="1"><label class="pbck"><input type="checkbox" data-pbhdon="1"' + (hd.on ? ' checked' : '') + (hp ? '' : ' disabled') + '><span>🔧 Handyman Day ' + (hp ? '<span class="pbmut" style="font-weight:400">' + esc(usd(hp)) + ' a day · 8 AM – 5 PM · materials extra</span>' : '<span class="pbneed">Price needed</span> <span class="pbmut" style="font-weight:400">set it in 📦 Plans &amp; prices</span>') + '</span></label>';
    if (hd.on) h += '<div class="pbsub"><div class="pbrow"><label>Days a year <input type="number" min="1" max="12" data-pbhddays="1" value="' + esc(hd.days) + '" style="width:80px"></label></div><div class="pbmut">What the day covers (pick at least one):</div><div style="columns:2 220px;margin:6px 0">' +
      arr(K.settings().handymanTasks).map(function(t){ return '<label style="display:block;margin:3px 0"><input type="checkbox" data-pbhdt="' + esc(t) + '"' + (hd.tasks[t] ? ' checked' : '') + '> ' + esc(t) + '</label>'; }).join('') + '</div>' +
      '<textarea data-pbhdo="1" rows="2" style="width:100%" placeholder="Other items, one a line">' + esc(hd.other) + '</textarea></div>';
    h += '</div>'; }
  return h + foot(B, '<button type="button" class="pbbtn main" data-pb="next">Next</button>', '<span class="pbtot" data-pbtot="1">' + totWords(K, B) + '</span>');
}
function totWords(K, B){ var L = lines(K, B), n = L.length + (B.hd.on ? 1 : 0), miss = L.some(function(x){ return x.missing.length; }); return n ? n + ' picked · ' + esc(usd(yearTotal(K, B))) + ' a year' + (miss ? ' <span class="pbneed">Price needed</span>' : '') : 'Nothing picked yet'; }
function step3(K, B){
  var T = K.settings().tiers || {}, pop = s(K.settings().popularTier) || 'silver';
  var h = '<h2>Which plan level?</h2><p class="pbhelp">The level sets the member discount on repairs. Every plan customer starts at Bronze.</p><div class="pblv">' + LEVELS.map(function(t){ var x = T[t] || {};
    return '<button type="button" data-pblv="' + t + '"' + (B.tier === t ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"') + '><b>' + (B.tier === t ? '✓ ' : '') + lvName(t) + (pop === t ? ' <span class="pbinfo">Most popular</span>' : '') + '</b>' + (num(x.discount) ? num(x.discount) + '% off repairs' : 'No repair discount') + (s(x.visits) ? '<br><span class="pbmut">' + esc(x.visits) + '</span>' : '') + (s(x.note) ? '<br><span class="pbmut">' + esc(x.note) + '</span>' : '') + '</button>'; }).join('') + '</div>';
  var kits = arr(K.settings().products), pfs = arr(K.S.d && K.S.d.portfolios);
  if (kits.length || pfs.length) {
    h += '<div class="pbbox"><b>Optional extras</b>';
    if (kits.length) h += '<div class="pbmut" style="margin-top:4px">Kits — a one-time purchase, listed in the customer’s e-mail:</div>' + kits.map(function(k){ var sp = staffPrice(k), kv = B.kitp && B.kitp[k.id] != null ? s(B.kitp[k.id]) : (sp > 0 ? String(sp) : '');
      return '<div class="pbrow" data-pbkitrow="' + esc(k.id) + '"><label>How many <input type="number" min="0" max="50" data-pbkit="' + esc(k.id) + '" value="' + esc(num(B.kits[k.id]) || 0) + '" style="width:80px"></label> ' + esc(k.name) +
        ' <label>$ each <input type="number" min="0" step="0.01" inputmode="decimal" data-pbkitp="' + esc(k.id) + '" value="' + esc(kv) + '" placeholder="Price needed" style="width:110px"></label><span data-pbkitneed="' + esc(k.id) + '">' + (kitPrice(B, k) > 0 ? '' : '<span class="pbneed">Price needed</span>') + '</span></div>'; }).join('');
    if (pfs.length) h += '<div class="pbrow"><label>Part of a property manager’s group (optional)<br><select data-pbpf="1"><option value="">— none —</option>' + pfs.map(function(p){ return '<option value="' + esc(p.id) + '"' + (p.id === B.portfolioId ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join('') + '</select></label></div>';
    h += '</div>'; }
  return h + foot(B, '<button type="button" class="pbbtn main" data-pb="next">Next</button>');
}
function step4(K, B){
  var L = lines(K, B), hdT = hdTotal(K, B), kits = kitLines(K, B), tot = yearTotal(K, B), miss = [].concat.apply([], L.map(function(x){ return x.missing; }));
  var lowL = L.filter(function(x){ return x.costEst > 0 && x.price < x.costEst * 1.2; }), pf = arr(K.S.d && K.S.d.portfolios).filter(function(x){ return x.id === B.portfolioId; })[0];
  var h = '<h2>Check the plan and save it</h2><div class="pbbox"><div><b>' + esc(place(K, B)) + '</b>' + (B.pid ? '' : ' <span class="pbinfo">new property — a job is made when you save</span>') + '</div><div class="pbmut">Plan level: ' + lvName(B.tier) + (pf ? ' · Group: ' + esc(pf.name) : '') + '</div>' +
    '<table style="margin-top:8px"><tr><th>Service</th><th>How often</th><th class="r">Per year</th></tr>' + L.map(function(x){ return '<tr><td>' + esc(x.name) + (x.addOns.length ? '<div class="pbmut">+ ' + esc(x.addOns.map(function(a){ return a.name; }).join(', ')) + '</div>' : '') + '</td><td>' + esc(fq(x.freq)) + '</td><td class="r">' + (x.missing.length ? '<span class="pbneed">Price needed</span>' : esc(usd(x.price))) + '</td></tr>'; }).join('') +
    (B.hd.on ? '<tr><td>🔧 Handyman Day × ' + esc(B.hd.days) + '<div class="pbmut">' + esc(hdTasks(B).join(', ')) + '</div></td><td>' + esc(B.hd.days) + ' a year</td><td class="r">' + esc(usd(hdT)) + (num(((K.settings().tiers || {})[B.tier] || {}).discount) ? '<div class="pbmut">' + lvName(B.tier) + ' discount applied</div>' : '') + '</td></tr>' : '') +
    '<tr><td colspan="2"><b>Plan total</b></td><td class="r"><b data-pbgrand="1">' + esc(usd(tot)) + '</b><div class="pbmut">or ' + esc(usd(monthOf(tot))) + ' a month</div></td></tr></table>' +
    (kits.length ? '<div style="margin-top:8px"><b>One-time kits</b>: ' + kits.map(function(k){ return esc(k.name) + (k.qty > 1 ? ' × ' + k.qty : '') + ' ' + esc(usd(k.total)); }).join(', ') + '</div>' : '') + '</div>';
  if (miss.length) h += '<div class="pberr">Price needed for: <b>' + esc(miss.join(', ')) + '</b>. Go back to Services and type the price.</div>';
  if (lowL.length) h += '<div class="pbwarn">⚠ Below cost: ' + esc(lowL.map(function(x){ return x.name; }).join(', ')) + ' is priced under the visit cost estimate + 20% (📦 Plans & prices).</div>';
  if (B.err) h += '<div class="pberr" data-pberr="1">' + esc(B.err) + '</div>';
  h += '<p class="pbhelp">Save plan puts the plan in the customer’s portal for them to sign. The e-mail to the customer waits on ✅ Approvals — nothing goes out until someone approves it.</p>';
  return h + foot(B, '<button type="button" class="pbbtn main" data-pb="save"' + (B.busy || miss.length || !L.length ? ' disabled' : '') + '>' + (B.busy ? esc(B.busyWords || 'Saving…') : 'Save plan') + '</button>');
}
function done(K, B){
  var r = B.saved || {};
  return '<div class="pbbox" data-pbdone="1"><h2>✓ Plan saved</h2><p>' + esc(r.place) + ' · ' + esc(r.n) + ' service' + (r.n === 1 ? '' : 's') + ' · ' + esc(usd(r.total)) + ' a year (' + lvName(r.tier) + ').</p><p class="pbhelp">' +
    (r.queued ? 'It is in the customer’s portal to sign. The e-mail to the customer is waiting on ✅ Approvals.' : 'It is in the customer’s portal to sign.' + (r.noEmail ? ' There is no customer e-mail on the job, so no e-mail was drafted.' : '')) +
    ' When they sign, the visits go on the 🗓 Schedule here.</p><div class="pbrow"><button type="button" class="pbbtn main" data-pb="again">Build another plan</button><button type="button" class="pbbtn back" data-pb="active">See Active plans</button></div></div>';
}

/* ── moving between steps ── */
function setStep(K, B, n){ B.step = n; B.err = ''; if (n > 1) seedFromJob(K, B); K.paint(); try { var el = D.getElementById('gcpb'); if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: 'start' }); } catch (e) {} }
function next(K, B){
  if (B.step === 1) {
    if (!B.pid) {
      if (!B.newProp) return K.toast('Pick the job for this property (or choose “New property”).', true);
      if (!s(B.np.property) || !s(B.np.client)) return K.toast('Type the property address and the customer.', true);
      var a0 = addr(B.np.property), dup = jobs(K).filter(function(p){ return a0 && addr(p.address) === a0; })[0];
      if (dup && !B.dupSeen) { B.dup = { id: String(dup.id), name: s(dup.name) || s(dup.address) }; B.dupSeen = true; K.paint(); return K.toast('That address is already a job — use it, or press Next again to add a new one.', true); }
    }
    var ad = place(K, B);
    if (!B.areaOk && ad && B.areaFor !== ad) {
      B.busy = true; K.paint();
      return K.fn({ action: 'area', address: ad }).then(function(j){ B.busy = false; B.areaFor = ad; B.area = j && j.ok !== false ? j : null;
        if (j && j.known && j.inArea === false) { B.areaWarn = true; K.paint(); return; }
        B.areaWarn = false; setStep(K, B, 2); });
    }
    if (B.areaWarn && !B.areaOk) return K.toast('Check the service-area warning first.', true);
    return setStep(K, B, 2);
  }
  if (B.step === 2) {
    var L = lines(K, B);
    if (!L.length && !B.hd.on) return K.toast('Tick at least one service.', true);
    if (!L.length) return K.toast('A Handyman Day goes with a plan — tick at least one service too.', true);
    var miss = [].concat.apply([], L.map(function(x){ return x.missing; }));
    if (miss.length) { K.paint(); return K.toast('Price needed for: ' + miss.join(', ') + '.', true); }
    if (B.hd.on && !hdTasks(B).length) return K.toast('Tick what the Handyman Day covers (or type other items).', true);
    if (B.area && B.area.known && B.area.snowOk === false && !B.snowOk && L.some(function(x){ return /snow/i.test(x.name); })) return K.toast('Check the snow-area warning first.', true);
    return setStep(K, B, 3);
  }
  if (B.step === 3) { var km = kitsMissing(K, B); if (km.length) return K.toast('Price needed for the kit: ' + km.join(', ') + ' (or set how many to 0).', true); return setStep(K, B, 4); }
}
function save(K, B){
  var L = lines(K, B); if (!L.length || B.busy) return;
  if (L.some(function(x){ return x.missing.length; })) return K.toast('Price needed — go back to Services.', true);
  B.busy = true; B.err = ''; B.busyWords = 'Saving…';
  if (!B.pid) {   /* the new property's job: made now, not on Next */
    var np = K.newProject({ name: 'Maintenance — ' + s(B.np.property), type: B.market === 'commercial' ? 'Commercial' : 'Residential', client: s(B.np.client), clientEmail: s(B.np.email), clientPhone: s(B.np.phone), address: s(B.np.property) });
    B.pid = String(np.id); B.made = true;
  }
  K.paint();
  var body = { action: 'quote-many', pid: B.pid, tier: B.tier, portfolioId: B.portfolioId || undefined,
    items: L.map(function(x, i){ return { planId: x.planId, price: x.price, freq: x.freq, addOns: x.addOns.map(function(a){ return { id: a.id, price: a.price }; }).concat(i === 0 && B.hd.on ? [{ id: 'handyman', qty: B.hd.days, tasks: Object.keys(B.hd.tasks).filter(function(t){ return B.hd.tasks[t]; }), other: s(B.hd.other).split(/\n+/).map(s).filter(Boolean) }] : []) }; }),
    products: kitLines(K, B).map(function(k){ return { id: k.id, qty: k.qty, price: k.price }; }) };
  var tries = 0, where = place(K, B), tot = yearTotal(K, B);
  (function go(){
    tries++;
    K.fn(body).then(function(j){
      if (j && j.ok) { B.busy = false; B.saved = { place: where, n: L.length, total: tot, tier: B.tier, queued: !!j.queued, noEmail: !j.queued }; B.step = 5; K.paint(); K.toast('Plan saved'); K.load(); return; }
      if (j && j.retry && tries < 6) { B.busyWords = 'Saving the new job to the cloud…'; K.paint(); try { W.__GC_MANUAL_SAVE__ = true; if (W._gcManualNow) W._gcManualNow('maintenance job'); } catch (e) {} later(go, 2500); return; }
      B.busy = false; B.err = 'Not saved: ' + ((j && j.error) || 'the server did not answer') + ' Press Save plan to try again.'; K.paint(); K.toast('Not saved — see the message above the button.', true);
    });
  })();
}

/* ── events from the tab ── */
function click(e, K){
  var t = e.target; if (!t || !t.closest || !t.closest('#gcpb')) return false;
  var B = norm(K);
  var go = t.closest('[data-pbgo]'); if (go) { setStep(K, B, +go.getAttribute('data-pbgo')); return true; }
  var jb = t.closest('[data-pbjob]'); if (jb) { var p = K.proj(jb.getAttribute('data-pbjob')); B.pid = jb.getAttribute('data-pbjob'); B.newProp = false; B.dup = null; B.seeded = false; B.areaOk = false; B.areaWarn = false; if (p) B.market = marketOfJob(p); K.paint(); return true; }
  var mk = t.closest('[data-pbmkt]'); if (mk) { B.market = mk.getAttribute('data-pbmkt'); K.paint(); return true; }
  var lv = t.closest('[data-pblv]'); if (lv) { B.tier = lv.getAttribute('data-pblv'); K.paint(); return true; }
  var b = t.closest('[data-pb]'); if (!b || b.disabled) return true;
  var a = b.getAttribute('data-pb');
  if (a === 'next') next(K, B);
  else if (a === 'back') setStep(K, B, Math.max(1, B.step - 1));
  else if (a === 'save') save(K, B);
  else if (a === 'unpick') { B.pid = ''; B.seeded = false; B.areaWarn = false; B.areaOk = false; K.paint(); }
  else if (a === 'newprop') { B.newProp = true; B.pid = ''; K.paint(); }
  else if (a === 'findjob') { B.newProp = false; B.dup = null; K.paint(); }
  else if (a === 'area-ok') { B.areaOk = true; B.areaWarn = false; setStep(K, B, 2); }
  else if (a === 'snow-ok') { B.snowOk = true; K.paint(); }
  else if (a === 'again') { K.S.B = fresh(); K.paint(); }
  else if (a === 'active') { K.S.B = null; K.S.sec = 'active'; K.paint(); }
  return true;
}
function change(e, K){
  var t = e.target; if (!t || !t.closest || !t.closest('#gcpb')) return false;
  var B = norm(K), g = function(n){ return t.getAttribute(n); };
  if (t.hasAttribute('data-pbon')) { var id = g('data-pbon'), k = B.picks[id] = B.picks[id] || {}; k.on = !!t.checked; K.paint(); return true; }
  if (t.hasAttribute('data-pbfreq')) { (B.picks[g('data-pbfreq')] = B.picks[g('data-pbfreq')] || {}).freq = t.value; return true; }
  if (t.hasAttribute('data-pbao')) { var q = g('data-pbao').split('|'), k2 = B.picks[q[0]] = B.picks[q[0]] || {}; k2.ao = k2.ao || {}; k2.ao[q[1]] = !!t.checked; K.paint(); return true; }
  if (t.hasAttribute('data-pbhdon')) { B.hd.on = !!t.checked; K.paint(); return true; }
  if (t.hasAttribute('data-pbhdt')) { B.hd.tasks[g('data-pbhdt')] = !!t.checked; refreshTotals(K, B); return true; }
  if (t.hasAttribute('data-pbpf')) { B.portfolioId = s(t.value); return true; }
  input(e, K); return true;
}
function input(e, K){
  var t = e.target; if (!t || !t.closest || !t.closest('#gcpb')) return false;
  var B = norm(K), g = function(n){ return t.getAttribute(n); };
  if (g('data-pbf') === 'q') { if (B.q === t.value) return true; B.q = t.value; var r = D.getElementById('gcpb-res'); if (r) r.innerHTML = results(K, B); return true; }   /* (the blur's change event must not redraw the list under the click) */
  if (t.hasAttribute('data-pbnp')) { B.np[g('data-pbnp')] = t.value; B.dup = null; B.dupSeen = false; return true; }
  if (t.hasAttribute('data-pbprice')) { var id = g('data-pbprice'); (B.picks[id] = B.picks[id] || {}).price = t.value; var n = D.querySelector('#gcpb [data-pbneed="' + id + '"]'); if (n) n.innerHTML = num(t.value) > 0 ? '' : '<span class="pbneed">Price needed</span>'; refreshTotals(K, B); return true; }
  if (t.hasAttribute('data-pbaop')) { var q = g('data-pbaop').split('|'), k = B.picks[q[0]] = B.picks[q[0]] || {}; k.aop = k.aop || {}; k.aop[q[1]] = t.value; refreshTotals(K, B); return true; }
  if (t.hasAttribute('data-pbhddays')) { B.hd.days = Math.max(1, Math.min(12, Math.round(num(t.value)) || 1)); refreshTotals(K, B); return true; }
  if (t.hasAttribute('data-pbhdo')) { B.hd.other = t.value; return true; }
  if (t.hasAttribute('data-pbkitp')) { var kid = g('data-pbkitp'); B.kitp = B.kitp || {}; B.kitp[kid] = t.value; var kn = D.querySelector('#gcpb [data-pbkitneed="' + kid + '"]'); if (kn) kn.innerHTML = num(t.value) > 0 ? '' : '<span class="pbneed">Price needed</span>'; return true; }
  if (t.hasAttribute('data-pbkit')) { B.kits[g('data-pbkit')] = Math.max(0, Math.min(50, Math.round(num(t.value)))); return true; }
  return false;
}
function refreshTotals(K, B){ var el = D.querySelector('#gcpb [data-pbtot]'); if (el) el.innerHTML = totWords(K, B); }

/* open the builder (Prospects / Portfolios / the job page) */
function start(K, o){
  o = o || {}; var p = o.pid ? K.proj(o.pid) : null;
  K.S.B = fresh({ step: o.pid ? 2 : 1, pid: s(o.pid), market: o.market || (p ? marketOfJob(p) : 'commercial'), portfolioId: s(o.portfolioId) });
  K.S.sec = 'build'; norm(K); K.paint();
}
/* Active plans: the plans waiting for the customer to sign (they were not shown anywhere before) */
function waiting(K){
  var Q = arr(K.S.d && K.S.d.contracts).filter(function(c){ return c.status === 'quoted'; });
  if (!Q.length) return '';
  return '<div class="card" data-pbwait="1"><b>✍ Waiting for the customer to sign</b> <span class="mut">(saved in the Plan builder; the customer signs in their portal)</span>' + Q.map(function(c){ var p = K.proj(c.pid) || {}; return '<div class="row"><span><b>' + esc(s(p.address) || s(p.name) || ('Job ' + c.pid)) + '</b> — ' + esc(c.planName) + ' · ' + esc(usd(c.price)) + ' a year' + (c.quotedAt ? ' · saved ' + esc(s(c.quotedAt).slice(0, 10)) : '') + '</span></div>'; }).join('') + '</div>';
}
W._gcPlanBuilder = { html: html, click: click, change: change, input: input, start: start, waiting: waiting, _t: { lines: lines, yearTotal: yearTotal, staffPrice: staffPrice } };

/* the job page's 🛠 Maintenance button: open this same builder for the job (when this person sees the Maintenance tab) */
W._gcPlanBuilderFromJob = function(pid, force){
  try {
    if (!pid || !W._gcMaintTab || typeof W._gcMaintTab.build !== 'function' || !(W._gcMaintCanSee && W._gcMaintCanSee())) return false;
    if ((W._gcMaintTab.see && W._gcMaintTab.see() === 'work') || (W._gcX9 && W._gcX9.maint && W._gcX9.maint.list && (W._gcX9.maint.list() || {}).see === 'work')) return false;   /* patch MAINTMONEY: no quoting, so no builder: the job's window shows the signed plan */
    if (!force) { var MT = W._gcX9 && W._gcX9.maint && W._gcX9.maint.list && W._gcX9.maint.list(); if (arr(MT && MT.contracts).some(function(c){ return s(c.pid) === s(pid) && c.status === 'signed'; })) return false; }
    try { D.querySelectorAll('.gcx9-ov').forEach(function(o){ o.remove(); }); } catch (e) {}
    try { if (typeof W._openJobDetail === 'function') W._openJobDetail(null); } catch (e) {}
    W._gcMaintTab.build(String(pid));
    if (typeof W._setView === 'function') W._setView('maint');
    return true;
  } catch (e) { return false; }
};
})();
