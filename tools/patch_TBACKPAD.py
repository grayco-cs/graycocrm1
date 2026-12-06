#!/usr/bin/env python3
"""TBACKPAD: the floating ‹ Back (phone) no longer covers the last buttons of a sheet (e.g. 🗂 My requests on 📅 My Schedule).
While it shows, <html> gets gc-fs-tb-on and the open sheet's body gets room at the bottom so its last row sits above it."""
import sys
M = '/* TBACKPAD */'
CSS_A = "    '#gc-fs-tback.on{display:block}',\n"
CSS_B = CSS_A + "    /* TBACKPAD */ 'html.gc-fs-tb-on .gc-ra-sheet .bd,html.gc-pu-app.gc-fs-tb-on .gc-ra-sheet.gc-pu-sheet .bd,html.gc-fs-tb-on .gc-fh-sheet>.in{padding-bottom:calc(var(--gc-fs-bar,72px) + 76px + env(safe-area-inset-bottom,0px))!important;scroll-padding-bottom:calc(var(--gc-fs-bar,72px) + 76px)}',\n"
J1_A = "  if (!ts) { if (tb) tb.classList.remove('on'); return; }\n"
J1_B = "  D.documentElement.classList.toggle('gc-fs-tb-on', !!ts);   /* TBACKPAD */\n" + J1_A
def fix(path):
    t = open(path, encoding='utf-8').read()
    if M in t: print(path, 'already patched'); return
    for a in (CSS_A, J1_A):
        n = t.count(a)
        assert n == 1, (path, a[:40], n)
    t = t.replace(CSS_A, CSS_B).replace(J1_A, J1_B)
    open(path, 'w', encoding='utf-8').write(t); print(path, 'patched')
for p in sys.argv[1:] or ['index.html', 'tools/fieldsimple.js']: fix(p)
