#!/usr/bin/env python3
"""patch LEADPRIO — Leads opens with priority 10 (most important) first, for everyone (owner 12/14: "Auto default everyone on
Leads to open up with priority 10, most important").

  python3 tools/patch_LEADPRIO.py [index.html]

Every visit (and reload) of Leads — desktop List / Board and the phone list (the same Leads screen) — opens sorted by
priority high → low, then bid due soonest, then newest received; leads with no priority go last. Nothing is hidden.
A remembered "came in through" channel filter no longer narrows the list on open. People can still re-sort while on the
page; the next visit opens on priority again.
A re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()

EDITS = [
    # 1. the open state: priority first for every role (was: soonest due; an estimator newest bid), board / old list too; no remembered channel filter
    ("""  return { _k: uiKey(), v: 'list', who: '', src: '', type: '', stage: '', due: '', un: false, q: '', sort: 'born', dir: -1, open: '', cal: '', classic: false, closed: false, preset: 'all', exp: false, prio: '', role: '',
    k: '', wk: false, d7: false, nc: false, mi: 0, lsort: amEstimator() ? 'born' : 'due', ldir: amEstimator() ? -1 : 1, imp: false, arch: false };   /* an estimator: newest bid first (HOT2), any header re-sorts */""",
     """  return { _k: uiKey(), v: 'list', who: '', src: '', type: '', stage: '', due: '', un: false, q: '', sort: 'prio', dir: -1, open: '', cal: '', classic: false, closed: false, preset: 'all', exp: false, prio: '', role: '',
    k: '', wk: false, d7: false, nc: false, mi: 0, lsort: 'prio', ldir: -1, imp: false, arch: false, ch: '' };   /* patch LEADPRIO: everyone (every role) opens on ⭐ priority 10 first, then bid due soonest, then newest; no remembered channel filter; any header re-sorts until the next visit */"""),
    # 2. the list: equal priority → bid due soonest, then newest received (no priority = last)
    ("""    if (bx || by) return bx && by ? tie(a, b) : bx ? 1 : -1;
    return (x < y ? -1 : x > y ? 1 : 0) * dir || tie(a, b); });""",
     """    var tie2 = k === 'prio' ? function(a, b){ return importance(a.l, b.l) || tie(a, b); } : tie;   /* patch LEADPRIO: same priority → bid due soonest, then newest */
    if (bx || by) return bx && by ? tie2(a, b) : bx ? 1 : -1;
    return (x < y ? -1 : x > y ? 1 : 0) * dir || tie2(a, b); });"""),
]

done = sum(1 for a, b in EDITS if b in src)
if done == len(EDITS):
    print('already patched')
    sys.exit(0)
for a, b in EDITS:
    if b in src:
        continue
    assert src.count(a) == 1, ('anchor count', src.count(a), a[:80])
    src = src.replace(a, b)
open(path, 'w', encoding='utf-8').write(src)
print('LEADPRIO ok')
