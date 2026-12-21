#!/usr/bin/env python3
"""Idempotent patch SUBSIGNADD (owner 12/21, on "Which sub signs this?": "be able to add the sub from here to the job").
index.html only: the SUBSIGN runtime block is replaced word for word by tools/subsign_tail.js. The box gets "➕ Add a sub to this job"
(search the Subs list by company, person or trade); one tap puts the sub on the job and the approval carries on. No e-mail, no text."""
import sys, os
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
t = open(p, encoding='utf-8').read()
tail = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'subsign_tail.js'), encoding='utf-8').read()
assert '</script>' not in tail and 'patch SUBSIGNADD' in tail
if tail in t:
    print('SUBSIGNADD: already patched'); sys.exit(0)
START = '<script>\n/* __GC_PATCH_SUBSIGN__ — patch SUBSIGN '
assert t.count(START) == 1, ('SUBSIGNADD anchor', t.count(START))
i = t.index(START) + len('<script>\n'); j = t.index('</script>', i)
assert t[:j].rstrip().endswith('})();')
t = t[:i] + tail + t[j:]
open(p, 'w', encoding='utf-8').write(t)
print('SUBSIGNADD: patched')
