#!/usr/bin/env python3
"""Idempotent patch R157FIX — merge fixes found while building the r157 candidate.
   1. JOBPAGE2 x PORTALDEF: "📲 Put selected in portal" in 🧭 Steps & papers called _gcPortalDef.postSelected(job) with the
      job object; postSelected takes the job id (string) — it found no packet and posted nothing. Now it passes the id.
   Usage: python3 tools/patch_R157FIX.py [index.html]"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
MARK = '/* patch R157FIX */'
src = open(path, encoding='utf-8').read()
EDITS = [
    ("W._gcPortalDef.postSelected(p) : W._gcPortalDoc.post(p); if (r && r.then)",
     "W._gcPortalDef.postSelected(String(p.id)) : W._gcPortalDoc.post(p); " + MARK + " if (r && r.then)"),
]
if MARK in src:
    for old, new in EDITS: assert src.count(new) == 1, ('R157FIX: patched text not found once', new[:60])
    print('R157FIX: already patched'); sys.exit(0)
for old, new in EDITS: assert src.count(old) == 1, ('R157FIX anchor', src.count(old), old[:60])
for old, new in EDITS: src = src.replace(old, new)
open(path, 'w', encoding='utf-8').write(src)
print('R157FIX: patched', len(EDITS))
