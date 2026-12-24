#!/usr/bin/env python3
"""Idempotent patch DESIGNPRICE — Admin → Design pricing, the January To-Do, "Rough budget" on a design lead and from the plan builder (owner 2026-12-24).

  python3 tools/patch_DESIGNPRICE.py [index.html]

  1. adds #gc-patch-designprice (= tools/designprice_tail.js, word for word) at the end of the page;
  2. the quick estimate can start with a list of lines (index.html and tools/quickest_tail.js, the same three changes): lines and quantities only,
     prices from the Rate Book / Products as always; the rough budget is shown as one line for comparison and is not saved in the estimate.
Every anchor must occur exactly once, else nothing is written. A second run: "already patched" (the tail is refreshed when its file changed).
"""
import os, sys, re
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
rd = lambda p: open(p, encoding='utf-8', errors='surrogateescape', newline='').read()
def wr(p, t): open(p, 'w', encoding='utf-8', errors='surrogateescape', newline='').write(t)
tail = rd(os.path.join(HERE, 'designprice_tail.js')).rstrip('\n'); assert '</script' not in tail
src = rd(path); QT = os.path.join(HERE, 'quickest_tail.js'); q = rd(QT); src0, q0 = src, q
OPEN = '<script id="gc-patch-designprice">\n'
if OPEN in src:
    a = src.index(OPEN) + len(OPEN); b = src.index('\n</script>', a); src = src[:a] + tail + src[b:]
else:
    src = src.rstrip('\n') + '\n' + OPEN + tail + '\n</script>\n'   # the end of the page ('</body>' only stands inside strings)
SWAPS = [
 ("var dr = ctx.estId ? estById(ctx.estId) : draftOf(pid);", "var dr = ctx.estId ? estById(ctx.estId) : ctx.sections ? null : draftOf(pid);   /* patch DESIGNPRICE: a design's list starts its own estimate */"),
 ("var bk = !dr && !ctx.estId ? keptHere(S.cur.pid, S.cur.leadId) : null;", "var bk = !dr && !ctx.estId && !ctx.sections ? keptHere(S.cur.pid, S.cur.leadId) : null; var dz = arr(ctx.sections).length; if (dz) { S.cur.sections = ctx.sections.map(function(x){ var y = secOf(x); y.lines.forEach(function(l, i){ if (l.i) l.i.q = s(x.lines[i].q); }); return y; }); S.cur.starter = ''; S.cur.rough = s(ctx.rough); fillPrices(S.cur); }"),
 ("autoPrice(S.cur); S.cur.dirty = !!bk; paint();", "autoPrice(S.cur); S.cur.dirty = !!bk || !!dz; paint();"),
 ("""'<div class="pg"><div class="pa"><div class="eaw">' + qeTop(st) + '</div>' +""", """'<div class="pg"><div class="pa"><div class="eaw">' + qeTop(st) + '</div>' + (st.rough ? '<div class="sec" data-qe-rough style="background:#f6f5f1"><b>Rough budget of the design: ' + esc(st.rough) + '</b><br>Only to compare. It is not in this estimate; the prices here come from the Rate Book and Products.</div>' : '') +"""),
]
for old, new in SWAPS:
    for nm in ('src', 'q'):
        t = globals()[nm]
        if new in t: assert t.count(new) == 1; continue
        assert t.count(old) == 1, (nm, old[:60], t.count(old)); globals()[nm] = t.replace(old, new)
if src == src0 and q == q0: print('already patched'); sys.exit(0)
wr(path, src); wr(QT, q); print('patched DESIGNPRICE')
