#!/usr/bin/env python3
"""patch CHKSEEN (code check 12/25, money 3): the bank statement import knows a check that clears weeks after it was written.
  python3 tools/patch_CHKSEEN.py [index.html]

The duplicate check asked for dates within 3 days before it looked at the check number, and only at expenses: a sub's check written
12/22 that cleared 1/4 was ticked and added as a second cost. Now, for a line with a check number: the same number and the same money
(within a dollar), up to 180 days apart, on an expense, on a sub / supplier bill or on a bill's payments = already in the CRM; one
check that paid several bills is added up. A check with no number to go by, but the money of a sub / supplier bill, starts unticked
with "looks like" that bill. The block's source is tools/stmtpdf_tail.js: run this patch on it too (same anchors):
  python3 tools/patch_CHKSEEN.py tools/stmtpdf_tail.js
Idempotent: a re-run prints "already patched". Every anchor must be there the expected number of times.
"""
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
MARK = '/* patch CHKSEEN'
EDITS = [   # (what, times, old, new)
 ('the check rule', 1,
r"""function findDup(r, mode, acct){
  var L = expList(), c = cents(r.amount), key = stmtKey(acct.key, r);
""",
r"""/* patch CHKSEEN: a check is the same check by its number and its money, however long it took to clear (180 days) */
function ckNo(x){ var m = /^(?:check|chk|ck)?\s*(?:no\.?|number)?\s*#?\s*0*(\d{2,10})$/i.exec(s(x.checkNo || x.checkNum || x.checkNumber || x.ref || x.reference)); return m ? m[1] : ''; }
function bills(){ var I = W.GCOneSrc && W.GCOneSrc.inv; return I ? arr(crm().invoices || crm().invs).filter(function(b){ return I.isSubBill(b) && !I.isDead(b); }) : []; }
function sameCheck(r, acct){
  var no = r.dir !== 'in' && ckNo({ checkNo: r.checkNo }), c = cents(r.amount); if (!no) return null;
  var near = function(a){ return Math.abs(cents(a) - c) < 100; }, by = {}, hit = null;
  function on(kind, rec, amt, day){ if (hit || dayDiff(day, r.date) > 180) return; if (near(amt)) { hit = rec; return; } by[kind] = (by[kind] || 0) + cents(amt); if (near(by[kind] / 100)) hit = rec; }
  expList().forEach(function(e){ if (ckNo(e) === no && !(e.bankAcct && acct.key && low(e.bankAcct) !== low(acct.key))) on('cost', e, e.amt != null && e.amt !== '' ? e.amt : e.amount, e.paidDate || e.date); });
  bills().forEach(function(b){
    var I = W.GCOneSrc.inv, p = I.rows(b).filter(function(x){ return ckNo(x) === no; });
    if (p.length) p.forEach(function(x){ on('bill', b, x.amount != null && x.amount !== '' ? x.amount : x.amt, x.date || b.paidDate); });
    else if (ckNo({ checkNo: b.checkNo || b.checkNum || b.checkNumber }) === no) on('bill', b, I.got(b) || I.amount(b), b.paidDate || b.date);
  });
  return hit;
}
function looksLike(r, mode){
  if (mode === 'card' || r.kind !== 'check') return '';
  var no = ckNo({ checkNo: r.checkNo }), I = W.GCOneSrc && W.GCOneSrc.inv, c = cents(r.amount);
  var b = bills().filter(function(x){
    var nos = [x].concat(I.rows(x)).map(function(y){ return ckNo({ checkNo: y.checkNo || y.checkNum || y.checkNumber }); }).filter(Boolean);
    if (nos.length && (!no || nos.indexOf(no) < 0)) return false;   /* paid with another check */
    return dayDiff(x.paidDate || x.date, r.date) <= 180 && (cents(I.amount(x)) === c || (I.balance(x) > 0 && cents(I.balance(x)) === c));
  })[0];
  return b ? 'looks like bill ' + I.number(b) + ' — ' + (s(b.sub || b.vendor) || 'a sub') + (I.balance(b) > 0 ? ' (open: record the check on the bill)' : ' (paid)') : '';
}
function findDup(r, mode, acct){
  var L = expList(), c = cents(r.amount), key = stmtKey(acct.key, r), ck = mode === 'card' ? null : sameCheck(r, acct);
  if (ck) return ck;
"""),
 ('starts unticked', 1,
r"""on: importable(r, mode) && !r.dup, vendor""",
r"""on: importable(r, mode) && !r.dup && !(r.like = r.dup ? '' : looksLike(r, mode)), vendor"""),
 ('another account', 1,
r"""r.on = importable(r, mode) && !v; } });""",
r"""r.on = importable(r, mode) && !v && !r.like; } });"""),
 ('all', 1,
r"""if (importable(r, mode) && !r.dup) r.on = t.checked;""",
r"""if (importable(r, mode) && !r.dup && !r.like) r.on = t.checked;"""),
 ('said', 1,
r"""already in the CRM — not added again</div>' : '') + '</td>' +""",
r"""already in the CRM — not added again</div>' : r.like ? '<div data-c="like" style="color:#b45309;font-weight:700">' + esc(r.like) + ' — tick it only if it is another cost</div>' : '') + '</td>' +"""),
]
src = open(path, encoding='utf-8', newline='').read()
if MARK in src:
    print('already patched'); sys.exit(0)
for name, want, old, new in EDITS:
    n = src.count(old)
    if n != want: sys.exit('CHKSEEN: "%s" found %d times, expected %d — nothing written' % (name, n, want))
for name, want, old, new in EDITS: src = src.replace(old, new)
open(path, 'w', encoding='utf-8', newline='').write(src)
print('patched: CHKSEEN')
