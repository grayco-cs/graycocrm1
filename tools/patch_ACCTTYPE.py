#!/usr/bin/env python3
"""patch ACCTTYPE (owner 12/28: "I need to enter some jobs … We have a lot of data entry to still put in"): two small jobs with the same invoice number, or the same
price on one day, keep their two invoices; an invoice the CRM already has is put on the small job typed for it and is counted once. The blocks tools/acctjob_tail.js
and tools/acctboard.js are kept by tools/patch_ACCTNOW.py (called here); /dupes-core.js has the same rule. Test: tools/tests/test_ACCTTYPE.mjs. Idempotent."""
import os, subprocess, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); F = os.path.join(R, 'index.html'); n = []
subprocess.check_call([sys.executable, os.path.join(R, 'tools/patch_ACCTNOW.py')])
t = t0 = open(F, encoding='utf-8', newline='').read()
def one(a, b, w):
    global t
    if b in t: return
    if t.count(a) != 1: sys.exit('ACCTTYPE: anchor %s found %d times' % (w, t.count(a)))
    t = t.replace(a, b); n.append(w)
one("/* a key that is the same for every copy of one client invoice (the totals count each key once) */\nfunction invKey(r){",
    "/* patch ACCTTYPE: the small job (or jobs) of a running account an invoice is for */\nfunction woOf(r){ return s(r&&r.woId) || (r&&Array.isArray(r.woIds)?r.woIds.map(s).join('+'):''); }\nfunction otherWo(a, b){ return !!woOf(a) && !!woOf(b) && s(a.pid)+'|'+woOf(a)!==s(b.pid)+'|'+woOf(b); }\n/* a key that is the same for every copy of one client invoice (the totals count each key once) */\nfunction invKey(r){", 'small job')
one("if(n) return 'QB#'+n+'|'+p+'|'+cents(amtOf(r));", "if(n) return 'QB#'+n+'|'+p+'|'+cents(amtOf(r))+(woOf(r)?'|'+s(r.pid)+'|'+woOf(r):'');", 'counted')
one("  if(!isClientLike(a) && !isSubInv(a)) return false;\n  var na=invNo(a), nb=invNo(b);", "  if(!isClientLike(a) && !isSubInv(a)) return false;\n  if(isClientLike(a) && otherWo(a, b)) return false;   /* patch ACCTTYPE */\n  var na=invNo(a), nb=invNo(b);", 'same')
one("    if(!isClientLike(r)) return false;\n    var nn=invNo(n), rn=invNo(r);", "    if(!isClientLike(r) || otherWo(n, r)) return false;\n    var nn=invNo(n), rn=invNo(r);", 'looks like')
# two people typed at the same moment and one number was changed: the invoice stays with the small job it names (the page and its copy _lib/acctjob.js)
A = os.path.join(R, 'netlify/functions/_lib/acctjob.js'); a = open(A, encoding='utf-8', newline='').read(); page = t; t = a; k = len(n)
NAMED = [("function invsOf(p, w, invoices){", "/* patch ACCTTYPE: two list one invoice (their numbers were changed): it is the one the invoice names */\nfunction named(p, w, i){ var t = s(i.woTitle), is = function(x){ return clip(s(x.title), 120) === t; }; return shared(i) || !t || is(w) || !arr(p.workOrders).some(function(x){ return x !== w && is(x) && (claims(x, i) || hasWo(i, x.id)); }); }\nfunction invsOf(p, w, invoices){"),
         ("&& s(i.pid || i.projectId || i.jobId) === pid; }); }\n/* patch ACCTNOW: one small job's money", "&& s(i.pid || i.projectId || i.jobId) === pid && named(p, w, i); }); }\n/* patch ACCTNOW: one small job's money")]
for x, y in NAMED: one(x, y, 'acctjob.js')
if t != a: open(A, 'w', encoding='utf-8', newline='').write(t)
t = page
for x, y in NAMED: one(x, y, 'the invoice it names')
if t != t0: open(F, 'w', encoding='utf-8', newline='').write(t)
print('ACCTTYPE: ' + ('patched ' + ', '.join(n) if n else 'already patched'))
