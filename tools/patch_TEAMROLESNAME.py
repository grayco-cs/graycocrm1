#!/usr/bin/env python3
"""patch TEAMROLESNAME (owner 12/10: "why is it team roles and senior pm, its just team roles").
The Admin settings section 'pmg' is called "👥 Team roles" everywhere the CRM shows it (the Senior PM is one row inside it).
Usage: python3 tools/patch_TEAMROLESNAME.py index.html   — idempotent: a rerun prints "already patched"."""
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(p, encoding='utf-8').read()
MARK = '/*TEAMROLESNAME*/'
if MARK in src:
    print('already patched'); sys.exit(0)
ANCHOR = "W._gcAdmAddSection({ id: 'pmg', after: 'team', ic: '👥', t: 'Team roles & Senior PM',"
assert src.count(ANCHOR) == 1, 'pmg section anchor not found exactly once'
src = src.replace(ANCHOR, MARK + "W._gcAdmAddSection({ id: 'pmg', after: 'team', ic: '👥', t: 'Team roles',")
n = 0
for old in ('Team roles &amp; Senior PM', 'Team roles & Senior PM'):
    n += src.count(old)
    src = src.replace(old, 'Team roles')
open(p, 'w', encoding='utf-8').write(src)
print('patched: section title + %d other mentions' % n)
