#!/usr/bin/env python3
"""patch AUTOIDEAS (owner 12/4, revised scope): 📋 My day for PM roles (6–9 AM Central weekdays, once a day, a card — never a pop-up),
💵 Cash forecast (⚙ Admin, owners / admins, contracts only), 📷 "No photos in N days" chip (a nudge, never a close-block).
  · the rules: netlify/functions/_lib/autoideas.js, copied word for word into the page (window._gcAutoIdeas)
  · the page side: tools/autoideas_block.js
  · ⚡ Automations: the three new rows (tools/autoideas_autoentry.txt) + the revised coi_requests row (tools/autoideas_coientry.txt),
    the same as netlify/functions/_lib/automations.js
Idempotent: a second run puts the current copies of the files in place of the first (between the AUTOIDEAS markers); every anchor
must occur exactly once.   Usage: python3 tools/patch_AUTOIDEAS.py [index.html]"""
import os, sys
here = os.path.dirname(os.path.abspath(__file__))
root = os.path.dirname(here)
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, 'index.html')
src = open(path, encoding='utf-8').read()
orig = src

def read(p): return open(os.path.join(root, p), encoding='utf-8').read()

START, END = '<!-- __GC_AUTOIDEAS_START__ -->', '<!-- __GC_AUTOIDEAS_END__ -->'
core = read('netlify/functions/_lib/autoideas.js').rstrip('\n')
block = read('tools/autoideas_block.js').rstrip('\n')
assert '</script' not in core.lower(), 'the rules file must not close a script'
assert block.count('patch AUTOIDEAS (owner 12/4)') == 1
region = START + '\n<script id="gc-autoideas-core">\n/* __GC_AUTOIDEAS_CORE__ — netlify/functions/_lib/autoideas.js, copied by tools/patch_AUTOIDEAS.py */\n' + core + '\n</script>\n' + block + '\n' + END

# 1. the block: right after the WELCOME card (first run), or in place of the earlier copy (a later run)
if START in src:
    assert src.count(START) == 1 and src.count(END) == 1, 'AUTOIDEAS markers must occur once'
    i = src.index(START); j = src.index(END) + len(END)
    src = src[:i] + region + src[j:]
else:
    A = "try { console.log('[GC] 👋 Customer welcome card (patch WELCOME): _gcWelcome'); } catch (e) {}\n})();\n</script>"
    assert src.count(A) == 1, ('anchor count != 1', A[:60], src.count(A))
    i = src.index(A) + len(A)
    src = src[:i] + '\n' + region + src[i:]

# 2. ⚡ Automations: three new rows after office_todos; the revised coi_requests row
ROWS = read('tools/autoideas_autoentry.txt')
COI = read('tools/autoideas_coientry.txt').rstrip('\n')
assert ROWS.count("['pm_my_day', 'staff'") == 1 and ROWS.count("['cash_forecast', 'staff'") == 1 and ROWS.count("['photo_nudge', 'staff'") == 1
if "['pm_my_day', 'staff'" not in src:
    A = "  ['office_todos', 'staff', 'B', 0, 1, 'both',"
    assert src.count(A) == 1, ('anchor count != 1', A, src.count(A))
    i = src.index(A); j = src.index('\n', i) + 1
    src = src[:i] + src[i:j] + ROWS + src[j:]
A = "  ['coi_requests', 'sub', 'A', 0, 1, 'server',"
assert src.count(A) == 1, ('anchor count != 1', A, src.count(A))
i = src.index(A); j = src.index('\n', i)
src = src[:i] + COI + src[j:]

for k in ["['pm_my_day', 'staff'", "['cash_forecast', 'staff'", "['photo_nudge', 'staff'", "['coi_requests', 'sub'", '__GC_AUTOIDEAS_CORE__', START, END]:
    assert src.count(k) == 1, ('must occur once', k, src.count(k))
# the page's list = the server's list, row for row
srv = read('netlify/functions/_lib/automations.js')
for line in srv.split('\n'):
    if line.startswith("  ['"): assert line in src, ('automations row missing in the page', line[:70])

if src != orig:
    open(path, 'w', encoding='utf-8').write(src)
    print('patched: AUTOIDEAS (My day card, cash forecast, photo chip, 4 automation rows)')
else:
    print('already patched')
