#!/usr/bin/env python3
# patch_ACCTWALK.py — small faults found by walking through a normal office day in accounting (12/27):
#   1) Supplier bill: the due date was filled from the first digit typed into the bill date and then never changed again
#      (12/15 typed → due 30 days after 12/1). It follows the bill date and the terms until somebody types a due date.
#   3) Record a customer payment: a bill from a supplier (type "supplier", made in Supplier bills) stood in the list of the
#      customer's invoices, and "Apply oldest first" could put his money on it. Only money the customer owes is listed.
#   4) The PM's morning list said "Draw #… overdue" for a supplier's bill (word for word in netlify/functions/_lib/autoideas.js).
#   5) A click on a customer in Customers opens his page, and that page had no statement button (only an older profile and a job's
#      tools had it). It has one now, for the office and admins only.
#   2) Invoices: the page said sub invoices are due "by the 25th of each month"; the rule in the CRM is every Wednesday.
# index.html only, idempotent. Test: tools/tests/test_OFFICEWALK.mjs
import os, sys
P = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'index.html')
t = open(P, encoding='utf-8', newline='').read()
def sub(a, b):
    global t
    n = t.count(a)
    if n != 1: print('ACCTWALK: place found %d times: %s' % (n, a[:90])); sys.exit(1)
    t = t.replace(a, b)
def one():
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
def two():
    sub("""      if(String(i.type||'client').toLowerCase()==='sub') return false;    // money we owe
""", """      if(/^(sub|supplier|vendor|bill|mpo)$/i.test(String(i.type||'client').trim())) return false;    // money we owe   (patch ACCTWALK (2): a supplier's bill too)
""")
def three():
    sub('    if (!isClientInv(i) || isDraft(i)) return;\n    var pid = pidOf(i); if (!mineId[pid]) return;',
        "    if (!isClientInv(i) || isDraft(i) || /^(supplier|vendor|bill|mpo)$/.test(low(i.type))) return;   /* patch ACCTWALK (3): a supplier's bill is not a draw */\n    var pid = pidOf(i); if (!mineId[pid]) return;")
def four():
    sub("W._gcStatement = { open: openStatement, print: printPage, pdf: savePdf };", "W._gcStatement = { open: openStatement, print: printPage, pdf: savePdf, can: canStatement };   /* patch ACCTWALK (4) */")
    sub("""    (!c._pseudo && W._gcEditCustomer ? '<button class="gcd1-btn" data-a="edit">✏️ Edit</button>' : '') + '</div>';
""", """    (W._gcStatement && W._gcStatement.can && W._gcStatement.can() ? '<button type="button" class="gcd1-btn" data-acctstmt="' + esc(name) + '" data-acctstmt-cid="' + esc(c._pseudo ? '' : c.id) + '">🧾 Statement</button>' : '') +   /* patch ACCTWALK (4): the office's statement, on the customer page the list opens */
    (!c._pseudo && W._gcEditCustomer ? '<button class="gcd1-btn" data-a="edit">✏️ Edit</button>' : '') + '</div>';
""")
did = []
if 'patch ACCTWALK:' not in t: one(); did.append('supplier bill due date, every Wednesday')
if 'patch ACCTWALK (2)' not in t: two(); did.append('customer payment list')
if 'patch ACCTWALK (3)' not in t: three(); did.append('PM morning list')
if 'patch ACCTWALK (4)' not in t: four(); did.append('statement button on the customer page')
B = os.path.join(os.path.dirname(P), 'tools', 'patch_ACCTFIX2.block.js'); b = open(B, encoding='utf-8', newline='').read()   # the word-for-word copy
a = "print: printPage, pdf: savePdf };"
if 'patch ACCTWALK (4)' not in b:
    if b.count(a) != 1: print('ACCTWALK: the copy has the place %d times' % b.count(a)); sys.exit(1)
    open(B, 'w', encoding='utf-8', newline='').write(b.replace(a, "print: printPage, pdf: savePdf, can: canStatement };   /* patch ACCTWALK (4) */")); did.append('the copy')
if not did: print('ACCTWALK: already patched'); sys.exit(0)
open(P, 'w', encoding='utf-8', newline='').write(t)
print('ACCTWALK: patched — ' + ', '.join(did))
