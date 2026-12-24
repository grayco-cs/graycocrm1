#!/usr/bin/env python3
"""patch CLAIMSEND (owner 12/24): the server decides who sends from claims@ (_lib/claimsend.js). The page: a computer whose person may not send leaves the item for
somebody who may, without using up its tries; "a little later" waits as long as the server says. Idempotent."""
import os, sys
P = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'index.html'); t = open(P, encoding='utf-8', newline='').read()
if 'patch CLAIMSEND' in t: print('CLAIMSEND already patched'); sys.exit(0)
for a, b in [
    ("var obBusy = false, obT = null, SENDER = null;", "var OB_NOTYOU = {};   /* patch CLAIMSEND: the items the server said this person may not send; somebody who may sends them */\nvar obBusy = false, obT = null, SENDER = null;"),
    ("    if (sentLastHour(x.claimId) >= 40) return false; ", "    if (OB_NOTYOU[x.id] || sentLastHour(x.claimId) >= 40) return false; "),
    ("if (!x || x.status === 'sent' || x.status === 'approval' || x.status === 'denied') return; OB.put(", "if (!x || x.status === 'sent' || x.status === 'approval' || x.status === 'denied') return; delete OB_NOTYOU[id]; OB.put("),
    ("    x.tries = num(x.tries) + 1; x.lastTry = nowIso();\n    if (j && j.ok)", "    if (j && (j.notYou || j.wait)) { if (j.notYou) OB_NOTYOU[x.id] = 1; x.status = 'failed'; x.lastError = s(j.error); x.lastTry = nowIso(); x.nextAt = j.wait ? Date.now() + num(j.wait) : 0; return OB.put(x, true); }   /* patch CLAIMSEND: not a failed try */\n    x.tries = num(x.tries) + 1; x.lastTry = nowIso();\n    if (j && j.ok)"),
]:
    if t.count(a) != 1: sys.exit('CLAIMSEND: found %d times: %s' % (t.count(a), a[:70]))
    t = t.replace(a, b)
open(P, 'w', encoding='utf-8', newline='').write(t); print('CLAIMSEND patched')
