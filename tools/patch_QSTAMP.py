#!/usr/bin/env python3
"""patch_QSTAMP.py — a person puts a sub's bill on its job (or corrects the bill): the approval entry gets a new time stamp.
Without one it kept the stamp the cloud already had; while the automatic accounting check ran (up to 3 minutes in which ACCTSTICK
takes no change for a person's) the two copies tied, the cloud's won, and the match stayed on that one computer.
Run: python3 tools/patch_QSTAMP.py [index.html]   (a second run says "already patched")"""
import glob, os, sys
MARK = '/* patch QSTAMP */'
NOW = ', updatedAt: new Date().toISOString() '
PAIRS = [
  ("_officeMatchedBy:(localStorage.getItem('grayco_user')||'office') }) : x; });",
   "_officeMatchedBy:(localStorage.getItem('grayco_user')||'office')" + NOW + "}) : x; });   " + MARK, 1),
  ("Object.assign({}, a, { pid: pid, pmName: s(a.pmName) || s(p && p.pm) }) : a; })",
   "Object.assign({}, a, { pid: pid, pmName: s(a.pmName) || s(p && p.pm)" + NOW + "}) : a; })", 2),
  ("desc: v.desc || a.desc, sub: v.sub || a.sub }) : a; }); localStorage.setItem('gc_sub_approvals'",
   "desc: v.desc || a.desc, sub: v.sub || a.sub" + NOW + "}) : a; }); localStorage.setItem('gc_sub_approvals'", 1),
  ("          decidedBy: who,\n          kickedBackToPm: (!approve && amAdmin) ? true : false\n",
   "          decidedBy: who, updatedAt: new Date().toISOString(),\n          kickedBackToPm: (!approve && amAdmin) ? true : false\n", 1),
]
f = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
t = open(f, encoding='utf-8').read()
if MARK in t: print('already patched'); sys.exit(0)
for a, b, n in PAIRS:
    c = t.count(a)
    if c != n: sys.exit('patch QSTAMP: expected %d, found %d: %s' % (n, c, a[:70]))
    t = t.replace(a, b)
open(f, 'w', encoding='utf-8').write(t)
for p in glob.glob(os.path.join(os.path.dirname(os.path.abspath(__file__)), '*.js')):   # word-for-word copies
    s = open(p, encoding='utf-8').read(); u = s
    for a, b, n in PAIRS: u = u.replace(a, b)
    if u != s: open(p, 'w', encoding='utf-8').write(u); print('copy updated:', os.path.basename(p))
print('patched')
