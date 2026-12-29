#!/usr/bin/env python3
"""patch_SCHEDDONE.py [index.html] — __GC_PATCH_SCHEDDONE__ — Schedule: "✅ Complete & Invoice" was also a superintendent's (and an Assistant PM's)
button. One press booked a bill for the sub's whole bid on the job, or asked in a browser box about draw invoices. People who see no money
(window._gcSeesMoney.no(), by role) now have "✅ Mark complete": the entry is done, no bill, no box. Everybody else: nothing changes.
Test: tools/tests/test_SCHEDDONE_fn.mjs"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
if '__GC_PATCH_SCHEDDONE__' in src:
    print('already patched'); sys.exit(0)
NO = 'window._gcSeesMoney&&window._gcSeesMoney.no()'
for a, b in [
    ('children:"✅ Complete & Invoice"})', 'children:' + NO + '?"✅ Mark complete":"✅ Complete & Invoice"})'),
    ('first, then Complete & Invoice")', 'first, then press this button")'),
    ('completedDate:Lt()}):x})});if(_sub&&_p){Oa(', 'completedDate:Lt()}):x})});if(' + NO + '){/* __GC_PATCH_SCHEDDONE__ */se("\\u2705 "+H.title+" complete")}else if(_sub&&_p){Oa('),
]:
    assert src.count(a) == 1, (src.count(a), a)
    src = src.replace(a, b)
open(path, 'w', encoding='utf-8').write(src)
print('patched')
