#!/usr/bin/env python3
"""patch LEADHIDE — the Leads hub is never hidden with the classic list under it (a blank Leads page).

The hub (#gc-leads-hub) hides the classic lead table by giving its bordered box the class gcl-classic-body (display:none).
Before the classic table has drawn, the hub stands before the Leads tab's first block and marks THAT block as the classic
body (owner 11/19 fallback). Two things went wrong with that mark (seen in the LEADCOLS test, about one run in three):
  · React reuses that block: once the table draws, the same <div> becomes the wrapper that holds the hub AND the table, so the
    whole hub (toolbar, list, ⋯ More) was display:none — a blank Leads page until a reload;
  · the first block could be one of ours (the 📥 lead digest, #gc-ldi), which then stayed hidden for good.
Now the mark goes only on a block that does not hold the hub, the fallback never marks one of our own blocks (they carry an
id), and once the real classic box is there (pipelineWrap) any older mark is taken off every other block.
Idempotent: run it again and nothing changes. Usage: python3 tools/patch_LEADHIDE.py [index.html]"""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
MARK = '/* __GC_PATCH_LEADHIDE__ */'

OLD = "  var pw = pipelineWrap() || (a.id !== 'gc-la-set' ? a : null); if (pw && !pw.classList.contains('gcl-classic-body')) pw.classList.add('gcl-classic-body');"
NEW = ("  var rpw = pipelineWrap(), pw = rpw || (!a.id ? a : null); if (pw && pw.contains(hub)) pw = null;   " + MARK + "\n"
       "  if (pw && !pw.classList.contains('gcl-classic-body')) pw.classList.add('gcl-classic-body');\n"
       "  [].forEach.call(D.querySelectorAll('.gcl-classic-body'), function(x){ if (x !== pw && (rpw || x.contains(hub) || x.id)) x.classList.remove('gcl-classic-body'); });   /* patch LEADHIDE: an older mark (React reused the block) comes off */")

t = open(path, encoding='utf-8').read()
if MARK in t:
    print('LEADHIDE: already patched'); sys.exit(0)
c = t.count(OLD)
if c != 1:
    print('LEADHIDE: anchor found %d times' % c); sys.exit(1)
t = t.replace(OLD, NEW)
open(path, 'w', encoding='utf-8').write(t)
print('LEADHIDE: applied')
