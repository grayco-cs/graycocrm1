#!/usr/bin/env python3
"""patch OFFLABEL (12/28, found by the checker's shuffled day 14263): a bill whose payments were all taken off does not keep saying "part paid".
Three payments were recorded and taken off again on two computers, one of them without signal: the amounts were right (nothing paid, everything open), only the word "part paid" stayed. Now it goes back to
what it was (approved, or sent), the way a single take-off does it. Only when nothing is paid, everything is open and a payment was taken off; a "part paid" set by hand is left alone.
tools/acctstick_tail.js, index.html. Idempotent. usage: python3 tools/patch_OFFLABEL.py [dir]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAIRS = [("  return ap > 0.004 && Math.abs(ap + ob - A) < 0.005 && I.offTotal(ap, [], off) ? Object.assign(",
          "  var word = Math.abs(ap) < 0.005 && low(r.status) === 'partial';   /* patch OFFLABEL: nothing paid, all open, only the word was left */\n  return Math.abs(ap + ob - A) < 0.005 && (word || (ap > 0.004 && I.offTotal(ap, [], off))) ? Object.assign(")]
for name in ('tools/acctstick_tail.js', 'index.html'):
    P = os.path.join(R, name); t = open(P, encoding='utf-8', newline='').read()
    if 'patch OFFLABEL' in t: print(name + ': already patched'); continue
    for a, b in PAIRS:
        if t.count(a) != 1: print('patch_OFFLABEL: %s has a place %d times' % (name, t.count(a))); sys.exit(1)
        t = t.replace(a, b)
    open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print(name + ': patched OFFLABEL')
