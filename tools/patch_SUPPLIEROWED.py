#!/usr/bin/env python3
# patch_SUPPLIEROWED.py — NEEDS OWNER YES: these change totals the owners see (12/27, found by tools/tests/test_OFFICEWALK.mjs).
#   1) Accounting → Money out (and Next 8 weeks, cash forecast lines "out"): bills entered in "Supplier bills" were left out; Everyone we
#      owe has them. They are listed on their due date.
#   2) A supplier's bill counted as an invoice to the CUSTOMER: in the owner's cash forecast (coming in / past due / billed) and in the
#      phone job page's "Billed".
#   4) A sub's bill that was stamped "Net 30" by itself while the Subs list was still loading (see patch TERMWAIT) goes back to the sub's own
#      terms (paid Friday). Terms a person set stay. The total owed is the same; the bill moves to an earlier pay date.
#   3) Customer page → Lifetime value: a part payment counted as $0 collected, so the open balance was too high. The CRM's one payment
#      rule (/onesource-core.js) is used.
# index.html, netlify/functions/_lib/autoideas.js, tools/pmfield2_tail.js. Idempotent.
import os, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MARK = 'patch SUPPLIEROWED'
def go(name, pairs):
    P = os.path.join(R, name); t = open(P, encoding='utf-8', newline='').read()
    if MARK in t: print(name + ': already patched'); return
    for a, b in pairs:
        if t.count(a) != 1: print('SUPPLIEROWED: %s has a place %d times: %s' % (name, t.count(a), a[:90])); sys.exit(1)
        t = t.replace(a, b)
    open(P, 'w', encoding='utf-8', newline='').write(t); print(name + ': patched SUPPLIEROWED')
OUT = [
 ("    if(!iv || low(iv.type)!=='sub') return;\n    var st=low(iv.status);\n    if(st==='paid'||st==='void'||st==='denied'", "    if(!iv || (low(iv.type)!=='sub' && low(iv.type)!=='supplier')) return;   /* patch SUPPLIEROWED: the supplier bills too, on their due date */\n    var sp=low(iv.type)==='supplier';\n    var st=low(iv.status);\n    if(st==='paid'||st==='void'||st==='denied'"),
 ("    var held=''; try{ if(window._gcInvoiceApproved && !window._gcInvoiceApproved(iv)) held='waiting on approval'; }catch(e){}\n    if(!held && pp.retOnly)", "    var held=''; try{ if(!sp && window._gcInvoiceApproved && !window._gcInvoiceApproved(iv)) held='waiting on approval'; }catch(e){}\n    if(!held && pp.retOnly)"),
 ("job:p?(p.name||''):'(no job)', who:iv.sub||'(sub not set)', num:iv.invNum||'',\n      recv:day(iv.recvDate||iv.date), pay:subPayDate(iv),", "job:p?(p.name||''):'(no job)', supplier:sp, who:sp?(iv.supplier||iv.vendor||iv.sub||'(supplier not set)'):(iv.sub||'(sub not set)'), num:iv.invNum||'',\n      recv:day(iv.recvDate||iv.date||iv.billDate), pay:sp?(day(iv.dueDate||iv.due)||today()):subPayDate(iv),"),
 ("what:(x.kind==='sub'?'Sub bill · ':x.kind==='card'", "what:(x.kind==='sub'?(x.supplier?'Supplier bill · ':'Sub bill · '):x.kind==='card'"),
 ("'<span class=\"gck-tag\">'+(x.kind==='sub'?'Sub bill':x.kind==='card'?'Card':'Payroll')+'</span>'", "'<span class=\"gck-tag\">'+(x.kind==='sub'?(x.supplier?'Supplier bill':'Sub bill'):x.kind==='card'?'Card':'Payroll')+'</span>'"),
 ("A pay date typed on an invoice wins. Each sub bill is listed once.", "A pay date typed on an invoice wins. Supplier bills are listed on their due date. Each bill is listed once."),
]
IDEA = [("function isClientInv(i){ return !!i && i.deleted !== true && low(i.type) !== 'sub' &&", "function isClientInv(i){ return !!i && i.deleted !== true && !/^(sub|supplier|vendor|bill|mpo)$/.test(low(i.type)) /* patch SUPPLIEROWED */ &&")]
PMF = [("function invsOf(pid){ return arr(C().invoices).filter(function(i){ return pidOf(i) === pid && live(i) && low(i.type) !== 'sub' &&", "function invsOf(pid){ return arr(C().invoices).filter(function(i){ return pidOf(i) === pid && live(i) && !/^(sub|supplier|vendor|bill|mpo)$/.test(low(i.type)) /* patch SUPPLIEROWED */ &&")]
CUST = [("  var collected = invs.reduce(function(a, i){ return a + (/paid/i.test(s(i.status)) ?", "  var MFI = W.GCOneSrc && W.GCOneSrc.inv, collected = invs.reduce(function(a, i){ if (MFI && MFI.got) return a + MFI.got(i);   /* patch SUPPLIEROWED: part payments count */ return a + (/paid/i.test(s(i.status)) ?")]
TERM = [("var t = termsFor(iv); return t || fT.apply(this, arguments); };", "var t = termsFor(iv); return t || (selfNet(iv) ? (W._gcSubDefaultTerms ? W._gcSubDefaultTerms(iv.sub) : 'friday') : fT.apply(this, arguments)); };"),
 ("function hookTerms(){\n", "function selfNet(iv){ return !!iv && !iv.termsSetBy && !!iv.payDateAuto && /^net/.test(low(iv.payTerms)) && / — received /.test(s(iv.payDateRule)) && subsIn(); }   /* patch SUPPLIEROWED: Net 30 this page wrote itself, on a bill that is a sub's */\nfunction hookTerms(){\n")]
go('netlify/functions/_lib/autoideas.js', IDEA); go('tools/pmfield2_tail.js', PMF); go('index.html', OUT + IDEA + PMF + CUST + TERM)
