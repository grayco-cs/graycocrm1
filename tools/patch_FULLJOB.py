#!/usr/bin/env python3
"""patch FULLJOB (12/28): "Open the full job page" at the bottom of a job on the phone showed the Projects list instead of the job (the desktop page was asked to open the
job a quarter of a second after the list started to draw; a phone needs longer). The job is asked for again until it is on the screen, for 6 seconds at most, and
never after the person went somewhere else. tools/phonejob.js is updated word for word. Idempotent."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
A = "  try { if (typeof W._navToJob === 'function') W._navToJob(p.id); else { if (W._setView) W._setView('projects'); if (W._openJobDetail) W._openJobDetail(p); } } catch (e) { warn(e); }\n}"
B = """  try { if (typeof W._navToJob === 'function') W._navToJob(p.id); else { if (W._setView) W._setView('projects'); if (W._openJobDetail) W._openJobDetail(p); } } catch (e) { warn(e); }
  /* patch FULLJOB: the list came first on a slow phone and the job never opened: asked again until it is there */
  var at = FULL.at, n = 0, stop = 0; D.addEventListener('pointerdown', function(){ stop = 1; }, { capture: true, once: true });
  (function again(){ later(function(){ var j = deskJob(); if (stop || FULL.at !== at || !FULL.pid || (j && j.p && s(j.p.id) === s(p.id)) || ++n > 8) return; FULL.gone = 0;
    try { if (W._openJobDetail) W._openJobDetail(proj(pid) || p); } catch (e) { warn(e); } again(); }, 700); })();
}"""
def one(p):
    t = open(p, encoding='utf-8', newline='').read()
    if B in t: print('FULLJOB: already patched', os.path.basename(p)); return
    if t.count(A) != 1: sys.exit('FULLJOB: %d places in %s' % (t.count(A), p))
    open(p, 'w', encoding='utf-8', newline='').write(t.replace(A, B)); print('FULLJOB: patched', os.path.basename(p))
one(P)
if len(sys.argv) < 2: one(os.path.join(here, "phonejob.js"))
