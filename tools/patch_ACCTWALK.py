#!/usr/bin/env python3
# patch_ACCTWALK.py — small faults found by walking through a normal office day in accounting (12/27):
#   1) Supplier bill: the due date was filled from the first digit typed into the bill date and then never changed again
#      (12/15 typed → due 30 days after 12/1). It follows the bill date and the terms until somebody types a due date.
#   2) Invoices: the page said sub invoices are due "by the 25th of each month"; the rule in the CRM is every Wednesday.
# index.html only, idempotent. Test: tools/tests/test_OFFICEWALK.mjs
import os, sys
P = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'index.html')
t = open(P, encoding='utf-8', newline='').read()
if 'patch ACCTWALK' in t: print('ACCTWALK: already patched'); sys.exit(0)
def sub(a, b):
    global t
    n = t.count(a)
    if n != 1: print('ACCTWALK: place found %d times: %s' % (n, a[:90])); sys.exit(1)
    t = t.replace(a, b)
sub("""  function autoDue(){
    var bd=g('_sb_bdate'); if(!bd) return;
    if(g('_sb_ddate')) return;
    var m=String(g('_sb_terms')||'').match(/(\\d+)/);
    document.getElementById('_sb_ddate').value=plusDays(bd, m?parseInt(m[1],10):30);
  }
""", """  var _autoD='';   /* patch ACCTWALK: the due date this form filled in itself; a typed one is never changed */
  function autoDue(){
    var bd=g('_sb_bdate'); if(!bd) return;
    var had=g('_sb_ddate'); if(had && had!==_autoD) return;
    var m=String(g('_sb_terms')||'').match(/(\\d+)/);
    _autoD=document.getElementById('_sb_ddate').value=plusDays(bd, m?parseInt(m[1],10):30);
    hint();
  }
""")
sub('PO# required · Sub invoices due by the 25th of each month · Pay on Friday', 'PO# required · Sub invoices due every Wednesday · Pay on Friday')
sub('⚠️ LATE — This invoice was received after the 25th deadline', '⚠️ LATE — received after Wednesday, it goes with the next pay day')
sub('PO# auto-fills from project, due by the 25th of each month, pay Friday', 'PO# auto-fills from project, due every Wednesday, pay Friday')
open(P, 'w', encoding='utf-8', newline='').write(t)
print('ACCTWALK: patched')
