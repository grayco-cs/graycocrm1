<script id="gc-patch-pbest">
/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════
   patch PBEST (owner 11/29): "The CRM Estimate Builder and PlanBuilder should work hand in hand. If I enter plans into
   PlanBuilder to create an estimate, it automatically creates the estimate in the Estimate Builder with the same line
   items; all the prices need to work together."  + "Price changes need approval."

   ONE PRICE BOOK — the Estimate Builder's Rate Book / Products. PlanBuilder (planbuilder/js/crm.js, crmui.js, ebsync.js)
   links its products and Studio rates to it and reads it from this page (window._gcPBEST.priceData()). A price a PERSON
   types on a linked product in PlanBuilder is written here (setPrice: the Rate Book row, or the product's price edit),
   and an Estimate Builder edit shows in PlanBuilder (event 'prices').

   PLANS IN THE CLOUD — gc_kv "gc_pb_plans": [{ id, name, pid (the job / lead), jobName, kind, updatedAt, savedAt, by,
   pictures, data (the PlanBuilder project without its pictures), est: { lines, mult, tax, total, … } }].
   A plan record is written only over an older one: the newest copy (this computer's and the cloud's, read first) wins,
   and a stale PlanBuilder copy gets the newer one back ("stale"). PlanBuilder keeps its own copy in its browser.

   THE ESTIMATE — one Estimate Builder estimate per plan, id "est_pb_<plan id>", on the plan's job (pid), named
   "From PlanBuilder: <plan name>", source 'planbuilder', fromPlan: <plan id>. Every PlanBuilder line is a material line
   and (when it has labor) a labor line; a price-list line is its material part + a sub line; a Studio installed rate
   is a sub line. Each line carries pb: { planId, key, part, room, unit, waste, code, trade }; its margin is
   1 + overhead % + profit %, so the Estimate Builder total (material × (1 + tax) + labor + sub, × margin) is
   PlanBuilder's total for the same tax / overhead / profit.
   When the plan changes the estimate follows — EXCEPT: a field a person changed in the Estimate Builder (line.pbEdited
   [field] = { at, by }; also found by comparing with what PlanBuilder last wrote, est.pbWritten) is kept; a line a
   person deleted there stays deleted (est.pbDeleted); a line whose item left the plan is moved to est.pbArchived
   (archived, never purged). A Submitted / Won / signed estimate is not changed. 📐 Open plan on the estimate.

   💲 PRICE CHANGES — gc_kv "gc_price_changes": batches { type:'batch', id, kind, createdAt, notifyAt, adminTodoAt,
   officeTodoAt, … } and proposals { type:'change', id, batchId, kind:'online'|'receipt', name, unit, target:{key} |
   {newRate}, oldCost, newCost, source, status:'pending'|'approved'|'rejected'|'superseded', decided:{by, at, old, new,
   edited} }. Nothing changes a price until a person approves it; every decision stays in the list (never purged).
   The monthly online prices (planbuilder/data/online-prices.json) become one batch the first time someone opens the
   CRM after the file changes. Admins get a To-Do (gc_office_tasks) and a notice (window._gcNotify) when the batch
   arrives — a batch landing on a weekend waits for Monday 8 AM, and the 48-hour clock starts then. After 48 hours
   without a decision the office role and the estimator role get the same To-Do (admins keep theirs) and from then on
   they may approve too; before that approving is admin-only. Estimators (and the office) can always VIEW the list and
   the price history. Labor is never changed. Checked when the CRM opens and comes back into view (no timer).
   Receipts: "🧾 Post a receipt" reads it with the CRM's receipt reader (window._gcAUTAI.readReceipt), matches each
   line to a Rate Book item (or a new item), and its unit price becomes a proposal ("Receipt · vendor · date").
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
(function(){
'use strict';
if (window.__GC_PBEST__) return; window.__GC_PBEST__ = true;
var W = window, D = document;
var later = function(f, ms){ return (W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout).call(W, f, ms || 0); };
var K_PLANS = 'gc_pb_plans', K_CHG = 'gc_price_changes', K_OT = 'gc_office_tasks', OUTBOX = 'gc_pbest_outbox_v1';
var FIELDS = ['desc', 'cost', 'qty', 'cat', 'type', 'mult'];
var LOCKED = /submitted|won|lost|sent|signed|accepted|approved|awarded/i;

function s(v){ return (v == null ? '' : String(v)).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function num(v){ var n = parseFloat(String(v == null ? '' : v).replace(/[^0-9.\-]/g, '')); return isFinite(n) ? n : 0; }
function jp(v, d){ if (v == null) return d; if (typeof v !== 'string') return v; try { var x = JSON.parse(v); return x == null ? d : x; } catch (e) { return d; } }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(v){ return '$' + (+v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function r4(v){ return Math.round((+v || 0) * 10000) / 10000; }
function warn(e){ try { console.warn('[GC PBEST]', e && e.message || e); } catch (x) {} }
function stamp(r){ var a = s(r && (r.updatedAt || r.updated_at)), b = s(r && r.savedAt); return a > b ? a : b; }
function hash(t){ var h = 5381; t = String(t); for (var i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
function norm(v){ return low(v).replace(/[^a-z0-9"'./-]+/g, ' ').trim(); }
function rbKey(r){ return 'rb:' + norm(r.desc) + '|' + norm(r.unit); }
var PB = W._gcPBEST = W._gcPBEST || {};
PB.now = function(){ return PB._clock != null ? +PB._clock : Date.now(); };
function nowIso(){ return new Date().toISOString(); }

/* ── who (roles only, never names) ── */
function users(){ try { return arr(W._crm && W._crm.users); } catch (e) { return []; } }
function authEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function meUser(){ var e = authEmail(); if (!e) return null; return users().filter(function(u){ return low(u.email) === e; })[0] || null; }
function meName(){ var u = meUser(); return s(u && u.name) || authEmail() || 'GrayCo'; }
function activeU(u){ return !!u && u.active !== false && !u.departed && !/disabled|inactive|terminated/i.test(s(u.status)); }
function isAdminU(u){ return activeU(u) && (/^admin$/i.test(s(u.role)) || low(u.payType) === 'owner'); }
function isOfficeU(u){ return activeU(u) && (/office/i.test(s(u.role)) || /^office@/.test(low(u.email))); }
function isEstU(u){ return activeU(u) && /estimat/i.test(s(u.role) + ' ' + s(u.profile)); }
function vas(){ try { return !!(W._gcVAS && W._gcVAS.active && W._gcVAS.active()); } catch (e) { return false; } }
function meAdmin(){ if (vas()) return false; try { if (W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return true; } catch (e) {} return isAdminU(meUser()); }
function meOffice(){ if (vas()) return false; try { if (W._gcIsOfficeFull && W._gcIsOfficeFull()) return true; } catch (e) {} return isOfficeU(meUser()); }
function meEst(){ return !vas() && isEstU(meUser()); }
PB.canView = function(){ return meAdmin() || meOffice() || meEst(); };
PB.role = function(){ return meAdmin() ? 'admin' : meOffice() ? 'office' : meEst() ? 'estimator' : ''; };
function emails(L){ var o = []; L.forEach(function(u){ var e = low(u && u.email); if (e && o.indexOf(e) < 0) o.push(e); }); return o; }

/* ── listeners (PlanBuilder in the 📐 tab, or a window this page opened) ── */
var LS = { prices: [], estimate: [] };
PB.on = function(ev, f){ if (LS[ev] && typeof f === 'function') LS[ev].push(f); };
function emit(ev, d){ (LS[ev] || []).slice().forEach(function(f){ try { f(d); } catch (e) { /* a closed PlanBuilder */ } }); try { W.dispatchEvent(new CustomEvent('gc:pbest-' + ev, { detail: d })); } catch (e) {} }

/* ── the Estimate Builder's data (its live copy when it is open, else what it saved) ── */
function ebReady(){ try { return !!(W.gcEstBuilder && W.gcEstBuilder._inited) && typeof rates !== 'undefined' && Array.isArray(rates) && rates.length > 0 && typeof estimates !== 'undefined'; } catch (e) { return false; } }
function stGet(k){ try { return Promise.resolve(W.storage && W.storage.get ? W.storage.get(k, true) : null).then(function(r){ return r && r.value != null ? jp(r.value, null) : null; }, function(){ return null; }); } catch (e) { return Promise.resolve(null); } }
function stSet(k, v){ try { return Promise.resolve(W.storage.set(k, JSON.stringify(v), true)); } catch (e) { return Promise.resolve(null); } }
function ebRates(){ if (ebReady()) return Promise.resolve(rates); return stGet('gc_rates_v3').then(function(v){ v = arr(v); if (!v.length) { try { v = arr(JSON.parse(localStorage.getItem('__est__gc_rates_v3') || localStorage.getItem('gc_rates_v3') || '[]')); } catch (e) {} } return v; }); }
function ebSettings(){
  var d = { tax: 9.75, marginPct: 30, jobState: 'TN', msContractorTax: 3.5, mhCost: 44.44, mhCharge: 75 };
  if (ebReady()) { try { return Promise.resolve(Object.assign(d, settings)); } catch (e) {} }
  return stGet('gc_settings_v1').then(function(v){ return Object.assign(d, v && typeof v === 'object' ? v : {}); });
}
function ebList(){ if (ebReady()) return Promise.resolve(estimates); return stGet('gc_ests_v2').then(function(v){ return arr(v); }); }
function idbGet(k){ try { return Promise.resolve(typeof W.idbGet === 'function' ? W.idbGet(k) : null).catch(function(){ return null; }); } catch (e) { return Promise.resolve(null); } }
function idbSet(k, v){ try { if (typeof W.idbSet === 'function') return Promise.resolve(W.idbSet(k, v)).catch(function(){}); } catch (e) {} return Promise.resolve(); }
function cloudGet(k){ try { return typeof W._gcCloudGet === 'function' ? Promise.resolve(W._gcCloudGet(k)).catch(function(){ return null; }) : Promise.resolve(null); } catch (e) { return Promise.resolve(null); } }
function push(k, list){ try { if (typeof W._gcApplySync === 'function') W._gcApplySync(k, list); } catch (e) {} try { if (typeof W._supaUpsert === 'function') W._supaUpsert(k, list); } catch (e) {} }
/* a list of records: this computer's copy merged with the cloud's, the newer stamp of each record winning */
function newestList(k){
  return Promise.all([idbGet(k), cloudGet(k)]).then(function(r){
    var by = {}, order = [];
    [arr(r[0]), arr(r[1])].forEach(function(L){ L.forEach(function(x){ var id = s(x.id); if (!id) return; if (!by[id]) { by[id] = x; order.push(id); } else if (stamp(x) > stamp(by[id])) by[id] = x; }); });
    return order.map(function(id){ return by[id]; });
  });
}
function writeList(k, list){ return idbSet(k, list).then(function(){ push(k, list); return list; }); }
/* change records of a list: start from the newest copy, apply, write the whole list once */
var QUEUE = {};
function mutate(k, fn){
  var p = (QUEUE[k] || Promise.resolve()).then(function(){ return newestList(k); }).then(function(list){ var r = fn(list); return Promise.resolve(r).then(function(out){ if (out && out.skip) return out.value; var L = out && out.list ? out.list : list; return writeList(k, L).then(function(){ return out && 'value' in out ? out.value : L; }); }); });
  QUEUE[k] = p.catch(function(){}); return p;
}

/* ── Estimate Builder math (the same as lineBaseCost / lineCharge with a line margin) ── */
function lineBase(l, st){
  var t = l.type || 'labor'; if (t === 'mh') return num(l.qty) * (+st.mhCost || 44.44);
  var raw = num(l.cost) * num(l.qty), b = t === 'material' ? raw * (1 + (+st.tax || 0) / 100) : raw;
  if (st.jobState === 'MS') b = b * (1 + (+st.msContractorTax || 3.5) / 100);
  return b;
}
function lineMult(l, st){
  if ((l.type || 'labor') === 'mh') return 1;
  var m = parseFloat(l.mult); if (l.mult && l.mult !== 'type' && m > 0) return m;
  var p = +st.marginPct; if (!(p > 0 && p < 95)) p = 30; return Math.round((1 / (1 - p / 100)) * 1e4) / 1e4;
}
function lineCharge2(l, st){ if ((l.type || 'labor') === 'mh') return num(l.qty) * (+st.mhCharge || 75); return lineBase(l, st) * lineMult(l, st); }
function totalsOf(lines, st){
  var live = ebReady() && typeof lineCharge === 'function' && typeof lineBaseCost === 'function';
  var tc = 0, tch = 0, tax = 0;
  lines.forEach(function(l){ var b = live ? lineBaseCost(l) : lineBase(l, st), c = live ? lineCharge(l) : lineCharge2(l, st); tc += b; tch += c; if ((l.type || 'labor') === 'material') tax += num(l.cost) * num(l.qty) * (+st.tax || 0) / 100; });
  return { totalCost: tc, totalCharge: tch, taxAmt: tax, gp: tch - tc, margin: tch ? ((tch - tc) / tch * 100).toFixed(1) : 0 };
}
PB.totalsOf = totalsOf;

/* ── a plan's lines into its estimate (pure: also used by the tests) ── */
function lineFrom(x, plan, mult){
  var u = s(x.unit) || 'EA';
  return { desc: x.desc, cost: +x.cost || 0, qty: +x.qty || 0, cat: x.cat || x.trade || 'General', type: x.type, mult: String(mult), unit: 'per ' + u, supplier: 'PlanBuilder',
    notes: x.needPrice ? ('price needed' + (x.placeholder != null ? ' (PlanBuilder had a placeholder ' + money(x.placeholder) + ')' : '')) : '' };
}
PB.mergeLines = function(est, plan, who){
  var at = nowIso(), inc = arr(plan.est && plan.est.lines), mult = (plan.est && +plan.est.mult) || 1;
  var lines = arr(est.lines).slice(), written = Object.assign({}, est.pbWritten || {}), deleted = arr(est.pbDeleted).slice(), archived = arr(est.pbArchived).slice();
  var res = { kept: [], deleted: [], archived: [], added: 0, updated: 0 };
  var mine = function(l){ return l && l.pb && l.pb.planId === plan.id; };
  var present = {}; lines.forEach(function(l){ if (mine(l)) present[l.pb.key] = l; });
  var isDel = function(k){ return deleted.some(function(d){ return d.key === k; }); };
  /* what a person did in the Estimate Builder since PlanBuilder last wrote */
  Object.keys(written).forEach(function(k){
    var l = present[k];
    if (!l) { if (!isDel(k) && !archived.some(function(a){ return a.pb && a.pb.key === k && !a.restored; })) deleted.push({ key: k, desc: written[k].desc, at: at }); return; }
    FIELDS.forEach(function(f){ if (written[k][f] !== undefined && String(l[f]) !== String(written[k][f])) { l.pbEdited = l.pbEdited || {}; if (!l.pbEdited[f]) l.pbEdited[f] = { at: at, by: '' }; } });
  });
  var seen = {};
  inc.forEach(function(x){
    var k = s(x.pbKey); if (!k || seen[k]) return; seen[k] = 1;
    if (isDel(k)) { var dd = deleted.filter(function(d){ return d.key === k; })[0]; res.deleted.push(x.desc || (dd && dd.desc) || k); return; }
    var want = lineFrom(x, plan, mult), l = present[k], kept = [];
    if (l) {
      FIELDS.concat(['unit', 'notes']).forEach(function(f){
        if (l.pbEdited && l.pbEdited[f]) { if (String(l[f]) !== String(want[f])) kept.push(f); return; }
        if (String(l[f]) !== String(want[f])) { l[f] = want[f]; res.updated++; }
      });
      l.pb = Object.assign({}, l.pb, { key: k, part: x.part, room: x.room || '', unit: x.unit, waste: x.waste || 0, code: x.code || '', trade: x.trade || '', needPrice: !!x.needPrice });
      if (kept.length) { var ed = l.pbEdited || {}; res.kept.push({ desc: l.desc, fields: kept, by: kept.map(function(f){ return ed[f] && ed[f].by; }).filter(Boolean)[0] || '' }); }
    } else {
      l = Object.assign({ id: 'pb' + hash(plan.id + '|' + k) + Math.random().toString(36).slice(2, 5) }, want, { pb: { planId: plan.id, key: k, part: x.part, room: x.room || '', unit: x.unit, waste: x.waste || 0, code: x.code || '', trade: x.trade || '', needPrice: !!x.needPrice } });
      archived.forEach(function(a){ if (a.pb && a.pb.key === k && !a.restored) a.restored = at; });
      lines.push(l); res.added++;
    }
    written[k] = {}; FIELDS.forEach(function(f){ written[k][f] = want[f]; });
  });
  /* in the estimate but not in the plan any more: archived, never purged */
  lines = lines.filter(function(l){
    if (!mine(l) || seen[l.pb.key]) return true;
    archived.push(Object.assign({}, l, { archivedAt: at, why: 'taken out of the plan' })); res.archived.push(l.desc); delete written[l.pb.key];
    return false;
  });
  est.lines = lines; est.pbWritten = written; est.pbDeleted = deleted; est.pbArchived = archived;
  return res;
};

/* ── the estimate for a plan: made, or brought up to date ── */
function jobOf(pid){ var P = []; try { P = arr(W._crm && W._crm.projects); } catch (e) {} return P.filter(function(p){ return s(p.id) === s(pid); })[0] || null; }
function leadOf(id){ var L = []; try { L = arr(W._crm && W._crm.leads); } catch (e) {} return L.filter(function(p){ return s(p.id) === s(id); })[0] || null; }
function newestEst(id){
  return Promise.all([ebList(), idbGet('estimates')]).then(function(r){
    var c = [];
    arr(r[0]).forEach(function(e){ if (e.id === id) c.push(e); }); arr(r[1]).forEach(function(e){ if (e.id === id) c.push(e); });
    if (!c.length) return null;
    return cloudGet('estimates').then(function(cl){ arr(cl).forEach(function(e){ if (e.id === id) c.push(e); }); c.sort(function(a, b){ var ra = +a.pbRev || 0, rb = +b.pbRev || 0; if (ra !== rb) return rb - ra; return stamp(b) < stamp(a) ? -1 : stamp(b) > stamp(a) ? 1 : 0; }); return JSON.parse(JSON.stringify(c[0])); });   /* the highest PlanBuilder revision first, then the newest stamp */
  });
}
/* lines a person deleted, per estimate: recorded at the moment of the delete (the dl() hook below) */
var DELS = {};
function allDeleted(id){
  return Promise.all([ebList(), idbGet('estimates')]).then(function(r){
    var out = arr(DELS[id]).slice();
    arr(r[0]).concat(arr(r[1])).forEach(function(e){ if (e.id === id) arr(e.pbDeleted).forEach(function(d){ if (d.key && !out.some(function(x){ return x.key === d.key; })) out.push(d); }); });
    return out;
  });
}
function tomb(id){ try { return typeof W._gcIsTombstoned === 'function' && W._gcIsTombstoned('estimates', id); } catch (e) { return false; } }
function writeEst(est){
  var p;
  if (ebReady()) {
    var i = estimates.findIndex(function(e){ return e && e.id === est.id; }); if (i >= 0) estimates[i] = est; else estimates.unshift(est);
    /* an open tab of the builder shows the new lines (what a person typed there is in est already: it was the newest copy) */
    try { openSlots.forEach(function(sl, ix){ if (sl && sl._savedEstId === est.id) { sl.lines = est.lines.slice(); sl.pbRev = est.pbRev; sl.pbBase = baseOf(est.lines); if (ix === activeSlot) { lines = sl.lines.slice(); try { renderLines(); renderSummary(); } catch (e) {} } } }); } catch (e) {}
    /* the open-tabs store too (the builder restores its tabs from it when it is idle): an older copy of these lines
       must never come back on the screen and be saved again */
    try { if (typeof _gcSaveSlots === 'function') _gcSaveSlots(); } catch (e) {}
    try { saveEstDB(); } catch (e) { warn(e); }
    p = Promise.resolve();
  } else {
    p = ebList().then(function(list){ list = list.slice(); var i = list.findIndex(function(e){ return e && e.id === est.id; }); if (i >= 0) list[i] = est; else list.unshift(est); return stSet('gc_ests_v2', list); })
      .then(function(){ return idbGet('estimates'); })
      .then(function(cur){
        cur = arr(cur).slice(); var rec = Object.assign({ source: 'estimate_builder' }, est); var i = cur.findIndex(function(e){ return e.id === est.id; }); if (i >= 0) cur[i] = rec; else cur.unshift(rec);
        return idbSet('estimates', cur).then(function(){ try { if (W._gcApplySync) W._gcApplySync('estimates', cur); } catch (e) {} });
      });
  }
  return p.then(function(){
    try { if (typeof W._gcSetEstimates === 'function') W._gcSetEstimates(function(prev){ var a = Array.isArray(prev) ? prev.slice() : []; var i = a.findIndex(function(x){ return x && x.id === est.id; }); if (i >= 0) a[i] = est; else a.unshift(est); return a; }); } catch (e) {}
    try { if (typeof W._gcPushAll === 'function') W._gcPushAll(); } catch (e) {}
    try { if (ebReady() && typeof renderSaved === 'function') renderSaved(); } catch (e) {}
  });
}
/* patch PLANHAND: what a tab was opened from (each line's values), and what the person did since, put on a newer record */
var HF = FIELDS.concat(['unit', 'notes', 'supplier']);
function hv(l){ return HF.map(function(f){ return l[f] == null ? '' : String(l[f]); }); }
function baseOf(L){ var o = {}; arr(L).forEach(function(l){ if (l && l.id) o[l.id] = hv(l); }); return o; }
function handOnto(est, scr, base, planId){
  var have = {}, on = {}, mine = function(l){ return !!(l.pb && (!planId || l.pb.planId === planId)); }, byKey = {};
  est.lines = arr(est.lines).slice();
  est.lines.forEach(function(l){ if (l && l.id) have[l.id] = l; if (l && l.pb) byKey[l.pb.planId + '|' + l.pb.key] = l; });
  arr(scr).forEach(function(l){
    if (!l || !l.id) return; on[l.id] = 1;
    if (mine(l)) { var p = byKey[l.pb.planId + '|' + l.pb.key]; if (p && l.pbEdited) Object.keys(l.pbEdited).forEach(function(f){ if (!p.pbEdited || !p.pbEdited[f] || s(l.pbEdited[f].at) > s(p.pbEdited[f].at)) { p.pbEdited = p.pbEdited || {}; p.pbEdited[f] = l.pbEdited[f]; p[f] = l[f]; } }); return; }
    var b = base && base[l.id], now = hv(l), ch = b ? HF.filter(function(f, i){ return now[i] !== b[i]; }) : [];
    if (have[l.id]) ch.forEach(function(f){ have[l.id][f] = l[f]; });
    else if (!b || ch.length) { var c = JSON.parse(JSON.stringify(l)); est.lines.push(c); have[c.id] = c; }
  });
  if (base) est.lines = est.lines.filter(function(l){ return !l || !l.id || mine(l) || on[l.id] || !base[l.id]; });
}
/* the open tabs of this estimate onto the newest record of it */
function screenOnto(est, planId){
  if (!est || !ebReady()) return;
  try { openSlots.forEach(function(sl, ix){ if (!sl || sl._savedEstId !== est.id) return; var scr = ix === activeSlot ? lines : (sl.lines || []);
    var same = sl.pbRev == null ? !scr.some(function(l){ return l && l.pb && l.pb.rev != null && l.pb.rev < (+est.pbRev || 0); }) : +sl.pbRev === (+est.pbRev || 0);
    if (same) est.lines = JSON.parse(JSON.stringify(scr)); else handOnto(est, scr, sl.pbBase, planId); }); } catch (e) { warn(e); }
}
PB._screenOnto = screenOnto; PB._handOnto = handOnto; PB._baseOf = baseOf;
var EQ = Promise.resolve();
/* patch ONEEST: one estimate per plan. What a person did to the plan's own estimate since PlanBuilder last wrote it: a changed, removed or typed line */
PB.touched = function(est, planId){
  if (!est) return false; var w = est.pbWritten || {}, L = arr(est.lines), mine = L.filter(function(l){ return l.pb && l.pb.planId === planId; }), keys = {}; mine.forEach(function(l){ keys[l.pb.key] = l; });
  if (est.pbSent) return PB.sentTouched(est);
  return arr(est.pbDeleted).length > 0 || L.some(function(l){ return !(l.pb && l.pb.planId === planId); }) || mine.some(function(l){ return l.pbEdited && Object.keys(l.pbEdited).length; })
    || Object.keys(w).some(function(k){ return !keys[k] || FIELDS.some(function(f){ return w[k][f] !== undefined && String(keys[k][f]) !== String(w[k][f]); }); });
};
function sentSig(l){ return FIELDS.map(function(f){ return String(l[f] == null ? '' : l[f]); }).join('|'); }
PB.sentOf = function(lines, planId){ var o = {}; arr(lines).forEach(function(l){ if (l.id && l.calc && /^pbtrades:/.test(s(l.calc.key)) && s(l.calc.planId) === s(planId)) o[l.id] = hash(sentSig(l)); }); return o; };
PB.sentTouched = function(est){ var by = {}; arr(est && est.lines).forEach(function(l){ by[l.id] = l; }); return Object.keys((est && est.pbSent) || {}).some(function(id){ return !by[id] || hash(sentSig(by[id])) !== est.pbSent[id]; }); };
function allTradesOf(planId){ return Promise.all([ebList(), idbGet('estimates')]).then(function(r){ return arr(r[0]).concat(arr(r[1])).filter(function(e){ return e.pbTradesAll === true && e.pbTradePlan === planId && !e.archived && !tomb(e.id); })[0] || null; }); }
PB.upsertEstimate = function(plan){
  var go = EQ.then(function(){
    var id = 'est_pb_' + plan.id;
    if (tomb(id)) return { id: id, name: '', why: 'the estimate was deleted in the CRM' };
    return Promise.all([newestEst(id), ebSettings(), allDeleted(id), allTradesOf(plan.id)]).then(function(r){
      /* patch ONEEST: the plan was sent with a section per trade: that is its estimate; Send brings it up to date, a save of the plan does not */
      var one = r[0] ? (r[0].pbTradesAll === true ? r[0] : null) : r[3]; if (one) return summary(one, r[1], plan, { kept: [], deleted: [], archived: [], sections: true });
      var est = r[0], st = r[1], fresh = !est, at = nowIso(), who = s(plan.by) || meName();
      /* open in the builder: what is on the screen is the newest (a line a person deleted there, not saved yet, stays deleted) */
      /* ...a screen that holds this revision as it is; an older tab gives only what the person did there since (patch PLANHAND) */
      if (est) screenOnto(est, plan.id);
      /* every line a person deleted — recorded when they deleted it (any copy of the estimate, this page's memory) — stays deleted */
      if (est) {
        var dels = arr(est.pbDeleted).slice();
        arr(r[2]).concat(arr(DELS[id])).forEach(function(d){ if (d && d.key && !dels.some(function(x){ return x.key === d.key; })) dels.push(d); });
        est.pbDeleted = dels;
        if (dels.length) est.lines = arr(est.lines).filter(function(l){ return !(l.pb && l.pb.planId === plan.id && dels.some(function(d){ return d.key === l.pb.key; })); });
      }
      if (est && LOCKED.test(s(est.status))) return summary(est, st, plan, { kept: [], deleted: [], archived: [], locked: true });
      var job = plan.kind === 'lead' ? leadOf(plan.pid) : jobOf(plan.pid);
      if (fresh) {
        est = { id: id, _isDraft: false, name: 'From PlanBuilder: ' + (plan.name || 'plan'), gc: '', num: s(job && job.po), estimator: who, date: at.slice(0, 10), status: 'Draft',
          notes: 'Made from the PlanBuilder plan "' + s(plan.name) + '". It follows the plan; a line or field you change here is kept.', address: s(job && job.address), po: s(job && job.po),
          scope: { text: '', inc: '', exc: '', notes: '' }, settings: Object.assign({}, st), jobMult: 'mat', ovrMult: 1.5, useOvr: false, lines: [],
          versions: [], versionNo: 1, firstSavedAt: at, createdAt: at, source: 'planbuilder', fromPlan: plan.id, pbDeleted: [], pbArchived: [], pbWritten: {} };
        if (plan.kind === 'lead') est.leadId = plan.pid; else { est.pid = plan.pid; est.jobId = plan.pid; }
      }
      var res = PB.mergeLines(est, plan, who);
      est.pbPlanName = plan.name; est.fromPlan = plan.id;
      var T = totalsOf(est.lines, st);
      Object.assign(est, T);
      est.pbTotals = { planBuilder: +(plan.est && plan.est.total) || 0, estimateBuilder: Math.round(T.totalCharge * 100) / 100, at: at, tax: +st.tax || 0, planTax: +(plan.est && plan.est.tax) || 0 };
      /* a strictly newer stamp and revision than any copy read: no older copy can ever look as new as this one */
      var prevT = Date.parse(stamp(est)) || 0, t = Math.max(Date.now(), prevT + 1);
      at = new Date(t).toISOString();
      est.pbRev = (+est.pbRev || 0) + 1;
      arr(est.lines).forEach(function(l){ if (l.pb && l.pb.planId === plan.id) l.pb.rev = est.pbRev; });
      est.savedAt = est.updatedAt = at; est.pbSyncedAt = at;
      return writeEst(est).then(function(){ return summary(est, st, plan, res); });
    });
  });
  EQ = go.catch(function(){});
  return go;
};
function summary(est, st, plan, res){
  var tot = Math.round((+est.totalCharge || 0) * 100) / 100, pbT = +(plan.est && plan.est.total) || 0, why = '';
  if (Math.abs(tot - pbT) >= 0.01) {
    if (Math.abs((+st.tax || 0) - (+(plan.est && plan.est.tax) || 0)) > 1e-9) why = 'the Estimate Builder figures tax at ' + st.tax + '%';
    else if (st.jobState === 'MS') why = 'Mississippi contractor tax';
    else if (res.kept.length || res.deleted.length) why = 'lines changed in the Estimate Builder';
    else if (res.sections) why = 'a section per trade: Send to Estimate Builder brings it up to date';
    else if (res.locked) why = 'the estimate is ' + est.status + ': not changed';
  }
  var out = { id: est.id, name: est.name, total: tot, lines: arr(est.lines).length, kept: res.kept, deleted: res.deleted, archived: res.archived, taxRate: +st.tax || 0, why: why, locked: !!res.locked, pid: est.pid || est.leadId || '' };
  emit('estimate', { planId: plan.id, est: out });
  return out;
}

/* ── plans ── */
PB.plans = function(){ return newestList(K_PLANS).then(function(l){ return l.filter(function(p){ return !p.archived; }); }); };
PB.savePlan = function(rec){
  if (!rec || !rec.id || !(rec.pid || rec.loose)) return Promise.resolve({ ok: false, why: 'the plan is not tied to a job' });   /* patch PLANHASJOB: loose = on no job yet, kept in the cloud without an estimate */
  var stale = null;
  return mutate(K_PLANS, function(list){
    var i = list.findIndex(function(p){ return p.id === rec.id; }), ex = i >= 0 ? list[i] : null;
    if (!rec.pid && ex && s(ex.pid)) return { skip: true, value: { onJob: ex } };   /* patch PLANHASJOB: a job keeps its plan */
    /* the cloud copy changed since this PlanBuilder copy was last in step with it (another computer / person): never
       written over — PlanBuilder offers the newer copy, or "keep mine" (a person's choice) */
    if (ex && stamp(ex) > s(rec.base) && stamp(ex) !== s(rec.updatedAt)) { stale = ex; return { skip: true, value: null }; }
    var r = Object.assign({}, rec, { savedAt: rec.updatedAt || nowIso(), updatedAt: rec.updatedAt || nowIso(), by: rec.by || meName() });
    if (i >= 0) list[i] = r; else list.unshift(r);
    return { list: list, value: r };
  }).then(function(saved){
    if (stale) return { ok: false, stale: stale, why: 'a newer copy of this plan was saved by ' + (stale.by || 'someone') + ' at ' + stale.updatedAt };
    if (saved && saved.onJob) return { ok: false, onJob: { id: s(saved.onJob.pid), name: s(saved.onJob.jobName), kind: s(saved.onJob.kind) }, why: 'the plan is on a job already' };
    if (!saved || !s(saved.pid)) return { ok: !!saved, plan: saved ? { id: saved.id, updatedAt: saved.updatedAt } : undefined };   /* patch PLANHASJOB */
    return PB.upsertEstimate(saved).then(function(est){ return { ok: true, plan: { id: saved.id, updatedAt: saved.updatedAt }, est: est }; });
  });
};
PB.jobs = function(){
  var P = [], L = []; try { P = arr(W._crm && W._crm.projects); L = arr(W._crm && W._crm.leads); } catch (e) {}
  return Promise.resolve(P.filter(function(p){ return p.id && !/^(completed|lost|archived|deleted|cancel)/i.test(s(p.status)); }).map(function(p){ return { id: s(p.id), name: s(p.name) || s(p.po) || s(p.id), client: s(p.client), address: s(p.address), kind: 'job' }; })
    .concat(L.filter(function(l){ return l.id; }).map(function(l){ return { id: s(l.id), name: s(l.name) || s(l.id), client: s(l.company), address: s(l.address), kind: 'lead' }; })));
};
PB.me = function(){ return { email: authEmail(), name: meName(), role: PB.role() }; };
PB.openEstimate = function(id){
  try { if (W.gcEstBuilder) W.gcEstBuilder.open(); } catch (e) {}
  var t0 = Date.now();
  (function go(){
    if (ebReady() && typeof loadEst === 'function') { if (!estimates.some(function(e){ return e.id === id; })) { newestEst(id).then(function(e){ if (e) { estimates.unshift(e); try { loadEst(id); } catch (x) {} } }); return; } try { loadEst(id); } catch (e) { warn(e); } return; }
    if (Date.now() - t0 < 15000) later(go, 250);
  })();
  return true;
};
PB.openPlan = function(planId, pid){
  var u = '/planbuilder/?plan=' + encodeURIComponent(planId) + (pid ? '&job=' + encodeURIComponent(pid) : '') + '&view=estimate';
  try { W.open(u, '_blank'); } catch (e) {}
  return u;
};

/* ── prices: what PlanBuilder reads, and a price a person typed there ── */
PB.priceData = function(){
  return Promise.all([ebRates(), ebSettings(), idbGet('customProducts'), idbGet('priceEdits'), idbGet('laborRates')]).then(function(r){
    var e = jp(r[3], {}); return { rateBook: arr(r[0]), settings: { tax: +r[1].tax, marginPct: +r[1].marginPct }, custom: arr(r[2]), edits: e && typeof e === 'object' && !Array.isArray(e) ? e : {}, laborRates: arr(r[4]) };
  });
};
function lsMirror(list){ try { if (localStorage.getItem('__est__gc_rates_v3') != null) localStorage.setItem('__est__gc_rates_v3', JSON.stringify(list)); } catch (e) {} }
/* change Rate Book rows: start from the newest copy (the open builder's, else what it saved), save the normal way */
function editRates(fn){
  if (ebReady()) { var r = fn(rates); try { saveRatesDB(); } catch (e) { warn(e); } try { refreshCalcDropdowns(); renderRB(); } catch (e) {} lsMirror(rates); emit('prices', {}); return Promise.resolve(r); }
  return ebRates().then(function(list){ list = list.slice(); var r = fn(list); return stSet('gc_rates_v3', list).then(function(){ lsMirror(list); emit('prices', {}); return r; }); });
}
/* patch QELINES: material / labor / equipment lines a person priced on an estimate — a new row, or the row's new price */
PB.addRates = function(rows){
  rows = arr(rows).filter(function(x){ return s(x.desc) && +x.cost > 0 && isFinite(+x.cost) && /^(material|labor|equipment)$/.test(s(x.type)); }); if (!rows.length) return Promise.resolve({ ok: true, n: 0 });
  return editRates(function(list){
    rows.forEach(function(x){
      var k = rbKey(x), row = list.filter(function(r){ return r && rbKey(r) === k; })[0], at = nowIso();
      if (!row) { row = { id: 'qe' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), desc: s(x.desc), unit: s(x.unit) || 'EA', cat: s(x.cat) || 'General', type: s(x.type), notes: '', createdAt: at }; list.unshift(row); }
      row.cost = +x.cost; row.date = at.slice(0, 10); row.updatedAt = at; row.priceBy = meName(); row.priceFrom = 'Estimate (typed by a person)';
    });
    return { ok: true, n: rows.length };
  });
};
PB.setPrice = function(m){
  m = m || {}; var key = s(m.key), cost = +m.cost;
  if (!(cost >= 0) || !isFinite(cost)) return Promise.resolve({ ok: false, why: 'not a price' });
  if (/^rb:/.test(key)) return editRates(function(list){
    var row = list.filter(function(r){ return r && rbKey(r) === key; })[0];
    if (!row) return { ok: false, why: 'that Rate Book line is not there any more' };
    row.cost = cost; row.date = window._gcDay(); row.updatedAt = nowIso(); row.priceBy = meName(); row.priceFrom = 'PlanBuilder (typed by a person)';
    return { ok: true };
  });
  if (/^prod:/.test(key)) { var id = key.slice(5); return idbGet('priceEdits').then(function(e){ e = jp(e, {}); if (!e || typeof e !== 'object' || Array.isArray(e)) e = {}; e[id] = cost; return idbSet('priceEdits', e).then(function(){ push('priceEdits', e); emit('prices', {}); return { ok: true }; }); }); }
  return Promise.resolve({ ok: false, why: 'change that price in the CRM' });
};

/* ═════ 💲 PRICE CHANGES ═════ */
function isWeekend(d){ var g = d.getDay(); return g === 0 || g === 6; }
/* the next work-day moment at or after t (a weekend → Monday 8 AM) */
function workTime(t){ var d = new Date(t); if (!isWeekend(d)) return t; while (isWeekend(d)) d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 8, 0, 0, 0); return d.getTime(); }
PB.workTime = workTime;
var H48 = 48 * 3600e3;
function changes(){ return newestList(K_CHG); }
PB.priceChanges = function(){ return changes(); };
function words(t){ return norm(t).split(/[\s/-]+/).filter(function(w){ return w.length > 1 && !/^(and|the|with|for|per|of|in|to|labor|material|install|installed|new|mid|grade)$/.test(w); }); }
function unitOf(u){ var x = low(u).replace(/^per\s+/, ''); return ({ sf: 'SF', 'sq ft': 'SF', lf: 'LF', 'lin ft': 'LF', square: 'SQ', sq: 'SQ', unit: 'EA', each: 'EA', ea: 'EA', piece: 'EA', yard: 'CY', cy: 'CY', sy: 'SY', gal: 'GAL', sheet: 'SHEET', job: 'LS', flat: 'LS' })[x] || x.toUpperCase(); }
/* the Rate Book material line an item is for: [{row, score}] best first (labor lines are never a match) */
function matches(name, unit, list){
  var pw = words(name); if (!pw.length) return [];
  return list.filter(function(r){ return r && r.desc && (r.type || 'material') !== 'labor'; }).map(function(r){
    var rw = {}; words(r.desc).forEach(function(w){ rw[w] = 1; });
    var hit = pw.filter(function(w){ return rw[w]; }).length, sc = hit / Math.max(pw.length, Object.keys(rw).length, 1);
    if (unit && unitOf(r.unit) === unitOf(unit)) sc += 0.15; else if (unit) sc -= 0.2;
    return { row: r, score: sc };
  }).filter(function(x){ return x.score > 0.2; }).sort(function(a, b){ return b.score - a.score; });
}
PB.matches = function(name, unit){ return ebRates().then(function(l){ return matches(name, unit, l).slice(0, 6).map(function(x){ return { key: rbKey(x.row), desc: x.row.desc, cost: +x.row.cost || 0, unit: x.row.unit, score: +x.score.toFixed(3) }; }); }); };
function rowOf(key, list){ return list.filter(function(r){ return r && rbKey(r) === key; })[0] || null; }

/* a new batch of proposals (online prices, a receipt, PlanBuilder's "Use online price") */
PB.propose = function(list, meta){
  meta = meta || {};
  return ebRates().then(function(rb){
    var at = nowIso(), made = [];
    var kind = meta.kind || (list[0] && list[0].kind) || 'online';
    var bid = meta.batchId || ('PCB_' + hash(kind + '|' + at + '|' + JSON.stringify(list).slice(0, 400)));
    var rows = list.map(function(c){
      var t = c.target || {}, row = t.key ? rowOf(t.key, rb) : null;
      if (row && (row.type || 'material') === 'labor') return null;   /* labor never changes this way */
      var oldC = row ? +row.cost || 0 : null, newC = r4(c.newCost);
      if (!(newC > 0)) return null;
      if (row && Math.abs(oldC - newC) < 0.005) return null;   /* no change */
      return { type: 'change', id: c.id || ('PC_' + hash(bid + '|' + (t.key || c.name) + '|' + newC)), batchId: bid, kind: c.kind || kind, name: row ? row.desc : s(c.name), unit: row ? s(row.unit) : s(c.unit),
        cat: row ? s(row.cat) : s(c.cat), target: row ? { key: t.key } : { newRate: Object.assign({ desc: s(c.name), unit: 'per ' + unitOf(c.unit || 'EA'), cat: s(c.cat) || 'General', type: 'material' }, t.newRate || {}) },
        oldCost: oldC, newCost: newC, source: c.source || {}, pbProductId: c.pbProductId || '', status: 'pending', createdAt: at, updatedAt: at, by: meName() };
    }).filter(Boolean);
    if (!rows.length) return { ok: true, n: 0, why: 'nothing changes' };
    var up = rows.filter(function(r){ return pcPrice(r.oldCost) != null && pcPrice(r.newCost) != null && r.newCost > r.oldCost; }).length, down = rows.filter(function(r){ return pcPrice(r.oldCost) != null && pcPrice(r.newCost) != null && r.newCost < r.oldCost; }).length;   /* patch PMTEXTFIX */
    var created = PB.now();
    var batch = { type: 'batch', id: bid, kind: kind, label: meta.label || (kind === 'receipt' ? 'Receipt' : 'Online prices'), createdAt: at, updatedAt: at, notifyAt: new Date(workTime(created)).toISOString(), count: rows.length, up: up, down: down, fresh: rows.length - up - down, by: meName(), file: meta.file || null };
    return mutate(K_CHG, function(cur){
      if (cur.some(function(x){ return x.id === bid; })) return { skip: true, value: { ok: true, n: 0, why: 'already there' } };   /* another computer made it first: nothing written */
      /* an older pending proposal for the same item is superseded (kept, never purged) */
      rows.forEach(function(r){ cur.forEach(function(o){ if (o.type === 'change' && o.status === 'pending' && JSON.stringify(o.target) === JSON.stringify(r.target)) { o.status = 'superseded'; o.updatedAt = at; o.decided = { by: 'newer proposal', at: at }; } }); });
      cur = [batch].concat(rows, cur); made = rows;
      return { list: cur, value: { ok: true, n: rows.length, batchId: bid } };
    }).then(function(r){ if (r && r.n) later(function(){ PB.check(); }, 0); paintAll(); return r; });
  });
};

/* the monthly online prices file → one batch (the first computer to open the CRM after the file changed makes it) */
var onlineDone = false;
PB.loadOnline = function(force){
  if (onlineDone && !force) return Promise.resolve(null); onlineDone = true;
  return W.fetch('/planbuilder/data/online-prices.json', { cache: 'no-store' }).then(function(r){ return r.ok ? r.json() : []; }, function(){ return []; }).then(function(list){
    list = arr(list).filter(function(o){ return o.name && +o.material > 0; });
    if (!list.length) return null;
    /* one id per file: its date + a hash of its prices — every computer that opens the CRM makes the SAME batch id */
    var day = list.map(function(o){ return s(o.date); }).sort().pop() || 'nodate';
    var bid = 'OPB_' + day.replace(/[^0-9]/g, '') + '_' + hash(JSON.stringify(list.map(function(o){ return [o.key, o.material, o.date]; })));
    return changes().then(function(cur){
      if (cur.some(function(x){ return x.id === bid; })) return null;
      return ebRates().then(function(rb){
        if (!rb.length) { onlineDone = false; return null; }   /* the Rate Book is not on this computer yet: next time */
        var props = list.map(function(o){
          var m = o.ebMatch ? rb.filter(function(r){ return low(r.desc) === low(o.ebMatch); })[0] : null;
          if (!m) { var best = matches(o.name, o.unit, rb)[0]; if (best && best.score >= 0.75) m = best.row; }
          return { id: bid + '_' + hash(o.key || o.name), kind: 'online', name: o.name, unit: o.unit, newCost: +o.material, target: m ? { key: rbKey(m) } : { newRate: { desc: o.name, unit: 'per ' + unitOf(o.unit), cat: 'General', type: 'material' } },
            source: { kind: 'online', store: s(o.source), url: s(o.url), date: s(o.date), confidence: s(o.confidence), low: o.low, high: o.high, key: s(o.key) } };
        });
        return PB.propose(props, { kind: 'online', batchId: bid, label: 'Monthly online prices' + (list[0].date ? ' (' + list[0].date.slice(0, 7) + ')' : ''), file: '/planbuilder/data/online-prices.json' });
      });
    });
  });
};

/* who may decide a batch now: admins; the office and estimators too once it waited 48 hours */
function escalated(b){ return !!b && PB.now() >= Date.parse(b.notifyAt || b.createdAt) + H48; }
PB.canDecide = function(b){ if (meAdmin()) return true; return (meOffice() || meEst()) && escalated(b); };
function batchOf(list, id){ return list.filter(function(x){ return x.type === 'batch' && x.id === id; })[0] || null; }

/* approve (optionally with an edited price) / reject one proposal */
PB.decide = function(id, what, price){
  var at = nowIso(), who = meName(), out = { ok: false };
  return changes().then(function(cur){
    var c = cur.filter(function(x){ return x.id === id && x.type === 'change'; })[0];
    if (!c) return { ok: false, why: 'not found' };
    if (c.status !== 'pending') return { ok: false, why: 'already ' + c.status };
    if (!PB.canDecide(batchOf(cur, c.batchId))) return { ok: false, why: 'admins decide for the first 48 hours' };
    var val = what === 'approve' && price != null && price !== '' ? r4(price) : c.newCost;
    if (what === 'approve' && !(val > 0)) return { ok: false, why: 'not a price' };
    var apply = what === 'approve' ? editRates(function(list){
      var row = c.target && c.target.key ? rowOf(c.target.key, list) : null;
      if (row && (row.type || 'material') === 'labor') return { ok: false, why: 'labor is never changed here' };
      if (!row && c.target && c.target.key) return { ok: false, why: 'that Rate Book line is not there any more' };
      if (!row) { row = Object.assign({ id: 'r' + hash(at + c.id) }, c.target.newRate, { cost: val, supplier: s(c.source && (c.source.store || c.source.vendor)) || 'price change', notes: '', addedFrom: 'price_changes', addedAt: at.slice(0, 10) }); row.type = 'material'; list.push(row); }
      var old = +row.cost || 0;
      if (c.target.key || row.cost !== val) row.cost = val;
      row.date = at.slice(0, 10); row.updatedAt = at; row.priceBy = who; row.priceFrom = (c.kind === 'receipt' ? 'Receipt' : 'Online') + ' — approved in 💲 Price changes';
      return { ok: true, key: rbKey(row), old: c.target.key ? old : null };
    }) : Promise.resolve({ ok: true });
    return apply.then(function(r){
      if (!r || !r.ok) return r || { ok: false };
      return mutate(K_CHG, function(list){
        var x = list.filter(function(y){ return y.id === id; })[0]; if (!x) return { list: list, value: null };
        x.status = what === 'approve' ? 'approved' : 'rejected'; x.updatedAt = at;
        x.decided = { by: who, role: PB.role(), at: at, old: x.oldCost, new: what === 'approve' ? val : null, edited: what === 'approve' && Math.abs(val - x.newCost) > 1e-9 };
        if (what === 'approve' && r.key) x.link = { key: r.key, pbProductId: x.pbProductId || '' };
        var b = batchOf(list, x.batchId); if (b) { b.updatedAt = at; b.decidedAt = b.decidedAt || at; }
        return { list: list, value: x };
      }).then(function(x){ out = { ok: true, change: x }; emit('prices', {}); return PB.check().then(function(){ paintAll(); return out; }); });
    });
  });
};
PB.approveAll = function(ids){ var r = []; return ids.reduce(function(p, id){ return p.then(function(){ return PB.decide(id, 'approve').then(function(x){ r.push(x); }); }); }, Promise.resolve()).then(function(){ return r; }); };

/* To-Dos and notices: admins when a batch arrives (a weekend → Monday), the office + estimators after 48 h */
function todoList(){ var l = []; try { l = JSON.parse(localStorage.getItem(K_OT) || '[]'); } catch (e) {} return Array.isArray(l) ? l : []; }
function saveTodos(l){ try { localStorage.setItem(K_OT, JSON.stringify(l)); } catch (e) { return false; } try { if (W._gcApplySync) W._gcApplySync(K_OT, l); } catch (e) {} try { if (typeof W._gcOfficeTasksPush === 'function') W._gcOfficeTasksPush(); else if (typeof W._supaUpsertNow === 'function') W._supaUpsertNow(K_OT, JSON.stringify(l)); else if (typeof W._supaUpsert === 'function') W._supaUpsert(K_OT, l); } catch (e) {} try { if (W._gcTD2 && W._gcTD2.paint) W._gcTD2.paint(); } catch (e) {} return true; }
/* patch PMTEXTFIX */ function pcPrice(v){ if (v == null || v === '') return null; var n = +v; return isFinite(n) && n >= 0.005 ? n : null; }   /* a real price (blank / 0 / missing → null) */
function batchText(b, pend){
  var real = pend.filter(function(c){ return pcPrice(c.oldCost) != null && pcPrice(c.newCost) != null; });
  var up = real.filter(function(c){ return +c.newCost > +c.oldCost; }), dn = real.filter(function(c){ return +c.newCost < +c.oldCost; });
  var gone = pend.filter(function(c){ return pcPrice(c.newCost) == null; }).length;   /* number → blank: "no price now", never a drop */
  var nw = pend.filter(function(c){ return pcPrice(c.oldCost) == null && pcPrice(c.newCost) != null; }).length;   /* blank → number: a new price, never a rise */
  var pc = function(c){ return Math.round((c.newCost - c.oldCost) / c.oldCost * 100); };
  up.sort(function(a, b2){ return pc(b2) - pc(a); }); dn.sort(function(a, b2){ return pc(a) - pc(b2); });
  var title = (b.kind === 'online' ? 'Monthly prices' : b.label || 'Price changes') + ': ' + ([up.length + dn.length ? (up.length + dn.length) + ' changed (' + up.length + ' up, ' + dn.length + ' down)' : '', nw ? nw + ' new' : '', gone ? gone + ' with no price now' : ''].filter(Boolean).join(', ') || pend.length + ' to look at') + ' — review';   /* patch PRICETITLE: 33 new prices are not "0 changed" */
  var bits = [];
  if (up.length) bits.push('Up most: ' + up.slice(0, 3).map(function(c){ return c.name + ' +' + pc(c) + '%'; }).join(', '));
  if (dn.length) bits.push('Down most: ' + dn.slice(0, 3).map(function(c){ return c.name + ' ' + pc(c) + '%'; }).join(', '));
  if (nw) bits.push(nw + ' had no price before');
  if (gone) bits.push(gone + ' with no price now');
  return { title: title, body: bits.join(' · ') };
}
function addTodo(id, who, b, txt){
  var l = todoList(), at = nowIso();
  if (l.some(function(x){ return x && x.id === id; })) return false;
  l.push({ id: id, kind: 'given', label: ('💲 ' + txt.title).slice(0, 220), note: (txt.body || '') + ' · open 💲 Price changes (Estimate Builder → Rate Book, or ⚙ Admin)', addedBy: 'GrayCo CRM', addedAt: at, updatedAt: at, done: false, auto: true,
    assignees: who.slice(0, 20), assignee: who[0] || '', personal: true, shared: false, self: false, prio: 'normal', opens: 'pricechanges', priceBatch: b.id });
  saveTodos(l); return true;
}
function doneTodos(bid){
  var l = todoList(), at = nowIso(), n = 0;
  l.forEach(function(x){ if (x && x.priceBatch === bid && !x.done) { x.done = true; x.doneAt = at; x.updatedAt = at; x.doneBy = 'every price decided'; n++; } });
  if (n) saveTodos(l);
}
var checking = null;
PB.check = function(){
  if (checking) return checking;
  /* only the people who see the list (admins, the office, estimators) write here — never every role at start-up */
  if (!PB.canView()) return Promise.resolve(null);
  /* what is due, decided on the newest copy (this computer's + the cloud's) and CLAIMED in that same write: a stamp is
     set only where the newest copy has none, so two computers opening at once make one To-Do and one notice */
  var due = function(list){
    var now = PB.now(), at = nowIso(), out = [];
    list.filter(function(b){ return b.type === 'batch'; }).forEach(function(b){
      var pend = list.filter(function(c){ return c.type === 'change' && c.batchId === b.id && c.status === 'pending'; });
      if (!pend.length) { if (!b.closedAt) { b.closedAt = at; b.updatedAt = at; out.push({ b: b, what: 'close' }); } return; }
      var notifyAt = Date.parse(b.notifyAt || b.createdAt) || now;
      if (now >= notifyAt && !b.adminTodoAt && users().some(isAdminU)) { b.adminTodoAt = at; b.updatedAt = at; out.push({ b: b, what: 'admin', pend: pend }); }
      if (b.adminTodoAt && now >= workTime(notifyAt + H48) && !b.officeTodoAt) { b.officeTodoAt = at; b.updatedAt = at; out.push({ b: b, what: 'office', pend: pend }); }
    });
    return out;
  };
  checking = changes().then(function(cur){
    if (!due(JSON.parse(JSON.stringify(cur))).length) return [];   /* nothing to do: nothing written */
    var won = [];
    return mutate(K_CHG, function(list){ won = due(list); return won.length ? { list: list } : { skip: true, value: null }; }).then(function(){ return won; });
  }).then(function(won){
    (won || []).forEach(function(w){
      var b = w.b;
      if (w.what === 'close') { doneTodos(b.id); return; }
      var txt = batchText(b, w.pend);
      var who = w.what === 'admin' ? emails(users().filter(isAdminU)) : emails(users().filter(function(u){ return isOfficeU(u) || isEstU(u); }));
      if (!who.length) return;
      addTodo('PRICECHG_' + b.id + '_' + w.what, who, b, w.what === 'admin' ? txt : { title: txt.title, body: 'No admin has decided in 48 hours: the office and estimators may approve now. ' + txt.body });
      try { if (typeof W._gcNotify === 'function') W._gcNotify(who, { kind: 'approval', link: '#pricechanges', title: '💲 ' + txt.title, body: txt.body }); } catch (e) {}
    });
    return won;
  }).catch(function(e){ warn(e); }).then(function(r){ checking = null; return r; });
  return checking;
};

/* 🧾 a receipt → proposals */
PB.receiptRows = function(o){
  return ebRates().then(function(rb){
    return arr(o && o.lineItems).filter(function(it){ return s(it.name) && num(it.price) > 0; }).map(function(it){
      var qty = num(it.qty) || 1, unitP = r4(num(it.price)), m = matches(it.name, '', rb).slice(0, 4);
      return { name: s(it.name), qty: qty, price: unitP, options: m.map(function(x){ return { key: rbKey(x.row), desc: x.row.desc, cost: +x.row.cost || 0, unit: x.row.unit, score: +x.score.toFixed(3) }; }), pick: m[0] && m[0].score >= 0.5 ? rbKey(m[0].row) : '' };
    });
  });
};
PB.postReceipt = function(rows, meta){
  meta = meta || {};
  var props = rows.filter(function(r){ return r.use !== false && num(r.price) > 0; }).map(function(r){
    return { kind: 'receipt', name: r.name, unit: r.unit || 'EA', newCost: num(r.price), target: r.pick ? { key: r.pick } : { newRate: { desc: r.name, unit: 'per ' + unitOf(r.unit || 'EA'), cat: r.cat || 'General', type: 'material' } },
      source: { kind: 'receipt', vendor: s(meta.vendor), date: s(meta.date), file: s(meta.fileName), ref: s(meta.ref) } };
  });
  return PB.propose(props, { kind: 'receipt', label: 'Receipt · ' + (s(meta.vendor) || 'supplier') + (meta.date ? ' · ' + meta.date : '') });
};

/* ── the 💲 Price changes screen (a sheet, and ⚙ Admin's section) ── */
var CSS = '#gc-pc{position:fixed;inset:0;z-index:2147482500;background:rgba(15,23,42,.45);display:flex;align-items:flex-start;justify-content:center;overflow:auto;font:14px Inter,Arial,sans-serif}' +
  '#gc-pc .in{background:#fff;color:#111827;width:min(1100px,100%);margin:24px 12px;border-radius:14px;box-shadow:0 20px 60px rgba(0,0,0,.25)}#gc-pc .hd{display:flex;align-items:center;gap:10px;padding:14px 16px;border-bottom:1px solid #e5e7eb;position:sticky;top:0;background:#fff;border-radius:14px 14px 0 0}' +
  '#gc-pc .hd b{flex:1;font-size:17px}.gcpc-x{border:none;background:none;font-size:22px;cursor:pointer;min-width:40px;min-height:40px}.gcpc{padding:12px 16px;overflow-x:auto}.gcpc table{width:100%;border-collapse:collapse;font-size:13px;table-layout:fixed;min-width:760px}.gcpc th:nth-child(1){width:20%}.gcpc th:nth-child(2),.gcpc th:nth-child(3){width:9%}.gcpc th:nth-child(4){width:13%}.gcpc th:nth-child(6){width:17%}.gcpc td{overflow-wrap:anywhere}' +
  '.gcpc td.src{overflow:hidden}.gcpc td.src a.lnk{display:block;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;vertical-align:bottom}.gcpc td.dec button{display:block;width:100%;margin:0 0 4px;white-space:normal}' +
  '@media (max-width:700px){.gcpc table{min-width:0;table-layout:auto}.gcpc thead{display:none}.gcpc table,.gcpc tbody,.gcpc tr,.gcpc td{display:block;width:auto!important}.gcpc tr{border-bottom:1px solid #e5e7eb;padding:6px 0}.gcpc td{border:0;padding:3px 0}.gcpc td.dec button{display:inline-block;width:auto}}.gcpc th{text-align:left;font-size:11px;text-transform:uppercase;color:#6b7280;padding:6px;border-bottom:1px solid #e5e7eb}' +
  '.gcpc td{padding:7px 6px;border-bottom:1px solid #f1f5f9;vertical-align:top}.gcpc .up{color:#b91c1c;font-weight:700}.gcpc .dn{color:#15803d;font-weight:700}.gcpc .mut{color:#6b7280;font-size:12px}.gcpc .tag{display:inline-block;border-radius:999px;padding:1px 8px;font-size:11px;font-weight:700;background:#f3f4f6;color:#374151}' +
  '.gcpc .tag.low{background:#fee2e2;color:#991b1b}.gcpc .tag.ok{background:#dcfce7;color:#166534}.gcpc .tag.no{background:#f3f4f6;color:#6b7280}.gcpc button{border:1px solid #d1d5db;background:#f9fafb;border-radius:8px;padding:5px 10px;font:700 12.5px Inter,Arial,sans-serif;cursor:pointer;margin:1px}' +
  '.gcpc button.pri{background:#0e7490;border-color:#0e7490;color:#fff}.gcpc button:disabled{opacity:.45;cursor:default}.gcpc input[type=number]{width:90px;padding:4px 6px;border:1px solid #d1d5db;border-radius:6px}.gcpc .bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:0 0 10px}.gcpc .note{background:#fef3c7;color:#92400e;border-radius:8px;padding:8px 10px;margin:0 0 10px;font-size:13px}' +
  '@media (prefers-color-scheme: dark){:root:not([data-theme="light"]) #gc-pc .in,:root:not([data-theme="light"]) #gc-pc .hd{background:#1f2937;color:#e5e7eb}:root:not([data-theme="light"]) .gcpc td{border-color:#374151}:root:not([data-theme="light"]) .gcpc button{background:#374151;color:#e5e7eb;border-color:#4b5563}}';
function css(){ if (D.getElementById('gc-pc-css')) return; var st = D.createElement('style'); st.id = 'gc-pc-css'; st.textContent = CSS; D.head.appendChild(st); }
var UI = { show: 'pending', msg: '' };
function clip(t){ t = s(t); return t.length > 70 ? t.slice(0, 68) + '…' : t; }
function srcText(c){
  var x = c.source || {};
  if (c.kind === 'receipt') return 'Receipt · ' + esc(x.vendor || 'supplier') + (x.date ? ' · ' + esc(x.date) : '') + (x.ref && typeof W._gcOpenRef === 'function' ? ' · <a href="#" data-pc-ref="' + esc(x.ref) + '">receipt</a>' : x.file ? ' · ' + esc(x.file) : '');
  if (c.kind === 'planbuilder') return 'PlanBuilder';
  return 'Online · ' + (x.url ? '<a class="lnk" href="' + esc(x.url) + '" target="_blank" rel="noopener" title="' + esc(x.store || x.url) + '">' + esc(x.store || 'store') + '</a>' : esc(clip(x.store))) + (x.date ? ' · ' + esc(x.date) : '') +
    (x.confidence ? ' · <span class="tag' + (/low/i.test(x.confidence) ? ' low' : '') + '">' + (/low/i.test(x.confidence) ? 'low confidence — check' : esc(x.confidence) + ' confidence') + '</span>' : '') +
    (x.low != null && x.high != null ? ' <span class="mut">(' + money(x.low) + '–' + money(x.high) + ')</span>' : '');
}
function render(el){
  css(); el.className = 'gcpc';
  if (!PB.canView()) { el.innerHTML = '<div class="mut">Price changes are for admins, the office and estimators.</div>'; return; }
  el.innerHTML = '<div class="mut">Reading the price changes…</div>';
  changes().then(function(cur){
    var batches = cur.filter(function(x){ return x.type === 'batch'; }), all = cur.filter(function(x){ return x.type === 'change'; });
    var list = UI.show === 'pending' ? all.filter(function(c){ return c.status === 'pending'; }) : all.filter(function(c){ return c.status !== 'pending'; });
    list.sort(function(a, b){ return s(b.updatedAt).localeCompare(s(a.updatedAt)); });
    var canAny = batches.some(function(b){ return PB.canDecide(b); });
    var h = '';
    if (UI.msg) h += '<div class="note">' + esc(UI.msg) + '</div>';
    h += '<div class="bar"><button data-pc-tab="pending" class="' + (UI.show === 'pending' ? 'pri' : '') + '">Waiting (' + all.filter(function(c){ return c.status === 'pending'; }).length + ')</button><button data-pc-tab="done" class="' + (UI.show !== 'pending' ? 'pri' : '') + '">Price history (' + all.filter(function(c){ return c.status !== 'pending'; }).length + ')</button>' +
      '<span style="flex:1"></span><label style="font-weight:700;cursor:pointer"><input type="file" accept="image/*,application/pdf" data-pc-rcpt style="display:none">🧾 <u>Post a receipt</u></label>' +
      (UI.show === 'pending' && list.length && canAny ? '<button class="pri" data-pc-all>✓ Approve all shown</button>' : '') + '</div>';
    if (UI.show === 'pending' && !meAdmin()) h += '<div class="note">Admins decide first. ' + (canAny ? 'No admin decided in 48 hours: you may approve now.' : 'You can see every proposal and the price history; after 48 hours without an admin\'s decision the office and estimators may approve too.') + '</div>';
    h += '<div id="gc-pc-rcpt"></div>';
    if (!list.length) h += '<div class="mut" style="padding:14px;text-align:center">' + (UI.show === 'pending' ? 'No price changes waiting. Nothing changes a price until someone approves it here.' : 'No decisions yet.') + '</div>';
    else {
      h += '<table><thead><tr><th>Item</th><th>Old</th><th>New</th><th>Change</th><th>Source</th><th>' + (UI.show === 'pending' ? 'Decide' : 'Decision') + '</th></tr></thead><tbody>';
      list.slice(0, 400).forEach(function(c){
        var b = batchOf(cur, c.batchId), can = PB.canDecide(b), d = pcPrice(c.oldCost) == null || pcPrice(c.newCost) == null ? null : c.newCost - c.oldCost, pc = d == null ? null : Math.round(d / c.oldCost * 1000) / 10;   /* patch PMTEXTFIX */
        h += '<tr data-pc-id="' + esc(c.id) + '"><td><b>' + esc(c.name) + '</b><div class="mut">' + esc(c.unit) + (c.cat ? ' · ' + esc(c.cat) : '') + (c.target && c.target.newRate ? ' · new Rate Book item' : '') + '</div></td>' +
          '<td>' + (c.oldCost == null ? '<span class="tag no">no price yet</span>' : money(c.oldCost)) + '</td><td><b>' + money(c.decided && c.decided.new != null ? c.decided.new : c.newCost) + '</b></td>' +
          '<td>' + (d == null ? (pcPrice(c.newCost) == null ? '<span class="tag no">no price now</span>' : '→ ' + money(c.newCost)) : '<span class="' + (d > 0 ? 'up' : 'dn') + '">' + (d > 0 ? '▲ +' : '▼ ') + money(Math.abs(d)).replace('$', d > 0 ? '$' : '-$') + ' (' + (pc > 0 ? '+' : '') + pc + '%)</span>') + '</td>' +
          '<td class="mut src">' + srcText(c) + '</td><td class="dec">';
        if (c.status === 'pending') h += can ? '<button class="pri" data-pc-ok>✓ Approve</button><button data-pc-ed>✏ Edit then approve</button><button data-pc-no>✕ Reject</button>' : '<span class="mut">Admins decide' + (b && b.notifyAt ? ' until ' + new Date(Date.parse(b.notifyAt) + H48).toLocaleString() : '') + '</span>';
        else h += '<span class="tag ' + (c.status === 'approved' ? 'ok' : 'no') + '">' + esc(c.status) + '</span><div class="mut">' + esc(c.decided && c.decided.by || '') + (c.decided && c.decided.at ? ' · ' + esc(new Date(c.decided.at).toLocaleString()) : '') + (c.decided && c.decided.edited ? ' · edited' : '') + '</div>';
        h += '</td></tr>';
      });
      h += '</tbody></table>';
    }
    h += '<div class="mut" style="margin-top:10px">Labor is never changed here. Approved prices go into the Estimate Builder Rate Book (and so into PlanBuilder). Every decision is kept with who and when.</div>';
    el.innerHTML = h;
    el.onclick = function(e){
      var t = e.target; if (!t || !t.closest) return;
      var tab = t.closest('[data-pc-tab]'); if (tab) { UI.show = tab.getAttribute('data-pc-tab'); UI.msg = ''; render(el); return; }
      var ref = t.closest('[data-pc-ref]'); if (ref) { e.preventDefault(); try { W._gcOpenRef(ref.getAttribute('data-pc-ref')); } catch (x) {} return; }
      var row = t.closest('[data-pc-id]'), id = row && row.getAttribute('data-pc-id');
      var fin = function(r){ UI.msg = r && r.ok ? '' : ('Not changed: ' + ((r && r.why) || 'try again')); render(el); };
      if (t.closest('[data-pc-ok]')) { t.disabled = true; PB.decide(id, 'approve').then(fin); return; }
      if (t.closest('[data-pc-no]')) { t.disabled = true; PB.decide(id, 'reject').then(fin); return; }
      if (t.closest('[data-pc-ed]')) {
        var cell = t.parentNode, c0 = all.filter(function(x){ return x.id === id; })[0];
        cell.innerHTML = '<input type="number" step="0.01" min="0" value="' + (c0 ? c0.newCost : '') + '" data-pc-val> <button class="pri" data-pc-save>✓ Approve this price</button>';
        var inp = cell.querySelector('[data-pc-val]'); inp.focus();
        cell.querySelector('[data-pc-save]').onclick = function(){ PB.decide(id, 'approve', inp.value).then(fin); };
        return;
      }
      if (t.closest('[data-pc-all]')) { t.disabled = true; PB.approveAll(list.filter(function(c){ return PB.canDecide(batchOf(cur, c.batchId)); }).map(function(c){ return c.id; })).then(function(rs){ var bad = rs.filter(function(r){ return !r || !r.ok; }).length; UI.msg = bad ? bad + ' not approved' : ''; render(el); }); }
    };
    var fi = el.querySelector('[data-pc-rcpt]'); if (fi) fi.onchange = function(){ var f = fi.files && fi.files[0]; if (f) receiptUI(el.querySelector('#gc-pc-rcpt'), f, function(){ render(el); }); };
  });
}
function receiptUI(box, file, done){
  box.innerHTML = '<div class="note">🔍 Reading the receipt…</div>';
  var reader = W._gcAUTAI && W._gcAUTAI.readReceipt;
  if (typeof reader !== 'function') { box.innerHTML = '<div class="note">The receipt reader is not on this page.</div>'; return; }
  var stored = typeof W._gcStoreFile === 'function' ? Promise.resolve(W._gcStoreFile(file, { kind: 'receipt', name: file.name })).then(function(m){ return (m && m.ref) || ''; }, function(){ return ''; }) : Promise.resolve('');
  Promise.all([reader(file), stored]).then(function(r){
    var o = r[0] || {}, ref = r[1];
    return PB.receiptRows(o).then(function(rows){
      if (!rows.length) { box.innerHTML = '<div class="note">No line items with a price were read from this receipt.</div>'; return; }
      var h = '<div class="note">🧾 <b>' + esc(o.vendor || 'Receipt') + '</b>' + (o.date ? ' · ' + esc(o.date) : '') + ' — pick the Rate Book item for each line (or a new item), check the unit price, then add them to the list below.</div><table><thead><tr><th>Use</th><th>Receipt line</th><th>Rate Book item</th><th>Unit price</th></tr></thead><tbody>';
      rows.forEach(function(x, i){
        h += '<tr><td><input type="checkbox" data-rc-use="' + i + '" checked></td><td>' + esc(x.name) + (x.qty > 1 ? ' <span class="mut">× ' + x.qty + '</span>' : '') + '</td><td><select data-rc-pick="' + i + '"><option value="">➕ New item: ' + esc(x.name) + '</option>' +
          x.options.map(function(op){ return '<option value="' + esc(op.key) + '"' + (op.key === x.pick ? ' selected' : '') + '>' + esc(op.desc) + ' — now ' + money(op.cost) + ' ' + esc(op.unit) + '</option>'; }).join('') + '</select></td><td><input type="number" step="0.01" value="' + x.price + '" data-rc-price="' + i + '"></td></tr>';
      });
      h += '</tbody></table><div class="bar" style="margin-top:8px"><button class="pri" data-rc-add>Add to 💲 Price changes</button></div>';
      box.innerHTML = h;
      box.querySelector('[data-rc-add]').onclick = function(){
        rows.forEach(function(x, i){ x.use = box.querySelector('[data-rc-use="' + i + '"]').checked; x.pick = box.querySelector('[data-rc-pick="' + i + '"]').value; x.price = num(box.querySelector('[data-rc-price="' + i + '"]').value); });
        PB.postReceipt(rows, { vendor: o.vendor, date: o.date, fileName: file.name, ref: ref }).then(function(res){ UI.show = 'pending'; UI.msg = res && res.n ? res.n + ' price' + (res.n > 1 ? 's' : '') + ' from the receipt are waiting below' + (meAdmin() ? ' — approve them here.' : ' for an admin.') : 'Nothing from the receipt changes a price.'; done(); });
      };
    });
  }, function(e){ box.innerHTML = '<div class="note">Could not read the receipt: ' + esc(e && e.message || e) + '</div>'; });
}
PB.openPriceChanges = function(){
  css(); var o = D.getElementById('gc-pc'); if (o) o.remove();
  o = D.createElement('div'); o.id = 'gc-pc'; o.setAttribute('data-gc-keep', '1');
  o.innerHTML = '<div class="in" role="dialog" aria-label="Price changes"><div class="hd"><b>💲 Price changes</b><button class="gcpc-x" aria-label="Close" data-pc-close>✕</button></div><div id="gc-pc-body"></div></div>';
  o.addEventListener('click', function(e){ if (e.target === o || (e.target.closest && e.target.closest('[data-pc-close]'))) o.remove(); });
  D.body.appendChild(o); render(o.querySelector('#gc-pc-body'));
  return o;
};
function paintAll(){ var b = D.getElementById('gc-pc-body'); if (b) render(b); var a = D.getElementById('gc-pc-adm'); if (a) render(a); paintRB(); }
PB.render = render;

/* the door in the Estimate Builder's Rate Book (and its count) */
var pendN = 0;
function paintRB(){
  try {
    var t = D.getElementById('tab-rates'); if (!t || !PB.canView()) return;
    var b = D.getElementById('gc-pc-rb');
    if (!b) { b = D.createElement('button'); b.id = 'gc-pc-rb'; b.type = 'button'; b.className = 'btn'; b.style.cssText = 'margin:0 0 8px;font-weight:700'; b.onclick = function(){ PB.openPriceChanges(); }; t.insertBefore(b, t.firstChild); }
    b.textContent = '💲 Price changes' + (pendN ? ' (' + pendN + ' waiting)' : '');
  } catch (e) {}
}
function count(){ return changes().then(function(c){ pendN = c.filter(function(x){ return x.type === 'change' && x.status === 'pending'; }).length; paintRB(); return pendN; }); }
try { if (typeof renderRB === 'function') { var _rb0 = renderRB; renderRB = function(){ var r = _rb0.apply(this, arguments); paintRB(); return r; }; } } catch (e) { warn(e); }
try { if (typeof W._gcAdmAddSection === 'function') W._gcAdmAddSection({ id: 'pricechg', after: 'security', ic: '💲', t: 'Price changes', d: 'Online prices and receipts waiting for approval; the price history', count: function(){ return pendN; }, render: function(el){ var d = D.createElement('div'); d.id = 'gc-pc-adm'; el.innerHTML = ''; el.appendChild(d); render(d); } }); } catch (e) { warn(e); }
W.addEventListener('hashchange', function(){ if (/^#pricechanges\b/.test(location.hash) && PB.canView()) PB.openPriceChanges(); });

/* ── the Estimate Builder: an estimate made from a plan ── */
/* a person's edit of a PlanBuilder line is stamped (who, when) so the plan never overwrites it */
/* a PlanBuilder line a person deletes in the builder is recorded as deleted right away (on the estimate record too) */
try {
  if (typeof dl === 'function' && !dl.__pbest) {
    var _dl0 = dl;
    dl = function(id){
      var l0 = null; try { l0 = lines.find(function(x){ return x.id === id; }) || null; } catch (e) {}
      var r = _dl0.apply(this, arguments);
      try {
        if (l0 && l0.pb && !lines.some(function(x){ return x.id === id; })) {
          var sl = openSlots[activeSlot], eid = sl && (sl._savedEstId || sl._draftId);
          if (eid) {
            var d = { key: l0.pb.key, desc: l0.desc, at: nowIso(), by: meName() };
            DELS[eid] = arr(DELS[eid]).filter(function(x){ return x.key !== d.key; }).concat([d]);
            var e = estimates.filter(function(x){ return x.id === eid; })[0];
            if (e) { e.pbDeleted = arr(e.pbDeleted).filter(function(x){ return x.key !== d.key; }).concat([d]); e.lines = lines.slice(); e.savedAt = e.updatedAt = nowIso(); try { saveEstLocal(); } catch (x) {} }
          }
        }
      } catch (e) {}
      return r;
    };
    dl.__pbest = true;
  }
} catch (e) { warn(e); }
try {
  if (typeof loadEst === 'function' && !loadEst.__pbhand) {   /* patch PLANHAND */
    var _le0 = loadEst;
    loadEst = function(id){
      var r = _le0.apply(this, arguments);
      try { var e = estimates.find(function(x){ return x && x.id === id; }), sl = openSlots[activeSlot]; if (e && sl && sl._savedEstId === id) { sl.pbRev = +e.pbRev || 0; sl.pbBase = baseOf(sl.lines); } } catch (e) {}
      return r;
    };
    for (var _lk in _le0) loadEst[_lk] = _le0[_lk];
    loadEst.__pbhand = true;
  }
  if (typeof ul === 'function' && !ul.__pbest) {
    var _ul0 = ul;
    ul = function(id, f, v){
      var r = _ul0.apply(this, arguments);
      try { var l = lines.find(function(x){ return x.id === id; }); if (l && l.pb && FIELDS.indexOf(f) >= 0) { l.pbEdited = l.pbEdited || {}; l.pbEdited[f] = { at: nowIso(), by: meName() }; } } catch (e) {}
      return r;
    };
    ul.__pbest = true;
  }
} catch (e) { warn(e); }
/* 📐 Open plan on the open estimate */
function banner(){
  try {
    if (!ebReady()) return;
    var sl = openSlots[activeSlot], e = sl && estimates.filter(function(x){ return x.id === sl._savedEstId; })[0], w = D.getElementById('est-lines');
    var old = D.getElementById('gc-pb-banner');
    if (!e || !e.fromPlan || !w) { if (old) old.remove(); return; }
    if (!old) { old = D.createElement('div'); old.id = 'gc-pb-banner'; old.style.cssText = 'display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:0 0 8px;padding:8px 10px;border:1px solid #0e7490;border-radius:8px;font-size:12.5px'; w.parentNode.insertBefore(old, w); }
    var T = e.pbTotals || {}, same = T.planBuilder != null && Math.abs((+e.totalCharge || 0) - T.planBuilder) < 0.01;
    var kept = arr(e.lines).filter(function(l){ return l.pb && l.pbEdited && Object.keys(l.pbEdited).length; }).length;
    old.innerHTML = '<b>📐 From PlanBuilder: ' + esc(e.pbPlanName || '') + '</b><span>It follows the plan; what you change here is kept' + (kept ? ' (' + kept + ' line' + (kept > 1 ? 's' : '') + ' changed here)' : '') + '. PlanBuilder total ' + money(T.planBuilder) + (same ? ' ✓ same' : '') + '.' + (arr(e.pbArchived).length ? ' ' + arr(e.pbArchived).length + ' archived line(s).' : '') + '</span><span style="flex:1"></span><button type="button" class="btn" data-pb-openplan>📐 Open plan</button>';
    old.querySelector('[data-pb-openplan]').onclick = function(){ PB.openPlan(e.fromPlan, e.pid || e.leadId); };
  } catch (x) {}
}
try { if (typeof renderLines === 'function' && !renderLines.__pbest) { var _rl0 = renderLines; renderLines = function(){ var r = _rl0.apply(this, arguments); banner(); return r; }; renderLines.__pbest = true; } } catch (e) { warn(e); }
D.addEventListener('click', function(e){ var b = e.target && e.target.closest && e.target.closest('[data-pb-openplan-id]'); if (!b) return; e.stopPropagation(); PB.openPlan(b.getAttribute('data-pb-openplan-id'), b.getAttribute('data-pb-pid')); }, true);

/* ── what a PlanBuilder without the CRM open left in this browser ── */
var draining = false;
PB.drain = function(){
  if (draining) return Promise.resolve(0);
  var q; try { q = JSON.parse(localStorage.getItem(OUTBOX) || '[]'); } catch (e) { q = []; }
  if (!Array.isArray(q) || !q.length) return Promise.resolve(0);
  draining = true;
  try { localStorage.setItem(OUTBOX, '[]'); } catch (e) {}
  return q.reduce(function(p, it){
    return p.then(function(){
      if (it.op === 'savePlan') return PB.savePlan(it.rec);
      if (it.op === 'setPrice') return PB.setPrice(it.msg);
      if (it.op === 'propose') return PB.propose(arr(it.changes));
    }).catch(function(e){ warn(e); });
  }, Promise.resolve()).then(function(){ draining = false; return q.length; });
};
W.addEventListener('storage', function(e){ if (e && e.key === OUTBOX && e.newValue && e.newValue !== '[]') later(PB.drain, 50); });

/* ── when the CRM opens and comes back into view (no timer) ── */
function signed(){ return !!authEmail() && !!(W._crm && arr(W._crm.users).length); }
var started = false;
function wake(){
  if (!signed()) return;
  PB.drain();
  if (PB.canView() || meAdmin()) { PB.loadOnline().then(function(){ return PB.check(); }).then(count); }
  else PB.check();
  if (!started) {
    started = true;
    try { var q = new URLSearchParams(location.search); var id = q.get('pbest'); if (id) PB.openEstimate(id); } catch (e) {}
    if (/^#pricechanges\b/.test(location.hash) && PB.canView()) PB.openPriceChanges();
  }
}
D.addEventListener('visibilitychange', function(){ if (!D.hidden) wake(); });
/* once at start-up: wait for the sign-in and the first pull (reads nothing meanwhile) */
var T0 = Date.now();
(function first(n){ var busy = false; try { busy = typeof W._gcPullBusy === 'function' && W._gcPullBusy(); } catch (e) {} if (signed() && (!busy || Date.now() - T0 > 60000) && Date.now() - T0 > 4000) return wake(); if (n < 150) later(function(){ first(n + 1); }, 1000); })(0);
PB.wake = wake; PB.ebReady = ebReady;
try { console.log('[GC] 📐 PlanBuilder ↔ 🧮 Estimate Builder + 💲 Price changes (patch PBEST) — _gcPBEST'); } catch (e) {}
})();
</script>
