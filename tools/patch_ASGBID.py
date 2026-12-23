#!/usr/bin/env python3
"""patch ASGBID: two people assign the same COMMERCIAL lead (a bid) at once — the second page put the winner into the PM slot; on a bid the
person picked is the ESTIMATOR (a PM only after it is won), as the first page saved it. Idempotent."""
import os, sys
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); n = 0
A = "return save(id, function(x){ var f = asEst ? 'estimator' : 'pm'; if (low(x[f])"
B = "return save(id, function(x){ var bid = false; try { bid = !!(W._gcBidRole && W._gcBidRole.isBid(x)) && !s(x.pm); } catch (e) {} var f = asEst || bid ? 'estimator' : 'pm';   /* patch ASGBID: on a bid the pick is the estimator */ if (low(x[f])"
for f in ('index.html', 'tools/leadorigin_ui.js'):
    p = os.path.join(R, f); t = open(p, encoding='utf-8', newline='').read()
    if B in t: continue
    if t.count(A) != 1: sys.exit('ASGBID %s: %d' % (f, t.count(A)))
    open(p, 'w', encoding='utf-8', newline='').write(t.replace(A, B)); n += 1
print('ASGBID patched (%d)' % n if n else 'ASGBID already patched')
