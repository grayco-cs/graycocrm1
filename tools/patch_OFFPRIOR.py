#!/usr/bin/env python3
"""patch OFFPRIOR (12/28, found by the checker's shuffled days): a payment that was taken off does not come back as "Received before this list was kept".
B took a $52 payment off a bill in the same second A recorded $46 on it. A's new total ($98, still with the $52) reached B before A's payment lines did. The join saw $98 with only $46 of lines and
made a "received before" line of the rest: exactly the $52 that had just been taken off. The bill said $98 paid, on every computer. Now a rest that is exactly payments that were taken off is an
older total, not money nobody knows. A rest that is anything else still gets its line. onesource-core.js. Idempotent. usage: python3 tools/patch_OFFPRIOR.py [dir]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAIRS = [
 ("function joinPays(win, other){\n",
  """/* patch OFFPRIOR: is this rest exactly one or more of the payments that were taken off? then it is an older total, not money from before the list */
function offRest(rest, off){
  var sums = [0]; off.slice(0, 10).forEach(function(x){ var a = payAmt(x); if (a > 0) sums = sums.concat(sums.map(function(t){ return t + a; })); });
  return sums.some(function(t){ return t > 0 && Math.abs(t - rest) < 0.005; });
}
function joinPays(win, other){
"""),
 ("if (!wLive.length && !invPaid(win) && was > sum + 0.004) rows =", "if (!wLive.length && !invPaid(win) && was > sum + 0.004 && !offRest(was - sum, vAll)) rows ="),
]
for name in ('onesource-core.js',):
    P = os.path.join(R, name); t = open(P, encoding='utf-8', newline='').read()
    if 'patch OFFPRIOR' in t: print(name + ': already patched'); continue
    for a, b in PAIRS:
        if t.count(a) != 1: print('patch_OFFPRIOR: %s has a place %d times: %s' % (name, t.count(a), a[:90])); sys.exit(1)
        t = t.replace(a, b)
    open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print(name + ': patched OFFPRIOR')
