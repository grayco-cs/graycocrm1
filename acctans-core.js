/* ============================================================================
   GrayCo — four accounting answers (patch ACCTANS, owner 12/24)   /acctans-core.js
   The rules only (pure: no screen, no network). The page (window.GCAcctAns) and the server (_lib/invhold.js, srvjobs.js) read the same file.

   hold    a customer invoice still waiting for "Approve & send" is not shown to the customer, not counted in what they owe and cannot be
           paid — through February 1, 2027 (owner: "until Feb 1, yes"). From February 2 (Memphis time) it is as before, by itself.
           Never held: one that was sent, that has money on it, that the customer already saw, or an old / history record.
   refund  a customer paid more than was billed on a job → what is due back and why. "Keep as credit" stays until the amount grows.
   payinv  a customer payment no invoice has → its own invoice, already paid by that payment. One fixed id per payment, so doing it twice
           (two computers, the server and a person) is still one invoice.
           plan() is the ONE decision, for every way a payment comes in: room under the contract → its own invoice; the contract is all
           billed → on the last paid invoice; a little left → its own invoice for only that. What is over shows on the Refund due card.
   ========================================================================== */
(function(root, make){ var C = make(typeof module !== 'undefined' && module.exports ? function(){ return require('./onesource-core.js'); } : function(){ return root.GCOneSrc; }); if (typeof module !== 'undefined' && module.exports) module.exports = C; else root.GCAcctAns = C; })(typeof window !== 'undefined' ? window : this, function(OS){
'use strict';
/* patch INVRULE (owner 12/24: "If pm sends invoice send invoice if pm has an automatic invoice then approve until Feb 1 then we can go live"):
   THE one date (Memphis). Before it an invoice the CRM made by itself waits on ONE card; from 12:00 AM that day a NEW one goes out by itself.
   A card that is already waiting stays, and its invoice stays hidden from the customer, until a person decides. Nothing else holds this date:
   netlify/functions/_lib/golive.js, _lib/apprtrust.js, _lib/invsend.js, invsend.js and invhold.js read it here. */
var SEND_FROM = '2027-02-01';
var MADE_MS = 24 * 3600e3;          /* a new invoice before the CRM has made its approval card */
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function r2(n){ return Math.round((+n || 0) * 100) / 100; }
function num(v){ var n = parseFloat(s(v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function usd(n){ n = r2(n); return (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function dayOf(ms){ return new Date(ms == null ? Date.now() : ms).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }); }
function I(){ return OS().inv; }
function pidOf(r){ return s(r && (r.pid || r.projectId || r.jobId)); }

/* ── hold ── */
/* it went out, a person approved it, or money came in on it */
function issued(r){
  if (s(r.shownAt) || s(r.sentAt) || s(r.emailedAt) || s(r.firstSentDate) || s(r.sentHow) || s(r._approvedAt) || r.approved === true || r._sentNow === true || byHand(r) || (r.apprNoSend && typeof r.apprNoSend === 'object')) return true;
  return arr(r.payments).length > 0 || (Array.isArray(r.onlinePays) && r.onlinePays.length > 0) || I().paid(r) || I().got(r) > 0;
}
function historyRec(r){ return r.importedHistory === true || r.noSend === true || r.historyOnly === true || r.recordOnly === true || !!s(r.fromPayment) || /quickbooks|^qb/i.test(s(r.source)) || !!r.qbId || !!r.qbKey || (s(r.source) === 'pay-app' && !!s(r.payAppId)); }
/* could it be held at all? (looks at the invoice only — the lists are read just for these) */
function candidate(r, now){ return !!r && !!s(r.id) && I().isCustomer(r) && !issued(r) && !historyRec(r) && I().balance(r) > 0; }
var GONE = /^(sent|recorded|approved|scheduled|sending|failed)$/;
/* '' = shown; else why it is not. c: { now, cards: the approvals list, seen: ids the customer already saw, wanted(r): the CRM makes an approval card for it } */
function why(r, c){
  c = c || {}; var now = c.now != null ? c.now : Date.now(), id = s(r && r.id);
  if (!candidate(r, now)) return '';
  if ((c.seen || []).some(function(x){ return s(x) === id; })) return '';
  var mine = arr(c.cards).filter(function(x){ return s((x.meta || {}).invoiceId) === id || s(x.id) === 'appr_inv_' + id; });
  var turn = function(x){ return low(x.status) === 'scheduled' && (x.meta || {}).goesAlone === true; };   /* one the CRM sends by itself, still in line (or stopped by the daily limit): not sent yet */
  if (mine.some(function(x){ return GONE.test(low(x.status)) && !turn(x); })) return '';
  if (mine.some(turn)) return 'waiting for its turn to be sent';
  if (/pending|ready_for_review/.test(low(r.status))) return 'waiting for approval';
  var ask = mine.filter(function(x){ return /^(invoice|final_invoice)$/.test(s(x.kind)) || s(x.id) === 'appr_inv_' + id; });
  if (ask.some(function(x){ return low(x.status) === 'waiting'; })) return 'waiting for approval';
  if (ask.some(function(x){ return low(x.status) === 'rejected'; })) return 'not approved';
  var made = [r.createdAt, r.created].map(s).filter(function(x){ return /T\d/.test(x); }).map(Date.parse).filter(isFinite)[0];
  if (!ask.length && made && now - made < MADE_MS && now >= made - 6e5 && (!c.wanted || c.wanted(r))) return 'waiting for approval';
  return '';
}
/* patch COSHOW (12/24): a change-order invoice that had been sent, whose work is done, left on "waiting for approval" with no approval anywhere: the
   customer does not see it and nobody is asked. A line on Data check; only when the approvals (c.loaded) and what customers saw (c.seen) are read. */
function stuckCO(r, c){
  c = c || {}; var now = c.now != null ? c.now : Date.now(), rel = Date.parse(s(r && r.coWaitReleasedAt)), id = s(r && r.id);
  if (!r || c.loaded !== true || !Array.isArray(c.seen) || !isFinite(rel) || now - rel < 6e5 || r.coWait || !r.coWorkDone || !s(r.coId) || !s(r.sentDate) || low(r.status) !== 'pending') return false;
  return !arr(c.cards).some(function(x){ return s((x.meta || {}).invoiceId) === id || s(x.id) === 'appr_inv_' + id; }) && !!why(r, c);
}
/* a person showed it: sent, by whom and when. shownAt = no automatic "invoice ready" text for it (custtext3.js) */
function showCO(r, who, at){ return Object.assign({}, r, { status: 'sent', shownBy: s(who) || 'CRM', shownAt: at, updatedAt: at }); }
var HOLD_SAY = 'Not shown to the customer until approved';

/* ── who sends it (patch INVRULE) ── */
function sendFromMs(){ for (var h = 5; h < 7; h++) { var t = Date.parse(SEND_FROM + 'T0' + h + ':00:00Z'); if (dayOf(t) === SEND_FROM) return t; } return Date.parse(SEND_FROM + 'T06:00:00Z'); }
function autoOn(now){ return (now == null ? Date.now() : +now) >= sendFromMs(); }
/* the CRM made it by itself: a draw, a stage, the deposit after signing, the billing setup, a walkthrough, retainage, a finished change order */
var CRM_MADE = /auto-?draw|^draw-plan$|^progress drag$|kickoff|walkthrough signed|^retainage|pay on completion|^server job|\(BILLMETHODS\)$|^schedule$|^system$/i;
function crmMade(r){ return !!r && (!!s(r.autoMade) || CRM_MADE.test(s(r.createdBy)) || (!s(r.createdBy) && /^system$/i.test(s(r.by))) || /^INV_(AUTO|DEP|FIN|WT|RET|BM)_/.test(s(r.id))); }
/* a person's own Send on it: { by, email, at } */
function press(r){ var p = r && r.sendPress; return p && typeof p === 'object' && s(p.email) && isFinite(Date.parse(s(p.at))) ? { by: s(p.by), email: low(p.email), at: s(p.at) } : null; }
/* a person sent it another way (own e-mail, a text with the PDF, handed over): no card and no second message */
function byHand(r){ return !!r && !press(r) && (r._sentFromField === true || !!s(r.sentHow) || (Array.isArray(r.sendLog) && r.sendLog.length > 0)); }
/* when it was ready: made, or its change-order work marked done */
function readyAt(r){ if (!r) return NaN; var made = s(r.createdAt) || s(r.created), l = (made ? [made] : [r.savedAt, r.date]).concat([r.coWaitReleasedAt]);   /* a later save or a new date does not make an old draft new */
  l = l.map(s).filter(Boolean).map(function(v){ return /^\d{4}-\d{2}-\d{2}$/.test(v) ? Date.parse(v + 'T12:00:00Z') : Date.parse(v); }).filter(isFinite); return l.length ? Math.max.apply(null, l) : NaN; }
/* may it go out by itself? only one the CRM made, ready on or after the date (what waited before stays with a person) */
/* the invoice's own payment terms ("net15", "receipt"); without any it is Net 30 */
function term(r){ var t = s(r && r.payTerms).toLowerCase().replace(/[^a-z0-9]/g, ''), m = /net(\d{1,3})/.exec(t) || /(\d{1,3})days?/.exec(t), n = m ? +m[1] : /receipt|immediate/.test(t) ? 0 : 30; return { days: n, label: n ? 'Net ' + n : 'Due on receipt' }; }
/* the due date it has when it is sent on that day (YYYY-MM-DD): one a person typed, or one still to come, stays; none, or one already passed → its terms from that day on */
function dueOn(r, day){ var have = s(r && (r.due || r.dueDate)).slice(0, 10); if (have && (r.dueTyped || have > day)) return have; var d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + term(r).days); return d.toISOString().slice(0, 10); }
function goesAlone(r, now){ return autoOn(now) && crmMade(r) && readyAt(r) >= sendFromMs() && I().amount(r) > 0 && r.needsAmount !== true; }

/* ── refund due ── */
function name(p){ return s(p && p.name) || 'the job'; }
function refundOf(p, invs, cos){
  var L = arr(invs).filter(function(r){ return I().ofJob(r, p) && I().isCustomer(r); }), billed = 0, got = 0, over = [];
  L.forEach(function(r){ var a = I().amount(r), g = I().got(r); billed += a; got += g; if (g - a > 0.005 && a > 0) over.push({ id: s(r.id), number: I().number(r), by: r2(g - a), got: r2(g) }); });
  var amount = r2(got - billed); if (!(amount > 0.005) || !(got > 0)) return null;
  var bits = over.map(function(x){ return 'invoice ' + x.number + ' was paid ' + usd(x.by) + ' too much'; });
  var w = OS().contractWith(p, cos, invs).waiting;
  return { pid: s(p.id), job: name(p), amount: amount, billed: r2(billed), paid: r2(got), over: over,
    why: 'The customer paid ' + usd(got) + ' and ' + usd(billed) + ' was billed' + (bits.length ? ' — ' + bits.slice(0, 3).join(', ') : '') + '.' + (w > 0.005 ? ' A change order for ' + usd(w) + ' still waits for approval or the customer’s signature.' : '') };
}
function kept(p, amount){ var k = p && p.refundKeep; return !!(k && typeof k === 'object' && !k.undone && r2(amount) <= r2(k.amount) + 0.005); }
function refundsDue(projects, invs, cos){
  var by = {}; arr(invs).forEach(function(r){ var k = pidOf(r); (by[k] = by[k] || []).push(r); });
  return arr(projects).map(function(p){ if (!s(p.id) || p.deleted === true || p.archived || p.importedHistory === true || p.historyOnly === true) return null; var o = refundOf(p, (by[s(p.id)] || []).concat(by[''] || []), cos); return o && !kept(p, o.amount) ? o : null; }).filter(Boolean);
}
/* which invoices the money comes off: the overpaid ones first, then the ones with the most received */
function splitRefund(p, invs, amount){
  var left = r2(amount), out = [], L = arr(invs).filter(function(r){ return I().ofJob(r, p) && I().isCustomer(r) && I().got(r) > 0; }).map(function(r){ var g = I().got(r); return { id: s(r.id), got: r2(g), over: Math.max(0, r2(g - I().amount(r))) }; });
  function take(k){ L.slice().sort(function(a, b){ return b[k] - a[k]; }).forEach(function(x){ var t = r2(Math.min(left, x[k])); if (t > 0.004) { out.push({ id: x.id, amount: t }); left = r2(left - t); x.got = r2(x.got - t); x.over = r2(Math.max(0, x.over - t)); } }); }
  take('over'); if (left > 0.004) take('got');
  var m = {}; out.forEach(function(x){ m[x.id] = r2((m[x.id] || 0) + x.amount); });
  return { left: left, parts: Object.keys(m).map(function(k){ return { id: k, amount: m[k] }; }) };
}

/* ── a payment → its own invoice ── */
function payAmt(x){ return r2(num(x && x.amount != null && x.amount !== '' ? x.amount : x && x.amt)); }
/* a payment kept without an id (the old payment list on the job) gets a fixed one from what it says; n = 1, 2 … for exact copies */
function payId(x, pid, n){ var id = s(x && x.id); if (id) return id; return 'JP-' + OS()._u.h32([pid, s(x.date || x.at).slice(0, 10), payAmt(x).toFixed(2), s(x.method), s(x.note || x.memo), n || 1].join('|')); }
function invId(pay){ var id = s(pay), c = id.replace(/[^A-Za-z0-9_-]/g, ''); return 'INV-PAY-' + (c === id && c.length <= 60 ? c : c.slice(0, 40) + '-' + OS()._u.h32(id)); }
function make(x, p, o){
  o = o || {}; var at = o.at || new Date().toISOString(), id = payId(x, s(p.id), o.n), amt = payAmt(x), day = s(x.date || x.paidDate || x.at).slice(0, 10) || dayOf(Date.parse(at)); if (!(amt > 0) || !s(p && p.id)) return null;
  var how = [s(x.method || x.payMethod), s(x.checkNo || x.check) ? '#' + s(x.checkNo || x.check) : ''].filter(Boolean).join(' '), cl = s(p.client || p.customer || p.clientName), po = s(p.autoPO || p.po);
  var row = { id: id, paymentId: id, type: 'Payment', amount: amt, date: day, at: at, by: s(o.by) || 'CRM' };
  if (s(x.method || x.payMethod)) row.method = s(x.method || x.payMethod); if (s(x.checkNo || x.check)) row.checkNo = s(x.checkNo || x.check); if (s(x.note || x.memo)) row.note = s(x.note || x.memo).slice(0, 200); if (s(x.payer)) row.payer = s(x.payer);
  return { id: invId(id), pid: s(p.id), type: 'client', drawType: 'Payment received', client: cl, customer: cl, po: po, autoPO: po, project: s(p.name), desc: 'Payment received ' + day + (how ? ' (' + how + ')' : ''), amt: amt,
    date: day, due: day, dueDate: day, status: 'paid', paid: true, paidDate: day, lastPaidDate: day, amountPaid: amt, partialPaid: 0, openBalance: 0, payments: [row], paymentId: id, fromPayment: id,
    createdBy: 'CRM (a payment with no invoice)', created: dayOf(Date.parse(at)), createdAt: at, updatedAt: at, companyId: s(p.companyId) || undefined };
}
/* what is left to bill under the contract; null = never a refund here (no contract amount, an archived or old imported job) */
function room(p, invs, cos){
  if (!p || p.deleted === true || p.archived || p.importedHistory === true || p.historyOnly === true || p.noSend === true) return null;
  var t = OS().contractWith(p, cos, invs).total; if (!(t > 0)) return null;
  return r2(t - arr(invs).filter(function(r){ return I().ofJob(r, p) && I().isCustomer(r); }).reduce(function(a, r){ return a + I().amount(r); }, 0));
}
/* the fields of an invoice with this payment on it (null = it has it already). A paid invoice whose earlier money was never listed gets a line
   for it first, so the new payment counts as money on top */
function addTo(v, row){
  var rest = I().paid(v) ? r2(I().receipts(v).filter(function(x){ return !x.row; }).reduce(function(t, x){ return t + x.amount; }, 0)) : 0;
  var had = rest > 0.004 ? { payments: [{ id: 'PRIOR-' + s(v.id), amount: rest, date: s(v.paidDate || v.lastPaidDate || v.date).slice(0, 10), method: 'earlier', note: 'Received before this list was kept' }].concat(arr(v.payments)) } : {};
  return I().withPayment(Object.assign({}, v, had), row);
}
/* THE decision for a payment with no invoice of its own → { act, invoice, … }
     have  an invoice has this payment already          make  its own paid invoice (as before)
     part  its own invoice for only what was left, the whole payment on it   put  on = the invoice it goes on (invoice = as it will be)
   o: { by, at, row: the payment line to keep, own: a person said it is for none of the open invoices } */
function plan(x, p, invs, cos, o){
  o = o || {}; var v = make(x, p, o); if (!v) return null; var amt = v.amt, id = v.fromPayment, row = o.row || v.payments[0]; v.payments = [row];
  var mine = arr(invs).filter(function(r){ return I().ofJob(r, p) && !I().isSubBill(r); });
  var hit = mine.filter(function(r){ return s(r.fromPayment) === id || s(r.id) === v.id || arr(r.payments).concat(arr(r.voidedPayments)).some(function(y){ return s(y.id) === id || s(y.paymentId) === id; }); })[0]; if (hit) return { act: 'have', invoice: hit };
  var left = room(p, mine, cos); if (left == null || left >= amt - 0.005) return { act: 'make', invoice: v };
  if (left > 0.005) { v.amt = left; return { act: 'part', invoice: v, over: r2(amt - left) }; }
  var L = mine.filter(function(r){ return I().isCustomer(r) && !r.archived && I().amount(r) > 0; }), last = function(a, b){ var d = function(r){ return s(r.paidDate || r.lastPaidDate || r.date).slice(0, 10); }; return d(b).localeCompare(d(a)) || s(b.id).localeCompare(s(a.id)); };
  var open = L.filter(function(r){ return I().balance(r) > 0.005; }).sort(last), t = (o.own ? null : open.filter(function(r){ return I().balance(r) <= amt + 0.005; })[0]) || L.filter(function(r){ return I().paid(r); }).sort(last)[0] || open[0], g = t && addTo(t, row);
  return g ? { act: 'put', on: s(t.id), row: row, invoice: Object.assign({}, t, g, { updatedAt: v.updatedAt }) } : { act: 'make', invoice: v };
}
/* …in words, for the job history */
function said(pl){
  return pl.act === 'put' ? 'the contract is all billed, so it is on invoice ' + I().number(pl.invoice) : pl.act === 'part' ? 'only ' + usd(pl.invoice.amt) + ' was left under the contract, so its invoice is for that (paid); ' + usd(pl.over) + ' is over'
    : 'there was no open invoice, so one was made for it (paid)';
}
/* the payments on a job that no customer invoice has, each with its fixed id: rows = the payments kept on the job + the CRM's payment list for it */
function loose(p, invs, rows){
  var pid = s(p.id), n = {}, L = arr(rows).filter(function(x){ return x.deleted !== true && !x.void && payAmt(x) > 0; }).map(function(x){ if (s(x.id)) return x; var k = [s(x.date || x.at).slice(0, 10), payAmt(x), s(x.method), s(x.note || x.memo)].join('|'); n[k] = (n[k] || 0) + 1; return Object.assign({}, x, { id: payId(x, pid, n[k]) }); });
  var mine = arr(invs).filter(function(r){ return I().ofJob(r, p) && !I().isSubBill(r); });
  var have = {}; mine.forEach(function(r){ if (s(r.fromPayment)) have[s(r.fromPayment)] = 1; arr(r.payments).concat(arr(r.voidedPayments)).forEach(function(x){ if (s(x.id)) have[s(x.id)] = 1; }); });
  return I().jobReceipts(mine.filter(function(r){ return I().isCustomer(r); }), L.filter(function(x){ return !have[s(x.id)]; })).filter(function(x){ return !x.invId && x.amount > 0 && x.row; }).map(function(x){ return x.row; });
}
return { send: { FROM: SEND_FROM, fromMs: sendFromMs, on: autoOn, crmMade: crmMade, press: press, byHand: byHand, readyAt: readyAt, goesAlone: goesAlone, term: term, dueOn: dueOn }, hold: { issued: issued, candidate: candidate, why: why, stuckCO: stuckCO, showCO: showCO, SAY: HOLD_SAY }, refund: { of: refundOf, due: refundsDue, kept: kept, split: splitRefund },
  payinv: { id: invId, payId: payId, make: make, room: room, plan: plan, addTo: addTo, said: said, loose: loose, amount: payAmt }, day: dayOf, usd: usd };
});
