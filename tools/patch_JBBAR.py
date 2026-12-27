#!/usr/bin/env python3
"""patch JBBAR (12/27): on the phone the 📊 Job board stayed on top after a tap on the bottom bar (🏠 Home, My Jobs, More …): the bar takes the page away, and the
board's own redraw put it straight back, so every tap looked dead until "‹ Back". A board that somebody took away counts as closed, and a tap on the bar closes it.
tools/jobboard.js holds the same lines. Idempotent."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
R = [("function openSheet(pid){ S.sheet = true;", "function openSheet(pid){ S.sheet = true; S.up = false;"),
     ("    sh = D.createElement('div'); sh.id = 'gc-jb-sheet';", "    S.up = true; sh = D.createElement('div'); sh.id = 'gc-jb-sheet';"),
     ("    if (S.sheet) { sheetPaint(); return; }\n", "    if (S.sheet && S.up && !D.getElementById('gc-jb-sheet')) { S.sheet = false; S.card = ''; S.focus = ''; }   /* patch JBBAR: taken away by the bottom bar = closed */\n    if (S.sheet) { sheetPaint(); return; }\n"),
     ("/* field mode: \"📊 Job board\" next to the home's \"My Schedule ›\" */\n", "W.addEventListener('click', function(e){ if (S.sheet && e.target && e.target.closest && e.target.closest('#gc-fh-tabs')) closeSheet(); }, true);   /* patch JBBAR: the bottom bar goes there, the board does not stay on top */\n/* field mode: \"📊 Job board\" next to the home's \"My Schedule ›\" */\n")]
for f in (P, os.path.join(here, 'jobboard.js')):
    t = open(f, encoding='utf-8', newline='').read(); n = os.path.basename(f)
    if 'patch JBBAR' in t: print('JBBAR: already patched ' + n); continue
    for a, b in R:
        if t.count(a) != 1: sys.exit('JBBAR: %d times in %s: %s' % (t.count(a), n, a[:60]))
        t = t.replace(a, b)
    open(f, 'w', encoding='utf-8', newline='').write(t); print('JBBAR: patched ' + n)
