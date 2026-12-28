#!/usr/bin/env python3
"""patch PAYSUM (12/28): a bill with part payments: one person takes a payment off while another one, whose payment his page does not have yet, records one. Both right payment lines were on the bill,
but the totals kept beside them ("still open", "paid so far") and sometimes the word (approved / partial) stayed as the first page had them, for everybody. Most screens add up the lines; a few read
the kept totals. Now, when the lines say more was paid than the kept totals, the totals follow the lines, and the saved decisions with them, so no page puts the old ones back.
tools/acctstick_tail.js and index.html (the same words). Idempotent. usage: python3 tools/patch_PAYSUM.py [dir]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAIRS = [
 ("/* the invoice with every payment fact on it; the entry older pages read follows */\n",
  """/* patch PAYSUM: the kept totals of a part paid bill say less than its payment lines (two people at once): they follow the lines. Fully paid, void and refunds: never touched here */
function paySums(r){
  var I = IV(); if (!I || !I.rows || I.paid(r) || I.isDead(r)) return r; var L = I.rows(r), A = I.amount(r), t = 0, num = function(v){ return Number(v) || 0; }; if (!L.length || !(A > 0)) return r;
  for (var i = 0; i < L.length; i++) { var a = num(L[i].amount != null && L[i].amount !== '' ? L[i].amount : L[i].amt); if (a < 0) return r; t += a; } t = Math.round(t * 100) / 100;
  if (!(t > 0.004) || t > A - 0.005 || r.openBalance == null || r.openBalance === '') return r; var ob = num(r.openBalance), ap = num(r.amountPaid);
  if (!(ap < t - 0.005) || Math.abs(ap + ob - A) > 0.005) return r;   /* only totals that agree with each other and leave a line out */
  var o = Object.assign({}, r, { amountPaid: t, partialPaid: t, openBalance: Math.round((A - t) * 100) / 100 }); if (/^(approved|sent|)$/.test(low(r.status))) o.status = 'partial'; return o;
}
/* the invoice with every payment fact on it; the entry older pages read follows */
"""),
 ("  var M = DL.invs && DL.invs[id], E = M && M.payments;\n  if (E && canon(E.v) !== canon(arr(y.payments))) { var at0",
  """  var M = DL.invs && DL.invs[id], E = M && M.payments, sm = paySums(y);
  if (sm !== y) { if (y === r) sm.updatedAt = new Date((Date.parse(s(r.updatedAt)) || Date.now()) + 1).toISOString(); y = sm;   /* patch PAYSUM */
    if (M) ['amountPaid', 'partialPaid', 'openBalance', 'status'].forEach(function(f){ if (!M[f] || canon(M[f].v) === canon(y[f])) return; var ta = nowIso(), h = M[f].h; if (ta <= s(M[f].at)) ta = new Date((Date.parse(s(M[f].at)) || 0) + 1).toISOString(); M[f] = entry(y[f], ta, s(M[f].by), M[f].src); if (h !== undefined) M[f].h = h; M[f].pf = 1; n++; }); }
  if (E && canon(E.v) !== canon(arr(y.payments))) { var at0""")]
for name in ('tools/acctstick_tail.js', 'index.html'):
    P = os.path.join(R, name); t = open(P, encoding='utf-8', newline='').read()
    if 'patch PAYSUM' in t: print(name + ': already patched'); continue
    for a, b in PAIRS:
        if t.count(a) != 1: print('patch_PAYSUM: %s has a place %d times: %s' % (name, t.count(a), a[:90])); sys.exit(1)
        t = t.replace(a, b)
    open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print(name + ': patched PAYSUM')
