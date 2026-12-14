#!/usr/bin/env python3
"""Idempotent patch ESTFIX5: the Estimate Builder's 🤖 auto-estimate keeps each line's review mark (✅ / ⚠) and the suggested sell price
from the owner's own sent proposals (staff only), shows the review list (estfix5-ui.js), and loads /estfix-core.js on the page.
Second run prints "already patched"."""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '/* __GC_PATCH_ESTFIX5__ */'
if MARK in src:
    print('already patched'); sys.exit(0)

A = "priceNeeded: !!l.priceNeeded,"
B = "<div style=\"font-size:11px;color:var(--text2);margin-top:6px\">No price is ever invented. Exclusions come only from your documents.</div>'; }"
C = '<script src="estreview.js"></script>'
for k in (A, B, C):
    assert src.count(k) == 1, ('anchor count != 1', k[:60], src.count(k))

src = src.replace(A, A + " reviewMark: l.mark || '⚠', reviewWhy: l.markWhy || '', suggested: l.suggested || null, qtyStated: l.qtyStated !== false, " + MARK, 1)
src = src.replace(B, B + " try { if (prev && W._gcEstFix5) W._gcEstFix5.preview(made, prev); } catch (e) { warn(e); }", 1)
src = src.replace(C, C + '\n<script src="estfix-core.js"></script>   <!-- patch ESTFIX5: shared estimate-review rules (window.GCEstFix) -->\n<script src="estfix5-ui.js"></script>   <!-- patch ESTFIX5: ✅ / ⚠ review of the 🤖 auto-estimate lines + "Use it" for a suggested sell price -->', 1)
open(path, 'w', encoding='utf-8').write(src)
print('patched')
