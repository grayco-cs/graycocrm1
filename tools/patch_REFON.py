#!/usr/bin/env python3
"""Idempotent patch REFON (12/25): a referral credit / gift code that pays part of an invoice makes it "partial", as Payment details does; the Invoices page said "SENT" for the
whole amount. And the word on an Invoices row counts what is recorded on the invoice itself: every part-paid invoice read "sent" or "overdue" there. (The credit going on by itself: _lib/automations.js + tools/patch_AUTOREGSYNC.py.) Usage: python3 tools/patch_REFON.py [index.html]"""
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'; t = open(p, encoding='utf-8', newline='').read()
t0 = t
def once(mark, a, b):
    global t
    if mark in t: return
    assert t.count(a) == 1, (t.count(a), a[:80]); t = t.replace(a, b)
once('/* patch REFON: part paid */', "status: full ? 'paid' : (r.status || 'outstanding'), paidDate: full ? (r.paidDate || today())",
     "status: full ? 'paid' : tot > 0.004 && !/^(draft|void|cancel|partial)/i.test(s(r.status)) ? 'partial' : (r.status || 'outstanding') /* patch REFON: part paid */, paidDate: full ? (r.paidDate || today())")
once('/* patch REFON: the row */', """    var amt=parseFloat(inv.amt)||0;if(amt<0&&inv.type==="client")return "paid";
""", """    var amt=parseFloat(inv.amt)||0;if(amt<0&&inv.type==="client")return "paid";
    /* patch REFON: the row */ /* what came in on the invoice itself (the same rule as Payment details); late is still said next to the due date */
    if(inv.type==="client"&&!/^(void|voided|cancelled|canceled|deleted)$/i.test(String(inv.status||""))){
      var O1=window.GCOneSrc&&window.GCOneSrc.inv, had=O1&&O1.got?O1.got(inv):(inv.payments||[]).reduce(function(s,x){return s+(x&&!/void|pending|failed/i.test(String(x.status||""))&&!x.voided&&!x.deleted?parseFloat(x.amount)||0:0);},0);
      had=parseFloat(had)||0; if(had>0.004&&had<amt-0.004) return "partial";
    }
""")
if t == t0: print('already patched'); sys.exit(0)
open(p, 'w', encoding='utf-8', newline='').write(t); print('patched')
