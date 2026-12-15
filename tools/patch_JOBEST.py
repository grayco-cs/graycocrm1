#!/usr/bin/env python3
"""patch JOBEST (owner 12/15): "On projects in your phone the estimate button should pull up your estimates and signed contracts in
original form and also a button to make a new estimate and be a different version or added estimate / change order"

  The job page's 📐 Estimate (patch FIELD's tool 'est': FIELDMORE's tile, the job card; FIELDSIMPLE's 📐 Estimate button) opens, for the
  roles that make estimates and a job with something on file, one sheet (tools/jobest.js):
    · Estimates — name / number, version, status, date, total; a tap opens the original (signed copy → the sent PDF → the uploaded
      paper → the paper view, read-only);
    · Signed contracts — the job's signed papers, opened as the file itself;
    · ＋ New — New version of <estimate> (a held draft copy, v2 / v3, linked; the original untouched), Added estimate (FIELDDOCS'
      📐 New estimate), Change order (the job's 🔁 Change order tool).

  Edits:
    1. <script id="gc-patch-jobest"> (tools/jobest.js) right after <script id="gc-patch-estpdf">'s block.
    2. FIELDSIMPLE's 📐 Estimate button → the sheet when it applies (index.html and tools/fieldsimple.js).

  python3 tools/patch_JOBEST.py [index.html]

Every anchor must occur exactly once; a re-run prints "already patched".
Marker: <script id="gc-patch-jobest">
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '<script id="gc-patch-jobest">'
FS = os.path.join(HERE, 'fieldsimple.js')
FS_OLD = "  if (a === 'est') { if (W._gcFieldDocs && W._gcFieldDocs.newEstimate) {"
FS_NEW = "  if (a === 'est') { if (W._gcJobEst && W._gcJobEst.want(pid)) { W._gcJobEst.open(pid); return; }   /* JOBEST: the job's estimates & signed contracts */\n    if (W._gcFieldDocs && W._gcFieldDocs.newEstimate) {"


def fieldsimple_js():
    """tools/fieldsimple.js gets the same edit (its word-for-word copy of the FIELDSIMPLE block)."""
    if not os.path.exists(FS):
        return
    t = open(FS, encoding='utf-8').read()
    if FS_NEW in t:
        return
    assert t.count(FS_OLD) == 1, ('fieldsimple.js est button', t.count(FS_OLD))
    open(FS, 'w', encoding='utf-8').write(t.replace(FS_OLD, FS_NEW))


if MARK in src:
    fieldsimple_js()
    print('already patched')
    sys.exit(0)

tail = open(os.path.join(HERE, 'jobest.js'), encoding='utf-8').read().rstrip('\n')
assert '</script' not in tail.lower(), 'no </script> inside the patch'


def rep(old, new):
    global src
    n = src.count(old)
    assert n == 1, (n, old[:160])
    src = src.replace(old, new)


# 1. the script, right after ESTPDF's
OPEN = '<script id="gc-patch-estpdf">'
assert src.count(OPEN) == 1, ('ESTPDF script', src.count(OPEN))
a = src.index(OPEN); b = src.index('\n</script>', a) + len('\n</script>')
src = src[:b] + '\n' + MARK + '\n' + tail + '\n</script>' + src[b:]

# 2. FIELDSIMPLE's 📐 Estimate button
rep(FS_OLD, FS_NEW)
fieldsimple_js()

open(path, 'w', encoding='utf-8').write(src)
print('patched JOBEST:', path)
