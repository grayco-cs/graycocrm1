#!/usr/bin/env python3
"""patch_PROFQUIET.py [index.html] — __GC_PATCH_PROFQUIET__ — 👤 My Profile of somebody who sees no money (superintendent, Assistant PM, field).
The page showed them "Billed (my jobs) —", "Collected —" and a whole Commission table with only "—" in it: it looks broken, and it is not for them. These boxes are
left out for them, as on the home page (patch DASHQUIET). Open jobs, approvals and the vehicle stay. Everybody else: no change.
Test: tools/tests/test_PROFQUIET_fn.mjs. A second run prints "already patched"."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
if '__GC_PATCH_PROFQUIET__' in src:
    print('already patched'); sys.exit(0)

def rep(old, new):
    global src
    assert src.count(old) == 1, (old[:90], src.count(old)); src = src.replace(old, new)

rep("  var html = '<div class=\"gcx10-kpis\">' + k(n.openJobs != null ? n.openJobs : '—', 'Open jobs') + k(usd0(n.billed), 'Billed (my jobs)')",
    "  var nm = false; try { nm = !!(W._gcSeesMoney && W._gcSeesMoney.no && W._gcSeesMoney.no()); } catch (e) {}   /* __GC_PATCH_PROFQUIET__: no money boxes full of dashes for people who see no money */\n"
    "  var html = '<div class=\"gcx10-kpis\">' + k(n.openJobs != null ? n.openJobs : '—', 'Open jobs') + (nm ? '' : k(usd0(n.billed), 'Billed (my jobs)')")
rep("k(usd0(n.collectedMonth), 'Collected this month') +\n", "k(usd0(n.collectedMonth), 'Collected this month')) +\n")
rep("  html += '<h3>💵 Commission</h3>' + (com ?", "  if (!nm) html += '<h3>💵 Commission</h3>' + (com ?")
open(path, 'w', encoding='utf-8').write(src)
print('patched')
