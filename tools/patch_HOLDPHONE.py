#!/usr/bin/env python3
"""patch HOLDPHONE (12/27): On hold (also Bidding, Estimating, Lost) picked on the phone, under Job info or in ✏️ Update job, changed the job only: its coming visits stayed on the
schedule, with their reminders, while the same change on the computer holds them (patch SCHEDHOLD). The phone now does the same; Active puts them back.
tools/jobinfo_block.html holds the same line. Idempotent."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
A = "        toast(to === 'active' ? '✅ Job marked Active' : 'Status: ' + stLabel(to));\n"
B = "        try { if (to === 'active') { if (W._gcSchedBack) W._gcSchedBack(pid); } else if (to !== 'completed' && to !== 'approved' && W._gcSyncScheduleToStatus) W._gcSyncScheduleToStatus(pid, to); } catch (x) { oops(x); }   /* patch HOLDPHONE: the coming visits are held / come back, as on the computer */\n"
A2 = "    q.updatedBy = me;\n  })).catch(function(e){ warn(e); });\n  /* the % goes through"
B2 = "    q.updatedBy = me;\n  })).then(function(r){ try { var c1 = W._gcStCode(stage), c0 = W._gcStCode(was); if (r !== false && c1 !== c0) { if (c1 === 'active') { if (W._gcSchedBack) W._gcSchedBack(s(p.id)); } else if (!/^(completed|approved)$/.test(c1) && W._gcSyncScheduleToStatus) W._gcSyncScheduleToStatus(s(p.id), c1); } } catch (x) { warn(x); } return r; })   /* patch HOLDPHONE */\n    .catch(function(e){ warn(e); });\n  /* the % goes through"
for f, R in ((P, [('Job info', A, A + B), ('✏️ Update job', A2, B2)]), (os.path.join(here, 'jobinfo_block.html'), [('Job info', A, A + B)])):
    t = t0 = open(f, encoding='utf-8', newline='').read(); n = os.path.basename(f)
    for w, a, b in R:
        if b in t: continue
        if t.count(a) != 1: sys.exit('HOLDPHONE: %s: %d times in %s' % (w, t.count(a), n))
        t = t.replace(a, b)
    if t == t0: print('HOLDPHONE: already patched ' + n)
    else: open(f, 'w', encoding='utf-8', newline='').write(t); print('HOLDPHONE: patched ' + n)
