#!/usr/bin/env python3
"""TODOMINE (owner 12/28: "i should only have my jobs, pms have their own jobs"): a To-Do on a job is on its PM's list, not on an Admin's or another PM's.
The rule is tools/todomine_block.js, word for word in the page. Needs TODOOPEN, TODOLESS and TODOCLEAR first. Idempotent."""
import pathlib, sys
R = pathlib.Path(__file__).resolve().parent.parent; h = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else R / 'index.html'; x0 = x = h.read_text()
assert 'patch TODOCLEAR' in x, 'run patch_TODOCLEAR.py first'
B = (R / 'tools/todomine_block.js').read_text().strip(); A, E = '/* ── patch TODOMINE (tools/todomine_block.js', '/* ── /TODOMINE ── */'; assert B.startswith(A) and B.endswith(E)
if A in x: i = x.index(A); j = x.index(E, i) + len(E); x = x[:i] + B + x[j:]
else: a = "/* ═══ BUILD: read, auto-complete"; assert x.count(a) == 1; x = x.replace(a, B + "\n" + a)
C = '/* patch TODOMINE */'
L = [
 ("['prog', srcProgGate], ", "['prog', srcProgGate], ['mine', srcMine] " + C + ", "),
 ("    g.sub = g.subTexts.join(' · ');\n    if (m2 && m2.snooze", "    ownIt(g, me);   " + C + "\n    g.sub = g.subTexts.join(' · ');\n    if (m2 && m2.snooze"),
 ("(rolls[g.roll] = rolls[g.roll] || []).push(g); });", "{ var rk = g.roll + (g.own ? '@' + g.own : ''); (rolls[rk] = rolls[rk] || []).push(g); } });   " + C),
 ("    var l = rolls[k]; if (l.length < 3) return;\n", "    var l = rolls[k], own = l[0].own || ''; if (l.length < 3) return; if (own) k = k.split('@')[0];   " + C + "\n"),
 ("p = { key: 'roll:' + k, src: 'roll'", "p = { key: 'roll:' + k + (own ? '@' + own : ''), own: own, src: 'roll'"),
 ("due: l.reduce(function(a, x){ return x.due && (!a || x.due < a) ? x.due : a; }, ''), who: [], vis: l[0].vis", "due: l.reduce(function(a, x){ return x.due && (!a || x.due < a) ? x.due : a; }, ''), who: own && own !== 'office' ? [own] : [], vis: l[0].vis"),
 ("var mr = metaGet('roll:' + k), p =", "var mr = metaGet('roll:' + k + (own ? '@' + own : '')), p ="),
 ("g.visible = g.vis === 'who' ? g.mine :", "g.visible = g.vis === 'office' ? isOffice() : g.vis === 'who' ? g.mine :"),
 ("rows(l, 'tm:' + k), !!k && l.length > 6,", "rows(l, 'tm:' + k), !!k,"),
]
for a, b in L:
    if b in x: continue
    assert x.count(a) == 1, (x.count(a), a[:140]); x = x.replace(a, b)
if x == x0: print('TODOMINE: already patched')
else: h.write_text(x); print('TODOMINE: patched')
