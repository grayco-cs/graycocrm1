#!/usr/bin/env python3
"""patch ACCTJOB2 (12/5): LEADSRC2's merges / lead-source saves also go to this computer's disk copy.

  python3 tools/patch_ACCTJOB2.py [index.html]

Found with test_LEADSRC2 on the ACCTJOB build (C6 / D1 / D3 failed about 1 run in 2): the office's "Johnson" lead was merged into job
J901 on the screen, but LEADSRC2's save() only called the React setter and set window._crm, and the disk copy never got the merge
(measured: no IndexedDB write of the merged lead). Later the whole leads list was redrawn from disk, the way a screen update held back
longer than 8 s is, and the lead came back unmerged on the screen, on disk and in the cloud. ACCTJOB's extra page code changed the page's timing enough to hit it about half the time; the hole
was in LEADSRC2. Now save() also writes the changed record into the disk list (idbSet) and sends it through the save queue
(_supaUpsert), the way the CRM's other single-record writers do.

What changes in index.html: <script id="gc-patch-leadsrc2"> is tools/leadsrc2_tail.js word for word again (the toDisk step).
Idempotent: a re-run prints "already patched". Marker: "ACCTJOB2:" (in the copied file).
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
MARK = 'ACCTJOB2:'
NEW = open(os.path.join(HERE, 'leadsrc2_tail.js'), encoding='utf-8').read()
assert MARK in NEW and '</script' not in NEW
t = open(path, encoding='utf-8').read()
START = '<script id="gc-patch-leadsrc2">\n'
assert t.count(START) == 1, 'patch LEADSRC2 block: found %d times' % t.count(START)
i = t.index(START) + len(START); j = t.index('</script>', i)
old = t[i:j]
if old == NEW:
    print('already patched'); sys.exit(0)
assert 'patch LEADSRC2' in old and MARK not in old, 'the LEADSRC2 block does not look like the library copy'
t = t[:i] + NEW + t[j:]
open(path, 'w', encoding='utf-8').write(t)
print('patched ' + path)
