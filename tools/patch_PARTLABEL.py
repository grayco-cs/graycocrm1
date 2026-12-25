#!/usr/bin/env python3
"""patch PARTLABEL (12/25): two copies of one part-paid invoice with the same payments, one says "partial", the other "overdue" or "sent" (its own sweep read the list just before
the payment): together they are "partial". Before, the copy with the payment history could put "overdue" back over "partial" and it stayed so everywhere (the money was right).
Usage: python3 tools/patch_PARTLABEL.py ."""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(R, 'onesource-core.js'); t = open(P, encoding='utf-8', newline='').read()
if 'patch PARTLABEL' in t: print('onesource-core.js: already patched'); sys.exit(0)
A = "  win = joinHist(win, other);   /* patch PAYKEEP */\n  var y = joinPays(win, other),"
B = "  var said = [win, other];\n  win = joinHist(win, other);   /* patch PAYKEEP */\n  var y = partLabel(joinPays(win, other), said),"
F = """/* patch PARTLABEL (12/25): the same payments on both copies, one says part paid, the other overdue or sent: part paid */
function partLabel(y, said){
  if (!/^(overdue|sent|viewed)$/.test(low(y.status))) return y; var sum = sumRows(payRows(y)); if (!(sum > 0.004) || sum > invAmount(y) - 0.005) return y;
  return said.some(function(c){ return low(c.status) === 'partial' && Math.abs(sumRows(payRows(c)) - sum) < 0.005; }) ? Object.assign({}, y, { status: 'partial', updatedAt: stampAfter(stampOf(said[0]), stampOf(said[1])) || y.updatedAt }) : y;
}
function joinInv(win, other){
"""
for a, b in ((A, B), ("function joinInv(win, other){\n", F)):
    if t.count(a) != 1: print('patch_PARTLABEL: a place was found %d times' % t.count(a)); sys.exit(1)
    t = t.replace(a, b)
open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print('onesource-core.js: patched PARTLABEL')
