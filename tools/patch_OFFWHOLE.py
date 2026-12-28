#!/usr/bin/env python3
"""patch OFFWHOLE (12/28, found by the checker's shuffled days, 8014 close,offline): a smaller payment added after a bigger one was taken off no longer leaves the difference as "Received before this list was kept".
$56 was paid on a bill and taken off; on another computer somebody then paid $47. A copy of the bill whose kept total still said $56 but whose lines were already empty was put together with the $47
line: the $9 between them became a payment line of its own, and "still open" was $9 short, on every screen. OFFPRIOR only looked whether the DIFFERENCE was a payment that was taken off. Now a kept
total that is nothing but payments taken off (with or without lines still there) is an old total. The same in the one place that writes a new payment, and
a bill whose only payment was taken off but whose totals still count it is put right before somebody pays on it (8065 close,offline).
And: the rest of a bill ($548 of $600) paid in the same second in which the other computer took the $52 off: the bill said "Paid" everywhere with $52 still owed (5 of 218 orders; before too).
onesource-core.js, tools/acctstick_tail.js, index.html. Idempotent. usage: python3 tools/patch_OFFWHOLE.py [dir]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CORE = [
 ("function joinPays(win, other){\n", """/* patch OFFWHOLE: a kept total that only counts payments taken off, alone or on top of lines still there: an older total */
function offTotal(was, live, off){
  off = arr(off).filter(function(x){ return payAmt(x) > 0; }).slice(0, 10); if (!off.length) return false; if (offRest(was - sumRows(live), off)) return true;
  return offRest(was, off) || (live.length < 7 && off.length < 7 && was > sumRows(live) + 0.004 && offRest(was, off.concat(live).slice(0, 10)));
}
function joinPays(win, other){
"""),
 ("&& was > sum + 0.004 && !offRest(was - sum, vAll)) rows =", "&& was > sum + 0.004 && !offTotal(was, live, vAll)) rows ="),
 ("  if (was > have + 0.004) rows.unshift(", "  if (was > have + 0.004 && !offTotal(was, payRows(r), r.voidedPayments)) rows.unshift("),
 ("  join: joinInv, offRest: offRest,", "  join: joinInv, offRest: offRest, offTotal: offTotal, settle: settle,")]
PAGE = [("I.offRest && I.offRest(ap - t, arr(r.voidedPayments))", "I.offTotal && I.offTotal(ap, L, arr(r.voidedPayments))"),
 ("function paySums(r){\n  var I = IV(); if (!I || !I.rows || I.paid(r)", """/* patch OFFWHOLE: "paid" said by the save of a payment on a page that still counted another one, and that other one was taken off in the same seconds: part paid. A bill a person marked paid (its own, later time) is never touched */
function paidOff(r, M){
  var I = IV(), st = M && M.status, off = arr(r.voidedPayments), t = 0; if (!st || !off.length || !I.offTotal || I.isDead(r) || low(st.v) !== 'paid') return r;
  var L = I.rows(r), A = I.amount(r); if (!L.length || !(A > 0) || !(st.pf || L.some(function(x){ return s(x.at) && s(x.at) === s(st.at); }))) return r;
  for (var i = 0; i < L.length; i++) { var a = Number(L[i].amount != null && L[i].amount !== '' ? L[i].amount : L[i].amt) || 0; if (!(a > 0)) return r; t += a; } t = Math.round(t * 100) / 100;
  if (!(t < A - 0.005) || !I.offTotal(A, L, off)) return r;
  return Object.assign({}, r, { amountPaid: t, partialPaid: t, openBalance: Math.round((A - t) * 100) / 100, status: 'partial', paid: false, paidDate: '' });
}
/* patch OFFWHOLE: the only payments on it were taken off and the totals still count them: nothing was received */
function noneLeft(r){
  var I = IV(), off = arr(r.voidedPayments), ap = Number(r.amountPaid) || 0, ob = Number(r.openBalance) || 0, A = I.amount(r); if (!off.length || !I.settle || !I.offTotal || I.isDead(r) || !(A > 0) || r.openBalance == null || r.openBalance === '') return r;
  return ap > 0.004 && Math.abs(ap + ob - A) < 0.005 && I.offTotal(ap, [], off) ? Object.assign({}, r, I.settle(r, arr(r.payments), '')) : r;
}
function paySums(r, M){
  var I = IV(); if (I && I.rows && I.paid(r)) return paidOff(r, M); if (I && I.rows && !I.rows(r).length) return noneLeft(r); if (!I || !I.rows"""),
 ("E = M && M.payments, sm = paySums(y);", "E = M && M.payments, sm = paySums(y, M);"),
 ("if (M) ['amountPaid', 'partialPaid', 'openBalance', 'status'].forEach(", "if (M) ['amountPaid', 'partialPaid', 'openBalance', 'status', 'paid', 'paidDate'].forEach(")]
for name, pairs in (('onesource-core.js', CORE), ('tools/acctstick_tail.js', PAGE), ('index.html', PAGE)):
    P = os.path.join(R, name); t = open(P, encoding='utf-8', newline='').read()
    if 'offTotal' in t: print(name + ': already patched'); continue
    for a, b in pairs:
        if t.count(a) != 1: print('patch_OFFWHOLE: %s has a place %d times: %s' % (name, t.count(a), a[:90])); sys.exit(1)
        t = t.replace(a, b)
    open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print(name + ': patched OFFWHOLE')
