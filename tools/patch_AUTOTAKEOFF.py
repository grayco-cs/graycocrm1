#!/usr/bin/env python3
"""patch AUTOTAKEOFF: ⚡ Auto takeoff in the CRM (the job's tools card, the takeoff / material list / 🔎 Needs pricing / 🧩 Build
plan panel, 🧊 View 3D, ⬆ Upload plans to test, the queue runner for prime / Priority 8+ jobs).

index.html
  · <script src="autotakeoff-core.js"> (shared with netlify/functions/_lib/autotakeoff.js) and <script src="autotakeoff-ui.js">,
    right after <script src="bigplans-core.js">.
Idempotent: running it again changes nothing. Usage: python3 tools/patch_AUTOTAKEOFF.py [repo root]
"""
import sys, os
ROOT = sys.argv[1] if len(sys.argv) > 1 else '.'
if ROOT.endswith('index.html'): ROOT = os.path.dirname(ROOT) or '.'
P = os.path.join(ROOT, 'index.html')
html = open(P, encoding='utf-8').read()
TAG = '<script src="autotakeoff-core.js"></script>'
if TAG in html and '<script src="autotakeoff-ui.js"></script>' in html:
    print('patch AUTOTAKEOFF: already in index.html — nothing to do')
    sys.exit(0)
A = '<script src="bigplans-core.js"></script>   <!-- patch BIGPLANS: shared with netlify/functions/_lib/bigplans.js -->\n'
n = html.count(A)
assert n == 1, 'anchor found %d times: %r' % (n, A[:80])
html = html.replace(A, A + TAG + '   <!-- patch AUTOTAKEOFF: shared with netlify/functions/_lib/autotakeoff.js -->\n'
                    + '<script src="autotakeoff-ui.js"></script>   <!-- patch AUTOTAKEOFF: ⚡ Auto takeoff (staff only) -->\n')
open(P, 'w', encoding='utf-8').write(html)
print('patch AUTOTAKEOFF: applied')
