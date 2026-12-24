#!/usr/bin/env python3
"""patch ROOMDESIGN (owner 12/24): "different styles should be shown to customers and they can pick their colors and designs based off the 3d rendering …
be able to interact with it in the portal". The CRM side: "Let the customer choose" on the job's 3D design sheet, what the customer sent, "Use these
choices". Block gc-patch-portal3d = tools/portal3d_crm.js, word for word. Edited by hand, not by this script: planbuilder/js (roompick, roomchoices,
roomchoiceui, roomthemes …), design3d-core.js, design3d-model.html, design3d-view.js, portal.html, netlify.toml, netlify/functions/portal.js,
_lib/design3d.js, _lib/designpicks.js, _lib/design-ids.json (tools/build_choices.mjs). Tests: tools/tests/test_ROOMPICK_fn.mjs, test_ROOMPICK.mjs.
Idempotent."""
import os, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, 'index.html')
t = open(p, encoding='utf-8', errors='surrogateescape', newline='').read(); n = 0
blk = '<script id="gc-patch-portal3d">\n' + open(os.path.join(root, 'tools', 'portal3d_crm.js'), encoding='utf-8').read() + '</script>\n'
if blk not in t:
    if '<script id="gc-patch-portal3d">' not in t: sys.exit('ROOMDESIGN: patch PORTAL3D comes first')
    i = t.index('<script id="gc-patch-portal3d">'); t = t[:i] + blk + t[t.index('</script>\n', i) + 10:]; n += 1
if n: open(p, 'w', encoding='utf-8', errors='surrogateescape', newline='').write(t)
print('ROOMDESIGN: %d edits' % n if n else 'ROOMDESIGN: already patched')
