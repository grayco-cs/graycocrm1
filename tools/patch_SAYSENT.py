#!/usr/bin/env python3
"""patch SAYSENT (12/28): after a save on My Schedule with no signal the phone said "the office sees it on the Desk", though it was only on this phone. With no signal it now says
so: it is on this phone and goes to the office by itself. With a signal the words stay. Also in tools/phonesimple.js. Idempotent. usage: python3 tools/patch_SAYSENT.py [index.html | dir]"""
import os, sys
here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
p = sys.argv[1] if len(sys.argv) > 1 else here
d = p if os.path.isdir(p) else os.path.dirname(os.path.abspath(p))
OLDSIG = "(navigator.onLine === false || (W.__gcSyncBackoff"   # the first form of this patch: a stand-in page without a navigator stopped on it
NOSIG = "((W.navigator && W.navigator.onLine === false) || (W.__gcSyncBackoff && W.__gcSyncBackoff.failStreak > 0))"
A1 = "' work days' : '') + ' · the office sees it on the Desk.' : '📅 ' + (x ? 'Saved' : 'Added to your schedule') + ' · the office sees it on the Desk.');"
B1 = "' work days' : '') + sentTx : '📅 ' + (x ? 'Saved' : 'Added to your schedule') + sentTx);"
T1 = "    toast(kind === 'work' ? '🛠 On the schedule'"
V1 = "    var sentTx = " + NOSIG + " ? ' · no signal: it is on this phone and goes to the office by itself.' : ' · the office sees it on the Desk.';   /* patch SAYSENT */\n"
A2 = "'Saved — on your schedule', 'The office sees it on the Desk.');"
B2 = "'Saved — on your schedule', " + NOSIG + " ? 'No signal: it is on this phone and goes to the office by itself.' : 'The office sees it on the Desk.');   /* patch SAYSENT */"
B2 = B2.replace("   /* patch SAYSENT */", "/* patch SAYSENT */")
def do(f, both):
    if not os.path.exists(f): return
    t = open(f, encoding='utf-8', newline='').read()
    if 'patch SAYSENT' in t and OLDSIG in t:
        open(f, 'w', encoding='utf-8', newline='').write(t.replace(OLDSIG, NOSIG[:NOSIG.index('(W.__gcSyncBackoff')] + '(W.__gcSyncBackoff')); print(os.path.basename(f) + ': patched'); return
    if 'patch SAYSENT' in t: print(os.path.basename(f) + ': already patched'); return
    if both:
        assert t.count(A1) == 1 and t.count(T1) == 1, (t.count(A1), t.count(T1)); t = t.replace(A1, B1).replace(T1, V1 + T1)
    assert t.count(A2) == 1, t.count(A2); t = t.replace(A2, B2)
    open(f, 'w', encoding='utf-8', newline='').write(t); print(os.path.basename(f) + ': patched')
do(os.path.join(d, 'index.html') if os.path.isdir(p) else p, True)
do(os.path.join(d, 'tools', 'phonesimple.js'), False)
