/* billmethods-core.js — patch BILLMETHODS (owner 12/14: "I have different ways of pay — schedule of values, retainers etc. If contracts or
   documents state I have to do AIA or schedule of values or certain draws due when they are, it needs to work in the CRM. Make sure it can
   accept any type of pay app / way to pay and everything to do with paying.")

   ONE set of billing rules, used by the CRM page (index.html loads /billmethods-core.js → window._gcBillCore), the page's billing screen
   (/billmethods.js), the customer portal server (netlify/functions/portal.js: the customer-safe view) and the server reminders
   (netlify/functions/_lib/billmethods.js). Pure: no network, no storage, nothing is ever sent to anybody.

   A job's billing setup lives on the job: project.billing = {
     method   lump | deposit | progress | sov | aia | draws | tm | unit | costplus
     deposit  { on, type: amt | pct, v }            — billed up front, CREDITED against the later bills until used up
     retainage{ work %, stored % (blank = the work %), reduce: { on, to % } }   — default NONE (0 %); reduce: after 50 % complete, the
              work above the half bills retainage at "to" % (0 = no more retainage)
     terms    { kind: net | receipt | pwp, days }   — the due date of every bill (pay-when-paid: no due date until the owner pays us)
     cutoffDay 1–31 (pay apps / invoices due to the customer by that day each month) · remindDays (default 3)
     aiaRequired, sovRequired, customerForm { docId, name, ref } (the customer's own required pay app form, sent along)
     draws    [{ id, name, trigger: pct | milestone | stage | date, at, stage, date, type: pct | amt, v, reachedAt }]
     rates    [{ id, label, unit, rate }]           — T&M / unit price rates as STAFF typed them (never a default rate)
     records  [{ id, date, desc, rateId, qty, approved, approvedBy, billedOn }]   — entered quantities / hours; only APPROVED ones bill
     costPlus { feePct, costs: [{ id, date, desc, amt, approved }] }   — + the job's approved expenses and sub bills
     co       { <change order id>: same | lump | sov }   — a change order billed its own way
     source   { file, docId, at, by }               — the contract the setup was suggested from (a person approved it)
   }
   Money is never invented: every amount comes from the contract / change orders / entered records / approved costs; a missing rate or
   fee shows "enter value" and bills nothing. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  if (root) { root._gcBillCore = api; }
})(typeof window !== 'undefined' ? window : null, function () {
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function num(v){ var x = parseFloat(String(v == null ? '' : v).replace(/[$,\s%]/g, '')); return isFinite(x) ? x : 0; }
function r2(v){ return Math.round(num(v) * 100) / 100; }
function clamp(v, a, b){ v = num(v); return v < a ? a : v > b ? b : v; }
function money(v){ var x = r2(v); return (x < 0 ? '−$' : '$') + Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function ymd(v){ var t = s(v); if (/^\d{4}-\d{2}-\d{2}/.test(t)) return t.slice(0, 10); var d = new Date(t); return isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10); }
function addDays(d, n){ var t = new Date(ymd(d) + 'T12:00:00Z'); if (isNaN(t.getTime())) return ''; t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); }
function id6(t){ return s(t).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 50); }

var METHODS = [
  { k: 'lump', l: 'Lump sum — one invoice', h: 'One bill for the contract when the work is done (after the 1-day grace at 100 %).' },
  { k: 'deposit', l: 'Deposit / retainer up front, balance at the end', h: 'The deposit is billed first and credited on the final bill.' },
  { k: 'progress', l: 'Progress billing (% complete)', h: 'Each bill = contract to date × % complete, less what was billed, retainage and deposit credit.' },
  { k: 'sov', l: 'Schedule of values', h: 'Line items with a scheduled value; each period bills % or $ per line, stored materials, retainage.' },
  { k: 'aia', l: 'AIA-style pay application', h: 'Application and Certificate for Payment + Continuation Sheet from the schedule of values.' },
  { k: 'draws', l: 'Draw schedule (milestones / dates)', h: 'Each draw is due when its milestone, stage, % complete or date is reached.' },
  { k: 'tm', l: 'Time & materials', h: 'Hours / materials × the rates typed here — approved records only.' },
  { k: 'unit', l: 'Unit price', h: 'Installed quantities × the unit rates typed here — approved records only.' },
  { k: 'costplus', l: 'Cost-plus (cost + fee %)', h: 'Approved job costs (expenses, sub bills, entered costs) + the fee % from the contract.' }
];
var MK = {}; METHODS.forEach(function(m){ MK[m.k] = m; });
var TERMS = { net: 'Net', receipt: 'Due on receipt', pwp: 'Pay-when-paid' };
var TRIGGERS = { pct: '% complete reached', milestone: 'Milestone (staff mark it reached)', stage: 'Job stage reached', date: 'On a date' };
var CO_WAYS = { same: 'Same as the job', lump: 'Own invoice when the CO work is done', sov: 'Line on the schedule of values / pay app' };

/* ── the setup ───────────────────────────────────────────────────────────── */
function cleanDraws(l){
  var seen = {}, n = 0;
  return arr(l).slice(0, 40).map(function(d){
    var id = id6(d.id); while (!id || seen[id]) { n++; id = 'bd' + n; } seen[id] = 1;
    var tr = TRIGGERS[s(d.trigger)] ? s(d.trigger) : 'milestone';
    var o = { id: id, name: s(d.name).slice(0, 120), trigger: tr, type: s(d.type) === 'amt' ? 'amt' : 'pct', v: r2(Math.max(0, num(d.v))) };
    if (tr === 'pct') o.at = clamp(d.at, 0, 100);
    if (tr === 'stage') o.stage = s(d.stage).slice(0, 60);
    if (tr === 'date') o.date = ymd(d.date);
    if (s(d.reachedAt)) { o.reachedAt = s(d.reachedAt); o.reachedBy = s(d.reachedBy).slice(0, 60); }
    if (d.fromDoc) o.fromDoc = true;
    return o;
  });
}
function clean(b){
  b = b && typeof b === 'object' ? b : {};
  var m = MK[s(b.method)] ? s(b.method) : 'lump';
  var dep = b.deposit && typeof b.deposit === 'object' ? b.deposit : {};
  var rt = b.retainage && typeof b.retainage === 'object' ? b.retainage : {};
  var red = rt.reduce && typeof rt.reduce === 'object' ? rt.reduce : {};
  var tm = b.terms && typeof b.terms === 'object' ? b.terms : {};
  var o = { method: m,
    deposit: { on: !!dep.on && num(dep.v) > 0, type: s(dep.type) === 'pct' ? 'pct' : 'amt', v: r2(Math.max(0, num(dep.v))) },
    retainage: { work: clamp(rt.work, 0, 50), stored: rt.stored === '' || rt.stored == null ? null : clamp(rt.stored, 0, 50), reduce: { on: !!red.on, to: clamp(red.to, 0, 50) } },
    terms: { kind: TERMS[s(tm.kind)] ? s(tm.kind) : 'net', days: Math.round(clamp(tm.days == null || tm.days === '' ? 30 : tm.days, 0, 365)) },
    cutoffDay: num(b.cutoffDay) >= 1 ? Math.round(clamp(b.cutoffDay, 1, 31)) : null,
    remindDays: Math.round(clamp(b.remindDays == null || b.remindDays === '' ? 3 : b.remindDays, 0, 14)),
    aiaRequired: !!b.aiaRequired, sovRequired: !!b.sovRequired,
    customerForm: b.customerForm && s(b.customerForm.ref) ? { docId: s(b.customerForm.docId), name: s(b.customerForm.name).slice(0, 140), ref: s(b.customerForm.ref) } : null,
    draws: cleanDraws(b.draws),
    rates: arr(b.rates).slice(0, 60).map(function(r, i){ return { id: id6(r.id) || 'rt' + (i + 1), label: s(r.label).slice(0, 80), unit: s(r.unit).slice(0, 20), rate: r.rate === '' || r.rate == null ? null : r2(Math.max(0, num(r.rate))) }; }),
    records: arr(b.records).slice(0, 2000).map(function(x, i){ return { id: id6(x.id) || 'rc' + (i + 1), date: ymd(x.date), desc: s(x.desc).slice(0, 160), rateId: id6(x.rateId), qty: r2(Math.max(0, num(x.qty))), approved: !!x.approved, approvedBy: s(x.approvedBy).slice(0, 60), billedOn: s(x.billedOn) }; }),
    costPlus: { feePct: b.costPlus && b.costPlus.feePct !== '' && b.costPlus.feePct != null ? clamp(b.costPlus.feePct, 0, 100) : null,
      costs: arr(b.costPlus && b.costPlus.costs).slice(0, 1000).map(function(c, i){ return { id: id6(c.id) || 'cc' + (i + 1), date: ymd(c.date), desc: s(c.desc).slice(0, 160), amt: r2(Math.max(0, num(c.amt))), approved: !!c.approved, billedOn: s(c.billedOn) }; }) },
    co: {} };
  if (b.co && typeof b.co === 'object') Object.keys(b.co).slice(0, 200).forEach(function(k){ if (CO_WAYS[s(b.co[k])]) o.co[id6(k)] = s(b.co[k]); });
  if (b.source && typeof b.source === 'object') o.source = { file: s(b.source.file).slice(0, 140), docId: s(b.source.docId), at: s(b.source.at), by: s(b.source.by).slice(0, 60) };
  if (s(b.setAt)) { o.setAt = s(b.setAt); o.setBy = s(b.setBy).slice(0, 60); }
  if (s(b.seen100At)) o.seen100At = s(b.seen100At);
  return o;
}
/* the job's setup: its own, else what the job already shows (pay apps / schedule of values → AIA-style; a draw plan → draws) — the
   inferred one is marked { inferred: true } and the engine makes nothing by itself for it (the job keeps billing as before) */
function setupOf(p){
  var by = low(p && p.billBy);   /* patch PAYAPPINV: a person said which one bills this job: its pay applications or its payment schedule */
  if (p && p.billing && typeof p.billing === 'object' && MK[s(p.billing.method)]) { var b0 = clean(p.billing); if (by === 'payapps' && !usesPayApps(b0)) b0.method = 'aia'; if (!(by === 'schedule' && usesPayApps(b0))) return b0; }
  var m = 'lump';
  if (p && by !== 'schedule' && (by === 'payapps' || arr(p.payApps).some(function(a){ return !a.removed; }) || arr(p.sov).length)) m = low(p.payAppFormat) === 'standard' ? 'sov' : 'aia';
  else if (p && (p.drawPlan || s(p.drawSchedule))) m = 'draws';
  var o = clean({ method: m, retainage: { work: p && p.retainagePct != null && p.retainagePct !== '' ? p.retainagePct : 0 } });
  o.inferred = true;
  return o;
}
function usesPayApps(b){ return b.method === 'sov' || b.method === 'aia'; }
function storedRate(b){ return b.retainage.stored == null ? b.retainage.work : b.retainage.stored; }
/* retainage on completed work + on stored materials (reduce: the work above 50 % of the contract to date at the reduced rate) */
function retainageSplit(b, work, stored, ctd){
  var rw = num(b.retainage.work) / 100, rs = num(storedRate(b)) / 100, W = r2(work), half = r2(num(ctd) / 2), onWork;
  if (b.retainage.reduce && b.retainage.reduce.on && half > 0 && W > half) onWork = r2(half * rw + (W - half) * num(b.retainage.reduce.to) / 100);
  else onWork = r2(W * rw);
  var onStored = r2(num(stored) * rs);
  return { work: onWork, stored: onStored, total: r2(onWork + onStored), workRate: W > 0 ? onWork / W : rw, storedRate: rs };
}
function termsText(b){ var t = b.terms; return t.kind === 'receipt' ? 'Due on receipt' : t.kind === 'pwp' ? 'Pay-when-paid (due when the owner pays GrayCo)' : 'Net ' + t.days + ' days'; }
/* the due date of a bill made on `d` (pay-when-paid: none — the past-due reminders skip a bill with no due date) */
function dueFor(b, d){ var t = b.terms; if (t.kind === 'pwp') return ''; if (t.kind === 'receipt') return ymd(d); return addDays(d, t.days); }

/* ── what is billed / paid on a job ──────────────────────────────────────── */
function isVoid(iv){ return /void|denied|rejected|cancel|deleted/.test(low(iv && iv.status)) || !!(iv && (iv.deleted === true || iv.archived === true)); }
function isClient(iv){ return !!iv && !/sub|vendor|bill|expense|cost/.test(low(iv.type)) && (low(iv.type) === 'client' || low(iv.type) === 'customer' || !s(iv.type)); }
function amtOf(iv){ return r2(iv.amt != null && iv.amt !== '' ? iv.amt : iv.amount); }
function OSI(){ return (typeof window !== 'undefined' && window.GCOneSrc ? window.GCOneSrc : require('./onesource-core.js')).inv; }   /* patch MONEYFLOW: the one paid / owed rule; a "pending" invoice counts as billed here too, as in A/R, the P&L and the customer portal */
function paidOf(iv){ return Math.min(amtOf(iv), OSI().got(iv)); }
function kindOf(iv){
  var k = low(iv.billKind); if (k) return k;
  if (s(iv.payAppId)) return 'payapp';
  if (/retainage/i.test(s(iv.drawType))) return 'release';
  if (/deposit|retainer/i.test(s(iv.drawType))) return 'deposit';
  if (s(iv.coId) || /change[_ ]?order/i.test(s(iv.drawType))) return 'co';
  return 'bill';
}
function jobInvs(p, invs){ var pid = s(p && p.id); return arr(invs).filter(function(iv){ return s(iv.pid || iv.projectId) === pid && isClient(iv) && !isVoid(iv); }); }
/* the bills (customer-safe fields only) and the totals — the Financial Summary and the portal show these same numbers */
function summary(p, invs, opt){
  opt = opt || {};
  var b = setupOf(p), L = jobInvs(p, invs).filter(function(iv){ return opt.includeDrafts || !/^(draft|pm_review)$/.test(low(iv.status)); });
  var cos = r2(arr(opt.cos).reduce(function(t, c){ return t + num(c.amt != null ? c.amt : c.amount != null ? c.amount : c.total); }, 0));
  var contract = r2(p && (p.contract != null && p.contract !== '' ? p.contract : p.contractAmount));
  var bills = L.map(function(iv){
    var a = amtOf(iv), pd = paidOf(iv);
    return { id: s(iv.id), number: s(iv.invNum || iv.number || iv.num) || s(iv.id).slice(-6), kind: kindOf(iv), title: s(iv.drawType || iv.desc).slice(0, 90),
      date: ymd(iv.date || iv.invoiceDate), due: ymd(iv.dueDate || iv.due), amount: a, paid: pd, balance: r2(Math.max(0, OSI().balance(iv))), retainage: r2(iv.retainage),
      payAppId: s(iv.payAppId), drawId: s(iv.billDrawId || ''), status: s(iv.status), pwp: !!iv.payWhenPaid };
  }).sort(function(x, y){ return x.date < y.date ? -1 : x.date > y.date ? 1 : 0; });
  var sum = function(k, f){ return r2(bills.filter(f || function(){ return true; }).reduce(function(t, x){ return t + x[k]; }, 0)); };
  /* retainage held: the latest sent pay app's (cumulative) + what other bills withheld − what was billed for release */
  var apps = arr(p && p.payApps).filter(function(a){ return a.id && !a.removed && a.status !== 'draft'; }).sort(function(a, c){ return num(a.n) - num(c.n); });
  var appRet = apps.length ? r2(apps[apps.length - 1].retainage) : 0;
  var invRet = sum('retainage', function(x){ return x.kind !== 'payapp' && x.kind !== 'release'; });
  var relBilled = Math.max(r2(p && p.retainageBilled), sum('amount', function(x){ return x.kind === 'release'; }));
  var relPaid = sum('paid', function(x){ return x.kind === 'release'; });
  var depBilled = sum('amount', function(x){ return x.kind === 'deposit'; }), depUsed = r2(L.reduce(function(t, iv){ return t + num(iv.depositCredit); }, 0));
  return { method: b.method, methodLabel: (MK[b.method] || MK.lump).l, inferred: !!b.inferred, terms: termsText(b), contract: contract, changeOrders: cos, contractToDate: r2(contract + cos),
    billed: sum('amount'), paid: sum('paid'), balance: sum('balance'),
    retainageHeld: r2(Math.max(0, appRet + invRet - relBilled)), retainageReleasedBilled: relBilled, retainageReleasedPaid: relPaid,
    depositBilled: depBilled, depositCreditLeft: r2(Math.max(0, depBilled - depUsed)), bills: bills };
}
/* the customer's portal: their own bills and totals only — never costs, fee %, rates, records or anything internal */
function portalView(sm){
  if (!sm) return null;
  return { method: sm.methodLabel, terms: sm.terms, contractToDate: sm.contractToDate, billed: sm.billed, paid: sm.paid, balance: sm.balance,
    retainageHeld: sm.retainageHeld, depositCreditLeft: sm.depositCreditLeft,
    bills: sm.bills.slice(0, 60).map(function(x){ return { number: x.number, title: x.title, date: x.date, due: x.due, amount: x.amount, paid: x.paid, balance: x.balance, retainage: x.retainage || 0, payWhenPaid: x.pwp || undefined }; }) };
}

/* ── a payment in: partial, several per bill, applied to a bill (pay app / draw), retainage release ── */
function applyPayment(iv, pay){
  var a = amtOf(iv), amt = r2(pay && pay.amount); if (!(amt > 0)) return { error: 'Enter the amount received.' };
  var bal = r2(a - paidOf(iv)); if (amt > bal + 0.005) return { error: 'That is more than the ' + money(bal) + ' still open on this bill.' };
  var l = arr(iv.payments).slice();
  if (!l.length && paidOf(iv) > 0) l.push({ id: 'pay_prev', amount: paidOf(iv), date: ymd(iv.paidDate || iv.date), method: 'earlier', note: 'paid before the ledger' });
  var rec = { id: s(pay.id) || ('pay_' + Date.now().toString(36)), amount: amt, date: ymd(pay.date) || ymd(new Date().toISOString()), method: s(pay.method).slice(0, 30), ref: s(pay.ref).slice(0, 40), by: s(pay.by).slice(0, 60), at: s(pay.at) };
  if (s(iv.payAppId)) rec.payAppId = s(iv.payAppId);
  if (s(iv.billDrawId)) rec.drawId = s(iv.billDrawId);
  l.push(rec);
  var tot = r2(l.reduce(function(t, x){ return t + num(x.amount); }, 0)), full = tot >= a - 0.005;
  var patch = { payments: l, partialPaid: full ? undefined : tot, amountPaid: tot, openBalance: r2(Math.max(0, a - tot)), status: full ? 'paid' : 'partial' };   /* patch MONEYFLOW: + the open balance (the portal, reminders) */
  if (full) { patch.paidDate = rec.date; patch.paid = true; }
  if (full && kindOf(iv) === 'release') patch.retainageReleasedPaidAt = rec.date;
  return { patch: patch, total: tot, balance: r2(Math.max(0, a - tot)), full: full };
}

/* ── the 1-day grace (STAGESYNC's project.billGrace, else 24 h from when 100 % was first seen) ── */
var GRACE_MS = 24 * 3600e3;
function graceOk(p, b, now){
  now = num(now) || Date.now();
  var g = p && p.billGrace;
  if (g && typeof g === 'object') {
    if (g.state === 'hold') return { ok: false, why: 'held on the job (1-day grace: Hold)' };
    if (g.state === 'wait' && now < Date.parse(g.until || 0)) return { ok: false, why: 'the 1-day grace runs until ' + s(g.until).slice(0, 16).replace('T', ' '), until: s(g.until) };
    if (g.state === 'released' || (g.state === 'wait' && now >= Date.parse(g.until || 0))) return { ok: true };
  }
  var at = Date.parse(s(p && (p.pct100At || p.progress100At)) || s(b && b.seen100At) || '');
  if (!isFinite(at)) return { ok: false, why: '100 % was just reached — the bill is made after the 1-day grace', need: 'seen' };
  if (now - at < GRACE_MS) return { ok: false, why: 'the 1-day grace runs until ' + new Date(at + GRACE_MS).toISOString().slice(0, 16).replace('T', ' '), until: new Date(at + GRACE_MS).toISOString() };
  return { ok: true };
}
/* a change order's work is done: marked by a person (CARDSRC's workDone / workDoneAt), or its own progress at 100 % + the 1-day grace */
function coDone(co, now){
  if (!co) return false; now = num(now) || Date.now();
  if ((co.workDone && typeof co.workDone === 'object') || s(co.workDoneAt)) return true;
  var pc = num([co.progress, co.pct, co.percentComplete].filter(function(x){ return x != null && x !== ''; })[0]);
  if (pc < 100) return false;
  var at = Date.parse(s(co.progress100At || co.completedAt || co.progressAt));
  return isFinite(at) && now - at >= GRACE_MS;
}

/* ── the bills that are due now (drafts — they go to ✅ Approvals; nothing is sent) ─────────────────────
   ctx: { invs, cos (approved change orders), expenses, now, today } → [{ key, kind, label, amount, gross, retainage, depositCredit, drawId?, coId?, lines?, why }]
   + .waiting: [{ label, why }] (a bill that is not due yet, said why) */
function contractOf(p){ return r2(p && (p.contract != null && p.contract !== '' ? p.contract : p.contractAmount)); }
function coWay(b, c){ var w = b.co[id6(c.id)] || 'same'; if (w !== 'same') return w; return usesPayApps(b) ? 'sov' : (b.method === 'progress' ? 'progress' : 'lump'); }
function grossOf(iv){ return r2(num(iv.gross) || (amtOf(iv) + num(iv.retainage) + num(iv.depositCredit))); }
function due(p, ctx){
  ctx = ctx || {};
  var b = setupOf(p), out = [], wait = []; out.waiting = wait; out.setup = b;
  if (!p || !p.id || b.inferred) return out;
  var now = num(ctx.now) || Date.now(), today = ymd(ctx.today) || ymd(new Date(now).toISOString());
  var L = jobInvs(p, ctx.invs), contract = contractOf(p), pct = clamp(p.pct, 0, 100);
  var cos = arr(ctx.cos), inPct = cos.filter(function(c){ return coWay(b, c) === 'progress'; });
  var ctd = r2(contract + inPct.reduce(function(t, c){ return t + num(c.amt != null ? c.amt : c.amount != null ? c.amount : c.total); }, 0));
  var have = {}; L.forEach(function(iv){ if (s(iv.billKey)) have[s(iv.billKey)] = iv; });
  var depBilled = r2(L.filter(function(iv){ return kindOf(iv) === 'deposit'; }).reduce(function(t, iv){ return t + amtOf(iv); }, 0));
  var credLeft = r2(Math.max(0, depBilled - L.reduce(function(t, iv){ return t + num(iv.depositCredit); }, 0)));
  var prevGross = r2(L.filter(function(iv){ var k = kindOf(iv); return k === 'bill' || k === 'payapp'; }).reduce(function(t, iv){ return t + grossOf(iv); }, 0));
  var prevRet = r2(L.filter(function(iv){ var k = kindOf(iv); return k === 'bill'; }).reduce(function(t, iv){ return t + num(iv.retainage); }, 0));
  function push(o){
    if (have[o.key]) return;
    var ret = o.sep ? r2(o.gross * num(b.retainage.work) / 100) : r2(Math.max(0, retainageSplit(b, prevGross + o.gross, 0, ctd).total - prevRet));   /* a change order billed on its own: the work rate on it */
    if (ret > o.gross) ret = o.gross;
    var cr = o.noCredit ? 0 : Math.min(credLeft, r2(o.gross - ret));
    o.retainage = ret; o.depositCredit = r2(cr); o.amount = r2(o.gross - ret - cr);
    if (!(o.amount > 0.004) && !(o.gross > 0.004)) return;
    credLeft = r2(credLeft - cr); if (!o.sep) { prevGross = r2(prevGross + o.gross); prevRet = r2(prevRet + ret); }
    out.push(o);
  }
  /* the deposit / retainer up front (once the job has a signed contract amount) */
  if (b.deposit.on && (b.method !== 'sov' && b.method !== 'aia' || b.deposit.v > 0)) {
    var dv = b.deposit.type === 'pct' ? r2(contract * b.deposit.v / 100) : b.deposit.v;
    if (b.deposit.type === 'pct' && !(contract > 0)) wait.push({ label: 'Deposit', why: 'enter the contract amount first (the deposit is ' + b.deposit.v + '% of it)' });
    else if (dv > 0 && !(depBilled > 0) && !have['dep']) { credLeft = r2(credLeft + dv); out.push({ key: 'dep', kind: 'deposit', label: 'Deposit / retainer', gross: dv, amount: dv, retainage: 0, depositCredit: 0, why: (b.deposit.type === 'pct' ? b.deposit.v + '% of the contract' : 'the deposit in the setup') + ' — credited against the later bills' }); }
  }
  var g = null; function grace(){ return g || (g = graceOk(p, b, now)); }
  if (b.method === 'lump' || b.method === 'deposit') {
    if (pct >= 100) {
      var gr = grace();
      if (!gr.ok) wait.push({ label: 'Final bill', why: gr.why, need: gr.need });
      else push({ key: 'final', kind: 'bill', label: 'Final bill', gross: r2(ctd - prevGross), isFinal: true, why: 'job at 100 % — contract ' + money(ctd) + ' less billed ' + money(prevGross) });
    } else wait.push({ label: 'Final bill', why: 'billed when the job reaches 100 % (then the 1-day grace)' });
  }
  if (b.method === 'draws') {
    b.draws.forEach(function(d, i){
      var key = 'draw_' + d.id; if (have[key]) return;
      var hit = false, why = '';
      if (d.trigger === 'pct') { hit = pct >= num(d.at); why = hit ? 'job at ' + pct + '% (draw at ' + num(d.at) + '%)' : 'when the job reaches ' + num(d.at) + '%'; }
      else if (d.trigger === 'milestone') { hit = !!d.reachedAt; why = hit ? 'milestone marked reached' : 'when "' + (d.name || 'the milestone') + '" is marked reached'; }
      else if (d.trigger === 'stage') { hit = !!d.stage && low(s(p.jobStage) + ' ' + s(p.status) + ' ' + s(p.stage)).indexOf(low(d.stage)) >= 0; why = hit ? 'job stage ' + d.stage : 'when the job stage is ' + (d.stage || '(name the stage)'); }
      else if (d.trigger === 'date') { hit = !!d.date && today >= d.date; why = hit ? 'date ' + d.date + ' reached' : 'on ' + (d.date || '(enter the date)'); }
      var last = i === b.draws.length - 1, at100 = (d.trigger === 'pct' && num(d.at) >= 100) || (last && d.trigger !== 'date' && pct >= 100);
      if (hit && at100) { var gr2 = grace(); if (!gr2.ok) { wait.push({ label: d.name || 'Draw ' + (i + 1), why: gr2.why, need: gr2.need }); return; } }
      if (!hit) { wait.push({ label: d.name || 'Draw ' + (i + 1), why: why }); return; }
      var gross = d.type === 'amt' ? d.v : r2(ctd * d.v / 100);
      if (!(gross > 0)) { wait.push({ label: d.name || 'Draw ' + (i + 1), why: d.type === 'pct' && !(ctd > 0) ? 'enter the contract amount' : 'enter the draw amount' }); return; }
      push({ key: key, kind: 'bill', drawId: d.id, label: (d.name || 'Draw ' + (i + 1)), gross: gross, isFinal: last && pct >= 100, why: why + ' — ' + (d.type === 'amt' ? money(d.v) : d.v + '% of ' + money(ctd)) });
    });
  }
  /* change orders billed on their own: only when the CO work is done (marked, or its progress at 100 % + the 1-day grace) */
  cos.forEach(function(c){
    if (coWay(b, c) !== 'lump') return;
    var key = 'co_' + id6(c.id); if (have[key] || L.some(function(iv){ return s(iv.coId) === s(c.id); })) return;
    var a = r2(c.amt != null ? c.amt : c.amount != null ? c.amount : c.total), nm = 'Change order' + (s(c.coNum || c.number || c.num) ? ' #' + s(c.coNum || c.number || c.num) : '');
    if (!coDone(c, now)) { wait.push({ label: nm, why: 'CO work not done yet — billed when its work is marked done' }); return; }
    if (a > 0) push({ key: key, kind: 'co', coId: s(c.id), label: nm + (s(c.desc || c.title) ? ' — ' + s(c.desc || c.title).slice(0, 60) : ''), gross: a, noCredit: true, sep: true, why: 'CO work done' });
  });
  return out;
}
/* progress billing: the bill at the job's % (or the % a person types) */
function progressBill(p, ctx, atPct){
  ctx = ctx || {};
  var b = setupOf(p), L = jobInvs(p, ctx.invs), contract = contractOf(p), pct = clamp(atPct == null ? p.pct : atPct, 0, 100);
  var inPct = arr(ctx.cos).filter(function(c){ return coWay(b, c) === 'progress'; });
  var ctd = r2(contract + inPct.reduce(function(t, c){ return t + num(c.amt != null ? c.amt : c.amount != null ? c.amount : c.total); }, 0));
  if (!(ctd > 0)) return { error: 'Enter the contract amount first.' };
  var prevGross = r2(L.filter(function(iv){ return kindOf(iv) === 'bill'; }).reduce(function(t, iv){ return t + grossOf(iv); }, 0));
  var prevRet = r2(L.filter(function(iv){ return kindOf(iv) === 'bill'; }).reduce(function(t, iv){ return t + num(iv.retainage); }, 0));
  var depBilled = r2(L.filter(function(iv){ return kindOf(iv) === 'deposit'; }).reduce(function(t, iv){ return t + amtOf(iv); }, 0));
  var credLeft = r2(Math.max(0, depBilled - L.reduce(function(t, iv){ return t + num(iv.depositCredit); }, 0)));
  var target = r2(ctd * pct / 100), gross = r2(target - prevGross);
  if (!(gross > 0.004)) return { error: 'Nothing new to bill at ' + pct + '% — ' + money(prevGross) + ' is already billed.' };
  if (pct >= 100) { var gr = graceOk(p, b, ctx.now); if (!gr.ok) return { error: 'Final progress bill waits: ' + gr.why + '.', need: gr.need }; }
  var ret = r2(Math.max(0, retainageSplit(b, target, 0, ctd).total - prevRet)); if (ret > gross) ret = gross;
  var cr = Math.min(credLeft, r2(gross - ret));
  return { key: 'prog_' + Math.round(pct * 10), kind: 'bill', label: 'Progress bill — ' + pct + '% complete', pct: pct, ctd: ctd, target: target, prevGross: prevGross, gross: gross, retainage: ret, depositCredit: r2(cr), amount: r2(gross - ret - cr), isFinal: pct >= 100,
    why: money(ctd) + ' × ' + pct + '% = ' + money(target) + ', less billed ' + money(prevGross) + (ret ? ', retainage ' + money(ret) : '') + (cr ? ', deposit credit ' + money(cr) : '') };
}
/* T&M / unit price: approved, not yet billed records × the rate typed for them (no rate → listed, not billed) */
function recordsBill(p, ctx){
  var b = setupOf(p), R = {}; b.rates.forEach(function(r){ R[r.id] = r; });
  var lines = [], noRate = [], notAppr = 0;
  b.records.forEach(function(x){
    if (x.billedOn) return;
    if (!x.approved) { notAppr++; return; }
    var r = R[x.rateId];
    if (!r || r.rate == null) { noRate.push(x); return; }
    if (!(x.qty > 0)) return;
    lines.push({ id: x.id, date: x.date, desc: (x.desc || r.label) + ' — ' + x.qty + ' ' + (r.unit || '') + ' × ' + money(r.rate), qty: x.qty, rate: r.rate, amt: r2(x.qty * r.rate) });
  });
  var gross = r2(lines.reduce(function(t, l){ return t + l.amt; }, 0));
  return { kind: 'bill', label: b.method === 'unit' ? 'Unit price bill' : 'Time & materials bill', lines: lines, gross: gross, noRate: noRate, notApproved: notAppr, key: 'rec_' + lines.map(function(l){ return l.id; }).join('.').slice(0, 80) };
}
/* cost-plus: approved costs not yet billed + the fee % typed from the contract (no fee % → nothing billed) */
function costPlusBill(p, ctx){
  ctx = ctx || {};
  var b = setupOf(p), pid = s(p.id), lines = [];
  arr(ctx.expenses).forEach(function(x){ if (s(x.pid) === pid && !x.deleted && !x.overhead && (x.approved === true || x._posted === true) && !x.billedOn) lines.push({ id: 'exp_' + id6(x.id), src: 'expense', date: ymd(x.date), desc: s(x.vendor || x.desc || 'Expense').slice(0, 80), amt: r2(x.amt != null ? x.amt : x.amount) }); });
  arr(ctx.invs).forEach(function(iv){ if (s(iv.pid || iv.projectId) === pid && low(iv.type) === 'sub' && !isVoid(iv) && (/^(approved|ready|paid)$/.test(low(iv.status)) || iv.approved === true) && !iv.billedOn) lines.push({ id: 'sub_' + id6(iv.id), src: 'sub bill', date: ymd(iv.date), desc: s(iv.sub || iv.vendor || 'Sub bill').slice(0, 80), amt: amtOf(iv) }); });
  b.costPlus.costs.forEach(function(c){ if (c.approved && !c.billedOn) lines.push({ id: 'cp_' + c.id, src: 'entered', date: c.date, desc: c.desc, amt: c.amt }); });
  var billed = {}; jobInvs(p, ctx.invs).forEach(function(iv){ arr(iv.costLines).forEach(function(l){ billed[s(l.id)] = 1; }); });
  lines = lines.filter(function(l){ return !billed[l.id] && l.amt > 0; });
  var cost = r2(lines.reduce(function(t, l){ return t + l.amt; }, 0)), fee = b.costPlus.feePct == null ? null : r2(cost * b.costPlus.feePct / 100);
  return { kind: 'bill', label: 'Cost-plus bill', lines: lines, cost: cost, feePct: b.costPlus.feePct, fee: fee, gross: fee == null ? 0 : r2(cost + fee), needFee: fee == null, key: 'cp_' + lines.map(function(l){ return l.id; }).join('.').slice(0, 80) };
}

/* ── the pay app cut-off (internal reminder to the PM / office) ──────────── */
function lastDay(y, m){ return new Date(Date.UTC(y, m, 0)).getUTCDate(); }
function cutoffNext(day, today){
  var t = ymd(today); if (!t || !(num(day) >= 1)) return '';
  var y = +t.slice(0, 4), m = +t.slice(5, 7), d = Math.min(num(day), lastDay(y, m));
  var c = y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  if (c >= t) return c;
  m++; if (m > 12) { m = 1; y++; } d = Math.min(num(day), lastDay(y, m));
  return y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
}
function daysTo(a, b){ return Math.round((Date.parse(ymd(b) + 'T12:00:00Z') - Date.parse(ymd(a) + 'T12:00:00Z')) / 864e5); }
/* → null | { cutoff, days, stage: 'ahead' | 'today' } */
function cutoffRemind(b, today){
  if (!b || !b.cutoffDay) return null;
  var c = cutoffNext(b.cutoffDay, today); if (!c) return null;
  var d = daysTo(today, c);
  if (d === 0) return { cutoff: c, days: 0, stage: 'today' };
  if (d === b.remindDays) return { cutoff: c, days: d, stage: 'ahead' };
  return null;
}

/* ── reading a contract: the billing requirements it STATES (only numbers literally in the document) ─────────── */
var REQ = /\b(shall|must|required|requires|is\s+required|are\s+required|will\s+be\s+required|mandatory)\b/i;
function snip(t, i, n){ var a = Math.max(0, i - 40), z = Math.min(t.length, i + (n || 120)); return (a ? '…' : '') + t.slice(a, z).replace(/\s+/g, ' ').trim() + (z < t.length ? '…' : ''); }
function sentenceAt(t, i){ var a = t.lastIndexOf('.', i - 1), z = t.indexOf('.', i); a = a < 0 ? Math.max(0, i - 200) : a + 1; z = z < 0 ? Math.min(t.length, i + 200) : z; return t.slice(a, z); }
function moneyStr(v){ var x = num(v); return x > 0 ? r2(x) : null; }
function detect(text){
  var t = s(text).replace(/\r/g, '').replace(/[ \t]+/g, ' '); if (t.length < 20) return { found: [], setup: null, mandatory: false };
  var found = [], setup = {}, m;
  function add(k, label, value, idx, len){ var sen = sentenceAt(t, idx), mand = REQ.test(sen); found.push({ k: k, label: label, value: value, quote: snip(t, idx, len || 140), mandatory: mand }); return mand; }
  /* AIA-style pay application */
  if ((m = /\b(AIA\b[^.\n]{0,40}|G70[23]\b|applications?\s+for\s+payment|pay(?:ment)?\s+applications?)/i.exec(t))) { if (add('aia', 'AIA-style pay application', 'yes', m.index)) setup.aiaRequired = true; setup.method = 'aia'; }
  if ((m = /\bschedule\s+of\s+values\b/i.exec(t))) { if (add('sov', 'Schedule of values', 'yes', m.index)) setup.sovRequired = true; if (!setup.method) setup.method = 'sov'; }
  /* retainage */
  var rx = /\b(retainage|retention|retained|withh(?:eld|old))\b[^.\n%]{0,60}?(\d{1,2}(?:\.\d+)?)\s*(%|percent)|(\d{1,2}(?:\.\d+)?)\s*(%|percent)\s*(?:shall\s+be\s+)?(?:retainage|retention|retained|withheld)/ig, rv = [];
  while ((m = rx.exec(t))) { var v = num(m[2] || m[4]); if (v > 0 && v <= 50) rv.push({ v: v, i: m.index, stored: /stored|on\s+site/i.test(m[0]), reduce: /reduc/i.test(t.slice(Math.max(0, m.index - 80), m.index + 40)) }); }
  var work = rv.filter(function(x){ return !x.stored && !x.reduce; });
  if (work.length) { var w0 = work[0], same = work.every(function(x){ return x.v === w0.v; }); if (same) { add('retainage', 'Retainage on work', w0.v + '%', w0.i); setup.retainage = { work: w0.v }; } else add('retainage_unclear', 'Retainage (two different % — check the paper)', work.map(function(x){ return x.v + '%'; }).join(' / '), w0.i); }
  var st = rv.filter(function(x){ return x.stored; })[0]; if (st) { add('retainage_stored', 'Retainage on stored materials', st.v + '%', st.i); setup.retainage = Object.assign({ work: setup.retainage ? setup.retainage.work : st.v }, setup.retainage || {}, { stored: st.v }); }
  if ((m = /\breduc\w*[^.\n]{0,80}\b(retainage|retention)\b[^.\n]{0,120}?\b(50|fifty)\s*(%|percent)|\b(50|fifty)\s*(%|percent)\s+(?:complete|completion)[^.\n]{0,120}?\b(retainage|retention)\b[^.\n]{0,60}?\breduc/i.exec(t))) {
    var sen2 = sentenceAt(t, m.index), to = /\bto\s+(\d{1,2}(?:\.\d+)?)\s*(%|percent)/i.exec(sen2), none = /\b(no\s+further|zero|0\s*%|no\s+additional)\b/i.test(sen2);
    add('retainage_reduce', 'Retainage reduced at 50 % complete', to ? 'to ' + num(to[1]) + '%' : none ? 'to 0%' : 'reduced (rate not stated)', m.index);
    if (to || none) { setup.retainage = Object.assign({ work: 0 }, setup.retainage || {}); setup.retainage.reduce = { on: true, to: to ? num(to[1]) : 0 }; }
  }
  /* deposit / retainer */
  if ((m = /\b(deposit|down\s*payment|retainer|advance\s+payment|mobilization\s+payment)\b[^.\n$%]{0,50}?(?:\$\s?([\d,]+(?:\.\d{2})?)|(\d{1,2}(?:\.\d+)?)\s*(%|percent))/i.exec(t))) {
    if (m[2] && moneyStr(m[2])) { add('deposit', 'Deposit / retainer', money(moneyStr(m[2])), m.index); setup.deposit = { on: true, type: 'amt', v: moneyStr(m[2]) }; }
    else if (m[3]) { add('deposit', 'Deposit / retainer', num(m[3]) + '% of the contract', m.index); setup.deposit = { on: true, type: 'pct', v: num(m[3]) }; }
  }
  /* payment terms */
  if ((m = /\bpay(?:ment)?[- ]?(?:when|if)[- ]?paid\b/i.exec(t))) { add('terms', 'Payment terms', 'Pay-when-paid', m.index); setup.terms = { kind: 'pwp' }; }
  else if ((m = /\bnet\s*(\d{1,3})\b/i.exec(t))) { add('terms', 'Payment terms', 'Net ' + num(m[1]), m.index); setup.terms = { kind: 'net', days: num(m[1]) }; }
  else if ((m = /\bwithin\s+(\d{1,3})\s+(?:calendar\s+|business\s+)?days\s+(?:of|after|from)\s+(?:the\s+)?(?:receipt|invoice|submission|approval|date)/i.exec(t)) && /pay/i.test(sentenceAt(t, m.index))) { add('terms', 'Payment terms', 'Net ' + num(m[1]) + ' (within ' + num(m[1]) + ' days)', m.index); setup.terms = { kind: 'net', days: num(m[1]) }; }
  else if ((m = /\bdue\s+(?:up)?on\s+receipt\b/i.exec(t))) { add('terms', 'Payment terms', 'Due on receipt', m.index); setup.terms = { kind: 'receipt' }; }
  /* the billing cut-off day ("pay applications are due by the 25th of each month") */
  if ((m = /\b(pay(?:ment)?\s*app(?:lication)?s?|applications?\s+for\s+payment|invoices?|billings?|draw\s+requests?)\b[^.\n]{0,60}?\b(?:due|submitted|submit|received)\b[^.\n]{0,25}?\b(?:by|on|before|no\s+later\s+than)?\s*(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)\b(?:\s+(?:day\s+)?of\s+(?:each|every|the)\s+month)?/i.exec(t))) {
    var dd = num(m[2]); if (dd >= 1 && dd <= 31) { add('cutoff', 'Billing cut-off day', 'the ' + dd + (dd % 10 === 1 && dd !== 11 ? 'st' : dd % 10 === 2 && dd !== 12 ? 'nd' : dd % 10 === 3 && dd !== 13 ? 'rd' : 'th') + ' of each month', m.index); setup.cutoffDay = dd; }
  }
  /* other methods */
  if ((m = /\bcost[- ]plus\b|\bcost\s+of\s+the\s+work\s+plus\b/i.exec(t))) {
    add('costplus', 'Cost-plus', 'yes', m.index); if (!setup.method || setup.method === 'sov') setup.method = 'costplus';
    var f = /\b(?:fee|mark-?up|overhead\s+and\s+profit|contractor['’]?s\s+fee)\b[^.\n%]{0,40}?(\d{1,2}(?:\.\d+)?)\s*(%|percent)/i.exec(t); if (f) { add('fee', 'Contractor\'s fee', num(f[1]) + '%', f.index); setup.costPlus = { feePct: num(f[1]) }; }
  }
  if ((m = /\btime\s+(?:and|&)\s+materials?\b|\bT\s*&\s*M\b/i.exec(t))) { add('tm', 'Time & materials', 'yes', m.index); if (!setup.method) setup.method = 'tm'; }
  if ((m = /\bunit\s+prices?\b/i.exec(t))) { add('unit', 'Unit price', 'yes', m.index); if (!setup.method) setup.method = 'unit'; }
  /* a draw schedule: "25% upon completion of framing", "$5,000 at rough-in", "40% when the job is 50% complete" */
  var draws = [], dr = /(?:^|[\n;•\-•(]|\b(?:and|then)\s)\s*(?:(\d{1,3}(?:\.\d+)?)\s*(?:%|percent)|\$\s?([\d,]+(?:\.\d{2})?))\s*(?:of\s+the\s+(?:contract|total)(?:\s+(?:sum|price|amount))?\s*)?(?:is\s+|shall\s+be\s+|will\s+be\s+)?(?:due\s+|payable\s+|paid\s+)?(?:up)?(?:on|at|when|after|upon)\s+([^.;\n]{3,90})/ig;
  while ((m = dr.exec(t)) && draws.length < 12) {
    var what = s(m[3]).replace(/\s+/g, ' '), ctxw = t.slice(Math.max(0, m.index - 30), m.index + 10);
    if (/retain|retention|late|interest|per\s+month|annual/i.test(what + ' ' + ctxw)) continue;
    var dd2 = { name: what.slice(0, 80), type: m[1] ? 'pct' : 'amt', v: m[1] ? num(m[1]) : moneyStr(m[2]), fromDoc: true };
    if (!(dd2.v > 0) || (dd2.type === 'pct' && dd2.v > 100)) continue;
    var pc = /(\d{1,3})\s*%\s*(?:complete|completion)/i.exec(what), dt = /(\d{1,2})\/(\d{1,2})\/(\d{4})|\b(\d{4})-(\d{2})-(\d{2})\b/.exec(what);
    if (pc) { dd2.trigger = 'pct'; dd2.at = num(pc[1]); }
    else if (/\b(final|substantial)\s+completion\b|\bcompletion\s+of\s+(?:the\s+)?(?:work|project|job)\b|\bproject\s+completion\b/i.test(what)) { dd2.trigger = 'pct'; dd2.at = 100; }
    else if (dt) { dd2.trigger = 'date'; dd2.date = dt[3] ? dt[3] + '-' + String(dt[1]).padStart(2, '0') + '-' + String(dt[2]).padStart(2, '0') : dt[4] + '-' + dt[5] + '-' + dt[6]; }
    else dd2.trigger = 'milestone';
    draws.push(dd2);
    add('draw', 'Draw', (dd2.type === 'pct' ? dd2.v + '%' : money(dd2.v)) + ' — ' + dd2.name, m.index);
  }
  if (draws.length >= 2) { setup.draws = draws; if (!setup.method || setup.method === 'lump') setup.method = setup.method === 'aia' || setup.method === 'sov' ? setup.method : 'draws'; }
  else if (draws.length === 1 && /sign|execution|contract/i.test(draws[0].name) && !setup.deposit) { setup.deposit = { on: true, type: draws[0].type, v: draws[0].v }; }
  if (!setup.method) {
    if ((m = /\bprogress\s+(?:billing|payments?|invoic\w*)\b|\bmonthly\s+(?:progress\s+)?payments?\b/i.exec(t))) { add('progress', 'Progress billing', 'yes', m.index); setup.method = 'progress'; }
    else if ((m = /\blump[- ]sum\b|\bstipulated\s+sum\b|\bfixed[- ]price\b/i.exec(t))) { add('lump', 'Lump sum', 'yes', m.index); setup.method = setup.deposit ? 'deposit' : 'lump'; }
  }
  if (!found.length) return { found: [], setup: null, mandatory: false };
  return { found: found, setup: setup, mandatory: found.some(function(x){ return x.mandatory; }) };
}
/* patch PAYAPPINV: the same reading for a job that is not commercial: no pay application, no schedule of values */
function noPayApps(d){
  var o = d && d.setup ? JSON.parse(JSON.stringify(d.setup)) : {}; delete o.aiaRequired; delete o.sovRequired;
  if (o.method === 'aia' || o.method === 'sov') { delete o.method; if (arr(o.draws).length >= 2) o.method = 'draws'; }
  var f = arr(d && d.found).filter(function(x){ return x.k !== 'aia' && x.k !== 'sov'; });
  return { found: f, setup: o, mandatory: f.some(function(x){ return x.mandatory; }) };
}
/* a suggestion merged over the job's current setup (the person sees both; nothing is applied until approved) */
function merge(cur, sug){
  var c = clean(cur || {}), g = sug || {}, o = JSON.parse(JSON.stringify(c));
  if (g.method && MK[g.method]) o.method = g.method;
  ['aiaRequired', 'sovRequired'].forEach(function(k){ if (g[k]) o[k] = true; });
  if (g.retainage) { if (g.retainage.work != null) o.retainage.work = g.retainage.work; if (g.retainage.stored != null) o.retainage.stored = g.retainage.stored; if (g.retainage.reduce) o.retainage.reduce = g.retainage.reduce; }
  if (g.deposit) o.deposit = Object.assign({ on: true }, g.deposit);
  if (g.terms) o.terms = Object.assign({ days: o.terms.days }, g.terms);
  if (g.cutoffDay) o.cutoffDay = g.cutoffDay;
  if (g.draws && g.draws.length) o.draws = g.draws;
  if (g.costPlus && g.costPlus.feePct != null) o.costPlus.feePct = g.costPlus.feePct;
  return clean(o);
}
function describe(b){
  b = clean(b); var L = [(MK[b.method] || MK.lump).l];
  if (b.deposit.on) L.push('deposit ' + (b.deposit.type === 'pct' ? b.deposit.v + '%' : money(b.deposit.v)));
  L.push(b.retainage.work ? 'retainage ' + b.retainage.work + '%' + (b.retainage.stored != null && b.retainage.stored !== b.retainage.work ? ' (stored ' + b.retainage.stored + '%)' : '') + (b.retainage.reduce.on ? ', ' + b.retainage.reduce.to + '% after 50 %' : '') : 'no retainage');
  L.push(termsText(b));
  if (b.cutoffDay) { var cd = b.cutoffDay; L.push('cut-off the ' + cd + (cd % 10 === 1 && cd !== 11 ? 'st' : cd % 10 === 2 && cd !== 12 ? 'nd' : cd % 10 === 3 && cd !== 13 ? 'rd' : 'th') + ' of each month'); }
  if (b.draws.length && b.method === 'draws') L.push(b.draws.length + (b.draws.length === 1 ? ' draw' : ' draws'));
  if (b.method === 'costplus') L.push('fee ' + (b.costPlus.feePct == null ? '(enter %)' : b.costPlus.feePct + '%'));
  return L.join(' · ');
}

return { METHODS: METHODS, MK: MK, TERMS: TERMS, TRIGGERS: TRIGGERS, CO_WAYS: CO_WAYS, GRACE_MS: GRACE_MS,
  clean: clean, noPayApps: noPayApps, setupOf: setupOf, usesPayApps: usesPayApps, retainageSplit: retainageSplit, storedRate: storedRate, termsText: termsText, dueFor: dueFor,
  summary: summary, portalView: portalView, applyPayment: applyPayment, kindOf: kindOf, paidOf: paidOf, amtOf: amtOf,
  graceOk: graceOk, coDone: coDone, coWay: coWay, due: due, progressBill: progressBill, recordsBill: recordsBill, costPlusBill: costPlusBill,
  cutoffNext: cutoffNext, cutoffRemind: cutoffRemind, detect: detect, merge: merge, describe: describe, money: money, r2: r2 };
});
