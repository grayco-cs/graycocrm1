#!/usr/bin/env python3
"""Idempotent patch JOBARCHIVE: the quarterly archive of finished jobs' FILES (owner decisions 12/14).

Loads jobarchive-core.js (the rules, shared with netlify/functions/_lib/jobarchive.js) and jobarchive-ui.js (💎 → 📦 Archive,
the job page's archive line, ♻ Restore from ZIP) after filedl.js. Everything else lives in those files and the functions
jobarchive / jobarchive-background / jobarchive-scheduled. Second run prints "already patched"."""
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
t = open(p, encoding='utf-8').read()
MARK = '<!-- patch JOBARCHIVE -->'
if MARK in t:
    print('JOBARCHIVE: already patched'); sys.exit(0)
anchor = '<script src="filedl.js" defer></script>'
assert t.count(anchor) == 1, ('JOBARCHIVE anchor count != 1', t.count(anchor))
i = t.index(anchor)
j = t.index('\n', i)
t = t[:j + 1] + '<script src="jobarchive-core.js" defer></script>   ' + MARK + '\n<script src="jobarchive-ui.js" defer></script>   <!-- patch JOBARCHIVE: 💎 → 📦 Archive, job archive line, Restore from ZIP -->\n' + t[j + 1:]
open(p, 'w', encoding='utf-8').write(t)
print('JOBARCHIVE: patched')
