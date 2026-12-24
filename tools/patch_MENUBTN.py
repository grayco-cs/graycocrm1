#!/usr/bin/env python3
"""patch MENUBTN (12/23): the 💎 Menu button could be missing from the phone's bottom bar for a long time after the app opened. It was made by one
look 0.7 s after loading, and Field mode is turned on by another timer at the same moment: whichever came first decided it, the next look was 15 s
or more later. Now it is also made whenever the phone Home opens. Test: tools/tests/test_PHONEUI.mjs ("the 🎤 / 💎 buttons are part of the bottom
bar"). Idempotent."""
import os, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, 'index.html')
R = [
 ("  setInterval(addFieldHub,15000); setTimeout(addFieldHub, 700);\n", "  setInterval(addFieldHub,15000); setTimeout(addFieldHub, 700); window._gcAddFieldHub = addFieldHub;   /* patch MENUBTN: the phone Home asks too */\n"),
 ("  lastSig = ''; render(true); tabs(); setOn(); pullFset();\n", "  lastSig = ''; render(true); tabs(); setOn(); pullFset(); try { if (W._gcAddFieldHub) W._gcAddFieldHub(); } catch (e) {}   /* patch MENUBTN */\n"),
]
t = open(p, encoding='utf-8', errors='surrogateescape', newline='').read(); n = 0
for a, b in R:
    if b in t: continue
    if t.count(a) != 1: sys.exit('MENUBTN: %d of: %s' % (t.count(a), a[:90]))
    t = t.replace(a, b); n += 1
if n: open(p, 'w', encoding='utf-8', errors='surrogateescape', newline='').write(t)
print('MENUBTN: %d edits' % n if n else 'MENUBTN: already patched')
