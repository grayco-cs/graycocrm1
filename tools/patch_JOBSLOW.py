#!/usr/bin/env python3
"""patch JOBSLOW (12/28, found by the checker's shuffled day 24005; live has it too): the job list is not sent over a colleague's note when reading the office's copy takes longer than 12 seconds.
JOBREAD holds the list when the office's copy cannot be read. When the answer was only slow (over 12 s) and this page had read the list before, the list still went up whole, and a note another person had just
put on a job was gone everywhere but on that person's phone. Now the page combines with the last copy it really read, and the upload counts only when nobody saved since; else it is held and goes up on the next
try. A late answer is kept for that next try, so a slow line is not held for good.
index.html. Idempotent. usage: python3 tools/patch_JOBSLOW.py [dir]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAIRS = [
 ("function freshCloud(nf, self, url){\n", "var LASTREAD = null, LASTUSED = null;   /* patch JOBSLOW: the last copy of the job list really read here; used at most once in place of a late answer */\nfunction freshCloud(nf, self, url){\n"),
 ("if(Array.isArray(v)) v.gcAt = ra; return Array.isArray(v) ? v : null; }),", "if(Array.isArray(v)) v.gcAt = ra; if(Array.isArray(v) && ra) LASTREAD = v; return Array.isArray(v) ? v : null; }),"),
 ("res(window._gcJob3 && !window._gcJob3.state().seen ? 'slow' : null); }", "if(!window._gcJob3) return res(null); if(LASTREAD && LASTREAD !== LASTUSED) return res(LASTUSED = LASTREAD); res('slow'); }"),
]
P = os.path.join(R, 'index.html'); t = open(P, encoding='utf-8', newline='').read()
if 'patch JOBSLOW' in t: print('index.html: already patched'); sys.exit(0)
for a, b in PAIRS:
    if t.count(a) != 1: print('patch_JOBSLOW: a place %d times: %s' % (t.count(a), a[:110])); sys.exit(1)
    t = t.replace(a, b)
open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print('index.html: patched JOBSLOW')
