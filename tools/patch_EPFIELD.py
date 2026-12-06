#!/usr/bin/env python3
"""Idempotent patch EPFIELD (on top of EPAHUD / PAPERS / QUIET): the "Needs you · 📑 papers to send" card on GrayCo Field home
shows on every phone home again (the office's "not sent 2+ business days — office" rows, the admin's "— admins" rows).

Found by test_PAPERS (weekly sweep): EPAHUD paints that card from its 2.5 s tick. QUIET (223c40f, 11/23) lists EPAHUD among the
desk-only scripts, so on a phone, while Field home is on screen, that tick is skipped — and the card was never painted unless
something else happened to call it (a PM's job papers did; the office's and the admin's home never got it).
Now EPAHUD also repaints the card every 6 s, ONLY while Field home is on screen (a slow timer: QUIET leaves timers over 5 s alone;
the paint does nothing when the card has not changed — its signature check). No cloud reads, nothing else runs from it.
Usage: python3 tools/patch_EPFIELD.py [index.html]   (also keeps tools/epahud_tail.js, the EPAHUD source block, in step)
"""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__))
MARK = '/* __GC_PATCH_EPFIELD__'
OLD = "SI.call(W, tick, 2500); ST.call(W, tick, 1500);\n"
NEW = OLD + (MARK + " (tools/patch_EPFIELD.py): QUIET skips the 2.5 s tick above while GrayCo Field home is on a phone, and that tick "
             "paints Field home's \"Needs you · 📑 papers\" card — so it is repainted here every 6 s (a slow timer QUIET leaves alone), "
             "only while Field home is on screen; an unchanged card is not touched */\n"
             "SI.call(W, function(){ try { if (signedIn() && D.querySelector('#_gcJobPick.gc-fh .fh-wrap')) fieldPaint(); } catch (e) {} }, 6000);\n")
def patch(p):
    t = open(p, encoding='utf-8').read()
    if MARK in t:
        print('EPFIELD: already patched ' + os.path.basename(p)); return
    assert t.count(OLD) == 1, (p, t.count(OLD))
    open(p, 'w', encoding='utf-8').write(t.replace(OLD, NEW))
    print('EPFIELD: patched ' + os.path.basename(p))
patch(sys.argv[1] if len(sys.argv) > 1 else 'index.html')
patch(os.path.join(HERE, 'epahud_tail.js'))
