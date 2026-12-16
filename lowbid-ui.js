/* patch LOWBID — the CRM page side (index.html loads it after /lowbid-core.js; tools/patch_LOWBID.py). Staff only, prices staff only.
   Owner 12/15: "We were way too low on a couple trades on some bids and we have to be able to notice when we are low when we do manual
   bids somehow".
   • 📉 Low-bid check in the Estimate Builder (under the totals): live as numbers change (debounced, on this page only — no cloud timer),
     per trade + the estimate total vs. the same trade on past estimates of the same job type (median, usual 25th–75th range), the lowest
     real sub bid (+ the job type's markup), the internal plan-builder / auto-estimate number (second opinion), and $0 / missing trades
     similar jobs always have. Fewer than 3 comparable jobs → "Not enough history" (never a guess).
   • A warning sheet (never a block) before 📤 Send estimate, before an estimate is set to Submitted, and when a bid amount is typed by
     hand (🧮 Estimating → ✅ Bid submitted, or a lead set to Submitted): "Send anyway" asks for a short reason, kept on the estimate /
     lead (who, when, which flags) in lowBidLog.
   • 🔎 Check past bids (owners / executives (admin role) and estimators — by role): pick any past estimate → the same per-trade table,
     to see which trades were low and by how much; the thresholds can be tried there and (admins) saved for everyone.
   History comes only from what the page already holds: window._crm.estimates + the builder's saved estimates (won / signed jobs; sent
   bids when ticked), the jobs / leads they belong to (job type, size), and — for finished jobs — actual costs from window._crm.expenses.
   Never changes a number, never invents a price, nothing reaches a customer. No alert / confirm / prompt.
   API: window._gcLowBid = { check(), checkEst(est), gate(ctx, go), gateManual({ lead, amount, action }, go), openPast(id), onSave(est, slot),
        history(), loadSubBids(), paint(), state } */
(function(W, D){
'use strict';
if (W._gcLowBid) return;
var C = W.GCLowBid; if (!C) return;
var MARK = '__GC_PATCH_LOWBID__';
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
var CT = W.__GC_NATIVE_CLEARTIMEOUT__ || W.clearTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x != null; }) : []; }
function num(v){ if (typeof v === 'number') return isFinite(v) ? v : 0; var n = parseFloat(s(v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC LOWBID]', e && e.message || e); } catch (x) {} }
function nowIso(){ return new Date().toISOString(); }
var money = C.money;
function crm(){ return W._crm || {}; }

/* ── who (by ROLE, never by name) ── */
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function meU(){ var e = myEmail(); return arr(crm().users).filter(function(u){ return u && e && low(u.email) === e && u.active !== false; })[0] || null; }
function roleTxt(){ var u = meU(); return low(u ? [u.role, u.title, u.profile].map(s).join(' ') : ''); }
function isAdmin(){ try { if (W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return true; } catch (e) {} return /\b(admin|owner|executive)\b/.test(roleTxt()); }
function isEstimator(){ return /estimat/.test(roleTxt()); }
function isOffice(){ try { if (W._gcIsOfficeFull && W._gcIsOfficeFull()) return true; } catch (e) {} return /^office/.test(roleTxt()); }
function isPM(){ return /project\s*manager|\bpm\b|\bapm\b/.test(roleTxt()); }
function staff(){ return /@grayco-cs\.com$/.test(myEmail()) || !!meU(); }
function canSee(){ return staff() && (isAdmin() || isEstimator() || isOffice() || isPM()); }
function canPast(){ return isAdmin() || isEstimator(); }
function myName(){ var u = meU(); return s(u && u.name) || myEmail() || 'GrayCo staff'; }

/* ── the builder's own globals (classic-script lets of the Estimate Builder) ── */
/* eslint-disable no-undef */
function G(name){ try { switch (name) {
  case 'lines': return typeof lines !== 'undefined' && Array.isArray(lines) ? lines : null;
  case 'estimates': return typeof estimates !== 'undefined' && Array.isArray(estimates) ? estimates : [];
  case 'slot': return (typeof openSlots !== 'undefined' && typeof activeSlot !== 'undefined' && openSlots) ? openSlots[activeSlot] : null;
  case 'settings': return typeof settings !== 'undefined' ? settings : null;
  case 'project': return typeof _gcLinkedProject === 'function' ? _gcLinkedProject() : null;
} } catch (e) {} return null; }
function lineCharge0(l){ try { return typeof lineCharge === 'function' ? lineCharge(l) : null; } catch (e) { return null; } }
/* eslint-enable no-undef */
function builderOpen(){ var el = D.getElementById('est-summary'); return !!(el && G('lines') && (W.__GC_EST_BUILDER_OPEN__ || el.getClientRects().length)); }

/* ── thresholds: the constants block in lowbid-core.js, overridden by what an Admin saved (builder settings) / is trying now ── */
var TRY = null;
function savedCfg(){ var st = G('settings'); return (st && st.lowBid) || null; }
function cfgNow(){ return C.cfg(Object.assign({}, savedCfg() || {}, TRY || {})); }

/* ── the records the page holds ── */
function byId(list){ var o = {}; arr(list).forEach(function(x){ if (x && x.id != null) o[s(x.id)] = x; }); return o; }
function tomb(id){ try { return typeof W._gcIsTombstoned === 'function' && W._gcIsTombstoned('estimates', id); } catch (e) { return false; } }
/* every estimate this page has seen (CRM list, the builder's list, this device's store): a list that is briefly empty while the page
   reloads it never empties the history */
var SEEN = {}, WARM = false;
function warm(){ if (WARM) return; WARM = true; try { if (W.idbGet) Promise.resolve(W.idbGet('estimates')).then(function(L){ arr(L).forEach(seen1); HC.sig = ''; }, function(){}); } catch (e) {} }
function seen1(e){ if (!e || !e.id) return; var k = s(e.id), x = SEEN[k]; if (!x || s(e.savedAt || e.updatedAt) >= s(x.savedAt || x.updatedAt)) SEEN[k] = e; }
function allEsts(){
  warm();
  arr(crm().estimates).concat(G('estimates')).forEach(seen1);
  var o = SEEN;
  return Object.keys(o).map(function(k){ return o[k]; }).filter(function(e){ return !e._isDraft && !e.deleted && !tomb(e.id); });
}
var SUMC = typeof WeakMap === 'function' ? new WeakMap() : null;
function sumOf(e){ var x = SUMC && SUMC.get(e); if (x) return x; x = C.summarize(e); if (SUMC) SUMC.set(e, x); return x; }
var WON_RX = /\b(won|signed|accepted|awarded|contract(ed)?|sold)\b/, LOST_RX = /\b(lost|declin|reject|void|cancel|no bid|dead)/;
var JOBWON_RX = /\b(won|signed|contract|active|in[ _-]?progress|complete|completed|closed|awarded|finished|paid)\b/, DONE_RX = /\b(complete|completed|closed|finished|paid)\b/;
function sfOf(){ for (var i = 0; i < arguments.length; i++) { var o = arguments[i]; if (!o) continue; var v = num(o.lowBidSF) || num(o.sqft) || num(o.sqFt) || num(o.sf) || num(o.areaSqft) || num(o.squareFeet) || num(o.buildingSF); if (v > 0) return v; } return 0; }
function fineOf(e, p, l){ return s((p && (p.type || p.jobType || p.projectType)) || (l && (l.projectType || l.type)) || (e && (e.subType || e.jobType))); }
function broadOf(e, p, l){ return C.broadOf(s(e && e.jobType) || fineOf(e, p, l)); }
function subTradeByName(){ var o = {}; arr(crm().subs).forEach(function(x){ if (x && x.name) o[low(x.name)] = s(x.trade || (Array.isArray(x.trades) ? x.trades[0] : '')); }); return o; }
function actualOf(pid, subs){
  var T = {}, tot = 0;
  arr(crm().expenses).forEach(function(x){
    if (!x || s(x.pid) !== pid || /reject|denied|void/i.test(s(x.status))) return;
    var a = Math.abs(num(x.amt != null ? x.amt : x.amount)); if (!(a > 0)) return; tot += a;
    var t = s(x.trade) ? C.trade(x.trade, '') : C.trade(x.cat, x.desc);
    if (t === 'General' || /^(subcontractor|materials?|supplies|equipment|labor|payroll|fuel|tools?)$/i.test(t)) { var st = subs[low(x.vendor || x.sub)]; t = st ? C.trade(st, '') : ''; }
    if (t && t !== 'General') T[t] = (T[t] || 0) + a;
  });
  return tot > 0 ? { trades: T, total: Math.round(tot * 100) / 100 } : null;
}
var HC = { sig: '', list: null };
function history(){
  var E = allEsts(), P = byId(crm().projects), Lz = byId(crm().leads), X = arr(crm().expenses);
  var sig = E.length + ':' + E.reduce(function(a, e){ var t = s(e.savedAt || e.updatedAt); return t > a ? t : a; }, '') + ':' + Object.keys(P).length + ':' + Object.keys(Lz).length + ':' + X.length + ':' + arr(crm().projects).reduce(function(a, p){ return a + s(p && p.status).length; }, 0);
  if (HC.list && HC.sig === sig) return HC.list;
  var subs = subTradeByName(), out = [], usedLead = {};
  E.forEach(function(e){
    var p = P[s(e.pid || e.jobId)] || null, l = Lz[s(e.leadId || e.estinLeadId)] || null, st = low(e.status);
    var lost = LOST_RX.test(st) || e.lost === true;
    var won = !lost && (WON_RX.test(st) || e.won === true || e.winner === true || e._winner === true || !!e.signedAt || !!e.acceptedAt
      || (p && JOBWON_RX.test(low(p.status || p.stage)) && (!s(p.bidEstId) || s(p.bidEstId) === s(e.id)) && !LOST_RX.test(low(p.status)))
      || (l && /\bwon\b/.test(low(l.stage || l.bidStatus)) && (!s(l.bidEstId) || s(l.bidEstId) === s(e.id))));
    var sent = !lost && (/\b(sent|submitted|bid)\b/.test(st) || !!e.sentAt || !!e._sentAt);
    var sm = sumOf(e); if (!(sm.total > 0)) return;
    if (l) usedLead[s(l.id)] = 1;
    out.push({ id: s(e.id), name: s(e.name || e.num) || 'Estimate', date: s(e.date || e.savedAt).slice(0, 10), pid: s(p ? p.id : e.pid), leadId: s(l ? l.id : e.leadId),
      broad: broadOf(e, p, l), fine: fineOf(e, p, l), sf: sfOf(e, p, l), won: won, sent: sent, lost: lost, status: s(e.status),
      trades: sm.trades, total: sm.total, actual: p && DONE_RX.test(low(p.status || p.stage)) ? actualOf(s(p.id), subs) : null });
  });
  /* a won lead with only a typed bid amount (no estimate) counts for the TOTAL only */
  arr(crm().leads).forEach(function(l){
    if (!l || usedLead[s(l.id)] || !/\bwon\b/.test(low(l.stage || l.bidStatus))) return;
    var a = num(l.bidAmount); if (!(a > 0)) return;
    out.push({ id: 'lead:' + s(l.id), name: s(l.name) || 'Lead', date: s(l.wonAt || l.date).slice(0, 10), pid: '', leadId: s(l.id), broad: C.broadOf(s(l.projectType || l.type)), fine: s(l.projectType || l.type),
      sf: sfOf(l), won: true, sent: true, trades: {}, total: a, actual: null });
  });
  HC.sig = sig; HC.list = out; return out;
}

/* ── sub bids (staff only): what the page already loaded (📢 Bid items, this check's own ↧ Load) ── */
var SB = {};   // bid job id → [bids]
function estTypes(){ return W._gcEstTypes || null; }
function matchJob(j, o){ return !!(j && !j.deleted && ((o.leadId && s(j.crmLeadId) === o.leadId) || (o.pid && (s(j.crmProjectId) === o.pid || s(j.pid) === o.pid || s(j.crmPid) === o.pid)) || (o.id && s(j.crmEstId) === o.id) || (o.project && s(o.project.bidJobId) === s(j.id)))); }
function jobIdsFor(o){
  var ids = {};
  arr(o.lines).forEach(function(l){ if (l && l.bidItem && s(l.bidItem.jobId)) ids[s(l.bidItem.jobId)] = 1; });
  if (s(o.bidJobId)) ids[s(o.bidJobId)] = 1;
  try { var BP = W._gcBidPost, list = BP && typeof BP.jobsNow === 'function' ? BP.jobsNow() : [];
    arr(list).forEach(function(j){ if (matchJob(j, o)) ids[s(j.id)] = 1; }); } catch (e) {}
  return Object.keys(ids);
}
function subBidsFor(o){
  var out = [], ET = estTypes(), loaded = (ET && ET.bids && ET.bids.state && ET.bids.state.bids) || {};
  jobIdsFor(o).forEach(function(id){ arr(loaded[id]).concat(arr(SB[id])).forEach(function(b){ if (b && num(b.amount) > 0 && !b.withdrawn && !(Number(b.quotesToSort) > 0) /* patch BIDPATH BIDPRICE: quotes still to sort are not compared */ && !/withdraw|declin/i.test(s(b.status))) out.push({ trade: s(b.trade), amount: num(b.leveledTotal) || num(b.amount), company: s(b.company || b.sub), id: s(b.id) }); }); });
  var seen = {}; return out.filter(function(b){ var k = b.id || (b.trade + '|' + b.company + '|' + b.amount); if (seen[k]) return false; seen[k] = 1; return true; });
}
function fn(path, body){
  try { if (W._gcSys && typeof W._gcSys.fn === 'function') return W._gcSys.fn(path, body); } catch (e) { warn(e); }
  return W.fetch('/.netlify/functions/' + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ if (!r.ok) throw new Error(j.error || ('The server answered ' + r.status)); return j; }); });
}
/* a person's tap only (never on a timer): find the bid job(s) and read their sub bids once */
function loadSubBids(o){
  o = o || curCtx();
  var BP = W._gcBidPost, find = BP && typeof BP.jobs === 'function' ? Promise.resolve(BP.jobs(false)).catch(function(){ return []; }) : Promise.resolve([]);
  return find.then(function(list){
    var ids = jobIdsFor(o);
    arr(list).forEach(function(j){ if (matchJob(j, o) && ids.indexOf(s(j.id)) < 0) ids.push(s(j.id)); });
    if (!ids.length) return { ok: true, n: 0, none: true };
    return Promise.all(ids.map(function(id){ return fn('bid-hub?subbids=' + encodeURIComponent(id)).then(function(r){ SB[id] = arr(r && r.bids); return SB[id].length; }, function(){ return 0; }); }))
      .then(function(ns){ return { ok: true, n: ns.reduce(function(a, b){ return a + b; }, 0) }; });
  });
}

/* ── the job type's markup on a sub bid (the type's target margin) ── */
function markupFor(type){ try { var ET = estTypes(), c = ET && ET.cfg ? ET.cfg(type) : null, t = num(c && c.target); if (t > 0 && t < 95) return Math.round(1e4 / (1 - t / 100)) / 1e4; } catch (e) {} return 0; }

/* ── the internal second opinion: the plan-builder total, and another internal (plan builder / auto) estimate on the same job ── */
var OPIN = [];
function opinionFor(o){
  var res = { trades: {}, total: 0, label: '' };
  try { var e = o.est; if (e && e.pbTotals && num(e.pbTotals.planBuilder) > 0 && Math.abs(num(e.pbTotals.planBuilder) - num(o.total)) > 0.5) { res.total = num(e.pbTotals.planBuilder); res.label = 'plan builder total'; } } catch (x) {}
  try {
    var other = allEsts().filter(function(e){ return e && s(e.id) !== s(o.id) && ((o.pid && s(e.pid) === o.pid) || (o.leadId && s(e.leadId) === o.leadId)) && /plan\s*builder|planbuilder|auto|takeoff|\bai\b|draft estimate/i.test(s(e.source) + ' ' + s(e.createdFrom) + ' ' + s(e.name)); })
      .sort(function(a, b){ return s(b.savedAt).localeCompare(s(a.savedAt)); })[0];
    if (other) { var sm = sumOf(other); Object.keys(sm.trades).forEach(function(t){ res.trades[t] = sm.trades[t].amt; }); if (!res.total) res.total = sm.total; res.label = res.label || ('internal estimate “' + s(other.name || other.id) + '”'); }
  } catch (x) {}
  OPIN.forEach(function(f){ try { var r = f(o); if (r && typeof r === 'object') { Object.assign(res.trades, r.trades || {}); if (num(r.total) > 0) res.total = num(r.total); if (r.label) res.label = s(r.label); } } catch (x) { warn(x); } });
  return res.total > 0 || Object.keys(res.trades).length ? res : null;
}

/* ── the estimate open in the builder ── */
function curCtx(){
  var sl = G('slot') || {}, L = G('lines') || [], p = G('project');
  var estId = s(sl._savedEstId || sl._draftId), est = estId ? allEsts().concat(G('estimates')).filter(function(e){ return e && s(e.id) === estId; })[0] || null : null;
  var leadId = s(sl.leadId || (est && (est.leadId || est.estinLeadId)) || (p && p.leadId)), lead = leadId ? byId(crm().leads)[leadId] || null : null;
  var type = s((D.getElementById('ej-type') || {}).value) || s(est && est.jobType);
  var sm = C.summarize({ lines: L }, function(l){ var v = lineCharge0(l); return v == null ? C.summarize({ lines: [l] }).lineSum : v; });
  var sf = num(sl.lowBidSF) || sfOf(est, p, lead);
  return { id: estId || 'open', est: est, lines: L, pid: s(p && p.id) || s(est && est.pid), leadId: leadId, lead: lead, project: p, bidJobId: s(sl.bidJobId || (est && est.bidJobId)),
    broad: C.broadOf(type || fineOf(est, p, lead)), fine: fineOf(est, p, lead) || type, type: type, sf: sf, trades: sm.trades, total: sm.lineSum, name: s((D.getElementById('ej-name') || {}).value) || s(est && est.name) };
}
function ctxOfEst(e){
  var P = byId(crm().projects), Lz = byId(crm().leads), p = P[s(e.pid || e.jobId)] || null, l = Lz[s(e.leadId || e.estinLeadId)] || null, sm = sumOf(e);
  return { id: s(e.id), est: e, lines: arr(e.lines), pid: s(p ? p.id : e.pid), leadId: s(l ? l.id : e.leadId), lead: l, project: p, bidJobId: s(e.bidJobId), broad: broadOf(e, p, l), fine: fineOf(e, p, l), type: s(e.jobType),
    sf: sfOf(e, p, l), trades: sm.trades, total: sm.total, name: s(e.name || e.num) || 'Estimate' };
}
function run(o, extra){
  var h = history();
  return C.check(o, Object.assign({ history: h, subBids: subBidsFor(o), markup: markupFor(o.type || o.broad), opinion: opinionFor(o), cfg: cfgNow() }, extra || {}));
}
function isOpenEst(e){ var sl = G('slot'); return !!(e && sl && builderOpen() && (s(sl._savedEstId) === s(e.id) || s(sl._draftId) === s(e.id))); }
function checkEst(e){ return run(isOpenEst(e) ? curCtx() : ctxOfEst(e)); }

/* ── shared drawing ── */
function css(){
  if (D.getElementById('gc-lb-css')) return;
  var st = D.createElement('style'); st.id = 'gc-lb-css';
  st.textContent = '.gc-lb{margin:10px 0;border:1px solid #d9dcdf;border-radius:10px;background:#fff;color:#1f2326;font:13px system-ui,-apple-system,sans-serif;overflow:hidden}'
    + '.gc-lb .hd{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:8px 10px;background:#f6f6f4;border-bottom:1px solid #e4e6e8}.gc-lb .hd b{font-size:13.5px}'
    + '.gc-lb .pill{border-radius:99px;padding:2px 9px;font-weight:700;font-size:11.5px;white-space:nowrap}.gc-lb .p-ok{background:#e3f4e8;color:#17663a}.gc-lb .p-warn,.gc-lbm .p-warn{background:#fff0d6;color:#8a4b00}.gc-lb .p-strong,.gc-lbm .p-strong{background:#fde3e0;color:#a3261b}.gc-lb .p-thin,.gc-lbm .p-thin{background:#eef0f1;color:#4d5458}'
    + '.gc-lb .sz{display:flex;gap:4px;align-items:center;font-size:12px;color:#555c61}.gc-lb .sz input{width:86px;padding:4px 6px;border:1px solid #c9ced2;border-radius:6px;font:13px inherit}'
    + '.gc-lb button,.gc-lbm button{border:1px solid #c9ced2;background:#fff;color:#1f2326;border-radius:7px;padding:5px 10px;font:600 12px system-ui,sans-serif;cursor:pointer;min-height:30px}'
    + '.gc-lb button:focus-visible,.gc-lbm button:focus-visible,.gc-lbm input:focus-visible,.gc-lbm textarea:focus-visible{outline:2px solid #2a7a4b;outline-offset:2px}'
    + '.gc-lb .fl{padding:6px 10px;border-top:1px solid #eceef0;display:flex;gap:8px;align-items:flex-start}.gc-lb .fl:first-child{border-top:0}.gc-lb .mk{flex:none;width:18px}.gc-lb .tx{flex:1;min-width:0;overflow-wrap:anywhere}'
    + '.gc-lb .bd{padding:4px 0}.gc-lb .mut,.gc-lbm .mut{color:#5d6468;font-size:12px}.gc-lb .tw,.gc-lbm .tw{overflow-x:auto;-webkit-overflow-scrolling:touch}'
    + '.gc-lb table,.gc-lbm table{width:100%;border-collapse:collapse;font-size:12px}.gc-lb th,.gc-lb td,.gc-lbm th,.gc-lbm td{border-top:1px solid #eceef0;padding:5px 6px;text-align:left;vertical-align:top;white-space:nowrap}'
    + '.gc-lb td.n,.gc-lbm td.n,.gc-lb th.n,.gc-lbm th.n{text-align:right}.gc-lb tr.r-strong td,.gc-lbm tr.r-strong td{background:#fdf1ef}.gc-lb tr.r-warn td,.gc-lbm tr.r-warn td{background:#fff8ea}.gc-lb tr.tot td,.gc-lbm tr.tot td{font-weight:700;border-top:2px solid #d9dcdf}'
    + '.gc-lbm{position:fixed;inset:0;z-index:2147483200;background:rgba(24,26,28,.5);display:flex;align-items:flex-start;justify-content:center;padding:24px 12px;overflow:auto}'
    + '.gc-lbm .box{background:#fff;color:#1f2326;border-radius:12px;max-width:880px;width:100%;box-sizing:border-box;padding:16px;font:13px system-ui,-apple-system,sans-serif;box-shadow:0 12px 40px rgba(0,0,0,.28)}'
    + '.gc-lbm h3{margin:0 0 6px;font-size:16px}.gc-lbm .row{display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;margin-top:12px}.gc-lbm .pri{background:#2a7a4b;border-color:#2a7a4b;color:#fff}.gc-lbm .dng{background:#a3261b;border-color:#a3261b;color:#fff}'
    + '.gc-lbm .fl{padding:6px 0;border-top:1px solid #eceef0;display:flex;gap:8px}.gc-lbm textarea,.gc-lbm input[type=search],.gc-lbm input[type=number]{box-sizing:border-box;border:1px solid #c9ced2;border-radius:8px;padding:7px;font:13px inherit}'
    + '.gc-lbm textarea,.gc-lbm input[type=search]{width:100%}.gc-lbm input[type=number]{width:80px}.gc-lbm .pick{display:block;width:100%;text-align:left;margin:4px 0;font-weight:500}.gc-lbm .pick small{color:#5d6468}'
    + '.gc-lbm .th{display:flex;gap:10px;flex-wrap:wrap;align-items:center;background:#f6f6f4;border-radius:8px;padding:8px;margin-top:10px}.gc-lbm .th label{display:flex;gap:4px;align-items:center;font-size:12px}'
    + '.gc-lbm .err{color:#a3261b;font-size:12px;min-height:16px}@media (max-width:600px){.gc-lbm{padding:8px}.gc-lbm .box{padding:12px}.gc-lb .hd{gap:6px}}';
  D.head.appendChild(st);
}
var ICON = { strong: '⛔', warn: '⚠', ok: '✓', thin: '·' };
function flagsHtml(res){
  if (!res.flags.length) return '<div class="fl"><span class="mk">✓</span><span class="tx">' + (res.enough ? 'No trade is low against ' + res.n + ' similar past job' + (res.n === 1 ? '' : 's') + ' (' + esc(res.label) + ').' : esc(res.thinText) + '.') + '</span></div>';
  return res.flags.map(function(f){ return '<div class="fl" data-lb-flag="' + esc(f.kind) + '" data-lb-trade="' + esc(f.trade) + '" data-lb-level="' + f.level + '"><span class="mk">' + ICON[f.level] + '</span><span class="tx">' + esc(f.text) + '</span></div>'; }).join('')
    + (res.enough ? '' : '<div class="fl"><span class="mk">·</span><span class="tx mut">' + esc(res.thinText) + ' — history checks are off for this job type.</span></div>');
}
function pctTxt(p){ return p == null || !isFinite(p) ? '—' : (p > 0 ? '+' : '') + Math.round(p) + '%'; }
function tableHtml(res){
  function row(r){
    var b = r.basis, hist = r.level === 'thin' && r.median == null ? '<span class="mut">not enough history (' + (r.n || 0) + ')</span>' : (r.median == null ? '—' : C.rangeTxt(r.lo, r.hi, b));
    return '<tr class="r-' + r.level + (r.total ? ' tot' : '') + '" data-lb-row="' + esc(r.trade) + '" data-lb-level="' + r.level + '"><td>' + ICON[r.level] + ' ' + esc(r.trade) + '</td><td class="n">' + (r.zero ? '<b>$0</b>' : money(r.amt)) + '</td>'
      + '<td class="n">' + (r.value != null && b ? C.perTxt(r.value, b) : '—') + '</td><td>' + hist + '</td><td class="n">' + (r.median != null && b ? C.perTxt(r.median, b) : '—') + '</td>'
      + '<td class="n"><b>' + pctTxt(r.pct) + '</b></td><td class="n">' + (r.n ? (r.have != null ? r.have + '/' + r.of : r.n) : '—') + '</td>'
      + '<td class="n">' + (r.actualMedian != null && b ? C.perTxt(r.actualMedian, b) : '—') + '</td>'
      + '<td class="n">' + (r.subLow != null ? money(r.subLow) + ' <span class="mut">(' + money(r.subLowWith) + ' w/ markup)</span>' : '—') + '</td>'
      + '<td class="n">' + (r.opinion != null ? money(r.opinion) + ' <span class="mut">' + pctTxt(r.opinionPct) + '</span>' : '—') + '</td></tr>';
  }
  var miss = res.missing.map(function(m){ return '<tr class="r-warn" data-lb-row="' + esc(m.trade) + '" data-lb-level="warn"><td>⚠ ' + esc(m.trade) + '</td><td class="n"><b>$0</b></td><td class="n">—</td><td>' + money(m.lo) + '–' + money(m.hi) + ' <span class="mut">(trade $)</span></td><td class="n">—</td><td class="n"><b>missing</b></td><td class="n">' + m.have + '/' + m.of + '</td><td class="n">—</td><td class="n">—</td><td class="n">—</td></tr>'; }).join('');
  return '<div class="tw"><table data-lb-table><thead><tr><th>Trade</th><th class="n">This bid</th><th class="n">Per size</th><th>Usual (' + res.cfg.P_LO + '–' + res.cfg.P_HI + '%)</th><th class="n">Median</th><th class="n">vs median</th><th class="n">Jobs</th><th class="n">Actual cost</th><th class="n">Lowest sub bid</th><th class="n">2nd opinion</th></tr></thead><tbody>'
    + res.rows.map(row).join('') + miss + row(res.total) + '</tbody></table></div>';
}
function pillHtml(res){
  if (res.strong) return '<span class="pill p-strong" data-lb-pill="strong">⛔ ' + res.strong + ' low' + (res.warn ? ' · ⚠ ' + res.warn : '') + '</span>';
  if (res.warn) return '<span class="pill p-warn" data-lb-pill="warn">⚠ ' + res.warn + ' to check</span>';
  if (!res.enough) return '<span class="pill p-thin" data-lb-pill="thin">Not enough history</span>';
  return '<span class="pill p-ok" data-lb-pill="ok">✓ Not low</span>';
}

/* ── 1. the live panel in the builder (under the totals) ── */
var LIVE = { res: null, open: false, t: 0, obs: null, msg: '' };
function paint(){
  try {
    var sumEl = D.getElementById('est-summary'); if (!sumEl || !canSee()) { var x = D.getElementById('gc-lb-panel'); if (x) x.remove(); return; }
    var L = G('lines') || [];
    var el = D.getElementById('gc-lb-panel');
    if (!L.length) { if (el) el.remove(); return; }
    css();
    if (!el || el.previousElementSibling !== sumEl) { if (el) el.remove(); el = D.createElement('section'); el.id = 'gc-lb-panel'; el.className = 'gc-lb'; el.setAttribute('data-gc-keep', '1'); el.setAttribute('aria-label', 'Low-bid check'); sumEl.parentNode.insertBefore(el, sumEl.nextSibling); }
    var a = D.activeElement; if (a && el.contains(a) && a.tagName === 'INPUT') return;   /* typing the job size */
    var o = curCtx(), res = run(o); LIVE.res = res;
    var h = '<div class="hd"><b>📉 Low-bid check</b>' + pillHtml(res) + '<span class="mut">vs ' + esc(res.label) + (res.enough ? ' · ' + res.n + ' past jobs' : '') + '</span>'
      + '<label class="sz">Job size <input type="number" min="0" step="1" inputmode="numeric" data-lb-sf value="' + (o.sf > 0 ? Math.round(o.sf) : '') + '" placeholder="SF" aria-label="Job size in square feet"> SF</label>'
      + '<button type="button" data-lb-more aria-expanded="' + LIVE.open + '">' + (LIVE.open ? 'Hide trades' : 'Show trades') + '</button>'
      + '<button type="button" data-lb-subs title="Read the sub bids that came in for this job (bid site)">↧ Sub bids</button>'
      + (canPast() ? '<button type="button" data-lb-past>🔎 Check past bids</button>' : '') + '</div>'
      + '<div class="bd">' + flagsHtml(res) + (LIVE.msg ? '<div class="fl"><span class="mk">·</span><span class="tx mut" data-lb-msg>' + esc(LIVE.msg) + '</span></div>' : '') + '</div>'
      + (LIVE.open ? tableHtml(res) : '') + '<div class="fl"><span class="tx mut">Staff only. Compares only — no number is changed. Prices come from your own past estimates, job costs and real sub bids.</span></div>';
    if (el.__h !== h) { el.innerHTML = h; el.__h = h; }
    STATE.painted = (STATE.painted || 0) + 1;
  } catch (e) { STATE.err = s(e && (e.stack || e.message)).slice(0, 400); warn(e); }
}
function schedule(){ STATE.sched = (STATE.sched || 0) + 1; if (LIVE.t) CT.call(W, LIVE.t); LIVE.t = later(function(){ LIVE.t = 0; STATE.fired = (STATE.fired || 0) + 1; paint(); }, cfgNow().DEBOUNCE_MS); }
function watch(){
  var sumEl = D.getElementById('est-summary'); if (!sumEl) return; if (sumEl.__gcLb) { schedule(); return; } sumEl.__gcLb = 1;   /* renderSummary calls this on every change */
  try { LIVE.obs = new MutationObserver(schedule); LIVE.obs.observe(sumEl, { childList: true, subtree: true, characterData: true }); } catch (e) { warn(e); }
  schedule();
}
D.addEventListener('click', function(ev){
  var t = ev.target && ev.target.closest ? ev.target.closest('[data-lb-more],[data-lb-subs],[data-lb-past]') : null; if (!t || !t.closest('#gc-lb-panel')) return;
  if (t.hasAttribute('data-lb-more')) { LIVE.open = !LIVE.open; paint(); return; }
  if (t.hasAttribute('data-lb-past')) { openPast(); return; }
  if (t.hasAttribute('data-lb-subs')) { LIVE.msg = 'Reading sub bids…'; paint(); loadSubBids(curCtx()).then(function(r){ LIVE.msg = r.none ? 'No bid-site job for this estimate yet — post it (📢 Bid items) to get sub bids.' : r.n + ' sub bid' + (r.n === 1 ? '' : 's') + ' read.'; paint(); }, function(e){ LIVE.msg = 'Sub bids could not be read: ' + s(e && e.message); paint(); }); }
}, true);
D.addEventListener('change', function(ev){
  var t = ev.target; if (!t) return;
  if (t.matches && t.matches('[data-lb-sf]')) { var sl = G('slot'); if (sl) sl.lowBidSF = num(t.value) || 0; t.blur(); paint(); return; }
  if (t.id === 'ej-type') schedule();
  if (t.id === 'ej-status') statusGate(t);
}, true);
D.addEventListener('focusin', function(ev){ var t = ev.target; if (t && t.id === 'ej-status') t.__lbWas = t.value; watch(); }, true);

/* ── 2. the warning sheet (never a block) ── */
function overlay(id, html, label){
  css(); var old = D.getElementById(id); if (old) old.remove();
  var ov = D.createElement('div'); ov.id = id; ov.className = 'gc-lbm'; ov.setAttribute('data-gc-keep', '1'); ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', label || 'Low-bid check');
  ov.innerHTML = '<div class="box">' + html + '</div>'; D.body.appendChild(ov);
  var back = D.activeElement;
  ov.__close = function(){ ov.remove(); try { if (back && back.focus) back.focus(); } catch (e) {} };
  ov.addEventListener('keydown', function(e){ if (e.key === 'Escape') { e.stopPropagation(); ov.__close(); } });
  ov.addEventListener('click', function(e){ if (e.target === ov) ov.__close(); });
  later(function(){ var f = ov.querySelector('[data-lb-first]') || ov.querySelector('button'); if (f) try { f.focus(); } catch (e) {} }, 0);
  return ov;
}
var VERB = { send: ['📤 Send anyway', 'sending'], submitted: ['Mark submitted anyway', 'marking it submitted'], manual: ['Save anyway', 'saving this bid amount'] };
/* gate(ctx, go): no low flags → go(null) straight away; otherwise the sheet. go(entry) runs only after "… anyway" + a reason. */
function gate(ctx, go, opt){
  ctx = ctx || {}; opt = opt || {}; go = typeof go === 'function' ? go : function(){};
  var res;
  try { if (!staff()) return go(null); res = ctx.res || (ctx.amount != null && !ctx.est ? checkManual(ctx) : ctx.est ? checkEst(ctx.est) : run(curCtx())); } catch (e) { warn(e); return go(null); }
  if (!res || !res.flags.length) return go(null);
  var act = VERB[ctx.action] ? ctx.action : 'send', v = VERB[act];
  var ov = overlay('gc-lb-gate', '<h3>⚠ This bid looks low</h3><div class="mut">' + esc(ctx.title || (ctx.est && (ctx.est.name || ctx.est.num)) || (ctx.lead && ctx.lead.name) || '') + (ctx.amount != null ? ' · ' + money(num(ctx.amount)) : '') + ' — checked against ' + esc(res.label) + '. Staff only.</div>'
    + '<div style="margin-top:8px">' + flagsHtml(res) + '</div>'
    + '<div data-lb-why hidden style="margin-top:10px"><label for="gc-lb-reason"><b>Why is it OK?</b> <span class="mut">(a short reason — kept on the ' + (ctx.lead && !ctx.est ? 'lead' : 'estimate') + ' with your name, the time and these flags)</span></label><textarea id="gc-lb-reason" rows="2" maxlength="500" data-lb-reason></textarea><div class="err" data-lb-err aria-live="polite"></div></div>'
    + '<div class="row"><button type="button" data-lb-first data-lb-back>← Go back and fix</button><button type="button" class="dng" data-lb-anyway>' + esc(v[0]) + '…</button></div>', 'This bid looks low');
  var why = ov.querySelector('[data-lb-why]'), any = ov.querySelector('[data-lb-anyway]');
  ov.querySelector('[data-lb-back]').onclick = function(){ ov.__close(); if (typeof opt.back === 'function') opt.back(); };
  any.onclick = function(){
    if (why.hidden) { why.hidden = false; any.textContent = v[0]; ov.querySelector('[data-lb-reason]').focus(); return; }
    var r = s(ov.querySelector('[data-lb-reason]').value);
    if (r.length < 3) { ov.querySelector('[data-lb-err]').textContent = 'Write a short reason before ' + v[1] + '.'; ov.querySelector('[data-lb-reason]').focus(); return; }
    var entry = C.logEntry(res, { by: myName(), action: act, reason: r, amount: ctx.amount != null ? ctx.amount : (ctx.est ? num(ctx.est.totalCharge) : null) });
    entry.byEmail = myEmail();
    try { if (ctx.est || (act !== 'manual' && builderOpen())) logOnEst(ctx.est, entry); } catch (e) { warn(e); }
    STATE.logged.push(entry);
    ov.remove(); go(entry);
  };
  return ov;
}
function checkManual(ctx){
  var l = ctx.lead || {}, P = byId(crm().projects), p = P[s(l.pid || l.projectId)] || null;
  var o = { id: 'lead:' + s(l.id), leadId: s(l.id), pid: s(p && p.id), broad: C.broadOf(s(l.projectType || l.type) || s(p && p.type)), fine: s(l.projectType || l.type) || s(p && p.type), sf: sfOf(l, p), type: '' };
  return C.checkAmount(num(ctx.amount), o, { history: history(), cfg: cfgNow() });
}
function gateManual(ctx, go, opt){ ctx = Object.assign({ action: 'manual' }, ctx || {}); return gate(ctx, go, opt); }

/* the log on the estimate: the builder's open copy (saved with it), and the stored record (CRM + builder store) */
function logOnEst(est, entry){
  var sl = G('slot'), id = s(est && est.id) || s(sl && (sl._savedEstId || sl._draftId));
  if (sl && builderOpen() && (!est || isOpenEst(est))) { sl.lowBidLog = arr(sl.lowBidLog).concat([entry]); }
  if (!id) return;
  var prev = arr(est && est.lowBidLog); allEsts().forEach(function(e){ if (s(e.id) === id && arr(e.lowBidLog).length > prev.length) prev = arr(e.lowBidLog); });
  var log = prev.concat([entry]).slice(-50), at = nowIso();
  function put(e){ return Object.assign({}, e, { lowBidLog: log, updatedAt: at, savedAt: at }); }
  try { G('estimates').forEach(function(e, i, a){ if (e && s(e.id) === id) { e.lowBidLog = log; e.updatedAt = at; e.savedAt = at; } }); if (typeof W.saveEstLocal === 'function') W.saveEstLocal(); } catch (e) { warn(e); }
  try { if (est && typeof est === 'object') est.lowBidLog = log; } catch (e) {}
  try { if (typeof W._gcSetEstimates === 'function') W._gcSetEstimates(function(prevL){ var hit = false, out = arr(prevL).map(function(e){ if (e && s(e.id) === id) { hit = true; return put(e); } return e; }); if (!hit && est && est.id) out.unshift(put(est)); return out; }); } catch (e) { warn(e); }
  try { if (W.idbGet && W.idbSet) W.idbGet('estimates').then(function(list){ list = Array.isArray(list) ? list.slice() : []; var ix = list.findIndex(function(x){ return x && s(x.id) === id; }); if (ix < 0 && !(est && est.id)) return;
    if (ix < 0) list.unshift(put(est)); else list[ix] = put(list[ix]); W.idbSet('estimates', list); try { if (W._gcApplySync) W._gcApplySync('estimates', list); } catch (e) {} try { if (W._supaUpsert) W._supaUpsert('estimates', list); else if (W._gcPushAll) W._gcPushAll(); } catch (e) {} }).catch(warn); } catch (e) { warn(e); }
  try { if (Array.isArray(crm().estimates)) W._crm.estimates = crm().estimates.map(function(e){ return e && s(e.id) === id ? put(e) : e; }); } catch (e) {}
}
/* the builder: Status → Submitted is checked first ("Go back" puts the old status back) */
function statusGate(sel){
  if (!/^submitted$/i.test(s(sel.value)) || !builderOpen()) return;
  var was = s(sel.__lbWas) || 'Draft';
  gate({ action: 'submitted', title: s((D.getElementById('ej-name') || {}).value) }, function(){}, { back: function(){ sel.value = was; } });
}
/* doSave: the job size typed here and the log go with the saved estimate */
function onSave(est, sl){
  try { sl = sl || G('slot'); if (!est || !sl) return; if (num(sl.lowBidSF) > 0) est.lowBidSF = num(sl.lowBidSF);
    var L = arr(est.lowBidLog); arr(sl.lowBidLog).forEach(function(x){ if (!L.some(function(y){ return y && y.at === x.at && y.by === x.by; })) L.push(x); }); if (L.length) est.lowBidLog = L.slice(-50); } catch (e) { warn(e); }
}

/* ── 3. 🔎 Check past bids ── */
var PAST = { q: '', id: '', sf: {} };
function pastList(){
  return allEsts().filter(function(e){ return sumOf(e).total > 0; }).sort(function(a, b){ return s(b.date || b.savedAt).localeCompare(s(a.date || a.savedAt)); });
}
function openPast(id){
  if (!canPast()) { var t = D.createElement('div'); t.setAttribute('role', 'status'); t.textContent = '🔎 Check past bids is for owners and estimators.'; t.style.cssText = 'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:2147483400;background:#2b2f33;color:#fff;padding:9px 14px;border-radius:8px;font:600 13px system-ui'; D.body.appendChild(t); later(function(){ t.remove(); }, 3500); return null; }
  if (id != null) PAST.id = s(id);
  var ov = overlay('gc-lb-past', '<div data-lb-pastbody></div>', 'Check past bids');
  drawPast(ov); return ov;
}
function thHtml(){
  var c = cfgNow(), st = G('settings');
  return '<div class="th" data-lb-th><b>Thresholds</b><label>⚠ warn at <input type="number" min="1" max="90" data-lb-c="WARN_PCT" value="' + c.WARN_PCT + '">% below</label>'
    + '<label>⛔ strong at <input type="number" min="2" max="95" data-lb-c="STRONG_PCT" value="' + c.STRONG_PCT + '">%</label>'
    + '<label>needs <input type="number" min="2" max="50" data-lb-c="MIN_JOBS" value="' + c.MIN_JOBS + '"> jobs</label>'
    + '<label><input type="checkbox" data-lb-c="INCLUDE_SENT"' + (c.INCLUDE_SENT ? ' checked' : '') + '> also count sent (not won) bids</label>'
    + '<button type="button" data-lb-try>Try</button>' + (isAdmin() && st ? '<button type="button" data-lb-savecfg>Save for everyone</button>' : '') + (TRY ? '<button type="button" data-lb-reset>Back to saved</button>' : '')
    + '<span class="mut" data-lb-cfgmsg></span></div>';
}
function drawPast(ov){
  var body = ov.querySelector('[data-lb-pastbody]'); if (!body) return;
  var h = '';
  if (!PAST.id) {
    var q = low(PAST.q), L = pastList().filter(function(e){ return !q || low([e.name, e.num, e.client, e.address, e.gc, e.po].join(' ')).indexOf(q) >= 0; }), H = byId(history());
    h = '<h3>🔎 Check past bids</h3><div class="mut">Pick any past estimate — each trade is compared with the same trade on similar past jobs, the sub bids and job costs the CRM has. Staff only; nothing is changed.</div>'
      + '<input type="search" data-lb-q data-lb-first placeholder="Search by job name, estimate #, customer, address" value="' + esc(PAST.q) + '" style="margin-top:10px" aria-label="Search past estimates">'
      + '<div data-lb-list style="margin-top:6px">' + (L.length ? L.slice(0, 60).map(function(e){ var r = H[s(e.id)] || {};
        return '<button type="button" class="pick" data-lb-pick="' + esc(e.id) + '"><b>' + esc(e.name || e.num || 'Estimate') + '</b> <small>· ' + esc(s(e.date || e.savedAt).slice(0, 10)) + ' · ' + money(sumOf(e).total) + ' · ' + esc(r.fine || r.broad || e.jobType || '—') + ' · ' + esc(s(e.status) || '—') + (r.won ? ' · won' : '') + '</small></button>'; }).join('')
        + (L.length > 60 ? '<div class="mut">' + (L.length - 60) + ' more — search to narrow.</div>' : '') : '<div class="mut">No saved estimates match.</div>') + '</div>'
      + '<div class="row"><button type="button" data-lb-close>Close</button></div>';
  } else {
    var e = allEsts().filter(function(x){ return s(x.id) === PAST.id; })[0];
    if (!e) { PAST.id = ''; return drawPast(ov); }
    var o = ctxOfEst(e); if (PAST.sf[o.id] > 0) o.sf = PAST.sf[o.id];
    var res = run(o);
    h = '<h3>🔎 ' + esc(o.name) + '</h3><div class="mut">' + esc(s(e.date || e.savedAt).slice(0, 10)) + ' · ' + money(o.total) + ' · ' + esc(o.fine || o.broad || '—') + ' · status ' + esc(s(e.status) || '—') + ' · compared with ' + esc(res.label) + (res.enough ? ' (' + res.n + ' past jobs, this job left out)' : '') + '</div>'
      + '<div class="th"><label>Job size <input type="number" min="0" data-lb-psf value="' + (o.sf > 0 ? Math.round(o.sf) : '') + '" placeholder="SF"> SF</label><span class="mut">' + (o.sf > 0 ? 'per-SF compare' : 'no size on this job — per unit / trade totals') + '</span><button type="button" data-lb-psubs>↧ Sub bids</button>' + pillHtml(res) + '</div>'
      + '<div style="margin-top:8px" data-lb-pastflags>' + flagsHtml(res) + '</div><div style="margin-top:8px">' + tableHtml(res) + '</div>' + thHtml()
      + (arr(e.lowBidLog).length ? '<div style="margin-top:10px"><b>Sent anyway</b>' + arr(e.lowBidLog).map(function(x){ return '<div class="fl"><span class="mk">✎</span><span class="tx">' + esc(s(x.at).slice(0, 16).replace('T', ' ')) + ' · ' + esc(x.by) + ' · ' + esc(x.action) + ' — “' + esc(x.reason) + '” <span class="mut">(' + arr(x.flags).length + ' flag' + (arr(x.flags).length === 1 ? '' : 's') + ')</span></span></div>'; }).join('') + '</div>' : '')
      + '<div class="row"><button type="button" data-lb-backlist data-lb-first>← Pick another</button><button type="button" data-lb-close>Close</button></div>';
  }
  body.innerHTML = h;
  if (!ov.__wired) { ov.__wired = 1;
    ov.addEventListener('input', function(ev){ if (ev.target.matches('[data-lb-q]')) { PAST.q = ev.target.value; var pos = ev.target.selectionStart; drawPast(ov); var q2 = ov.querySelector('[data-lb-q]'); if (q2) { q2.focus(); try { q2.setSelectionRange(pos, pos); } catch (e) {} } } });
    ov.addEventListener('change', function(ev){ if (ev.target.matches('[data-lb-psf]')) { PAST.sf[PAST.id] = num(ev.target.value); drawPast(ov); } });
    ov.addEventListener('click', function(ev){
      var t = ev.target.closest ? ev.target.closest('button') : null; if (!t) return;
      if (t.hasAttribute('data-lb-close')) return ov.__close();
      if (t.hasAttribute('data-lb-pick')) { PAST.id = t.getAttribute('data-lb-pick'); return drawPast(ov); }
      if (t.hasAttribute('data-lb-backlist')) { PAST.id = ''; return drawPast(ov); }
      if (t.hasAttribute('data-lb-try') || t.hasAttribute('data-lb-savecfg')) {
        var o2 = {}; ov.querySelectorAll('[data-lb-c]').forEach(function(i){ var k = i.getAttribute('data-lb-c'); o2[k] = i.type === 'checkbox' ? i.checked : i.value; });
        var c2 = C.cfg(o2), keep = { WARN_PCT: c2.WARN_PCT, STRONG_PCT: c2.STRONG_PCT, MIN_JOBS: c2.MIN_JOBS, INCLUDE_SENT: c2.INCLUDE_SENT };
        if (t.hasAttribute('data-lb-savecfg') && isAdmin()) { var st = G('settings'); if (st) { st.lowBid = Object.assign({}, keep, { by: myName(), at: nowIso() }); try { if (typeof W.saveSettingsDB === 'function') W.saveSettingsDB(); } catch (e) { warn(e); } TRY = null; } }
        else TRY = keep;
        HC.sig = ''; drawPast(ov); var m = ov.querySelector('[data-lb-cfgmsg]'); if (m) m.textContent = t.hasAttribute('data-lb-savecfg') ? 'Saved for everyone.' : 'Trying these (this page only).'; schedule(); return;
      }
      if (t.hasAttribute('data-lb-reset')) { TRY = null; drawPast(ov); schedule(); return; }
      if (t.hasAttribute('data-lb-psubs')) { var e2 = allEsts().filter(function(x){ return s(x.id) === PAST.id; })[0]; if (!e2) return; t.disabled = true; t.textContent = 'Reading…';
        loadSubBids(ctxOfEst(e2)).then(function(r){ drawPast(ov); var b = ov.querySelector('[data-lb-psubs]'); if (b) b.textContent = r.none ? 'No bid-site job' : '↧ ' + r.n + ' sub bids read'; }, function(){ drawPast(ov); }); }
    });
  }
}

var STATE = { mark: MARK, logged: [] };
W._gcLowBid = { check: function(){ return run(curCtx()); }, checkEst: checkEst, checkManual: checkManual, gate: gate, gateManual: gateManual, openPast: openPast, onSave: onSave, logOnEst: logOnEst,
  history: history, loadSubBids: loadSubBids, subBidsFor: subBidsFor, paint: paint, watch: watch, cfg: cfgNow, opinion: function(f){ if (typeof f === 'function') OPIN.push(f); }, canPast: canPast, canSee: canSee, state: STATE,
  _t: { curCtx: curCtx, ctxOfEst: ctxOfEst, SB: SB } };
try { console.log('[GC] 📉 Low-bid check: per trade vs. past jobs / sub bids / 2nd opinion, warning before send / submit / a typed bid amount, 🔎 Check past bids (patch LOWBID) — _gcLowBid'); } catch (e) {}
})(window, document);
