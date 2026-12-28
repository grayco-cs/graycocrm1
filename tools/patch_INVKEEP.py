#!/usr/bin/env python3
# patch INVKEEP: an invoice a person just saved is not lost on a slow signal. A background upload that had read the invoice list before the save wrote its older
# list back; the guard for this (_gcNewestMoney, patch MONEYFLOW) only knows records with a save stamp, and the two invoice forms wrote theirs without one.
# The new invoice now carries its stamp from the first write. Nothing else changes. Run twice: "already patched".
import sys
P = 'index.html'
t = open(P, encoding='utf-8', newline='').read()
if 'patch INVKEEP' in t:
    print('already patched'); sys.exit(0)
R = [
 ("      paidDate:status==='paid'?date:undefined, created:today()\n    });\n    invs[invs.length-1]=window._gcSaidSent(",
  "      paidDate:status==='paid'?date:undefined, created:today(),\n      updatedAt:new Date().toISOString()   /* patch INVKEEP: a slow upload's older list never drops it */\n    });\n    invs[invs.length-1]=window._gcSaidSent("),
 ("status:'draft',date:new Date(Date.now()-new Date().getTimezoneOffset()*6e4).toISOString().slice(0,10),createdAt:new Date().toISOString(),recvDate:",
  "status:'draft',date:new Date(Date.now()-new Date().getTimezoneOffset()*6e4).toISOString().slice(0,10),createdAt:new Date().toISOString(),updatedAt:new Date().toISOString() /* patch INVKEEP */,recvDate:"),
]
for a, b in R:
    n = t.count(a)
    if n != 1:
        print('anchor found', n, 'times:', a[:80]); sys.exit(1)
    t = t.replace(a, b)
open(P, 'w', encoding='utf-8', newline='').write(t)
print('patched INVKEEP')
