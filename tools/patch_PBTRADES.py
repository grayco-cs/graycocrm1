#!/usr/bin/env python3
"""Idempotent patch PBTRADES (owner 12/15): "In estimate builder make sure we can draft every single trade from a simple plan set
floor plan drawing with even pencil."

index.html
  · tools/pbtrades_block.js appended (word for word; an earlier version of the block is replaced by it): window._gcPBMANUAL
    .draftAll — PlanBuilder's "📤 Send to Estimate Builder — all trades" makes ONE draft estimate with a section per trade (the
    line category = the trade, in the 14 trades' order) through patch PBMANUAL's own newEstimate / addLines (draftTrade, one
    draft per trade, stays for an older PlanBuilder page). Sending again updates the same draft and ARCHIVES its earlier
    PlanBuilder lines (est.pbTradeArchived); a locked estimate is never changed.
    Quantities only from the drawing + setup answers, "Needs info" lines at $0, labor "Sub needed", prices only from the Rate
    Book / Products ("price needed" otherwise). Roles, not names (canEstimate).
Usage: python3 tools/patch_PBTRADES.py [index.html]
"""
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '<script id="gc-patch-pbtrades">'
BLOCK = open(os.path.join(ROOT, 'tools', 'pbtrades_block.js'), encoding='utf-8').read()
assert BLOCK.startswith(MARK)
if MARK in src:
    # an earlier version of the block is replaced by this one, word for word (same place); the same one: nothing to do
    assert src.count(MARK) == 1, 'PBTRADES block twice'
    i = src.index(MARK); j = src.index('</script>', i) + len('</script>')
    want = BLOCK.rstrip('\n')
    if src[i:j] == want:
        print('PBTRADES: already patched'); sys.exit(0)
    src = src[:i] + want + src[j:]
    open(path, 'w', encoding='utf-8').write(src)
    print('PBTRADES: block updated'); sys.exit(0)
assert '<script id="gc-patch-pbmanual">' in src, 'PBTRADES needs patch PBMANUAL'
if not src.endswith('\n'):
    src += '\n'
src += BLOCK if BLOCK.endswith('\n') else BLOCK + '\n'
open(path, 'w', encoding='utf-8').write(src)
print('PBTRADES: patched')
