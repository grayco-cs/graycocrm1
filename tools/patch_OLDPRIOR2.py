#!/usr/bin/env python3
"""patch OLDPRIOR2 (12/28, second half of OLDPRIOR; the checker's browser round 2 with one computer on yesterday's page, then that page reloaded): the line an old page invented also goes when this computer had
taken it over a moment before it heard that the payment was taken off (one copy knows it, the other does not yet), and a computer that does not have the line sends the bill back to the office with its next normal push
(as PAYKEEP does for a missing payment, ten times at most, no timer, no request of its own). Else the office's copy kept "$200 paid" for good, also after the old page was reloaded.
A line both copies have while both know what was taken off stays.
onesource-core.js, index.html. Idempotent. usage: python3 tools/patch_OLDPRIOR2.py [dir]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAIRS = {
 'onesource-core.js': [
  ("function joinRows(invId, first, second, marks, at2){", "function joinRows(invId, first, second, marks, at2, news){   /* news (patch OLDPRIOR2): only one of the two copies knows a payment was taken off */"),
  ("if (!/^PRIOR[-_]/.test(e.k) || (inA[e.k] && inB[e.k])) return true; var there", "var two = inA[e.k] && inB[e.k]; if (!/^PRIOR[-_]/.test(e.k) || (two && !news)) return true; var there"),
  ("    if (Math.abs(sumRows(of) - payAmt(e.x)) <= 0.004) return false;\n", "    if (!two && Math.abs(sumRows(of) - payAmt(e.x)) <= 0.004) return false;\n"),
  ("rows = joinRows(id, wR, oR, marks, other.__at);", "kW = marksOf(id, wV), kO = marksOf(id, oV), rows = joinRows(id, wR, oR, marks, other.__at, Object.keys(marks).some(function(k){ return !kW[k] || !kO[k]; }));"),
 ],
 'index.html': [
  ("    for(i = 0; i < mine.length; i++){\n      r = mine[i]; if(!r || !Array.isArray(r.payHistory) || !(x = c[String(r.id)])",
   """    var pl = function(z){ return (z && Array.isArray(z.payments) ? z.payments : []).filter(function(q){ return q && /^PRIOR[-_]/.test(String(q.id)) && q.status !== 'void'; }); };   /* patch OLDPRIOR2: the office's copy has the line an old page invented, this one does not: send it */
    for(i = 0; i < mine.length; i++){ r = mine[i]; x = r && c[String(r.id)]; if(!x || !Array.isArray(r.voidedPayments) || !r.voidedPayments.length || !pl(x).length || pl(r).length || I.isDead(x) || I.isDead(r)) continue; k = r.id + '|prior'; if((_gcsvPayTries[k] = (_gcsvPayTries[k] || 0) + 1) <= 10) hit = true; }
    for(i = 0; i < mine.length; i++){
      r = mine[i]; if(!r || !Array.isArray(r.payHistory) || !(x = c[String(r.id)])"""),
 ]}
for F in PAIRS:
    P = os.path.join(R, F); t = open(P, encoding='utf-8', newline='').read()
    if 'patch OLDPRIOR2' in t: print(F + ': already patched'); continue
    for a, b in PAIRS[F]:
        if t.count(a) != 1: print('patch_OLDPRIOR2: %s: a place %d times: %s' % (F, t.count(a), a[:90])); sys.exit(1)
        t = t.replace(a, b)
    open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print(F + ': patched OLDPRIOR2')
