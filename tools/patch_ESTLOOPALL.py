#!/usr/bin/env python3
"""patch ESTLOOPALL (owner 12/14 ESTLOOP: "Bidding until an estimate is posted", on every device):
  1. AUTOSTAGE: a SAVED estimate no longer moves a job to Estimating; only a POSTED one does (sent / submitted / signed, the
     same test as estloop.js postedEst). No estloop.js on the page → no move (the job stays Bidding).
  2. ESTLOOP bidFix (a robot's Estimating with no posted estimate → back to Bidding) runs for every signed-in staff member on
     every device (phones / Field too), not only on desk roles.
  Also keeps tools/autostage_block.js and tools/patch_ESTLOOP.py in step.

  python3 tools/patch_ESTLOOPALL.py [index.html]

Each anchor must occur exactly once; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')

OLD1 = "if (!to && r < 1) { var L = linked(p); if (L.length) { L.sort(function(a, b){ return estAt(b).localeCompare(estAt(a)); }); to = 'estimating'; why = 'an estimate was saved for the job (' + estName(L[0]) + ')'; } }"
NEW1 = "if (!to && r < 1) { var _pe = W._gcEstLoop && W._gcEstLoop.postedEst, L = linked(p).filter(function(x){ return !!_pe && _pe(x.e); }); if (L.length) { L.sort(function(a, b){ return estAt(b).localeCompare(estAt(a)); }); to = 'estimating'; why = 'an estimate was posted for the job (' + estName(L[0]) + ')'; } }   /* patch ESTLOOPALL: Bidding until an estimate is POSTED (a saved draft is not enough) */"
OLD2 = "  if (!W._gcEstLoop || !who().desk || !arr(crm().estimates).length) return 0;"
NEW2 = "  if (!W._gcEstLoop || !who().email || !arr(crm().estimates).length) return 0;   /* patch ESTLOOPALL: every device (phones / Field too) */"


def fix(p, pairs, must):
    src = open(p, encoding='utf-8').read(); out = src; done = 0
    for old, new in pairs:
        if new in out: done += 1; continue
        n = out.count(old)
        if n == 0 and not must: continue
        assert n == 1, (p, n, old[:100])
        out = out.replace(old, new)
    if out != src:
        open(p, 'w', encoding='utf-8').write(out); return True
    return False


ch = fix(path, [(OLD1, NEW1), (OLD2, NEW2)], True)
fix(os.path.join(HERE, 'autostage_block.js'), [(OLD1, NEW1)], False)
fix(os.path.join(HERE, 'patch_ESTLOOP.py'), [(OLD2, NEW2)], False)
print('patched' if ch else 'already patched')
