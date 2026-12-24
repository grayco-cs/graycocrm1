#!/usr/bin/env python3
"""STARTTAG (12/24): on a computer that shows the phone-style home, the folded "Start here" tag lay on "All jobs ›" and "Open ›". It now sits in the middle
of the top line, between the name and the buttons, and is not drawn over an open job page (the phone does the same since NEWPERSON2). Idempotent."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
t = open(p, encoding='utf-8', newline='').read()
A = "    t.onclick = function(){ if (!html) return; t.onclick = null; t.removeAttribute('data-gc-welcome-folded');"
N = """    if (!phone && !D.getElementById('gc-starttag-css2')) { var st2 = D.createElement('style'); st2.id = 'gc-starttag-css2'; st2.textContent = 'html:not(._fieldmode):has(#_gcJobPick.gc-fh) #_gcHelpWelcome[data-gc-welcome-folded]{top:12px!important;bottom:auto!important;right:auto!important;left:50%!important;transform:translateX(-50%)}html:not(._fieldmode):has(#_gcJobDash) #_gcHelpWelcome[data-gc-welcome-folded]{display:none!important}'; D.head.appendChild(st2); }   /* patch STARTTAG */
"""
if N in t: print('STARTTAG: already patched'); sys.exit(0)
if t.count(A) != 1: sys.exit('STARTTAG: found %d times' % t.count(A))
open(p, 'w', encoding='utf-8', newline='').write(t.replace(A, N + A)); print('STARTTAG: patched')
