#!/usr/bin/env python3
"""PICKDRAW: the guard "what you are typing in cannot be rebuilt under you" (__GC_HOLDFORM__) also refused the redraw that the person's own pick asked for:
  - Payroll > Sub check run, office: picking another run date left the list on the old date (an admin has more boxes there and was not hit);
  - Employee Pay: picking another person left the first person's numbers on the screen, and Save wrote them on the person picked;
  - Move Job Schedule: picking another job left the first job's date on the screen.
Now what is drawn by the pick itself goes through, and the run date (drawn a moment later, after a read) says so. Background redraws stay refused.
Changes index.html and tools/adppay_block.js. Idempotent."""
import sys, os
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
if os.path.isdir(p): p = os.path.join(p, 'index.html')
root = os.path.dirname(os.path.abspath(p))
SEL = ("""Run date<br><select id="_srDate" style=\"""", """Run date<br><select id="_srDate" data-gc-selfdraw="1" style=\"""")
HOLD = [("""a card drawn from its own state is not a form being typed in */ if(isField(e.target)){ root=rootOf(e.target); at=Date.now(); arm(root); } }catch(err){}""",
"""a card drawn from its own state is not a form being typed in */ if(isField(e.target)){ root=rootOf(e.target); at=Date.now(); arm(root); picked=e.target; setTimeout(function(){ picked=null; }, 0); } }catch(err){}   /* patch PICKDRAW */"""),
("""  try{ if(e.target && e.target.closest && e.target.closest('[data-gc-selfdraw]')) return;   /* patch SIGNEDREPDRAW: a card""",
"""  try{ if(e.target && e.target.closest && e.target.closest('[data-gc-selfdraw]')){ if(root && root.contains(e.target)){ root=null; at=0; disarm(); } return; }   /* patch SIGNEDREPDRAW: a card"""),
("""/* an outside version too, so the only-you block and this one agree */
var blocks={}, seq=0;
""", """/* an outside version too, so the only-you block and this one agree */
var blocks={}, seq=0, picked=null;   /* patch PICKDRAW: the box being picked right now; what its own pick draws goes through */
"""),
("""  if(window.__GC_MANUAL_SAVE__) return false;             // his own save always goes through
  /* Never hold""", """  if(window.__GC_MANUAL_SAVE__) return false;             // his own save always goes through
  try{ if(picked && node.contains(picked)) return false; }catch(e){}   /* patch PICKDRAW */
  /* Never hold""")]
for f, R, key in ((p, HOLD + [SEL], 'patch PICKDRAW'), (os.path.join(root, 'tools', 'adppay_block.js'), [SEL], SEL[1])):
    t = open(f, encoding='utf-8', newline='').read()
    if key in t: print(f + ' already patched'); continue
    for a, b in R:
        assert t.count(a) == 1, (f, t.count(a), a[:90])
        t = t.replace(a, b)
    open(f, 'w', encoding='utf-8', newline='').write(t); print(f + ' patched')
