#!/usr/bin/env python3
"""patch CLOSENOW (12/28): Punch & closeout on the phone showed the words "Close out the job" with nothing under them for 1 to 2 seconds after the tap (the closeout card is drawn
by a page watcher that waits until the finger rests); on a finished job the card then came in on top and pushed the buttons down. The card is now drawn with the page.
tools/pmfield2_tail.js is updated word for word. Idempotent."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
A = "(foot ? '<div class=\"ft\">' + foot + '</div>' : '');\n  D.body.appendChild(o);\n  return o;\n"
B = "(foot ? '<div class=\"ft\">' + foot + '</div>' : '');\n  D.body.appendChild(o);\n  if (o.querySelector('[data-pmco-pid]')) try { W._gcPmCloseout.paint(false); } catch (e) { warn(e); }   /* patch CLOSENOW: the closeout card with the page, not a second later */\n  return o;\n"
def one(p):
    t = open(p, encoding='utf-8', newline='').read()
    if B in t: print('CLOSENOW: already patched', os.path.basename(p)); return
    if t.count(A) != 1: sys.exit('CLOSENOW: %d places in %s' % (t.count(A), os.path.basename(p)))
    open(p, 'w', encoding='utf-8', newline='').write(t.replace(A, B)); print('CLOSENOW: patched', os.path.basename(p))
one(P)
if len(sys.argv) < 2: one(os.path.join(here, 'pmfield2_tail.js'))
