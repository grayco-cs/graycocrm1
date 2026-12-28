#!/usr/bin/env python3
"""patch OLDPRIOR (12/28, found by the checker's browser round 2 with one computer on yesterday's page): a "Received before this list was kept" line that a page left open from before the release invents after
a payment was taken off is not taken over. $200 was taken off a bill, $150 was paid: the old page added $50 "earlier" to get back to its old total of $200, and every other page took that line as money received.
Dropped only when just one of the two copies has the line, and it and the payments still there make exactly the total from before a payment was taken off (offTotal). A line both copies have, or any other amount, stays.
onesource-core.js. Idempotent. usage: python3 tools/patch_OLDPRIOR.py [dir]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = "    return Math.abs(sumRows(of) - payAmt(e.x)) > 0.004; });\n  return out.map(function(e){ return e.x; });\n}"
B = """    if (Math.abs(sumRows(of) - payAmt(e.x)) <= 0.004) return false;
    /* patch OLDPRIOR: a line an old page invented to get back to the total from before a payment was taken off */
    var rest = out.filter(function(f){ return f !== e && !payDead(f.x); }).map(function(f){ return f.x; }), offs = Object.keys(m).filter(function(k){ return !out.some(function(f){ return f.k === k; }); }).map(function(k){ return m[k]; });
    return !offTotal(payAmt(e.x) + sumRows(rest), rest, offs); });
  return out.map(function(e){ return e.x; });
}"""
P = os.path.join(R, 'onesource-core.js'); t = open(P, encoding='utf-8', newline='').read()
if 'patch OLDPRIOR' in t: print('onesource-core.js: already patched'); sys.exit(0)
if t.count(A) != 1: print('patch_OLDPRIOR: the place %d times' % t.count(A)); sys.exit(1)
open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t.replace(A, B)); os.replace(P + '.tmp', P); print('onesource-core.js: patched OLDPRIOR')
