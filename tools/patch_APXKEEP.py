#!/usr/bin/env python3
"""patch APXKEEP (r267 integration): two blocks no longer empty the ✅ Approvals row list of every other module.

window._gcApxExtra is a list of FUNCTIONS (one per module: bid portal, crm@ e-mail, "📄 Where does this go?", 📢 Ready to post …).
tools/liennotice_ui.js (LIENNOTICE) and tools/schednewest_block.js (SCHEDNEWEST) each have an arr() that keeps only OBJECTS, and each
registered its rows with
    W._gcApxExtra = arr(W._gcApxExtra); W._gcApxExtra.push(...);
which threw away every module registered before it — only that block's own rows were left on the ✅ Approvals tab
(test_OPENPDF "Where does this go?", test_PPLOGIN 5b "Ready to post"). Now the list is kept.

Each tools file and its word-for-word copy in index.html.
Usage: python3 tools/patch_APXKEEP.py   (idempotent; run after patch_LIENNOTICE.py and patch_SCHEDNEWEST*.py)
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
NOTE = "   /* patch APXKEEP: the list of other modules' row FUNCTIONS is kept (this block's arr() keeps only objects) */"
FIXES = [
    # (tools file, anchor that starts the block's row section, the registration line)
    ('tools/liennotice_ui.js',
     "/* ── 2. ✅ Approvals rows (patch APX: window._gcApxExtra) ── */\nfunction rows(sc){\n  if (!who()) return [];\n  if (!S.v && !S.busy) load(false);\n",
     'W._gcApxExtra = arr(W._gcApxExtra); W._gcApxExtra.push(rows);'),
    ('tools/schednewest_block.js',
     '__GC_PATCH_SCHEDNEWEST__',
     'W._gcApxExtra = arr(W._gcApxExtra); W._gcApxExtra.push(apxRows);'),
]


def fix(text, anchor, old, where):
    a = text.find(anchor)
    if a < 0:
        sys.exit(where + ': block anchor not found')
    i = text.find(old + '\n', a)
    if i < 0:
        return text, False
    new = old.replace('arr(W._gcApxExtra)', 'Array.isArray(W._gcApxExtra) ? W._gcApxExtra : []') + NOTE
    return text[:i] + new + text[i + len(old):], True


idx_p = os.path.join(ROOT, 'index.html')
idx = open(idx_p, encoding='utf-8').read()
idx0 = idx
for rel, anchor, old in FIXES:
    p = os.path.join(ROOT, rel)
    t = open(p, encoding='utf-8').read()
    t0 = t.strip('\n')
    if 'patch APXKEEP:' in t:
        print(rel + ': already patched (APXKEEP)')
    else:
        if t0 not in idx:
            sys.exit(rel + ': its copy is not word for word in index.html; nothing written')
        t2, ok = fix(t, anchor, old, rel)
        if not ok:
            sys.exit(rel + ': registration line not found')
        idx = idx.replace(t0, t2.strip('\n'), 1)
        open(p, 'w', encoding='utf-8').write(t2)
        print(rel + ': patched (APXKEEP)')
if idx != idx0:
    open(idx_p, 'w', encoding='utf-8').write(idx)
    print('index.html: patched (APXKEEP)')
else:
    print('index.html: already patched (APXKEEP)')
