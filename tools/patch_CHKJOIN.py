#!/usr/bin/env python3
"""CHKJOIN: payroll settings, the two fixes together (SETMERGE + CHKNEXT): on every save and on both sync ways the next check
number follows one rule, window._gcCheckCounter.newer (the larger counter wins, unless a person typed a newer one).
Usage: python3 tools/patch_CHKJOIN.py index.html   (a second run says already patched)"""
import sys
f = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
s = open(f, encoding='utf8', errors='surrogateescape', newline='').read(); o = s
SAVE = "  await put(K_SET,next); return noteSet(next);\n"
SADD = "  if(cur && typeof cur==='object' && !Array.isArray(cur)) Object.assign(next, window._gcCheckCounter.newer(next, cur));   /* patch CHKNEXT */\n"
if SADD not in s:
    assert s.count(SAVE) == 1; s = s.replace(SAVE, SADD + SAVE)
OLD = "  async function join(k, mine, cloud){\n    var b = await base(k);"
NEW = ("  async function join(k, mine, cloud){ var v = await join3(k, mine, cloud), C = window._gcCheckCounter;   /* patch CHKJOIN */\n"
       "    return k === 'payrollSettings' && C && isObj(v) && isObj(mine) && isObj(cloud) && mine.nextCheckNo && cloud.nextCheckNo ? Object.assign({}, v, C.newer(mine, cloud)) : v; }\n"
       "  async function join3(k, mine, cloud){\n    var b = await base(k);")
if 'patch CHKJOIN' not in s:
    assert s.count(OLD) == 1; s = s.replace(OLD, NEW)
if s == o: print('already patched')
else: open(f, 'w', encoding='utf8', errors='surrogateescape', newline='').write(s); print('patched CHKJOIN')
