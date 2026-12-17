#!/usr/bin/env python3
"""patch ESTKINDTERMS: ESTREVIEW decision 6 ("default proposal layout by job type": homeowner jobs -> GrayCo Residential,
commercial / new construction -> GrayCo standard) chose only the LAYOUT, but its early return skipped the job-kind templates
(ESTFLOW / ROOFTPL: commercial bond, insurance deductible / permit lines, TN license, the sub's dumpster exclusion). A new
estimate now takes its job kind's built-in template first (its homeowner wording follows decision 6: Residential / Roofing /
Insurance / Mitigation / Environmental homeowner, Commercial / New construction not); only when no kind template fits does the
plain decision-6 layout apply. Terms are never silently dropped. Same edit in tools/portaltpl.js.

  python3 tools/patch_ESTKINDTERMS.py [index.html]      (a re-run prints "already patched")
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
OLD = ("  if (at >= '2026-12-14' && W._gcEstShape) {   /* patch ESTREVIEW (owner decision 6): homeowner jobs → GrayCo Residential, commercial / new construction → GrayCo standard */\n"
       "    var lay = W._gcEstShape.layoutFor(")
NEW = ("  if (at >= '2026-12-14' && W._gcEstShape) {   /* patch ESTREVIEW (owner decision 6): homeowner jobs → GrayCo Residential, commercial / new construction → GrayCo standard */\n"
       "    var _KL = list();   /* patch ESTKINDTERMS: decision 6 is the LAYOUT — the job kind's template (its own terms: bond, deductible / permit, license, dumpster) still wins */\n"
       "    for (var _k = 0; _k < _KL.length; _k++) { var _kt = _KL[_k]; if (_kt && _kt.kind && at >= s(_kt.since || _kt.createdAt) && isFor(_kt, e, p)) return _kt; }\n"
       "    var lay = W._gcEstShape.layoutFor(")
ch = False
for p, must in ((path, True), (os.path.join(HERE, 'portaltpl.js'), False)):
    src = open(p, encoding='utf-8').read()
    if NEW in src: continue
    n = src.count(OLD)
    if n == 0 and not must: continue
    assert n == 1, (p, n)
    open(p, 'w', encoding='utf-8').write(src.replace(OLD, NEW)); ch = True
print('patched' if ch else 'already patched')
