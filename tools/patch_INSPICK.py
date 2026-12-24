#!/usr/bin/env python3
"""Idempotent patch INSPICK (night check 24 Dec): a new Insurance PM (+ Add Employee writes the role "Insurance") was in no Project Manager list, so no
job or lead could be given to him. The rule is netlify/functions/_lib/pickroles.js; this puts its current text into the page word for word and makes
the Job team PM list follow the same rule.
Usage: python3 tools/patch_INSPICK.py [index.html]"""
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
t = open(p, encoding='utf-8').read(); t0 = t
lib = open(os.path.join(ROOT, 'netlify', 'functions', '_lib', 'pickroles.js'), encoding='utf-8').read().rstrip('\n')
A, B = '/* ── pickroles.js (begin) ── */\n', '\n/* ── pickroles.js (end) ── */'
assert t.count(A) == 1 and t.count(B) == 1 and '</script' not in lib.lower() and 'patch INSPICK' in lib
a = t.index(A) + len(A); t = t[:a] + lib + t[t.index(B):]
old = 'return (isPm(u) || isApm(u) || isAdminUser(u)) && !(W._gcPickRoles'
new = 'return (isPm(u) || isApm(u) || isAdminUser(u) || !!(W._gcPickRoles && W._gcPickRoles.canPm(u))) && !(W._gcPickRoles'
if new not in t:
    assert t.count(old) == 1; t = t.replace(old, new)
# "Asst. Project Manager" (any spelling) is an Assistant PM, not a full PM: the same line as netlify/functions/_lib/positions-core.js
new = [l for l in open(os.path.join(ROOT, 'netlify', 'functions', '_lib', 'positions-core.js'), encoding='utf-8').read().split('\n') if 'patch INSPICK' in l]
olds = ["  if (/^insurance/.test(r)) return 'insurance_pm';\n", "  if (/project\\s*manager/.test(r)) return 'pm';\n"]
assert len(new) == 2 and 'insurance_pm' in new[0]
for old, n in zip(olds, new):
    if n + '\n' not in t:
        assert t.count(old) == 1, (old, t.count(old)); t = t.replace(old, n + '\n')
if t == t0: print('INSPICK: already patched'); sys.exit(0)
open(p, 'w', encoding='utf-8').write(t); print('INSPICK: patched')
