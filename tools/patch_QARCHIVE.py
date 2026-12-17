#!/usr/bin/env python3
"""Idempotent patch QARCHIVE: ⚙ Admin → 🗄 Quarterly archive (owner 12/16).

Loads qarchive-core.js (the rules, shared with netlify/functions/_lib/qarchive.js) and qarchive-ui.js (the Admin section, the ZIP
built and verified in the Admin's browser, ✅ Saved / ↩ Cancel, Restore, Find in archives, the job page line) right after the
JOBARCHIVE scripts (qarchive-core.js needs jobarchive-core.js). Second run prints "already patched"."""
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
t = open(p, encoding='utf-8').read()
MARK = '<!-- patch QARCHIVE -->'
if MARK in t:
    print('QARCHIVE: already patched'); sys.exit(0)
anchor = '<script src="jobarchive-ui.js" defer></script>'
assert t.count(anchor) == 1, ('QARCHIVE anchor count != 1', t.count(anchor))
i = t.index(anchor)
j = t.index('\n', i)
t = t[:j + 1] + '<script src="qarchive-core.js" defer></script>   ' + MARK + '\n<script src="qarchive-ui.js" defer></script>   <!-- patch QARCHIVE: ⚙ Admin → 🗄 Quarterly archive, job archive line, Restore file / job -->\n' + t[j + 1:]
open(p, 'w', encoding='utf-8').write(t)
print('QARCHIVE: patched')
