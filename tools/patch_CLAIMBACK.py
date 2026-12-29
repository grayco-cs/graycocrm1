#!/usr/bin/env python3
"""patch CLAIMBACK (12/28): the same fault as PHOTOBACK, in the insurance claims list (claim notes, drying readings, claim steps, the program outbox): what a person changed on
a phone with no signal was kept back by FIELDGUARD when the signal returned, and the app was told "saved". A change made within 20 seconds of the person's own tap or
typing now marks the list as changed by a person, so it goes up when the signal is there. What the page changes by itself is kept back as before. Idempotent."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
A = "    var w = persist(); L.markDirty(); if (!quiet) emit();\n    return w.then(function(){ return rec; });"
B = "    try { var fg = window.__gcFG; if (fg && fg.person && fg.lastInput && Date.now() - fg.lastInput < 20000) fg.person(key); } catch (e) {}   /* patch CLAIMBACK */\n" + A
t = open(P, encoding='utf-8', newline='').read(); i = t.index('function Synced(key, kind){') if 'function Synced(key, kind){' in t else t.index('function Synced('); j = t.index("var CL = Synced(", i); b = t[i:j]
if B in b: print('CLAIMBACK: already patched'); sys.exit(0)
if b.count(A) != 1: sys.exit('CLAIMBACK: %d places' % b.count(A))
open(P, 'w', encoding='utf-8', newline='').write(t[:i] + b.replace(A, B) + t[j:]); print('CLAIMBACK: patched')
