#!/usr/bin/env python3
# patch ACCTUI (owner 12/9, the desktop Accounting page: "This needs a reworking. Nothing makes sense, hard to navigate, and ugly.")
#
#  tools/acctui_tail.js → <script id="gc-patch-acctui">, right before ACCTSIMPLE's script. On desktop it lays the Accounting page out as
#  ONE header row (search · year · ➕ Add inline menu) and ONE tab bar (Home · Money in · Money out · Match (N) · Job profit · Profit & loss
#  · Next 8 weeks · Tools); each tab's own buttons inside it; Match = one queue, one count, the old lists as filters; Tools = everything
#  rare. The old bar / tabs / rows stay in the page with their ids (hidden on desktop) — nothing is rewritten; a phone keeps its version.
#
# usage: python3 tools/patch_ACCTUI.py [index.html]   (in place; idempotent: prints "already patched" on a rerun)
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..')
INDEX = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
MARK = '__GC_PATCH_ACCTUI__'
src = open(INDEX, encoding='utf-8').read()
if MARK in src:
    print('already patched'); sys.exit(0)

TAIL = open(os.path.join(HERE, 'acctui_tail.js'), encoding='utf-8').read().rstrip('\n')
assert TAIL.startswith('<script id="gc-patch-acctui">') and TAIL.endswith('</script>') and TAIL.count('</script') == 1
assert MARK in TAIL

def rep(a, b):
    global src
    n = src.count(a); assert n == 1, ('anchor count', n, a[:120]); src = src.replace(a, b)

# the screens it lays out must be there (each exactly once)
for need in ('<script id="gc-patch-acctsimple">', '<script id="gc-patch-matchok-screen">', "function shell(){\n  var st=S();",
             "b.innerHTML = '<button type=\"button\" data-lump=\"pay\">💵 Pay several invoices at once</button>"):
    assert src.count(need) == 1, ('anchor count', src.count(need), need[:80])

ANCHOR = '<script id="gc-patch-acctsimple">'
rep(ANCHOR, TAIL + '\n' + ANCHOR)
assert MARK in src and src.count('<script id="gc-patch-acctui">') == 1
open(INDEX, 'w', encoding='utf-8').write(src)
print('patched')
