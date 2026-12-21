#!/usr/bin/env python3
"""patch APPRSLIM (owner 12/21) — the owner's ✅ Approvals hold only what truly needs an owner; every role's tab in two sections
(Only you / Shared) with a group per type. Idempotent: a second run prints "already patched" (and refreshes the block from
tools/apprslim_block.js if it differs).

  python3 tools/patch_APPRSLIM.py [index.html]

  · loads /apprslim-core.js (window._gcApprSlimCore — word for word netlify/functions/_lib/apprslim.js);
  · the 📋 Approvals tab (patch APX tabHtml): the default view draws window._gcApprSlim.tabHtml (Only you, then Shared, a collapsible
    group per type) in place of the flat list; the admin's collapsed "👀 PM approvals" moves under the chips (All / Waiting on a PM);
  · <script id="gc-patch-apprslim"> (tools/apprslim_block.js, word for word) at the end of the page.
Every anchor must occur exactly once.
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '__GC_PATCH_APPRSLIM__'
part = open(os.path.join(HERE, 'apprslim_block.js'), encoding='utf-8').read().rstrip('\n')
assert '</script' not in part.lower()
assert part.count(MARK) >= 2


def rep(text, old, new, what):
    assert text.count(old) == 1, (what, text.count(old))
    return text.replace(old, new)


if MARK in src:
    a = src.index('<script id="gc-patch-apprslim">\n') + len('<script id="gc-patch-apprslim">\n')
    b = src.index('\n</script><!-- /APPRSLIM -->', a)
    if src[a:b] != part:
        src = src[:a] + part + src[b:]
        open(path, 'w', encoding='utf-8').write(src)
        print('APPRSLIM: block refreshed from tools/apprslim_block.js')
    else:
        print('APPRSLIM: already patched')
    sys.exit(0)

CORE = '<script src="apprtrust-core.js"></script>'
src = rep(src, CORE, CORE + '\n<script src="apprslim-core.js"></script>   <!-- patch APPRSLIM: only-you / shared, types, routing by role (window._gcApprSlimCore, = netlify/functions/_lib/apprslim.js) -->', 'core')

LIST = "  h += list.length ? '<div class=\"apx-list\">' + (ROWH = list.slice(0, lim)"
src = rep(src, LIST, "  var slimH = ''; try { if (!UI.f && !UI.job && !UI.kind && !UI.pm && W._gcApprSlim && W._gcApprSlim.on()) slimH = W._gcApprSlim.tabHtml(sc, rows, list, now, function(r){ return rowHtml(r, now, 'tab'); }, lim); } catch (e) { warn(e); slimH = ''; }   /* patch APPRSLIM: Only you / Shared, a group per type */\n"
          "  if (slimH) h += slimH; else\n" + LIST, 'list')
PMC = "  if (sc.kind === 'admin' && !sc.preview && !UI.f) { var pmc = sortRows("
src = rep(src, PMC, "  if (sc.kind === 'admin' && !sc.preview && !UI.f && !slimH) { var pmc = sortRows(", 'pmc')

src = src.rstrip('\n') + '\n<script id="gc-patch-apprslim">\n' + part + '\n</script><!-- /APPRSLIM -->\n'
open(path, 'w', encoding='utf-8').write(src)
print('APPRSLIM: patched')
