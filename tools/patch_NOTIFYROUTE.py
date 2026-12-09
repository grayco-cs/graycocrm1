#!/usr/bin/env python3
"""patch NOTIFYROUTE (owner 12/9): ⚙ Admin → Admin settings → 🔔 Who gets alerts — each staff alert kind → ONE target by role
(netlify/functions/_lib/route.js is the table; texts.js ?notifyroute=1 reads / saves it, Owners / admins only). The office's view of
⚙ Admin leaves the section out. Every anchor must be found exactly once; a second run says "already patched".
Usage: python3 tools/patch_NOTIFYROUTE.py [index.html]"""
import os, sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
here = os.path.dirname(os.path.abspath(__file__))
src = open(path, encoding='utf-8').read()
MARK = '__GC_PATCH_NOTIFYROUTE__'
if MARK in src:
    print('already patched'); sys.exit(0)
block = open(os.path.join(here, 'notifyroute_block.js'), encoding='utf-8').read()

def rep(a, b):
    global src
    n = src.count(a)
    assert n == 1, ('anchor count %d (want 1)' % n, a[:120])
    src = src.replace(a, b)

# 1. the script, right after patch ADM's (its custom-section list is ready by then)
A1 = "try { console.log('[GC] Admin: the team on top, every admin setting under it (patch ADM) — _gcAdm.state()'); } catch (e) {}\n})();\n</script>\n"
rep(A1, A1 + block)
# 2. the office's view of ⚙ Admin: not this section (Owners / admins only — the server says no to anyone else too)
rep("var OFFICE_CUT_SECS = { security: 1 };", "var OFFICE_CUT_SECS = { security: 1, notifyroute: 1 };   /* patch NOTIFYROUTE: 🔔 Who gets alerts is the Owners' / admins' */")

open(path, 'w', encoding='utf-8').write(src)
print('patched NOTIFYROUTE')
