#!/usr/bin/env python3
"""patch DAVISBACON — Davis-Bacon / certified payroll (owner 12/23) in the CRM page.

  python3 tools/patch_DAVISBACON.py [index.html]

  1. ✏️ Edit Project: the Davis-Bacon setup (window._gcDavisField, davisbacon-ui.js) after the GC portal field.
  2. The file reader asks window._gcDavisBlob first (certified payroll PDFs: office / admins only, davisbacon-ui.js).
  + <script src="davisbacon-core.js"> (the rules, shared with the portal and the server) and <script src="davisbacon-ui.js" defer>.
Each hook must match exactly once. Idempotent per step: a second run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8', newline='').read()
TAG = '<script src="subreview.js" defer></script>   <!-- patch SUBREVIEW: sub & bid portal decisions (owner 12/14) -->\n'
STEPS = [
 ('window._gcDavisBlob', "  if (!p) return Promise.reject(err('bad', 'not a file reference'));\n  if (sessionBlob.has(ref)) return Promise.resolve(sessionBlob.get(ref));\n",
  "  if (!p) return Promise.reject(err('bad', 'not a file reference'));\n  if (window._gcDavisBlob) { var dvb = window._gcDavisBlob(ref); if (dvb) return dvb; }   /* patch DAVIS: a payroll paper (workers' pay) comes from the server, office / admins only */\n  if (sessionBlob.has(ref)) return Promise.resolve(sessionBlob.get(ref));\n"),
 # (mark that says it is done, find, replace)
 ('window._gcDavisField?', 'window._gcJp2GcField?window._gcJp2GcField(e,re,z,De,R):null/* patch JOBPAGE2 */,',
  'window._gcJp2GcField?window._gcJp2GcField(e,re,z,De,R):null/* patch JOBPAGE2 */,window._gcDavisField?window._gcDavisField(e,re,z,De,R):null/* patch DAVIS */,'),
 ('<script src="davisbacon-ui.js"', TAG, TAG + '<script src="davisbacon-core.js"></script><script src="davisbacon-ui.js" defer></script>   <!-- patch DAVIS: Davis-Bacon / certified payroll (owner 12/23) -->\n'),
]
done = 0
for mark, a, b in STEPS:
    if mark in src: continue
    n = src.count(a); assert n == 1, ('expected 1, found %d' % n, a[:90])
    src = src.replace(a, b); done += 1
if not done: print('already patched'); sys.exit(0)
open(path, 'w', encoding='utf-8', newline='').write(src)
print('patched:', done, 'step(s)')
