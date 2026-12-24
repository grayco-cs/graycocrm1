#!/usr/bin/env python3
"""JOBTILESLATE — a job opened on the phone while the CRM is still loading keeps no tiles folded away.

Patch JOBINFO shows every tile of the job page, but only on a job page opened after it has arrived. On a slow phone the job is open first:
its tiles (📝 Updates & notes …) stayed under "➕ More for this job" until the job was opened again. Now JOBINFO tidies the page that is
already open, once. index.html and tools/jobinfo_block.html. A second run says "already patched"."""
import os, sys
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
A = "install(); [1500, 6000, 20000].forEach(function(ms){ later(install, ms); });\n"
B = A + "try { var openNow = D.getElementById('_gcJobDash'); if (openNow && !openNow.classList.contains('gcji-dash')) decorateDash(openNow.getAttribute('data-gcfp')); } catch (e) { oops(e); }   /* patch JOBTILESLATE: a job opened before this part had arrived */\n"
done = 0
for f in ('index.html', 'tools/jobinfo_block.html'):
    p = os.path.join(ROOT, f); s = open(p, encoding='utf-8', newline='').read()
    if B in s: continue
    if s.count(A) != 1: sys.exit('%s: the place: found %d times' % (f, s.count(A)))
    open(p, 'w', encoding='utf-8', newline='').write(s.replace(A, B)); done = 1
print('patched' if done else 'already patched')
