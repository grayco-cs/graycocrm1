#!/usr/bin/env python3
"""patch BADGEWORD: owner wants the orange data-entry badge to read 'Automations paused'. Idempotent."""
import sys
p = 'index.html'
s = open(p, encoding='utf-8').read()
old = "var html = '\\u23f8 Data entry is off' + (STATE.ends !== '' ? ' \\u00b7 ends ' + esc(STATE.ends || 'Jan 1') : '');"
new = "var html = '\\u23f8 Automations paused' + (STATE.ends !== '' ? ' \\u00b7 until ' + esc(STATE.ends || 'Jan 1') : '');   /* patch BADGEWORD */"
if 'patch BADGEWORD' in s:
    print('already patched'); sys.exit(0)
if s.count(old) != 1:
    print('anchor not found', s.count(old)); sys.exit(1)
s = s.replace(old, new)
open(p, 'w', encoding='utf-8').write(s)
print('patched')
