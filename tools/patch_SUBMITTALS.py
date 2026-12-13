#!/usr/bin/env python3
"""patch SUBMITTALS — the SUBMITTAL LOG (owner 12/13).

  python3 tools/patch_SUBMITTALS.py [index.html]

What it does to index.html (everything else is in its own files):
  1. loads /submittal-core.js (the rules, shared with netlify/functions/_lib/submittals.js) and /submittals-ui.js (the panel:
     🧰 Job tools → 📑 Submittals, #submittals = my overdue / ball-in-court list, 📍 plan pins) right after bigplans-core.js;
  2. the desk job page's 🧰 Job tools groups (JOBPAGE2): 📑 Submittals is its own button on the row (not under ⋯ More).
Server: netlify/functions/submittals.js (staff) + subportal.js action 'submittals' (a sub's own items only).
No new database table (the service-only gc_lead_inbox_kv store, like the GC portal's RFIs), so there is no SQL to run.
Every step has its own marker; a second run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
orig = src

def rep(old, new, mark):
    global src
    if mark in src:
        return
    assert src.count(old) == 1, ('SUBMITTALS find-string count != 1', src.count(old), old[:80])
    src = src.replace(old, new)

# 1. the two files, after the BIGPLANS core
TAG = '<script src="bigplans-core.js"></script>   <!-- patch BIGPLANS: shared with netlify/functions/_lib/bigplans.js -->\n'
rep(TAG,
    TAG + '<script src="submittal-core.js"></script>   <!-- patch SUBMITTALS: the submittal log rules, shared with netlify/functions/_lib/submittals.js -->\n'
          '<script src="submittals-ui.js" defer></script>   <!-- patch SUBMITTALS: 📑 Submittals (Job tools), #submittals, 📍 plan pins -->\n',
    'src="submittals-ui.js"')

# 2. JOBPAGE2: 📑 Submittals is a single button on the 🧰 Job tools row
rep("{ k: 'one', l: '', re: /walkthrough|customer\\b/i }",
    "{ k: 'one', l: '', re: /walkthrough|customer\\b|submittal/i /* SUBMITTALS */ }",
    "customer\\b|submittal/i /* SUBMITTALS */")

if src == orig:
    print('SUBMITTALS: already patched')
else:
    open(path, 'w', encoding='utf-8').write(src)
    print('SUBMITTALS: patched')
