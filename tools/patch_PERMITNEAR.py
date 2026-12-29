#!/usr/bin/env python3
"""patch PERMITNEAR — the Permits list also shows Fayette, Tipton, Shelby, DeSoto and Germantown (state and city land and plan-review
lists, netlify/functions/_lib/permits-near.js). Nothing new to open: one line on the sources list, one tick in the filters, one name in
the "which source" choice.

  python3 tools/patch_PERMITNEAR.py [index.html]     (a second run prints "already patched")
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
t = open(p, encoding='utf-8').read()
if 'patch PERMITNEAR' in t: print('already patched'); sys.exit(0)
E = [
 ("Collierville — development applications (free; site plans before the permit)</label></div>'",
  "Collierville — development applications (free; site plans before the permit)</label>'\n    + '<label><input type=\"checkbox\" data-pj-set=\"nearOn\"' + (!c.near || c.near.on !== false ? ' checked' : '') + '> Fayette, Tipton, Shelby, DeSoto, Germantown — state and city land and plan-review lists (free; before the building permit)</label></div>'"),
 ("collierville: { on: !!v('collOn') } };", "collierville: { on: !!v('collOn') }, near: { on: !!v('nearOn') } };   /* patch PERMITNEAR */"),
 ("srcLine('Collierville (planning, free)', st.collierville, 'collierville')", "srcLine('Collierville (planning, free)', st.collierville, 'collierville') + srcLine('Fayette, Tipton, Shelby, DeSoto, Germantown (state and city lists, free)', st.near, 'near')"),
 ("srcs[srcKey(x)] = x.src === 'nashville' ? 'Nashville' : s(x.areaLong || x.area);", "srcs[srcKey(x)] = x.src === 'nashville' ? 'Nashville' : x.src === 'near' ? 'Fayette, Tipton, Shelby, DeSoto, Germantown (state and city lists)' : s(x.areaLong || x.area);"),
]
for a, b in E:
    if t.count(a) != 1: print('STOP: found', t.count(a), 'times:', a[:80]); sys.exit(1)
    t = t.replace(a, b)
open(p, 'w', encoding='utf-8').write(t); print('patched')
