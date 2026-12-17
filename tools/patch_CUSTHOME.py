#!/usr/bin/env python3
"""patch CUSTHOME — owner 12/17: "⚙ Admin → 🏠 Customer portal home": one switch per portal Home feature, "On for customers" /
"Hidden (not finished)". Unfinished features (maintenance plans, the referral program until it is set up) start Hidden.
  · loads /custhome-core.js (the rules; netlify/functions/portal.js requires the same file) after portaldef-core.js
  · adds the ⚙ Admin section (tools/custhome_block.js, inlined as <script id="gc-patch-custhome">)
Idempotent: the marker id="gc-patch-custhome" → the block is refreshed from tools/custhome_block.js (kept identical), nothing added twice.
Usage: python3 tools/patch_CUSTHOME.py [index.html]"""
import os, sys, shutil
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..')
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
out_dir = os.path.dirname(os.path.abspath(path))
if os.path.abspath(out_dir) != os.path.abspath(ROOT):
    shutil.copyfile(os.path.join(ROOT, 'custhome-core.js'), os.path.join(out_dir, 'custhome-core.js'))
src = open(path, encoding='utf-8').read()
block = open(os.path.join(HERE, 'custhome_block.js'), encoding='utf-8').read().rstrip('\n')
OPEN, CLOSE = '<script id="gc-patch-custhome">', '</script><!-- /gc-patch-custhome -->'
CORE_TAG = '<script src="custhome-core.js" id="gc-patch-custhome-core"></script>   <!-- patch CUSTHOME: the portal Home switches (shared with netlify/functions/portal.js) -->'
if OPEN in src:
    a = src.index(OPEN); b = src.index(CLOSE, a)
    new = src[:a] + OPEN + '\n' + block + '\n' + src[b:]
    if new == src:
        print('already patched'); sys.exit(0)
    open(path, 'w', encoding='utf-8').write(new); print('CUSTHOME block refreshed'); sys.exit(0)
ANCHOR = '<script src="portaldef-core.js"></script>'
assert src.count(ANCHOR) == 1, 'anchor found %d times' % src.count(ANCHOR)
i = src.index(ANCHOR); eol = src.find('\n', i); eol = len(src) if eol < 0 else eol
src = src[:eol] + '\n' + CORE_TAG + '\n' + OPEN + '\n' + block + '\n' + CLOSE + src[eol:]
open(path, 'w', encoding='utf-8').write(src)
print('patched CUSTHOME')
