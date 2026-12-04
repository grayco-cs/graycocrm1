#!/usr/bin/env python3
"""patch ZIPMATCH — the 📦 ZIP import finds the job from file names like "GrayCo_RRP_..._Des_Arc (1).pdf" and from the PDF text
(owner 12/4: "if names are in the document it should definitely match but read the pdfs and match them correctly by address
customer name po project etc").

  python3 tools/patch_ZIPMATCH.py [index.html]

The new code is tools/zipmatch_part.js: it replaces placeByPath in <script id="gc-patch-zipimp"> (patch ZIPIMPORT), the PDF step of
autoPlace uses it, and a "needs a job" row lists the tied jobs as one-tap picks. Afterwards tools/zipimport_tail.js is rewritten to
the page's patched script body, so patch ZIPSCHED (which puts that file back into the page) stays "already patched".
Each anchor must occur exactly once; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '/*ZIPMATCH*/'
if MARK in src:
    print('already patched')
    sys.exit(0)
part = open(os.path.join(HERE, 'zipmatch_part.js'), encoding='utf-8').read().rstrip('\n')
assert '</script' not in part.lower(), 'no </script> inside the patch'
assert part.count(MARK) == 1

open_tag = '<script id="gc-patch-zipimp">\n'
assert src.count(open_tag) == 1, ('ZIPIMPORT script', src.count(open_tag))
a = src.index(open_tag) + len(open_tag)
b = src.index('\n</script>', a)
blk = src[a:b]

def rep(text, old, new, what):
    assert text.count(old) == 1, (what, text.count(old))
    assert src.count(old) == 1, (what + ' (whole page)', src.count(old))
    return text.replace(old, new)

# 1. placeByPath → the ZIPMATCH matcher (word runs, open jobs first, PDF text helper, one-tap picks)
OLD_PLACE = """/* folders (deepest first, then the ZIP's name), then the file name, then the whole path */
function placeByPath(path, zipName){
  var seg = s(path).split('/').filter(Boolean), file = seg.pop() || '', base = file.replace(/\\.[a-z0-9]{1,5}$/i, '');
  var dirs = seg.slice().reverse(); if (zipName) dirs.push(s(zipName).replace(/\\.zip$/i, ''));
  var amb = null;
  for (var i = 0; i < dirs.length; i++) { var r = match(dirs[i]); if (r.pid) return { pid: r.pid, how: 'folder “' + dirs[i] + '” (' + r.why + ')' }; if (r.cands && !amb) amb = { cands: r.cands, at: 'folder “' + dirs[i] + '”' }; }
  var f = match(base); if (f.pid) return { pid: f.pid, how: 'file name (' + f.why + ')' };
  if (f.cands && !amb) amb = { cands: f.cands, at: 'file name' };
  var all = match(dirs.concat([base]).join(' / ')); if (all.pid) return { pid: all.pid, how: 'folder + file name (' + all.why + ')' };
  return amb ? { amb: amb } : {};
}
"""
blk = rep(blk, OLD_PLACE, part + '\n', 'placeByPath')

# 2. autoPlace: the PDF text — PO / address / job name / customer / word runs; a file-name tie narrowed by the text
OLD_PDF = """        var m = match(s(tx).slice(0, 20000), 8);   /* only a PO or a street address inside a PDF counts */
        if (m.pid) { r.auto = { pid: m.pid, how: 'text inside the PDF (' + m.why + ')' }; n++; }
"""
NEW_PDF = """        var m = zmText(tx, r.auto && r.auto.amb ? r.auto.amb.cands : null);   /* patch ZIPMATCH: PO, address, job name, customer, city */
        if (m.pid) { r.auto = { pid: m.pid, how: 'text inside the PDF (' + m.why + ')' }; n++; }
        else if (m.cands && m.cands.length) r.auto = m.keep && r.auto && r.auto.amb ? { amb: { cands: m.cands, at: r.auto.amb.at } } : { amb: { cands: m.cands, at: 'text inside the PDF' } };
"""
blk = rep(blk, OLD_PDF, NEW_PDF, 'autoPlace PDF step')

# 3. a "needs a job" row: the tied jobs as one-tap picks
OLD_HOW = """  if (!r.pid) return '<span class="tag q">❓ needs a job' + (r.auto && r.auto.amb ? ' — ' + r.auto.amb.cands.length + ' jobs match the ' + esc(r.auto.amb.at) : ' — no PO / address / job name found') + '</span>';
"""
NEW_HOW = """  if (!r.pid) return '<span class="tag q">❓ needs a job' + (r.auto && r.auto.amb ? ' — ' + r.auto.amb.cands.length + ' jobs match the ' + esc(r.auto.amb.at) + ' — pick one' : ' — no PO / address / job name found') + '</span>' + zmPicks(r);   /* patch ZIPMATCH */
  if (r.zmPicked && S.mode === 'auto' && r.auto && r.auto.amb && r.auto.amb.cands.indexOf(r.pid) >= 0) return '<span class="tag ok">picked from the jobs that match</span>';
"""
blk = rep(blk, OLD_HOW, NEW_HOW, 'rowHow needs a job')

# 4. console: _gcZipImport.words(text) / .pdfMatch(text)
OLD_API = "W._gcZipImport = { open: open, openPlace: openPlace, match: match, placeByPath: placeByPath,"
blk = rep(blk, OLD_API, OLD_API + " words: function(t){ return zmWords(t, true); }, pdfMatch: function(t, c){ return zmText(t, c || null); },", 'console API')

src = src[:a] + blk + src[b:]
assert src.count(MARK) == 1
open(path, 'w', encoding='utf-8').write(src)
# keep patch ZIPIMPORT / ZIPSCHED's source file equal to the page's script
if os.path.abspath(path) == os.path.abspath(os.path.join(HERE, '..', 'index.html')):
    open(os.path.join(HERE, 'zipimport_tail.js'), 'w', encoding='utf-8').write(blk + '\n')
print('ZIPMATCH ok')
