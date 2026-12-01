#!/usr/bin/env python3
"""patch BPBTNS (owner 12/1, the empty 📐 Plan sets card): "keep the buttons but delete the explanation here and put the buttons up
there by Email, Head(er), Generate Proposal and have them all look in line".

index.html already carries patch BIGPLANS (<script id="gc-patch-bigplans"> = tools/bigplans_block.js as released in r57). This swaps
that script's body for the current tools/bigplans_block.js:
  · ⬆ Upload plan set and 📦 Archive job (admins / the office) move into the job's top button row, before ✏️ Edit Project;
  · the "400-page plan sets, 300 MB – 2 GB …" line and "No big plan sets on this job." are gone; the card shows only when there is
    something in it (uploads, plan sets, lost / closed notices, the size-limit steps, the archive panel); the automatic-move setting
    shows only with plan sets on the job;
  · every button in that row (and ✉️ E-mail by the PO) is one size: 36 px, 13 px bold, 8 px corners, centred; wraps on a phone.
Every anchor is asserted to occur exactly once. Usage: python3 tools/patch_BPBTNS.py [repo root]
"""
import sys, os
ROOT = sys.argv[1] if len(sys.argv) > 1 else '.'
if ROOT.endswith('index.html'): ROOT = os.path.dirname(ROOT) or '.'
def load(rel): return open(os.path.join(ROOT, rel), encoding='utf-8').read()
def save(rel, s): open(os.path.join(ROOT, rel), 'w', encoding='utf-8').write(s)

html = load('index.html')
block = load('tools/bigplans_block.js')
assert '</script' not in block.lower()
assert 'gc-bp-topcss' in block and '400-page plan sets, 300 MB' not in block, 'tools/bigplans_block.js is not the BPBTNS version'
OPEN = '<script id="gc-patch-bigplans">\n'
assert html.count(OPEN) == 1, 'anchor found %d times: %r' % (html.count(OPEN), OPEN)
a = html.index(OPEN) + len(OPEN)
b = html.index('</script>\n', a)
old = html[a:b]
assert 'gc-bp-topcss' not in old, 'already applied'
assert old.count("h += '<div style=\"color:#64748b;font-size:12px;margin-top:2px\">400-page plan sets, 300 MB") == 1, 'not the r57 BIGPLANS block'
assert old.count('W._gcBigPlans = {') == 1
html = html[:a] + block + html[b:]
save('index.html', html)
print('patched index.html (bigplans block %+d bytes)' % (len(block) - len(old)))
