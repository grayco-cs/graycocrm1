#!/usr/bin/env python3
"""patch PORTAL3D (owner 12/23): "3d designs should be in portal if there is one made … If there isn't one don't show the button but if there is we
need to be able to attach the pdf or attach the html so they can use the rendering from html." The CRM side: 🧊 on the job's 🏠 Portal card opens one
sheet (add, see it, take off, use one already in the documents, the plan builder's model); an attached .html ticked in 📄 What the customer sees is a
3D design too. Block gc-patch-portal3d = tools/portal3d_crm.js. Edited by hand, not by this script: design3d-core.js, design3d-view.js,
design3d-frame.html, design3d-model.html, planbuilder/js/catalog-look.js (tools/build_catalog_look.mjs), portal.html, portal-sw.js, netlify.toml,
_headers, netlify/functions/portal.js + _lib/design3d.js. Tests: tools/tests/test_PORTAL3D.mjs, test_PORTAL3D_fn.mjs. Idempotent."""
import os, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, 'index.html')
t = open(p, encoding='utf-8', errors='surrogateescape', newline='').read(); n = 0
R = [
 ("  post: openPost, docs: openDocs, card: buildCard,\n", "  post: openPost, docs: openDocs, card: buildCard,\n  d3: { proj: proj, me: me, api: api, sheet: sheet, toast: toast, jobDocs: jobDocs, addJobDoc: addJobDoc, saveDoc: saveDoc, saveProject: saveProject },   /* patch PORTAL3D */\n"),
 ("ib('docs', '📄', 'Documents & Google Docs', false) +\n", "ib('docs', '📄', 'Documents & Google Docs', false) + (window._gcPortalEd && window._gcPortalEd.can(p.id) ? ib('d3', '🧊', '3D design', false) : '') +   /* patch PORTAL3D */\n"),
 ("    if (q === 'docs') return openDocs(pid);\n", "    if (q === 'docs') return openDocs(pid);\n    if (q === 'd3') { if (window._gcDesign3D) window._gcDesign3D.open(pid); return; }   /* patch PORTAL3D */\n"),
 ("    var on = autoShown(d);\n    return '<label style=\"display:flex;align-items:center;gap:10px;border-top", "    var d3 = window._gcDesign3D && window._gcDesign3D.isOne(d), on = d3 && d.design3d ? window._gcDesign3D.on(d) : autoShown(d);   /* patch PORTAL3D: an attached 3D page is their 3D design */\n    return '<label style=\"display:flex;align-items:center;gap:10px;border-top"),
 ("color:#55626F\">' + esc(d.cat || '') + '</span></span>' +\n      (window._gcDocEdit", "color:#55626F\">' + esc(d3 ? '🧊 3D design' : d.cat || '') + '</span></span>' +\n      (window._gcDocEdit"),
 ("      var d = docs.find(function(x){ return String(x.id) === id; });\n      /* an older file still held", "      var d = docs.find(function(x){ return String(x.id) === id; });\n      if (d && window._gcDesign3D && window._gcDesign3D.isOne(d)) { try { await window._gcDesign3D.tick(pid, d, on); d.design3d = { on: on }; } catch (e) { cb.checked = !on; lab.textContent = !on ? 'Customer sees it' : 'Hidden'; toast('Could not save it. Try again.', '#92400e'); } return; }   /* patch PORTAL3D */\n      /* an older file still held"),
 ("      await saveDoc(id, function(q){ q.portalShare = on; if (on) { q.portalLive = true;", "      await saveDoc(id, function(q){ if (on && q.design3d) q.design3d = null; /* patch PORTAL3D: a paper again */ q.portalShare = on; if (on) { q.portalLive = true;"),
]
for a, b in R:
    if b in t: continue
    if t.count(a) != 1: sys.exit('PORTAL3D: %d of: %s' % (t.count(a), a[:90]))
    t = t.replace(a, b); n += 1
blk = '<script id="gc-patch-portal3d">\n' + open(os.path.join(root, 'tools', 'portal3d_crm.js'), encoding='utf-8').read() + '</script>\n'
if blk not in t:
    if '<script id="gc-patch-portal3d">' in t:
        i = t.index('<script id="gc-patch-portal3d">'); t = t[:i] + blk + t[t.index('</script>\n', i) + 10:]
    else: t = t.rstrip('\n') + '\n' + blk
    n += 1
if n: open(p, 'w', encoding='utf-8', errors='surrogateescape', newline='').write(t)
print('PORTAL3D: %d edits' % n if n else 'PORTAL3D: already patched')
