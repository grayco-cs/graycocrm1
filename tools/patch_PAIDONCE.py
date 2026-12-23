#!/usr/bin/env python3
"""patch PAIDONCE (12/23): a part payment of more than half was read as paid in full. window._gcInvIsPaid added amountPaid and the payment
rows together (they are the same money written two ways), and _gcReconcilePaid then stamped the invoice paid. Now: the larger of the two.
And (owner 12/23) the photo of a check is optional when the check is written down (paidchecks.js). Idempotent."""
import re, sys
p = 'index.html'; t = open(p, encoding='utf-8').read()
old = """  var got=n(inv.paidAmt||inv.amountPaid||inv.received);
  if(Array.isArray(inv.payments)) got+=inv.payments.reduce(function(s,p){ return s+n(p&&(p.amt||p.amount)); },0);
  return amt>0 && got>=amt-0.005;"""
new = """  var got=n(inv.paidAmt||inv.amountPaid||inv.received);
  if(Array.isArray(inv.payments)) got=Math.max(got, inv.payments.reduce(function(s,p){ return s+n(p&&(p.amt||p.amount)); },0));   /* patch PAIDONCE: the same money, never added together */
  return amt>0 && got>=amt-0.005;"""
if new in t: print('PAIDONCE: already patched'); sys.exit(0)
print('places', t.count(old)); assert t.count(old) >= 1
t = t.replace(old, new); open(p, 'w', encoding='utf-8').write(t); print('PAIDONCE: patched')
