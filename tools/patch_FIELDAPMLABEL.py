#!/usr/bin/env python3
"""FIELDAPMLABEL: the phone home header names an Assistant PM "Assistant PM", not "Residential PM". Idempotent."""
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
s = open(p, encoding='utf-8').read()
OLD = "esc(ROLE_NAMES[k] || '') + ' · ' + esc(dt)"
NEW = "esc(((k === 'pm' && W._gcIAmApm && W._gcIAmApm()) ? 'Assistant PM' : ROLE_NAMES[k]) || '') + ' · ' + esc(dt) /* FIELDAPMLABEL */"
if '/* FIELDAPMLABEL */' in s:
    print('FIELDAPMLABEL already patched'); sys.exit(0)
if s.count(OLD) != 1:
    print('FIELDAPMLABEL: anchor not found once'); sys.exit(1)
open(p, 'w', encoding='utf-8').write(s.replace(OLD, NEW))
print('FIELDAPMLABEL patched')
