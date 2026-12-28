#!/usr/bin/env python3
"""patch PAYTWO (12/28): a bill paid in full on one computer while a coworker raised its amount said "paid" for the larger amount when the computer was busy for more than 15 seconds: the "paid" of that
payment was written down later than those 15 seconds and counted as a new decision. Now it counts as that payment's own when it was written down together with an amount paid that is not more than the
payment closed. index.html + the word-for-word copy tools/acctstick_tail.js. A second run says "already patched"."""
import os, sys
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SUBS = [("    if (kn && s(E.h) === kn && s(E.at) <= kt && (MONEYF[f] || paySeen(L, f))) return;\n",
 "    if (kn && s(E.h) === kn && (s(E.at) <= kt || (kg > 0 && M.amountPaid && s(M.amountPaid.at) === s(E.at) && parseFloat(M.amountPaid.v) <= kg + 0.005)) && (MONEYF[f] || paySeen(L, f))) return;   /* patch PAYTWO: written down late (a busy computer), still that payment's own \"paid\" */\n"),
 ("  Object.keys(M).forEach(function(f){\n    var E = M[f]; if (!E) return;\n    if (kn &&",
  "  var kg = kn ? parseFloat((arr(r.payHistory).filter(function(h){ return h && s(h.id) === s(r.payFit); })[0] || {}).got) || 0 : 0;\n  Object.keys(M).forEach(function(f){\n    var E = M[f]; if (!E) return;\n    if (kn &&")]
SUBS.append(("  var z = IV().payFit ? IV().payFit(y) : y; if (z !== y) return z;   /* patch PAYFIT */\n",
 """  /* patch PAYTWO: "paid" on it is still the one that payment wrote (or a total worked out from it), no later decision of a person: the rows say what is open */
  var ms = M && M.status, kn = ms && y.payFit && IV().payKnown ? IV().payKnown(y) : '', own = !!kn && low(ms.v) === 'paid' && s(ms.h) === kn && (!!ms.pf || s(ms.at) <= new Date((Date.parse(kn) || 0) + 15000).toISOString());
  var z = IV().payFit ? IV().payFit(y, own) : y; if (z !== y) return z;   /* patch PAYFIT */
"""))
for name in ('index.html', 'tools/acctstick_tail.js'):
    p = os.path.join(R, name); t = open(p, encoding='utf-8', newline='').read()
    if 'patch PAYTWO' in t: print(name + ': already patched'); continue
    for a, b in SUBS:
        if t.count(a) != 1: print('patch_PAYTWO: %s has a place %d times: %s' % (name, t.count(a), a[:80])); sys.exit(1)
        t = t.replace(a, b)
    open(p + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(p + '.tmp', p); print(name + ': patched PAYTWO')
