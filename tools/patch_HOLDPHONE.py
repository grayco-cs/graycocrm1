#!/usr/bin/env python3
"""patch HOLDPHONE (12/27): On hold (also Bidding, Estimating, Lost) picked on the phone, under Job info, changed the job only: its coming visits stayed on the
schedule, with their reminders, while the same change on the computer holds them (patch SCHEDHOLD). The phone now does the same; Active puts them back.
tools/jobinfo_block.html holds the same line. Idempotent."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
A = "        toast(to === 'active' ? '✅ Job marked Active' : 'Status: ' + stLabel(to));\n"
B = "        try { if (to === 'active') { if (W._gcSchedBack) W._gcSchedBack(pid); } else if (to !== 'completed' && to !== 'approved' && W._gcSyncScheduleToStatus) W._gcSyncScheduleToStatus(pid, to); } catch (x) { oops(x); }   /* patch HOLDPHONE: the coming visits are held / come back, as on the computer */\n"
for f in (P, os.path.join(here, 'jobinfo_block.html')):
    t = open(f, encoding='utf-8', newline='').read(); n = os.path.basename(f)
    if 'patch HOLDPHONE' in t: print('HOLDPHONE: already patched ' + n); continue
    if t.count(A) != 1: sys.exit('HOLDPHONE: %d times in %s' % (t.count(A), n))
    open(f, 'w', encoding='utf-8', newline='').write(t.replace(A, A + B)); print('HOLDPHONE: patched ' + n)
