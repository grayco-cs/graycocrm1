#!/usr/bin/env python3
"""patch DASHVIEWS (owner 12/9): the Dashboard's views as tabs under the money boxes — Owners (+ executive): This year, Year vs year,
Active jobs, Pipeline, Finished; Owners only: Cash coming in, Insurance, Change orders, Retainage, Lead sources, Crew load; PMs (their
own jobs): My active jobs, Estimating, Finished, My year; office: Owed to us, Bills to pay, Costs to confirm. Cash basis by year,
every number opens its list. Gated by role, never by a name. No popups. The code: tools/dashviews.js (reads patch CONTOTAL's
window._gcDashMoney, so CONTOTAL goes first).

  python3 tools/patch_DASHVIEWS.py [index.html]

Every anchor must occur exactly once; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '__GC_DASHVIEWS__'
if MARK in src:
    print('already patched')
    sys.exit(0)
assert '<script id="gc-patch-contotal">' in src, 'patch CONTOTAL must be applied first'
code = open(os.path.join(HERE, 'dashviews.js'), encoding='utf-8').read().rstrip('\n')
assert code.startswith('<script id="gc-patch-dashviews">') and code.count('</script>') == 1 and MARK in code
anchor = '<script id="gc-patch-contractamt">'
assert src.count(anchor) == 1, src.count(anchor)
src = src.replace(anchor, code + '\n' + anchor)
open(path, 'w', encoding='utf-8').write(src)
print('patched', path)
