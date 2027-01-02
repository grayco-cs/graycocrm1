/* onesource-core.js — patch ONESOURCE (owner 12/14: "the portal for this job has invoices in it but there's none here; it should
   have them. Portal and CRM are one and the same, everything should flow. Cross-check if things don't match or add up." and
   "we should be double checking our accounting stuff like that everywhere.")

   ONE file for the CRM page (index.html loads /onesource-core.js → window.GCOneSrc) and the servers (netlify/functions/portal.js
   uses its invoice rules — the SAME rule decides which invoices are a job's in the CRM folder and in the customer portal;
   netlify/functions/_lib/onesource.js runs the daily Data check with it). Pure: no network, no storage, no clock except opts.now.

   1. INVOICE RULES (inv.*): which invoice belongs to a job (its job id; an invoice with no job id only by the job's exact name — the
      portal has always done this, the CRM job did not: that is the "portal has invoices, the job has none" case), which ones a
      customer sees (never a draft / in-review / void / sub bill), number, amount, balance, paid.
   2. FOLDER ROWS (folderRows): the job's CRM-made papers listed read-only in its Files & Docs folders (no copies stored):
      Invoices, Change Orders, Contracts, Bid Responses (staff), Insurance Certs (staff), Receipts. "In portal" on what the
      customer's portal shows; sub data is never marked for the portal.
   3. DATA CHECK (jobFlags / companyFlags / checkAll): things that do not match or add up. Each flag says what is off, where,
      and the fix action a PERSON takes (open / link / set). Nothing here changes a record, least of all money.
   ========================================================================== */
(function(root, factory){
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root && typeof root === 'object') root.GCOneSrc = api;
})(typeof window !== 'undefined' ? window : null, function(){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function num(v){ if (v == null || v === '') return 0; if (typeof v === 'number') return isFinite(v) ? v : 0; var n = parseFloat(String(v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function money(n){ return Math.round(num(n) * 100) / 100; }
function usd(n){ var x = money(n); return (x < 0 ? '-' : '') + '$' + Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function clip(v, n){ var t = s(v); return t.length > n ? t.slice(0, n - 1) + '…' : t; }
function ymd(v){ var t = s(v); if (/^\d{4}-\d{2}-\d{2}/.test(t)) return ctDay(t); if (!t) return ''; var d = new Date(+v > 1e11 ? +v : t); return isNaN(d.getTime()) ? '' : ctDay(d.toISOString()); }
/* patch YEARBACK: a moment (…Z) is the day it was in Memphis: December 31, 7 PM is December 31, not January 1. A plain day, and midnight UTC (a day written as a moment), stay */
var CT = null; function ctDay(t){ if (!/^\d{4}-\d{2}-\d{2}T0[0-5]:.*Z$/.test(t) || /T00:00:00(\.0+)?Z$/.test(t)) return t.slice(0, 10);
  try { CT = CT || new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }); var x = CT.format(new Date(t)); return /^\d{4}-\d{2}-\d{2}$/.test(x) ? x : t.slice(0, 10); } catch (e) { return t.slice(0, 10); } }
function pidOf(r){ return s(r && (r.pid || r.projectId || r.jobId || r.project_id)); }
function h32(t){ t = String(t || ''); var h = 2166136261; for (var i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
function addrKey(a){ return low(a).replace(/\b(street|st|avenue|ave|road|rd|drive|dr|lane|ln|court|ct|boulevard|blvd|place|pl|cove|cv|circle|cir|highway|hwy|parkway|pkwy|suite|ste|apt|unit|usa|united states)\b\.?/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim(); }
function dupCore(){ try { if (typeof window !== 'undefined' && window.GCDupJob) return window.GCDupJob; } catch (e) {} try { if (typeof module !== 'undefined' && module.exports && typeof require === 'function') return require('./dupjob-core.js'); } catch (e) {} return null; }   /* patch DUPJOB5 */
function listOf(data, keys){ var seen = {}, out = []; keys.forEach(function(k){ arr(data && data[k]).forEach(function(r){ var id = s(r.id); if (id && seen[id]) return; if (id) seen[id] = 1; out.push(r); }); }); return out; }

var STAGES = ['Lead', 'Contacted', 'Appointment booked', 'Estimate sent', 'Contract signed + scheduled', 'In progress', 'Punch list', 'Final invoice', 'Closed'];
var AUT_STAGE = { signed: 4, materials: 4, in_progress: 5, inspection: 5, substantial: 6, complete: 7 };
var CLOSED = /complet|closed|done|paid in full|^paid$|warranty|archiv/i;
var DEAD = /lost|dead|cancel|void|declin/i;
var CO_IDS = { construction: 'Construction', mitigation: 'Restoration', environmental: 'Environmental' };

/* ── 1 · invoice rules (portal.js uses these: the same rule everywhere) ── */
function isCustomerInvoice(r){
  var ty = low(r.type);
  if (r.needsReview === true || r.reviewHold === true || ty === 'client-review') return false;
  if (/sub|vendor|bill|expense|cost/.test(ty)) return false;
  if (ty && !/client|customer|draw|progress|final|invoice/.test(ty)) return false;
  if (!ty && (r.sub || r.subId || r.vendor)) return false;
  if (/draft|pm_review|void|deleted|declined|denied|cancel/.test(low(r.status))) return false;
  if (r._pmDenied === true || r.deleted === true) return false;
  if (r.visibleAt) { var va = Date.parse(r.visibleAt); if (isFinite(va) && va > Date.now()) return false; }   /* patch PAYTERMS2: a progress drag's invoice — the customer's 2 minutes after the tap (Undo until then) */
  return true;
}
function isSubBill(r){ var ty = low(r.type); return /sub|vendor|supplier|bill/.test(ty) || (!ty && !!(r.sub || r.subId || r.vendor)); }
function isDeadInv(r){ return r.deleted === true || r.archived === true || /void|deleted|declined|denied|cancel|rejected/.test(low(r.status)) || r._pmDenied === true; }
function invNumber(r){
  var n = s(r.invNum || r.num || r.number || r.docNumber || r.qbNum || r.gcNo);   /* gcNo: the CRM's own number (patch INVNO) */
  if (n) return clip(n, 30);
  return s(r.po) ? clip('INV-' + s(r.po), 30) : 'INV-' + s(r.id).slice(-6);
}
function invAmount(r){ return money(num(r.amt != null ? r.amt : (r.amount != null ? r.amount : r.total))); }
function invOfJob(r, p){
  var pid = pidOf(r);
  if (pid) return pid === s(p.id);
  var nm = low(r.projectName || r.project || r.jobName);
  return !!(nm && nm === low(p.name));
}
function invLinked(r, p){ return pidOf(r) === s(p.id); }
/* patch MONEYFLOW (owner 12/23: "all money data shared throughout company, portal, all employees"): THE one rule for what was received
   on an invoice / bill and what is still owed. Every screen, the portal, the statement, reminders and the reports read this.
     marked paid (status paid, "paid" ticked)  → nothing owed, whatever the rows say (the Data check explains a short one)
     payment rows                              → their sum; a bounced / voided / reversed row does not count. Older records kept earlier
                                                 money only in amountPaid beside a newer row: when amountPaid + openBalance = the amount, that total
     no rows                                   → amountPaid / partialPaid (the payment ledger, online payments) / a number in paid,
                                                 else the amount less the open balance */
function invPaid(r){ if (!r) return false; var st = low(r.status); if (/unpaid|partial/.test(st)) return r.paidInFull === true; return /paid/.test(st) || r.paidInFull === true || r.paid === true || low(r.paid) === 'true'; }
function payAmt(x){ return num(x.amount != null && x.amount !== '' ? x.amount : x.amt); }
function payDead(x){ return x.deleted === true || x.voided === true || /void|bounced|reversed|failed|returned|declined/.test(low(x.status)); }
function payRows(r){ var seen = {}; return arr(r && r.payments).concat(arr(r && r.invoicePayments)).filter(function(x){ if (payDead(x)) return false; var id = s(x.id); if (id && seen[id]) return false; if (id) seen[id] = 1; return true; }); }
function sumRows(l){ return money(l.reduce(function(t, x){ return t + payAmt(x); }, 0)); }
function invGot(r){
  if (!r) return 0;
  var amt = invAmount(r), rows = payRows(r), sum = sumRows(rows);
  if (invPaid(r)) return rows.some(function(x){ return payAmt(x) < 0; }) ? sum : amt < 0 ? amt : Math.max(amt, sum);   /* a refund lowers what was received */
  var hasOb = r.openBalance != null && r.openBalance !== '' && isFinite(num(r.openBalance)), ob = hasOb ? num(r.openBalance) : (r.balance != null && r.balance !== '' ? num(r.balance) : null);
  if (arr(r.payments).length || arr(r.invoicePayments).length) {
    var ap = money(num(r.amountPaid)); if (rows.length && ap > sum && ob != null && Math.abs(ap + ob - amt) < 0.01) return ap;
    return sum;
  }
  if (undone(r)) return 0;   /* patch PAYTOTAL */
  var p = Math.max(typeof r.paid === 'number' ? r.paid : 0, num(r.amountPaid), num(r.paidAmount), num(r.partialPaid), num(r.paidAmt), num(r.received));
  if (p > 0) return money(amt > 0 ? Math.min(p, amt) : p);
  return ob != null && ob >= 0 && ob < amt ? money(amt - ob) : 0;
}
/* what is still owed: never below 0 on an invoice (overpaid = 0, see overpaidBy); a credit (an amount below 0) stays below 0 until it is used */
function invBalance(r){ if (!r || invPaid(r)) return 0; var amt = invAmount(r), b = money(amt - invGot(r)); return amt < 0 ? Math.min(0, b) : Math.max(0, b); }
function overpaidBy(r){ var amt = invAmount(r); return amt > 0 ? Math.max(0, money(invGot(r) - amt)) : 0; }
/* the money received, each payment on its own date (always adds up to invGot) */
function invReceipts(r){
  var rows = payRows(r), got = invGot(r), d0 = ymd(r.lastPaidDate || r.lastPaymentDate || r.paidDate || r.payDate || r.date), out = rows.map(function(x){ return { id: s(x.id || x.paymentId), date: ymd(x.date || x.paidDate || x.at) || d0, amount: money(payAmt(x)), row: x }; });
  var rest = money(got - sumRows(rows)); if (Math.abs(rest) > 0.004) out.push({ id: '', date: ymd(r.paidDate || r.lastPaidDate || r.lastPaymentDate || r.payDate || r.date), amount: rest, row: null });
  return out;
}
/* the fields to write when a payment comes in (null = that payment is already on it) or is taken off. ONE writer, so every field agrees:
   payments[] (earlier money kept only in a total gets its own row), amountPaid, partialPaid, openBalance, status, paid, paidDate. */
function settle(r, rows, day){
  var amt = invAmount(r), tot = sumRows(rows.filter(function(x){ return !payDead(x); })), full = amt > 0 && tot >= amt - 0.005, f = { payments: rows, amountPaid: tot, partialPaid: full ? 0 : tot, openBalance: Math.max(0, money(amt - tot)) };
  if (full) { f.status = 'paid'; f.paid = true; f.paidDate = day || ymd(r.paidDate) || ''; }
  else { f.status = tot > 0 ? 'partial' : (/paid|partial/.test(low(r.status)) ? (isSubBill(r) && (r.approved === true || r.approvedAt) ? 'approved' : 'sent') : r.status); f.paid = false; f.paidDate = ''; }
  return f;
}
function withPayment(r, p){
  if (!r || !p) return null; var id = s(p.id), all = arr(r.payments), day = ymd(p.date) || ymd(p.at);
  if (id && (all.some(function(x){ return s(x.id) === id || s(x.paymentId) === id; }) || arr(r.voidedPayments).some(function(x){ return (s(x.id) === id || s(x.paymentId) === id) && isOff(x, p); }) || s(r.paymentId) === id)) return null;
  var rows = all.slice(), was = invGot(r), have = sumRows(payRows(r)), row0 = Object.assign({}, p, { amount: money(payAmt(p)) });
  if (invPaid(r) && payAmt(p) > 0) return { payments: rows.concat([row0]), amountPaid: Math.max(invAmount(r), money(have + payAmt(p))), lastPaidDate: day };   /* already marked paid: this row is the proof of it; only rows above the total are "too much" */
  if (was > have + 0.004 && !offTotal(was, payRows(r), r.voidedPayments)) rows.unshift({ id: 'PRIOR-' + s(r.id), amount: money(was - have), date: ymd(r.lastPaidDate || r.paidDate || r.date), method: 'earlier', note: 'Received before this list was kept' });
  rows.push(row0);
  if (payAmt(p) < 0 && invPaid(r)) { var t = sumRows(rows); return { payments: rows, amountPaid: t }; }   /* money given back on a paid invoice: it stays closed, what was received goes down */
  var f = settle(r, rows, day); f.lastPaidDate = day; return f;
}
function withoutPayment(r, id, why){
  id = s(id); var all = arr(r && r.payments), hit = all.filter(function(x){ return s(x.id) === id || s(x.paymentId) === id; })[0]; if (!hit) return null;
  var was = invGot(r), have = sumRows(payRows(r)), rows = all.filter(function(x){ return x !== hit; });
  if (!invPaid(r) && was > have + 0.004 && !offTotal(was, payRows(r), r.voidedPayments)) rows.unshift({ id: 'PRIOR-' + s(r.id), amount: money(was - have), date: ymd(r.date), method: 'earlier', note: 'Received before this list was kept' });
  var last = rows.reduce(function(m, x){ var d = ymd(x.date); return d > m ? d : m; }, '');
  return Object.assign(settle(r, rows, last), { lastPaidDate: last, voidedPayments: arr(r.voidedPayments).concat([Object.assign({}, hit, { status: 'void', voidWhy: s(why), voidedAt: offAt(hit) })]) });
}
/* a check number only when a field says nothing else ("1234", "#1234", "Check no. 1234"); "Regions 1234 dep 12/1", "1234-1", "1234 (2 of 3)" = not sure = '' */
function cleanNo(v, word){ var m = /^(check|chk|ck)?\s*(?:no\.?|number|num\.?)?\s*#?\s*0*(\d{2,10})$/i.exec(s(v)); return m && (m[1] || !word) ? m[2] : ''; }
function checkNoOf(x){
  x = x || {}; var own = s(x.checkNo || x.checkNum || x.checkNumber || x.check); if (own) return cleanNo(own);
  var ref = s(x.ref || x.reference), n = cleanNo(ref, !/check/i.test(s(x.method || x.type))); if (n) return n;
  return cleanNo(x.memo, true) || cleanNo(x.note, true) || cleanNo(x.notes, true);
}
function otherCheck(a, b){ var x = checkNoOf(a), y = checkNoOf(b); return !!(x && y && x !== y); }
/* ── patch PAYJOIN (12/24): two copies of an invoice are JOINED payment by payment, never one list instead of the other. Before, the copy with the newer
   stamp won whole, so a payment only the other copy had was gone. One payment = its id; an old one without an id gets the same name on every
   computer (invoice, day, amount, way, check number, and which one of two equal ones it is). Taken off by a person = a mark in voidedPayments
   (voidedAt); it stays off, unless it is recorded again later. */
function rowAt(x){ var m = ''; ['voidedAt', 'editedAt', 'updatedAt', 'depositedAt', 'recordedAt', 'at'].forEach(function(k){ var v = s(x[k]); if (/^\d{4}-\d\d-\d\dT/.test(v) && v > m) m = v; }); return m; }
function hash36(v){ var a = 5381, b = 52711; for (var i = 0; i < v.length; i++) { var c = v.charCodeAt(i); a = ((a * 33) ^ c) >>> 0; b = ((b * 31) ^ c) >>> 0; } return a.toString(36) + b.toString(36); }
function keyed(invId, rows){
  var n = {}; return arr(rows).map(function(x){ var id = s(x.id) || s(x.paymentId); if (id) return { k: id, own: true, x: x };
    var f = 'OLD-' + hash36([s(invId), ymd(x.date || x.at), Math.round(payAmt(x) * 100), low(x.methodKey || x.method || x.type).replace(/[^a-z]/g, ''), checkNoOf(x)].join('|')); n[f] = (n[f] || 0) + 1; return { k: f + (n[f] > 1 ? '-' + n[f] : ''), own: false, x: x }; });
}
function same(a, b){ if (a === b) return true; if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false; var ks = {}; Object.keys(a).concat(Object.keys(b)).forEach(function(k){ ks[k] = 1; });
  return Object.keys(ks).every(function(k){ return a[k] === b[k] || (a[k] == null && b[k] == null) || (typeof a[k] === 'object' && typeof b[k] === 'object' && same(a[k], b[k])); }); }
function marksOf(invId){ var m = {}; for (var i = 1; i < arguments.length; i++) keyed(invId, arguments[i]).forEach(function(e){ if (!m[e.k] || s(e.x.voidedAt) > s(m[e.k].voidedAt)) m[e.k] = e.x; }); return m; }
/* a deposit date set by an old copy is no sign that somebody recorded the payment again */
function isOff(mark, x){ return !!mark && !(s(mark.voidedAt) && rowAt(x.depositedAt ? Object.assign({}, x, { depositedAt: '' }) : x) > s(mark.voidedAt)); }
/* the rows of two copies as one list; first = the copy that wins a tie; at2 = { key: when the second copy's row was written } */
function joinRows(invId, first, second, marks, at2, news){   /* news (patch OLDPRIOR2): only one of the two copies knows a payment was taken off */
  var A = keyed(invId, first), B = keyed(invId, second), by = {}, out = [], m = marks || {}; at2 = at2 || {};
  A.forEach(function(e){ by[e.k] = e; out.push(e); });
  var alone = A.filter(function(e){ return !B.some(function(f){ return f.k === e.k; }); });
  B.forEach(function(e){
    var h = by[e.k]; if (h) { var ta = rowAt(h.x), tb = rowAt(e.x); if (s(at2[e.k]) > tb) tb = s(at2[e.k]); if (tb > ta && !same(h.x, e.x)) h.x = e.x; return; }
    for (var i = 0; i < alone.length; i++) { var o = alone[i]; if (!o || (o.own && e.own) || Math.abs(payAmt(o.x) - payAmt(e.x)) > 0.004 || ymd(o.x.date || o.x.at) !== ymd(e.x.date || e.x.at) || otherCheck(o.x, e.x)) continue;   /* one copy knows its id, the other does not */
      alone[i] = null; if (e.own) { o.k = e.k; o.own = true; o.x = e.x; by[e.k] = o; } return; }
    by[e.k] = e; out.push(e);
  });
  out = out.filter(function(e){ return !isOff(m[e.k], e.x); });
  var allX = out.map(function(e){ return e.x; }); out = out.filter(function(e){ return !priorTwin(e.x, e.k, allX); });   /* patch PAYTOTAL */
  /* "received before" (one total) next to the very payments it stood for */
  var inA = {}, inB = {}; A.forEach(function(e){ inA[e.k] = 1; }); B.forEach(function(e){ inB[e.k] = 1; });
  out = out.filter(function(e){ var two = inA[e.k] && inB[e.k]; if (!/^PRIOR[-_]/.test(e.k) || (two && !news)) return true; var there = inA[e.k] ? inB : inA, here = inA[e.k] ? inA : inB;
    var of = out.filter(function(f){ return there[f.k] && !here[f.k] && !payDead(f.x); }).map(function(f){ return f.x; }), no = checkNoOf(e.x); if (no && of.some(checkNoOf) && !of.some(function(x){ return checkNoOf(x) === no; })) return true;   /* patch PAYTOTAL: another check = other money */
    if (!two && Math.abs(sumRows(of) - payAmt(e.x)) <= 0.004) return false;
    /* patch OLDPRIOR: a line an old page invented to get back to the total from before a payment was taken off */
    var rest = out.filter(function(f){ return f !== e && !payDead(f.x); }).map(function(f){ return f.x; }), offs = Object.keys(m).filter(function(k){ return !out.some(function(f){ return f.k === k; }); }).map(function(k){ return m[k]; });
    return !offTotal(payAmt(e.x) + sumRows(rest), rest, offs); });
  return out.map(function(e){ return e.x; });
}
function stampOf(r){ return s(r.updatedAt || r.updated_at || r.savedAt || r.modified); }
function stampAfter(a, b){ var t = Math.max(Date.parse(a) || 0, Date.parse(b) || 0); return t ? new Date(t + 1).toISOString() : ''; }
/* win = the copy the rest of the record comes from, other = the copy it met → the record with every payment of both (win itself when nothing is missing) */
/* patch PAYMARK (12/24): the online payments booked on an invoice: the "booked" marks (onlinePays, plain ids) of these copies and, as the proof, the payment
   rows themselves (PMT-<id>), also the ones a person took off. Two copies meet: every mark stays, or the portal subtracts the same money twice. */
function onlineIds(){
  var o = [], add = function(v){ v = s(v); if (v && o.indexOf(v) < 0) o.push(v); };
  for (var i = 0; i < arguments.length; i++) { var r = arguments[i]; if (!r) continue; (Array.isArray(r.onlinePays) ? r.onlinePays : []).forEach(function(v){ if (typeof v !== 'object') add(v); }); arr(r.payments).concat(arr(r.voidedPayments)).forEach(function(x){ add(x.portalPay); }); }
  return o;
}
function onlineBooked(r, eid){
  eid = s(eid); if (!r || !eid) return false; if (onlineIds(r).indexOf(eid) > -1) return true;
  return arr(r.payments).concat(arr(r.voidedPayments)).some(function(x){ return s(x.id) === 'PMT-' + eid || s(x.paymentId) === 'PMT-' + eid; });
}
/* patch PAYKEEP (12/25): Payment details writes every payment recorded, changed or undone into payHistory. Two copies meet: the one that does not know the newest of these entries is the
   older one as far as the money goes, whatever its stamp says, and takes the payment fields of the other. */
var PAYF = ['status', 'paid', 'paidDate', 'openBalance', 'amountPaid', 'partialPaid', 'checkNo', 'payMethod', 'payInfo'];   /* partialPaid: patch PAYTOTAL */
function payEntries(r){ return arr(r && r.payHistory).filter(function(h){ return h && h.id && /^(record|edit|undo)$/.test(s(h.kind)); }); }
function payKnown(r){ return payEntries(r).reduce(function(m, h){ return s(h.at) > m ? s(h.at) : m; }, ''); }
/* patch PAYTOTAL: the last thing that happened to the money of this bill is an undo back to "nothing paid", and the total still on it is the very payment that was taken off (an older page's undo
   left it in partialPaid). Then nothing was received. Anything less certain counts as before. */
function undone(r){
  if (!r || !arr(r.payHistory).length || !(num(r.partialPaid) > 0.004) || invPaid(r) || /paid|partial/.test(low(r.status)) || payRows(r).length) return false;
  var E = payEntries(r), last = E.reduce(function(m, h){ return !m || s(h.at) >= s(m.at) ? h : m; }, null); if (!last || last.kind !== 'undo') return false;
  var e = E.filter(function(h){ return s(h.id) === s(last.undid); })[0], P = e && e.prev; if (!P || 'partialPaid' in P || arr(P.payments).length || num(P.amountPaid) > 0.004 || P.paid === true || /paid|partial/.test(low(P.status))) return false;
  if (P.openBalance != null && P.openBalance !== '' && num(P.openBalance) < invAmount(r) - 0.005) return false;
  var off = arr(r.voidedPayments), t = num(r.partialPaid); return off.some(function(x){ return Math.abs((payAmt(x) || num(x.amountWas)) - t) < 0.005; });
}
/* patch PAYTOTAL: "paid before" (a total turned into a row) next to the payment it was made of: the same check number and amount, or the same way of paying and amount recorded before that row was made */
function priorTwin(x, k, rows){
  if (!/^PRIOR[-_]/.test(s(k))) return false; var way = function(y){ return low(y.methodKey || y.method).replace(/[^a-z]/g, ''); }, no = checkNoOf(x);
  return rows.some(function(y){ if (!y || y === x || payDead(y) || /^PRIOR[-_]/.test(s(y.id)) || Math.abs(payAmt(y) - payAmt(x)) > 0.004) return false; var n = checkNoOf(y); if (no || n) return !!no && no === n;
    return s(x.source) === 'prior' && !!way(x) && way(x) !== 'earlier' && way(x) === way(y) && !!s(x.at) && !!rowAt(y) && rowAt(y) < s(x.at); });
}
/* patch PAYLOST: the payment the bill's own history ends with, when it is not on the bill any more (null = nothing is missing). An undone one, or one a person took off later, is no loss. */
function lostPay(r){
  if (!r || isDeadInv(r)) return null; var L = payEntries(r).filter(function(h){ return !h.undone; }).sort(function(a, b){ return s(a.at) < s(b.at) ? -1 : 1; }), h = L[L.length - 1]; if (!h || h.kind === 'undo' || !h.prev) return null;
  if (arr(r.voidedPayments).some(function(x){ return s(x.voidedAt) > s(h.at); })) return null;
  var P = h.prev, i = P.payInfo && typeof P.payInfo === 'object' && !P.payInfo.none ? P.payInfo : {}, rows = payRows(P), last = rows[rows.length - 1] || null, to = {}, was = {}; arr(h.changes).forEach(function(c){ to[c.f] = s(c.to); was[c.f] = s(c.from); });
  var num = function(v){ return money(String(v == null ? '' : v).replace(/[$,\s]/g, '')); }, before = invGot(Object.assign({}, r, { paid: false, amountPaid: null, partialPaid: null, openBalance: null }, P, { payments: arr(P.payments), voidedPayments: [] })), pick = function(f, v){ return f in to ? to[f] : s(v); };
  var had = last ? money(payAmt(last)) : before, amt = 'Amount paid' in to ? num(to['Amount paid']) : had, all = h.kind === 'record' ? money(before + amt) : money(before - had + amt), now = invGot(r);
  /* "half lost": the totals still say paid, only the status was opened again (two copies mixed) */
  var half = now > all - 0.005; if (!(amt > 0) || (half && (invPaid(r) || all < invAmount(r) - 0.005 || payRows(r).length))) return null;
  return { id: s(h.id), at: s(h.at), by: s(h.by), amount: half ? amt : Math.min(amt, money(all - now)), half: half, before: half ? money(all - amt) : now, open: half ? amt : invBalance(r), date: ymd(pick('Paid date', last ? last.date : P.paidDate)), method: pick('Method', last ? last.method : i.method || P.payMethod), ref: pick('Check # / ref', last ? last.checkNo || last.ref : i.ref || P.checkNo), paidFrom: pick('Paid from', last ? last.paidFrom : i.paidFrom), note: pick('Note', last ? last.payNote || last.note : i.note) };
}
/* patch PAYFIT: the bill's last payment (Payment details) closed it at h.of with h.got paid in all, and the bill is more than that now: what was paid stays, with its check, and the rest is open.
   Done once per payment (r.payFit = its history id), so a bill somebody marks paid afterwards stays paid; again = old fields of that same payment were laid over it once more (localsafe.js) */
/* patch PAYTWO: the row of a payment that closed a bill in one go (Payment details writes none for it) */
function closeRow(r, h, i, d, amt, no){ return { id: 'PD_' + s(h.id), source: 'paydetail', amount: amt, amt: amt, date: d, method: s(i.method || r.payMethod), checkNo: s(no), ref: s(i.ref || no), paidFrom: s(i.paidFrom), note: s(i.note), by: s(h.by), at: s(h.at) }; }
/* patch PAYTWO: not "paid" any more because a coworker's part payment of the same minutes and a new amount were laid over it, but the history still has the payment that closed the bill and nobody took it off:
   it gets its row. Only right then (half an hour), only next to other payments typed in Payment details (or none at all, on a bill that was raised), never above the amount: anything else is a person's to look at (Data check) */
function payTwin(r){
  var on = payRows(r); if (on.some(function(x){ return s(x.source) !== 'paydetail'; })) return r; var E = payEntries(r), L = E.filter(function(x){ return !x.undone && x.kind === 'record' && money(x.got) > 0.004 && x.prev; }).sort(function(a, b){ return s(a.at) < s(b.at) ? -1 : 1; }), h = L[L.length - 1], t = h ? Date.parse(s(h.at)) : 0;
  if (!t || Math.abs(Date.now() - t) > 18e5 || payRows(h.prev).length || money(num(h.prev.amountPaid)) > 0.004 || money(num(h.prev.partialPaid)) > 0.004) return r; var k = 'PD_' + s(h.id), got = money(h.got);
  if (on.some(function(x){ return s(x.id) === k || s(x.at) === s(h.at); }) || (on.length ? !on.some(function(x){ return Math.abs((Date.parse(rowAt(x)) || 0) - t) < 3e5; }) : arr(r.payments).length || num(r.amountPaid) > 0.004 || num(r.partialPaid) > 0.004 || !(invAmount(r) > money(h.of) + 0.005)) || E.some(function(x){ return x.kind !== 'record' && s(x.at) > s(h.at); }) || arr(r.voidedPayments).some(function(x){ return s(x.id) === k || s(x.voidedAt) > s(h.at); }) || sumRows(on) + got > invAmount(r) + 0.005) return r;
  var c = {}; arr(h.changes).forEach(function(x){ c[x.f] = s(x.to); }); var d = ymd(c['Paid date']) || ymd(h.at);
  return Object.assign({}, r, settle(r, arr(r.payments).concat([closeRow(r, h, { method: low(c.Method) }, d, got, c['Check # / ref'])]), d), { payFit: s(h.id), updatedAt: stampAfter(stampOf(r), '') || r.updatedAt });
}
/* patch PAYTWO: "paid" worked out from the payments of the last half hour (nothing open, and what was paid is exactly their sum), and the amount was raised by a coworker meanwhile. A bill somebody marks
   paid keeps its old open balance or gets the whole amount as paid: never this */
function sumPaid(r, on){
  if (!invPaid(r) || !on.length || r.openBalance == null || r.openBalance === '' || Math.abs(num(r.openBalance)) > 0.004 || on.some(function(x){ return s(x.source) !== 'paydetail'; })) return false; var t = sumRows(on);
  if (Math.abs(num(r.amountPaid) - t) > 0.005 || !(invAmount(r) > t + 0.005)) return false; var h = payEntries(r).sort(function(a, b){ return s(a.at) < s(b.at) ? -1 : 1; }).pop();
  return !!h && h.kind === 'record' && !h.undone && Math.abs(Date.now() - (Date.parse(s(h.at)) || 0)) < 18e5 && on.some(function(x){ return s(x.at) === s(h.at); });
}
function payFit(r, again){
  if (r && !invPaid(r) && !isDeadInv(r)) return payTwin(r);
  if (r && !isDeadInv(r) && sumPaid(r, payRows(r))) return Object.assign({}, r, settle(r, arr(r.payments), ymd(r.paidDate)), { updatedAt: stampAfter(stampOf(r), '') || r.updatedAt });
  if (!r || isDeadInv(r)) return r; var h = payEntries(r).filter(function(x){ return !x.undone && x.kind !== 'undo'; }).sort(function(a, b){ return s(a.at) < s(b.at) ? -1 : 1; }).pop();
  var got = money(h && h.got), was = money(h && h.of), A = invAmount(r); if (!(got > 0.004) || !(was > 0.004) || (s(r.payFit) === s(h.id) && !again)) return r;
  var rows = arr(r.payments), k = 'PD_' + s(h.id), i = r.payInfo && !r.payInfo.none ? r.payInfo : {}, d = ymd(r.paidDate) || ymd(h.at);
  var on = payRows(r), alone = on.length && s(h.kind) === 'record' && h.prev && !payRows(h.prev).length && on.every(function(x){ return s(x.source) === 'paydetail' && s(x.id) !== k && s(x.at) !== s(h.at); });   /* patch PAYTWO: the payment that closed the bill has no row of its own, and the rows here are a coworker's, recorded in the same minute: it gets its row too (a row from the bank or the portal may be the proof of this very payment: never beside those) */
  if (!(A > was + 0.005) && !alone) return r;
  if (!on.length || alone) { if (rows.concat(arr(r.voidedPayments)).some(function(x){ return s(x.id) === k; })) return r;
    rows = rows.concat([closeRow(r, h, i, d, got, r.checkNo)]); }
  var f = settle(r, rows, d); if (s(r.payFit) === s(h.id) && f.status === r.status && f.paid === r.paid && rows.length === arr(r.payments).length && Math.abs(num(r.amountPaid) - f.amountPaid) < 0.005) return r;   /* patch PAYTWO: it says so already */
  return Object.assign({}, r, f, { payFit: s(h.id), updatedAt: stampAfter(stampOf(r), '') || r.updatedAt });
}
function joinHist(win, other){
  var W = arr(win.payHistory), O = arr(other.payHistory); if (!O.length) return win;
  var by = {}, miss = false, list = W.slice(); W.forEach(function(h, i){ if (h && h.id) by[h.id] = i; });
  O.forEach(function(h){ if (!h || !h.id) return; var i = by[h.id]; if (i === undefined) { list.push(h); miss = true; } else if (h.undone && !list[i].undone) { list[i] = h; miss = true; } });
  if (!miss) return win;
  list.sort(function(a, b){ return s(a && a.at) < s(b && b.at) ? -1 : s(a && a.at) > s(b && b.at) ? 1 : 0; });
  var o = Object.assign({}, win, { payHistory: list.slice(-30) }), last = payEntries(other).filter(function(h){ return s(h.at) === payKnown(other); })[0];
  if (last && by[last.id] === undefined && payKnown(other) > payKnown(win) && !isDeadInv(win)) {
    /* both are paid: another program marked the older copy paid (from the books): only what it does not know (check number, how) is filled in; paid with its own check or payment row = left */
    var both = last.kind === 'record' && invPaid(win) && invPaid(other), own = both && (payRows(win).length || (s(win.checkNo) && s(win.checkNo) !== s(other.checkNo)));
    if (!own) PAYF.forEach(function(k){
    if (other[k] !== undefined) o[k] = other[k]; else if (win[k] !== undefined) o[k] = k === 'payInfo' ? { none: true } : k === 'paid' ? false : k === 'partialPaid' ? 0 : k === 'openBalance' || k === 'amountPaid' ? null : ''; });
  }
  var at = stampAfter(stampOf(win), stampOf(other)); if (at) o.updatedAt = at; return o;
}
/* patch PARTSTAY (12/25): the same payments on both copies, one says part paid, the other overdue or sent: part paid */
function partStay(y, said){
  if (!/^(overdue|sent|viewed)$/.test(low(y.status))) return y; var sum = sumRows(payRows(y)); if (!(sum > 0.004) || sum > invAmount(y) - 0.005) return y;
  return said.some(function(c){ return low(c.status) === 'partial' && Math.abs(sumRows(payRows(c)) - sum) < 0.005; }) ? Object.assign({}, y, { status: 'partial', updatedAt: stampAfter(stampOf(said[0]), stampOf(said[1])) || y.updatedAt }) : y;
}
/* patch BILLPAPER: the papers hung on a bill (files): both copies' stay; one that was taken off (filesOff, or an undone docLinks line) does not come back from an older copy */
function paperKey(f){ return typeof f === 'string' ? f : s(f && (f.ref || f.id || f.sha || f.hash || f.url || f.name)); }
function papersOff(r){ var o = {}; arr(r.filesOff).forEach(function(x){ var k = s(x && x.ref), a = s(x && x.at); if (k && a > s(o[k])) o[k] = a; }); arr(r.docLinks).forEach(function(x){ var k = s(x && x.ref), a = s(x && x.undoneAt); if (k && a > s(o[k])) o[k] = a; }); return o; }
function joinPapers(win, other){
  var oF = arr(other.files), oX = arr(other.filesOff); if (!oF.length && !oX.length) return win;
  var a = papersOff(win), b = papersOff(other), at = function(k){ return s(a[k]) > s(b[k]) ? s(a[k]) : s(b[k]); }, wF = arr(win.files), have = {}, wX = arr(win.filesOff), hx = {}; wF.forEach(function(f){ have[paperKey(f)] = 1; }); wX.forEach(function(x){ hx[s(x.ref)] = 1; });
  var keep = wF.filter(function(f){ var k = paperKey(f), t = b[k]; return !t || s(a[k]) >= t || s(f && f.at) > t; });   /* taken off in the other copy, and this one does not know it */
  var add = oF.filter(function(f){ var k = paperKey(f), t = at(k); return k && !have[k] && (!t || s(b[k]) === t || s(f && f.at) > t); }), x = oX.filter(function(z){ return z && !hx[s(z.ref)]; });
  if (!add.length && !x.length && keep.length === wF.length) return win;
  var o = Object.assign({}, win, { files: keep.concat(add) }); if (x.length) o.filesOff = wX.concat(x);
  if (add.length && !s(win.fileData) && s(other.fileData) && !at(s(other.fileData))) { o.fileData = other.fileData; o.fileName = other.fileName; }
  var t = stampAfter(stampOf(win), stampOf(other)); if (t) o.updatedAt = t; return o;
}
function joinInv(win, other){
  if (!win || !other || win === other) return win;
  var said = [win, other];
  win = joinPapers(joinHist(win, other), other);   /* patch PAYKEEP, BILLPAPER */
  var y = partStay(joinPays(win, other), said), ids = onlineIds(y, other), have = Array.isArray(y.onlinePays) ? y.onlinePays : [];
  return ids.length > have.length ? Object.assign({}, y, { onlinePays: ids }) : y;
}
/* patch OFFPRIOR: is this rest exactly one or more of the payments that were taken off? then it is an older total, not money from before the list */
function offRest(rest, off){
  var sums = [0]; off.slice(0, 10).forEach(function(x){ var a = payAmt(x); if (a > 0) sums = sums.concat(sums.map(function(t){ return t + a; })); });
  return sums.some(function(t){ return t > 0 && Math.abs(t - rest) < 0.005; });
}
/* patch OFFWHOLE: a kept total that only counts payments taken off, alone or on top of lines still there: an older total */
function offTotal(was, live, off){
  off = arr(off).filter(function(x){ return payAmt(x) > 0; }).slice(0, 10); if (!off.length) return false; if (offRest(was - sumRows(live), off)) return true;
  return offRest(was, off) || (live.length < 7 && off.length < 7 && was > sumRows(live) + 0.004 && offRest(was, off.concat(live).slice(0, 10)));
}
/* patch PAYTWO: win still says "paid" from the payment that closed the smaller bill (nothing more was ever received), and the other copy already has that payment as a row and the rest open:
   not "paid in full" for the larger amount */
function preFit(win, other, rows){
  var L = payEntries(win).filter(function(x){ return !x.undone && x.kind !== 'undo'; }).sort(function(a, b){ return s(a.at) < s(b.at) ? -1 : 1; }), h = L[L.length - 1];
  return (h && (s(h.id) === s(other.payFit) || arr(other.payments).some(function(x){ return s(x && x.id) === 'PD_' + s(h.id); })) && money(h.got) > 0.004 && invAmount(win) > money(h.got) + 0.005 && money(num(win.amountPaid)) < invAmount(win) - 0.005 && (money(num(win.amountPaid)) <= money(h.got) + 0.005 || Math.abs(money(num(win.amountPaid)) - sumRows(rows)) < 0.005) && s(h.id)) || '';
}
function joinPays(win, other){
  var oR = arr(other.payments), oV = arr(other.voidedPayments); if (!oR.length && !oV.length) return win;
  var id = s(win.id), wR = arr(win.payments), wV = arr(win.voidedPayments), marks = marksOf(id, wV, oV), kW = marksOf(id, wV), kO = marksOf(id, oV), rows = joinRows(id, wR, oR, marks, other.__at, Object.keys(marks).some(function(k){ return !kW[k] || !kO[k]; }));
  var vHave = {}; keyed(id, wV).forEach(function(e){ vHave[e.k] = e.x; });
  var vAll = Object.keys(marks).map(function(k){ return marks[k]; }), vNew = Object.keys(marks).some(function(k){ return !vHave[k] || s(marks[k].voidedAt) > s(vHave[k].voidedAt); });
  var changed = rows.length !== wR.length || rows.some(function(x){ return wR.indexOf(x) < 0; });
  if (!changed && !vNew) return win;
  var o = Object.assign({}, win); if (vAll.length) o.voidedPayments = vNew ? vAll : wV;
  if (changed) {
    var live = rows.filter(function(x){ return !payDead(x); }), sum = sumRows(live), was = invGot(win), wLive = payRows(win), gone = keyed(id, wR).some(function(e){ return !payDead(e.x) && isOff(marks[e.k], e.x); });
    if (!wLive.length && !invPaid(win) && was > sum + 0.004 && !offTotal(was, live, vAll)) rows = [{ id: 'PRIOR-' + id, amount: money(was - sum), date: ymd(win.lastPaidDate || win.paidDate || win.date), method: 'earlier', note: 'Received before this list was kept' }].concat(rows);
    var ord = function(e){ return (/^PRIOR[-_]/.test(e.k) ? '0' : '1') + '|' + (ymd(e.x.date || e.x.at) || '') + '|' + rowAt(e.x) + '|' + e.k; };
    rows = keyed(id, rows).sort(function(a, b){ var x = ord(a), y = ord(b); return x < y ? -1 : x > y ? 1 : 0; }).map(function(e){ return e.x; });
    var last = live.reduce(function(m, x){ var d = ymd(x.date || x.at); return d > m ? d : m; }, ''), st = low(win.status);
    if (isDeadInv(win)) o.payments = rows;
    else if (invPaid(win) && !gone && preFit(win, other, live)) Object.assign(o, settle(win, rows, last), { payFit: preFit(win, other, live) });
    else if (invPaid(win) && !gone && sumPaid(win, live)) Object.assign(o, settle(win, rows, last));
    else if (invPaid(win) && !gone) Object.assign(o, { payments: rows, amountPaid: Math.max(invAmount(win), sumRows(rows.filter(function(x){ return !payDead(x); }))) });
    else { Object.assign(o, settle(win, rows, last)); if (o.status === 'sent' && !/paid|partial/.test(st) && st) o.status = win.status; }
    if (last) o.lastPaidDate = last;
  }
  delete o.__at; var at = stampAfter(stampOf(win), stampOf(other)); if (at) o.updatedAt = at;
  return o;
}
/* a person took a payment off or changed one: next = the invoice as they left it. What is missing gets its mark, what changed its time. */
function changedBy(prev, next, at, why){
  if (!prev || !next) return next; at = s(at) || new Date().toISOString(); var id = s(next.id || prev.id), A = keyed(id, prev.payments), B = keyed(id, next.payments), a = {}, b = {}, n = 0;
  A.forEach(function(e){ a[e.k] = e; }); B.forEach(function(e){ b[e.k] = e; });
  var gone = A.filter(function(e){ return !b[e.k]; }).map(function(e){ return Object.assign({}, e.x, { id: e.k, status: 'void', voidWhy: s(why) || 'Taken off', voidedAt: offAt(e.x, at) }); });
  var rows = B.map(function(e){ var p = a[e.k]; if (!p) return e.own ? (rowAt(e.x) ? e.x : Object.assign({}, e.x, { at: at })) : Object.assign({}, e.x, { id: 'PMT-' + (Date.parse(at) || 0).toString(36) + '-' + (++n) + hash36(id + e.k).slice(0, 4), at: at }); return same(p.x, e.x) ? e.x : Object.assign({}, e.x, { editedAt: at }); });
  var was = {}; arr(next.voidedPayments).forEach(function(x){ was[s(x.id)] = 1; });
  gone = gone.filter(function(x){ return !was[x.id]; }); var o = Object.assign({}, next); if (arr(next.payments).length || next.payments) o.payments = rows; if (gone.length) o.voidedPayments = arr(next.voidedPayments).concat(gone);
  return o;
}
/* the CRM's separate payment list { invoice id: [rows] }: two copies as one. A removed row stays in the list as void with amount 0. */
function joinMap(mine, cloud){
  var isM = function(v){ return !!v && typeof v === 'object' && !Array.isArray(v); }; if (!isM(cloud)) return mine; if (!isM(mine)) return cloud; var o = {};
  Object.keys(mine).concat(Object.keys(cloud)).forEach(function(k){ if (k in o) return; var a = mine[k], b = cloud[k]; o[k] = Array.isArray(a) && Array.isArray(b) ? joinRows(k, a, b, {}) : (k in mine ? a : b); }); return o;
}
/* patch INVVOID: money that came in on a voided invoice (another computer typed the check in the same moment): it is in no total until a person puts the invoice back.
   voidSame = the payments the person said are the same money as on the other copy */
function voidMoney(r){ if (!r || !s(r.voidedAt) || !s(r.voidWhy) || !isDeadInv(r)) return []; var ok = Array.isArray(r.voidSame) ? r.voidSame.map(String) : []; return payRows(r).filter(function(x){ return Math.abs(payAmt(x)) > 0.004 && ok.indexOf(s(x.id)) < 0; }); }
function offAt(x, at){ at = s(at) || new Date().toISOString(); var t = rowAt(x); return t >= at ? stampAfter(t, '') : at; }   /* never before the payment itself (a computer with a wrong clock) */
function offRow(x, at, by){ at = offAt(x, at); return Object.assign({}, x, { amount: 0, amt: 0, amountWas: payAmt(x), status: 'void', voided: true, voidedAt: at, updatedAt: at, voidedBy: s(by) }); }
/* the payments of that list that are not on the invoice (and were not taken off it): by id first, then the same money the same day under another id */
function missingRows(r, list, like){   /* like = the ones that look like a payment already on the invoice: the same amount within 5 days under another id. Those are only shown, never counted as missing */
  if (!r) return []; var L = keyed(r.id, list).filter(function(e){ return !payDead(e.x) && Math.abs(payAmt(e.x)) > 0.004; }), R = keyed(r.id, r.payments), marks = marksOf(r.id, r.voidedPayments, arr(r.payments).filter(payDead)), used = {};
  L = L.filter(function(e){ if (marks[e.k] && isOff(marks[e.k], e.x)) return false; for (var i = 0; i < R.length; i++) if (!used[i] && R[i].k === e.k) { used[i] = 1; return false; } return true; });
  L = L.filter(function(e){ for (var i = 0; i < R.length; i++) if (!used[i] && !payDead(R[i].x) && Math.abs(payAmt(R[i].x) - payAmt(e.x)) < 0.005 && ymd(R[i].x.date || R[i].x.at) === ymd(e.x.date || e.x.at) && !otherCheck(R[i].x, e.x)) { used[i] = 1; return false; } return true; });
  var near = []; L = L.filter(function(e){ var a = Date.parse(ymd(e.x.date || e.x.at)); for (var i = 0; i < R.length; i++) if (!used[i] && !payDead(R[i].x) && Math.abs(payAmt(R[i].x) - payAmt(e.x)) < 0.005 && Math.abs(Date.parse(ymd(R[i].x.date || R[i].x.at)) - a) <= 5 * 864e5 && !otherCheck(R[i].x, e.x)) { used[i] = 1; near.push({ x: e.x, on: R[i].x }); return false; } return true; });
  if (like) return near;
  if (!L.length) return []; var rows = payRows(r);
  if (!rows.length) { var g = invGot(r), sm = sumRows(L.map(function(e){ return e.x; })); if (g > 0.004 && g >= sm - 0.004) return []; if (invPaid(r)) return []; }   /* the invoice only keeps a total, and this money is in it */
  return L.map(function(e){ return e.x; });
}
/* the CRM's payment list for an invoice (invoicePayments[id]) put on the invoice itself: rows the invoice does not have yet. The same money typed
   twice under two ids (same amount, same day) is one payment; when the invoice only has a total, the list becomes its rows. → the invoice as it
   should be, or the same record when nothing is missing */
function withLedger(r, list){
  var L = arr(list).filter(function(x){ return !payDead(x) && Math.abs(payAmt(x)) > 0.004; }); if (!r || !L.length || invPaid(r)) return r;
  var rows = payRows(r), dead = marksOf(r.id, r.voidedPayments), miss = rows.length ? missingRows(r, L) : keyed(r.id, L).filter(function(e){ return !isOff(dead[e.k], e.x); }).map(function(e){ return e.x; });
  if (!miss.length) return r;
  if (!rows.length && Math.abs(invGot(r) - sumRows(miss)) < 0.01) return Object.assign({}, r, { payments: arr(r.payments).concat(miss.map(function(x){ return Object.assign({}, x); })) });
  if (!rows.length && invGot(r) > 0.004) { var g = invGot(r), m1 = sumRows(miss); if (m1 >= g || offTotal(g, miss, r.voidedPayments) /* patch OFFLIST */) return Object.assign({}, r, settle(r, miss.map(function(x){ return Object.assign({}, x); }), ''));   /* the total is part of the list, never on top of it */ return Object.assign({}, r, { payments: [{ id: 'PRIOR-' + s(r.id), amount: money(g - m1), date: ymd(r.date), method: 'earlier', note: 'Received before this list was kept' }].concat(miss) }); }
  return miss.reduce(function(a, x){ var f = withPayment(a, x); return f ? Object.assign({}, a, f) : a; }, r);
}
/* what a customer paid on a job: the payments kept on the invoices + the ones kept on the job itself (a deposit, an old payment list),
   the same money once: the same id, else the same amount within 2 weeks, else rows that add up to one payment (one check over two invoices) */
function jobReceipts(invs, jobRows){
  var on = [], own = [];
  arr(invs).forEach(function(r){ if (isDeadInv(r)) return; invReceipts(r).forEach(function(x){ if (Math.abs(x.amount) > 0.004) on.push(Object.assign({ invId: s(r.id), inv: r }, x)); }); });
  var ids = {}; arr(jobRows).forEach(function(x){ if (payDead(x)) return; var a = money(payAmt(x)), id = s(x.id); if (!(Math.abs(a) > 0.004) || (id && ids[id])) return; if (id) ids[id] = 1; own.push({ id: id, date: ymd(x.date || x.at), amount: a, row: x }); });
  var gap = function(a, b){ return a && b ? Math.abs(Date.parse(a) - Date.parse(b)) / 864e5 : 0; };
  var left = own.filter(function(x){ for (var i = 0; i < on.length; i++) if (!on[i].used && x.id && on[i].id === x.id) { on[i].used = 1; return false; } return true; });
  left = left.filter(function(x){ for (var i = 0; i < on.length; i++) if (!on[i].used && on[i].amount === x.amount && gap(on[i].date, x.date) <= 14) { on[i].used = 1; return false; } return true; });
  function pick(target, l){ l = l.slice(0, 12); for (var m = 1; m < (1 << l.length); m++) { var t = 0, p = []; for (var i = 0; i < l.length; i++) if (m & (1 << i)) { t += l[i].amount; p.push(l[i]); } if (p.length > 1 && money(t) === target) return p; } return null; }
  left = left.filter(function(x){ var p = pick(x.amount, on.filter(function(y){ return !y.used; })); if (!p) return true; p.forEach(function(y){ y.used = 1; }); return false; });
  on.filter(function(y){ return !y.used; }).forEach(function(y){ var p = pick(y.amount, left); if (p) { y.used = 1; left = left.filter(function(x){ return p.indexOf(x) < 0; }); } });
  return on.concat(left).map(function(x){ delete x.used; return x; }).sort(function(a, b){ return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
}
function invPayments(r){ return money(arr(r.invoicePayments).concat(arr(r.payments)).filter(function(x){ return !payDead(x); }).reduce(function(t, x){ return t + payAmt(x); }, 0)); }
/* two copies of the list (this device's disk, the screen): every record of both, the newer copy of each (same stamp: the first list's) — so a save never drops an invoice one of
   them does not have yet */
function mergeLive(a, b){
  var at = {}, out = [], T = function(x){ return Date.parse(s(x.updatedAt || x.savedAt)) || 0; };
  arr(a).concat(arr(b)).forEach(function(x){ var id = s(x.id); if (!id) { out.push(x); return; } if (at[id] === undefined) { at[id] = out.length; out.push(x); } else { var y = out[at[id]]; out[at[id]] = T(x) > T(y) ? joinInv(x, y) : joinInv(y, x); } });
  return out;
}
var inv = { mergeLive: mergeLive, isCustomer: isCustomerInvoice, isSubBill: isSubBill, isDead: isDeadInv, number: invNumber, amount: invAmount, ofJob: invOfJob, linked: invLinked, paid: invPaid, balance: invBalance, payments: invPayments,
  got: invGot, rows: payRows, receipts: invReceipts, overpaid: overpaidBy, withPayment: withPayment, withoutPayment: withoutPayment, withLedger: withLedger, voidMoney: voidMoney /* patch INVVOID */, jobReceipts: jobReceipts, otherCheck: otherCheck,
  onlineIds: onlineIds, onlineBooked: onlineBooked,   /* patch PAYMARK */
  papers: joinPapers, lostPay: lostPay,   /* patch PAYLOST */
  undone: undone, priorTwin: priorTwin,   /* patch PAYTOTAL */
  payFit: payFit,   /* patch PAYFIT */
  payKnown: payKnown, payFields: PAYF,   /* patch PAYKEEP */
  join: joinInv, offRest: offRest, offTotal: offTotal, settle: settle, joinRows: joinRows, joinMap: joinMap, changedBy: changedBy, missing: missingRows, offRow: offRow, keyed: keyed };   /* patch PAYJOIN */

/* ── the data, from any shape (the CRM page's _crm, or the server's gc_kv read) ── */
function norm(d){
  d = d || {};
  var del = {}; arr(d.gc_deleted_projects).forEach(function(x){ del[s(x)] = 1; }); (Array.isArray(d.gc_deleted_projects) ? d.gc_deleted_projects : []).forEach(function(x){ if (typeof x !== 'object') del[s(x)] = 1; });
  return {
    projects: arr(d.projects).filter(function(p){ return s(p.id) && !del[s(p.id)] && p.deleted !== true; }),
    invs: listOf(d, ['invs', 'invoices']),
    cos: listOf(d, ['cos', 'changeOrders']).filter(function(c){ return c.deleted !== true; }),
    expenses: arr(d.expenses).filter(function(x){ return x.deleted !== true && x._deleted !== true; }),
    approvals: arr(d.gc_sub_approvals), gone: (function(l){ var m = {}; (Array.isArray(l) ? l : []).forEach(function(x){ m[s(x)] = 1; }); return m; })(d.goneInvs),   /* patch SUBONCE */
    register: arr(d.gcAcctRegister),   /* patch ONECOST: the bank lines, for a job's cost */
    docs: arr(d.projectDocs),
    estimates: arr(d.estimates).filter(function(e){ return !e.deleted && !e.isTemplate; }),
    subs: arr(d.subs),
    payments: arr(d.projectPayments).filter(function(x){ return x.deleted !== true; }),
    signReqs: arr(d.gc_sign_requests),
    payrollRuns: arr(d.payrollRuns),
    timesheets: arr(d.timesheets).filter(function(x){ return x.deleted !== true; }),
    portalPays: arr(d.gc_portal_payments),
    customers: arr(d.customers),
    ledger: (function(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; })(d.invoicePayments)   /* patch MONEYFLOW: the CRM's payment list, by invoice id */
  };
}
function N(d){ return d && d.__os ? d : Object.assign(norm(d), { __os: true }); }
function projById(D, pid){ return D.projects.filter(function(p){ return s(p.id) === s(pid); })[0] || null; }
function contractOf(p){ return money(num(p.contractAmount) || num(p.contract) || num(p.contractAmt)); }
/* patch SIGNFIRST (owner 12/28: "change orders count after customer signs"): one rule for every total (/signfirst-core.js) */
function signRule(){ try { if (typeof window !== 'undefined' && window._gcSignFirstCore) return window._gcSignFirstCore; } catch (e) {} try { if (typeof module !== 'undefined' && module.exports && typeof require === 'function') return require('./signfirst-core.js'); } catch (e) {} return null; }
function coIn(c, p, invs, cos){ var R = signRule(); return R ? R.coCounts(c, { invs: Array.isArray(invs) ? invs : [], job: p, cos: cos }) : coApproved(c); }
function coApproved(c){ return /approv|sign|accept/.test(low(c.status)) && !/unsign|pending|declin|reject/.test(low(c.status)); }
function coAmount(c){ return money(num(c.amt != null ? c.amt : (c.amount != null ? c.amount : c.total))); }
/* patch ACCTANS: what the customer agreed to pay on a job = the contract + the change orders the customer signed, or that are billed already (0 = the contract amount is not known);
   waiting = change orders not signed yet (never counted). invs: the invoices, so a billed one keeps counting */
function contractWith(p, cos, invs){
  var base = contractOf(p), seen = {}, ok = 0, wait = 0, R = signRule(), L = arr(invs);
  arr(cos).forEach(function(c){ var id = s(c.id), st = low(c.status), a = coAmount(c); if (pidOf(c) !== s(p.id) || (id && seen[id]) || c.deleted === true || c.archived === true || c._filed || /declin|reject|void|cancel|archiv|draft|deleted/.test(st)) return; if (id) seen[id] = 1;
    if (R ? R.coCounts(c, { invs: L, job: p, cos: cos }) : coApproved(c) && !/unapprov|await|wait|need|review|for approval|not /.test(st)) ok += a; else wait += a; });
  return { total: base > 0 ? money(base + ok) : 0, waiting: money(wait) };
}
function jobCos(D, p){ return D.cos.filter(function(c){ return pidOf(c) === s(p.id); }); }
function jobInvs(D, p){ return D.invs.filter(function(r){ return !isSubBill(r) && invOfJob(r, p); }); }
function custInvs(D, p){ return D.invs.filter(function(r){ return invOfJob(r, p) && isCustomerInvoice(r); }); }
function jobBills(D, p){ return D.invs.filter(function(r){ return isSubBill(r) && pidOf(r) === s(p.id) && !isDeadInv(r); }); }
function jobExps(D, p){ return D.expenses.filter(function(x){ return pidOf(x) === s(p.id); }); }
/* patch MONEYFLOW: one cost once — a voided / denied / waiting cost is not a cost, a customer payment is not a cost, and the cost row written
   for a sub bill (subInvId) is that bill */
function costCounts(x){ return x.archived !== true && x.rejected !== true && !/void|denied|declined|rejected|cancel|deleted|pending|excluded/.test(low(x.status)) && !/^(payment|income|deposit|mpo|bill|purchase|cardpayment)$/.test(low(x.type)) && x.isIncome !== true; }
/* patch ONECOST (owner 12/27: a bill is a job cost once it is approved, not only once it is paid): THE job cost count. Every screen uses it.
   A job's cost = its approved cost lines + its approved sub and supplier bills, each once:
     · a bill and the cost line written for it (subInvId), or a bank line that names it (srcInvId SUB_…), are one cost;
     · a bank line with the bill's job and exact amount (or a part payment's, or all of that sub's open bills together) is that bill's payment, not a second cost;
     · a cost line typed or photographed for a bill (same job, shop and amount, same number or day) is that bill, not a second cost;
     · the same purchase twice (same job, day and amount, same shop or no shop name) is one cost; two shops, or two bills, are two;
     · waiting for approval = not a cost (told apart as "waiting"); denied, void and money from a customer = never.
   paid = left the account; open = approved, not paid yet; total = paid + open, to the cent. */
var COST_BILL = /^(sub|supplier)$/, COST_DEN = /^(denied|rejected|void|voided|cancell?ed|deleted|excluded|pm_denied|duplicate)$/, COST_WAIT = /^(received|new|uploaded|pending|pending_pm|pending_approval|submitted|waiting|in_review|review|needs_review|needs_office_match|escalated|awaiting_approval|draft)$/;
function costAmt(x){ return num(x.amt != null && x.amt !== '' ? x.amt : (x.amount != null && x.amount !== '' ? x.amount : x.total)); }
function costGate(x){ var st = low(x.status); if (x.rejected === true || x._pmDenied === true || x.archived === true || s(x._dupOf) || COST_DEN.test(st)) return 'denied'; return COST_WAIT.test(st) && x.paid !== true ? 'pending' : 'ok'; }
/* the plain rule for money we spent (the page passes its own, the same with the approvals list): not a customer's money, not a purchase order */
function costSpend(x){ if (/^(payment|income|deposit|draw|client|invoice|mpo|cardpayment)$/.test(low(x.type)) || x.isIncome === true || x.moneyIn === true || /customer payment|client payment|client invoice|payment received|^income$|^draw\b|^deposit\b/.test(low(x.category || x.cat))) return false; return low(x.direction) !== 'in' || (costAmt(x) < 0 && /refund|credit|return/.test(low(x.type) + ' ' + low(x.desc) + ' ' + low(x.category))); }
function costPid(x){ var p = pidOf(x); return p === '__overhead__' ? '' : p; }
function costOn(x){ return ymd(COST_BILL.test(low(x.type)) ? x.recvDate || x.date || x.billDate || x.invDate || x.dueDate : x.date || x.recvDate); }
function costWho(x){ return low(x.vendor || x.payee || x.sub || x.supplier || x.from).replace(/[^a-z0-9]+/g, ' ').trim(); }
function costWords(a){ var W = a.split(' ').filter(function(w){ return w.length > 1 && !/^\d+$/.test(w); }), k = W.filter(function(w){ return !/^(the|and|of|inc|llc|co|corp|company|store|supply|service|services|construction|memphis|tn|ms)$/.test(w); }); return k.length ? k : W; }
function costWhoSame(a, b){ if (!a || !b || a === b) return true; var A = costWords(a), B = costWords(b), x = A.length <= B.length ? A : B, y = (x === A ? b : a).replace(/ /g, ''); return x.length > 0 && x.every(function(w){ return y.indexOf(w) >= 0; }); }   /* every word of the shorter name is in the longer one */
function costBare(v){ return s(v).replace(/^(EXPENSE_|SUB_|SUPPLIER_)/, ''); }
/* o: { expenses, register (the page's bank lines, __reg:true), invoices, gate(row), spend(row) = the page's "is this money we spent", gone(row, isBill) }
   → { rows: [{ e, pid, amt, on, bill, line }], waiting: [same] } — one entry per cost, on any job or none */
function costRows(o){
  var gate = o.gate || costGate, spend = o.spend || costSpend, gone = o.gone || function(){ return false; }, rows = [], waiting = [], bills = {}, list = [], ids = {}, has = {}, by = {}, regOf = {};
  var reg = arr(o.register).map(function(e){ return e.__reg ? e : Object.assign({}, e, { __reg: true, vendor: e.payee || e.vendor || '' }); });   /* the server's own copy of the bank lines */
  reg.forEach(function(e){ var k = costBare(e.srcInvId); if (k && !regOf[k] && !gone(e)) regOf[k] = e; });
  arr(o.invoices).forEach(function(b){ var id = s(b.id); if (!id || bills[id] || !COST_BILL.test(low(b.type)) || b.deleted === true || b.archived === true || gone(b, true)) return; bills[id] = b; list.push(b); });
  var lined = {}, byAmt = {};   /* a bill with a cost line that names it; the others by job and amount */
  arr(o.expenses).forEach(function(e){ var k = s(e.subInvId) || costBare(e.srcInvId); if (k) lined[k] = 1; });
  list.forEach(function(b){ if (lined[s(b.id)] || gate(b) === 'denied') return; var k = costPid(b) + '|' + money(costAmt(b)).toFixed(2); (byAmt[k] = byAmt[k] || []).push(b); });
  function billDays(b){ return [b.recvDate, b.date, b.billDate, b.invDate, b.paidDate].map(ymd).filter(Boolean); }
  function billNo(x){ return low(x.invNum || x.invoiceNum || x.invoiceNumber || (COST_BILL.test(low(x.type)) ? x.num : '')).replace(/[^a-z0-9]/g, ''); }
  function sameBill(e, pid, amt){ var l = pid && byAmt[pid + '|' + money(amt).toFixed(2)], who = costWho(e); if (!l || !who) return ''; var i = l.findIndex(function(b){ var w = costWho(b), n = billNo(e), m = billNo(b); return w && costWhoSame(w, who) && (n && m ? n === m : billDays(b).indexOf(costOn(e)) >= 0); }); return i < 0 ? '' : s(l.splice(i, 1)[0].id); }
  function add(e, pid, amt, b, line){ var r = { e: e, pid: pid, amt: money(amt), on: costOn(e), bill: b || null, line: !!line }; rows.push(r); var k = pid + '|' + r.amt.toFixed(2) + '|' + r.on; (by[k] = by[k] || []).push(r); return r; }
  function copyOf(e, pid, amt, bid){ return (by[pid + '|' + money(amt).toFixed(2) + '|' + costOn(e)] || []).some(function(r){ if (r.bill && bid) return false; if (!pid) return low(r.e.vendor || r.e.payee || r.e.desc) === low(e.vendor || e.payee || e.desc); if (e.__reg) return true; if (r.bill || bid) return false; if (s(e.woId) && s(r.e.woId) && s(e.woId) !== s(r.e.woId)) return false; /* patch ACCTNOW */ return costWhoSame(costWho(r.e), costWho(e)); }); }
  arr(o.expenses).forEach(function(e){
    var id = s(e.id || e._id); if (id) { if (ids[id]) return; ids[id] = 1; } if (e.srcInvId) ids[costBare(e.srcInvId)] = 1; if (s(e.subInvId)) ids[s(e.subInvId)] = 1;
    if (e.deleted === true || e._deleted === true || gone(e)) return;
    var amt = costAmt(e), bid = s(e.subInvId) || (bills[costBare(e.srcInvId)] ? costBare(e.srcInvId) : ''), b = bills[bid], g = gate(e); if (!amt) return; if (!b && spend(e) && (bid = sameBill(e, costPid(e), amt))) b = bills[bid];
    if (g === 'pending' && !/^(payment|mpo|cardpayment|income)$/.test(low(e.type))) { if (b) has[bid] = (has[bid] || 0) + amt; waiting.push({ e: e, pid: costPid(e), amt: money(amt), on: costOn(e), bill: b || null, line: true }); return; }
    if (g !== 'ok' || !spend(e)) return;
    if (b) { var full = costAmt(b), got = has[bid] || 0; if (full > 0 && got > 0 && got + amt > full + 0.005) { amt = money(full - got); if (!(amt > 0)) return; } has[bid] = got + amt; }   /* two lines for one bill never make more than the bill */
    else if (copyOf(e, costPid(e), amt, bid)) return;
    add(e, costPid(e), amt, b, true);
  });
  var open = {};   /* what a bank line may be the payment of: { r, full, parts } by job */
  list.forEach(function(b){
    var id = s(b.id), amt = costAmt(b); if (has[id] || !amt) return; var g = low(b.status) === 'draft' ? 'pending' : gate(b), pid = costPid(b);
    if (g === 'pending') { waiting.push({ e: b, pid: pid, amt: money(amt), on: costOn(b), bill: b, line: false }); return; }
    if (g !== 'ok') return; has[id] = amt; add(b, pid, amt, b, false).reg = regOf[id] || null; });
  rows.forEach(function(r){ if (r.bill && r.pid) (open[r.pid] = open[r.pid] || []).push({ r: r, who: costWho(r.bill), full: r.amt, paid: invPaid(r.bill), day: ymd(r.bill.paidDate), parts: payRows(r.bill).map(function(p){ return money(payAmt(p)); }).filter(function(a){ return a > 0 && a < r.amt - 0.004; }) }); });
  function paysBill(e, pid, amt){   /* the sub's bill was paid with this bank line: all of it, one part payment of it, or every open bill of theirs together */
    var l = open[pid]; if (!l) return false; var who = costWho(e), on = costOn(e), a = money(amt), i, x, n, mine = [];
    function day(x){ var from = x.r.on; if (x.paid && on) { var d = new Date((x.day || on) + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - 10); d = d.toISOString().slice(0, 10); if (!from || d < from) from = d; } return !from || !on || on >= from; }   /* a bill typed in after it was paid */
    for (i = 0; i < l.length; i++) { x = l[i]; if (!costWhoSame(x.who, who)) continue; if (x.full === a && day(x)) { l.splice(i, 1); return true; } if (who && x.full > 0) mine.push(x); }
    for (i = 0; i < l.length; i++) { x = l[i]; if (!who || !costWhoSame(x.who, who)) continue; n = x.parts.indexOf(a); if (n >= 0) { x.parts.splice(n, 1); x.full = 0; return true; } }
    if (mine.length > 1 && mine.every(day) && money(mine.reduce(function(t, x){ return t + x.full; }, 0)) === a) { open[pid] = l.filter(function(x){ return mine.indexOf(x) < 0; }); return true; }
    return false;
  }
  reg.forEach(function(e){
    var id = s(e.id || e._id); if (id) { if (ids[id]) return; ids[id] = 1; }
    var src = costBare(e.srcInvId); if ((src && (ids[src] || has[src] || bills[src])) || gone(e)) return;
    var amt = costAmt(e); if (!amt || gate(e) !== 'ok' || !spend(e)) return;
    if (amt < 0 && !/refund|credit|return|rebate/i.test(s(e.category) + ' ' + s(e.desc))) amt = -amt;
    var pid = costPid(e); if (copyOf(e, pid, amt, '')) return;
    if (pid && paysBill(e, pid, amt)) return;
    add(e, pid, amt, null, true); });
  return { rows: rows, waiting: waiting };
}
/* what of one cost is paid already: a bill by its own payments, everything else when it was bought */
function costPaid(r){ if (!r.bill) return r.amt; if (invPaid(r.bill)) return r.amt; var full = costAmt(r.bill), got = invGot(r.bill); return full > 0 ? money(Math.max(0, Math.min(r.amt, r.amt * got / full))) : 0; }
/* → { jobId: { total, paid, open, waiting, n } } */
function costJobs(c){
  var m = Object.create(null); function j(pid){ return m[pid] || (m[pid] = { total: 0, paid: 0, open: 0, waiting: 0, n: 0 }); }
  c.rows.forEach(function(r){ if (!r.pid) return; var x = j(r.pid); x.total += r.amt; x.paid += costPaid(r); x.n++; });
  c.waiting.forEach(function(r){ if (r.pid) j(r.pid).waiting += r.amt; });
  Object.keys(m).forEach(function(k){ var x = m[k]; x.total = money(x.total); x.paid = money(x.paid); x.open = money(x.total - x.paid); x.waiting = money(x.waiting); });
  return m;
}
var cost = { rows: costRows, jobs: costJobs, paid: costPaid, amount: costAmt, on: costOn, gate: costGate };
function jobCostTotal(D, p){
  if (!D.__cost) D.__cost = costJobs(costRows({ expenses: D.expenses, register: D.register, invoices: D.invs }));
  return (D.__cost[s(p.id)] || { total: 0 }).total;
}
/* patch SUBONCE (owner 12/28): THE one rule for "what is left of a sub's bid on this job". The Schedule's ✅ Complete & Invoice, the sub invoice form
   and the Data check line "Billed more than the bid" all read it.
     agreed = the signed sub agreement, else the CRM's sub agreement, else the awarded bid, plus the approved change orders to that sub, each once
     billed = every bill of that sub on the job that is not void or denied, whatever way it came in, what waits in Approvals, and money paid to that sub
              on the job with no bill of its own (the shared cost rule above keeps a bill and its payment one amount)
     left   = agreed − billed, never below zero
   The same sub = the same id (or one tied to it), else the same name without LLC / Inc. / Co., case, dots and blanks. */
function subKey(v){ var t = low(v).replace(/[.'\u2019]/g, '').replace(/&/g, ' and '), k = t.replace(/\b(llc|inc|co|corp|company|incorporated|corporation|ltd|the)\b/g, '').replace(/[^a-z0-9]/g, ''); return k || t.replace(/[^a-z0-9]/g, ''); }
function subNames(r){ return [r.name, r.company, r.sub, r.vendor, r.subName, r.subcontractor, r.payee].map(subKey).filter(Boolean); }
function subAlias(r){ return [s(r.id)].concat((Array.isArray(r.portalAliases) ? r.portalAliases : []).map(s)).filter(Boolean); }
/* o: { subId, name } → everything this sub is called: { ids, keys } */
function subWho(D, o){
  var w = { ids: {}, keys: {}, name: s(o.name) }, L = D.__subx || (D.__subx = D.subs.map(function(r){ return { a: subAlias(r), k: [r.name, r.company].map(subKey).filter(Boolean), n: s(r.name || r.company) }; })), id = s(o.subId), k = subKey(o.name), first = [];
  if (id) w.ids[id] = 1; if (k) w.keys[k] = 1;
  if (id) first = L.filter(function(r){ return r.a.indexOf(id) > -1; });
  if (!first.length && k) first = L.filter(function(r){ return r.k.indexOf(k) > -1; });
  first.forEach(function(r){ r.a.forEach(function(x){ w.ids[x] = 1; }); });
  for (var n = 0; n < 2; n++) L.forEach(function(r){ if (r.a.some(function(x){ return w.ids[x]; })) { r.a.forEach(function(x){ w.ids[x] = 1; }); r.k.forEach(function(x){ w.keys[x] = 1; }); if (!w.name) w.name = r.n; } });
  return w;
}
function subIs(w, r){ var id = s(r.subId || r.vendorId); return !!(id && w.ids[id]) || subNames(r).some(function(k){ return !!w.keys[k]; }); }
function subInvs(D, pid){ if (!D.__byPid) { var m = D.__byPid = Object.create(null); D.invs.forEach(function(b){ var k = pidOf(b); (m[k] = m[k] || []).push(b); }); } return D.__byPid[pid] || []; }
function subBillLive(r){ return !isDeadInv(r) && r._deleted !== true && !s(r._dupOf) && !s(r.mergedInto) && !/^(duplicate|excluded)$|denied/.test(low(r.status)); }
function subAgreed(D, p, w){
  var all = arr(p.subs).filter(function(r){ return subIs(w, r) && r.deleted !== true && r.archived !== true && !s(r.removedAt) && !/^removed|reject|declin|lost/.test(low(r.status)); });
  var won = all.filter(function(r){ return num(r.agreementAmt) > 0 || r.selected === true || (s(r.status) && !/^(bid|bidding|invited|quoted|pending|waiting)$/.test(low(r.status))); }), rows = won.length ? won : all, seen = {}, signed = false;
  rows = rows.filter(function(r){ var a = num(r.agreementAmt) || num(r.bidAmt), k = 'i' + s(r.id), k2 = 'k' + subKey(r.trade) + '|' + s(r.scopeId) + '|' + low(typeof r.scope === 'string' ? r.scope : '').slice(0, 80) + '|' + a; if ((s(r.id) && seen[k]) || seen[k2]) return false; seen[k] = seen[k2] = 1; return true; });   /* the same row twice is one bid */
  var base = rows.reduce(function(t, r){ if (num(r.agreementAmt) > 0 && r.agreementSignedAt) { signed = true; return t + num(r.agreementAmt); } return t + (num(r.bidAmt) || num(r.contractAmt) || num(r.amount)); }, 0);
  if (!signed) {   /* the CRM's own sub agreement: the newest of each scope */
    var ags = {}, n = 0, sum = 0; arr(p.subAgreements).filter(function(a){ return subIs(w, a) && a.deleted !== true && a.archived !== true && !/void|cancel|replaced|declin|reject/.test(low(a.status)); }).forEach(function(a){
      var v = num(a.signedAmount) || num(a.amount) || num(a.amt) || num(a.total), k = low(typeof a.scope === 'string' && a.scope ? a.scope : a.title).slice(0, 120); if (!(v > 0)) return; if (!ags[k]) n++; if (!ags[k] || s(a.createdAt) > ags[k].at) ags[k] = { v: v, at: s(a.createdAt) }; });
    Object.keys(ags).forEach(function(k){ sum += ags[k].v; });
    if (sum > 0 && (n >= rows.length || sum > base)) base = sum;
  }
  var cs = {}, cos = 0; function add(id, title, a){ a = money(a); var k = id ? 'i' + id : 't' + low(title) + '|' + a; if (cs[k] || !a) return; cs[k] = 1; cos += a; }
  all.forEach(function(r){ arr(r.signedCOs).forEach(function(c){ add(s(c.id), c.title, num(c.total)); }); arr(r.cos).filter(coApproved).forEach(function(c){ add(s(c.id), c.title || c.desc, coAmount(c)); }); });
  arr(p.subCOs).concat(D.cos, arr(p.changeOrders)).forEach(function(c){
    var st = low(c.status) + (c.signed === true || c.signedAt ? ' signed' : ''); if ((pidOf(c) || s(p.id)) !== s(p.id) || c.deleted === true || c.archived === true || !(s(c.subId) || s(c.sub || c.vendor || c.subName || c.subcontractor)) || !subIs(w, { subId: c.subId, sub: c.sub, vendor: c.vendor, subName: c.subName, subcontractor: c.subcontractor })) return;
    if (/declin|reject|void|cancel|unapprov|await|wait|need|review|for approval|unsign|pending|draft|not /.test(st) || !/approv|sign|accept|execut/.test(st)) return;
    add(s(c.id), c.title || c.desc || c.description, num(c.subAmt != null ? c.subAmt : c.subAmount) || coAmount(c)); });
  var paid = rows.reduce(function(t, r){ return t + (typeof r.paid === 'boolean' ? 0 : num(r.paid)); }, 0);   /* what was typed as paid on the sub's line */
  return { paid: money(paid), base: money(base), cos: money(cos), total: money(base + cos), signed: signed, onJob: all.length > 0 };
}
/* the job's cost lines with no bill of their own, by job (counted once for the whole list) */
function subLoose(D, pid){ if (!D.__loose) { var m = D.__loose = Object.create(null), c = costRows({ expenses: D.expenses, register: D.register, invoices: D.invs }); c.rows.concat(c.waiting).forEach(function(r){ if (r.bill || !r.pid || !(r.amt > 0)) return; (m[r.pid] = m[r.pid] || []).push(r); }); } return D.__loose[pid] || []; }
function subLeft(D, p, o){
  D = N(D); var w = o.ids ? o : subWho(D, o), ag = subAgreed(D, p, w), pid = s(p.id), have = D.__invIds, no = D.__denied, seen = {}, list = [];
  if (!have) { have = D.__invIds = {}; D.invs.forEach(function(b){ have[s(b.id)] = 1; }); no = D.__denied = {};
    D.approvals.forEach(function(a){ var st = low(a.status); if (/denied|void|declin|reject|cancel/.test(st)) no[s(a.invId || a.id)] = 1; }); }
  subInvs(D, pid).forEach(function(b){ var id = s(b.id); if (!id || seen[id]) return; seen[id] = 1; if (!isSubBill(b) || !subIs(w, b) || !subBillLive(b) || (no[id] && !invPaid(b))) return;
    list.push({ id: id, amt: invAmount(b), on: ymd(b.recvDate || b.date || b.invDate), no: s(b.invNum || b.invNo || b.invoiceNum), desc: clip(b.desc || b.description, 90), status: s(b.status), schedId: s(b.schedId), kind: 'bill' }); });
  D.approvals.forEach(function(a){ var id = s(a.invId || a.id); if (!id || have[id] || seen[id] || D.gone[id] || no[id] || s(a.pid || a.jobId) !== pid || !subIs(w, { subId: a.subId, sub: a.sub || a.subName })) return; seen[id] = 1;
    list.push({ id: id, amt: invAmount(a), on: ymd(typeof a.createdAt === 'string' ? a.createdAt : a.at), no: '', desc: clip(a.desc, 90), status: s(a.status), schedId: '', kind: 'waiting' }); });
  subLoose(D, pid).forEach(function(r){ var e = r.e, of = s(e.subInvId) || costBare(e.srcInvId); if ((of && (have[of] || D.gone[of])) || !subIs(w, { subId: e.subId, sub: e.sub, vendor: e.vendor, payee: e.payee })) return; list.push({ id: s(e.id || e._id), amt: r.amt, on: r.on, no: s(e.invoiceNum), desc: clip(e.desc || e.description || e.category, 90), status: s(e.status), schedId: '', kind: 'paid' }); });
  var billed = money(Math.max(list.reduce(function(t, b){ return t + b.amt; }, 0), ag.paid));
  return { name: w.name, who: w, onJob: ag.onJob, bid: ag.base, cos: ag.cos, agreed: ag.total, signed: ag.signed, billed: billed, left: money(Math.max(0, ag.total - billed)), over: ag.total > 0 ? money(Math.max(0, billed - ag.total)) : 0, bills: list };
}
/* every sub with a bill on the job → [subLeft] */
function subsBilled(D, p){
  D = N(D); var done = [], out = [];
  subInvs(D, s(p.id)).forEach(function(b){ if (!isSubBill(b) || !subBillLive(b)) return; var o = { subId: s(b.subId || b.vendorId), name: s(b.sub || b.vendor) }; if (!(o.subId || subKey(o.name)) || done.some(function(w){ return subIs(w, b); })) return; var w = subWho(D, o); done.push(w); out.push(subLeft(D, p, w)); });
  return out;
}
function payOff(p){ var sh = p && (p.portalShow || p.portalSections); return !!(sh && sh.pay === false); }
function coOfJob(p){ var c = s(p && p.companyId); return CO_IDS[c] ? c : 'construction'; }
function isClosed(p){ return CLOSED.test(s(p.status)) && !DEAD.test(s(p.status)); }
function signedDoc(D, p){
  return D.docs.filter(function(d){ return pidOf(d) === s(p.id) && d.deleted !== true && (/contract/i.test(s(d.cat || d.category)) || /contract|agreement/i.test(s(d.name || d.title))) && !/unsigned|draft|template/i.test(s(d.name || d.title)) && (/signed|executed/i.test(s(d.name || d.title) + ' ' + s(d.source) + ' ' + s(d.status)) || /contract/i.test(s(d.cat || d.category))); })[0] || null;
}
function estAccepted(D, e){ return /signed|accepted|won/i.test(s(e.status)) || !!e.signedAt || D.signReqs.some(function(r){ return r.kind === 'estimate' && s(r.refId) === s(e.id) && r.status === 'signed'; }); }
function subOnJob(p, sub){ return arr(p.subs).filter(function(r){ return r.selected || /award|in progress|working|complete|hired|active/i.test(s(r.status)); }).some(function(r){ return (s(r.subId) && s(r.subId) === s(sub.id)) || (low(r.name) && low(r.name) === low(sub.name || sub.company)); }); }

/* ── 2 · the job's folders: CRM-made papers, read only ── */
function folderRows(data, p, opts){
  opts = opts || {}; var D = N(data), out = { 'Invoices': [], 'Change Orders': [], 'Contracts': [], 'Bid Responses': [], 'Insurance Certs': [], 'Receipts': [] };
  if (!p || !s(p.id)) return out;
  var pid = s(p.id), off = payOff(p);
  jobInvs(D, p).forEach(function(r){
    if (r.deleted === true || /void|deleted|cancel/.test(low(r.status))) return;
    var bal = invBalance(r), amt = invAmount(r), cust = isCustomerInvoice(r);
    var st = /draft|pm_review/.test(low(r.status)) || r.needsReview === true ? 'Draft / in review' : invPaid(r) || (amt > 0 && bal <= 0) ? 'Paid' : (bal > 0 && bal < amt - 0.004 ? 'Partly paid' : 'Unpaid');
    out['Invoices'].push({ key: 'inv:' + s(r.id), id: s(r.id), kind: 'invoice', title: 'Invoice ' + invNumber(r) + (s(r.drawType) ? ' · ' + clip(r.drawType, 40) : ''), date: ymd(r.date || r.sentDate || r.created || r.savedAt),
      amount: amt, status: st, paid: st === 'Paid', inPortal: cust && !off, linked: invLinked(r, p), open: { act: 'invoicePdf', id: s(r.id), pid: pid } });
  });
  jobCos(D, p).forEach(function(c){
    var signed = !!(c.signedAt || c.signed === true || /sign/.test(low(c.status))), ok = coApproved(c), wt = !signed && ok && !coIn(c, p, D.invs, jobCos(D, p));
    out['Change Orders'].push({ key: 'co:' + s(c.id), id: s(c.id), kind: 'co', title: 'Change order ' + (s(c.num || c.number || c.coNum) ? '#' + s(c.num || c.number || c.coNum) + ' · ' : '') + clip(c.desc || c.description || c.title || c.name || '', 60),
      date: ymd(c.date || c.approvedDate || c.signedAt || c.savedAt), amount: coAmount(c), status: signed ? 'Signed' : wt ? 'Approved, waiting for the customer’s signature' : ok ? 'Approved' : (s(c.status) || 'Pending'), inPortal: ok, open: { act: 'job', pid: pid, tab: 'changeorders' } });
  });
  var amt = contractOf(p);
  if (p.contractSignedAt || p.contractSigned || /^(signed|executed)$/.test(low(p.contractStatus)) || s(p.contractFile) || s(p.contractUrl)) {
    out['Contracts'].push({ key: 'contract:' + pid, id: pid, kind: 'contract', title: 'Signed contract', date: ymd(p.contractSignedAt || (p.contractSigned && p.contractSigned.at)), amount: amt, status: 'Signed', inPortal: true,
      open: s(p.contractUrl) ? { act: 'url', url: s(p.contractUrl) } : { act: 'job', pid: pid, tab: 'docs' } });
  }
  D.estimates.filter(function(e){ return (s(e.pid) === pid || s(e.projectId) === pid || s(p.estimateId) === s(e.id)) && estAccepted(D, e); }).forEach(function(e){
    out['Contracts'].push({ key: 'est:' + s(e.id), id: s(e.id), kind: 'estimate', title: 'Accepted proposal · ' + clip(e.name || e.title || 'Estimate', 60), date: ymd(e.signedAt || e.updatedAt || e.savedAt),
      amount: money(num(e.total != null ? e.total : (e.grandTotal != null ? e.grandTotal : e.amount))), status: 'Accepted', inPortal: true, open: { act: 'estimate', id: s(e.id), pid: pid } });
  });
  if (opts.staff !== false) {
    arr(p.subs).filter(function(r){ return num(r.bidAmt) > 0 || s(r.bidFile) || s(r.fileName); }).forEach(function(r, i){
      out['Bid Responses'].push({ key: 'bid:' + pid + ':' + (s(r.id) || i), id: s(r.id) || String(i), kind: 'bid', title: 'Bid · ' + clip(r.name || 'Sub', 50) + (s(r.trade) ? ' (' + clip(r.trade, 30) + ')' : ''), date: ymd(r.bidDate || r.date || r.updatedAt),
        amount: money(r.bidAmt), status: s(r.status) || 'Bid', inPortal: false, staffOnly: true, open: { act: 'job', pid: pid, tab: 'subs' } });
    });
    var seen = {};
    D.subs.forEach(function(sub){
      var billed = jobBills(D, p).some(function(b){ return (s(b.subId) && s(b.subId) === s(sub.id)) || (low(b.sub) && low(b.sub) === low(sub.name || sub.company)); });
      if (!(subOnJob(p, sub) || billed) || seen[s(sub.id) || low(sub.name)]) return; seen[s(sub.id) || low(sub.name)] = 1;
      var exp = ymd(sub.coiExp || sub.coiExpiration || sub.coiExpiry), has = !!(sub.coiFile || sub.coiFileName || exp || sub.coiOk);
      out['Insurance Certs'].push({ key: 'coi:' + (s(sub.id) || low(sub.name)), id: s(sub.id), kind: 'coi', title: 'COI · ' + clip(sub.name || sub.company || 'Sub', 60), date: exp,
        amount: null, status: !has ? 'No COI on file' : exp && exp < (opts.today || new Date().toISOString().slice(0, 10)) ? 'Expired ' + exp : exp ? 'Good to ' + exp : 'On file', inPortal: false, staffOnly: true, open: { act: 'subCoi', id: s(sub.id), name: s(sub.name || sub.company) } });
    });
  }
  jobExps(D, p).filter(function(x){ return s(x.receiptRef || x.receiptUrl || x.receiptName || x.receiptData || x.receiptPhoto || x.receiptId || x.receiptDocId || x.receipt); }).forEach(function(x){
    out['Receipts'].push({ key: 'rcpt:' + s(x.id), id: s(x.id), kind: 'receipt', title: 'Receipt · ' + clip(x.vendor || x.payee || x.desc || x.category || 'Expense', 60), date: ymd(x.date || x.createdAt),
      amount: money(num(x.amt != null ? x.amt : x.amount)), status: x._posted || x.posted ? 'Posted' : 'Recorded', inPortal: false, staffOnly: true,
      open: s(x.receiptUrl) ? { act: 'url', url: s(x.receiptUrl) } : s(x.receiptData) ? { act: 'data', id: s(x.id) } : { act: 'view', view: 'expenses' } });
  });
  return out;
}
function folderCount(data, p, cat, opts){ var r = folderRows(data, p, opts); if (cat) return (r[cat] || []).length; return Object.keys(r).reduce(function(t, k){ return t + r[k].length; }, 0); }

/* ── 3 · the Data check ── */
function flag(sev, area, code, what, where, fix, extra){
  var id = code + ':' + s(where && (where.id || where.pid)) + (extra ? ':' + extra : '');
  return { id: id, key: h32(id), sev: sev, area: area, code: code, what: what, where: where || {}, fix: fix || null };
}
function jobWhere(p, more){ return Object.assign({ pid: s(p.id), name: clip(p.name, 80), po: s(p.autoPO || p.po) }, more || {}); }
function impliedStage(p, D){
  var st = low(p.status), pct = num(p.pct != null ? p.pct : p.progress);
  if (AUT_STAGE[s(p.jobStage)] != null) return AUT_STAGE[s(p.jobStage)];
  if (/complete|closed|done|paid/.test(st)) return 7;
  if (/active|approved|progress|on_hold|hold|contract|scheduled/.test(st)) { if (pct >= 95) return 6; if (pct > 0) return 5; return 4; }
  return -1;
}
function jobFlags(data, p, opts){
  opts = opts || {}; var D = N(data), out = [], pid = s(p.id), W = jobWhere(p), tol = 1;
  if (DEAD.test(s(p.status))) return out;
  var all = jobInvs(D, p), cust = custInvs(D, p), contract = contractOf(p);
  var coOk = money(jobCos(D, p).filter(function(c){ return coIn(c, p, D.invs, jobCos(D, p)); }).reduce(function(t, c){ return t + coAmount(c); }, 0));
  var invoiced = money(cust.reduce(function(t, r){ return t + invAmount(r); }, 0));
  /* portal ↔ CRM: the portal shows it, the job does not have it (no job link) — and the other way round */
  cust.filter(function(r){ return !invLinked(r, p); }).forEach(function(r){
    out.push(flag('high', 'portal', 'portal_not_job', 'The customer portal shows invoice ' + invNumber(r) + ' (' + usd(invAmount(r)) + ') but it is not linked to this job in the CRM — it matches only by the job name, so the job’s money, folders and reports leave it out.',
      jobWhere(p, { kind: 'invoice', id: s(r.id) }), { label: 'Link it to this job', act: 'linkInvoice', id: s(r.id), pid: pid }, s(r.id)));
  });
  all.filter(function(r){ return invLinked(r, p) && !isCustomerInvoice(r) && !isDeadInv(r) && !/draft|pm_review/.test(low(r.status)) && invAmount(r) > 0; }).forEach(function(r){
    var why = r.needsReview === true || r.reviewHold === true ? 'it is held for review' : low(r.type) && !/client|customer|draw|progress|final|invoice/.test(low(r.type)) ? 'its type “' + clip(r.type, 20) + '” is not a customer invoice' : 'it is not marked as a customer invoice';
    out.push(flag('med', 'portal', 'job_not_portal', 'Invoice ' + invNumber(r) + ' (' + usd(invAmount(r)) + ') is on this job in the CRM but the customer portal does not show it — ' + why + '.',
      jobWhere(p, { kind: 'invoice', id: s(r.id) }), { label: 'Open the invoice', act: 'invoicePdf', id: s(r.id), pid: pid }, s(r.id)));
  });
  /* the job's own saved invoiced total vs the invoices */
  var saved = p.invoiced != null && p.invoiced !== '' ? num(p.invoiced) : (p.totalInvoiced != null && p.totalInvoiced !== '' ? num(p.totalInvoiced) : (p.billed != null && p.billed !== '' ? num(p.billed) : null));
  if (saved != null && Math.abs(money(saved) - invoiced) > tol) out.push(flag('med', 'job', 'invoiced_sum', 'The job says ' + usd(saved) + ' invoiced, but its invoices add up to ' + usd(invoiced) + ' (' + cust.length + ' invoice' + (cust.length === 1 ? '' : 's') + ').', W, { label: 'Open the job’s invoices', act: 'job', pid: pid, tab: 'docs' }));
  /* paid on the invoices vs payments recorded */
  var paidInv = money(cust.reduce(function(t, r){ return t + Math.max(0, invAmount(r) - invBalance(r)); }, 0));
  var recs = arr(p.drawPayments).concat(arr(p.payments)).concat(D.payments.filter(function(x){ return pidOf(x) === pid; }));
  var recorded = money(recs.reduce(function(t, x){ return t + num(x.amt != null ? x.amt : x.amount); }, 0));
  var loose = money(jobReceipts(cust, recs).filter(function(x){ return !x.invId; }).reduce(function(t, x){ return t + x.amount; }, 0));   /* patch MONEYFLOW: job payments no invoice has */
  if (recs.length && loose > tol) out.push(flag('high', 'ar', 'paid_vs_payments', 'Invoices show ' + usd(paidInv) + ' paid, but the payments recorded on the job add up to ' + usd(recorded) + ': ' + usd(loose) + ' is not on any invoice yet, so the invoices still ask for it.', W, { label: 'Open payments', act: 'view', view: 'payments', pid: pid }));
  cust.forEach(function(r){
    var pays = invPayments(r), amt = invAmount(r);
    if (pays > 0 && pays >= amt - 0.004 && !invPaid(r) && invBalance(r) > 0) out.push(flag('high', 'ar', 'pay_not_marked', 'Invoice ' + invNumber(r) + ': payments of ' + usd(pays) + ' cover it, but it is still marked ' + (s(r.status) || 'unpaid') + '.', jobWhere(p, { kind: 'invoice', id: s(r.id) }), { label: 'Open the invoice', act: 'invoicePdf', id: s(r.id), pid: pid }, s(r.id)));
    else if (invPaid(r) && pays > 0 && pays < amt - tol && !(sumRows(payRows(r).filter(function(x){ return payAmt(x) > 0; })) >= amt - tol)) out.push(flag('high', 'ar', 'paid_short', 'Invoice ' + invNumber(r) + ' is marked paid but only ' + usd(pays) + ' of ' + usd(amt) + ' is recorded as received.', jobWhere(p, { kind: 'invoice', id: s(r.id) }), { label: 'Open the invoice', act: 'invoicePdf', id: s(r.id), pid: pid }, s(r.id)));
  });
  D.portalPays.filter(function(e){ return s(e.pid) === pid && e.status === 'paid'; }).forEach(function(e){
    var iv = D.invs.filter(function(r){ return s(r.id) === s(e.invId || e.invoiceId); })[0];
    if (!onlineBooked(iv, e.id)) out.push(flag('high', 'ar', 'portal_pay_unbooked', 'A payment of ' + usd(e.amount) + ' was made in the customer portal but is not booked on ' + (iv ? 'invoice ' + invNumber(iv) : 'an invoice') + ' in the CRM yet.', jobWhere(p, { kind: 'payment', id: s(e.id) }), { label: 'Open payments', act: 'view', view: 'payments', pid: pid }, s(e.id)));
  });
  /* contract */
  if (contract > 0 && invoiced > contract + coOk + tol) out.push(flag('high', 'job', 'over_contract', 'Invoiced ' + usd(invoiced) + ' is more than the contract ' + usd(contract) + (coOk ? ' + approved change orders ' + usd(coOk) : '') + ' = ' + usd(contract + coOk) + '.', W, { label: 'Open the job', act: 'job', pid: pid }));
  if (!(contract > 0) && invoiced > 0) out.push(flag('med', 'job', 'no_contract_invoiced', 'No contract amount on the job, but ' + cust.length + ' invoice' + (cust.length === 1 ? '' : 's') + ' (' + usd(invoiced) + ') are billed.', W, { label: 'Add the contract amount', act: 'contract', pid: pid }));
  var sd = signedDoc(D, p);
  if (!(contract > 0) && (sd || p.contractSignedAt || low(p.contractStatus) === 'signed')) out.push(flag('med', 'job', 'signed_no_amount', (sd || p.contractSignedAt ? 'A signed contract is on file' : 'The contract is marked signed') + (sd ? ' (“' + clip(sd.name || sd.title, 50) + '”)' : '') + ' but the contract amount is blank.', W, { label: 'Add the contract amount', act: 'contract', pid: pid }));
  var costs = jobCostTotal(D, p);   /* patch MONEYFLOW */
  if (contract > 0 && costs > contract + coOk + tol) out.push(flag('med', 'job', 'costs_over', 'Costs ' + usd(costs) + ' (expenses + sub bills) are more than the contract' + (coOk ? ' + change orders' : '') + ' ' + usd(contract + coOk) + '.', W, { label: 'Open the job', act: 'job', pid: pid }));
  /* portal stage vs CRM progress */
  var o = p.portalStage;
  if (o != null && o !== '' && o !== 'auto') {
    var i = typeof o === 'number' ? o : STAGES.map(low).indexOf(low(o)), want = impliedStage(p, D);
    if (i >= 0 && want >= 0 && Math.abs(i - want) >= 1 && !(want === 7 && i === 8)) out.push(flag('low', 'portal', 'stage_mismatch', 'The portal is set by hand to “' + STAGES[i] + '” but the CRM job is ' + (s(p.status) || '—') + (num(p.pct) ? ' at ' + Math.round(num(p.pct)) + '%' : '') + ' (“' + STAGES[want] + '”).', W, { label: 'Let the portal follow the job (Auto)', act: 'portalStageAuto', pid: pid }));
  }
  /* job site address vs what the portal shows */
  var a1 = s(p.address), a2 = s(p.jobAddress || p.siteAddress);
  if (a1 && a2 && addrKey(a1) !== addrKey(a2)) out.push(flag('low', 'portal', 'addr_mismatch', 'The job has two different site addresses (“' + clip(a1, 60) + '” and “' + clip(a2, 60) + '”); the portal shows the first.', W, { label: 'Open the job', act: 'job', pid: pid }));
  else if (!a1 && !a2) { var c = D.customers.filter(function(x){ return s(x.id) && s(x.id) === s(p.customerId || p.clientId); })[0]; if (c && s(c.address)) out.push(flag('low', 'portal', 'addr_mismatch', 'The job has no site address; the portal shows the customer’s mailing address instead.', W, { label: 'Add the job address', act: 'job', pid: pid })); }
  /* change orders approved but on no invoice */
  jobCos(D, p).filter(function(c){ return coApproved(c) && coAmount(c) > 0; }).forEach(function(c){
    var on = all.some(function(r){ return s(r.coId) === s(c.id) || arr(r.coIds).map(String).indexOf(s(c.id)) > -1 || arr(r.lines).some(function(l){ return s(l && l.coId) === s(c.id); }) || (s(r.drawType) === 'change_order' && Math.abs(invAmount(r) - coAmount(c)) < 0.01); });
    if (!on && (isClosed(p) || num(p.pct) >= 95)) out.push(flag('med', 'ar', 'co_not_billed', 'Approved change order “' + clip(c.desc || c.title || c.name || c.id, 50) + '” (' + usd(coAmount(c)) + ') is not on any invoice.', jobWhere(p, { kind: 'co', id: s(c.id) }), { label: 'Open the job', act: 'job', pid: pid, tab: 'changeorders' }, s(c.id)));
  });
  /* patch SUBONCE: sub bills vs the agreed amount, the same one rule the Schedule books by. A person looks and voids the extra one; nothing changes by itself */
  subsBilled(D, p).forEach(function(b){
    if (!(b.over > tol)) return;
    var f = flag('high', 'ap', 'sub_over_po', 'Billed more than the bid: ' + (b.name || 'Sub') + ' · bid ' + usd(b.bid) + (b.cos ? ' + change orders ' + usd(b.cos) : '') + ' · billed ' + usd(b.billed) + ' · ' + usd(b.over) + ' too much.', jobWhere(p, { kind: 'sub', id: Object.keys(b.who.ids)[0] || b.name }), { label: 'Open the bills', act: 'subBills', pid: pid, name: b.name }, subKey(b.name) || Object.keys(b.who.ids)[0]);
    f.list = b.bills.slice(0, 12).map(function(x){ return usd(x.amt) + (x.on ? ' · ' + x.on : '') + (x.no ? ' · #' + x.no : '') + (x.desc ? ' · ' + x.desc : '') + (x.kind === 'waiting' ? ' · waiting in Approvals' : x.kind === 'paid' ? ' · paid, no bill' : ''); }).concat(['If one is there twice, void the extra one. Nothing is changed by itself.']);
    out.push(f);
  });
  /* retainage held vs pay apps */
  var apps = arr(p.payApps).filter(function(a){ return a.id && !a.removed && a.status !== 'draft'; }).sort(function(a, b){ return num(a.n) - num(b.n); }), last = apps[apps.length - 1];
  if (last && num(p.retainageBilled) > num(last.retainage) + tol) out.push(flag('high', 'ar', 'retainage_over', 'Retainage billed ' + usd(p.retainageBilled) + ' is more than the retainage held on the pay apps ' + usd(last.retainage) + '.', W, { label: 'Open the pay apps', act: 'job', pid: pid }));
  else if (last && isClosed(p) && num(last.retainage) - num(p.retainageBilled) > tol) out.push(flag('med', 'ar', 'retainage_unbilled', 'The job is ' + s(p.status) + ' but ' + usd(num(last.retainage) - num(p.retainageBilled)) + ' retainage held on the pay apps has not been billed.', W, { label: 'Open the pay apps', act: 'job', pid: pid }));
  /* closed with money open */
  if (isClosed(p)) {
    var openAR = money(cust.reduce(function(t, r){ return t + invBalance(r); }, 0)), openAP = jobBills(D, p).filter(function(b){ return !invPaid(b) && b.paid !== true; });
    if (openAR > tol) out.push(flag('med', 'ar', 'closed_open_ar', 'The job is ' + s(p.status) + ' but ' + usd(openAR) + ' is still owed on its invoices.', W, { label: 'Open the job’s invoices', act: 'job', pid: pid, tab: 'docs' }));
    if (openAP.length) out.push(flag('med', 'ap', 'closed_open_ap', 'The job is ' + s(p.status) + ' but ' + openAP.length + ' sub bill' + (openAP.length === 1 ? ' is' : 's are') + ' still unpaid (' + usd(openAP.reduce(function(t, b){ return t + invAmount(b); }, 0)) + ').', W, { label: 'Open sub approvals', act: 'view', view: 'approvals', pid: pid }));
    var closedAt = ymd(p.closedAt || p.completedAt || p.completeDate || p.endDate);
    var late = closedAt ? jobExps(D, p).filter(function(x){ return ymd(x.date) > closedAt; }) : [];
    if (late.length) out.push(flag('low', 'costs', 'cost_after_close', late.length + ' expense' + (late.length === 1 ? ' was' : 's were') + ' posted to this job after it closed (' + closedAt + ').', W, { label: 'Open expenses', act: 'view', view: 'expenses', pid: pid }));
  }
  /* money under the wrong company */
  var jc = coOfJob(p);
  jobExps(D, p).concat(jobBills(D, p)).filter(function(x){ return CO_IDS[s(x.companyId)] && s(x.companyId) !== jc; }).forEach(function(x){
    out.push(flag('med', 'company', 'wrong_company', (isSubBill(x) ? 'Sub bill ' : 'Expense ') + clip(x.vendor || x.sub || x.payee || x.desc || x.id, 40) + ' (' + usd(x.amt != null ? x.amt : x.amount) + ') is filed under ' + CO_IDS[s(x.companyId)] + ' but the job is ' + CO_IDS[jc] + '.', jobWhere(p, { kind: isSubBill(x) ? 'bill' : 'expense', id: s(x.id) }), { label: 'Open ' + (isSubBill(x) ? 'sub approvals' : 'expenses'), act: 'view', view: isSubBill(x) ? 'approvals' : 'expenses', pid: pid }, s(x.id)));
  });
  return out;
}
/* who a punch / pay line is: lower-case name */
function who(v){ return low(v).replace(/\s+/g, ' '); }
function hoursOf(e){
  var h = num(e.hours); if (h > 0) return h;
  var a = /^(\d{1,2}):(\d{2})/.exec(s(e.clockIn)), b = /^(\d{1,2}):(\d{2})/.exec(s(e.clockOut)); if (!a || !b) return 0;
  var m = (+b[1] * 60 + +b[2]) - (+a[1] * 60 + +a[2]); if (m < 0) m += 1440; m -= num(e.breakMin || e.lunchMin); return Math.max(0, m / 60);
}
function companyFlags(data, opts){
  opts = opts || {}; var D = N(data), out = [], now = opts.now || Date.now(), today = new Date(now).toISOString().slice(0, 10);
  var byPid = {}; D.projects.forEach(function(p){ byPid[s(p.id)] = p; });
  function W0(r, kind){ var p = byPid[pidOf(r)]; return p ? jobWhere(p, { kind: kind, id: s(r.id) }) : { kind: kind, id: s(r.id), name: '' }; }
  /* the same PO / job number, or the very same name, on two jobs → open both side by side (renumber / rename by hand) */
  ['po', 'name'].forEach(function(kind){
    var g = {};
    D.projects.filter(function(p){ return !DEAD.test(s(p.status)) && p.archived !== true; }).forEach(function(p){
      var k = kind === 'po' ? low(p.autoPO || p.po).replace(/\s+/g, '') : low(p.name).replace(/\s+/g, ' ');
      if (k) (g[k] = g[k] || []).push(p);
    });
    Object.keys(g).forEach(function(k){
      var l = g[k]; if (l.length < 2) return;
      out.push(flag('med', 'job', kind === 'po' ? 'dup_po' : 'dup_name', l.length + ' jobs share the same ' + (kind === 'po' ? 'PO / job number “' + clip(l[0].autoPO || l[0].po, 20) + '”' : 'name “' + clip(l[0].name, 60) + '”') + ': ' + l.map(function(p){ return clip(p.name, 40) + (s(p.autoPO || p.po) ? ' (' + s(p.autoPO || p.po) + ')' : '') + ' — ' + (s(p.status) || '—'); }).join(' · ') + '. ' + (kind === 'po' ? 'Renumber one so bills, POs and payments land on the right job.' : 'Rename one so nobody picks the wrong job.'),
        jobWhere(l[0], { kind: 'jobs' }), { label: 'Open both side by side', act: 'jobsPair', pids: l.map(function(p){ return s(p.id); }) }, k));
    });
  });
  /* patch DUPJOB5: open jobs that look like ONE customer — the same phone (last 10 digits), e-mail or site address (never two different
     site addresses; a person's "not the same job" is remembered on the jobs) → "Merge…": a person picks the job to keep (dupjob-core.js) */
  var DJ = dupCore();
  if (DJ) DJ.groups(D.projects).forEach(function(gr){
    var l = gr.recs;
    out.push(flag(gr.sure ? 'med' : 'low', 'job', 'dup_contact', l.length + ' open jobs look like the same customer (same ' + DJ.byText(gr.by) + '): ' + l.map(function(p){ return clip(p.name, 40) + (s(p.autoPO || p.po) ? ' (' + s(p.autoPO || p.po) + ')' : '') + ' — ' + (s(p.status) || '—'); }).join(' · ') + '. Merge them into one job (pick the one to keep), or say they are different jobs.',
      jobWhere(gr.keep || l[0], { kind: 'jobs' }), { label: 'Merge…', act: 'dupMerge', pids: gr.pids }, gr.key));
  });
  /* duplicates: bills (same sub + amount + date, or same sub + number), customer invoices (same number), expenses (vendor + amount + date) */
  var seen = {};
  D.invs.filter(function(r){ return !isDeadInv(r); }).forEach(function(r){
    var sub = isSubBill(r), who0 = low(r.sub || r.subId || r.vendor || r.company), amt = invAmount(r), d = ymd(r.recvDate || r.date || r.invDate), n = low(r.invNum || r.number || r.num);
    var keys = sub ? [who0 && amt > 0 && d ? 'b|' + who0 + '|' + amt + '|' + d : '', who0 && n ? 'bn|' + who0 + '|' + n : ''] : [n ? 'cn|' + n + '|' + coOfJob(byPid[pidOf(r)]) : ''];
    keys.filter(Boolean).forEach(function(k){
      if (seen[k] && seen[k] !== s(r.id)) out.push(flag('high', sub ? 'ap' : 'ar', sub ? 'dup_bill' : 'dup_invoice', (sub ? 'Possible duplicate sub bill: ' + clip(r.sub || r.vendor || 'Sub', 40) + ' ' : 'Two customer invoices share number ') + (n ? '#' + clip(n, 20) + ' ' : '') + '(' + usd(amt) + (d ? ', ' + d : '') + ') — same as another record.', W0(r, sub ? 'bill' : 'invoice'), { label: sub ? 'Open sub approvals' : 'Open invoices', act: 'view', view: sub ? 'approvals' : 'invoices', id: s(r.id), other: seen[k] }, s(r.id)));
      else seen[k] = s(r.id);
    });
  });
  var seenX = {};
  D.expenses.filter(costCounts).forEach(function(x){   /* patch MONEYFLOW: a voided copy is already dealt with */
    var k = low(x.vendor || x.payee) + '|' + money(x.amt != null ? x.amt : x.amount) + '|' + ymd(x.date);
    if (!low(x.vendor || x.payee) || !(money(x.amt != null ? x.amt : x.amount) > 0) || !ymd(x.date)) return;
    if (seenX[k]) out.push(flag('med', 'costs', 'dup_expense', 'Possible duplicate expense: ' + clip(x.vendor || x.payee, 40) + ' ' + usd(x.amt != null ? x.amt : x.amount) + ' on ' + ymd(x.date) + ' (entered twice?).', W0(x, 'expense'), { label: 'Open expenses', act: 'view', view: 'expenses', id: s(x.id) }, s(x.id)));
    else seenX[k] = s(x.id);
  });
  /* sub bills approved but not paid (not in a check run / bank file) · paid twice */
  D.invs.filter(function(r){ return isSubBill(r) && !isDeadInv(r); }).forEach(function(r){
    var amt = invAmount(r), pays = invPayments(r), refs = arr(r.invoicePayments).concat(arr(r.payments)).map(function(x){ return low(x.ref || x.checkNo || x.check); }).filter(Boolean);
    var appr = ymd(r.approvedAt || r._approvedAt || r.ownerApprovedAt), approved = !!appr || /^(approved|ready)$/.test(low(r.status)) || r.approved === true;
    if (approved && !invPaid(r) && r.paid !== true && appr && (Date.parse(today) - Date.parse(appr)) / 864e5 > 21) out.push(flag('high', 'ap', 'approved_unpaid', clip(r.sub || r.vendor || 'Sub', 40) + ' bill ' + (s(r.invNum) ? '#' + clip(r.invNum, 20) + ' ' : '') + '(' + usd(amt) + ') was approved ' + appr + ' and is still not paid — it has not gone out on a check run / bank file.', W0(r, 'bill'), { label: 'Open the sub check run', act: 'view', view: 'payroll', id: s(r.id) }, s(r.id)));
    if (amt > 0 && (pays > amt + 1 || (refs.length > 1 && refs.length !== refs.filter(function(x, i){ return refs.indexOf(x) === i; }).length) || (refs.length > 1 && pays >= amt * 2 - 1))) out.push(flag('high', 'ap', 'paid_twice', clip(r.sub || r.vendor || 'Sub', 40) + ' bill ' + (s(r.invNum) ? '#' + clip(r.invNum, 20) + ' ' : '') + 'looks paid more than once: ' + usd(pays) + ' paid on a ' + usd(amt) + ' bill.', W0(r, 'bill'), { label: 'Open sub approvals', act: 'view', view: 'approvals', id: s(r.id) }, s(r.id)));
  });
  D.invs.filter(function(r){ return isDeadInv(r) && s(r.voidedAt); }).forEach(function(r){   /* patch INVVOID */
    var L = voidMoney(withLedger(Object.assign({}, r, { paid: false, status: 'void' }), D.ledger[s(r.id)])), a = money(sumRows(L)); if (!L.length) return;
    out.push(flag('high', 'ar', 'void_money', 'Invoice ' + invNumber(r) + ' is voided, but ' + usd(a) + ' came in on it. That money is in no total. Open the job, press “Put it back” on it, then void it again and move the payment.', W0(r, 'invoice'), { label: 'Open the job', act: 'job', pid: pidOf(r), id: s(r.id) }, s(r.id)));
  });
  /* patch MONEYFLOW: a payment that is in the CRM's payment list but not on its invoice (the invoice, the portal and A/R still ask for it) */
  D.invs.filter(function(r){ return isCustomerInvoice(r) && !isDeadInv(r) && D.ledger[s(r.id)]; }).forEach(function(r){   /* patch PAYJOIN: each payment by its id (two equal ones, one missing = found); a paid invoice too when its own payments are listed */
    var L = missingRows(r, D.ledger[s(r.id)]), miss = money(sumRows(L)); if (!L.length || !(Math.abs(miss) > 0.99)) return;
    var y = joinInv(r, { id: r.id, payments: L }), day = L.map(function(x){ return ymd(x.date || x.at); }).filter(Boolean).sort()[0] || '', paid = invPaid(r), over = overpaidBy(y);
    out.push(flag('high', 'ar', 'ledger_off', 'Invoice ' + invNumber(r) + ': ' + (L.length > 1 ? L.length + ' payments (' + usd(miss) + ')' : 'a payment of ' + usd(miss)) + (day ? ' from ' + day : '') + ' was recorded but is not on the invoice' +
      (paid ? ', which is already marked paid — with it the customer paid ' + usd(over) + ' too much. Check it before you put it back.' : ' — it still says ' + usd(invBalance(r)) + ' is owed, it should be ' + usd(invBalance(y)) + '. No payment reminder goes out for it until this is settled.'), W0(r, 'invoice'), { label: 'Put it back', act: 'applyLedger', id: s(r.id), pid: pidOf(r) }, s(r.id)));
  });
  /* patch PAYOFF: an online payment that a person took off the invoice in the last 30 days, with no refund on it: the customer could be asked for that money again */
  D.invs.filter(function(r){ return isCustomerInvoice(r) && !isDeadInv(r) && arr(r.voidedPayments).length; }).forEach(function(r){
    var on = {}; arr(r.payments).forEach(function(x){ if (!payDead(x)) on[s(x.portalPay) || s(x.id)] = 1; });
    var given = -sumRows(arr(r.payments).filter(function(x){ return !payDead(x) && payAmt(x) < 0; }));
    var m = marksOf(r.id, r.voidedPayments); Object.keys(m).forEach(function(k){ var x = m[k], a = money(num(x.amount) || num(x.amountWas)), t = Date.parse(s(x.voidedAt)); if (!s(x.portalPay) || on[s(x.portalPay)] || !(a > 0) || !isFinite(t) || Date.now() - t > 30 * 864e5 ) return; var both = given > 0.005;   /* off AND refunded: the customer may be asked for it twice; the numbers cannot tell which payment the refund was for */
      var l = arr(D.ledger[s(r.id)]).filter(function(q){ return s(q.id) === s(x.id); })[0];
      out.push(flag('high', 'ar', 'card_off', both ? 'A card payment of ' + usd(a) + ' was taken off invoice ' + invNumber(r) + ', and a refund of ' + usd(given) + ' is also written down. If that refund was for this card payment, it counts twice: put the payment back, the refund stays. If the refund was for another payment, leave it.' : 'A card payment of ' + usd(a) + ' was taken off invoice ' + invNumber(r) + ' by ' + (s(x.voidedBy) || s(l && l.voidedBy) || 'someone') + '. Was it refunded? If not, put it back.', W0(r, 'invoice'), { label: 'Put it back', act: 'cardBack', both: both, id: s(r.id), pay: s(x.id), pid: pidOf(r) }, s(r.id) + '|' + s(x.id))); });
  });
  D.invs.filter(function(r){ return isCustomerInvoice(r) && !isDeadInv(r) && D.ledger[s(r.id)]; }).forEach(function(r){   /* patch PAYJOIN: perhaps the same money typed twice; a person looks */
    missingRows(r, D.ledger[s(r.id)], true).forEach(function(n){ out.push(flag('med', 'ar', 'ledger_like', 'Invoice ' + invNumber(r) + ': the payment list has ' + usd(payAmt(n.x)) + ' from ' + ymd(n.x.date || n.x.at) + '. It looks like the payment of ' + ymd(n.on.date || n.on.at) + ' that is already on the invoice, so it is not counted. The same money? Take the extra one off with ✕. A second payment? Take it off and record it again.', W0(r, 'invoice'), { label: 'Open the payments', act: 'payments', id: s(r.id), pid: pidOf(r) }, s(r.id) + '|' + s(n.x.id))); });
  });
  /* patch MONEYFLOW: a customer invoice on no job · paid more than its total · lines that do not add up */
  D.invs.filter(function(r){ return isCustomerInvoice(r) && !isDeadInv(r); }).forEach(function(r){
    var amt = invAmount(r), over = overpaidBy(r), W1 = W0(r, 'invoice');
    if (!pidOf(r) && amt > 0 && !D.projects.some(function(p){ return invOfJob(r, p); })) out.push(flag('med', 'ar', 'inv_no_job', 'Invoice ' + invNumber(r) + ' (' + usd(amt) + (s(r.client || r.customer) ? ', ' + clip(r.client || r.customer, 40) : '') + ') is on no job, so no job’s money, P&L or portal shows it.', W1, { label: 'Open invoices', act: 'view', view: 'invoices', id: s(r.id) }, s(r.id)));
    if (over > 0.99) out.push(flag('high', 'ar', 'overpaid', 'Invoice ' + invNumber(r) + ': ' + usd(invGot(r)) + ' was received on a ' + usd(amt) + ' invoice — ' + usd(over) + ' too much. Put it on another invoice of the same customer, or give it back.', W1, { label: 'Open the invoice', act: 'invoicePdf', id: s(r.id), pid: pidOf(r) }, s(r.id)));
    var ls = arr(r.lines).concat(arr(r.lines).length ? [] : arr(r.items)), lv = ls.map(function(l){ return l.amt != null ? l.amt : (l.amount != null ? l.amount : l.total); });
    if (amt > 0 && ls.length && lv.every(function(v){ return v != null && v !== '' && isFinite(parseFloat(String(v).replace(/[$,\s]/g, ''))); })) {
      var sm = money(lv.reduce(function(t, v){ return t + num(v); }, 0)), adj = money(num(r.tax) + num(r.salesTax) - num(r.discount) - num(r.retainage) - num(r.depositCredit));
      if (sm > 0 && Math.abs(sm - amt) > 1 && Math.abs(sm + adj - amt) > 1) out.push(flag('med', 'ar', 'lines_sum', 'Invoice ' + invNumber(r) + ' is ' + usd(amt) + ', but its lines add up to ' + usd(sm) + '.', W1, { label: 'Open the invoice', act: 'invoicePdf', id: s(r.id), pid: pidOf(r) }, s(r.id)));
    }
  });
  /* A/R: each open invoice's balance vs its amount less its payments; the aging buckets vs the open total */
  var openTot = 0, buckets = [0, 0, 0, 0];
  D.invs.filter(function(r){ return isCustomerInvoice(r) && !isDeadInv(r); }).forEach(function(r){
    var bal = invBalance(r), amt = invAmount(r), pays = invPayments(r);
    if (bal <= 0) return; openTot = money(openTot + bal);
    var due = ymd(r.dueDate || r.due || r.date), age = due ? Math.floor((Date.parse(today) - Date.parse(due)) / 864e5) : 0;
    buckets[age > 90 ? 3 : age > 60 ? 2 : age > 30 ? 1 : 0] += bal;
    if (pays > 0 && Math.abs(money(amt - pays) - bal) > 1) out.push(flag('med', 'ar', 'balance_off', 'Invoice ' + invNumber(r) + ' shows ' + usd(bal) + ' open, but ' + usd(amt) + ' less ' + usd(pays) + ' received is ' + usd(amt - pays) + '.', W0(r, 'invoice'), { label: 'Open the invoice', act: 'invoicePdf', id: s(r.id), pid: pidOf(r) }, s(r.id)));
  });
  if (Math.abs(money(buckets.reduce(function(t, x){ return t + x; }, 0)) - openTot) > 1) out.push(flag('med', 'ar', 'aging_total', 'The A/R aging buckets do not add up to the open invoices (' + usd(openTot) + ').', { kind: 'ar' }, { label: 'Open invoices', act: 'view', view: 'invoices' }));
  if (opts.arTotal != null && Math.abs(money(opts.arTotal) - openTot) > 1) out.push(flag('high', 'ar', 'aging_total', 'The A/R aging report says ' + usd(opts.arTotal) + ' but the open invoices add up to ' + usd(openTot) + '.', { kind: 'ar' }, { label: 'Open invoices', act: 'view', view: 'invoices' }, 'report'));
  /* costs without a job / without a company */
  D.expenses.forEach(function(x){
    if (pidOf(x) || x.overhead === true || /overhead|office|admin/i.test(s(x.category || x.cat)) && CO_IDS[s(x.companyId)]) return;
    var old = ymd(x.date || x.createdAt), age = old ? (Date.parse(today) - Date.parse(old)) / 864e5 : 99;
    if (!CO_IDS[s(x.companyId)]) out.push(flag('med', 'costs', 'no_job_no_co', 'Expense ' + clip(x.vendor || x.payee || x.desc || 'expense', 40) + ' (' + usd(x.amt != null ? x.amt : x.amount) + (old ? ', ' + old : '') + ') has no job and no company (Construction / Restoration / Environmental).', { kind: 'expense', id: s(x.id) }, { label: 'Open expenses', act: 'view', view: 'expenses', id: s(x.id) }, s(x.id)));
    else if (age > 7) out.push(flag('low', 'costs', 'no_job', 'Expense ' + clip(x.vendor || x.payee || x.desc || 'expense', 40) + ' (' + usd(x.amt != null ? x.amt : x.amount) + ') has no job (' + CO_IDS[s(x.companyId)] + ').', { kind: 'expense', id: s(x.id) }, { label: 'Open expenses', act: 'view', view: 'expenses', id: s(x.id) }, s(x.id)));
  });
  D.invs.filter(function(r){ return isSubBill(r) && !isDeadInv(r) && !pidOf(r); }).forEach(function(r){
    out.push(flag('med', 'costs', 'bill_no_job', 'Sub bill ' + clip(r.sub || r.vendor || 'Sub', 40) + ' ' + (s(r.invNum) ? '#' + clip(r.invNum, 20) + ' ' : '') + '(' + usd(invAmount(r)) + ') is on no job.', { kind: 'bill', id: s(r.id) }, { label: 'Open sub approvals', act: 'view', view: 'approvals', id: s(r.id) }, s(r.id)));
  });
  /* payroll drafts: hours on the pay lines vs the time clock for the same week (patch PAYEXACT: counted by payroll's own rule, overtime hours included) */
  var PX = typeof window !== 'undefined' ? window._gcPayExactCore : require('./payexact-core.js');
  D.payrollRuns.filter(function(r){ return /^(draft|pending)$/.test(low(r.status)) && ymd(r.from) && ymd(r.to); }).forEach(function(run){
    var from = ymd(run.from), to = ymd(run.to);
    arr(run.lines).forEach(function(l){
      var nm = who(l.name || l.employee || l.userName), uid = low(l.userId || l.user);
      var lh = (num(l.hours) + num(l.otHours)) || (num(l.regHours) + num(l.otHours)) || (num(l.reg) + num(l.ot)); if (!(lh > 0) || !nm) return;
      var tc = D.timesheets.filter(function(e){ var d = ymd(e.date); return d >= from && d <= to && (who(e.user || e.name) === nm || (uid && low(e.user) === uid)) && s(e.clockOut); });
      var th = Math.round(tc.reduce(function(t, e){ return t + (PX ? PX.read(Object.assign({}, e, { payroll: true }), '', 0).mins / 60 : hoursOf(e)); }, 0) * 100) / 100;
      if (Math.abs(th - lh) > 0.25) out.push(flag('med', 'payroll', 'payroll_hours', 'Payroll draft ' + from + ' → ' + to + ': ' + clip(l.name || l.employee || 'a person', 40) + ' has ' + (Math.round(lh * 100) / 100) + ' h on the pay line but ' + th + ' h on the time clock.', { kind: 'payroll', id: s(run.id) }, { label: 'Open payroll', act: 'view', view: 'payroll', id: s(run.id) }, nm));
    });
  });
  return out;
}
var SEV = { high: 0, med: 1, low: 2 };
function checkAll(data, opts){
  opts = opts || {}; var D = N(data), flags = [];
  D.projects.forEach(function(p){ try { flags = flags.concat(jobFlags(D, p, opts)); } catch (e) {} });
  try { flags = flags.concat(companyFlags(D, opts)); } catch (e) {}
  var ids = {}; flags = flags.filter(function(f){ if (ids[f.id]) return false; ids[f.id] = 1; return true; }).sort(function(a, b){ return SEV[a.sev] - SEV[b.sev] || (a.where.name || '').localeCompare(b.where.name || ''); });
  var counts = { high: 0, med: 0, low: 0, total: flags.length };
  flags.forEach(function(f){ counts[f.sev]++; });
  return { at: new Date(opts.now || Date.now()).toISOString(), counts: counts, flags: flags, sig: h32(flags.map(function(f){ return f.id; }).join('|')) };
}

return { STAGES: STAGES, CO_IDS: CO_IDS, inv: inv, cost: cost, sub: { key: subKey, who: subWho, is: subIs, left: subLeft, billed: subsBilled, live: subBillLive } /* patch SUBONCE */, jobCostTotal: jobCostTotal, norm: N, folderRows: folderRows, folderCount: folderCount, jobFlags: jobFlags, companyFlags: companyFlags, checkAll: checkAll,
  contractOf: contractOf, contractWith: contractWith, impliedStage: impliedStage, addrKey: addrKey, _u: { usd: usd, ymd: ymd, money: money, h32: h32 } };
});
