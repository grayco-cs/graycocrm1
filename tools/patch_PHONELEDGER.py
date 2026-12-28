#!/usr/bin/env python3
"""patch PHONELEDGER (12/28, shuffled days 30016 and 30020): what a person decided or typed on a phone reaches the office also when it goes up late.

What happened: a phone sends a shared list only shortly after a tap or typing (gc-patch-fieldguard: machines do not write from phones). The record of people's decisions (gc_decisions)
is read, joined and sent; on a weak signal the reading fails and it goes up a minute later. The guard then took it for a machine's upload, dropped it and answered "saved". The page read
back, saw it missing, tried again: every 3 seconds, for ever. When the office saved the same bill meanwhile, the word or approval from the phone was gone everywhere.

Now, when the office's copy lacks something this phone has decided, the upload is marked as a person's (the guard's own door: __gcFG.person). Nothing else goes up from phones.
index.html and the word-for-word copy tools/acctstick_tail.js. Run twice: "already patched"."""
import sys
MARK = '/* patch PHONELEDGER */'
A = "    DIRTY = false; SENDING = true; var ok = false, stop = typeof W.AbortController === 'function'"
B = "    try { if (W.__gcFG && W.__gcFG.person && lacks(c.v && c.v.d)) W.__gcFG.person(KEY); } catch (e) {}   " + MARK + "\n" + A
for P in ('index.html', 'tools/acctstick_tail.js'):
    s = open(P, encoding='utf-8', newline='').read()
    if MARK in s: print(P + ': already patched'); continue
    n = s.count(A)
    if n != 1: print('PHONELEDGER: %s: place found %d times, nothing changed' % (P, n)); sys.exit(1)
    open(P, 'w', encoding='utf-8', newline='').write(s.replace(A, B)); print(P + ': patched')
