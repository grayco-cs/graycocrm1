#!/usr/bin/env python3
"""MATORDER (owner 12/7): "Order materials from the signed estimate — one tap turns the estimate's materials into a quote request or purchase
order to your supplier." · "draft a basic email with the materials that we need." · the estimate's 🧱 material list (suppliers per line, per-PM
defaults, show-to-customer toggle, the staff copy on the job's documents) and the PM's "📦 Order materials" To-Do when the estimate is won.
The code is tools/matorder_tail.js, appended INSIDE the last script of index.html (the page keeps its script count).
Usage: python3 tools/patch_MATORDER.py [index.html]   — idempotent: a second run says "already patched"."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
M = '/* MATORDER */'
ANCHOR = "try { console.log('[GC] 🏢 Account jobs — work orders, each invoiced and progressed on its own (patch ACCTJOB) — _gcAcctJob'); } catch (e) {}\n})();\n</script>"
def fix(path):
    t = open(path, encoding='utf-8').read()
    if M in t: print(path, 'already patched'); return
    n = t.count(ANCHOR); assert n == 1, (path, 'anchor', n)
    blk = open(os.path.join(HERE, 'matorder_tail.js'), encoding='utf-8').read().rstrip('\n') + '\n'
    assert blk.startswith(M) and '</script' not in blk.lower()
    t = t.replace(ANCHOR, ANCHOR[:-len('</script>')] + blk + '</script>')
    open(path, 'w', encoding='utf-8').write(t); print(path, 'patched')
for p in sys.argv[1:] or ['index.html']: fix(p)
