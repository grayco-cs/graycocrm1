#!/usr/bin/env python3
"""TBACKPAD: the floating ‹ Back (phone) no longer covers the last buttons of a sheet (e.g. 🗂 My requests on 📅 My Schedule).
While it shows, the sheet it closes gets gc-fs-tbpad and room at the bottom (bottom bar + the Back) so its last row scrolls above it.
The mark goes on the sheet, not on <html>, so nothing that watches the page's classes is woken."""
import sys
M = '/* TBACKPAD */'
CSS_A = "    '#gc-fs-tback.on{display:block}',\n"
CSS_B = CSS_A + "    /* TBACKPAD */ '.gc-ra-sheet.gc-fs-tbpad .bd,html.gc-pu-app .gc-ra-sheet.gc-pu-sheet.gc-fs-tbpad .bd,.gc-fh-sheet.gc-fs-tbpad>.in{padding-bottom:calc(var(--gc-fs-bar,72px) + 76px + env(safe-area-inset-bottom,0px))!important;scroll-padding-bottom:calc(var(--gc-fs-bar,72px) + 76px)}',\n"
J1_A = "  tb.classList.add('on');\n}\n"
J1_B = "  tb.classList.add('on');\n  if (!ts.o.classList.contains('gc-fs-tbpad')) ts.o.classList.add('gc-fs-tbpad');   /* TBACKPAD */\n}\n"
def fix(path):
    t = open(path, encoding='utf-8').read()
    if M in t: print(path, 'already patched'); return
    for a in (CSS_A, J1_A):
        n = t.count(a)
        assert n == 1, (path, a[:40], n)
    t = t.replace(CSS_A, CSS_B).replace(J1_A, J1_B)
    open(path, 'w', encoding='utf-8').write(t); print(path, 'patched')
for p in sys.argv[1:] or ['index.html', 'tools/fieldsimple.js']: fix(p)
