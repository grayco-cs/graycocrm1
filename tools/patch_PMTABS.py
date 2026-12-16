#!/usr/bin/env python3
"""patch PMTABS (owner 12/16: "as admin i want to see all my PMs' projects next to these [tabs] … we will hire 2 more coming up so
make sure they can flow seamlessly into this CRM.")

  Projects page, the "🏢 All Projects (n)" / "👤 My Projects (n)" row: for the people who see All Projects (admins and the office —
  the same _gcIsOwnerAdmin gate), one more tab per ACTIVE person whose role is a PM-type role (Project Manager / APM, by the page's
  role rule window._gcPickRoles.kinds), "👤 <first name> (n)", ordered by name. A tab lists that person's jobs by the same rule as
  "My Projects" (window._gcSamePM). The year row (2026 / All) and the status cards work on it, as they do on All / My.
  The tab row scrolls sideways on a phone (the page does not).
    1. the list (`de`): M = "pm:<key>" → window._gcPmTabs.jobs(Wt, M)
    2. the tab row: data-gc-pmtabs, the underline as an inset shadow (so the row can scroll without clipping the tab underline)
    3. the tabs after "👤 My Projects"
    4. <script id="gc-patch-pmtabs"> = tools/pmtabs_block.js word for word, after the APMROLE block
    5. 🕘 Recent activity is the list's default order (was Started ▼): newest MANUAL change first — the tab's PM's own (or the
       signed-in person's), then anyone's, then the created date; no manual data → bottom. A column click still sorts by it;
       the "🕘 Recent activity" chip above the table brings it back. Stamp + order: _gcPmTabs (pmtabs_block.js).
  The stamp's "before" picture is the last saved job list, or (nothing saved yet — the page loads for many seconds and its own first
  saves come later) the job list on screen at the person's click. A page with an older copy of the block gets the current one.
Idempotent: every anchor is asserted to be there exactly once; a second run prints "already patched".
Usage: python3 tools/patch_PMTABS.py [index.html]"""
import os, sys
here = os.path.dirname(os.path.abspath(__file__))
root = os.path.dirname(here)
P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, 'index.html')
MARK = '__GC_PATCH_PMTABS__'
src = open(P, encoding='utf-8').read()
block = open(os.path.join(here, 'pmtabs_block.js'), encoding='utf-8').read()
assert MARK in block
if MARK in src:
    # the page has the patch: keep its <script id="gc-patch-pmtabs"> word for word the same as tools/pmtabs_block.js
    OPEN = '<script id="gc-patch-pmtabs">\n'
    assert src.count(OPEN) == 1, ('PMTABS script', src.count(OPEN))
    a = src.index(OPEN) + len(OPEN); b = src.index('</script>', a)
    want = block + ('' if block.endswith('\n') else '\n')
    if src[a:b] == want:
        print('PMTABS: already patched'); sys.exit(0)
    src = src[:a] + want + src[b:]
    open(P, 'w', encoding='utf-8').write(src)
    print('PMTABS: the helper block brought up to date from tools/pmtabs_block.js in ' + P); sys.exit(0)

def rep(old, new, tag):
    global src
    n = src.count(old)
    assert n == 1, ('PMTABS anchor', tag, n)
    src = src.replace(old, new)

# 1. the list
rep('(M==="mine"?Wt.filter(j=>(window._gcSamePM?window._gcSamePM(j.pm,_gcVo,j):j.pm===_gcVo.name)):Wt))/* patch MULTICO: the picked company */',
    '(M==="mine"?Wt.filter(j=>(window._gcSamePM?window._gcSamePM(j.pm,_gcVo,j):j.pm===_gcVo.name)):(window._gcPmTabs&&window._gcPmTabs.isKey(M)?window._gcPmTabs.jobs(Wt,M)/* patch PMTABS: one PM\'s jobs */:Wt)))/* patch MULTICO: the picked company */',
    'list')

# 2. the tab row
rep('e.jsxs("div",{style:{display:"flex",gap:0,marginBottom:8,borderBottom:`2px solid ${u.bdr}`},children:[_gcIsOwnerAdmin?e.jsxs("button",{onClick:()=>N("all")',
    'e.jsxs("div",{"data-gc-pmtabs":"1"/* patch PMTABS: scrolls sideways on a phone */,style:{display:"flex",gap:0,marginBottom:8,paddingBottom:2,boxShadow:`inset 0 -2px 0 ${u.bdr}`},children:[_gcIsOwnerAdmin?e.jsxs("button",{onClick:()=>N("all")',
    'row')

# 3. the tabs
rep('children:["👤 My Projects (",Oe,")"]})]}),',
    'children:["👤 My Projects (",Oe,")"]}),(_gcIsOwnerAdmin&&window._gcPmTabs?window._gcPmTabs.people().map(pt=>e.jsxs("button",{"data-pmtab":pt.key,title:pt.name+" — "+(pt.user.role||""),onClick:()=>N(pt.key),style:{padding:"6px 16px",border:"none",background:"none",borderBottom:M===pt.key?`2px solid ${u.acc}`:"2px solid transparent",color:M===pt.key?u.acc:u.tx2,fontWeight:M===pt.key?700:400,fontSize:12,cursor:"pointer",fontFamily:"inherit",marginBottom:-2},children:["👤 ",pt.label," (",window._gcPmTabs.jobs(Wt,pt.key).length,")"]},pt.key)):null)/* patch PMTABS: one tab per active PM / APM, by role */]}),',
    'tabs')

# 5. the default order: 🕘 Recent activity (newest manual work first), not Started ▼
rep('[xe,X]=ce.useState({k:"startDate",d:"desc"})', '[xe,X]=ce.useState({k:"recent",d:"desc"})/* patch PMTABS: Recent activity */', 'default sort')
rep(':Tt==="endDate"?(Mt=jt.endDate||"",ln=at.endDate||"",le*Mt.localeCompare(ln)):0})',
    ':Tt==="endDate"?(Mt=jt.endDate||"",ln=at.endDate||"",le*Mt.localeCompare(ln)):Tt==="recent"&&window._gcPmTabs?window._gcPmTabs.cmpRecent(jt,at,window._gcPmTabs.who(M,_gcVo))/* patch PMTABS */:0})',
    'recent sort')
rep('return e.jsxs("div",{"data-gc-pl100":"1",children:[',
    'return e.jsxs("div",{"data-gc-pl100":"1",children:[e.jsxs("div",{"data-gc-sortnote":"1"/* patch PMTABS */,style:{display:"flex",alignItems:"center",flexWrap:"wrap",gap:6,fontSize:11,color:u.tx2,margin:"0 0 6px"},children:["Sort:",e.jsx("button",{"data-gc-sort-recent":"1",onClick:()=>X({k:"recent",d:"desc"}),style:{padding:"3px 10px",borderRadius:12,border:`1px solid ${xe.k==="recent"?u.acc:u.bdr}`,background:"transparent",color:xe.k==="recent"?u.acc:u.tx2,fontWeight:xe.k==="recent"?700:500,fontSize:11,cursor:"pointer",fontFamily:"inherit"},children:"🕘 Recent activity"+(xe.k==="recent"?" ▼":"")}),e.jsx("span",{children:xe.k==="recent"?"newest manual work first · click a column to sort by it":"click to put the newest manual work first again"})]}),',
    'sort note')

# 4. the helper
rep("try { console.log('[GC] Assistant Project Manager role (patch APMROLE): _gcApm.state()'); } catch (e) {}\n})();\n</script>\n",
    "try { console.log('[GC] Assistant Project Manager role (patch APMROLE): _gcApm.state()'); } catch (e) {}\n})();\n</script>\n"
    '<script id="gc-patch-pmtabs">\n' + block + ('' if block.endswith('\n') else '\n') + '</script>\n',
    'script')

assert src.count(MARK) >= 1
open(P, 'w', encoding='utf-8').write(src)
print('PMTABS: patched ' + P)
