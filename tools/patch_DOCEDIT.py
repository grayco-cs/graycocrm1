#!/usr/bin/env python3
"""patch DOCEDIT (owner 12/9): ✏️ Edit before sending — "be able to edit any documents from jobs directly before i send to the
portals or to customers".

  python3 tools/patch_DOCEDIT.py [index.html]

What changes in index.html
  · <script id="gc-patch-docedit"> (tools/docedit.js, word for word) at the end of the page: window._gcDocEdit — the full-screen
    editor (generated papers / Word files as an editable page, PDFs / photos with text · cover & type · white-out · note · sign ·
    date · page order / take out), saving a NEW VERSION on the job (the original kept, archived) — nothing is sent from it.
    It also makes the job's paper lists (patch FIELDPORTAL2's _gcFP2.papers, patch FIELDSIMPLE's _gcJobPapersMore) show the newest
    version, and adds ✏️ Edit to 📦 Closeout → ✉️ Send closeout package when that sheet is in the page (looked for, never needed).
  · 📄 Documents → ✉️ E-mail / 💬 Text (patch FIELDSIMPLE's share sheet): the files going, each with ✏️ Edit; the edited version is
    what is sent. Each paper row in 📄 Documents gets ✏️ Edit. (Also in tools/fieldsimple.js, which patch_FIELDSIMPLE.py copies in.)
  · ✉️ the personal e-mail (patch AP2 _gcCompose): the job's files list leaves out an original that has an edited version, and each
    file has ✏️ Edit.
  · 🏠 Customer portal → "What the customer sees" (patch Q): the list leaves out an original that has an edited version, each file
    has ✏️ Edit.
  · patch DOCEDIT2: estimates, invoices, change orders and pay apps are never edited here (not even their PDF on the job) — their row
    says "Change this in the … itself" with a button to that editor; the server refuses / hides a hand-edited copy
    (netlify/functions/_lib/moneypaper.js).
Idempotent: a re-run prints "already patched". Anchors are asserted to occur exactly once.
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
MARK = '/* __GC_PATCH_DOCEDIT__'
JS = open(os.path.join(HERE, 'docedit.js'), encoding='utf-8').read().rstrip('\n')
assert '</script' not in JS and JS.startswith(MARK)

FS = [
 ('share sheet: ✏️ Edit each file going',
  "  o.setAttribute('data-fs-share', via);\n",
  "  o.setAttribute('data-fs-share', via);\n  try { if (W._gcDocEdit) W._gcDocEdit.decorateShare(o, L, p); } catch (e) { warn(e); }   /* DOCEDIT: ✏️ Edit before sending */\n"),
 ('documents row: ✏️ Edit',
  "'<button type=\"button\" data-fs-d=\"mail\"' + (sd ? '' : ' disabled') + '>✉️ E-mail</button><button type=\"button\" data-fs-d=\"text\"' + (sd ? '' : ' disabled') + '>💬 Text</button></div></div>';",
  "'<button type=\"button\" data-fs-d=\"mail\"' + (sd ? '' : ' disabled') + '>✉️ E-mail</button><button type=\"button\" data-fs-d=\"text\"' + (sd ? '' : ' disabled') + '>💬 Text</button>' + (W._gcDocEdit ? W._gcDocEdit.rowBtn(it, 'data-gcde-fs', 'grid-column:1/-1') : '') + '</div></div>';   /* DOCEDIT: ✏️ Edit (an estimate / invoice / change order / pay app: its own editor) */"),
]
PAGE = [
 ('compose: the job files are the current versions (with their id)',
  "    .map(function(d){ var ext = (s(d.ref).match(/\\.([a-z]+)$/i) || [])[1] || 'pdf'; var nm = s(d.name || d.title || 'file').replace(/[\\\\/\\r\\n]/g, ' '); if(!new RegExp('\\\\.' + ext + '$', 'i').test(nm)) nm += '.' + ext; return { ref: d.ref, filename: nm.slice(0, 140) }; }).slice(0, 40);",
  "    .filter((function(){ var cur = window._gcDocEdit ? window._gcDocEdit.currentDocs(docs) : null; return function(d){ return !cur || cur.indexOf(d) >= 0; }; })())   /* DOCEDIT: an original with an edited version is left out */\n"
  "    .map(function(d){ var ext = (s(d.ref).match(/\\.([a-z]+)$/i) || [])[1] || 'pdf'; var nm = s(d.name || d.title || 'file').replace(/[\\\\/\\r\\n]/g, ' '); if(!new RegExp('\\\\.' + ext + '$', 'i').test(nm)) nm += '.' + ext; return { ref: d.ref, filename: nm.slice(0, 140), id: d.id, edited: !!d.editedAt }; }).slice(0, 40);"),
 ('compose: ✏️ Edit next to each file',
  "<input type=\"checkbox\" class=\"_cmFile\" data-i=\"' + i + '\"> 📎 ' + esc(f.filename) + '</label>'",
  "<input type=\"checkbox\" class=\"_cmFile\" data-i=\"' + i + '\"> 📎 ' + esc(f.filename) + (f.edited ? ' <small style=\"color:#0f766e\">✏️ edited</small>' : '') + (window._gcDocEdit && f.id ? ' ' + window._gcDocEdit.rowBtn({ k: 'doc', id: f.id }, 'class=\"gcde-eb\" data-gcde-cm=\"' + i + '\"', 'margin-left:auto') : '') + '</label>'"),
 ('compose: the sheet lets the editor swap a file',
  "  document.body.appendChild(ov);\n  var q = function(sel){ return ov.querySelector(sel); };\n  var close = function(){ ov.remove(); };\n",
  "  document.body.appendChild(ov);\n  var q = function(sel){ return ov.querySelector(sel); };\n  var close = function(){ ov.remove(); };\n"
  "  ov.setAttribute('data-gcde-compose', '1'); ov.__gcde = { files: function(){ return files; }, set: function(i, f){ files[i] = f; var fb = q('._cmFiles'); if (fb) { var on = Array.prototype.map.call(fb.querySelectorAll('._cmFile:checked'), function(c){ return c.getAttribute('data-i'); }); fb.innerHTML = fileBox(); on.concat([String(i)]).forEach(function(k){ var c = fb.querySelector('._cmFile[data-i=\"' + k + '\"]'); if (c) c.checked = true; }); } } };   /* DOCEDIT */\n"),
 ('portal sheet: the current versions',
  "  var docs = await jobDocs(pid);\n  var links = (Array.isArray(p.portalLinks)",
  "  var docs = await jobDocs(pid);\n  try { if (window._gcDocEdit) docs = window._gcDocEdit.currentDocs(docs); } catch (e) {}   /* DOCEDIT: the newest version of an edited paper */\n  var links = (Array.isArray(p.portalLinks)"),
 ('portal sheet: ✏️ Edit on each file',
  "'<input type=\"checkbox\" class=\"gcq-share\" data-id=\"' + esc(d.id) + '\"'",
  "(window._gcDocEdit ? window._gcDocEdit.rowBtn({ k: 'doc', id: d.id, d: d }, 'class=\"gcde-eb\" data-gcde-q=\"' + esc(d.id) + '\"') : '') + '<input type=\"checkbox\" class=\"gcq-share\" data-id=\"' + esc(d.id) + '\"'"),
]

def apply(t, edits, where, must=True):
    for name, a, b in edits:
        if b in t: continue
        n = t.count(a)
        if not must and n != 1: print('%s: %s anchor not found (%d) — skipped' % (where, name, n)); continue
        assert n == 1, '%s: %s anchor found %d times' % (where, name, n)
        t = t.replace(a, b); print('%s: %s' % (where, name))
    return t

t0 = open(path, encoding='utf-8').read()
TAG = '<script id="gc-patch-docedit">\n'
if TAG + JS + '\n</script>' in t0 and all(b in t0 for _, _, b in FS + PAGE):
    print('already patched'); sys.exit(0)
t = apply(t0, FS, 'index.html')
t = apply(t, PAGE, 'index.html')
if TAG in t:
    assert t.count(TAG) == 1
    i = t.index(TAG) + len(TAG); j = t.index('</script>', i)
    if t[i:j] != JS + '\n': t = t[:i] + JS + '\n' + t[j:]; print('gc-patch-docedit: copied in again')
else:
    t = t.rstrip('\n') + '\n' + TAG + JS + '\n</script>\n'; print('gc-patch-docedit: added at the end')
assert t.count(MARK) == 1
if t != t0: open(path, 'w', encoding='utf-8').write(t)
src = os.path.join(HERE, 'fieldsimple.js')
if os.path.exists(src) and os.path.abspath(path) == os.path.join(ROOT, 'index.html'):
    s0 = open(src, encoding='utf-8').read(); s1 = apply(s0, FS, 'fieldsimple.js', must=False)
    if s1 != s0: open(src, 'w', encoding='utf-8').write(s1)
print('done')
