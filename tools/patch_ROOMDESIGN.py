#!/usr/bin/env python3
"""patch ROOMDESIGN (owner 12/24): "different styles should be shown to customers and they can pick their colors and designs based off the 3d rendering …
be able to interact with it in the portal". The CRM side: "Let the customer choose" on the job's 3D design sheet, what the customer sent, "Use these
choices". Block gc-patch-portal3d = tools/portal3d_crm.js, word for word. Edited by hand, not by this script: planbuilder/js (roompick, roomchoices,
roomchoiceui, roomthemes …), design3d-core.js, design3d-model.html, design3d-view.js, portal.html, netlify.toml, netlify/functions/portal.js,
_lib/design3d.js, _lib/designpicks.js, _lib/design-ids.json (tools/build_choices.mjs), design-styles.js + _lib/designstyles.js (staff edit the styles).
Tests: tools/tests/test_ROOMPICK_fn.mjs, test_ROOMPICK.mjs, test_DESIGNSTYLES_fn.mjs, test_DESIGNSTYLES.mjs.
Idempotent."""
import os, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, 'index.html')
t = open(p, encoding='utf-8', errors='surrogateescape', newline='').read(); n = 0
blk = '<script id="gc-patch-portal3d">\n' + open(os.path.join(root, 'tools', 'portal3d_crm.js'), encoding='utf-8').read() + '</script>\n'
if blk not in t:
    if '<script id="gc-patch-portal3d">' not in t: sys.exit('ROOMDESIGN: patch PORTAL3D comes first')
    i = t.index('<script id="gc-patch-portal3d">'); t = t[:i] + blk + t[t.index('</script>\n', i) + 10:]; n += 1
# "Have where our employees can edit styles": the design_style card (netlify/functions/_lib/designstyles.js) has its name and icon in Approvals,
# and no "Approve, don't send" button (nothing is ever sent), as on the server (portal.js NOSEND_NO)
for a, b, k in [("KIND = { pchoice_submit:'Customer submitted choices' /*PORTALCHOICES*/,", "KIND = { design_style:'Design style for customers' /*ROOMDESIGN*/, pchoice_submit:'Customer submitted choices' /*PORTALCHOICES*/,", 2),
                ("ICON = { pchoice_submit:'🎨' /*PORTALCHOICES*/,", "ICON = { design_style:'🎨' /*ROOMDESIGN*/, pchoice_submit:'🎨' /*PORTALCHOICES*/,", 1),
                ("selection_sign: 'Selections to sign', pchoice_submit: 'Customer submitted choices',", "selection_sign: 'Selections to sign', design_style: 'Design style for customers', pchoice_submit: 'Customer submitted choices',", 1),
                ("selection_sign: '🎨', pchoice_submit: '🎨',", "selection_sign: '🎨', design_style: '🎨', pchoice_submit: '🎨',", 1),
                ("|sub_contact|announcement|refcredit|refgift)$|^preq_|^mkt|social/;   /* the server's list", "|sub_contact|announcement|refcredit|refgift|design_style)$|^preq_|^mkt|social/;   /* the server's list", 1)]:
    if b in t: continue
    if t.count(a) != k: sys.exit('ROOMDESIGN: anchor not found: ' + a[:60])
    t = t.replace(a, b); n += 1
if n: open(p, 'w', encoding='utf-8', errors='surrogateescape', newline='').write(t)
print('ROOMDESIGN: %d edits' % n if n else 'ROOMDESIGN: already patched')
