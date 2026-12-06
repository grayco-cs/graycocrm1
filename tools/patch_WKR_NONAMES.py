#!/usr/bin/env python3
"""Idempotent patch WKR-NONAMES: the signed-in admin is never in the people list twice.

Seen (NONAMES on main): users = [..., UA:avery@, ..., U_avery:avery@] — the admin's built-in seed (NONAMES __GC_AUTH__.seedUsers,
_seed:true) next to their real record. _healUsers drops a seed when a real record has the same e-mail, but the sync's pull heals the
CLOUD copy first and only then merges it with this computer's copy (the SAFETY NET union merge, then _gcPullMerge, both by id):
the seed this computer started with (U_avery) came back in after the heal, and the doubled list went to disk and the screen.
Now the users list is healed again after those merges, so the seed gives way to the real record whatever order the copies met in.
"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '/* WKR-NONAMES heal-after-merge */'
if MARK in src:
    print('already patched'); sys.exit(0)
old = "      try{ if(window._gcPullMerge) _val = await window._gcPullMerge(row.key, _val, await idbGet(row.key)); }catch(_pm){}\n"
assert src.count(old) == 1, ('anchor count != 1', src.count(old))
new = old + ("      " + MARK + "\n"
             "      /* the merges above put back this computer's built-in seed of the signed-in admin (_seed) beside their real record:\n"
             "         heal the merged people list again — the seed gives way to the real record (never two of one person) */\n"
             "      if(row.key === 'users' && Array.isArray(_val) && window._healUsers && window._uDef){ try{ _val = window._healUsers(_val, window._uDef); }catch(_hu){} }\n")
src = src.replace(old, new)
open(path, 'w', encoding='utf-8').write(src)
print('patched')
