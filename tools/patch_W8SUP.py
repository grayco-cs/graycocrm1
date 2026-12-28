#!/usr/bin/env python3
"""W8SUP: Accounting > Next 8 weeks left the bills typed in as a supplier bill out without a word (Cash forecast next to it counts them), so the coming weeks
looked better than they are. The table and its totals stay what they were; under it stands now how much is not in it and where it is. Idempotent."""
import sys, os
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
if os.path.isdir(p): p = os.path.join(p, 'index.html')
t = open(p, encoding='utf-8', newline='').read()
if 'patch W8SUP' in t: print(p + ' already patched'); sys.exit(0)
def rep(a, b):
    global t
    assert t.count(a) == 1, (t.count(a), a[:70])
    t = t.replace(a, b)
rep("""function drawW8(m){
  var w8=m.w8;
""", """function drawW8(m){
  var w8=m.w8;
  /* patch W8SUP: supplier bills not paid yet are not in this table; say how much */
  var supW=((crm().invoices)||[]).filter(function(x){ return x && /^supplier$/i.test(String(x.type||'')) && !x.deleted && !/^(paid|void|voided|cancel+ed|denied|rejected|draft|deleted|merged)$/i.test(String(x.status||'').trim()); }).reduce(function(a,x){
    var P=window._gcPartPaid?window._gcPartPaid(x):null, v=P?P.left:parseFloat(x.amt!=null?x.amt:x.amount); return a+(v>0?v:0); }, 0);
""")
rep("""], w8.weeks, null, function(w){ return w.running<0?'neg':''; })
    +'<div class="gck-note">In: open""", """], w8.weeks, null, function(w){ return w.running<0?'neg':''; })
    +(supW>0.004?'<div class="gck-note" id="gck-w8-sup"><b>Not in this table: '+money(supW)+' of supplier bills not paid yet.</b> They are under Money out, and Cash forecast counts them.</div>':'')
    +'<div class="gck-note">In: open""")
open(p, 'w', encoding='utf-8', newline='').write(t); print(p + ' patched')
