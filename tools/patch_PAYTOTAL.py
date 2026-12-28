#!/usr/bin/env python3
"""patch PAYTOTAL (12/28): a payment on a bill is counted once, and one that was taken off stays off, when two people work on the same bill.
1) Undo in Payment details (and in Lump-sum payments) put every payment field back except partialPaid. The taken-off $400 stayed there as a bare total: the bill said "got $400" with no payment on
   it, and the next payment was recorded on top of it ("paid before"). The field goes back with the others now. A bill an older page left like that is read right (onesource-core.js undone(): only
   when the bill's own history and the taken-off payment prove it).
2) A program that read the list a moment earlier wrote it a few milliseconds after a person's payment: the whole older bill replaced the new one on the disk, and the line in the payment history
   was gone. The two copies are joined now (every payment and history line of both stays).
3) A payment's total reached the other computer before its row did; the next payment there made a "paid before" row of it and the same money stood on the bill twice. The payment rows are told in
   the same moment as the totals, and a "paid before" row that is the same check (or the same way of paying, amount and an earlier recorded payment) as a real row gives way to it.
onesource-core.js, tools/paydetail_tail.js, tools/supstmt_tail.js, tools/acctstick_tail.js and the page. Idempotent. usage: python3 tools/patch_PAYTOTAL.py [dir]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def go(name, pairs):
    P = os.path.join(R, name); t = open(P, encoding='utf-8', newline='').read()
    if 'patch PAYTOTAL' in t: print(name + ': already patched'); return
    for q in pairs:
        a, b = q[0], q[1]
        if t.count(a) != (q[2] if len(q) > 2 else 1): print('patch_PAYTOTAL: %s has a place %d times: %s' % (name, t.count(a), a[:90])); sys.exit(1)
        t = t.replace(a, b)
    open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print(name + ': patched PAYTOTAL')

CORE = [
 ("  var p = Math.max(typeof r.paid === 'number' ? r.paid : 0, num(r.amountPaid), num(r.paidAmount), num(r.partialPaid), num(r.paidAmt), num(r.received));\n",
  "  if (undone(r)) return 0;   /* patch PAYTOTAL */\n  var p = Math.max(typeof r.paid === 'number' ? r.paid : 0, num(r.amountPaid), num(r.paidAmount), num(r.partialPaid), num(r.paidAmt), num(r.received));\n"),
 ("var PAYF = ['status', 'paid', 'paidDate', 'openBalance', 'amountPaid', 'checkNo', 'payMethod', 'payInfo'];\n", "var PAYF = ['status', 'paid', 'paidDate', 'openBalance', 'amountPaid', 'partialPaid', 'checkNo', 'payMethod', 'payInfo'];   /* partialPaid: patch PAYTOTAL */\n"),
 ("k === 'paid' ? false : k === 'openBalance' || k === 'amountPaid' ? null : ''; });\n  }\n  var at = stampAfter(stampOf(win), stampOf(other)); if (at) o.updatedAt = at; return o;",
  "k === 'paid' ? false : k === 'partialPaid' ? 0 : k === 'openBalance' || k === 'amountPaid' ? null : ''; });\n  }\n  var at = stampAfter(stampOf(win), stampOf(other)); if (at) o.updatedAt = at; return o;"),
 ("/* patch PAYLOST: the payment the bill's own history ends with, when it is not on the bill any more (null = nothing is missing).", """/* patch PAYTOTAL: the last thing that happened to the money of this bill is an undo back to "nothing paid", and the total still on it is the very payment that was taken off (an older page's undo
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
/* patch PAYLOST: the payment the bill's own history ends with, when it is not on the bill any more (null = nothing is missing)."""),
 ("  out = out.filter(function(e){ return !isOff(m[e.k], e.x); });\n", "  out = out.filter(function(e){ return !isOff(m[e.k], e.x); });\n  var allX = out.map(function(e){ return e.x; }); out = out.filter(function(e){ return !priorTwin(e.x, e.k, allX); });   /* patch PAYTOTAL */\n"),
 ("    var sum = sumRows(out.filter(function(f){ return there[f.k] && !here[f.k] && !payDead(f.x); }).map(function(f){ return f.x; })); return Math.abs(sum - payAmt(e.x)) > 0.004; });\n",
  "    var of = out.filter(function(f){ return there[f.k] && !here[f.k] && !payDead(f.x); }).map(function(f){ return f.x; }), no = checkNoOf(e.x); if (no && of.some(checkNoOf) && !of.some(function(x){ return checkNoOf(x) === no; })) return true;   /* patch PAYTOTAL: another check = other money */\n    return Math.abs(sumRows(of) - payAmt(e.x)) > 0.004; });\n"),
 ("  lostPay: lostPay,   /* patch PAYLOST */\n", "  lostPay: lostPay,   /* patch PAYLOST */\n  undone: undone, priorTwin: priorTwin,   /* patch PAYTOTAL */\n")]
go('onesource-core.js', CORE)

DET = [
 ("  if (isPaid(r)) return amtOf(r);\n  if (num(r.amountPaid) > 0) return r2(r.amountPaid);\n  if (num(r.partialPaid) > 0) return r2(r.partialPaid);   /* patch MONEYFLOW */\n",
  "  if (isPaid(r)) return amtOf(r);\n  if (W.GCOneSrc && W.GCOneSrc.inv && W.GCOneSrc.inv.undone && W.GCOneSrc.inv.undone(r)) return 0;   /* patch PAYTOTAL */\n  if (num(r.amountPaid) > 0) return r2(r.amountPaid);\n  if (num(r.partialPaid) > 0) return r2(r.partialPaid);   /* patch MONEYFLOW */\n"),
 ("var FIELDS = ['status', 'paid', 'paidDate', 'openBalance', 'amountPaid', 'checkNo', 'payMethod', 'payInfo', 'payments'];", "var FIELDS = ['status', 'paid', 'paidDate', 'openBalance', 'amountPaid', 'partialPaid', 'checkNo', 'payMethod', 'payInfo', 'payments'];   /* partialPaid: patch PAYTOTAL */"),
 ("    if (typeof W._gcDecide === 'function') W._gcDecide('invs', r.id, f, { src: 'person', by: myName(), what: what,", """    /* patch PAYTOTAL: the payment rows in the same moment as the totals, or the total reaches another computer first and is counted twice there */
    if (typeof W._gcPayNote === 'function') { var had = {}, off = {}; arr(r.payments).forEach(function(x){ if (x.id) had[x.id] = JSON.stringify(x); }); arr(r.voidedPayments).forEach(function(x){ if (x.id) off[x.id] = 1; });
      arr(y.payments).forEach(function(x){ if (x.id && had[x.id] !== JSON.stringify(x)) W._gcPayNote(r.id, x, false, y.updatedAt); }); arr(y.voidedPayments).forEach(function(x){ if (x.id && !off[x.id]) W._gcPayNote(r.id, x, true, y.updatedAt); }); }
    if (typeof W._gcDecide === 'function') W._gcDecide('invs', r.id, f, { src: 'person', by: myName(), what: what,"""),
 ("function unsnap(y, p){\n  FIELDS.forEach(function(k){ if (p[k] === null || p[k] === undefined) {", """function unsnap(y, p){
  /* patch PAYTOTAL: an entry written before partialPaid was kept: what was paid before that payment, as far as the bill says it */
  if (!('partialPaid' in p)) { var pr = arr(p.payments), pw = arr(y.payments).filter(function(x){ return /^PRIOR[-_]/.test(s(x.id)); }), op = p.openBalance != null && p.openBalance !== '' ? r2(amtOf(y) - num(p.openBalance)) : 0, part = /partial/.test(low(p.status));
    p = Object.assign({}, p, { partialPaid: p.paid === true || low(p.status) === 'paid' ? 0 : pr.length ? r2(pr.reduce(function(a, x){ return a + payAmt(x); }, 0)) : num(p.amountPaid) > 0 ? r2(p.amountPaid) : part && op > 0 ? op : pw.length ? payAmt(pw[0]) : part ? num(y.partialPaid) : 0 }); }
  FIELDS.forEach(function(k){ if (p[k] === null || p[k] === undefined) {"""),
 ("(k === 'openBalance' || k === 'amountPaid' ? null : '')", "(k === 'partialPaid' ? 0 : k === 'openBalance' || k === 'amountPaid' ? null : '')"),
 ("  if (full) { y.status = 'paid'; y.paid = true; y.paidDate = date; y.openBalance = 0; y.amountPaid = A; }\n  else { y.status = 'partial'; y.paid = false; y.paidDate = ''; y.openBalance = r2(A - newPaid); y.amountPaid = newPaid; }\n",
  "  if (full) { y.status = 'paid'; y.paid = true; y.paidDate = date; y.openBalance = 0; y.amountPaid = A; y.partialPaid = 0; }\n  else { y.status = 'partial'; y.paid = false; y.paidDate = ''; y.openBalance = r2(A - newPaid); y.amountPaid = newPaid; y.partialPaid = newPaid; }   /* partialPaid: patch PAYTOTAL */\n"),
]
OWE = ("  if (num(r.amountPaid) > 0) return r2(r.amountPaid);\n  if (num(r.partialPaid) > 0) return r2(r.partialPaid);   /* patch MONEYFLOW: the payment ledger / an online payment */\n",
  "  if (W.GCOneSrc && W.GCOneSrc.inv && W.GCOneSrc.inv.undone && W.GCOneSrc.inv.undone(r)) return 0;   /* patch PAYTOTAL */\n  if (num(r.amountPaid) > 0) return r2(r.amountPaid);\n  if (num(r.partialPaid) > 0) return r2(r.partialPaid);   /* patch MONEYFLOW: the payment ledger / an online payment */\n")
STM = [
 ("amountPaid: r.amountPaid === undefined ? null : r.amountPaid, checkNo:", "amountPaid: r.amountPaid === undefined ? null : r.amountPaid, partialPaid: r.partialPaid === undefined ? null : r.partialPaid, checkNo:"),
 ("function unsnap(y, p){ ['status',", "function unsnap(y, p){ if ('partialPaid' in p) y.partialPaid = num(p.partialPaid); else if (y.partialPaid !== undefined) { var pw = arr(y.payments).filter(function(x){ return /^PRIOR[-_]/.test(s(x.id)); }); y.partialPaid = low(p.status) === 'paid' || p.paid === true ? 0 : num(p.amountPaid) > 0 ? r2(p.amountPaid) : pw.length ? payAmt(pw[0]) : /partial/.test(low(p.status)) ? num(y.partialPaid) : 0; }   /* patch PAYTOTAL */ ['status',"),
 ("y.paidDate = date; y.openBalance = 0; y.amountPaid = amtOf(r); if (method", "y.paidDate = date; y.openBalance = 0; y.amountPaid = amtOf(r); y.partialPaid = 0; if (method"),
 ("else { y.status = 'partial'; y.openBalance = x.after; y.amountPaid = r2(amtOf(r) - x.after); }", "else { y.status = 'partial'; y.openBalance = x.after; y.amountPaid = y.partialPaid = r2(amtOf(r) - x.after); }"),
 ("if (pd >= A - 0.004) { y.status = 'paid'; y.paid = true; y.openBalance = 0; y.amountPaid = A; }", "y.partialPaid = pd >= A - 0.004 ? 0 : pd; if (pd >= A - 0.004) { y.status = 'paid'; y.paid = true; y.openBalance = 0; y.amountPaid = A; }")]
STICK = [
 ("W._gcPayNote = function(id, row, off){", "W._gcPayNote = function(id, row, off, at){"),
 ("if (payPut(id, k, row, !!off, nowIso(), me())) { STATS.recorded++; dirty(); }", "if (payPut(id, k, row, !!off, s(at) > nowIso() ? s(at) : nowIso(), me())) { STATS.recorded++; dirty(); }"),
 ("  if (n) F = payFacts(id, r);\n  var y = F ? I.join(r, F) : r,", "  if (n) F = payFacts(id, r);\n  var y = F ? I.join(r, F) : r;\n  /* patch PAYTOTAL: a \"paid before\" row that is one of the real payments is taken off for every page, also an older one */\n  if (F && I.priorTwin) F.payments.forEach(function(x){ if (I.priorTwin(x, s(x.id), arr(y.payments))) { var pz = nowIso(); if (payPut(id, s(x.id), Object.assign({}, x, { status: 'void', voidWhy: 'The same payment as the one with its own line', voidedAt: pz }), true, pz, 'someone')) n++; } });\n  var"),]
NEW = [("      if(N[id] && at && at<N[id].at){ out=out||list.slice(); out[i]=N[id].r; }\n",
 "      if(N[id] && at && at<N[id].at){ out=out||list.slice(); var _pj=key==='invs'&&window.GCOneSrc&&window.GCOneSrc.inv; out[i]=_pj&&_pj.join?_pj.join(N[id].r, r):N[id].r;   /* patch PAYTOTAL: every payment and history line of both */\n        if(out[i]!==N[id].r) N[id]={at:Date.parse(out[i].updatedAt)||N[id].at, r:out[i]}; }\n")]
go('tools/paydetail_tail.js', DET); go('tools/supstmt_tail.js', [OWE]); go('tools/acctstick_tail.js', STICK); go('index.html', DET + [OWE + (2,)] + STM + STICK + NEW)
