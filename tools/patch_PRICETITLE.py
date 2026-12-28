#!/usr/bin/env python3
"""patch PRICETITLE (night test 12/28): the first monthly price check put "Monthly prices: 0 changed (0 up, 0 down) — review" on the owners' To-Do and in
the bell while 33 new prices waited: it reads as nothing to do. The title now counts the new prices and the ones without a price too.
index.html and its word-for-word copy tools/patch_PBEST.block.js.   python3 tools/patch_PRICETITLE.py [index.html]   a second run says "already patched" """
import sys, os
H = os.path.dirname(os.path.abspath(__file__)); F = sys.argv[1] if len(sys.argv) > 1 else os.path.join(H, '..', 'index.html')
R = [("') + ': ' + (up.length + dn.length) + ' changed (' + up.length + ' up, ' + dn.length + ' down) — review';\n",
      "') + ': ' + ([up.length + dn.length ? (up.length + dn.length) + ' changed (' + up.length + ' up, ' + dn.length + ' down)' : '', nw ? nw + ' new' : '', gone ? gone + ' with no price now' : ''].filter(Boolean).join(', ') || pend.length + ' to look at') + ' — review';   /* patch PRICETITLE: 33 new prices are not \"0 changed\" */\n"),
     ("  if (nw) bits.push(nw + ' with no price yet');\n", "  if (nw) bits.push(nw + ' had no price before');\n")]
for p in (F, os.path.join(H, 'patch_PBEST.block.js')):
    s = open(p, encoding='utf-8').read()
    if 'patch PRICETITLE' in s: print('already patched ' + os.path.basename(p)); continue
    for a, b in R:
        if s.count(a) != 1: sys.exit('PRICETITLE: found ' + str(s.count(a)) + ' times in ' + p + ': ' + a[:80])
        s = s.replace(a, b)
    open(p, 'w', encoding='utf-8').write(s); print('patched ' + os.path.basename(p))
