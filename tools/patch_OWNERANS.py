#!/usr/bin/env python3
"""patch OWNERANS — the owner's answers to the open questions (owner 12/15), the index.html part.

  python3 tools/patch_OWNERANS.py [index.html]

  1. "Septic is own trade": the CRM's "What is this document?" guess (DOCGUESS) knows Septic before Sitework
     (the master list itself is /trades-core.js — loaded by the page, not inlined).
Every step is guarded by its own new text; a second run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..')
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')

STEPS = [
  ('1 DOCGUESS septic',
   "var TRADES = [['site ?work|sitework|site prep|grading|earthwork|excavat', 'Sitework'],",
   "var TRADES = [['septic|on-?site (?:waste ?water|sewage)|drain ?field|leach (?:field|line)|field lines', 'Septic'],   /* patch OWNERANS: Septic is its own trade */\n"
   "  ['site ?work|sitework|site prep|grading|earthwork|excavat', 'Sitework'],"),
]

def main():
    src = open(path, encoding='utf-8').read()
    done = 0
    for name, old, new in STEPS:
        if new in src:
            continue
        c = src.count(old)
        assert c == 1, '%s: anchor found %d times: %r' % (name, c, old[:90])
        src = src.replace(old, new)
        done += 1
        print('patched: ' + name)
    if not done:
        print(os.path.basename(path) + ': already patched')
        return
    open(path, 'w', encoding='utf-8').write(src)
    print(os.path.basename(path) + ': %d step(s) patched' % done)

main()
