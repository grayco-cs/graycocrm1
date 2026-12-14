#!/usr/bin/env python3
"""patch DUPJOB5 — one job per customer (owner 12/14, Projects list: "<First> Johnson" and "Johnson", both client "Johnson", the same
phone, the same PM, two POs — "clearly a duplicate job here, shouldn't have those issues").

  python3 tools/patch_DUPJOB5.py [index.html]

(DUPJOB … DUPJOB4 are earlier, unrelated patches with the same stem; this is the fifth.)

  index.html:
    · loads /dupjob-core.js (the shared rules — onesource-core.js's daily Data check and netlify/functions/website-intake.js use the
      same file) and /dupjob.js (the page half: the job guard's phone / e-mail / site address check, the in-page "Open it / Create
      anyway" question, Data check → Merge… with Undo);
    · the Projects row: a small "⧉ possible duplicate" chip (next to the DUPFIX chip) → the 🧮 Data check at that group.
  Not index.html (edited directly): onesource-core.js (dup_contact flags), onesource.js (Merge / Undo actions, openArea),
  netlify/functions/website-intake.js (fileLead: a call / LSA / website / e-mail lead from an open job's customer is tied to it).
A second run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..'))
ipath = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
src = open(ipath, encoding='utf-8').read()
MARK = '/* patch DUPJOB5 */'
if MARK in src:
    print('already patched'); sys.exit(0)

def rep(old, new):
    global src
    assert src.count(old) == 1, 'anchor not found once: ' + old[:80]
    src = src.replace(old, new)

# 1 · the Projects row chip
a = '(window._gcDupFix?window._gcDupFix.chip(jt,e):null)/* patch DUPFIX */,'
rep(a, a + '(window._gcDupJob?window._gcDupJob.chip(jt,e):null)' + MARK + ',')
# 2 · the scripts (after the Data check, so its Merge action and the chip find each other)
a = '<script src="onesource.js"></script>   <!-- patch ONESOURCE: job folders list the CRM papers, 🧮 Data check -->\n'
rep(a, a + '<script src="dupjob-core.js"></script>   <!-- patch DUPJOB5: one job per customer — the shared rules (onesource-core.js, website-intake.js) -->\n'
         '<script src="dupjob.js"></script>   <!-- patch DUPJOB5: phone / e-mail / address check before a job is made, Data check → Merge -->\n')
open(ipath, 'w', encoding='utf-8').write(src)
print('patched')
