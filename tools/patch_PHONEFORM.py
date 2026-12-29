#!/usr/bin/env python3
"""patch PHONEFORM: on a phone the columns of these forms stand under each other instead of running off the right edge: Edit Project and the
everyday forms built the same way. The form's box gets a mark (data-gc-fgrid); one style after the last script does it, only up to 640 px wide.
Nothing is moved, renamed or hidden, and a computer screen is as it was. Test: tools/tests/test_PHONEFORM.mjs. Idempotent: a second run says "already patched".

  python3 tools/patch_PHONEFORM.py [index.html]"""
import os, sys
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'index.html')
t = open(path, encoding='utf-8', newline='').read()
if 'id="gc-phoneform-css"' in t: print('PHONEFORM: already patched'); sys.exit(0)
G = '{style:{display:"grid",gridTemplateColumns:'
FORMS = [   # (name, the words before the form's grid, the words after)
 ('edit', 'children:"Edit Project"}),e.jsxs("div",', G + '"1fr 1fr 1fr 1fr",gap:8,marginTop:8},children:[e.jsx(re,{l:"Name",'),
 ('newjob', 'g&&e.jsxs("div",{style:{...Ke,marginBottom:12},children:[e.jsxs("div",', G + '"1fr 1fr 1fr",gap:8},children:[e.jsx(re,{l:"Name",s:2,children:e.jsx(window.__GcFI,'),
 ('list', 'children:E?"Edit Item":"Add New"}),e.jsx("div",', G + '`repeat(${Math.min(y.length,3)},1fr)`,gap:8},children:y.map('),   # New lead, Add expense, Change order
 ('sched', 'children:H?"Edit Item":"Add New"}),e.jsxs("div",', G + '"1fr 1fr 1fr",gap:8},children:[e.jsx(re,{l:"Title",s:2,'),
 ('jobsched', 'children:"+ Add Schedule Phase / Task"}),\n\ne.jsxs("div",', G + '"2fr 1fr 1fr 1fr 1fr",gap:6,alignItems:"end",marginBottom:8},children:['),
 ('invoice', '"New Client Invoice",children:[e.jsxs("div",', G + '"1fr 1fr 1fr",gap:8},children:['),
 ('payment', 'children:"💵 Record Payment / Receipt"}),e.jsxs("div",', G + '"1fr 1fr 1fr 1fr",gap:8},children:['),
]
for name, a, b in FORMS:
    assert t.count(a + b) == 1, (name, t.count(a + b))
    t = t.replace(a + b, a + b.replace('{style:', '{"data-gc-fgrid":"%s",style:' % name, 1))
CSS = ('<style id="gc-phoneform-css">/* patch PHONEFORM */@media (max-width:640px){'
       '[data-gc-fgrid]{grid-template-columns:minmax(0,1fr)!important}[data-gc-fgrid]>*{grid-column:1/-1!important;min-width:0}'
       '[data-gc-fgrid] input,[data-gc-fgrid] select,[data-gc-fgrid] textarea{max-width:100%}}</style>\n')
i = t.rindex('</script>') + len('</script>'); rest = t[i:]
t = t[:i] + rest.rstrip('\n') + '\n' + CSS
open(path, 'w', encoding='utf-8', newline='').write(t)
print('PHONEFORM: patched')
