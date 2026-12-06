#!/usr/bin/env python3
"""Idempotent patch ENVMED (on top of ENVCOMP): a person's 🩺 Medical details never throw when the answer has no record.

Found by test_W4SAFE (weekly sweep): Payroll → Employees → a person opens their profile, whose Medical box asks the envcomp
function (op 'person'). An answer of { ok: true } without its rec (an older / mid-deploy function, a stand-in server) made
the page throw "Cannot read properties of undefined (reading 'notices')" — a page error, and the box stayed on "Loading…".
Now such an answer shows "Could not load." like any other failed answer. A real answer (ok + rec) is drawn exactly as before.
Usage: python3 tools/patch_ENVMED.py [index.html]
"""
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
t = open(p, encoding='utf-8').read()
MARK = '/* __GC_PATCH_ENVMED__'
if MARK in t:
    print('ENVMED: already patched'); sys.exit(0)
OLD = "    if (!el.isConnected) return; if (!j || !j.ok) { el.innerHTML = '<div class=\"m\">' + esc(s(j && j.error) || 'Could not load.') + '</div>'; return; }\n    var r = j.rec, un = arr(r.notices)"
NEW = "    if (!el.isConnected) return; if (!j || !j.ok || !j.rec || typeof j.rec !== 'object') { el.innerHTML = '<div class=\"m\">' + esc(s(j && j.error) || 'Could not load.') + '</div>'; return; }   " + MARK + ": an answer without its record is \"Could not load.\", never a page error */\n    var r = j.rec, un = arr(r.notices)"
assert t.count(OLD) == 1, t.count(OLD)
open(p, 'w', encoding='utf-8').write(t.replace(OLD, NEW))
print('ENVMED: patched')
