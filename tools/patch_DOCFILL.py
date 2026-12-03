#!/usr/bin/env python3
"""patch DOCFILL (owner 12/3: "I thought if I upload all documents, contracts etc. it would read them and add contract value etc. in that job").
📄 Post job files: what a contract / customer PO / signed proposal / customer change order states (doc-post.js read.fill — _lib/docpost.js
extract) goes into the job — empty fields filled (↩ Undo for 3 minutes), a different value asked (Use / Keep), change orders added
(signed → counted, unsigned → pending). The helper is tools/docfill_block.html.
index.html:
  · loads the helper next to the other Post job files blocks;
  · postIt (the done card): runs it, and ↩ Undo also takes back the values it put on the job;
  · window._gcPostDoc._setDoc (the paper is marked read, so CONTRACTREAD2 does not read its contract a second time);
  · CONTRACTREAD2's ctTier: a paper Post job files already read is skipped.
The same postIt / export changes go into tools/portaldocs2_block.html (the PORTALDOCS2 source).
Idempotent; every anchor must occur exactly once.   python3 tools/patch_DOCFILL.py [index.html]"""
import os, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, 'index.html')
MARK = 'id="gc-patch-docfill"'
block = open(os.path.join(root, 'tools', 'docfill_block.html'), encoding='utf-8').read().rstrip('\n')

def rep(src, a, b, where):
    n = src.count(a)
    assert n == 1, ('anchor count != 1', where, a[:80], n)
    return src.replace(a, b)

# ── the done card of 📄 Post job files (postIt) — in index.html and in the PORTALDOCS2 block ──
POST = [
  ("""      today(it.name, line.replace(/^✅ /, ''));
      var ub = card.querySelector('[data-gcpd-undo]'), ssId = sg && sg.id, custReq = sg && sg.custReq, gone = false;""",
   """      var fillP = null; try { if (W._gcDocFill && p) fillP = W._gcDocFill.run({ card: card, it: it, m: m, read: read, p: p, rec: rec, docs: all }); } catch (e) {}   /* patch DOCFILL: the paper's values → the job */
      today(it.name, line.replace(/^✅ /, ''));
      var ub = card.querySelector('[data-gcpd-undo]'), ssId = sg && sg.id, custReq = sg && sg.custReq, gone = false;"""),
  ("""          ssId ? post({ action: 'undo', id: ssId }) : null, custReq ? call('portal-sign', { action: 'void', id: custReq }) : null, rt.undo ? rt.undo() : null]).then(function(){
          card.className = 'gcpd-card'; card.innerHTML = '<div data-gcpd-undone>↩ Undone — ' + esc(it.name) + ' is archived and off the portals. Nothing was sent.</div>';""",
   """          ssId ? post({ action: 'undo', id: ssId }) : null, custReq ? call('portal-sign', { action: 'void', id: custReq }) : null, rt.undo ? rt.undo() : null,
          fillP ? Promise.resolve(fillP).then(function(f){ return f && f.undo ? f.undo() : 0; }, function(){ return 0; }) : 0]).then(function(r5){   /* patch DOCFILL: the job's values go back too */
          card.className = 'gcpd-card'; card.innerHTML = '<div data-gcpd-undone>↩ Undone — ' + esc(it.name) + ' is archived and off the portals. Nothing was sent.</div>' + (r5 && +r5[4] > 0 ? '<div class="gcpd-mut" data-gcdf-undone>The job’s values from this paper are back as they were.</div>' : '');"""),
  ("""W._gcPostDoc = { open: open, make: make, files: files, pull: pull, attach: attach, canPost: canPost, _one: one };""",
   """W._gcPostDoc = { open: open, make: make, files: files, pull: pull, attach: attach, canPost: canPost, _one: one, _setDoc: setDoc };   /* patch DOCFILL: _setDoc */"""),
]

def patch_index(src):
    A = '<script src="bigplans-core.js"></script>'
    src = rep(src, A, block + '\n' + A, 'index')
    for a, b in POST:
        src = rep(src, a, b, 'index')
    # CONTRACTREAD2: a paper Post job files already read (its values went through DOCFILL) is not read again
    src = rep(src, """function ctTier(d){
  if (!d || !/^(pdf|docx|xlsx|xls)$/.test(docExt(d))) return 0;""", """function ctTier(d){
  if (!d || !/^(pdf|docx|xlsx|xls)$/.test(docExt(d))) return 0;
  if (d.docFilled === true) return 0;   /* patch DOCFILL: read when it was posted (📄 Post job files) */""", 'index')
    assert src.count(MARK) == 1
    return src

src = open(path, encoding='utf-8').read()
if MARK in src:
    print('already patched')
else:
    src = patch_index(src)
    open(path, 'w', encoding='utf-8').write(src)
    print('patched')

# the PORTALDOCS2 source block (so a re-run of patch_PORTALDOCS.py on a fresh copy carries the same hooks)
bp = os.path.join(root, 'tools', 'portaldocs2_block.html')
bsrc = open(bp, encoding='utf-8').read()
if 'patch DOCFILL' not in bsrc:
    for a, b in POST:
        bsrc = rep(bsrc, a, b, 'portaldocs2_block')
    open(bp, 'w', encoding='utf-8').write(bsrc)
    print('block patched')
