#!/usr/bin/env python3
"""Idempotent patch XACTBTN (owner): "all insurance jobs are bid with xactimate make sure i can add xactimate button in
insurance tab and MICA button in mitigation" — Open + import.
  🛡 Insurance (board header, every claim page, the Projects job's "🛡 Claim" tab): "Open Xactimate ↗" + "⬇ Import from Xactimate".
  💧 Mitigation (board header, every mitigation job): "Open MICA ↗" + "⬇ Import from MICA" (estimate → patch BB's Xactimate
  importer tagged MICA; drying / moisture report PDF → the claim's documents as a Drying report, BB_KIND 'mitigation').
  The two links: gc_kv gc_integration_settings.launchLinks, Admin only (⚙ Admin settings → 📐 Xactimate & MICA links).
The page code is tools/xactbtn_tail.js; this adds it as <script id="gc-patch-xactbtn"> at the end of index.html (after
patch BB, RP and the Admin settings it uses), or refreshes its body. A re-run with nothing new prints "already patched".
Usage: python3 tools/patch_XACTBTN.py [index.html]"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
tail = open(os.path.join(HERE, 'xactbtn_tail.js'), encoding='utf-8').read().rstrip('\n')
assert '</script' not in tail.lower(), 'no </script> inside the patch'
assert '__GC_PATCH_XACTBTN__' in tail
for need in ('__GC_PATCH_BB__', 'window._gcClaims = {', 'W._gcAdmAddSection = function', 'W._gcRP = {', "var BB_KIND = { workauth: 'auth', aob: 'auth', dtp: 'auth', photos: 'photos', moisture: 'mitigation', dryreport: 'mitigation'"):
    assert need in src, 'XACTBTN needs ' + need
# the hook: patch BB's App.render tells this patch it repainted (the page's MutationObserver is coalesced / paused, so no watcher)
HOOK_OLD = "    A.__h4 = h4s; root.innerHTML = h4s;\n"
HOOK_NEW = "    A.__h4 = h4s; root.innerHTML = h4s;\n    try { if (window._gcbbAfterRender) window._gcbbAfterRender(A); } catch (e) {}   /* patch XACTBTN: Open / Import buttons */\n"
hooked = HOOK_NEW in src
if not hooked:
    assert src.count(HOOK_OLD) == 1, ('BB render anchor', src.count(HOOK_OLD))
    src = src.replace(HOOK_OLD, HOOK_NEW)
open_tag = '<script id="gc-patch-xactbtn">\n'
n = src.count(open_tag)
assert n <= 1, ('XACTBTN script', n)
if n == 1:
    a = src.index(open_tag) + len(open_tag)
    b = src.index('\n</script>', a)
    if src[a:b] == tail and hooked:
        print('already patched'); sys.exit(0)
    src = src[:a] + tail + src[b:]
    print('XACTBTN refreshed')
else:
    body = src.rstrip('\n')
    assert body.endswith('</script>'), 'index.html should end with a script'
    src = body + '\n' + open_tag + tail + '\n</script>\n'
    print('XACTBTN ok')
open(path, 'w', encoding='utf-8').write(src)
