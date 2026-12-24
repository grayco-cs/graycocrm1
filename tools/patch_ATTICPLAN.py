#!/usr/bin/env python3
"""patch ATTICPLAN (owner 12/24): "I like this type of proposals for attic build outs can we have the same dialogue and make these in plan builder … Can
we always create htmls and that goes into a spot in portals for the 3d rendering or designs of their project". The CRM side: PlanBuilder's "Make
customer page" is saved with the job as its 3D design (window._gcDesign3D.pages); an earlier page of the same plan is archived and leaves the lists.
Block gc-patch-portal3d = tools/portal3d_crm.js, word for word. Edited by hand, not by this script: planbuilder/js (attic-core, attic3d, atticui,
designpage-core, designpage-ui, designpage-view, app, plan2d, view3d, pbeasy, ebsync), planbuilder/vendor/designpage.js (tools/build_designpage.mjs),
design3d-core.js, netlify/functions/ai-assist.js + _lib/design3d.js + _lib/planwords.js. Tests: tools/tests/test_ATTICPLAN.mjs, test_ATTICPLAN_fn.mjs,
test_ATTICCRM.mjs (in the real CRM page).
Idempotent."""
import os, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, 'index.html')
t = open(p, encoding='utf-8', errors='surrogateescape', newline='').read(); n = 0
CCP = """/* patch ATTICPLAN: a job's CompanyCam photos for a picker outside this screen (PlanBuilder's "From the job"): the server's index only */
function ccPick(jobId){
  var it = itemById(jobId), ids = it ? (it.ccIds && it.ccIds.length ? it.ccIds : [it.ccId || ccIdOf(it.raw)].filter(Boolean)) : [];
  if (!ids.length) return Promise.resolve([]);
  return cixRows(ids).then(function(rows){
    var list = []; ids.forEach(function(id){ var r = rows[id]; if (r) arr(r.ph).forEach(function(x){ var ph = cixPhoto(jobId, x, arr(r.u), null, r.g); if (ph) list.push(ph); }); });
    return cixMerge(list, []);
  }, function(){ return []; });
}
"""
R = [
 ("  try { if (window._gcDocEdit) docs = window._gcDocEdit.currentDocs(docs); } catch (e) {}   /* DOCEDIT: the newest version of an edited paper */\n",
  "  try { if (window._gcDocEdit) docs = window._gcDocEdit.currentDocs(docs); } catch (e) {}   /* DOCEDIT: the newest version of an edited paper */\n  docs = docs.filter(function(d){ return !(d.archived === true && d.design3d); });   /* patch ATTICPLAN: an earlier customer page of a plan is kept, not listed */\n"),
 ("/* one CompanyCam photo's fresh links (its original", CCP + "/* one CompanyCam photo's fresh links (its original"),
 ("askCustomer: askCustomer, psJobPhotos:", "askCustomer: askCustomer, ccPick: ccPick, psJobPhotos:"),
]
for a, b in R:
    if b in t: continue
    if t.count(a) != 1: sys.exit('ATTICPLAN: %d of: %s' % (t.count(a), a[:90]))
    t = t.replace(a, b); n += 1
blk = '<script id="gc-patch-portal3d">\n' + open(os.path.join(root, 'tools', 'portal3d_crm.js'), encoding='utf-8').read() + '</script>\n'
if blk not in t:
    if '<script id="gc-patch-portal3d">' not in t: sys.exit('ATTICPLAN: patch PORTAL3D comes first')
    i = t.index('<script id="gc-patch-portal3d">'); t = t[:i] + blk + t[t.index('</script>\n', i) + 10:]; n += 1
if n: open(p, 'w', encoding='utf-8', errors='surrogateescape', newline='').write(t)
print('ATTICPLAN: %d edits' % n if n else 'ATTICPLAN: already patched')
