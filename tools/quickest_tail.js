/* __GC_PATCH_QUICKEST__ — 📐 QUICK ESTIMATE: the basic estimate form (owner 12/9).
   "I want that button very basic. The template and us editing it and saving and that's it. I do not want that difficult commercial
   estimate builder. The app is so it's easy for basic information to be in. This is the type of easy I need for PMs to enter estimates."
   + "We want our template" — the paper is GrayCo's OWN proposal (the office's: window._gcBuildGrayCoProposal, patch ESTIN's
   proposalHtml + the PORTALTPL proposal templates "GrayCo — Roofing / Residential / Commercial …" + PROPTERMS' notes, exclusions,
   payment terms and signature lines). Nothing new is worded on the paper except what the person types.
   • Who / where: on a PHONE every estimating role (PM / APM, estimator, office, admin, owner — by role, never by name) gets this form
     from every 📐 New estimate / 📐 Estimate door (FIELDDOCS tile + job row, the Field job tool, a lead's 📐 Estimate, PMFIELD's Quick
     estimate) — instead of the full Estimate Builder. On the DESK the builder stays; Estimates has "⚡ Quick estimate" beside it.
   • The form (light, big touch targets, fits 375 px, nothing heavy on open):
       Job or lead (the person's own, by the role scope) — or a new customer's name + address;
       Template = a scope starter by trade (Roofing, Painting, Drywall, Roofing + paint / drywall, Blank, the Templates tab's saved
       estimate templates — descriptions only, never their prices — and the ones an owner / admin adds; owners / admins edit them here,
       gc_kv "gc_quickest_tpls") + the proposal paper (GrayCo's templates, the job's own one picked as the builder picks it);
       Overview = the paper's Project / Location / Submitted to / Scope lines;
       one section per trade: its lines (tap to edit, "__" = a number typed in place, ＋ add, ↑ ↓ move, ✕ remove) and ITS PRICE —
       typed by the person, never filled, suggested or computed by the CRM (an empty price prints a blank line);
       Project exclusions (the paper's own section), payment terms (PROPTERMS' list + final payment on completion), deposit.
   • 💾 Save = a normal CRM estimate on that job / lead (the builder's fields: one line per trade at the typed price, scope, payTerms,
     propTerms, proposalTemplate; the form itself in est.quick), held (estinHold) — nothing made or sent by itself. "Saved ✓" once it
     is on this device's list; the app's own sync sends it on (a phone without signal: "Saved ✓ on this phone").
   • 👁 Preview / PDF = the office's proposal for this estimate (the same function the office's Send uses), Print / Save as PDF and
     ⬇ Word (.doc, the proposal's own Word copy).
   • 📤 Send = every trade priced ("Add a price first"), saved, then patch ESTIN's one door: the proposal PDF on the job + ONE item on
     ✅ Approvals ("📨 Put proposal in customer portal + send"); nothing reaches the customer until it is approved. Data-entry mode on:
     nothing is made — it says so.
   No pop-up dialogs, no timers that reach the cloud (one read of the templates when the form opens). Kill switch (this device):
   localStorage gc_quickest_off = "1".
   API: window._gcQuickEst = { want(), open(ctx), close(), build(), starters(), state(), html(est) } */
(function(){
'use strict';
if (window.__GC_PATCH_QUICKEST__) return; window.__GC_PATCH_QUICKEST__ = true;
var W = window, D = document;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function num(v){ if (typeof v === 'number') return isFinite(v) ? v : 0; var n = parseFloat(s(v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function r2(n){ return Math.round(num(n) * 100) / 100; }
function fmt(n){ return r2(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function esc(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function nowIso(){ return new Date().toISOString(); }
function today(){ var d = new Date(), p = function(n){ return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); }
function warn(e){ try { console.warn('[GC QUICKEST]', e && e.message || e); } catch (x) {} }
function C(){ return W._crm || {}; }
function clone(o){ try { return JSON.parse(JSON.stringify(o)); } catch (e) { return null; } }
var SRC = 'quick', KEY = 'gc_quickest_tpls', LSK = 'gc_quickest_tpls_v1', BL = '__';
var S = { cur: null, saves: 0, sends: [], saved: null, loaded: false, edit: null, msg: null, P: [], set: null, kept: 0, tplNew: null };

/* ── who / where ── */
function role(){ try { return W._gcRP && W._gcRP.role ? s(W._gcRP.role()) : ''; } catch (e) { return ''; } }
function isAdm(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function canEst(){ return isAdm() || /estimat|admin|office|owner|project\s*manager|\bapm\b|assistant\s*p/i.test(role()); }
function canEditTpl(){ return isAdm() || /\bowner|\badmin/i.test(role()); }
function phone(){ try { if (W._gcDevice && typeof W._gcDevice.phone === 'function' && W._gcDevice.phone()) return true; } catch (e) {} var w = Math.min(W.innerWidth || 9999, (W.screen && W.screen.width) || 9999); return w > 0 && w <= 600; }
function off(){ try { return localStorage.getItem('gc_quickest_off') === '1'; } catch (e) { return false; } }
function want(){ try { return !off() && phone() && canEst(); } catch (e) { return false; } }
/* patch QELINES (owner 12/22): the same simple form is the main estimate builder on a computer too; the full builder stays in ⋯ More */
function desk(){ try { return !off() && !phone() && canEst(); } catch (e) { return false; } }
function apm(){ try { if (W._gcIAmApm) return !!W._gcIAmApm(); } catch (e) {} return !isAdm() && /\bapm\b|assistant\s*p/i.test(s((W._gcMeNow || {}).role) || role()); }   /* no costs or margins for an APM */
/* a quick estimate changed later in the full builder opens there: the form would not show those changes */
function fits(e){ return !!(e && e.quick && Array.isArray(e.quick.sections) && Math.abs((lumpOf(e.quick) || arr(e.quick.sections).reduce(function(a, x){ return a + num(x.price); }, 0)) - num(e.totalCharge)) < 0.05); }
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function meName(){ var m = myEmail(), u = m ? arr(C().users).filter(function(x){ return low(x.email) === m; })[0] : null; return u ? s(u.name) : m; }
function paused(){ try { var st = W._gcPause && W._gcPause.state && W._gcPause.state(); return !!(st && st.paused); } catch (e) { return false; } }

/* ── the CRM's lists ── */
function projects(){ return arr(C().projects); }
function proj(pid){ pid = s(pid); if (!pid) return null; return projects().filter(function(p){ return s(p.id) === pid; })[0] || (W._gcCurrentJob && s(W._gcCurrentJob.id) === pid ? W._gcCurrentJob : null); }
function leads(){ return arr(C().leads); }
function leadById(id){ id = s(id); return id ? leads().filter(function(l){ return s(l.id) === id; })[0] || null : null; }
function ests(){ var e = W._gcEstimatesState; if (!Array.isArray(e) || !e.length) e = C().estimates; return arr(e); }
function estById(id){ id = s(id); return ests().filter(function(e){ return s(e.id) === id; })[0] || null; }
function dead(p){ return !p || p.deleted === true || p._deleted === true || p.archived === true || /lost|cancel|dead|closed|complete/i.test(s(p.status)); }
function myJobs(){
  var L = projects().filter(function(p){ return !dead(p); });
  try { if (typeof W._gcProjScope === 'function' && !(W._gcProjSeesAll && W._gcProjSeesAll())) L = arr(W._gcProjScope(L)); } catch (e) {}
  return L.slice().sort(function(a, b){ return s(b.updatedAt || b.createdAt) < s(a.updatedAt || a.createdAt) ? -1 : 1; }).slice(0, phone() ? 80 : 400);
}
function myLeads(){
  var me = low(meName()), m = myEmail(), all = isAdm() || /office|owner|admin|estimat/i.test(role());
  return leads().filter(function(l){ return l.deleted !== true && l.archived !== true && !s(l.projectId) && !/lost|dead|won|convert|closed|junk|spam/i.test(s(l.status || l.stage)) &&
    (all || [l.pm, l.estimator, l.assignedTo, l.owner].some(function(v){ return low(v) === me || (m && low(v) === m); })); }).slice(0, 60);
}
/* the job's quick draft (newest, not sent yet) — opening the form on the job again resumes it */
function draftOf(pid, lid){   /* patch LEADDRAFT: on a lead too */
  pid = s(pid); lid = s(lid); if (!pid && !lid) return null;
  return ests().filter(function(e){ return (pid ? s(e.pid) === pid : s(e.leadId) === lid) && s(e.source) === SRC && e.quick && e.deleted !== true && e.estinHold === true && !/won|signed|accept|lost|declin|dead|void|cancel/i.test(s(e.status)); })
    .sort(function(a, b){ return s(b.savedAt) < s(a.savedAt) ? -1 : 1; })[0] || null;
}

/* ── the scope starters (by trade) — descriptions only, no prices; owners / admins edit them ── */
var ROOF = ['Tear off and haul away __ squares of existing roofing (__ layers).', 'Synthetic underlayment over the whole roof deck.',
  'Ice & water shield at valleys, walls and roof penetrations.', 'Starter strip at all eaves and rakes.', 'Install __ squares of architectural shingles — brand / color: chosen by the owner.',
  'New drip edge, __ LF.', 'New ridge cap, __ LF.', 'Replace pipe boots / roof jacks.', 'Haul off all roofing debris; magnet sweep the yard and driveway.'];
var PAINT = ['Paint walls, __ SF (__ coats).', 'Paint ceilings, __ SF.', 'Prime repaired and stained areas before painting.', 'Cover floors and furniture; clean up daily.'];
var DRY = ['Cut out and replace damaged drywall, __ SF.', 'Tape, mud and finish to match the existing texture.', 'Haul away drywall debris.'];
var BUILT = [
  { id: 'q-roof', name: 'Roofing', paper: 'grayco-roofing', sections: [{ trade: 'Roofing', lines: ROOF }] },
  { id: 'q-paint', name: 'Painting', sections: [{ trade: 'Painting', lines: PAINT }] },
  { id: 'q-drywall', name: 'Drywall', sections: [{ trade: 'Drywall', lines: DRY }] },
  { id: 'q-roofpd', name: 'Roofing + paint / drywall', paper: 'grayco-roofing', sections: [{ trade: 'Roofing', lines: ROOF }, { trade: 'Painting / drywall', lines: DRY.slice(0, 2).concat(PAINT.slice(0, 3)) }] },
  { id: 'q-blank', name: 'Blank', sections: [{ trade: 'Scope of work', lines: [''] }] }
];
function lsGet(){ try { return JSON.parse(localStorage.getItem(LSK) || 'null'); } catch (e) { return null; } }
function lsSet(v){ try { localStorage.setItem(LSK, JSON.stringify(v)); } catch (e) {} }
function savedList(){ var v = S.saved || lsGet(); return v && Array.isArray(v.list) ? v.list.filter(function(x){ return x && s(x.id); }) : []; }
function tplTab(){   /* the Templates tab's saved estimate templates: their line descriptions by category (never their prices) */
  return ests().filter(function(e){ return e.isTemplate === true && e.deleted !== true; }).slice(0, 20).map(function(e){
    var by = {}, order = [];
    var put = function(cat, d){ d = s(d); if (!d) return; cat = s(cat) || 'Scope of work'; if (!by[cat]) { by[cat] = []; order.push(cat); } if (by[cat].indexOf(d) < 0 && by[cat].length < 25) by[cat].push(d); };
    arr(e.lines).forEach(function(l){ put(l.cat, l.desc); }); arr(e.mats).forEach(function(m){ put(m.cat, m.name || m.desc); }); arr(e.labor).forEach(function(m){ put(m.cat || 'Labor', m.desc); });
    return { id: 'tt-' + s(e.id), name: s(e.name) || 'Template', from: 'templates tab', sections: order.map(function(c){ return { trade: c, lines: by[c] }; }) };
  }).filter(function(t){ return t.sections.length; });
}
function starters(){
  var sv = savedList(), byId = {}; sv.forEach(function(x){ byId[x.id] = x; });
  var out = BUILT.map(function(b){ var o = byId[b.id]; return o ? Object.assign({}, b, o, { builtin: true, edited: true }) : Object.assign({ builtin: true }, b); });
  sv.forEach(function(x){ if (!BUILT.some(function(b){ return b.id === x.id; })) out.push(Object.assign({ custom: true }, x)); });
  return out.filter(function(t){ return t.hidden !== true; }).concat(tplTab());
}
function starter(id){ return starters().filter(function(t){ return t.id === id; })[0] || null; }
function creds(){ try { return { u: (localStorage.getItem('grayco_sb_url') || '').replace(/\/$/, ''), k: localStorage.getItem('grayco_sb_key') || '' }; } catch (e) { return { u: '', k: '' }; } }
function kvRead(key){
  var c = creds(); if (!c.u || !c.k) return Promise.resolve(null);
  return W.fetch(c.u + '/rest/v1/gc_kv?select=value,updated_at&key=eq.' + encodeURIComponent(key), { headers: { apikey: c.k, Authorization: 'Bearer ' + c.k }, cache: 'no-store' })
    .then(function(r){ return r.ok ? r.json() : null; }, function(){ return null; })
    .then(function(rows){ if (!Array.isArray(rows) || !rows[0]) return null; var v = rows[0].value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v; });
}
function manual(why){ try { W.__GC_MANUAL_SAVE__ = true; if (W._gcManualNow) W._gcManualNow(why); } catch (e) {} later(function(){ try { W.__GC_MANUAL_SAVE__ = false; } catch (e) {} }, 1500); }
function kvWrite(key, value){
  var c = creds(); if (!c.u || !c.k) return Promise.resolve(false);
  manual('quick estimate templates');
  return W.fetch(c.u + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: { apikey: c.k, Authorization: 'Bearer ' + c.k, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ key: key, value: value, updated_at: nowIso() }) }).then(function(r){ return !!(r && r.ok); }, function(){ return false; });
}
function loadSaved(){
  if (S.loaded) return Promise.resolve(S.saved); S.loaded = true;
  return kvRead(KEY).then(function(v){ if (v && typeof v === 'object' && Array.isArray(v.list)) { S.saved = v; lsSet(v); } return S.saved; }, function(){ S.loaded = false; return null; });
}

/* ── the proposal paper: GrayCo's templates (patch PORTALTPL), the job's own one as the builder picks it ── */
function papers(){
  var L = []; try { L = W._gcEstTpl && W._gcEstTpl.list ? arr(W._gcEstTpl.list()) : []; } catch (e) { warn(e); }
  return L.map(function(t){ return { id: s(t.id), name: s(t.name) || 'Template' }; }).filter(function(x){ return x.id; }).concat([{ id: 'std', name: 'GrayCo standard proposal' }]);
}
function paperFor(pid, st){
  var ids = papers().map(function(p){ return p.id; }), want0 = st && st.paper;
  try { var t = W._gcEstTpl && W._gcEstTpl.forEst ? W._gcEstTpl.forEst({ pid: pid, estimator: meName(), pm: meName(), by: meName(), createdAt: nowIso(), firstSavedAt: nowIso() }) : null; if (t && t.id && ids.indexOf(s(t.id)) >= 0 && !(want0 && /roof/i.test(want0) && !/roof/i.test(s(t.id)))) return s(t.id); } catch (e) { warn(e); }
  if (want0 && ids.indexOf(want0) >= 0) return want0;
  return ids.length > 1 ? ids[0] : 'std';
}

/* ── payment terms (patch PROPTERMS' list) ── */
function payList(){ var P = W._gcPropTerms, L = P && Array.isArray(P.PAY) ? P.PAY : [['receipt', 'Due on receipt', 0], ['net10', 'Net 10', 10], ['net15', 'Net 15', 15], ['net30', 'Net 30', 30], ['net45', 'Net 45', 45]]; return L.filter(function(x){ return x[0] !== 'custom'; }); }
function payLabel(k, d){ if (k === 'receipt') return 'Due on receipt'; var x = payList().filter(function(p){ return p[0] === k; })[0]; return x ? x[1] : 'Net ' + d; }
function payStart(pid, paper){
  try { var m = W._gcPropTerms && W._gcPropTerms.myPref ? W._gcPropTerms.myPref() : null; if (m && m.pay && m.pay !== 'custom' && m.terms !== 'oncomp' /* patch PAYTERMS2: a pay-on-completion default is not a draw's terms */) return { key: s(m.pay), days: num(m.days), final: s(m.final) }; } catch (e) {}
  try { var o = W._gcPropTerms.payOf({ pid: pid, proposalTemplate: paper, payTerms: null }, paper); return { key: s(o.key) || 'net30', days: num(o.days), final: '' }; } catch (e) { return { key: 'net30', days: 30, final: '' }; }
}

/* patch PAYTERMS2 (owner 12/17): "📅 Draw schedule | ✅ Pay on completion", due in 15 | 30 days (15 unless the PM's default says 30) */
function qCanOnComp(){ try { return !!(W._gcPropTerms && W._gcPropTerms.canOnComp && W._gcPropTerms.canOnComp()); } catch (e) { return false; } }
function qOnComp(st, due){ st.terms = 'oncomp'; st.due = num(due) === 30 ? 30 : 15; st.pay = { key: 'net' + st.due, days: st.due, final: 'completion', mode: 'oncomp' }; }
function qTermsStart(st){ var m = null; try { m = W._gcPropTerms.myPref(); } catch (e) {} st.due = m && num(m.due) === 30 ? 30 : 15; st.terms = 'draw'; if (m && m.terms === 'oncomp' && qCanOnComp()) qOnComp(st, st.due); }
function qTermsCtl(st){
  if (!qCanOnComp()) return '';
  var oc = st.terms === 'oncomp', du = num(st.due) === 30 ? 30 : 15;
  return '<div class="gcpt2-terms" data-qe-terms2 role="group" aria-label="Payment terms"><button type="button" data-qe="terms" data-v="draw" aria-pressed="' + !oc + '">📅 Draw schedule</button><button type="button" data-qe="terms" data-v="oncomp" aria-pressed="' + oc + '">✅ Pay on completion</button></div>' +
    (oc ? '<div class="gcpt2-due" role="group" aria-label="Due in"><span>Due in:</span><button type="button" data-qe="due" data-v="15" aria-pressed="' + (du === 15) + '">15 days</button><button type="button" data-qe="due" data-v="30" aria-pressed="' + (du === 30) + '">30 days</button></div>' +
      '<div class="gcpt2-note" data-qe-ocnote>Payment in full when the job is complete — one final invoice, due ' + du + ' days after completion. No draws, no retainage.</div>' : '') +
    '<button type="button" class="gcpt2-my" data-pt2-open>⚙ My default payment terms</button>';
}

/* ══ patch QELINES: a line's own numbers — l.i = { k: material | labor | equipment | sub, q, u, c (our price each), n (its name in the price
   list), r (the list row) }, l.h = 1 → not printed on the proposal. Staff only: the paper shows the words and the trade's price. ══ */
var UNITS = ['EA', 'SF', 'LF', 'SQ', 'SY', 'CY', 'HR', 'DAY', 'GAL', 'SHEET', 'BOX', 'ROLL', 'LS'], KINDS = [['material', 'Material'], ['labor', 'Labor'], ['equipment', 'Equipment'], ['sub', 'Bid item']];
var UM = { 'sq ft': 'SF', sqft: 'SF', 'lin ft': 'LF', 'linear ft': 'LF', square: 'SQ', squares: 'SQ', unit: 'EA', each: 'EA', piece: 'EA', pc: 'EA', yard: 'CY', hour: 'HR', hrs: 'HR', job: 'LS', flat: 'LS', 'lump sum': 'LS', gallon: 'GAL' };
function unitKey(u){ var x = low(u).replace(/^per\s+/, ''); return UM[x] || x.toUpperCase(); }
function nm(v){ return low(v).replace(/[^a-z0-9"'./-]+/g, ' ').trim(); }
function setg(){ var d = { tax: 9.75, marginPct: 30, msContractorTax: 3.5 }; try { if (S.set) return Object.assign(d, S.set); } catch (e) {} return d; }
function marginOf(st){
  var m = num(st && st.margin); if (m > 0 && m < 95) return m;
  var p = proj(st && st.pid), l = leadById(st && st.leadId), jt = s(p && (p.type || p.jobType)) || s(l && l.type) || 'Residential', c = 0;
  try { c = W._gcMarginCfg ? num(W._gcMarginCfg.pct(jt)) : 0; } catch (e) {} c = c || num(setg().marginPct); return c > 0 && c < 95 ? c : 30;
}
function multOf(st){ return Math.round(1e4 / (1 - marginOf(st) / 100)) / 1e4; }
function itemOn(l){ return !!(l && l.i && s(l.i.k) && (s(l.i.c) !== '' || s(l.i.q) !== '')); }
function itemOk(l){ return itemOn(l) && num(l.i.c) > 0 && num(l.i.q) > 0; }
function msOn(st){ var p = proj(st.pid); return msOf(p, st.overview && st.overview.location); }
/* our cost of a line, the builder's own math: material + sales tax, a Mississippi job + the contractor's tax */
function itemCost(l, ms){ if (!itemOk(l)) return 0; var b = num(l.i.c) * num(l.i.q); if (l.i.k === 'material') b *= 1 + num(setg().tax) / 100; if (ms) b *= 1 + msRate(); return b; }
function secSum(st, sec){
  var L = sec.lines.filter(function(l){ return s(l.t) && itemOn(l); }), ms = msOn(st), miss = L.filter(function(l){ return !itemOk(l); }).length, cost = 0;
  L.forEach(function(l){ cost += itemCost(l, ms); }); return { n: L.length, miss: miss, cost: r2(cost), price: r2(L.reduce(function(a, l){ return a + r2(itemCost(l, ms) * multOf(st)); }, 0)) };
}
/* the trade's price follows its lines until a person types a price of their own */
function autoPrice(st){ st.sections.forEach(function(x){ var q = secSum(st, x); if (q.n && !x.own) x.price = q.price > 0 ? String(q.price) : ''; else if (!q.n && x.autoed && !x.own) x.price = ''; x.autoed = !!(q.n && !x.own); }); }
function cleanName(t){ return s(t).split(BL).join(' ').replace(/\$\s?\d[\d,]*(\.\d+)?/g, '').replace(/\s{2,}/g, ' ').replace(/\s+([,.])/g, '$1').replace(/[\s,.;:–—-]+$/, '').trim().slice(0, 110); }
function nameOf(l){ var n = s(l.i && l.i.n); return n && nm(l.t).indexOf(nm(n)) >= 0 ? n : cleanName(l.t); }
/* the price list: the Rate Book (materials, labor, equipment) + the CRM's products */
function loadPrices(){
  var B = W._gcPBEST; if (!B || !B.priceData) return Promise.resolve(false);
  return Promise.resolve(B.priceData()).then(function(d){
    S.set = d.settings; var out = [], had = {};
    var add = function(x){ var k = nm(x.n) + '|' + unitKey(x.u); if (!s(x.n) || !(x.c > 0) || had[k]) return; had[k] = 1; x.s = ' ' + nm(x.n); out.push(x); };
    arr(d.rateBook).forEach(function(x){ add({ r: 'rb:' + nm(x.desc) + '|' + nm(x.unit), n: s(x.desc), c: num(x.cost), u: s(x.unit), k: low(x.type) || 'material', cat: s(x.cat) }); });
    var P = []; try { P = arr(typeof W._gcGetProducts === 'function' ? W._gcGetProducts() : W._gcAllProducts); } catch (e) {} if (!P.length) P = arr(d.custom);
    P.forEach(function(x){ var id = s(x.id), ed = d.edits && d.edits[id] != null ? num(d.edits[id]) : 0; add({ r: id ? 'prod:' + id : '', n: s(x.name || x.desc), c: ed || num(x.cost != null ? x.cost : x.price), u: s(x.unit) || 'EA', k: /labor/i.test(s(x.cat) + s(x.type)) ? 'labor' : 'material', cat: s(x.cat) }); });
    S.P = out; return true;
  }, function(e){ warn(e); return false; });
}
function known(n, u){ var a = nm(n); return a ? arr(S.P).filter(function(x){ return nm(x.n) === a && (!s(u) || unitKey(x.u) === unitKey(u)); })[0] || null : null; }
function find(q){
  var w = nm(q).split(' ').filter(Boolean); if (!w.length || w.join('').length < 2) return [];
  return arr(S.P).filter(function(x){ return w.every(function(y){ return x.s.indexOf(y) >= 0; }); }).map(function(x){ return { x: x, v: (x.s.indexOf(' ' + w[0]) === 0 ? 0 : x.s.indexOf(' ' + w[0]) > 0 ? 1 : 2) * 1000 + x.s.length }; })
    .sort(function(a, b){ return a.v - b.v; }).slice(0, 7).map(function(o){ return o.x; });
}
/* a template's lines get today's price from the list, never an old one */
function fillPrices(st){ var n = 0; st.sections.forEach(function(x){ x.lines.forEach(function(l){ if (!l.i || !s(l.i.n) || s(l.i.c) !== '') return; var k = known(l.i.n, l.i.u); if (k) { l.i.c = String(k.c); l.i.r = k.r; if (!s(l.i.u)) l.i.u = k.u; n++; } }); }); if (n) autoPrice(st); return n; }
/* owner 12/22: "every time I enter a new product or labor it keeps the price for future bidding" / "we don't remember bid item pricing, only
   line item pricing" — each material / labor / equipment line with a typed price goes to the company price list: a new one is added, a
   changed one gets the new price. A bid item (a sub's or a whole trade's number) is never kept. */
function remember(st){
  var B = W._gcPBEST, add = [], set = [], seen = {}; if (!B || !B.addRates || apm()) return Promise.resolve(0);
  st.sections.forEach(function(x){ x.lines.forEach(function(l){
    if (!l.i || !/^(material|labor|equipment)$/.test(s(l.i.k)) || !(num(l.i.c) > 0) || !s(l.t)) return;
    var n = nameOf(l), u = s(l.i.u) || 'EA', c = num(l.i.c), id = nm(n) + '|' + unitKey(u); if (nm(n).length < 3 || seen[id]) return; seen[id] = 1;
    var k = known(n, u); l.i.n = n; if (k && Math.abs(k.c - c) < 0.00005) return;
    if (k && /^prod:/.test(k.r)) set.push({ key: k.r, cost: c }); else add.push({ desc: k ? k.n : n, unit: k ? k.u : u, cost: c, type: l.i.k, cat: (k && k.cat) || s(x.trade) || 'General' });
  }); });
  if (!add.length && !set.length) return Promise.resolve(0);
  return Promise.all([add.length ? B.addRates(add) : null].concat(set.map(function(m){ return B.setPrice(m); }))).then(function(){ return loadPrices(); }).then(function(){ S.kept += add.length + set.length; return add.length + set.length; }, function(e){ warn(e); return 0; });
}

/* ══ patch QEQUOTE (owner 12/23): "when making a basic estimate I should be able to send in PDFs for the line items for quotes from the sub or
   supplier so I can just make the estimate based off them … should read pdf and match the total price on this line".
   📎 Quote on a line, or 📎 Add quotes under a trade (a line per quote): the file is kept in the CRM's file store, its written total goes on
   that line as a bid item (1 LS; never kept in the price list), and the line shows whose quote it is — staff only, never on the paper.
   The CRM's reader and the paper's own "total" line must not disagree: two different numbers, or options → the person picks; no total
   written → the person types it. l.q = { ref, name, from, total, goodFor, at } ══ */
function qqKeep(q){ var o = {}; ['ref', 'name', 'from', 'total', 'goodFor', 'at'].forEach(function(k){ if (q[k] != null && q[k] !== '') o[k] = q[k]; }); return o; }
var QQ_STRONG = /\b(grand|quote|quotation|bid|proposal|estimate|project|job|order|contract|net)\s*total\b|\btotal\s*(amount|price|cost|due|bid|quote|quotation|estimate|investment|contract|project|job|proposal)\b|\blump\s*sum\b|\bamount\s*due\b|\bbase\s*bid\b/i;
var QQ_NOT = /\bsub\s*-?\s*total\b|\btax(es)?\b(?!.*\b(incl|with)\b)|\bdiscount\b|\bdeposit\b|\btotal\s*(sq|sf|lf|square|qty|quantity|hours|weight)\b/i, QQ_AMT = /\$\s?(\d[\d,]*(?:\.\d{1,2})?)|\b(\d{1,3}(?:,\d{3})+(?:\.\d{2})?|\d+\.\d{2})\b/g;
/* the totals written on the paper: the amounts on the strongest "total" lines (or alone on the next line) */
function qqTotals(text){
  var L = String(text || '').replace(/\r/g, '').split('\n').map(s).filter(Boolean), hit = [];
  var amts = function(x){ var o = [], m; QQ_AMT.lastIndex = 0; while ((m = QQ_AMT.exec(x))) { var v = r2(m[1] || m[2]); if (v > 0) o.push(v); } return o; };
  L.forEach(function(x, i){
    var w = QQ_STRONG.test(x) ? 2 : /\btotal\b/i.test(x) ? 1 : 0; if (!w || QQ_NOT.test(x)) return;
    var a = amts(x); if (!a.length && L[i + 1] && !/[a-z]{3}/i.test(L[i + 1])) a = amts(L[i + 1]);
    if (a.length) hit.push({ w: w, v: a[a.length - 1], t: x.slice(0, 60) });
  });
  var top = Math.max.apply(null, [0].concat(hit.map(function(h){ return h.w; }))), seen = {};
  return hit.filter(function(h){ return h.w === top && !seen[h.v] && (seen[h.v] = 1); });
}
function qqRead(file){
  var EA = W._gcEstAny, pic = EA.isPic(file);
  var up = typeof W._gcStoreFile === 'function' ? Promise.resolve(W._gcStoreFile(file, { kind: 'doc', pid: s(S.cur && S.cur.pid), name: file.name })).then(function(m){ return s(m && m.ref); }).catch(function(e){ warn(e); return ''; }) : Promise.resolve('');
  var words = pic ? Promise.resolve({ text: '' }) : EA.fileWords(file).catch(function(){ return { text: '' }; }), img = pic ? EA.shrink(file) : Promise.resolve(null);
  return Promise.all([up, words, img]).then(function(v){
    var w = v[1] || {}, body = { what: 'quote', name: s(file.name), text: s(w.text) }; if (v[2]) body.image = v[2]; if (w.pdf) body.pdf = { data: w.pdf };
    var can = body.text || body.image || body.pdf, isPdf = /\.pdf$/i.test(s(file.name)) || /pdf/i.test(s(file.type));
    /* a scan, or words with no total in them: the reader looks at the paper itself */
    var pages = isPdf && !body.pdf && !qqTotals(w.text).length && file.size <= 4 * 1048576 ? EA.b64(file) : Promise.resolve('');
    return pages.catch(function(){ return ''; }).then(function(d){ if (d) { body.pdf = { data: d }; body.text = ''; can = true; } return can ? EA.ask(body) : { state: 'none' }; }).then(function(r){
      r = r || {}; var loc = qqTotals(w.text), out = { ref: v[0], name: s(file.name) || 'Quote', from: s(r.from), work: s(r.work), trade: s(r.trade), goodFor: s(r.goodFor), total: null, pick: [] };
      var srv = r.total > 0 ? r2(r.total) : null;
      if (srv != null && (!loc.length || loc.some(function(x){ return Math.abs(x.v - srv) < 0.005; }))) out.total = loc.length > 1 ? null : srv;
      else if (srv == null && loc.length === 1 && !arr(r.options).length) out.total = loc[0].v;
      if (out.total == null) { var had = {}, put = function(lb, n){ n = r2(n); if (n > 0 && !had[n]) { had[n] = 1; out.pick.push({ l: s(lb), v: n }); } }; arr(r.options).forEach(function(o){ put(o.label, o.amount); }); if (srv != null) put('Total', srv); loc.forEach(function(x){ put(x.t.replace(QQ_AMT, '').replace(/[\s:.$-]+$/, ''), x.v); }); out.pick = out.pick.slice(0, 6); }
      return out;
    });
  });
}
function qqSet(l, v){ l.i = { k: 'sub', q: '1', u: 'LS', c: String(r2(v)), n: '' }; l.q.total = r2(v); delete l.q.pick; delete l.q.ask; }
function qqTag(si, li, l){
  var q = l && l.q, k = si + ':' + li; if (!q || apm()) return '';
  var css = 'flex-basis:100%;grid-column:1/-1;margin:6px 0 0;padding:8px 10px;border:1px solid ' + (q.busy || q.total ? '#d5dbe5' : '#f59e0b') + ';border-radius:10px;background:' + (q.busy || q.total ? '#f8fafc' : '#fffbeb') + ';font-size:13px;color:#1e293b;display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center', b = 'min-height:44px;padding:0 14px;border:1px solid #d5dbe5;border-radius:10px;background:#fff;color:#1e293b;font:600 14px Inter,Arial,sans-serif;cursor:pointer';
  if (q.busy) return '<div data-qe-q="' + k + '" role="status" style="' + css + '">📎 Reading ' + esc(q.name) + '…</div>';
  var same = q.total > 0 && l.i && Math.abs(num(l.i.c) * num(l.i.q) - q.total) < 0.005;
  return '<div data-qe-q="' + k + '" style="' + css + '"><button type="button" data-qe="qopen" data-k="' + k + '" style="border:0;background:none;color:#1e40af;font:600 13px Inter,Arial,sans-serif;text-decoration:underline;min-height:44px;padding:0;cursor:pointer;text-align:left;overflow-wrap:anywhere">📎 ' + esc(q.from || q.name) + '</button>' +
    (q.total > 0 ? '<span>' + (same ? '✓ Quote total $' + fmt(q.total) : '⚠ The quote says $' + fmt(q.total) + ', this line does not') + '</span>' + (same ? '' : '<button type="button" data-qe="quse" data-k="' + k + '" data-v="' + q.total + '" style="' + b + '">Use $' + fmt(q.total) + '</button>') + (q.goodFor ? '<span style="color:#6b7280">Good for: ' + esc(q.goodFor) + '</span>' : '')
      : arr(q.pick).length ? '<span><b>Which total?</b></span>' + q.pick.map(function(p){ return '<button type="button" data-qe="quse" data-k="' + k + '" data-v="' + p.v + '" style="' + b + '">' + esc(p.l ? p.l + ': ' : '') + '$' + fmt(p.v) + '</button>'; }).join('')
      : l.i && num(l.i.c) > 0 ? '<span>No total on it. The price is the one typed here.</span>' : '<span><b>No total was found on it.</b> Type the price on this line.</span>') +
    '<button type="button" data-qe="qoff" data-k="' + k + '" aria-label="Take the quote off this line" title="Take the quote off this line" style="' + b + ';margin-left:auto;min-width:44px;padding:0 10px">✕</button></div>';
}
function qqAt(st, l){ for (var i = 0; i < st.sections.length; i++) { var j = st.sections[i].lines.indexOf(l); if (j >= 0) return [i, j]; } return null; }
function qqPaint(st){ if (S.cur !== st) return; var a = D.activeElement, o = D.getElementById('gc-qe'); if (a && o && o.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) { sums(); a.addEventListener('blur', function(){ later(function(){ if (S.cur === st) paint(); }, 60); }, { once: true }); return; } paint(); }   /* never takes the box away from someone who is typing */
function qqOne(st, l, file){
  l.q = { name: s(file.name) || 'Quote', busy: 1 }; touch(); qqPaint(st);
  return qqRead(file).then(function(r){
    if (!qqAt(st, l) || !l.q) return;
    l.q = { ref: r.ref, name: r.name, from: r.from, goodFor: r.goodFor, at: nowIso() };
    if (!s(l.t)) l.t = r.work || (r.trade ? r.trade + ' work' : '') || 'Work per quote';
    if (r.total != null) qqSet(l, r.total); else { l.q.pick = r.pick; l.i = l.i || { k: 'sub', q: '1', u: 'LS', c: '', n: '' }; }
    if (st === S.cur) autoPrice(st); touch(); qqPaint(st);
  }, function(e){ warn(e); if (l.q) { delete l.q.busy; l.q.pick = []; l.i = l.i || { k: 'sub', q: '1', u: 'LS', c: '', n: '' }; } if (!s(l.t)) l.t = 'Work per quote'; qqPaint(st); });
}
function qqPick(many, f){
  var x = D.createElement('input'); x.type = 'file'; x.accept = '.pdf,.doc,.docx,.xls,.xlsx,image/*'; x.multiple = !!many; x.setAttribute('data-qe-qfile', '1'); x.style.display = 'none';
  x.addEventListener('change', function(){ var L = Array.prototype.slice.call(x.files || [], 0, 12); x.remove(); if (L.length) f(L); }); var o = D.querySelector('[data-qe-qfile]'); if (o) o.remove(); D.body.appendChild(x); x.click();
}
function qqClick(a, t, k){
  var st = S.cur, sec = st.sections[k[0]], l = a === 'quotes' ? null : sec && sec.lines[k[1]]; if (!sec || apm()) return;
  if (a === 'quotes') { qqPick(true, function(L){ if (S.cur !== st) return; var add = L.map(function(f){ var n = { t: '', v: [], q: { name: s(f.name), busy: 1 } }; sec.lines = sec.lines.filter(function(z){ return s(z.t) || z.q || itemOn(z); }); sec.lines.push(n); return [n, f]; }); st.editing = {}; add.reduce(function(p, x){ return p.then(function(){ return qqOne(st, x[0], x[1]); }); }, Promise.resolve()); }); return; }
  if (!l) return;
  if (a === 'quote') { qqPick(false, function(L){ if (qqAt(st, l)) qqOne(st, l, L[0]); }); return; }
  if (a === 'qopen') { try { if (l.q && l.q.ref) W._gcOpenRef(l.q.ref, l.q.name); else status('This quote was not saved. Attach it again.', 'warn'); } catch (e) { warn(e); } return; }
  if (a === 'quse') { qqSet(l, num(t.getAttribute('data-v'))); autoPrice(st); touch(); paint(); return; }
  if (a === 'qoff') { delete l.q; touch(); paint(); }
}

/* ── a scope line: text with "__" number blanks ── */
function blanks(t){ return s(t).split(BL).length - 1; }
function lineText(l){ var parts = String(l && l.t || '').split(BL), v = (l && l.v) || []; return parts.map(function(p, i){ return p + (i < parts.length - 1 ? (s(v[i]) || '____') : ''); }).join('').replace(/\s+/g, ' ').trim(); }
function priceOf(sec){ var t = s(sec && sec.price); if (t === '') return null; var n = num(t); return n > 0 ? r2(n) : null; }
function secOf(t){ return { trade: s(t.trade) || 'Scope of work', price: '', lines: arr(t.lines.map(function(x){ var o = { t: typeof x === 'string' ? x : s(x && x.t), v: [] }; if (x && s(x.k)) o.i = { k: s(x.k), q: '', u: s(x.u), c: '', n: s(x.n) || cleanName(x.t) }; return o; })) }; }
function trades(L){ return arr(L).map(function(x){ return s(x.trade); }).filter(function(t){ return t && !/^scope of work$/i.test(t); }).join(' / '); }
function autoScope(){ var st = S.cur; if (!st || st.overview._scEdited) return; st.overview.scope = trades(st.sections); var x = D.getElementById('gc-qe-sc'); if (x) x.value = st.overview.scope; }   /* the short scope line follows the trades until the person types it */
function fresh(ctx){
  var p = proj(ctx.pid), lead = ctx.leadId ? leadById(ctx.leadId) : null;   /* LEADISJOB: the lead stays on the estimate when its project is there already */
  var jt = [p && p.type, p && p.jobType, p && p.name, lead && lead.type, lead && lead.service].map(s).join(' ');
  var guess = /roof|shingle/i.test(jt) ? (/paint|drywall|sheetrock/i.test(jt) ? 'q-roofpd' : 'q-roof') : /paint/i.test(jt) ? 'q-paint' : /drywall|sheetrock/i.test(jt) ? 'q-drywall' : 'q-blank';   /* the job's type picks the starter; the person can change it */
  var stx = starter(ctx.starter || guess) || starter('q-blank') || BUILT[BUILT.length - 1];
  var st = { id: '', pid: p ? s(p.id) : '', leadId: s(lead && lead.id), nc: { name: '', address: '' }, starter: stx.id, paper: '', dirty: false,
    overview: { project: s(p && p.name) || s(lead && (lead.name || lead.client)), location: s(p && (p.address || p.jobAddress)) || s(lead && lead.address), to: s(p && p.client) || s(lead && lead.dueToCompany) /* patch LEADFULL: a bid goes to the GC */ || s(lead && (lead.client || lead.contact || lead.name)), scope: '' },
    sections: stx.sections.map(secOf), total: '', exc: '', deposit: '', margin: '', pay: null, editing: {}, sched: null };   /* patch PAYTERMS: sched null = the template's default schedule */
  st.overview.scope = trades(st.sections);
  st.paper = paperFor(st.pid, { paper: stx.paper }); st.pay = payStart(st.pid, st.paper);
  try { if (st.pay && !st.pay.final && W._gcPropTerms.state({ pid: st.pid, proposalTemplate: st.paper || 'std', jobType: s(p && (p.type || p.jobType)) || s(lead && lead.type), lines: [], totalCharge: 0 }).plan.key !== 'c1040') st.pay.final = 'completion'; } catch (e) {}   /* patch ESTPAYFIX: the new schedules end at completion */
  try { qCustPay(st); } catch (e) {}   /* patch ESTPAYFIX: commercial — the customer's terms on file (or Net 30) */
  try { qTermsStart(st); } catch (e) {}   /* patch PAYTERMS2: the PM's default (pay on completion / draw schedule) */
  return st;
}
function fromEst(e){
  var q = clone(e.quick) || {};
  return { id: s(e.id), pid: s(e.pid), leadId: s(e.leadId), workDone: q.workDone === true, nc: q.nc || { name: '', address: '' }, starter: s(q.starter), paper: s(e.proposalTemplate) || 'std', dirty: false,
    overview: Object.assign({ project: s(e.name), location: s(e.address), to: s(e.client), scope: s(e.scopeSummary) }, q.overview || {}),
    sections: arr(q.sections).map(function(x){ return { trade: s(x.trade), price: s(x.price), own: !!x.own || !arr(x.lines).some(itemOn), lines: arr(x.lines).map(function(l){ var o = { t: s(l.t), v: Array.isArray(l.v) ? l.v.map(s) : [] }; if (l.i && typeof l.i === 'object') o.i = clone(l.i); if (l.h) o.h = 1; if (l.x && typeof l.x === 'object') o.x = clone(l.x); if (l.q && typeof l.q === 'object') o.q = clone(l.q); /* QEQUOTE */ return o; }) }; }),   /* patch ESTANY */
    terms: e.drawPlan && s(e.drawPlan.key) === 'oncomp' ? 'oncomp' : 'draw', due: num(e.payTerms && e.payTerms.days) === 30 ? 30 : 15,   /* patch PAYTERMS2 */
    total: s(q.total), schedKey: e.drawPlan && s(e.drawPlan.key) === 'custom' ? 'custom' : '', exc: s(q.exc), deposit: s(q.deposit), margin: s(q.margin), pay: q.pay || payStart(s(e.pid), s(e.proposalTemplate)), editing: {}, review: q.review && typeof q.review === 'object' ? q.review : null,   /* patch ESTANY */
    sched: e.drawPlan && (e.drawPlan._fe || e.drawPlan.auto !== true) && Array.isArray(e.drawPlan.rows) && e.drawPlan.rows.length ? clone(e.drawPlan.rows) : null };   /* patch ESTPAYFIX: a saved schedule is kept; one never changed (auto) follows the total */   /* patch PAYTERMS */
}
/* patch PAYTERMS: the payment schedule — the template's default for this paper / job (PROPTERMS' plan), or the person's own rows */
/* patch ESTPAYFIX: the customer's own terms (customers[].gcInfo.payTerms — what 💳 invoices read), for commercial / GC jobs */
function custRec(st){ var p = proj(st.pid), name = low(s(p && p.client) || s(st.overview && st.overview.to)); if (!name) return null; return arr((W._crm || {}).customers).filter(function(c){ return c && low(c.name) === name; })[0] || null; }
function custNet(st){ var c = custRec(st), m = /net\s*(\d+)/i.exec(s(c && c.gcInfo && c.gcInfo.payTerms)); return m ? Math.max(0, Math.min(120, +m[1])) : 0; }
function saveCustTerms(st, d){ var c = custRec(st); if (!c) return false; var id = s(c.id), nm = low(c.name);
  var L = arr((W._crm || {}).customers).map(function(x){ return x && (id ? s(x.id) === id : low(x.name) === nm) ? Object.assign({}, x, { gcInfo: Object.assign({}, x.gcInfo || {}, { payTerms: 'Net ' + d }), updatedAt: new Date().toISOString() }) : x; });
  var up = function(x){ return x && (id ? s(x.id) === id : low(x.name) === nm) ? Object.assign({}, x, { gcInfo: Object.assign({}, x.gcInfo || {}, { payTerms: 'Net ' + d }), updatedAt: new Date().toISOString() }) : x; };   /* like every customer save: the screen, this device, the cloud */
  try { W.__GC_MANUAL_SAVE__ = true; } catch (e) {} try { if (W._setCustomers) W._setCustomers(function(prev){ return Array.isArray(prev) ? prev.map(up) : L; }); } catch (e) { warn(e); } try { if (W._crm) W._crm.customers = L; } catch (e) {}
  try { if (W.idbSet) W.idbSet('customers', L); } catch (e) {} try { var f = W._supaUpsertNow || W._supaUpsert; if (f) f('customers', L); } catch (e) { warn(e); } return true; }
function qKindOf(st){ try { var p = proj(st.pid); return s(W._gcPropTerms.state({ id: st.id || 'quick', pid: st.pid, proposalTemplate: st.paper || 'std', client: s(st.overview && st.overview.to), jobType: s(p && (p.type || p.jobType)), lines: [], totalCharge: 0 }).plan.kindP); } catch (e) { return ''; } }
function qKind(){ return S.cur ? qKindOf(S.cur) : ''; }
function qCustPay(st){ if (qKindOf(st) !== 'com') return; var n = custNet(st) || 30; st.pay = { key: 'net' + n, days: n, final: '', by: 'cust' }; }
function qTermsHtml(st){ var c = custRec(st), on = custNet(st), d = Math.round(num(st.pay && st.pay.days)) || on || 30;
  return '<div data-qe-terms style="margin:10px 0 0;padding:10px 12px;border:1px solid #d1d5db;border-radius:12px;background:#fff"><label for="gc-qe-ct" style="margin:0">Terms: Net ' + d + (on ? ' (' + esc(c.name) + '’s terms)' : ' (set the customer’s terms)') + '</label>' +
    '<select id="gc-qe-ct" data-qe-f="cterms">' + [15, 30].map(function(n){ return '<option value="' + n + '"' + (n === d ? ' selected' : '') + '>Net ' + n + '</option>'; }).join('') + (d !== 15 && d !== 30 ? '<option value="' + d + '" selected>Net ' + d + '</option>' : '') + '</select>' +
    '<small style="display:block;margin-top:4px;color:#4b5563;font-size:12.5px">Each payment is due Net ' + d + ' from its milestone invoice; the last 10% is always Net 30 after completion.' + (c ? (on ? '' : ' Your pick is saved to ' + esc(c.name) + '’s record for their next job.') : ' No customer record yet — this estimate only.') + '</small></div>'; }
/* patch ONEPRICE */ function secsSum(L){ return r2(arr(L).reduce(function(a, x){ return a + (priceOf(x) || 0); }, 0)); }
/* one price for the whole job (st.total): it is the total until every trade has its own price */
function lumpOf(x){ var n = num(x && x.total), L = arr(x && x.sections); return !(n > 0) || (L.length && L.every(function(q){ return priceOf(q) != null; })) ? 0 : r2(n); }
function qTotal(st){ return lumpOf(st) || secsSum(st.sections); }
function qPlan(){
  if (S.cur && S.cur.terms === 'oncomp') return { key: 'oncomp', rows: null, total: qTotal(S.cur), tplKey: S.cur.paper, start: null, kind: '' };   /* patch PAYTERMS2: one final invoice, no schedule */
  var st = S.cur, total = qTotal(st), key = 'dep5050', rows = null, p = proj(st.pid), start = null, kind = '';
  try { var pl = W._gcPropTerms.state({ id: st.id || 'quick', pid: st.pid, proposalTemplate: st.paper || 'std', client: s(st.overview.to), jobType: s(p && (p.type || p.jobType)), lines: [], totalCharge: total }).plan; key = pl.key; rows = pl.rows || null; start = pl.start || null; kind = pl.kindP || ''; } catch (e) { warn(e); }
  if (rows && st.sched) rows = st.sched;
  if (st.schedKey === 'custom' && W._gcPayTerms) { key = 'custom'; kind = 'cus'; rows = st.sched || W._gcPayTerms.customRows(null); start = W._gcPayTerms.customRows(null); }
  try { if (rows && W._gcPayTerms && W._gcPayTerms.finalOnDone) rows = W._gcPayTerms.finalOnDone(rows, kind !== 'com' && kind !== 'cus' && !!(st.pay && st.pay.final === 'completion'), key, st.paper || 'std'); } catch (e) { warn(e); }   /* patch ESTPAYFIX: never for commercial */
  return { key: key, rows: rows, total: total, tplKey: st.paper, start: start, kind: kind };
}
function qHost(){ if (W._gcPayTerms) W._gcPayTerms.host('quick', { plan: qPlan, set: function(rows){ if (S.cur) { S.cur.sched = rows; touch(); if (S.msg && /^Payment schedule:/.test(S.msg[0])) unstatus(); } }, repaint: function(){ paint(); }, reset: function(){ if (S.cur) { S.cur.sched = null; touch(); if (S.msg && /^Payment schedule:/.test(S.msg[0])) unstatus(); } } }); }   /* patch ESTPAYFIX: ↺ = follow the default again */
function qSchedHtml(){ if (!W._gcPayTerms) return ''; qHost(); var qp = qPlan(); return qp.rows ? W._gcPayTerms.editorHtml('quick', qp) : ''; }
function qSchedFollow(){ var b = D.querySelector('#gc-qe [data-qe-sched]'); if (!b || !W._gcPayTerms) return; var h = qSchedHtml(); if (h && b.innerHTML !== h) b.innerHTML = h; }   /* patch ESTPAYFIX: the amounts (and a default) follow the prices */
function qSchedWhy(){ if (!W._gcPayTerms) return ''; var qp = qPlan(); if (!qp.rows) return ''; var c = W._gcPayTerms.calc(qp.rows, qp.total); return c.ok ? '' : 'Payment schedule: ' + c.why; }

/* patch ESTANY: the "📎 From anything" box and the staff-only price notes (window._gcEstAny — tools/estany.js); never on the paper */
function qeTop(st){ try { return W._gcEstAny && W._gcEstAny.top ? String(W._gcEstAny.top(st) || '') : ''; } catch (e) { warn(e); return ''; } }
function qeTag(si, li, l){ try { return l && l.x && W._gcEstAny && W._gcEstAny.tag ? String(W._gcEstAny.tag(si, li, l) || '') : ''; } catch (e) { return ''; } }
function qeSecTag(si, sec){ try { return W._gcEstAny && W._gcEstAny.secTag ? String(W._gcEstAny.secTag(si, sec) || '') : ''; } catch (e) { return ''; } }
/* ══ the sheet ══ */
function css(){
  if (D.getElementById('gc-qe-css')) return;
  var st = D.createElement('style'); st.id = 'gc-qe-css';
  var R = '#gc-qe';
  st.textContent = R + '{position:fixed;inset:0;z-index:2147483000;background:rgba(17,24,39,.35);display:flex;justify-content:center;font:15px Inter,-apple-system,Arial,sans-serif;color:#111827}' +
    R + ' *{box-sizing:border-box}' + R + ' .in{background:#fff;width:100%;max-width:560px;height:100%;overflow-y:auto;overflow-x:hidden;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;padding:0 16px calc(28px + env(safe-area-inset-bottom,0px))}' +
    R + ' .hd{position:sticky;top:0;z-index:3;background:#fff;display:flex;align-items:center;gap:10px;padding:calc(10px + env(safe-area-inset-top,0px)) 0 10px;border-bottom:1px solid #e5e7eb}' +
    R + ' h3{margin:0;font-size:19px}' + R + ' .job{font-size:13px;color:#4b5563;overflow-wrap:anywhere}' +
    R + ' .x{flex:0 0 48px;min-height:48px;border:1px solid #d1d5db;border-radius:12px;background:#fff;font-size:20px;color:#111827;cursor:pointer}' +
    R + ' .sec{padding:14px 0;border-bottom:1px solid #f1f5f9}' + R + ' .h{font-weight:800;font-size:15px;margin:0 0 8px;display:flex;align-items:center;gap:8px}' +
    R + ' label{display:block;font-size:13px;font-weight:600;color:#374151;margin:10px 0 4px}' +
    R + ' input,' + R + ' select,' + R + ' textarea{width:100%;max-width:100%;min-height:48px;border:1px solid #d1d5db;border-radius:12px;padding:10px 12px;font:16px Inter,-apple-system,Arial,sans-serif;color:#111827;background:#fff}' +
    R + ' textarea{min-height:76px;resize:vertical}' + R + ' input:focus,' + R + ' select:focus,' + R + ' textarea:focus{outline:2px solid #b45309;outline-offset:1px}' +
    R + ' .chips{display:flex;flex-wrap:wrap;gap:8px}' + R + ' .chip{min-height:48px;border:1px solid #d1d5db;border-radius:24px;background:#fff;padding:8px 16px;font:600 15px Inter,Arial,sans-serif;color:#111827;cursor:pointer;max-width:100%;overflow-wrap:anywhere;text-align:left}' +
    R + ' .chip[aria-pressed="true"]{border-color:#b45309;background:#fffbeb;color:#78350f}' +
    R + ' ol.ln{list-style:none;margin:0;padding:0}' + R + ' ol.ln>li{border:1px solid #e5e7eb;border-radius:12px;padding:8px 10px;margin:0 0 8px;background:#fff}' +
    R + ' .lt{display:flex;gap:8px;align-items:flex-start}' + R + ' .no{flex:0 0 auto;font-weight:800;color:#6b7280;min-width:22px;padding-top:12px}' +
    R + ' .tx{flex:1;min-width:0;line-height:2.1;overflow-wrap:anywhere;cursor:text;padding:4px 0;min-height:44px}' + R + ' .tx .w{cursor:text}' + R + ' .tx .ph{color:#9ca3af;font-style:italic}' +
    R + ' input.bl{display:inline-block;width:76px;min-height:44px;padding:6px 8px;margin:0 4px;text-align:center;font-weight:700;border-color:#b45309;background:#fffbeb;vertical-align:middle}' +
    R + ' .la{display:flex;justify-content:flex-end;gap:6px;margin-top:4px}' + R + ' .la button,' + R + ' .eb{min-width:48px;min-height:44px;border:1px solid #e5e7eb;border-radius:10px;background:#fff;color:#374151;font-size:17px;cursor:pointer}' +
    R + ' .la button.del{color:#b91c1c}' + R + ' .add{min-height:48px;width:100%;border:1px dashed #b45309;border-radius:12px;background:#fff;color:#92400e;font:700 15px Inter,Arial,sans-serif;cursor:pointer;margin-top:2px}' +
    R + ' .pr{display:grid;grid-template-columns:minmax(0,1fr) 150px;gap:8px;align-items:center;margin-top:12px;padding:10px 12px;border-radius:12px;background:#f9fafb;border:1px solid #e5e7eb}' +
    R + ' .pr b{font-size:15px;overflow-wrap:anywhere}' + R + ' .pr input{text-align:right;font-weight:700}' + R + ' .m{font-size:13px;color:#4b5563;margin:6px 0 0;overflow-wrap:anywhere}' +
    R + ' .ck{display:flex;align-items:center;gap:12px;min-height:56px;padding:8px 12px;border:1px solid #d1d5db;border-radius:12px;background:#fff;font-size:15px;font-weight:600;color:#111827;margin:10px 0 0;cursor:pointer;-webkit-tap-highlight-color:transparent;-webkit-user-select:none;user-select:none}' +   /* patch ESTPAYFIX (__GC_PATCH_ESTPAYFIX__): a switch, not a squeezed text box */
    R + ' .ck input[type=checkbox]{-webkit-appearance:none;appearance:none;position:relative;flex:0 0 52px;width:52px;max-width:52px;height:32px;min-height:32px;margin:0;padding:0;border:0;border-radius:16px;background:#d1d5db;cursor:pointer;transition:background .15s}' +
    R + ' .ck input[type=checkbox]::after{content:"";position:absolute;top:3px;left:3px;width:26px;height:26px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.3);transition:left .15s}' +
    R + ' .ck input[type=checkbox]:checked{background:#15803d}' + R + ' .ck input[type=checkbox]:checked::after{left:23px}' + R + ' .ck.on{border-color:#15803d;background:#f0fdf4}' +
    R + ' .ck .ckw{flex:1;min-width:0}' + R + ' .ck small{display:block;font-weight:500;font-size:12.5px;color:#4b5563;margin-top:2px}' + R + ' .ck.on small{color:#166534}' +
    R + ' .acts{display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:14px 0 6px}' + R + ' .acts .wide{grid-column:1 / -1}' +
    R + ' .b{min-height:52px;border:1px solid #d1d5db;border-radius:14px;background:#fff;color:#111827;font:700 16px Inter,Arial,sans-serif;cursor:pointer;padding:8px 10px}' +
    R + ' .b.save{background:#b45309;border-color:#b45309;color:#fff}' + R + ' .b.send{background:#15803d;border-color:#15803d;color:#fff}' + R + ' button:disabled{opacity:.55;cursor:default}' +
    R + ' .st{display:none;font-size:15px;font-weight:600;padding:10px 12px;border-radius:12px;margin:8px 0 0;overflow-wrap:anywhere}' + R + ' .st.on{display:block}' +
    R + ' .st.ok{background:#ecfdf5;border:1px solid #a7f3d0;color:#065f46}' + R + ' .st.warn{background:#fffbeb;border:1px solid #fde68a;color:#92400e}' +
    R + ' .note{font-size:12.5px;color:#6b7280;line-height:1.45;margin:8px 0 0}' + R + ' .lnk{min-height:44px;border:0;background:none;color:#92400e;font:600 14px Inter,Arial,sans-serif;text-decoration:underline;padding:6px 0;cursor:pointer;text-align:left}' +
    R + ' .tr{display:flex;gap:8px;align-items:center}' + R + ' .tr input{font-weight:800}' +
    '#gc-qe-pv{position:fixed;top:0!important;left:0!important;right:0!important;bottom:0!important;height:auto!important;z-index:2147483100;background:#f3f4f6;display:flex;flex-direction:column;font:15px Inter,-apple-system,Arial,sans-serif}' +
    '#gc-qe-pv .bar{flex:0 0 auto;display:flex;flex-wrap:wrap;align-items:center;align-content:flex-start;gap:8px;padding:calc(8px + env(safe-area-inset-top,0px)) 12px 8px;background:#fff;border-bottom:1px solid #e5e7eb}' +
    '#gc-qe-pv .bar button{flex:0 0 auto;min-height:48px;border:1px solid #d1d5db;border-radius:12px;background:#fff;color:#111827;font:700 15px Inter,Arial,sans-serif;padding:8px 14px;cursor:pointer}' +
    '#gc-qe-pv .pvh{flex:1 1 220px;font-size:14px;color:#4b5563}' +
    '#gc-qe-pv iframe{flex:1 1 auto;min-height:0;width:100%;border:0;background:#fff}';
  var K = '#gc-qe.desk';   /* patch QELINES: the item numbers of a line; on a computer the form is a page (white, one blue button), not a pop-up */
  st.textContent += R + ' .it{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,.8fr) minmax(0,.9fr);gap:6px;margin:6px 0 0 30px}' + R + ' .it label{margin:0;font-size:12px;color:#4b5563}' + R + ' .it input,' + R + ' .it select{min-height:44px;padding:8px;font-size:16px}' + R + ' .it .tt{align-self:end;text-align:right;font-weight:800;padding:0 2px 12px;grid-column:span 2}' +
    R + ' .sg{margin:6px 0 0;border:1px solid #d1d5db;border-radius:12px;overflow:hidden;background:#fff}' + R + ' .sg:empty{display:none}' + R + ' .sg button{display:flex;width:100%;gap:10px;align-items:center;justify-content:space-between;min-height:44px;padding:6px 12px;border:0;border-bottom:1px solid #f1f5f9;background:#fff;text-align:left;font:600 14px Inter,Arial,sans-serif;color:#111827;cursor:pointer}' + R + ' .sg button:hover{background:#f1f5f9}' + R + ' .sg b{white-space:nowrap;color:#166534}' +
    R + ' .cs{font-size:13px;color:#374151;margin:8px 0 0;display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center}' + R + ' .cs input{width:80px;min-height:44px;padding:4px 8px;text-align:right}' + R + ' .cs .w{color:#b45309;font-weight:700}' + R + ' .tot{font-weight:800;font-size:16px;white-space:nowrap}' + R + ' .la button.off{opacity:.45;text-decoration:line-through}' + R + ' .hdb{display:none}' +
    '#gc-qe .la button{padding:0 8px}' +
    K + '{background:#eef1f6;display:block}' + K + ' .in{max-width:none;background:#eef1f6;padding:0 0 40px}' + K + ' .hd{padding:12px 24px;gap:8px;flex-wrap:wrap}' + K + ' .hd>.x{display:none}' + K + ' .cs input{min-height:34px;width:70px}' + K + ' .hdb{display:inline-flex;align-items:center;justify-content:center;line-height:1}' + K + ' .ea-box{border-color:#e2e8f0;background:#fff}' + K + ' .ea-box .h{display:block}' +
    K + ' .hd .b{min-height:36px;height:36px;padding:0 14px;border-radius:8px;font-size:13px}' + K + ' .b.save,' + K + ' .b.send{background:#fff;border-color:#d5dbe5;color:#1e293b}' + K + ' .hd .b.save,' + K + ' [data-qe-tpled] .b.save,' + K + ' .ea-box .b.save{background:#2563eb;border-color:#2563eb;color:#fff}' +
    K + ' .pg{display:grid;grid-template-columns:300px minmax(0,1fr);grid-template-areas:"a m" "z m";grid-template-rows:auto 1fr;gap:16px;max-width:1440px;margin:16px auto 0;padding:0 24px;align-items:start}' + K + ' .pa{grid-area:a;display:flex;flex-direction:column;gap:12px}' + K + ' .pm{grid-area:m}' + K + ' .pz{grid-area:z;display:flex;flex-direction:column;gap:12px}' + K + ' .eaw{order:9}' +
    K + ' .sec,' + K + ' .ea-box,' + K + ' .ea-rv{background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:14px;margin:0}' + K + ' .pm .sec{margin:0 0 14px}' + K + ' .pm>.h{display:none}' + K + ' input,' + K + ' select,' + K + ' textarea{min-height:38px;border-radius:8px;padding:7px 10px;font-size:14px}' + K + ' input:focus,' + K + ' select:focus,' + K + ' textarea:focus{outline-color:#2563eb}' +
    K + ' .chip{min-height:34px;padding:5px 12px;font-size:13px;border-radius:17px}' + K + ' .chip[aria-pressed="true"]{border-color:#2563eb;background:#eff6ff;color:#1e40af}' + K + ' .tr input{font-size:16px;max-width:420px}' + K + ' .tr .eb{min-height:38px}' +
    K + ' ol.ln>li{display:grid;grid-template-columns:minmax(0,1fr) 470px 176px;gap:10px;align-items:start;border:0;border-top:1px solid #eef2f7;border-radius:0;padding:8px 0;margin:0}' + K + ' ol.ln>li>.ea-tags{grid-column:1 / -1;grid-row:2}' + K + ' ol.ln>li.noit{grid-template-columns:minmax(0,1fr) 176px}' + K + ' .no{padding-top:8px}' + K + ' .tx{line-height:1.7;min-height:38px;padding:6px 0}' + K + ' input.bl{min-height:32px;height:32px;width:64px}' +
    K + ' .lh{display:grid;grid-template-columns:minmax(0,1fr) 470px 176px;gap:10px;font-size:12px;font-weight:700;color:#64748b;padding:12px 0 6px}' + K + ' .lh>span:first-child{padding-left:30px}' + K + ' .lh i,' + K + ' .it{display:grid;grid-template-columns:104px 74px 84px 92px 1fr;gap:6px;margin:0;font-style:normal}' + K + ' .lh i span:last-child{text-align:right}' + K + ' .it label span{display:none}' + K + ' .it input,' + K + ' .it select{min-height:38px;font-size:14px;padding:6px 8px}' + K + ' .it .tt{grid-column:auto;align-self:center;padding:0}' +
    K + ' .la{margin:0}' + K + ' .la .qw{display:none}' + K + ' .la button{min-width:30px;min-height:34px;border-radius:7px;font-size:14px;padding:0 6px}' + K + ' .add{min-height:38px;border-color:#94a3b8;color:#1e40af;border-radius:8px;font-size:14px;width:auto;padding:0 16px;margin-top:6px}' + K + ' .pr{grid-template-columns:minmax(0,1fr) 170px;margin-top:12px}' + K + ' .lnk{color:#1e40af;min-height:32px;font-size:13px}' + K + ' .acts{display:none}' + K + ' [data-qe-msg]{margin:0 0 12px}' + K + ' .pm .note{padding:0 2px}' +
    '@media (max-width:1380px){' + K + ' ol.ln>li,' + K + ' ol.ln>li.noit{grid-template-columns:minmax(0,1fr) 176px}' + K + ' ol.ln>li>.it{grid-column:1 / -1;grid-row:2;margin-left:30px}' + K + ' ol.ln>li>.ea-tags{grid-row:3}' + K + ' .lh{display:none}' + K + ' .it label span{display:inline}' + K + ' .pg{grid-template-columns:290px minmax(0,1fr);padding:0 14px}}' +
    '@media (max-width:1060px){' + K + ' .pg{display:block}' + K + ' .pg>*{margin-bottom:12px}}';
  (D.head || D.documentElement).appendChild(st);
}
function close(){ ['gc-qe', 'gc-qe-pv'].forEach(function(id){ var o = D.getElementById(id); if (o) o.remove(); }); S.cur = null; S.edit = null; S.tplNew = null; S.leave = 0; S.chk = null; }
/* a computer: the page under the form changed (the browser's Back, a search result, a notification) → save what is there and get out of the way */
function curView(){ try { return localStorage.getItem('grayco_view') || ''; } catch (e) { return ''; } }
/* on a computer the page sits beside the left menu, like every other page (it covered the menu) */
function beside(){
  var o = D.getElementById('gc-qe'); if (!o || o.className !== 'desk') return;
  var a = D.querySelector('aside'), b = a && a.getBoundingClientRect(), w = b && b.left <= 1 && b.width >= 40 && b.width <= 340 && b.height > W.innerHeight * 0.6 ? Math.round(b.right) : 0;
  o.style.left = w + 'px';
  if (a && W.ResizeObserver && a.__gcQE !== o) { a.__gcQE = o; if (S.ro) S.ro.disconnect(); S.ro = new W.ResizeObserver(beside); S.ro.observe(a); }
}
W.addEventListener('resize', beside);
function watchView(){
  if (phone()) return; var v0 = curView(), st = S.cur, busy = false;
  S.chk = function(same){
    if (busy || (curView() === v0 && same !== true)) return; v0 = curView();
    if (S.cur !== st) return;
    if (!st.dirty && !st.unrem) { close(); return; }
    if (ready()) { if (!st.sections.some(function(x){ return s(x.price) || x.lines.some(itemOn); }) && !st.id) close(); else { S.leave = st; status('Not saved yet: ' + ready() + ' Tap ← Back again to leave without saving.', 'warn'); } return; }
    busy = true; save('draft').then(function(e){ busy = false; if (e && S.cur === st) close(); }, function(){ busy = false; });
  };
  var f = W._setView; if (typeof f === 'function' && !f.__qe) { var w = function(){ var x = f.apply(this, arguments); look(); return x; }; for (var k in f) w[k] = f[k]; w.__qe = true; W._setView = w; }
}
/* the app slows page watchers down while a box has the cursor, so: right after a tap, the browser's Back, or a page change in code */
function look(){ if (S.chk) [60, 700].forEach(function(ms){ setTimeout(function(){ if (S.chk) S.chk(); }, ms); }); }
D.addEventListener('click', function(ev){
  look(); var b = ev.target && ev.target.closest && ev.target.closest('aside button, aside a');   /* 📐 Estimates in the menu, on an open estimate: back to the list */
  if (b && S.chk && /Estimates/.test(b.textContent) && b.textContent.length < 24) setTimeout(function(){ if (S.chk && /est/i.test(curView())) S.chk(true); }, 200);
}, true); W.addEventListener('popstate', look);
function open(ctx){
  ctx = ctx || {}; css(); close(); wrapPaper();
  var pid = s(ctx.pid), lead = ctx.lead || leadById(ctx.leadId);
  if (!pid && lead) { var lp = proj(lead.projectId || lead.pid || lead.convertedTo || lead.jobId); if (lp) pid = s(lp.id); }
  var dr = ctx.estId ? estById(ctx.estId) : ctx.sections ? null : draftOf(pid, lead && lead.id);   /* patch DESIGNPRICE: a design's list starts its own estimate */
  S.cur = dr && dr.quick ? fromEst(dr) : fresh({ pid: pid, leadId: s(lead && lead.id) }); if (ctx.done && !(dr && dr.quick)) S.cur.workDone = true;   /* patch JOBTRAIL: made for a job that is already going */
  var o = D.createElement('div'); o.id = 'gc-qe'; o.setAttribute('data-gc-keep', '1'); o.setAttribute('data-gcnav-ignore', '1'); o.setAttribute('data-gc-pu-own', '1'); o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', 'New estimate');
  if (!phone()) o.className = 'desk';
  o.innerHTML = '<div class="in"></div>';
  D.body.appendChild(o); beside();
  o.addEventListener('click', onClick); o.addEventListener('input', onInput); o.addEventListener('change', onChange);
  var bk = !dr && !ctx.estId && !ctx.sections ? keptHere(S.cur.pid, S.cur.leadId) : null; var dz = arr(ctx.sections).length; if (dz) { S.cur.sections = ctx.sections.map(function(x){ var y = secOf(x); y.lines.forEach(function(l, i){ if (l.i) l.i.q = s(x.lines[i].q); }); return y; }); S.cur.starter = ''; S.cur.rough = s(ctx.rough); fillPrices(S.cur); } if (bk) S.cur = Object.assign(S.cur, bk, { busy: false });
  autoPrice(S.cur); S.cur.dirty = !!bk || !!dz; paint(); watchView(); if (bk) status('Here is what you typed before. Pick a template to start over.', 'ok');
  var cu = S.cur; loadPrices().then(function(){ if (S.cur === cu && D.getElementById('gc-qe') === o && fillPrices(cu)) paint(); else if (S.cur === cu) sums(); });
  loadSaved().then(function(){ if (S.cur && D.getElementById('gc-qe') === o && !S.cur.dirty && !S.cur.id && S.cur.starter) { var t = starter(S.cur.starter); if (t) { S.cur.sections = t.sections.map(secOf); fillPrices(S.cur); } } if (D.getElementById('gc-qe') === o) paint(); });
  return o;
}
function head(){
  var st = S.cur, p = proj(st.pid), l = leadById(st.leadId);
  return p ? s(p.name) + (s(p.client) && s(p.client) !== s(p.name) ? ' · ' + s(p.client) : '') : l ? s(l.name || l.client) + ' · lead' : s(st.nc.name) ? s(st.nc.name) + ' · new customer' : 'Pick the job or lead';
}
function jobSel(){
  var st = S.cur, v = st.pid ? 'p:' + st.pid : st.leadId ? 'l:' + st.leadId : st.nc.on ? 'new' : '';
  var js = myJobs(), ls = myLeads(), cur = proj(st.pid);
  if (cur && !js.some(function(j){ return s(j.id) === s(cur.id); })) js.unshift(cur);
  var cl = leadById(st.leadId); if (cl && !ls.some(function(x){ return s(x.id) === s(cl.id); })) ls.unshift(cl);
  var opt = function(val, t){ return '<option value="' + esc(val) + '"' + (val === v ? ' selected' : '') + '>' + esc(t) + '</option>'; };
  return '<select id="gc-qe-job" data-qe-f="job" aria-label="Job or lead">' + opt('', '— pick the job or lead —') +
    (js.length ? '<optgroup label="Jobs">' + js.map(function(j){ return opt('p:' + s(j.id), (s(j.name) || s(j.client) || s(j.id)) + (s(j.autoPO || j.po) ? ' · ' + s(j.autoPO || j.po) : '')); }).join('') + '</optgroup>' : '') +
    (ls.length ? '<optgroup label="Leads">' + ls.map(function(x){ return opt('l:' + s(x.id), s(x.name || x.client || x.contact || x.id) + (s(x.address) ? ' · ' + s(x.address) : '')); }).join('') + '</optgroup>' : '') +
    opt('new', '＋ New customer (type the name and address)') + '</select>';
}
function lineHtml(si, li, l){
  var ed = S.cur.editing[si + ':' + li] || (!s(l.t) && !(l.q && l.q.busy));
  var body;
  if (ed) body = '<textarea data-qe-lt="' + si + ':' + li + '" rows="2" aria-label="Line ' + (li + 1) + ' wording" placeholder="Type the line (__ = a number you fill in)">' + esc(l.t) + '</textarea><div class="la"><button type="button" data-qe="done" data-k="' + si + ':' + li + '" aria-label="Done editing">✓</button></div><div class="sg" data-qe-sg="' + si + ':' + li + '"></div>';
  else {
    var parts = String(l.t).split(BL);
    body = '<div class="tx" data-qe="edit" data-k="' + si + ':' + li + '" role="button" tabindex="0" aria-label="Edit line ' + (li + 1) + '">' + parts.map(function(pt, i){ return '<span class="w">' + esc(pt) + '</span>' + (i < parts.length - 1 ? '<input class="bl" data-qe-b="' + si + ':' + li + ':' + i + '" inputmode="decimal" aria-label="Number ' + (i + 1) + ' in line ' + (li + 1) + '" value="' + esc((l.v || [])[i] || '') + '">' : ''); }).join('') + '</div>';
  }
  var it = itemHtml(si, li, l);
  return '<li data-qe-line="' + si + ':' + li + '"' + (it ? '' : ' class="noit"') + '><div class="lt"><span class="no">' + (li + 1) + '.</span><div style="flex:1;min-width:0">' + body + '</div></div>' + it + qeTag(si, li, l) +   /* patch ESTANY */
    (ed ? '<div class="la"></div>' : '<div class="la">' + (apm() || l.q ? '' : '<button type="button" data-qe="quote" data-k="' + si + ':' + li + '" title="Attach the sub\'s or supplier\'s quote: its total goes on this line" aria-label="Attach a quote to this line">📎<span class="qw"> Quote</span></button>') + (it || apm() ? '' : '<button type="button" data-qe="item" data-k="' + si + ':' + li + '" title="Price this line: material, labor, quantity" aria-label="Price this line">＄ Price</button>') + '<button type="button" data-qe="hide" data-k="' + si + ':' + li + '"' + (l.h ? ' class="off"' : '') + ' aria-pressed="' + !!l.h + '" title="' + (l.h ? 'Not on the proposal — tap to print it' : 'On the proposal — tap to keep it off') + '" aria-label="' + (l.h ? 'Not on the proposal' : 'On the proposal') + '">📄</button><button type="button" data-qe="up" data-k="' + si + ':' + li + '" aria-label="Move up"' + (li ? '' : ' disabled') + '>↑</button><button type="button" data-qe="down" data-k="' + si + ':' + li + '" aria-label="Move down"' + (li < S.cur.sections[si].lines.length - 1 ? '' : ' disabled') + '>↓</button><button type="button" class="del" data-qe="del" data-k="' + si + ':' + li + '" aria-label="Remove line">✕</button></div>') + qqTag(si, li, l) /* patch QEQUOTE */ + '</li>';
}
function itemHtml(si, li, l){
  if (apm() || (phone() && !l.i && !S.cur.editing['i' + si + ':' + li])) return '';
  var i = l.i || {}, k = si + ':' + li, us = UNITS.slice(), u = s(i.u); if (u && us.indexOf(u) < 0) us.unshift(u);
  var lab = function(t, h){ return '<label><span>' + t + '</span>' + h + '</label>'; };
  return '<div class="it" data-qe-it="' + k + '">' +
    lab('Type', '<select data-qe-i="k" data-k="' + k + '" aria-label="Type of line ' + (li + 1) + '"><option value="">—</option>' + KINDS.map(function(x){ return '<option value="' + x[0] + '"' + (x[0] === s(i.k) ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select>') +
    lab('Qty', '<input data-qe-i="q" data-k="' + k + '" inputmode="decimal" aria-label="Quantity of line ' + (li + 1) + '" value="' + esc(i.q) + '">') +
    lab('Unit', '<select data-qe-i="u" data-k="' + k + '" aria-label="Unit of line ' + (li + 1) + '"><option value=""></option>' + us.map(function(x){ return '<option' + (x === u ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</select>') +
    lab('Our price each', '<input data-qe-i="c" data-k="' + k + '" inputmode="decimal" placeholder="$" aria-label="Our price each for line ' + (li + 1) + '" value="' + esc(i.c) + '">') +
    '<span class="tt" data-qe-tt="' + k + '">' + (itemOk(l) ? '$' + fmt(num(i.c) * num(i.q)) : '') + '</span></div>';
}
function costHtml(st, sec){
  if (apm()) return ''; var q = secSum(st, sec); if (!q.n) return '';
  return '<span>Our cost <b>$' + fmt(q.cost) + '</b></span><span>Margin ' + (sec.own && num(sec.price) > 0 ? '<b>' + (Math.round((1 - q.cost / num(sec.price)) * 1000) / 10) + '%</b>' : '<b>' + marginOf(st) + '%</b>') + '</span>' + (q.miss ? '<span class="w">' + q.miss + ' line' + (q.miss === 1 ? ' needs' : 's need') + ' a quantity or price</span>' : '') +
    (sec.own && num(sec.price) !== q.price ? '<button type="button" class="lnk" data-qe="useline" data-k="' + st.sections.indexOf(sec) + '">Use the lines: $' + fmt(q.price) + '</button>' : '');
}
/* the numbers that follow while typing (no repaint: the cursor stays) */
function sums(){
  var o = D.getElementById('gc-qe'), st = S.cur; if (!o || !st) return; autoPrice(st);
  st.sections.forEach(function(x, i){ var p = o.querySelector('[data-qe-price="' + i + '"]'), c = o.querySelector('[data-qe-cs="' + i + '"]'); if (p && p !== D.activeElement && p.value !== s(x.price)) p.value = s(x.price); if (c) c.innerHTML = costHtml(st, x);
    x.lines.forEach(function(l, j){ var t = o.querySelector('[data-qe-tt="' + i + ':' + j + '"]'); if (t) t.textContent = itemOk(l) ? '$' + fmt(num(l.i.c) * num(l.i.q)) : ''; }); });
  var on = o.querySelector('[data-qe-f="total"]'); if (on && on !== D.activeElement) { on.placeholder = onePh(st); on.value = on.placeholder === '$ type it' ? s(st.total) : ''; }
  var g = o.querySelector('[data-qe-total]'); if (g) g.textContent = totTxt(st); qSchedFollow();
}
function onePh(st){ var L = arr(st.sections); return L.length && L.every(function(x){ return priceOf(x) != null; }) ? '$' + fmt(secsSum(L)) + ' (trades)' : '$ type it'; }
function totTxt(st){ var n = qTotal(st); return n > 0 ? 'Total $' + fmt(n) : ''; }
function suggest(k, q){
  var o = D.getElementById('gc-qe'), b = o && o.querySelector('[data-qe-sg="' + k + '"]'); if (!b || apm()) return;
  b.innerHTML = find(q).map(function(x){ return '<button type="button" data-qe="pick" data-k="' + k + '" data-r="' + esc(x.r) + '" data-n="' + esc(x.n) + '"><span>' + esc(x.n) + '</span><b>$' + fmt(x.c) + (x.u ? ' / ' + esc(unitKey(x.u)) : '') + '</b></button>'; }).join('');
}
function secHtml(sec, si){
  return '<div class="sec" data-qe-sec="' + si + '"><div class="tr"><input data-qe-tr="' + si + '" aria-label="Trade name" value="' + esc(sec.trade) + '">' + (S.cur.sections.length > 1 ? '<button type="button" class="eb" data-qe="delsec" data-k="' + si + '" aria-label="Remove this trade section">✕</button>' : '') + '</div>' +
    (phone() || apm() ? '' : '<div class="lh"><span>Product, labor or scope line</span><i><span>Type</span><span>Qty</span><span>Unit</span><span>Our price</span><span>Total</span></i><span></span></div>') +
    '<ol class="ln">' + sec.lines.map(function(l, li){ return lineHtml(si, li, l); }).join('') + '</ol>' +
    '<button type="button" class="add" data-qe="add" data-k="' + si + '">＋ Add line</button>' + (apm() ? '' : '<button type="button" class="add" data-qe="quotes" style="' + (phone() ? 'margin-top:8px' : 'margin-left:8px') + '" data-k="' + si + '" title="One line per quote, with its total">📎 Add quotes (PDF or photo)</button>') +   /* patch QEQUOTE */
    '<div class="pr"><b>' + esc(sec.trade || 'Scope of work') + ' price</b><input data-qe-price="' + si + '" inputmode="decimal" aria-label="' + esc(sec.trade || 'Scope') + ' price" placeholder="$ type it" value="' + esc(sec.price) + '"></div><div class="cs" data-qe-cs="' + si + '">' + costHtml(S.cur, sec) + '</div>' + qeSecTag(si, sec) + '</div>';   /* patch ESTANY */
}
function paint(){
  var o = D.getElementById('gc-qe'), st = S.cur; if (!o || !st) return;
  var lk = D.activeElement && o.contains(D.activeElement) && D.activeElement.getAttribute('data-qe-lt'), was = lk ? st.editing[lk] : 1; if (W.event && W.event.type === 'click') lk = '';   /* patch QETYPE: the line someone is typing in stays a box */
  if (lk && !was) st.editing[lk] = true;
  var dk = o.className === 'desk', y = o.querySelector('.in').scrollTop, pays = payList(), ps = papers(), stx = starters();
  var opt = function(val, t, cur){ return '<option value="' + esc(val) + '"' + (val === cur ? ' selected' : '') + '>' + esc(t) + '</option>'; };
  var h = '<div class="hd">' + (dk ? '<button type="button" class="b hdb" data-qe="x">← ' + (curView() === 'estbuilder' ? 'Estimates' : 'Back') + '</button>' : '') + '<div style="flex:1;min-width:0"><h3>📐 ' + (st.id ? 'Estimate' : 'New estimate') + '</h3><div class="job" data-qe-head>' + esc(head()) + (st.id ? ' · saved' : '') + '</div></div><span class="tot" data-qe-total>' + totTxt(st) + '</span>' +
      (dk ? '<button type="button" class="b hdb save" data-qe="save">💾 Save</button><button type="button" class="b hdb" data-qe="pv">📄 Make proposal</button><button type="button" class="b hdb" data-qe="send">📤 Send for approval</button>' : '<button type="button" class="x" data-qe="x" aria-label="Close">✕</button>') + '</div>' +
    '<div class="pg"><div class="pa"><div class="eaw">' + qeTop(st) + '</div>' + (st.rough ? '<div class="sec" data-qe-rough style="background:#f6f5f1"><b>Rough budget of the design: ' + esc(st.rough) + '</b><br>Only to compare. It is not in this estimate; the prices here come from the Rate Book and Products.</div>' : '') +   /* patch ESTANY: 📎 From anything */
    '<div class="sec"><div class="h">Job or lead</div>' + jobSel() +
      (st.nc.on ? '<label for="gc-qe-ncn">Customer name</label><input id="gc-qe-ncn" data-qe-f="ncname" autocomplete="off" value="' + esc(st.nc.name) + '"><label for="gc-qe-nca">Job address</label><input id="gc-qe-nca" data-qe-f="ncaddr" autocomplete="off" value="' + esc(st.nc.address) + '">' : '') + '</div>' +
    (W._gcJobNotes && (st.pid || st.leadId) ? W._gcJobNotes.html(st.pid, st.leadId) : '') +   /* patch TEXTJOB: 📝 Notes on this job (read only) */
    '<div class="sec"><div class="h">Template</div><div class="chips" role="radiogroup" aria-label="Template">' + stx.map(function(t){ var on = t.id === st.starter; return '<button type="button" class="chip" role="radio" data-qe-st="' + esc(t.id) + '" aria-pressed="' + on + '" aria-checked="' + on + '">' + esc(t.name) + '</button>'; }).join('') + '</div>' +
      (canEditTpl() ? '<button type="button" class="lnk" data-qe="tpledit">✏ Edit templates / ＋ add one</button>' : '') +
      (S.tplNew == null ? '<div><button type="button" class="lnk" data-qe="tpladd">⭐ Save this as a template</button></div>' : '<label for="gc-qe-tn">Template name</label><input id="gc-qe-tn" data-qe-ed="tn" autocomplete="off" value="' + esc(S.tplNew) + '"><div style="display:flex;gap:8px;margin-top:8px"><button type="button" class="b" data-qe="tplsave">Save template</button><button type="button" class="b" data-qe="tplno">Cancel</button></div>') +   /* patch QELINES */
      '<div data-qe-tpled></div>' +
      '<label for="gc-qe-paper">Proposal paper</label><select id="gc-qe-paper" data-qe-f="paper">' + ps.map(function(p){ return opt(p.id, p.name, st.paper); }).join('') + '</select></div>' +
    '<div class="sec"><div class="h">Overview</div>' +
      '<label for="gc-qe-pj">Project</label><input id="gc-qe-pj" data-qe-o="project" autocomplete="off" value="' + esc(st.overview.project) + '">' +
      '<label for="gc-qe-lo">Location</label><input id="gc-qe-lo" data-qe-o="location" autocomplete="off" value="' + esc(st.overview.location) + '">' +
      '<label for="gc-qe-to">Submitted to</label><input id="gc-qe-to" data-qe-o="to" autocomplete="off" value="' + esc(st.overview.to) + '">' +
      '<label for="gc-qe-sc">Scope (one short line)</label><input id="gc-qe-sc" data-qe-o="scope" autocomplete="off" value="' + esc(st.overview.scope) + '"></div></div><div class="pm">' +
      (dk ? MSG : '') +
    '<div class="h" style="margin:14px 0 0">Scope of work</div>' +
    st.sections.map(secHtml).join('') +
    '<button type="button" class="add" data-qe="addsec" style="margin-top:12px">＋ Add a trade section</button>' +
    '<div class="sec" data-qe-one><div class="pr" style="margin-top:0"><b>One price for the whole job</b><input data-qe-f="total" inputmode="decimal" aria-label="One price for the whole job" placeholder="' + onePh(st) + '" value="' + esc(onePh(st) === '$ type it' ? st.total : '') + '"></div></div>' +
      (apm() || (!dk && !st.sections.some(function(x){ return x.lines.some(function(l){ return l.i; }); })) ? '' : '<div class="cs"><label for="gc-qe-mg" style="margin:0">Our margin %</label><input id="gc-qe-mg" data-qe-f="margin" inputmode="decimal" placeholder="' + marginOf(Object.assign({}, st, { margin: '' })) + '" value="' + esc(st.margin) + '"><span>on priced lines. Staff only — the proposal shows the words and each trade\'s price.</span></div>') + (dk ? '' : '</div><div class="pz">') + /* patch ONEPRICE: on a computer the exclusions and the payment sit under the price, as on the paper */
    '<div class="sec"><div class="h">Project exclusions</div><textarea data-qe-f="exc" rows="3" aria-label="Project exclusions" placeholder="One per line (the template\'s own exclusions print too)">' + esc(st.exc) + '</textarea></div>' +
    '<div class="sec"><div class="h">Payment</div>' + qTermsCtl(st) + (st.terms === 'oncomp' ? '' : '<label for="gc-qe-pay">Payment terms</label>' /* patch PAYTERMS2 */ + '<select id="gc-qe-pay" data-qe-f="pay">' + pays.map(function(x){ return opt(x[0], x[1], st.pay && st.pay.key); }).join('') + '</select>' +
      (function(){ if (qKind() === 'com') return qTermsHtml(st); var fo = !!(st.pay && st.pay.final === 'completion'); return '<label class="ck' + (fo ? ' on' : '') + '" data-qe-ck="final"><input type="checkbox" role="switch" data-qe-f="final" aria-checked="' + fo + '"' + (fo ? ' checked' : '') + '><span class="ckw">Final payment due on completion<small>' + (fo ? 'On — the last payment is due when the job is complete' : 'Off') + '</small></span></label>'; })() +   /* patch ESTPAYFIX */
      (function(){ var sh = qSchedHtml(); return sh ? '<label for="gc-qe-sk">Draw schedule</label><select id="gc-qe-sk" data-qe-f="skey">' + opt('', 'Our usual schedule for this job', st.schedKey || '') + opt('custom', '✏ Custom — type your own %', st.schedKey || '') + '</select><div data-qe-sched>' + sh + '</div>' : '<label for="gc-qe-dep">Deposit due at signing ($, optional)</label><input id="gc-qe-dep" data-qe-f="deposit" inputmode="decimal" placeholder="$ (leave empty for none)" value="' + esc(st.deposit) + '">'; })()) + '</div>' +   /* patch PAYTERMS: the schedule editor */   /* patch PAYTERMS2: hidden with pay on completion */
    '</div></div>' + (dk ? '' : MSG + '<div class="acts"><button type="button" class="b save" data-qe="save">💾 Save</button><button type="button" class="b" data-qe="pv">📄 Make proposal</button><button type="button" class="b send wide" data-qe="send">📤 Send for approval</button></div>') +
    '<div class="pg" style="margin-top:0"><div></div><div>' + (phone() ? '' : '<button type="button" class="lnk" data-qe="full">🧮 Open the full estimate builder instead</button>') +
    (S.oldOpen && phone() ? '<button type="button" class="lnk" data-qe="other">📋 Paste their text, 🖼 a screenshot or 📎 a paper instead</button>' : '') +
    '<div class="note">Saves as an estimate on the job — the office sees it under 📐 Estimates and can open it in the full builder. Prices are only what you type or pick from our price list; a new material or labor price is kept in the price list for the next bid (bid items are not). 📤 Send puts the proposal on ✅ Approvals; nothing goes to the customer until it is approved.</div></div></div>';
  var fe = D.activeElement, fk = '', fs = null;   /* patch QETYPE: a redraw never takes the box away from under the fingers */
  if (fe && o.contains(fe) && /^(INPUT|TEXTAREA)$/.test(fe.tagName)) { Array.prototype.forEach.call(fe.attributes, function(x){ if (/^(id|data-qe[a-z-]*|data-k)$/.test(x.name)) fk += '[' + x.name + '="' + String(x.value).replace(/["\\]/g, '\\$&') + '"]'; }); try { fs = [fe.selectionStart, fe.selectionEnd]; } catch (e) {} }
  o.querySelector('.in').innerHTML = h;
  o.querySelector('.in').scrollTop = y;
  if (lk && !was) delete st.editing[lk];
  if (fk) try { var fn1 = o.querySelector(fe.tagName + fk); if (fn1) { fn1.focus({ preventScroll: true }); if (fs && fs[0] != null) fn1.setSelectionRange(fs[0], fs[1]); } } catch (e) {}
  if (S.edit) paintEditor();
  if (S.msg) status(S.msg[0], S.msg[1]);
}
var MSG = '<div class="st" data-qe-st data-qe-msg role="status" aria-live="polite"></div>';   /* a computer: at the top; a phone: right above the buttons */
function status(t, cls){ S.msg = [t, cls]; var b = D.querySelector('#gc-qe [data-qe-msg]'); if (!b) return; b.className = 'st on ' + (cls || ''); b.textContent = t; try { b.scrollIntoView({ block: 'nearest' }); } catch (e) {} }
function unstatus(){ S.msg = null; var b = D.querySelector('#gc-qe [data-qe-msg]'); if (b) { b.className = 'st'; b.textContent = ''; } }
function key(k){ var a = String(k || '').split(':').map(function(x){ return parseInt(x, 10); }); return a; }
/* patch ESTKEEP */ function touch(){ if (S.cur) { S.cur.dirty = true; S.cur.unrem = true; clearTimeout(S.qt); S.qt = later(quiet, 1500); } }
/* saves what is typed, without redrawing the form (the prices are kept for the price list when the person saves or leaves) */
function quiet(){
  var st = S.cur; if (!st || !st.dirty || st.busy) return; if (D.getElementById('gc-qe-pv')) return;   /* the paper saves its own */
  try { if (ready() || (!st.id && !st.typed)) { keepHere(st); return; }
    var e = build('draft'); put(e); st.id = e.id; st.dirty = false; keepHere(null); var b = D.querySelector('#gc-qe [data-qe-msg]'); if (b && !(S.msg && S.msg[1] === 'warn')) status0('Saved ✓'); } catch (x) { warn(x); }
}
function status0(t){ var b = D.querySelector('#gc-qe [data-qe-msg]'); S.msg = [t, 'ok']; if (b) { b.className = 'st on ok'; b.textContent = t; } }
/* not ready to be an estimate yet (no job or customer picked): kept on this device for the same person, and put back next time */
var KEEP = 'gc_qe_keep';
function keepHere(st){ try { if (!st) { localStorage.removeItem(KEEP); return; } if (!st.typed || st.id) return; var c = clone(st); c.busy = false; var v = JSON.stringify({ at: Date.now(), by: meName(), st: c }); if (v.length < 400000) localStorage.setItem(KEEP, v); } catch (e) {} }
function keptHere(pid, lid){ try { var k = JSON.parse(localStorage.getItem(KEEP) || 'null'); return k && k.st && k.by === meName() && Date.now() - k.at < 14 * 864e5 && s(k.st.pid) === s(pid) && (s(pid) || s(k.st.leadId) === s(lid)) /* LEADISJOB */ ? k.st : null; } catch (e) { return null; } }
W.addEventListener('pagehide', function(){ quiet(); }); D.addEventListener('visibilitychange', function(){ if (D.hidden) quiet(); });
function onInput(ev){
  var t = ev.target, st = S.cur; if (!st || !t || !t.getAttribute) return;
  if (t.tagName !== 'SELECT') st.typed = true;
  var a;
  if ((a = t.getAttribute('data-qe-b')) != null) { var k = key(a), l = st.sections[k[0]].lines[k[1]]; l.v = l.v || []; l.v[k[2]] = s(t.value); }
  else if ((a = t.getAttribute('data-qe-lt')) != null) { var k2 = key(a); st.sections[k2[0]].lines[k2[1]].t = t.value.replace(/\n+/g, ' '); suggest(a, t.value); }
  else if ((a = t.getAttribute('data-qe-i')) != null) { var k3 = key(t.getAttribute('data-k')), l3 = st.sections[k3[0]].lines[k3[1]]; l3.i = l3.i || { k: '', q: '', u: '', c: '' }; l3.i[a] = s(t.value); if (!s(l3.i.k) && s(l3.i.c) !== '') { l3.i.k = 'material'; var ks = D.querySelector('#gc-qe [data-qe-i="k"][data-k="' + t.getAttribute('data-k') + '"]'); if (ks) ks.value = 'material'; } sums(); }
  else if (t.getAttribute('data-qe-ed') === 'tn') { S.tplNew = t.value; return; }
  else if (t.getAttribute('data-qe-f') === 'margin') { st.margin = s(t.value); sums(); }
  else if (t.getAttribute('data-qe-f') === 'total') { st.total = s(t.value); sums(); }
  else if ((a = t.getAttribute('data-qe-price')) != null) { st.sections[+a].price = s(t.value); st.sections[+a].own = s(t.value) !== ''; sums(); }   /* patch ESTPAYFIX */
  else if ((a = t.getAttribute('data-qe-tr')) != null) { st.sections[+a].trade = t.value; var pb = t.closest('.sec') && t.closest('.sec').querySelector('.pr b'); if (pb) pb.textContent = (s(t.value) || 'Scope of work') + ' price'; autoScope(); }
  else if ((a = t.getAttribute('data-qe-o')) != null) { st.overview[a] = t.value; if (a === 'scope') st.overview._scEdited = true; }
  else if ((a = t.getAttribute('data-qe-f')) === 'exc') st.exc = t.value;
  else if (a === 'deposit') st.deposit = s(t.value);
  else if (a === 'ncname') { st.nc.name = t.value; if (!s(st.overview.to) || st.overview._toAuto) { st.overview.to = t.value; st.overview._toAuto = true; var x = D.getElementById('gc-qe-to'); if (x) x.value = t.value; } }
  else if (a === 'ncaddr') { st.nc.address = t.value; if (!s(st.overview.location) || st.overview._loAuto) { st.overview.location = t.value; st.overview._loAuto = true; var y = D.getElementById('gc-qe-lo'); if (y) y.value = t.value; } }
  else if (t.hasAttribute('data-qe-ed')) return;
  else return;
  touch(); if (S.msg && S.msg[1] === 'warn') unstatus();
}
function onChange(ev){
  var t = ev.target, st = S.cur; if (!st || !t || !t.getAttribute) return;
  var f = t.getAttribute('data-qe-f');
  if (f === 'skey') { var qp0 = qPlan(); st.schedKey = s(t.value) === 'custom' ? 'custom' : ''; st.sched = st.schedKey ? W._gcPayTerms.customRows(qp0) : null; touch(); paint(); return; }
  if (f === 'job') {
    var v = s(t.value); st.pid = ''; st.leadId = ''; st.nc.on = false;
    if (/^p:/.test(v)) { st.pid = v.slice(2); var p = proj(st.pid); if (p) { st.overview.project = s(p.name) || st.overview.project; st.overview.location = s(p.address || p.jobAddress) || st.overview.location; st.overview.to = s(p.client) || st.overview.to; } st.paper = paperFor(st.pid, { paper: (starter(st.starter) || {}).paper }); }
    else if (/^l:/.test(v)) { st.leadId = v.slice(2); var l = leadById(st.leadId); if (l) { st.overview.project = s(l.name || l.client) || st.overview.project; st.overview.location = s(l.address) || st.overview.location; st.overview.to = s(l.client || l.contact || l.name) || st.overview.to; } }
    else if (v === 'new') st.nc.on = true;
    touch(); unstatus(); paint(); if (st.nc.on) { var n = D.getElementById('gc-qe-ncn'); try { n.focus(); } catch (e) {} } return;
  }
  if (f === 'paper') { st.paper = s(t.value); touch(); return; }
  if (f === 'pay') { var P = payList().filter(function(x){ return x[0] === s(t.value); })[0]; st.pay = { key: s(t.value), days: P ? num(P[2]) : 0, final: st.pay && st.pay.final || '' }; touch(); return; }
  if (f === 'cterms') { var cd = Math.round(num(t.value)) || 30; st.pay = { key: 'net' + cd, days: cd, final: '', by: 'cust' }; saveCustTerms(st, cd); touch(); paint(); return; }   /* patch ESTPAYFIX: saved to the customer's record */
  if (f === 'final') { st.pay = Object.assign({}, st.pay || { key: 'net30', days: 30 }, { final: t.checked ? 'completion' : '' }); touch(); paint(); return; }   /* patch ESTPAYFIX: the schedule follows */
}
function onClick(ev){
  var o = D.getElementById('gc-qe'); if (!o) return;
  var t = ev.target && ev.target.closest ? ev.target.closest('[data-qe],[data-qe-st]') : null; if (!t || !o.contains(t)) return;
  if (t.tagName === 'INPUT') return;
  var st = S.cur, a = t.getAttribute('data-qe'), k = key(t.getAttribute('data-k'));
  if (ev.target && ev.target.tagName === 'INPUT') return;   /* a number blank inside a line: typing, not editing the wording */
  ev.preventDefault();
  if (t.hasAttribute('data-qe-st')) {
    var id = t.getAttribute('data-qe-st'), tp = starter(id); if (!tp) return;
    var typed = st.sections.some(function(x){ return s(x.price) || x.lines.some(function(l){ return itemOn(l) && s(l.i.q) || (l.v || []).some(function(v){ return s(v); }); }); });
    if (typed && S.pendingStarter !== id) { S.pendingStarter = id; status('Tap “' + tp.name + '” again to replace the lines and prices you typed.', 'warn'); return; }
    S.pendingStarter = null; st.starter = id; st.sections = tp.sections.map(secOf); st.editing = {}; fillPrices(st);
    st.overview._scEdited = false; st.overview.scope = trades(st.sections);
    if (tp.paper) st.paper = paperFor(st.pid, { paper: tp.paper });
    touch(); unstatus(); paint(); return;
  }
  if (a === 'x') {   /* patch QELINES: what was typed is kept — leaving saves it */
    if ((st.dirty || st.unrem) && S.leave !== st) { keepHere(st); if (ready()) { if (!st.sections.some(function(x){ return s(x.price) || x.lines.some(itemOn); }) && !st.id) { close(); return; } S.leave = st; status('Not saved yet: ' + ready() + ' Tap ' + (phone() ? '✕' : '← Back') + ' again to leave without saving.', 'warn'); return; } save('draft').then(function(e){ if (e) { close(); listAgain(); } else S.leave = st; }); return; }
    close(); listAgain(); return; }
  if (/^q(uotes?|open|use|off)$/.test(a)) { qqClick(a, t, k); return; }   /* patch QEQUOTE */
  if (a === 'item') { st.editing['i' + k[0] + ':' + k[1]] = true; st.sections[k[0]].lines[k[1]].i = { k: 'material', q: '', u: '', c: '' }; touch(); paint(); return; }
  if (a === 'hide') { var hl = st.sections[k[0]].lines[k[1]]; if (hl.h) delete hl.h; else hl.h = 1; touch(); paint(); return; }
  if (a === 'pick') { var pl = st.sections[k[0]].lines[k[1]], pr = arr(S.P).filter(function(x){ return x.r === t.getAttribute('data-r') && x.n === t.getAttribute('data-n'); })[0]; if (!pr) return;
    pl.t = pr.n; pl.i = { k: /^(labor|equipment|sub)$/.test(pr.k) ? pr.k : 'material', q: s(pl.i && pl.i.q), u: s(pr.u), c: String(pr.c), n: pr.n, r: pr.r }; delete st.editing[k[0] + ':' + k[1]]; autoPrice(st); touch(); paint(); var qi = o.querySelector('[data-qe-i="q"][data-k="' + k[0] + ':' + k[1] + '"]'); try { qi.focus(); } catch (e) {} return; }
  if (a === 'useline') { st.sections[k[0]].own = false; autoPrice(st); touch(); paint(); return; }
  if (a === 'full') { var gf = function(id){ var c1 = { pid: st.pid, lid: st.leadId }, L1 = leadById(st.leadId) || {}, o1 = st.overview || {}; close();   /* patch LEADFULL */ try { if (id) W._gcEST3.open(id, { full: true }); else W._gcEST3.newEst(c1.pid, { full: true, leadId: c1.lid, name: s(o1.project) || s(L1.name), client: s(o1.to) || s(L1.dueToCompany) || s(L1.client) || s(L1.contactName) || s(L1.contact), address: s(o1.location) || s(L1.address), phone: s(L1.phone), due: s(L1.bidDue).slice(0, 10) }); } catch (e) { warn(e); } }; if (st.dirty && !ready()) save('draft').then(function(e){ if (e) gf(e.id); }); else gf(st.id); return; }
  if (a === 'tpladd') { S.tplNew = s(st.overview.scope); paint(); var tn = D.getElementById('gc-qe-tn'); try { tn.focus(); } catch (e) {} return; }
  if (a === 'tplno') { S.tplNew = null; paint(); return; }
  if (a === 'tplsave') { var EA = W._gcEstAny; if (!EA || !EA.saveTpl) return; t.disabled = true; EA.saveTpl(S.tplNew).then(function(r){ if (S.cur !== st) return; if (r && r.ok) { S.tplNew = null; paint(); } else t.disabled = false; status(r && r.ok ? 'Template saved ✓ — it is under Template for everyone. Prices come from the price list each time it is used.' : s(r && r.why) || 'Not saved.', r && r.ok ? 'ok' : 'warn'); }); return; }
  if (a === 'edit') { st.editing[k[0] + ':' + k[1]] = true; paint(); var ta = o.querySelector('[data-qe-lt="' + k[0] + ':' + k[1] + '"]'); try { ta.focus(); } catch (e) {} return; }
  if (a === 'done') { var L = st.sections[k[0]].lines[k[1]]; delete st.editing[k[0] + ':' + k[1]]; if (!s(L.t)) { st.sections[k[0]].lines.splice(k[1], 1); } else { L.v = (L.v || []).slice(0, blanks(L.t)); } touch(); paint(); return; }
  if (a === 'up' || a === 'down') { var ls = st.sections[k[0]].lines, j = a === 'up' ? k[1] - 1 : k[1] + 1; if (j < 0 || j >= ls.length) return; var x = ls[k[1]]; ls[k[1]] = ls[j]; ls[j] = x; st.editing = {}; touch(); paint(); var b2 = o.querySelector('[data-qe="' + a + '"][data-k="' + k[0] + ':' + j + '"]'); try { (b2 && !b2.disabled ? b2 : o.querySelector('[data-qe-line="' + k[0] + ':' + j + '"]')).focus(); } catch (e) {} return; }
  if (a === 'del') { st.sections[k[0]].lines.splice(k[1], 1); st.editing = {}; autoPrice(st); touch(); paint(); return; }
  if (a === 'add') { var sl = st.sections[k[0]].lines; sl.push({ t: '', v: [] }); st.editing = {}; st.editing[k[0] + ':' + (sl.length - 1)] = true; touch(); paint(); var na = o.querySelector('[data-qe-lt="' + k[0] + ':' + (sl.length - 1) + '"]'); try { na.focus(); } catch (e) {} return; }
  if (a === 'addsec') { st.sections.push({ trade: 'Other work', price: '', lines: [{ t: '', v: [] }] }); autoScope(); st.editing = {}; st.editing[(st.sections.length - 1) + ':0'] = true; touch(); paint(); return; }
  if (a === 'delsec') { if (st.sections.length > 1) st.sections.splice(k[0], 1); autoScope(); st.editing = {}; touch(); paint(); return; }
  if (a === 'terms' || a === 'due') { var v9 = t.getAttribute('data-v');   /* patch PAYTERMS2 */
    if (a === 'terms' && v9 !== 'oncomp') { st.terms = 'draw'; st.pay = payStart(st.pid, st.paper); try { qCustPay(st); } catch (e) {} }
    else qOnComp(st, a === 'due' ? v9 : st.due);
    touch(); paint(); return; }
  if (a === 'save') { save('draft'); return; }
  if (a === 'pv') { preview(); return; }
  if (a === 'send') { send(); return; }
  if (a === 'other') { var c0 = { pid: st.pid, leadId: st.leadId }; close(); try { S.oldOpen(c0); } catch (e) { warn(e); } return; }   /* patch PHONEEST's sheet (FIELDPASTE's 📋 / 🖼, 📎 upload) stays one tap away */
  if (a === 'tpledit') { S.edit = S.edit ? null : { id: st.starter }; paintEditor(); return; }
  if (/^te-/.test(a)) { editorClick(a, t); return; }
}

/* no short scope typed: the first lines that print, not "Scope of work:" */
function shortScope(secs){ var a = []; secs.forEach(function(x){ x.lines.forEach(function(l){ if (!l.h && s(l.t)) a.push(lineText(l).replace(/\.$/, '')); }); }); var o = a.slice(0, 3).join(', '); return o.length > 110 ? s(a[0]).slice(0, 110) : o; }
/* ══ the estimate record (the builder's fields; the form in est.quick) ══ */
function msOf(p, addr){ try { return !!(W._gcProposalMs && W._gcProposalMs({ pid: s(p && p.id), address: s(addr || (p && (p.address || p.jobAddress))), msInLines: false }, 100).ms); } catch (e) { return false; } }
function msRate(){ try { return W._gcProposalMs({ msInLines: false, msTaxAdded: true }, 100).rate || 0.035; } catch (e) { return 0.035; } }
/* patch JOBTRAIL: today's date stays; the estimate says that the work is done already */
function doneScope(st, t){ t = s(t); return st.workDone && !/already done/i.test(t) ? 'Work already done' + (t ? ': ' + t : '') : t; }
function build(mode){
  var st = S.cur, p = proj(st.pid), lead = leadById(st.leadId), prev = st.id ? estById(st.id) : null, at = nowIso();
  var ov = st.overview, ms = msOf(p, ov.location), rate = msRate();
  var secs = st.sections.map(function(x){ return { trade: s(x.trade) || 'Scope of work', price: s(x.price), lines: x.lines.filter(function(l){ return s(l.t); }).map(function(l){ var o = { t: s(l.t), v: (l.v || []).slice(0, blanks(l.t)).map(s) }; if (l.x) o.x = clone(l.x); if (l.q && s(l.q.name)) o.q = qqKeep(l.q); /* QEQUOTE */ if (l.i && (s(l.i.k) || itemOn(l))) o.i = clone(l.i); if (l.h) o.h = 1; return o; }), own: !!x.own }; });   /* patch ESTANY: x = the staff-only price note */
  var lump = lumpOf(st), lines = []; secs.forEach(function(x, i){
    /* patch QELINES: a trade whose lines are all priced = its own lines (cost, quantity, type), at the margin that gives the trade's price */
    var its = x.lines.filter(itemOn), pr0 = priceOf(x), base = its.reduce(function(a, l){ return a + itemCost(l, ms); }, 0);
    if (its.length && its.every(itemOk) && pr0 != null && base > 0) {
      var m = Math.round(pr0 / base * 1e6) / 1e6, left = pr0;
      its.forEach(function(l, j){ var b = itemCost(l, ms), ch = j === its.length - 1 ? r2(left) : r2(b * m); left = r2(left - ch);
        lines.push({ id: 'QL' + i + '_' + j + '-' + Date.now().toString(36), desc: lineText(l), cat: x.trade, qty: num(l.i.q), unit: s(l.i.u) || 'EA', type: s(l.i.k), cost: num(l.i.c), mult: String(m), charge: ch, unitPrice: r2(ch / num(l.i.q)), quickSec: i }); });
      return;
    }
    lines.push((function(){
    var L = { id: 'QL' + i + '-' + Date.now().toString(36), desc: x.trade, cat: x.trade, qty: 1, unit: 'LS', type: 'sub', mult: '1', quickSec: i };
    var pr = priceOf(x);
    if (pr == null) { L.cost = 0; L.charge = 0; if (lump) L.incl = true; else L.unpriced = true; return L; }   /* incl: in the one price */
    L.unitPrice = pr; L.charge = pr; L.cost = ms ? Math.round(pr / (1 + rate) * 10000) / 10000 : pr;   /* the builder adds the MS 3.5% to a line's cost: the same price on the desk */
    return L; })());
  });
  if (lump) { var rest = r2(lump - lines.reduce(function(a, l){ return a + num(l.charge); }, 0)); if (Math.abs(rest) > 0.004) lines.push({ id: 'QLT-' + Date.now().toString(36), desc: 'Price for the whole job', cat: 'Whole job', qty: 1, unit: 'LS', type: 'sub', mult: '1', quickOne: true, unitPrice: rest, charge: rest, cost: ms ? Math.round(rest / (1 + rate) * 10000) / 10000 : rest }); }
  var total = r2(lines.reduce(function(a, l){ return a + (l.unpriced ? 0 : l.charge); }, 0));
  var scopeText = secs.map(function(x){ return x.trade + ':\n' + x.lines.filter(function(l){ return !l.h; }).map(function(l, i){ return (i + 1) + '. ' + lineText(l); }).join('\n'); }).join('\n\n');
  var pay = st.pay || { key: 'net30', days: 30, final: '' };
  var payTerms = { key: s(pay.key) || 'net30', days: num(pay.days), final: pay.final === 'completion' ? 'completion' : '', _fe: true, by: 'person', at: at, label: payLabel(pay.key, pay.days) };
  if (st.terms === 'oncomp') { payTerms.final = 'completion'; payTerms.mode = 'oncomp'; }   /* patch PAYTERMS2 */
  var pt = clone(prev && prev.propTerms) || { v: 1, cust: '', custBy: 'rules', _fe: {}, add: [], at: at, by: meName() };
  pt.add = arr(pt.add).filter(function(x){ return s(x.id) !== 'qe_dep'; });
  if (st.pt) { pt._fe = Object.assign({}, pt._fe, st.pt._fe); pt.add = pt.add.filter(function(x){ return !st.pt.add.some(function(y){ return y.id === x.id; }); }).concat(clone(st.pt.add)); }   /* notes / exclusions typed on the paper */
  var qp = W._gcPayTerms ? qPlan() : null;   /* patch PAYTERMS: the schedule prints the deposit itself */
  var dep = num(st.deposit); if (dep > 0 && !(qp && qp.rows)) pt.add.push({ id: 'qe_dep', sect: 'note', text: 'Deposit due at signing: $' + fmt(dep) + '.' });
  var name = s(ov.project) || s(p && p.name) || s(lead && (lead.name || lead.client)) || s(st.nc.name) || 'Estimate';
  var e = Object.assign({}, prev || {}, {
    id: st.id || ('EQK' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)),
    name: name, pid: p ? s(p.id) : '', leadId: s(lead && lead.id) || s(prev && prev.leadId),
    client: s(ov.to) || s(p && p.client) || s(lead && (lead.client || lead.contact || lead.name)) || s(st.nc.name), address: s(ov.location) || s(p && (p.address || p.jobAddress)) || s(lead && lead.address) || s(st.nc.address),
    clientPhone: s(p && (p.clientPhone || p.phone)) || s(lead && lead.phone), po: s(p && (p.autoPO || p.po)), jobType: s(p && (p.type || p.jobType)) || s(lead && lead.type),
    estimator: s(prev && prev.estimator) || meName(), by: s(prev && prev.by) || meName(), pm: s(p && p.pm) || s(prev && prev.pm) || meName(), pmEmail: s(p && p.pmEmail) || myEmail(),
    status: s(prev && prev.status) || 'Draft', date: s(prev && prev.date) || today(), created: s(prev && prev.created) || today(), createdAt: s(prev && prev.createdAt) || at, firstSavedAt: s(prev && prev.firstSavedAt) || at,
    savedAt: at, updatedAt: at, _isDraft: false,
    lines: lines, totalCharge: total, quoteTotal: total, scopeSummary: doneScope(st, s(ov.scope) || shortScope(secs)), scope: { text: scopeText, inc: '', exc: s(st.exc), notes: '' }, scopeText: scopeText,
    proposalTemplate: st.paper || 'std', payTerms: payTerms, propTerms: pt,
    drawPlan: st.terms === 'oncomp' ? { key: 'oncomp', _fe: true, by: 'person', at: at /* patch PAYTERMS2 */ } : qp && qp.rows ? { key: qp.key, rows: clone(qp.rows), _fe: !!st.sched, by: st.sched ? 'person' : 'default', auto: !st.sched, at: at } : (prev && prev.drawPlan) || null,   /* patch PAYTERMS */
    jobState: ms ? 'MS' : '', msInLines: ms, settings: Object.assign({}, prev && prev.settings, { jobState: ms ? 'MS' : '', msContractorTax: rate * 100 }),
    source: SRC, quickEst: true, estinHold: mode !== 'send', jobMult: 'mat', useOvr: false,
    quick: { v: 1, starter: st.starter, workDone: !!st.workDone, overview: { project: s(ov.project), location: s(ov.location), to: s(ov.to), scope: doneScope(st, ov.scope) }, sections: secs, total: s(st.total), exc: s(st.exc), deposit: s(st.deposit), margin: s(st.margin), pay: { key: payTerms.key, days: payTerms.days, final: payTerms.final }, nc: st.nc.on ? { on: true, name: s(st.nc.name), address: s(st.nc.address) } : null, review: st.review ? clone(st.review) : null /* patch ESTANY */, at: at, by: meName() }
  });
  if (mode === 'send') e.estinNow = true;
  if (!e.pid) delete e.pid;
  return e;
}
function put(est){
  var rep = function(list){ var a = Array.isArray(list) ? list.slice() : [], i = -1; for (var k = 0; k < a.length; k++) if (a[k] && s(a[k].id) === s(est.id)) { i = k; break; } if (i >= 0) a[i] = est; else a.unshift(est); return a; };
  var done = false; manual('estimate (quick)');
  try { if (typeof W._gcSetEstimates === 'function') { W._gcSetEstimates(function(prev){ return rep(prev); }); done = true; } } catch (e) { warn(e); }
  try { if (W._crm && Array.isArray(W._crm.estimates)) W._crm.estimates = rep(W._crm.estimates); } catch (e) {}
  if (!done) { try { Promise.resolve(W.idbGet ? W.idbGet('estimates') : null).then(function(v){ var a = rep(arr(v)); try { W.idbSet('estimates', a); } catch (e) {} try { if (W._gcApplySync) W._gcApplySync('estimates', a); } catch (e) {} try { if (W._supaUpsert) W._supaUpsert('estimates', a); } catch (e) {} }); } catch (e) { warn(e); } }
  S.saves++; return est;
}
/* the very save just made is in the list (an estimate that is being edited is there already: its id alone says nothing) */
function seen(e, ms){ var t0 = Date.now(), at = s(e.updatedAt); return new Promise(function(res){ (function go(){ var x = estById(e.id); if (x && (x === e || !at || s(x.updatedAt) >= at)) return res(true); if (Date.now() - t0 > (ms || 6000)) return res(false); later(go, 150); })(); }); }
function ready(forSend, forPv){
  var st = S.cur;
  if (!st.pid && !st.leadId && !(st.nc.on && s(st.nc.name))) return 'Pick the job or lead first (or ＋ New customer and type the name).';
  if (!st.sections.some(function(x){ return x.lines.some(function(l){ return s(l.t); }); })) return 'Add a scope line first.';
  if (forSend || forPv) { var qsw = qSchedWhy(); if (qsw) return qsw; }   /* patch ESTPAYFIX: 💾 Save always works */
  if (forSend && W._gcPayTerms && W._gcPayTerms.sendWhy) { var qp9 = qPlan(), sw9 = qp9.rows ? W._gcPayTerms.sendWhy(qp9.rows, qp9.total, qp9.kind) : ''; if (sw9) return 'Payment schedule: ' + sw9; }   /* patch ESTPAYFIX: Save works, Send waits */   /* patch PAYTERMS: never saved unless it adds up to 100% */
  if (forSend) {
    var one = lumpOf(st); if (one && r2(one - secsSum(st.sections)) < 0) return 'The one price is less than the trade prices added up. Fix one of them first.';
    var mi = one ? 0 : st.sections.reduce(function(a, x){ return a + (x.own ? 0 : secSum(st, x).miss); }, 0); if (mi) return mi + ' line' + (mi === 1 ? ' still needs' : 's still need') + ' a quantity or our price.';
    if (!one && st.sections.some(function(x){ return priceOf(x) == null; })) return 'Add a price first — each trade\'s price, or one price for the whole job.';
    if (st.nc.on && !s(st.nc.address)) return 'Type the job address first.';
  }
  return '';
}
function save(mode){
  var st = S.cur; if (!st || st.busy) return Promise.resolve(null);
  var why = ready(mode === 'send'); if (why) { status(why, 'warn'); return Promise.resolve(null); }
  Object.keys(st.editing).forEach(function(k){ var a = key(k), L = st.sections[a[0]] && st.sections[a[0]].lines[a[1]]; if (L && !s(L.t)) st.sections[a[0]].lines.splice(a[1], 1); });
  st.editing = {}; autoPrice(st);
  var e = build(mode); if (st.__lbLog && st.__lbLog.at) { e.lowBidLog = arr(e.lowBidLog).concat([st.__lbLog]).slice(-50); st.__lbLog = null; }   /* patch LOWBID */
  put(e); st.id = e.id; st.dirty = false; st.unrem = false; keepHere(null);
  try { var adr = s(((e.quick || {}).overview || {}).location), jb = adr && s(e.pid) && W._gcAut && W._gcAut.proj ? W._gcAut.proj(e.pid) : null; if (jb && !s(jb.address) && !s(jb.jobAddress)) W._gcAut.saveProject(e.pid, function(q){ if (s(q.address) || s(q.jobAddress)) return false; q.address = adr; }); } catch (x) { warn(x); }   /* patch LEADFULL: a job without an address takes the estimate's */
  return seen(e).then(function(ok){
    if (!ok) { status('Not saved — try 💾 Save again.', 'warn'); return null; }
    return remember(st).then(function(n){ if (S.cur !== st) return e; if (n) e.quick.sections = build(mode).quick.sections;
    var kp = n ? ' · ' + n + ' price' + (n === 1 ? '' : 's') + ' kept in the price list' : '';
    if (mode !== 'send') { paint(); status(navigator.onLine === false ? 'Saved ✓ on this phone — it goes to the office when you have signal.' : 'Saved ✓' + kp, 'ok'); }
    return e; });
  });
}
function send(){
  var st = S.cur; if (!st || st.busy) return;
  var why = ready(true); if (why) { status(why, 'warn'); return; }
  if (paused()) { save('draft').then(function(e){ if (e) status('Saved ✓ — Data-entry mode is on: nothing goes to customers right now, so it was not sent. Press 📤 Send again once sending is resumed.', 'warn'); }); return; }
  var EI = W._gcEstin; if (!EI || typeof EI.process !== 'function') { save('draft').then(function(e){ if (e) status('Saved ✓ — sending is not on this device yet; the office can send it from 📐 Estimates.', 'warn'); }); return; }
  if (W._gcLowBid && W._gcLowBid.gate && !st.__lbOk) { var _e0 = null; try { _e0 = build('draft'); } catch (_x) {} if (_e0) return W._gcLowBid.gate({ est: _e0, action: 'send' }, function(en){ st.__lbLog = en || null; st.__lbOk = true; try { send(); } finally { st.__lbOk = false; } }); }   /* patch LOWBID */
  st.busy = true; var b = D.querySelector('#gc-qe [data-qe="send"]'); if (b) { b.disabled = true; b.textContent = 'Saving and making the proposal…'; }
  var fin = function(t, cls){ st.busy = false; paint(); status(t, cls); };
  st.busy = false;
  save('send').then(function(e){
    if (!e) { fin(S.msg ? S.msg[0] : 'Not saved.', 'warn'); return; }
    st.busy = true;
    return Promise.resolve(EI.process(e)).then(function(r){
      r = r || {}; S.sends.push({ at: nowIso(), id: e.id, ok: !!r.ok, state: s(r.state), skip: s(r.skip), error: s(r.error) });
      if (r.ok) fin('Saved ✓ — sent for approval: the proposal is on the job and waits on ✅ Approvals. Nothing goes to the customer until it is approved.', 'ok');
      else if (r.skip === 'data-entry mode') fin('Saved ✓ — Data-entry mode is on: nothing was sent.', 'warn');
      else if (r.skip) fin('Saved ✓ — not sent yet (' + r.skip + '). The office can send it from 📐 Estimates.', 'warn');
      else fin('Saved ✓ — not sent: ' + (s(r.error) || 'no answer') + '. Try 📤 Send again.', 'warn');
    }, function(x){ fin('Saved ✓ — not sent: ' + s(x && x.message || x) + '. Try 📤 Send again.', 'warn'); });
  });
}

function listAgain(){ try { if (W._gcEST3 && W._gcEST3.repaintList) W._gcEST3.repaintList(); } catch (e) {} }

/* ══ the paper: the office's own proposal for this estimate ══ */
function html(e){
  var h = '';
  try { if (W._gcEstPdf && typeof W._gcEstPdf.proposalHtml === 'function') h = W._gcEstPdf.proposalHtml(e, s(e.proposalTemplate) || 'std'); } catch (x) { warn(x); }
  if (!h) { try { if (W._gcEstin && W._gcEstin.proposalHtml) h = W._gcEstin.proposalHtml(e, { tpl: s(e.proposalTemplate) || 'std' }); } catch (x) { warn(x); } }
  if (!h) { try { h = W._gcBuildGrayCoProposal(e); } catch (x) { warn(x); } }
  return String(h || '').replace(/<div class="gc-toolbar"[\s\S]*?<\/div>/, '').replace(/<script>\s*function gcSaveWord[\s\S]*?<\/script>/, '');
}
/* the office's GrayCo proposal (window._gcBuildGrayCoProposal) for a quick estimate: its trades as the numbered "Scope of Work and Pricing"
   (the paper's own markup), each trade's lines as its items, the typed price — an empty price is a blank line, never a number */
function inject(h, est){
  var Q = est.quick; if (!Q || !Array.isArray(Q.sections) || !Q.sections.length) return h;
  var blank = false;
  var li = Q.sections.map(function(x){
    var p = priceOf(x); if (p == null) blank = true;
    var items = arr(x.lines).filter(function(l){ return !l.h; }).map(lineText).filter(Boolean);
    return '<li class="trade"><div class="th"><span>' + esc(s(x.trade) || 'Scope of work') + (p == null ? '' : ' - $' + fmt(p)) + '</span></div>' + (items.length ? '<ul class="items">' + items.map(function(t){ return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' : '') + '</li>';
  }).join('');
  h = h.replace(/<ol class="scope">[\s\S]*?<\/ol>(?=\s*(<h2|<div class="total"))/, function(){ return '<ol class="scope" data-gc-qe="1">' + li + '</ol>'; });
  if (blank && !lumpOf(Q)) h = h.replace(/<div class="total" data-gc-totals="1">(?:<div class="trow[^"]*">[^<]*<\/div>)*<\/div>/, '<div class="total" data-gc-totals="1"><div class="trow">The total amount of this Proposal is: $__________</div></div>');
  return h;
}
function wrapPaper(){
  var f = W._gcBuildGrayCoProposal; if (typeof f !== 'function' || f.__gcQE) return;
  var g = function(est){ var h = f.apply(this, arguments); try { if (est && est.quick) h = inject(String(h || ''), est); } catch (e) { warn(e); } return h; };
  try { Object.keys(f).forEach(function(k){ g[k] = f[k]; }); } catch (e) {}
  g.__gcQE = true; W._gcBuildGrayCoProposal = g;
}
/* patch ONEPRICE: type on the proposal itself. Each piece of the paper that a person may change points at the piece of the estimate it came
   from; what is typed goes there, the estimate is saved, and the paper is drawn again (same place on the page). The legal words stay as they are. */
function pvTxt(el){ return String(el.textContent || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim(); }
function pvPt(){ var st = S.cur; if (!st.pt) st.pt = { _fe: {}, add: [] }; return st.pt; }
function pvWire(o, fr){
  var d = fr.contentDocument, st = S.cur; if (!d || !d.body || !st) return;
  var css = d.createElement('style'); css.id = 'gc-pv-css';
  css.textContent = '@media screen{[data-pv-e]{border-radius:3px;cursor:text;outline:1px dashed transparent;outline-offset:2px;min-width:14px}[data-pv-e]:hover{outline-color:#b45309;background:#fffbeb}[data-pv-e]:focus{outline:2px solid #b45309;background:#fff}span[data-pv-e]:empty{display:inline-block}span[data-pv-e]:empty::before{content:attr(data-pv-ph);color:#9ca3af;font-weight:400}}';
  d.head.appendChild(css);
  var mk = function(el, set, o2){
    if (!el) return; el.setAttribute('data-pv-e', ''); el.setAttribute('contenteditable', 'plaintext-only'); if (el.contentEditable !== 'plaintext-only') el.setAttribute('contenteditable', 'true'); el.spellcheck = true;
    var was = pvTxt(el); el.__set = function(){ var v = pvTxt(el); if (v === was) return false; was = v; set(v, el); st.dirty = true; st.unrem = true; st.typed = true; o.__pvDirty = true; return true; }; el.__add = o2 && o2.add; if (o2 && o2.ph) el.setAttribute('data-pv-ph', o2.ph);
  };
  var wrapText = function(node, ph){ var sp = d.createElement('span'); if (node && node.nodeType === 3) { sp.textContent = node.nodeValue.trim(); node.parentNode.insertBefore(d.createTextNode(' '), node); node.parentNode.replaceChild(sp, node); return sp; } return null; };
  /* the project */
  Array.prototype.forEach.call(d.querySelectorAll('.proj > div > b'), function(b){ var k = { 'project:': 'project', 'location:': 'location', 'submitted to:': 'to', 'scope:': 'scope' }[low(pvTxt(b))]; if (!k) return;
    mk(wrapText(b.nextSibling), function(v){ st.overview[k] = v; if (k === 'scope') st.overview._scEdited = true; if (k === 'to') st.overview._toAuto = false; if (k === 'location') st.overview._loAuto = false; }); });
  /* the trades, their lines and prices */
  var secs = st.sections;
  Array.prototype.forEach.call(d.querySelectorAll('ol.scope[data-gc-qe] > li.trade'), function(li, i){
    var sec = secs[i], th = li.querySelector('.th > span'); if (!sec || !th) return;
    var p = priceOf(sec); th.textContent = ''; var a = d.createElement('span'), b = d.createElement('span'), dash = d.createElement('span'); a.textContent = s(sec.trade) || 'Scope of work'; dash.textContent = p == null ? ' ' : ' - '; b.textContent = p == null ? '' : '$' + fmt(p); th.appendChild(a); th.appendChild(dash); th.appendChild(b);
    mk(a, function(v){ sec.trade = v || 'Scope of work'; autoScope(); }); mk(b, function(v){ sec.price = v.replace(/[$\s]/g, ''); sec.own = sec.price !== ''; }, { ph: '+ price' });
    var vis = sec.lines.filter(function(l){ return s(l.t) && !l.h && lineText(l); });
    var lineOf = function(el, l){ mk(el, function(v){ if (!v) { var x = sec.lines.indexOf(l); if (x >= 0) sec.lines.splice(x, 1); return; } l.t = v.replace(/_{2,}/g, BL); l.v = []; }, { add: function(after){ var nl = { t: '', v: [] }; sec.lines.splice(sec.lines.indexOf(l) + 1, 0, nl); var ne = d.createElement('li'); after.parentNode.insertBefore(ne, after.nextSibling); lineOf(ne, nl); return ne; } }); };
    Array.prototype.forEach.call(li.querySelectorAll('ul.items > li'), function(el, j){ if (vis[j]) lineOf(el, vis[j]); });
  });
  /* the total: typed here unless it is the trades' own prices added up */
  var tr = d.querySelector('.total[data-gc-totals] .trow'), m = tr && /^(.*?Proposal is:)\s*(.*)$/.exec(pvTxt(tr));
  if (m && !(secs.length && secs.every(function(x){ return priceOf(x) != null; }))) { tr.textContent = m[1] + ' '; var ts = d.createElement('span'); ts.textContent = lumpOf(st) ? m[2] : ''; tr.appendChild(ts); mk(ts, function(v){ st.total = v.replace(/[$\s]/g, ''); }, { ph: '$ type the total' }); }
  /* notes and exclusions */
  var e = S.pvEst || {}, adds = arr(e.propTerms && e.propTerms.add);
  var ptItem = function(el, id, sect){ mk(el, function(v){ var P = pvPt(), own = adds.concat(P.add).filter(function(x){ return s(x.id) === id; }).pop();
      if (!v) { P._fe[id] = false; return; }
      if (own) { P.add = P.add.filter(function(x){ return s(x.id) !== id; }).concat([Object.assign({}, own, { text: v.slice(0, 600) })]); P._fe[id] = true; }
      else { if (id) P._fe[id] = false; id = 'pv_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); P.add.push({ id: id, sect: sect, text: v.slice(0, 600), by: meName(), at: nowIso() }); P._fe[id] = true; } },
    { add: function(after){ var ne = d.createElement('li'); after.parentNode.insertBefore(ne, after.nextSibling); ptItem(ne, '', sect); return ne; } }); };
  var exL = s(st.exc).split('\n').map(s).filter(Boolean).map(function(t){ return { t: t }; }), exSave = function(){ st.exc = exL.map(function(x){ return s(x.t); }).filter(Boolean).join('\n'); };
  var exItem = function(el, x){ mk(el, function(v){ x.t = v; exSave(); }, { add: function(after){ var nx = { t: '' }; exL.splice(exL.indexOf(x) + 1, 0, nx); var ne = d.createElement('li'); after.parentNode.insertBefore(ne, after.nextSibling); exItem(ne, nx); return ne; } }); };
  Array.prototype.forEach.call(d.querySelectorAll('ul[data-gc-pt-excl], ul[data-gc-pt-notes]'), function(ul){ var ex = ul.hasAttribute('data-gc-pt-excl'), own = Array.prototype.filter.call(ul.children, function(x){ return !x.hasAttribute('data-pt-item'); });
    if (ex && own.length === exL.length) own.forEach(function(el, i){ exItem(el, exL[i]); });
    Array.prototype.forEach.call(ul.querySelectorAll('li[data-pt-item]'), function(el){ ptItem(el, s(el.getAttribute('data-pt-item')), ex ? 'excl' : 'note'); }); });
  var isE = function(t){ return t && t.closest ? t.closest('[data-pv-e]') : null; };
  d.addEventListener('keydown', function(ev){ var t = isE(ev.target); if (!t || ev.key !== 'Enter' || ev.isComposing) return; ev.preventDefault(); if (t.__add && pvTxt(t)) { t.__set(); var ne = t.__add(t); ne.focus(); } else t.blur(); });
  d.addEventListener('paste', function(ev){ var t = isE(ev.target); if (!t || t.contentEditable === 'plaintext-only') return; ev.preventDefault(); d.execCommand('insertText', false, s(ev.clipboardData && ev.clipboardData.getData('text/plain')).replace(/\s+/g, ' ')); });
  d.addEventListener('input', function(ev){ if (isE(ev.target)) o.__pvDirty = true; });
  d.addEventListener('focusout', function(ev){ var t = isE(ev.target); if (!t) return; t.__set(); later(function(){ if (!o.__pvDirty || o.__pvBusy) return; if (d.hasFocus() && isE(d.activeElement)) return; pvRedraw(o, fr); }, 60); });
}
/* everything typed → the estimate → saved → the paper again */
function pvRedraw(o, fr){
  var d = fr.contentDocument, st = S.cur; if (!st) return Promise.resolve(); if (o.__pvBusy) return o.__pvBusy;
  Array.prototype.forEach.call(d.querySelectorAll('[data-pv-e]'), function(el){ if (el.__set) el.__set(); });
  o.__pvDirty = false; autoPrice(st); var y = fr.contentWindow.scrollY, msg = o.querySelector('[data-pv-msg]'), why = ready(), e = build('draft'), h = html(e);
  if (!why) { put(e); st.id = e.id; st.dirty = false; }
  if (msg) msg.textContent = why ? 'Not saved yet: ' + why : 'Saved ✓';
  S.lastHtml = h; S.pvEst = e;
  o.__pvBusy = new Promise(function(res){ fr.onload = function(){ try { fr.contentWindow.scrollTo(0, y); pvWire(o, fr); } catch (x) { warn(x); } o.__pvBusy = null; res(); }; fr.srcdoc = h; });
  return o.__pvBusy;
}
function preview(){
  var st = S.cur; if (!st) return;
  var why = ready(false, true); if (why) { status(why, 'warn'); return; }
  wrapPaper(); if ((st.dirty || st.unrem) && !ready()) save('draft');   /* patch QELINES: making the proposal saves the estimate */
  autoPrice(st); var e = build('draft'), h = html(e);
  if (!h) { status('The proposal could not be made on this device.', 'warn'); return; }
  var old = D.getElementById('gc-qe-pv'); if (old) old.remove();
  var o = D.createElement('div'); o.id = 'gc-qe-pv'; o.setAttribute('data-gc-keep', '1'); o.setAttribute('data-gc-pu-own', '1'); o.setAttribute('data-gcnav-ignore', '1'); o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', 'Proposal preview');
  o.innerHTML = '<div class="bar"><button type="button" data-pv="x">← Back to the estimate</button><button type="button" data-pv="print">🖨 Print / Save as PDF</button><button type="button" data-pv="word">⬇ Word (.doc)</button><span class="pvh" data-pv-msg role="status">Click any words or prices to change them. It saves by itself.</span></div><iframe title="Proposal" data-pv-frame></iframe>';
  D.body.appendChild(o);
  var fr = o.querySelector('iframe'); fr.onload = function(){ try { pvWire(o, fr); } catch (x) { warn(x); } }; fr.srcdoc = h; S.lastHtml = h; S.pvEst = e;
  o.addEventListener('click', function(ev){
    var b = ev.target && ev.target.closest ? ev.target.closest('[data-pv]') : null; if (!b) return; ev.preventDefault();
    var a = b.getAttribute('data-pv');
    if (o.__pvBusy || o.__pvDirty) { (o.__pvBusy || pvRedraw(o, fr)).then(function(){ b.click(); }); return; }   /* what was typed on the paper first */
    h = S.lastHtml || h;
    if (a === 'x') { o.remove(); if (S.cur) paint(); return; }
    if (a === 'print') { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (x) { warn(x); } return; }
    if (a === 'word') {
      try {
        var fn = 'GrayCo Proposal - ' + (s(e.name).replace(/[^a-zA-Z0-9 ]/g, '') || 'Estimate') + '.doc'; if (W._gcWordFile) { W._gcWordFile(h, fn).catch(warn); return; }
        var blob = new Blob(['\ufeff', h], { type: 'application/msword' }), url = URL.createObjectURL(blob), x = D.createElement('a');
        x.href = url; x.download = 'GrayCo Proposal - ' + (s(e.name).replace(/[^a-zA-Z0-9 ]/g, '') || 'Estimate') + '.doc'; D.body.appendChild(x); x.click();
        later(function(){ try { URL.revokeObjectURL(url); x.remove(); } catch (y) {} }, 800);
      } catch (y) { warn(y); }
    }
  });
}

/* ══ owners / admins: the starters ══ */
function paintEditor(){
  var box = D.querySelector('#gc-qe [data-qe-tpled]'); if (!box) return;
  if (!S.edit || !canEditTpl()) { box.innerHTML = ''; return; }
  var E = S.edit;
  if (!E.draft) { var t = starter(E.id); if (!t || /^tt-/.test(t.id)) t = null; E.draft = t ? { id: t.id, name: t.name, paper: t.paper || '', sections: t.sections.map(function(x){ return { trade: x.trade, text: arr(x.lines.map(function(l){ return { t: typeof l === 'string' ? l : s(l.t) }; })).map(function(l){ return l.t; }).join('\n') }; }), custom: !t.builtin } : { id: '', name: '', paper: '', sections: [{ trade: '', text: '' }], custom: true }; }
  var d = E.draft;
  box.innerHTML = '<div style="border:1px solid #fde68a;background:#fffbeb;border-radius:12px;padding:10px 12px;margin-top:8px">' +
    '<div class="h">✏ ' + (d.id ? 'Edit “' + esc(d.name) + '”' : 'New template') + '</div>' +
    '<label for="gc-qe-ten">Template name</label><input id="gc-qe-ten" data-qe-ed="name" value="' + esc(d.name) + '">' +
    d.sections.map(function(x, i){ return '<label for="gc-qe-tet' + i + '">Trade ' + (i + 1) + '</label><input id="gc-qe-tet' + i + '" data-qe-ed="trade" data-i="' + i + '" value="' + esc(x.trade) + '" placeholder="e.g. Roofing">' +
      '<label for="gc-qe-tel' + i + '">Lines — one per line, __ = a number the PM types</label><textarea id="gc-qe-tel' + i + '" data-qe-ed="lines" data-i="' + i + '" rows="5">' + esc(x.text) + '</textarea>'; }).join('') +
    '<button type="button" class="add" data-qe="te-addsec" style="margin-top:8px">＋ Add a trade</button>' +
    '<div class="acts"><button type="button" class="b save" data-qe="te-save">Save template</button><button type="button" class="b" data-qe="te-new">＋ New template</button>' +
    (d.id && d.custom ? '<button type="button" class="b wide" data-qe="te-remove">Remove this template</button>' : '') + '<button type="button" class="b wide" data-qe="te-cancel">Close the editor</button></div>' +
    '<div class="m" data-qe-tem></div></div>';
  box.oninput = function(ev){ var t = ev.target, f = t && t.getAttribute && t.getAttribute('data-qe-ed'); if (!f) return; var i = +t.getAttribute('data-i'); if (f === 'name') d.name = t.value; else if (f === 'trade') d.sections[i].trade = t.value; else if (f === 'lines') d.sections[i].text = t.value; };
}
function editorClick(a){
  var E = S.edit; if (!E || !canEditTpl()) return; var d = E.draft, m = function(t){ var x = D.querySelector('#gc-qe [data-qe-tem]'); if (x) x.textContent = t; };
  if (a === 'te-cancel') { S.edit = null; paintEditor(); return; }
  if (a === 'te-new') { S.edit = { id: '' }; paintEditor(); return; }
  if (a === 'te-addsec') { d.sections.push({ trade: '', text: '' }); paintEditor(); return; }
  if (a === 'te-save' || a === 'te-remove') {
    var rec;
    if (a === 'te-save') {
      var was = starter(d.id), old = {}; arr(was && was.sections).forEach(function(x){ (x.lines || []).forEach(function(l){ if (l && s(l.k)) old[s(l.t)] = l; }); });   /* patch QELINES: a line keeps its type / unit */
      var secs = d.sections.map(function(x){ return { trade: s(x.trade) || 'Scope of work', lines: String(x.text || '').split(/\n+/).map(s).filter(Boolean).map(function(y){ return old[y] || y; }) }; }).filter(function(x){ return x.lines.length; });
      if (!s(d.name)) { m('Give the template a name.'); return; }
      if (!secs.length) { m('Type at least one line.'); return; }
      rec = { id: d.id || ('qt-' + Date.now().toString(36)), name: s(d.name), sections: secs, paper: d.paper || '', at: nowIso(), by: meName() };
    } else rec = { id: d.id, name: s(d.name), sections: [], hidden: true, at: nowIso(), by: meName() };
    var cur = (S.saved && Array.isArray(S.saved.list) ? S.saved.list : savedList()).filter(function(x){ return s(x.id) !== rec.id; }).concat([rec]);
    var v = { list: cur, at: nowIso(), by: meName() };
    S.saved = v; lsSet(v);
    m('Saving…');
    kvWrite(KEY, v).then(function(ok){
      if (a === 'te-remove') { S.edit = null; if (S.cur && S.cur.starter === rec.id) S.cur.starter = 'q-blank'; paint(); status(ok ? 'Template removed ✓' : 'Removed here — the office copy did not answer; it is kept on this device.', ok ? 'ok' : 'warn'); return; }
      S.edit = { id: rec.id }; paint(); var x = D.querySelector('#gc-qe [data-qe-tem]'); if (x) x.textContent = ok ? 'Template saved ✓' : 'Saved on this device — the office copy did not answer; try Save template again.';
    });
  }
}

/* patch ESTANY: one template saved from a draft (⭐ Save as a template) — the same list, device copy and office copy as ✏ Edit templates */
function saveStarter(rec){
  if (!canEst() || !rec || !s(rec.id) || !s(rec.name)) return Promise.resolve(false);   /* patch QELINES: everyone who estimates can save a new one; changing one stays with owners / admins */
  return kvRead(KEY).then(function(v0){ if (v0 && Array.isArray(v0.list)) S.saved = v0; return saveStarter2(rec); });
}
function saveStarter2(rec){
  var cur = (S.saved && Array.isArray(S.saved.list) ? S.saved.list : savedList()).filter(function(x){ return s(x.id) !== s(rec.id); }).concat([rec]);
  var v = { list: cur, at: nowIso(), by: meName() }; S.saved = v; lsSet(v);
  return kvWrite(KEY, v);
}

/* ══ the doors ══ */
/* patch PHONEEST's simple sheet is asked first by every phone 📐 Estimate door (Field estPicker, FIELDDOCS, PMFIELD, a lead) — on a phone it
   is this form now, for every estimating role */
(function hook(){
  var PE = W._gcPhoneEst;
  if (PE && !PE.__gcQE) {
    var w0 = PE.want, o0 = PE.open; S.oldOpen = function(ctx){ return o0.call(PE, ctx); };
    PE.want = function(){ return want() || (typeof w0 === 'function' ? w0.apply(this, arguments) : false); };
    PE.open = function(ctx){ if (want()) return open(ctx); return o0.apply(this, arguments); };
    PE.__gcQE = true;
  }
  /* the full builder's "new" on a phone (FIELDDOCS' fallback and any other caller of _gcEST3.newEst) → this form */
  var E3 = W._gcEST3;
  if (E3 && typeof E3.newEst === 'function' && !E3.newEst.__gcQE) {
    var n0 = E3.newEst; E3.newEst = function(pid, ctx){ if ((want() || desk()) && !(ctx && (ctx.full || ctx.leadId))) { open({ pid: pid }); return; } return n0.apply(this, arguments); }; E3.newEst.__gcQE = true;
  }
  wrapPaper();
  if (!(PE && PE.__gcQE) || !(E3 && E3.newEst && E3.newEst.__gcQE)) { if (!hook.n) hook.n = 0; if (++hook.n < 40) later(hook, 500); }
})();

W._gcQuickEst = { want: want, desk: desk, fits: fits, find: find, known: known, loadPrices: loadPrices, prices: function(){ return S.P; }, open: open, close: close, build: function(){ return S.cur ? build('draft') : null; },
  cur: function(){ return S.cur; }, repaint: function(){ paint(); if (S.cur && S.cur.dirty) { S.cur.typed = true; touch(); } }, status: status, canEditTpl: canEditTpl, canSaveTpl: canEst, paperFor: paperFor, saveStarter: saveStarter,   /* patch ESTANY */ starters: starters, html: html, inject: inject, totals: qqTotals, lump: function(){ return S.cur ? lumpOf(S.cur) : 0; }, total: function(){ return S.cur ? qTotal(S.cur) : 0; },
  state: function(){ return { want: want(), phone: phone(), role: role(), open: !!D.getElementById('gc-qe'), cur: S.cur && { id: S.cur.id, pid: S.cur.pid, leadId: S.cur.leadId, starter: S.cur.starter, paper: S.cur.paper, sections: clone(S.cur.sections), pay: S.cur.pay ? clone(S.cur.pay) : null, sched: !!S.cur.sched },   /* patch ESTPAYFIX */ saves: S.saves, kept: S.kept, sends: S.sends.slice(-10), msg: S.msg && S.msg[0] }; } };
try { console.log('[GC] 📐 Quick estimate: job → template → lines → prices → Save (patch QUICKEST) — _gcQuickEst.state()'); } catch (e) {}
})();
