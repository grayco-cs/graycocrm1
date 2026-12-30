#!/usr/bin/env python3
"""Before a push: nothing that is on the live page is missing from the new one (12/22: a new patch reused the name of an older block and
replaced the "Duplicate jobs to merge" tool; every other check was green).
  python3 tools/check_nothing_lost.py [old = git show origin/main:index.html] [new = index.html]
Fails when a named <script>/<style> block, or a window function / setting the page made, is gone. Meant to go? Name it in OK_GONE."""
import re, subprocess, sys
OK_GONE = {'__gcInvBtnMiss',   # the timer button "Create & Send Invoice" is a fixed line in More (patch SENTTRUTH)
           '__GC_LA_EST_LEAD__'}   # written by the bid row's old Estimate button, read by nobody; the estimate is now tied to the bid itself (patch ESTROW)
old = open(sys.argv[1], encoding='utf-8').read() if len(sys.argv) > 1 else subprocess.run(['git', 'show', 'origin/main:index.html'], capture_output=True, check=True).stdout.decode('utf-8')
new = open(sys.argv[2] if len(sys.argv) > 2 else 'index.html', encoding='utf-8').read()
def blocks(t):
    d = {}
    for i in re.findall(r'<(?:script|style)[^>]*\bid="([^"]+)"', t): d[i] = d.get(i, 0) + 1
    return d
def names(t): return set(re.findall(r'(?:window|W|root)\.(_?gc\w+|__GC_\w+|_\w+)\s*=(?!=)', t))
A, B = blocks(old), blocks(new)
lost = ['block ' + k for k in A if B.get(k, 0) < A[k]] + ['window.' + n for n in sorted(names(old) - names(new))]
lost = [x for x in lost if x.split(' ')[-1].replace('window.', '') not in OK_GONE]
print('LOST: ' + ', '.join(lost) if lost else 'nothing lost (%d blocks, %d names)' % (len(A), len(names(old))))
sys.exit(1 if lost else 0)
