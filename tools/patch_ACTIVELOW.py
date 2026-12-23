#!/usr/bin/env python3
"""patch ACTIVELOW: a working job's status is "active" (lower case); "Active" is only the mark of an imported customer (patch JOBACTIVE). Two of our
own screens wrote "Active" on real jobs — 🛠 Maintenance (make-ready / visit → a job) and 🧾 Data → Fix — so those jobs were missing from the
job lists of Accounting (expenses, checks, invoices). They write "active" now, and those lists also take a job already saved the old way.
Idempotent."""
import os, re, sys
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); n = 0
def rd(f): return open(os.path.join(R, f), encoding='utf-8', newline='').read()
def wr(f, t): open(os.path.join(R, f), 'w', encoding='utf-8', newline='').write(t)
W1 = ("id: 'MT' + Date.now().toString(36), status: 'Active',", "id: 'MT' + Date.now().toString(36), status: 'active' /* patch ACTIVELOW */,")
W2 = ("var STATUSES = ['bidding', 'approved', 'Active', 'on_hold', 'completed', 'lost'];", "var STATUSES = ['bidding', 'approved', 'active' /* patch ACTIVELOW */, 'on_hold', 'completed', 'lost'];")
for f, L in (('index.html', (W1, W2)), ('tools/mainttab.js', (W1,)), ('tools/datafull.js', (W2,))):
    t = rd(f); o = t
    for a, b in L:
        if b in t: continue
        if t.count(a) != 1: sys.exit('ACTIVELOW %s: %d of %s' % (f, t.count(a), a[:50]))
        t = t.replace(a, b)
    if t != o: wr(f, t); n += 1
t = rd('index.html')
if 'window._gcLiveSt =' not in t:
    A = "async function loadProjs(){\n"
    if t.count(A) != 1: sys.exit('ACTIVELOW loadProjs')
    t = t.replace(A, "/* patch ACTIVELOW: the job's status for a list — a real job saved as \"Active\" counts as active; an imported customer does not */\nwindow._gcLiveSt = function(p){ var s = String((p && p.status) || ''); return s === 'Active' && String(p.source || '').toLowerCase() !== 'quickbooks' && !p.qbId && !p.qbCustomerId ? 'active' : s; };\n" + A)
    i = t.index('window._gcLiveSt ='); i0 = t.rfind('\n', 0, max(0, i - 60000)); L = t.split('\n'); c = 0
    for k, x in enumerate(L):
        if 41000 <= k <= 53000 and len(x) < 600:
            y = re.sub(r"(\[[^\[\]]{0,90}'active'[^\[\]]{0,90}\]|\bbillable)\.includes\((\w+)\.status\)", r"\1.includes(window._gcLiveSt?window._gcLiveSt(\2):\2.status)", x)
            if y != x: L[k] = y; c += 1
    if c != 14: sys.exit('ACTIVELOW lists: %d' % c)
    wr('index.html', '\n'.join(L)); n += 1
print('ACTIVELOW patched (%d)' % n if n else 'ACTIVELOW already patched')
