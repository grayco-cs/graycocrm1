#!/usr/bin/env python3
r"""Idempotent patch MYDAYADM (owner 12/17: admins can be the PM — "He should be able to add admin as PMs too"; coordinator: check My day
when an admin is the PM).

Before: the morning 📋 My day card was shown only to a PM ROLE (Project Manager / APM). An Owner / Admin who is the PM on a live job got
no card (only 💎 → 📋 My day by hand), so his appointments / unsigned estimates / draws on his own jobs were never put in front of him.
In index.html (the AUTOIDEAS page block, window._gcAutoIdeasUI.check): an Owner / Admin (by ROLE) who is the PM / APM on at least one
active job gets the same once-a-day morning card; the list is his own jobs only (autoideas.js myDay, unchanged). Everyone else as before.
Usage: python3 tools/patch_MYDAYADM.py [index.html]
"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '/* __GC_PATCH_MYDAYADM__ */'
if MARK in src:
    print('MYDAYADM: already patched'); sys.exit(0)
OLD = "  if (!isPm()) { LAST.why = 'not a PM role'; return Promise.resolve({ show: false, why: LAST.why }); }"
assert src.count(OLD) == 1, src.count(OLD)
NEW = "  if (!isPm() && !adminPm()) { LAST.why = 'not a PM role'; return Promise.resolve({ show: false, why: LAST.why }); }   /* patch MYDAYADM: + an admin who is the PM on a live job */"
src = src.replace(OLD, NEW)
OLD2 = "/* the automatic look: a PM role, the window, a weekday, once a day */\nfunction check(why){"
assert src.count(OLD2) == 1, src.count(OLD2)
NEW2 = ("/* " + MARK[3:-3].strip() + " */ /* an Owner / Admin (by ROLE) who is the PM / APM on an active job gets My day too */\n"
        "function adminPm(){ if (!ownerAdmin()) return false; var m = me(); try { return arr(crm().projects).some(function(p){ return p && p.deleted !== true && AI.myJob(p, m) && AI.isActive(p); }); } catch (e) { return false; } }\n"
        + OLD2)
src = src.replace(OLD2, NEW2)
assert MARK in src
open(path, 'w', encoding='utf-8').write(src)
print('MYDAYADM: patched')
