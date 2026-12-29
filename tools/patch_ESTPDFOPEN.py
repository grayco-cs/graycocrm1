#!/usr/bin/env python3
"""tools/patch_ESTPDFOPEN.py — patch ESTPDFOPEN (owner 12/28: "Some of these don't open the pdf some do").
  1. every 📄 PDF press opens the paper or says in one sentence why not, with the button that goes on (the block: tools/estpdfopen_block.js, word for word);
  2. the "lines are not measured yet" question stands in front of every window (a job's estimate window and the phone's hid it);
  3. "Not sent to the CRM yet" in the Estimate Builder: it came up on an estimate that was only opened (the crash copy this computer keeps counted as a
     change that was not sent). Now it shows when something is changed and not saved, or when the estimate list really waits to be sent.
     A value typed back after it was saved is saved too.
usage: python3 tools/patch_ESTPDFOPEN.py   (idempotent: a second run says "already patched"). Test: tools/tests/test_ESTPDFOPEN.mjs
2 is also in tools/wallstop2_block.js, the phone's part in tools/jobest.js (word-for-word copies)."""
import os, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def edit(name, pairs, more=''):
    p = os.path.join(R, name); t = open(p, encoding='utf-8', newline='').read()
    if 'patch ESTPDFOPEN' in t: print(name + ': already patched'); return
    for a, b in pairs:
        if t.count(a) != 1: print('patch_ESTPDFOPEN: %s: %d times: %s' % (name, t.count(a), a[:110])); sys.exit(1)
        t = t.replace(a, b)
    if more: i = t.rindex('</script>') + 9; t = t[:i] + '\n' + more + t[i:]
    open(p + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(p + '.tmp', p); print(name + ': patched ESTPDFOPEN')
WALL = [("ov.style.cssText = 'position:fixed;inset:0;background:rgba(17,17,17,.55);z-index:1000030;", "ov.style.cssText = 'position:fixed;inset:0;background:rgba(17,17,17,.55);z-index:2147483620' /* patch ESTPDFOPEN: in front of every window */ + ';")]
JOB = [("  var o = origOf(e); S.last = o.kind;\n", """  var o = origOf(e); S.last = o.kind;
  /* patch ESTPDFOPEN: the same door as the computer (a file that cannot be read, no lines yet: said, with the way on) */
  if (W._gcEstPdfDoor && !(e = Object.assign({}, e)).__door) return W._gcEstPdfDoor.open(e, o.kind === 'signed' ? { doc: o.doc } : o.kind !== 'paper' ? {} : { paper: function(){ return paperView(e); } });
"""),
 ("  if (o.kind === 'upload') return viewer({ ref: s(e.sourceRef), name: s(e.sourceName) || (baseName(e) + '.pdf'), type: s(e.sourceType) || 'application/pdf' });\n",
  "  if (o.kind === 'upload') return viewer({ ref: s(e.sourceRef), name: s(e.sourceName) || (baseName(e) + '.pdf'), type: s(e.sourceType) || 'application/pdf' });\n  return paperView(e);\n}\nfunction paperView(e){\n")]
JOB[0] = (JOB[0][0], JOB[0][1].replace("!(e = Object.assign({}, e)).__door", "e.id"))
PAGE = [
 # the builder's 📄 PDF before the first save: the screen's own estimate, not a pop-up window
 ("  if (!rec) { try { W.printEst(); } catch (e) {} return; }\n", "  if (!rec) { try { if (W._gcEstPdfDoor) W._gcEstPdfDoor.newOne(); else W.printEst(); } catch (e) { warn(e); } return; }   /* patch ESTPDFOPEN */\n"),
 # the job's estimate card: the PDF that was sent, the uploaded one
 ("      if (a === 'pdf') view(estId); else if (a === 'all')", "      if (a === 'pdf') { if (W._gcEstPdfDoor && estById(estId)) W._gcEstPdfDoor.open(estById(estId)); else view(estId); } else if (a === 'all')"),
 ("else if (a === 'upl') { var x = estById(estId); if (x) showPdf(", "else if (a === 'upl') { var x = estById(estId); if (x && W._gcEstPdfDoor) W._gcEstPdfDoor.upload(x); else if (x) showPdf("),
 # an estimate opened from far down the list: the builder began just as far down, its 📄 PDF and ⋯ More under the search bar. Now at the top; the list comes back where it was
 ("function setMode(m){\n  if (m !== 'edit') flush();\n  M.mode = m;\n", """function upTo(el){ var l = []; while (el) { if (el.scrollTop > 0) l.push([el, el.scrollTop]); el = el.parentElement; } return l; }   /* patch ESTPDFOPEN */
function setMode(m){
  var was = M.mode, at = m === 'edit' && was === 'list' ? upTo(D.getElementById('gc-est3-list')) : null;   /* patch ESTPDFOPEN */
  if (m !== 'edit') flush();
  M.mode = m;
"""),
 ("if (h) h.style.display = 'none'; paintBar(); }\n}\nfunction toList(){ flush(); setMode('list'); }", """if (h) h.style.display = 'none'; paintBar(); }
  /* patch ESTPDFOPEN: the builder begins at its top; back on the list, where it was */
  try { if (at) { M.listAt = at; at.concat(upTo(D.getElementById('gc-est3-acts'))).forEach(function(x){ x[0].scrollTop = 0; }); } else if (m === 'list' && was === 'edit' && M.listAt) { M.listAt.forEach(function(x){ x[0].scrollTop = x[1]; }); M.listAt = null; } } catch (e) { warn(e); }
}
function toList(){ flush(); setMode('list'); }"""),
 # 3
 # a value changed, saved, and typed back to what it was when the estimate was opened: that was never saved (and nothing said so)
 ("if (sg && sg !== M.sess.savedSig && sg !== M.sess.base) silentSave('flush');", "if (sg && sg !== M.sess.savedSig && (M.sess.savedSig || sg !== M.sess.base)) silentSave('flush');   /* patch ESTPDFOPEN: after a save only that save counts */"),
 ("if (sg === M.sess.savedSig || (!isNew && sg === M.sess.base)) {", "if (sg === M.sess.savedSig || (!isNew && !M.sess.savedSig && sg === M.sess.base)) {   /* patch ESTPDFOPEN: typed back after a save = a change too */"),
 ("_flagsOf: flagsOf\n};", """_flagsOf: flagsOf,
  unsaved: function(){ var m = M.sess; if (M.mode !== 'edit' || !m || esIs(curRec())) return ''; var g = m.lastSig; if (!g || (m.savedSig ? g === m.savedSig : m.base && g === m.base)) return ''; return !/^new:/.test(M.skip || '') ? 'yes' : m.touched ? 'name' : ''; },   /* patch ESTPDFOPEN: a change on the screen that no save has taken yet */
  stampOf: function(){ var r = curRec(); return r ? stamp(r) : ''; }
};"""),
 ("  var h = '', cls = '', late = !!(EB.draftAt && !(EB.savedAt && EB.savedAt >= EB.draftAt));\n  try { if (typeof W._gcUnsent === 'function' && W._gcUnsent().some(function(x){ return x && /estimates|__est__gc_ests_v2/.test(x.key); })) late = true; } catch (e) {}\n",
  """  /* patch ESTPDFOPEN: the crash copy on this computer (EB.draftAt) is also written when an estimate is only looked at: that is not a change.
     Shown: a change no save has taken yet, or an estimate list that waits to be sent (this estimate's save, or another one's) */
  var E3 = W._gcEST3, un = E3 && E3.unsaved ? E3.unsaved() : EB.draftAt && !(EB.savedAt && EB.savedAt >= EB.draftAt) ? 'yes' : '', h = '', cls = '', late = !!un, other = false;
  try { if (typeof W._gcUnsent === 'function') W._gcUnsent().forEach(function(x){ if (!x || !/estimates|__est__gc_ests_v2/.test(x.key)) return; if (!late) { var t0 = +new Date(x.since || x.at || 0), t1 = Date.parse(E3 && E3.stampOf ? E3.stampOf() : '') || 0; other = !!(t0 && t1 && t1 < t0 - 15 * 60000); } late = true; }); } catch (e) {}
"""),
 ("{ h = '⚠ Not sent to the CRM yet<small>kept on this device, still trying</small>'; cls = 'wait'; }", "{ h = un === 'name' ? '⚠ Not saved yet<small>give it a name and a line first</small>' : other ? '⚠ Another estimate is not sent to the CRM yet<small>kept on this device, still trying</small>' : '⚠ Not sent to the CRM yet<small>kept on this device, still trying</small>'; cls = 'wait'; }"),
]
block = open(os.path.join(R, 'tools/estpdfopen_block.js'), encoding='utf-8').read().strip()
edit('tools/wallstop2_block.js', WALL)
edit('tools/jobest.js', JOB)
edit('index.html', WALL + JOB + PAGE, '<script id="gc-patch-estpdfopen">\n/* patch ESTPDFOPEN */\n' + block + '\n</script>')
