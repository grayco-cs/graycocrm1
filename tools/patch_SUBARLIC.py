#!/usr/bin/env python3
"""patch SUBARLIC (night test 12/28): "📄 Import Signup PDF" (job > Subs/Vendors) wrote GrayCo's own Arkansas license number into every imported sub's notes as the
sub's license. The line is gone; the sub's TN and MS numbers from the form stay.   python3 tools/patch_SUBARLIC.py [index.html] """
import sys, os
F = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html')
s = open(F, encoding='utf-8').read()
A = '+"\\nTN License: "+(tnLic||"—")+"\\nAR License: 0486990627\\nMS License: "+'
B = '+"\\nTN License: "+(tnLic||"—")+"\\nMS License: "+/* patch SUBARLIC */'
if 'patch SUBARLIC' in s: print('already patched'); sys.exit(0)
if s.count(A) != 1: sys.exit('SUBARLIC: found ' + str(s.count(A)) + ' times')
open(F, 'w', encoding='utf-8').write(s.replace(A, B)); print('patched')
