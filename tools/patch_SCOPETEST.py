#!/usr/bin/env python3
"""patch SCOPETEST: scope-test.html = tools/scopetest_page.html with the Scope walk's own code joined in WORD FOR WORD
(netlify/functions/_lib/scopewalk-core.js and tools/scopewalk_ui.js), so a phone test proves the real recorder. One file, no other file needed, and the page's
own rule blocks every network call. Usage: python3 tools/patch_SCOPETEST.py [repo root]   (idempotent)"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else '.'
def rd(f): return open(os.path.join(R, f), encoding='utf-8').read()
new = rd('tools/scopetest_page.html').replace('@@CORE@@', '\n' + rd('netlify/functions/_lib/scopewalk-core.js').rstrip('\n') + '\n').replace('@@UI@@', '\n' + rd('tools/scopewalk_ui.js').rstrip('\n') + '\n')
P = os.path.join(R, 'scope-test.html')
if os.path.exists(P) and rd('scope-test.html') == new: print('scope-test.html already patched (SCOPETEST)'); sys.exit(0)
open(P, 'w', encoding='utf-8').write(new); print('scope-test.html written')
