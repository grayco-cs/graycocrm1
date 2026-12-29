#!/usr/bin/env python3
"""JCFRESH: the Job costing box at the bottom of Accounting was only drawn again when the NUMBER of jobs, bills or expenses changed, and its amounts
were kept 20 seconds. A bill paid, approved or moved to another job, a corrected amount, or another company picked within those 20 seconds: the box
went on showing the old amounts (or the other company's one job) as long as the page stayed open. It now looks at the rows themselves. Idempotent."""
import sys, os
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
if os.path.isdir(p): p = os.path.join(p, 'index.html')
t = open(p, encoding='utf-8', newline='').read()
if 'patch JCFRESH' in t: print(p + ' already patched'); sys.exit(0)
def rep(a, b):
    global t
    assert t.count(a) == 1, (t.count(a), a[:60])
    t = t.replace(a, b)
rep("""var lastSig = '';
function mount(){
  if (D.hidden || D.documentElement.classList.contains('_fieldmode')) return;
""", """var lastSig = '';
/* patch JCFRESH: a mark of the money rows, so a changed amount, job or status draws the box again */
function jcMark(){
  var c = crm(), n = 0, m = '';
  [c.invoices || c.invs, c.expenses, c.changeOrders, c.projects].forEach(function(l, k){ arr(l).forEach(function(r){ if (!r) return;
    var h = 0, t = s(r.pid) + '/' + s(r.status) + '/' + s(r.category) + '/' + (r.deleted ? 1 : 0), u = s(r.updatedAt); for (var i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) % 1000003;
    n = (n * 7 + h + Math.round((num(r.amt != null && r.amt !== '' ? r.amt : r.amount) + num(r.contract) + num(r.pct)) * 100) + k) % 9007199254; if (u > m) m = u; }); });
  return n + '/' + m;
}
function mount(){
  if (D.hidden || D.documentElement.classList.contains('_fieldmode')) return;
""")
rep("""(W._gcCo && W._gcCo.filter ? W._gcCo.filter() : '');   /* patch QAC: + the picked company */
""", """(W._gcCo && W._gcCo.filter ? W._gcCo.filter() : '') + (v === 'taxcenter' ? '|' + jcMark() : '');   /* patch QAC: + the picked company */
""")
rep("""  if (box && sig === lastSig) return;
  lastSig = sig; css();
  var html = ''; try { html = CARDS[v](); }""", """  if (box && sig === lastSig) return;
  if (v === 'taxcenter' && sig !== lastSig) JC.at = 0;   /* patch JCFRESH: not the amounts of 20 seconds ago */
  lastSig = sig; css();
  var html = ''; try { html = CARDS[v](); }""")
open(p, 'w', encoding='utf-8', newline='').write(t); print(p + ' patched')
