#!/usr/bin/env python3
"""patch SCANGUARD — on a slow computer the expense scan (8 s after the page starts) ran before the later part of the page had put its guard on it: a card
charge was filed on a job by a PO alone, without the owner's 100% rule (job, address, name, PO). The scan now waits for its guard. Found 12/23 by
test_CHARGEJOBS.mjs on a busy computer (live had the same race). Idempotent."""
import os, sys
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); p = os.path.join(R, 'index.html'); t = open(p, encoding='utf-8', newline='').read(); n = 0
E = [("  setInterval(function(){ if(!window.__GC_TESTING__ && !window.__GC_IS_TYPING__ && !document.hidden){ window._gcScanExpenses(); } }, 60000);\n  setTimeout(function(){ window._gcScanExpenses(); }, 8000);",
      "  /* patch SCANGUARD: only once the page's later part has put its guard on the scan (window.__gcScanGuard, the card-charge block) */\n  setInterval(function(){ if(window.__gcScanGuard && !window.__GC_TESTING__ && !window.__GC_IS_TYPING__ && !document.hidden){ window._gcScanExpenses(); } }, 60000);\n  (function first(k){ setTimeout(function(){ if(window.__gcScanGuard) window._gcScanExpenses(); else if(k<20) first(k+1); }, k ? 3000 : 8000); })(0);")]
for a, b in E:
    if b in t: continue
    if t.count(a) != 1: sys.exit('SCANGUARD %d' % t.count(a))
    t = t.replace(a, b); n += 1
j = os.path.join(R, 'tools/chargejobs.js'); J = open(j, encoding='utf-8', newline='').read()
a, b = "\nguardScan(); guardBill();\n", "\nguardScan(); guardBill(); W.__gcScanGuard = true;   /* patch SCANGUARD: from here on the expense scan may run */\n"
if b not in t:
    if t.count(a) != 1: sys.exit('SCANGUARD guard %d' % t.count(a))
    t = t.replace(a, b); n += 1
if b not in J:
    if J.count(a) != 1: sys.exit('SCANGUARD copy %d' % J.count(a))
    open(j, 'w', encoding='utf-8', newline='').write(J.replace(a, b)); n += 1
if n: open(p, 'w', encoding='utf-8', newline='').write(t)
print('SCANGUARD patched %d' % n if n else 'SCANGUARD already patched')
