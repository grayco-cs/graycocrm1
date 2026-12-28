#!/usr/bin/env python3
"""patch TYPEBTN (12/27): a PM opens a job on the computer and starts to type at once (a note, a search). The page-wide watchers wait while a person types,
so "👤 Customer" and "🔗 Portal sign-up link" were not on the page until he stopped (up to 45 s). Both now also look for themselves while somebody types,
at most every 0.7 s, and draw only what is missing. Idempotent. tools/portalsignup_tail.js is the word-for-word copy of the second block."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
NOTE = '/* patch TYPEBTN: the watcher waits while a person types — the button does not */'
A = ("""function start(){ loadCust(); setInterval(function(){ if (!D.hidden) loadCust(); }, 60000); tick();""",
     """D.addEventListener('input', function(){ if (tick.i) return; tick.i = setTimeout(function(){ tick.i = 0; try { jobToolsBtn(); } catch (e) {} }, 700); }, true);   """ + NOTE + "\n")
B = ("""tick();
W._gcPortalSignup = {""",
     """var tyT = 0; D.addEventListener('input', function(){ if (tyT) return; tyT = setTimeout(function(){ tyT = 0; try { decorateJobs(); } catch (e) { warn(e); } }, 700); }, true);   """ + NOTE + "\n")
def do(f, L):
    t = open(f, encoding='utf-8', newline='').read()
    if 'patch TYPEBTN' in t: print('TYPEBTN: already patched', os.path.basename(f)); return
    for a, b in L:
        if t.count(a) != 1: sys.exit('TYPEBTN: %d times: %s' % (t.count(a), a[:80]))
        t = t.replace(a, b + a)
    open(f, 'w', encoding='utf-8', newline='').write(t); print('TYPEBTN: patched', os.path.basename(f))
do(P, [A, B])
if len(sys.argv) < 2: do(os.path.join(here, 'portalsignup_tail.js'), [B])
