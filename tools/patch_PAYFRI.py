#!/usr/bin/env python3
"""patch PAYFRI (12/24): opened on a Thursday or a Friday, the sub check run did not offer this week's Friday and stood on the next one, so this week's
bills came as "late" together with bills that are not due yet. This week's pay day is now always in the list. Idempotent (page and tools/adppay_block.js)."""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
a = "  var first = weeklyPayDate(today, crs), set = {}, i;\n"
b = a + "  var wd = dow(today); if (wd >= 0) set[addDays(today, (crs.payDay - wd + 7) % 7)] = 'weekly';   /* patch PAYFRI: this week's pay day, also on Thursday and Friday */\n"
for f in ('index.html', 'tools/adppay_block.js'):
    P = os.path.join(R, f); t = open(P, encoding='utf-8', newline='').read()
    if 'patch PAYFRI' in t: print(f + ': already patched'); continue
    if t.count(a) != 1: print('patch_PAYFRI: %s has the place %d times' % (f, t.count(a))); sys.exit(1)
    open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t.replace(a, b)); os.replace(P + '.tmp', P); print(f + ': patched PAYFRI')
