#!/usr/bin/env python3
"""patch PHONEFORM: on a phone the columns of these forms stand under each other instead of running off the right edge: Edit Project and the
everyday forms built the same way. The form's box gets a mark (data-gc-fgrid); one style after the last script does it, only up to 640 px wide.
The pages around the forms (the job page, the projects list, the schedule) get a mark too (data-gc-fpage): on a phone long words and rows of buttons
wrap, so the page does not slide sideways. The late start of the phone's Home leaves a full job page that was opened on purpose in front.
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
PAGES = [   # the rows around the forms: (name, the words before, the words after)
 ('head', 'children:"← All Projects"}),e.jsxs("div",', '{style:{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:10},children:['),
 ('info', 'H==="overview"&&e.jsxs("div",', G + '"1fr 1fr",gap:10}'),
 ('jobs', 'const J=ye.filter(j=>(j.created||j.startDate||"2025-01-01").slice(0,4)===Ve);return e.jsxs("div",{children:[e.jsxs("div",', '{style:{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10},children:['),
 ('draws', 'const _pmts=j.drawPayments||[];return e.jsxs("div",{children:[e.jsx("div",', G + '"auto 1fr 1fr 1fr 120px",gap:"6px 10px",'),
 ('draws', 'Math.round(_totalPaid/j.contract*100):0;return e.jsxs("div",', G + '"auto 1fr 1fr 1fr 120px",gap:"6px 10px",'),
 ('tabs', 'children:"⋯ More"})]}),e.jsx("div",', '{style:{display:"flex",gap:0,marginBottom:8,borderBottom:`2px solid ${u.bdr}`},children:W.map(F=>{const xe=De'),
]
for name, a, b in PAGES:
    assert t.count(a + b) == 1, (name, t.count(a + b))
    t = t.replace(a + b, a + b.replace('{style:', '{"data-gc-fpage":"%s",style:' % name, 1))
# the late start of the phone's Home: not over the full job page a person opened on purpose
H = "if(!isField()||document.querySelector('#_gcJobPick,#_gcJobDash')) return; window._gcFieldHome(); },250)"
assert t.count(H) == 1, ('home', t.count(H))
t = t.replace(H, H.replace("'#_gcJobPick,#_gcJobDash'))", "'#_gcJobPick,#_gcJobDash')||(window._gcPhoneJob&&window._gcPhoneJob.full&&window._gcPhoneJob.full())/* patch PHONEFORM: nor over the full job page opened on purpose */)"))
CSS = ('<style id="gc-phoneform-css">/* patch PHONEFORM */@media (max-width:640px){'
       '[data-gc-fgrid]{grid-template-columns:minmax(0,1fr)!important}[data-gc-fgrid]>*{grid-column:1/-1!important;min-width:0}'
       '[data-gc-fgrid] input,[data-gc-fgrid] select,[data-gc-fgrid] textarea{max-width:100%}[data-gc-fgrid]{overflow-wrap:break-word}'
       '[data-gc-fpage="head"]>:first-child{min-width:0;overflow-wrap:break-word}[data-gc-fpage="info"]>:first-child b{min-width:0;overflow-wrap:anywhere}'
       '[data-gc-fpage="info"]{grid-template-columns:repeat(2,minmax(0,1fr))!important}[data-gc-fpage="info"]>*{min-width:0}'
       '[data-gc-fpage="draws"]{grid-template-columns:auto 1fr 1fr 1fr 0!important;column-gap:6px!important}'   # the fifth cell is empty in both rows
       '[data-gc-fpage="tabs"],[data-gc-fpage="jobs"],[data-gc-fpage="jobs"]>:last-child{flex-wrap:wrap}}</style>\n')
i = t.rindex('</script>') + len('</script>'); rest = t[i:]
t = t[:i] + rest.rstrip('\n') + '\n' + CSS
open(path, 'w', encoding='utf-8', newline='').write(t)
print('PHONEFORM: patched')
