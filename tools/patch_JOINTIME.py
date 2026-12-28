#!/usr/bin/env python3
"""patch JOINTIME (12/28, found by the checker's shuffled days, 9030 weak,slow,skew): photos taken while an earlier save was still on its way reach the office.
The phone sends a job on a weak signal; the office saved the same job meanwhile, so the send is put together with the office's copy and tried again, half a minute later. The job put together got the
time of that moment, although it carried only what the phone had when the send began. Three photos taken in between were "older" than it: they stayed on the phone. Now a job put together is 1 ms newer
than the two copies it was made from (as JOBITEMS does it), never newer than something it does not have.
tools/job3_block.html, index.html. Idempotent. usage: python3 tools/patch_JOINTIME.py [dir]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAIRS = [("  o = Object.assign({}, o); o.updatedAt = o.savedAt = new Date(Math.max(Date.now(), at(c) + 1, at(r) + 1)).toISOString();\n", "  o = Object.assign({}, o); o.updatedAt = o.savedAt = new Date(Math.max(at(c), at(r)) + 1).toISOString();   /* patch JOINTIME: not \"now\": a save made while this one was on its way is newer */\n"),
 ("r.updatedAt = r.savedAt = new Date(Math.max(Date.now(), at(c) + 1)).toISOString(); }", "r.updatedAt = r.savedAt = new Date(Math.max(at(c), at(r0), at(b)) + 1).toISOString(); }")]
for name in ('tools/job3_block.html', 'index.html'):
    P = os.path.join(R, name); t = open(P, encoding='utf-8', newline='').read()
    if 'patch JOINTIME' in t: print(name + ': already patched'); continue
    for a, b in PAIRS:
        if t.count(a) != 1: print('patch_JOINTIME: %s has a place %d times: %s' % (name, t.count(a), a[:90])); sys.exit(1)
        t = t.replace(a, b)
    open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print(name + ': patched JOINTIME')
