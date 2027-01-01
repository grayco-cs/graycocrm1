/* ============================================================================
   GrayCo — JOB MONEY, the owner's decisions on Review 6 (patch MONEYREVIEW, owner 12/14).   /moneyreview.js
   Page half (the server half is netlify/functions/_lib/moneyreview.js; index.html patch MONEYREVIEW loads this file).

   1. SUB ACH (decision 1): Payroll → 🧾 Sub check run → "🏦 Bank payment file (CSV)" builds the file the bank's bulk-payment / ACH
      upload takes, from the APPROVED sub bills of that run only: one row per sub (payee name as the bank has it, the CRM's sub id,
      amount, pay date, memo with the invoice numbers). The amount is what is owed now — retainage held on a bill stays held.
      No sub bank details are kept in the CRM: the bank matches the payee it already has. QuickBooks bill-pay is gone.
   2. PAY APP = THE INVOICE (decision 3): when a pay app's ✅ Approvals card is approved (sent / scheduled), the CRM makes — or
      updates — its customer invoice by itself: id INV_PA_<job>_<pay app>, payAppId on it, amount = the pay app's current payment
      due, source 'pay-app' (the pay app already went out with its PDF — portal.js invMailWanted makes no second e-mail). An invoice the office already typed for the
      same job and the exact same amount, not tied to any pay app and not from an older draw (patch PAYAPPONE), is LINKED instead of a second one being made — so Money In,
      the cash forecast and the AR reminders count it once. A pay app marked paid marks its invoice paid.
      Runs after the lists arrive / the approvals change ("gc-sync-updated", "gc-approvals-changed") and when the job tiles draw —
      never on a timer. The ids are fixed, so two computers doing it at once make the same one invoice.
   3. RETAINAGE (decision 4): the job's money tiles get a "Retainage" tile — held from the customer on the pay apps (receivable,
      less what was billed) and held back from subs on their bills (payable, until released). Same math as the server
      (_lib/moneyreview.js retainageOf); the server puts the release reminder card on the office To-Do when the job is complete.
   Staff screens only. Nothing here contacts a customer, a sub or a GC.
   ========================================================================== */
(function (W, D) {
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function n2(v){ var x = parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return isFinite(x) ? x : 0; }
function r2(v){ return Math.round(n2(v) * 100) / 100; }
function money(v){ var x = r2(v); return (x < 0 ? '−' : '') + '$' + Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function day(v){ var t = s(v); if (/^\d{4}-\d{2}-\d{2}(T00:00|$)/.test(t)) return t.slice(0, 10); /* patch PAYAPPINV: sent at 8 PM on Dec 31 is Dec 31, not Jan 1 */ var d = new Date(t); if (isNaN(d.getTime())) return ''; try { return d.toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }); } catch (e) { return d.toISOString().slice(0, 10); } }
/* patch PAYAPPINV: the invoice of a pay application is due by the job's own terms (its billing setup, else the CRM's invoice terms, else 30 days); pay-when-paid has no date */
function dueOf(p, d, inv){
  try { var B = W && W._gcBillCore; if (B && p.billing && p.billing.terms) return B.dueFor(B.setupOf(p), d); } catch (e) {}
  try { var t = W && W._gcInvTerm ? W._gcInvTerm(inv) : null; if (t && t.days != null && isFinite(t.days)) return addDays(d, +t.days); } catch (e) {}
  return addDays(d, 30);
}
function gotOf(iv){ try { var M = W && W.GCOneSrc && W.GCOneSrc.inv; if (M) return M.got(iv); } catch (e) {} return Math.max(n2(iv.amountPaid), arr(iv.payments).reduce(function(t, x){ return x.deleted || x.voided ? t : t + n2(x.amount); }, 0)); }
function addDays(ds, n){ var d = new Date(ds + 'T12:00:00Z'); if (isNaN(d.getTime())) return ''; d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function csvCell(v){ var t = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return /[",\r\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; }
function isVoid(iv){ return /void|denied|rejected|cancel|deleted/.test(low(iv && iv.status)) || !!(iv && iv.deleted === true); }
function isPaid(iv){ return /^paid$/.test(low(iv && iv.status)) || !!(iv && iv.paid === true); }

/* ── pure core (the test loads this file in node too) ─────────────────────── */
function sentApps(p){ return arr(p && p.payApps).filter(function(a){ return a.id && !a.removed && a.status !== 'draft' && a.status !== 'void'; }).sort(function(a, b){ return n2(a.n) - n2(b.n); }); }
function retainageOf(p, invs){
  var apps = sentApps(p), last = apps[apps.length - 1];
  var heldIn = last ? Math.max(0, r2(n2(last.retainage) - n2(p.retainageBilled))) : 0;
  var pid = s(p && p.id), heldOut = 0, bySub = {};
  arr(invs).forEach(function(iv){
    if (low(iv.type) !== 'sub' || s(iv.pid || iv.projectId) !== pid || isVoid(iv) || iv.retainageReleased) return;
    var rt = r2(iv.retainage); if (!(rt > 0)) return;
    heldOut = r2(heldOut + rt); var nm = s(iv.sub || iv.vendor) || 'Sub'; bySub[nm] = r2((bySub[nm] || 0) + rt);
  });
  return { receivable: heldIn, billed: r2(p && p.retainageBilled), payable: heldOut, bySub: bySub };
}
/* the approval card ids a pay app can have (field-ops.js / gcp.js) */
function cardIdsOf(p, a){
  var pid = s(p.id), n = s(a.n).replace(/[^0-9]/g, '').slice(0, 4) || '1', out = [];
  if (a.v) return s(a.approvalId) ? [s(a.approvalId)] : [];   /* patch PAYAPPINV: an uploaded one names its own card (a new version is approved again) */
  if (s(a.approvalId)) out.push(s(a.approvalId));
  out.push('appr_payapp_' + pid.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60) + '_' + n);
  out.push('appr_gcp_pa_AIA_' + pid.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40) + '_' + n);
  return out;
}
var APPROVED = { sent: 1, scheduled: 1, sending: 1 };
function approvedCard(p, a, cards){
  var ids = cardIdsOf(p, a);
  for (var i = 0; i < ids.length; i++) { var c = cards[ids[i]]; if (c && APPROVED[low(c.status)]) return c; }
  return null;
}
function invIdFor(p, a){ return 'INV_PA_' + s(p.id).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60) + '_' + s(a.id).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40); }
/* what to do with one approved / paid pay app → { op: 'none' | 'make' | 'update' | 'link', id, inv?, patch? } */
/* patch PAYAPPONE: is this typed invoice (same job, same amount) the pay app's own? 'yes' · 'no' · 'ask' (a person decides in Approvals).
   Equal draws are common, and a pay app is often typed in weeks late, so the day it was typed says nothing. 'no' only when the invoice is
   from before the pay app's period AND was paid before it began: that is an older draw. */
function sameBill(p, a, iv){
  var prev = sentApps(p).filter(function(x){ return n2(x.n) < n2(a.n) && s(x.periodTo); }).pop(), from = day(a.periodFrom) || (prev ? addDays(day(prev.periodTo), 1) : ''), to = day(a.periodTo);
  var d = day(iv.date || iv.invoiceDate || iv.created), got = day(iv.paidDate || iv.lastPaidDate), paid = isPaid(iv), old = from && d && d < from;
  if (paid && got && from && got < from && (old || !d)) return 'no';
  if (old || (!from && d && to && d < addDays(to, -31))) return 'ask';
  return paid && a.status !== 'paid' ? 'ask' : 'yes';
}
function planFor(p, a, card, invs, taken){
  var due = r2(a.due != null ? a.due : a.amount), pid = s(p.id);
  var mine = arr(invs).filter(function(iv){ return s(iv.payAppId) === s(a.id) && s(iv.pid || iv.projectId) === pid && !isVoid(iv); })[0];
  if (mine) {
    var patch = {};
    if (!isPaid(mine) && due > 0 && Math.abs(r2(mine.amt != null ? mine.amt : mine.amount) - due) > 0.004 && s(mine.source) === 'pay-app') { patch.amt = due; patch.amount = due; }
    if (a.v && s(mine.source) === 'pay-app' && !isPaid(mine)) {   /* patch PAYAPPINV: a new version: its retainage, its paper and its number go with the amount */
      if (r2(mine.retainage) !== r2(a.retainage)) patch.retainage = r2(a.retainage); if (r2(mine.completedToDate) !== r2(a.completed)) patch.completedToDate = r2(a.completed);
      if (s(a.ref) && s(a.ref) !== s(mine.fileRef)) { patch.fileRef = s(a.ref); patch.fileName = s(a.fileName); }
      if (patch.amt != null && gotOf(mine) > 0.004) { patch.openBalance = Math.max(0, r2(due - gotOf(mine))); patch.status = patch.openBalance > 0.005 ? 'partial' : 'paid'; }
    }
    var waits = low(mine.status) === 'pm_review' && !!s(mine.reviewWhy);   /* a question in Approvals: never paid by itself */
    if (a.status === 'paid' && !isPaid(mine) && !waits && !(gotOf(mine) > 0)) { patch.status = 'paid'; patch.paidDate = day(a.paidAt) || day(new Date().toISOString()); }
    return Object.keys(patch).length ? { op: 'update', id: s(mine.id), patch: patch } : { op: 'none', id: s(mine.id) };
  }
  if (!(due > 0)) return { op: 'none' };
  var typed = arr(invs).filter(function(iv){
    if (s(iv.pid || iv.projectId) !== pid || !/^(client|customer)$/.test(low(iv.type)) || isVoid(iv) || s(iv.payAppId)) return false;
    return !(taken && taken[s(iv.id)]) && Math.abs(r2(iv.amt != null ? iv.amt : iv.amount) - due) < 0.005;
  }).map(function(iv){ return { iv: iv, is: sameBill(p, a, iv) }; }).filter(function(x){ return x.is !== 'no'; });
  var ask = typed.filter(function(x){ return x.is === 'ask'; })[0]; typed = (typed.filter(function(x){ return x.is === 'yes'; })[0] || {}).iv;
  if (typed) {
    var lp = { payAppId: s(a.id), payApp: s(a.n), payAppLinked: 'auto — same job and amount (owner 12/14: the pay app IS the invoice)' };
    if (a.status === 'paid' && !isPaid(typed)) { lp.status = 'paid'; lp.paidDate = day(a.paidAt) || day(new Date().toISOString()); }
    return { op: 'link', id: s(typed.id), patch: lp };
  }
  var d = day(a.sentOutside) || day(card && (card.sentAt || card.updatedAt)) || day(a.queuedAt) || day(new Date().toISOString());
  var inv = { id: invIdFor(p, a), pid: pid, type: 'client', drawType: 'Pay application ' + s(a.n), payAppId: s(a.id), payApp: s(a.n),
    client: s(p.client || p.customer), customer: s(p.client || p.customer), po: s(p.autoPO || p.po), autoPO: s(p.autoPO || p.po), project: s(p.name),
    desc: 'Pay application ' + s(a.n) + (a.periodTo ? ' — period to ' + s(a.periodTo) : '') + ' — ' + s(p.name), amt: due, amount: due,
    retainage: r2(a.retainage), completedToDate: r2(a.completed), date: d, invoiceDate: d, due: addDays(d, 30), dueDate: addDays(d, 30),
    status: a.status === 'paid' ? 'paid' : 'sent', sentAt: s(card && card.sentAt) || '', source: 'pay-app', fileRef: s(a.ref), fileName: s(a.fileName),
    createdBy: 'Pay app approved (MONEYREVIEW)', created: d, createdAt: new Date().toISOString() };
  if (a.sentOutside) { inv.sentOutside = day(a.sentOutside); inv.sentDate = inv.sentOutside; inv.sentAt = inv.sentOutside + 'T17:00:00.000Z'; }   /* patch PAYAPPINV: it went out by their website or our e-mail before; the CRM sends nothing */
  inv.due = inv.dueDate = dueOf(p, d, inv);
  if (a.status === 'paid') inv.paidDate = day(a.paidAt) || d;
  if (arr(invs).some(function(iv){ return s(iv.id) === inv.id; })) return { op: 'none', id: inv.id };   /* it was made before and voided by a person */
  if (ask) { inv.status = 'pm_review'; inv.sentAt = ''; delete inv.paidDate; inv.reviewWhy = 'Invoice ' + (s(ask.iv.invNum || ask.iv.num) || s(ask.iv.id)) + ' on this job has the same amount and is ' + (isPaid(ask.iv) ? 'already paid' : 'still open') + '. If that was pay application #' + s(a.n) + ', void this one; if not, approve it.'; }   /* not sure: it waits in Approvals */
  return { op: 'make', id: inv.id, inv: inv };
}
function plans(projects, invs, cardList){
  var cards = {}; arr(cardList).forEach(function(c){ if (s(c.id)) cards[s(c.id)] = c; });
  var out = [], taken = {};
  arr(projects).forEach(function(p){
    if (!p.id || p.deleted) return;
    sentApps(p).forEach(function(a){
      var card = approvedCard(p, a, cards);
      if (!card && a.status !== 'paid' && !a.sentOutside) return;       /* not approved yet: nothing (the pay app is not money owed until it went out) */
      var pl = planFor(p, a, card, invs.concat(out.filter(function(x){ return x.inv; }).map(function(x){ return x.inv; })), taken);
      if (pl.op === 'link') taken[pl.id] = 1;   /* patch PAYAPPONE: one invoice, one pay app */
      if (pl.op !== 'none') { pl.pid = s(p.id); pl.app = s(a.id); out.push(pl); }
    });
  });
  return out;
}
/* the bank's bulk-payment (ACH) upload: approved bills of the run, one row per sub */
function approvedInv(iv){
  if (!iv) return false;
  try { if (typeof W._gcInvoiceApproved === 'function') return !!W._gcInvoiceApproved(iv); } catch (e) {}
  return /^(approved|ready)$/.test(low(iv.status)) || iv.approved === true || !!iv.approvedAt;
}
function bankFile(run, invs){
  var byId = {}; arr(invs).forEach(function(iv){ if (s(iv.id)) byId[s(iv.id)] = iv; });
  var subs = {}, order = [], left = [], paid = {};
  arr(run && run.lines).forEach(function(l){
    var iv = byId[s(l.id)];
    if (!iv || !approvedInv(iv) || isPaid(iv)) { left.push({ sub: s(l.sub), amt: r2(l.amt), why: !iv ? 'bill not found' : isPaid(iv) ? 'already paid' : 'not approved yet' }); return; }
    var hd = W && W._gcSubPay && W._gcSubPay.hold ? W._gcSubPay.hold(iv, { run: s(run.date), method: 'bank' }) : null; if (hd) { left.push({ sub: s(l.sub), amt: r2(l.amt), why: hd.why }); return; }   /* patch PAYFULL: the same answer as the pay lists */
    var gross = r2(iv.amt != null ? iv.amt : l.amt), ret = r2(iv.retainage), net = iv.netPayable != null && s(iv.netPayable) !== '' ? r2(iv.netPayable) : r2(gross - ret), pp = W && W._gcPartPaid ? W._gcPartPaid(iv) : null;
    if (pp && pp.part) { net = r2(net - pp.paid); gross = pp.left; }   /* patch PARTPAID: what was paid before is not paid again */
    if (!(net > 0)) { left.push({ sub: s(l.sub), amt: gross, why: 'nothing owed now (retainage)' }); return; }
    var key = low(l.sub) || s(iv.subId);   /* one payee per sub name (the bank's payee); the CRM sub id from any of its bills */
    if (!subs[key]) { subs[key] = { payee: s(l.sub), id: s(iv.subId), amount: 0, invs: [], ret: 0 }; order.push(key); }
    paid[s(iv.id)] = net;   /* patch BILLONCE: what the file pays on each bill */
    var r = subs[key]; if (!r.id && s(iv.subId)) r.id = s(iv.subId); r.amount = r2(r.amount + net); r.ret = r2(r.ret + ret); r.invs.push(s(iv.invNum || l.invNum) || s(iv.id).slice(-6));
  });
  var rows = [['Payee name', 'Payee ID', 'Amount', 'Payment date', 'Memo', 'Reference']];
  var total = 0;
  order.forEach(function(k, i){
    var r = subs[k]; total = r2(total + r.amount);
    rows.push([r.payee, r.id, r.amount.toFixed(2), s(run.date), ('GrayCo inv ' + r.invs.join(', ') + (r.ret ? ' (retainage ' + r.ret.toFixed(2) + ' held)' : '')).slice(0, 80), 'GC' + s(run.date).replace(/-/g, '') + '-' + (i + 1)]);
  });
  return { csv: rows.map(function(l){ return l.map(csvCell).join(','); }).join('\r\n') + '\r\n', payees: order.length, total: total, left: left, paid: paid };
}
var core = { retainageOf: retainageOf, cardIdsOf: cardIdsOf, approvedCard: approvedCard, invIdFor: invIdFor, planFor: planFor, plans: plans, bankFile: bankFile, csvCell: csvCell };
if (typeof module !== 'undefined' && module.exports) { module.exports = core; }
if (!W || !D) return;
if (W._gcMoneyReview) return;

/* ── the page ─────────────────────────────────────────────────────────────── */
function crm(){ return W._crm || {}; }
function invsNow(){ var c = crm(); return arr(c.invoices || c.invs); }
function cardsNow(){
  var l = [];
  try { if (typeof W._gcCustApprovals === 'function') l = arr(W._gcCustApprovals().all); } catch (e) {}
  try { var ls = JSON.parse(localStorage.getItem('gc_approval_queue') || '[]'); if (Array.isArray(ls)) l = l.concat(arr(ls)); } catch (e) {}
  return l;
}
var ST = { runs: 0, made: 0, linked: 0, updated: 0, last: '' };
function signedIn(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return false; } }
function syncPayApps(){
  if (typeof W._setInvoices !== 'function' || !signedIn()) return 0;
  var ps = arr(crm().projects); if (!ps.length) return 0;
  var todo = plans(ps, invsNow(), cardsNow()); ST.runs++;
  if (!todo.length) return 0;
  W._setInvoices(function(prev){
    var L = Array.isArray(prev) ? prev.slice() : [], have = {};
    L.forEach(function(x, i){ if (x && x.id != null) have[s(x.id)] = i; });
    todo.forEach(function(t){
      if (t.op === 'make') { if (have[t.id] == null) { L.push(t.inv); have[t.id] = L.length - 1; ST.made++; } return; }
      var i = have[t.id]; if (i == null) return;
      L[i] = Object.assign({}, L[i], t.patch, { updatedAt: new Date().toISOString(), updatedBy: 'Pay app (MONEYREVIEW)' });
      if (t.op === 'link') ST.linked++; else ST.updated++;
    });
    return L;
  });
  ST.last = new Date().toISOString();
  try { console.log('[GC] 🏗 Pay app → invoice: ' + todo.length + ' change(s) (patch MONEYREVIEW)'); } catch (e) {}
  return todo.length;
}
var soonT = null;
function soon(){ if (soonT) return; soonT = setTimeout(function(){ soonT = null; try { syncPayApps(); } catch (e) {} try { wrapTiles(); } catch (e) {} }, 1500); }

/* the job's money tiles: + Retainage */
function wrapTiles(){
  var f = W._gcJobMoneyTiles; if (typeof f !== 'function') return false; if (f.__gcMR) return true;
  var w = function(j, kt, ue, u, canSee){
    var t = f.apply(this, arguments);
    try {
      if (canSee !== false && j && j.id && Array.isArray(t) && !t.some(function(x){ return x && x.l === 'Retainage'; })) {
        var R = retainageOf(j, invsNow());
        if (R.receivable > 0 || R.payable > 0 || R.billed > 0) {
          var v = []; if (R.receivable > 0) v.push(money(R.receivable) + ' owed to us'); if (R.payable > 0) v.push(money(R.payable) + ' we hold for subs'); if (!v.length) v.push('billed ' + money(R.billed));
          t.push({ l: 'Retainage', v: v.join(' · '), h: 'held on pay apps / sub bills — release reminder when the job is complete' });
        }
      }
    } catch (e) {}
    return t;
  };
  for (var k in f) { if (k.slice(0, 2) === '__') w[k] = f[k]; }
  w.__gcMR = true; W._gcJobMoneyTiles = w; soon(); return true;
}

W._gcMoneyReview = { core: core, sync: syncPayApps, bankFile: function(run, invs){ return bankFile(run, invs || invsNow()); }, retainage: function(p){ return retainageOf(p, invsNow()); }, state: function(){ return Object.assign({}, ST); } };
try { W.addEventListener('gc-sync-updated', soon); W.addEventListener('gc-approvals-changed', soon); } catch (e) {}
if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', soon); else soon();
try { console.log('[GC] 💵 Job money (patch MONEYREVIEW): pay app = the invoice · retainage tile · bank payment file — _gcMoneyReview.state()'); } catch (e) {}
})(typeof window !== 'undefined' ? window : null, typeof document !== 'undefined' ? document : null);
