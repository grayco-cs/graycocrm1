#!/usr/bin/env python3
"""Idempotent patch WKR-NONAMES: the signed-in admin is never in the people list twice.

Seen (NONAMES on main): users = [..., UA:avery@, ..., U_avery:avery@] — the admin's built-in seed (NONAMES __GC_AUTH__.seedUsers,
_seed:true) next to their real record. _healUsers drops a seed when a real record has the same e-mail, but the sync's pull heals the
CLOUD copy first and only then merges it with this computer's copy (the SAFETY NET union merge, then _gcPullMerge, both by id):
the seed this computer started with (U_avery) came back in after the heal, and the doubled list went to disk and the screen.
Now the users list is healed again after those merges, so the seed gives way to the real record whatever order the copies met in.

2. Other paths (a copy already on disk, the screen's own state) could still hold the pair. ADMWARN's users cleaner — run on every
write of the people list to disk, the cloud and the sync apply, and every 1.5 s on the screen — now also drops a _seed record when a
real record has the same e-mail. The same change is made in the embedded block source in tools/patch_ADMWARN.py.
"""
import sys, os
here = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '/* WKR-NONAMES heal-after-merge */'
MARK2 = '/* WKR-NONAMES seed-gives-way */'
OLD2 = "function cleanList(key, list){\n  var f = FIELDS[key]; if (!f || !Array.isArray(list)) return list;\n"
NEW2 = ("function noSeedDup(list){   " + MARK2 + "   /* the admin's built-in seed (_seed) gives way to their real record (same e-mail) */\n"
        "  if (!list.some(function(u){ return u && u._seed; })) return list;\n"
        "  var real = {}; list.forEach(function(u){ if (u && !u._seed && u.email) real[String(u.email).toLowerCase().trim()] = 1; });\n"
        "  var out = list.filter(function(u){ return !(u && u._seed && real[String(u.email || '').toLowerCase().trim()]); });\n"
        "  return out.length === list.length ? list : out;\n"
        "}\n"
        "function cleanList(key, list){\n  if (key === 'users' && Array.isArray(list)) list = noSeedDup(list);\n  var f = FIELDS[key]; if (!f || !Array.isArray(list)) return list;\n")
def step2(fp):
    s2 = open(fp, encoding='utf-8').read()
    if MARK2 in s2:
        print('already patched (seed)', os.path.basename(fp)); return
    assert s2.count(OLD2) == 1, ('anchor count != 1', fp, s2.count(OLD2))
    open(fp, 'w', encoding='utf-8').write(s2.replace(OLD2, NEW2)); print('patched (seed)', os.path.basename(fp))
step2(path); step2(os.path.join(here, 'patch_ADMWARN.py'))
src = open(path, encoding='utf-8').read()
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
