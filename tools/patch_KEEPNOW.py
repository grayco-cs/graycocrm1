#!/usr/bin/env python3
"""patch KEEPNOW (12/28, found by the checker's browser round "closed right after Save"): a payment the screen called recorded is not lost when the page is closed in the next second.
The payment is noted at Save in this computer's own list of what people decided, and put back from there if the bill itself had not been written yet. That list lives beside the browser's small storage
(patch LSFULL), and there it waited 1.5 seconds before it was really written; the write started while the page was already going away did not finish. The sheet says "Payment recorded" after a third of a second. On a busy computer
the bill was not written yet either: both were gone. Now that list is written at once, and whatever still waits there is written as soon as the page is about to close.
index.html. Idempotent. usage: python3 tools/patch_KEEPNOW.py [dir]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAIRS = [("  function mark(k){ if (!disk(k) || failed) return; DIRTY[k] = 1; if (!flushT) flushT = NST.call(W, flush, 1500); }\n",
"""  function mark(k){ if (!disk(k) || failed) return; DIRTY[k] = 1; if (k === 'gc_decisions_v1' && ready && dbh) { if (flushT) NCT.call(W, flushT); flush(); return; } if (!flushT) flushT = NST.call(W, flush, 1500); }
  try { W.addEventListener('beforeunload', function(){ if (flushT) { NCT.call(W, flushT); flush(); } }, true); } catch (e) {}   /* patch KEEPNOW: what people decided (a payment, an approval) is written at once; what waits goes as soon as the page is about to close */
""")]
for name in ('index.html',):
    P = os.path.join(R, name); t = open(P, encoding='utf-8', newline='').read()
    if 'patch KEEPNOW' in t: print(name + ': already patched'); continue
    for a, b in PAIRS:
        if t.count(a) != 1: print('patch_KEEPNOW: %s has a place %d times: %s' % (name, t.count(a), a[:90])); sys.exit(1)
        t = t.replace(a, b)
    open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print(name + ': patched KEEPNOW')
