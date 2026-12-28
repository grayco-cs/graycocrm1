#!/usr/bin/env python3
"""patch OFFLABEL2 (12/28, found by the checker's shuffled days 20108 and 21009): the other way round of OFFLABEL: a bill with a part payment on it does not keep saying "approved" or "sent".
The same payment was taken off on two computers while a new one was recorded: the amounts were right ($59 paid, the rest open), only the word stayed "approved". Now it says part paid.
Only when a payment was taken off that bill before, or its own history has the recorded payment, and the totals already count exactly the payments on it; no amount changes.
tools/acctstick_tail.js, index.html. Idempotent. usage: python3 tools/patch_OFFLABEL2.py [dir]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = "  if (Math.abs(ap + ob - A) > 0.005 || !(ap < t - 0.005 ||"
B = "  if (Math.abs(ap + ob - A) < 0.005 && Math.abs(ap - t) < 0.005 && (arr(r.voidedPayments).length || (I.payKnown && I.payKnown(r))) && /^(approved|sent)$/.test(low(r.status))) return Object.assign({}, r, { status: 'partial' });   /* patch OFFLABEL2: the amounts are right, only the word was left */\n" + A
for name in ('tools/acctstick_tail.js', 'index.html'):
    P = os.path.join(R, name); t = open(P, encoding='utf-8', newline='').read()
    if 'patch OFFLABEL2' in t: print(name + ': already patched'); continue
    if t.count(A) != 1: print('patch_OFFLABEL2: %s has the place %d times' % (name, t.count(A))); sys.exit(1)
    open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t.replace(A, B)); os.replace(P + '.tmp', P); print(name + ': patched OFFLABEL2')
