#!/usr/bin/env python3
"""patch SIGNEDREP (owner 12/16): "When I send in documents that are now signed that replaces the ones that aren't in portals and our
documents and deleted the ones that are not signed because there is a signed to take its place. Don't delete the unsigned documents that
don't have a signed replacement." + (12/16) "So when I get signatures on documents in portal they always supersede non signed documents
keep unsigned paperwork in portals and in system. Delete unsigned paperwork if returned a different way and doubled up the document but it
has a signed twin keep that one".

  python3 tools/patch_SIGNEDREP.py [index.html]

  · loads /signedrep-core.js (window.GCSignedRep) next to /docsuper-core.js;
  · a portal signature's copy remembers the paper it was asked on (signedFromRef — the customer portal copy in the e-sign script, the
    sub portal copy in the PORTALDOCS2 script; the server sends the sub request's docRef, netlify/functions/_lib/subsign.js);
  · the 📦 import script's 3-second local watch also calls window._gcSignedRep.tick() (no new timer) — tools/zipimport_tail.js is
    rewritten to the page's patched script body so it stays in step;
  · <script id="gc-patch-signedrep"> (tools/signedrep_block.js) right after the 📦 import script: the "✍ This is the signed copy" card
    on upload, the "Which unsigned copy does this replace?" question, ↩ Restore, the job's "✍ Signed copies" box.
The other files of this patch are edited in place (signedrep-core.js, docver-core.js, docsuper-core.js, _lib/subsign.js,
tools/portaldocs2_block.html). Every anchor must occur exactly once; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
is_repo = os.path.abspath(path) == os.path.abspath(os.path.join(HERE, '..', 'index.html'))
src = open(path, encoding='utf-8').read()
MARK = '__GC_PATCH_SIGNEDREP__'

SUB_OLD = "source: 'portal-signature-sub', signedAt: s(x.at), signedBy: s(x.by), shareSubs: true, subOnly: s(x.subId),"
SUB_NEW = "source: 'portal-signature-sub', signedAt: s(x.at), signedBy: s(x.by), signedFromRef: s(x.docRef), shareSubs: true, subOnly: s(x.subId),"   # patch SIGNEDREP


def rep(text, old, new, what):
    assert text.count(old) == 1, (what, text.count(old))
    return text.replace(old, new)


# the PORTALDOCS2 source block (a re-run of patch_PORTALDOCS.py on a fresh copy carries the same field)
bp = os.path.join(HERE, 'portaldocs2_block.html')
bsrc = open(bp, encoding='utf-8').read()
if SUB_NEW not in bsrc:
    bsrc = rep(bsrc, SUB_OLD, SUB_NEW, 'portaldocs2_block sub copy')
    open(bp, 'w', encoding='utf-8').write(bsrc)
    print('block patched')

if MARK in src:
    print('already patched')
    sys.exit(0)
part = open(os.path.join(HERE, 'signedrep_block.js'), encoding='utf-8').read().rstrip('\n')
assert '</script' not in part.lower(), 'no </script> inside signedrep_block.js'
assert part.count(MARK) == 2

# 0. the shared rule, next to the other shared core files
CORE = '<script src="docsuper-core.js"></script>'
assert src.count('<script src="signedrep-core.js">') == 0
src = rep(src, CORE, CORE.replace('docsuper-core.js', 'signedrep-core.js') + '   <!-- patch SIGNEDREP: a signed copy replaces its unsigned twin -->\n' + CORE, 'core')

# 1. the customer portal's signed copy: the paper it was asked on
src = rep(src, "source: 'portal-signature', signedBy: s(sg.name), signedAt: s(sg.at), signRequestId: r.id,",
          "source: 'portal-signature', signedBy: s(sg.name), signedAt: s(sg.at), signRequestId: r.id, signedFromRef: s(r.docRef),", 'esign copy')
# 2. the sub portal's signed copy
src = rep(src, SUB_OLD, SUB_NEW, 'sub copy')

# 3. the 📦 import script's watch → tick(); its body is kept in tools/zipimport_tail.js
open_tag = '<script id="gc-patch-zipimp">\n'
assert src.count(open_tag) == 1, ('ZIPIMPORT script', src.count(open_tag))
a = src.index(open_tag) + len(open_tag)
b = src.index('\n</script>', a)
blk = src[a:b]
W_OLD = "  try { if (W._gcDocShare) W._gcDocShare.paintDocs(); } catch (e) { warn(e); }   /* patch DOCSHARE: who sees each document */\n"
assert blk.count(W_OLD) == 1 and src.count(W_OLD) == 1
blk = blk.replace(W_OLD, W_OLD + "  try { if (W._gcSignedRep) W._gcSignedRep.tick(); } catch (e) { warn(e); }   /* patch SIGNEDREP: a signed copy replaces its unsigned twin (local data) */\n")
src = src[:a] + blk + src[b:]
end = src.index('\n</script>', a) + len('\n</script>')
src = src[:end] + '\n<script id="gc-patch-signedrep">\n' + part + '\n</script>' + src[end:]

assert src.count(MARK) == 2
open(path, 'w', encoding='utf-8').write(src)
if is_repo:
    open(os.path.join(HERE, 'zipimport_tail.js'), 'w', encoding='utf-8').write(blk + '\n')
print('SIGNEDREP ok')
