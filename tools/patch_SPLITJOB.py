#!/usr/bin/env python3
"""patch SPLITJOB (12/22, found by test_ACCTJOB B14): "Split into its own job" is a person's decision, so the duplicate-job question is not asked about it
(the work order was marked as moved while the new job was still waiting for an answer). index.html + tools/acctjob_tail.js. Run twice = already patched."""
import os
H = os.path.dirname(os.path.abspath(__file__))
OLD = "j = AJ.splitJob(p, w, { at: at, by: m.name });\n"
NEW = "j = AJ.splitJob(p, w, { at: at, by: m.name });\n  j._dupOk = true;   /* patch SPLITJOB: its own job on purpose */\n"
for f in (os.path.join(H, '..', 'index.html'), os.path.join(H, 'acctjob_tail.js')):
    t = open(f, encoding='utf-8').read()
    if NEW in t: print('SPLITJOB already patched', os.path.basename(f)); continue
    assert t.count(OLD) == 1, (f, t.count(OLD))
    open(f, 'w', encoding='utf-8').write(t.replace(OLD, NEW)); print('SPLITJOB patched', os.path.basename(f))
