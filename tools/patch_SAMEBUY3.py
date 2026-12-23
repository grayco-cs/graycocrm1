#!/usr/bin/env python3
"""patch SAMEBUY3 (owner 12/23: "redownloading things 77 times"): the "same purchase?" check settles.
With three look-alike purchases it named the 1st, the 2nd, the 1st … as the look-alike for ever; every round saved the whole expense list on
every office computer, and everyone else downloaded it again. Now a record points at the FIRST look-alike and stays there; a sure pair wins over
a maybe. The check itself (what counts as the same purchase) is not changed. Page + netlify/functions/_lib/samebuy.js, word for word.
Idempotent: a 2nd run says "already patched". Test: tools/tests/test_SAMEBUY3.mjs"""
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(ROOT, 'index.html'); L = os.path.join(ROOT, 'netlify/functions/_lib/samebuy.js')
A = "      else if (r.level === 'maybe' && !flagged[N[j].id] && s(L[j].maybeDupOf) !== N[i].id) { flagged[N[j].id] = 1; out.flag.push({ id: N[j].id, other: N[i].id, why: r.why }); }\n"
B = "      else if (r.level === 'maybe' && !flagged[N[j].id]) { flagged[N[j].id] = 1; if (s(L[j].maybeDupOf) !== N[i].id) out.flag.push({ id: N[j].id, other: N[i].id, why: r.why }); }   /* patch SAMEBUY3: the first look-alike, and it stays (three of a kind were re-saved for ever) */\n"
C = "  if (!auto) { r.flag = r.flag.concat("
D = "  if (!auto) { var sureId = {}; r.archive.forEach(function(x){ sureId[x.id] = 1; }); r.flag = r.flag.filter(function(x){ return !sureId[x.id]; }).concat("
n = 0
for f, reps in ((P, ((A, B), (C, D))), (L, ((A, B),))):
    t = open(f, encoding='utf-8').read(); o = t
    for a, b in reps:
        if b in t: continue
        if t.count(a) != 1: sys.exit('patch_SAMEBUY3: anchor %d times in %s' % (t.count(a), os.path.basename(f)))
        t = t.replace(a, b)
    if t != o: open(f, 'w', encoding='utf-8').write(t); n += 1
print('SAMEBUY3 patched' if n else 'SAMEBUY3 already patched')
