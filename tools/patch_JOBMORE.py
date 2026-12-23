#!/usr/bin/env python3
"""JOBMORE (owner 12/22): the job page shows ✏️ Edit Project, 📸 GrayCo Photos, 📄 Generate Proposal, 🏠 Customer portal, 🤝 Give to a sub and
⋯ More (every other header button); the tabs Overview, Schedule, Files & Docs, Expenses, Invoices & Payments, Estimates, Photos, Subs/Vendors,
COs and ⋯ More (the rest). Block: tools/jobmore.js, right after patch GIVESUB. A changed block is written again in place. Idempotent."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
t = open(p, encoding='utf-8', newline='').read(); blk = open(os.path.join(here, 'jobmore.js'), encoding='utf-8', newline='').read().strip(); n = 0
HEAD = '<script id="gc-patch-jobmore">'
if HEAD in t:
    i = t.find(HEAD); e = t.find('</script>', i) + 9
    if t[i:e] != blk: t = t[:i] + blk + t[e:]; n += 1
else:
    i = t.find('<script id="gc-patch-givesub">'); e = t.find('</script>', i)
    if i < 0 or e < 0: sys.exit('JOBMORE: patch GIVESUB not found')
    e += 9; t = t[:e] + '\n' + blk + t[e:]; n += 1
R = [
 ('onClick:()=>ls(j),children:"📄 Generate Proposal"})', '"data-jmk":"prop",onClick:()=>ls(j),children:"📄 Generate Proposal"})'),
 ('De({...j}),ke(!0)},children:"✏️ Edit Project"})]})', 'De({...j}),ke(!0)},"data-jmk":"edit",children:"✏️ Edit Project"}),window._gcJobMore?window._gcJobMore.headBtn(e):null/* patch JOBMORE */]})'),
 ('marginBottom:-2,whiteSpace:"nowrap"},children:G.l},G.id)}))})', 'marginBottom:-2,whiteSpace:"nowrap"},"data-jt":G.id,"data-jt-on":H===G.id?"1":void 0,children:G.l},G.id)}),window._gcJobMore?window._gcJobMore.tabBtn(e,(window.gcFeatureJobTabs&&window.gcFeatureJobTabs(_tabOrd||Ar))||_tabOrd||Ar,H,_,u):null/* patch JOBMORE */)})'),
 ("font-family:inherit\">📸 Open in GrayCo Photos</button>'", "font-family:inherit\" title=\"Open in GrayCo Photos\">📸 GrayCo Photos</button>'"),
]
for a, b in R:
    if b in t: continue
    if t.count(a) != 1: sys.exit('JOBMORE: %d of: %s' % (t.count(a), a[:70]))
    t = t.replace(a, b); n += 1
if n: open(p, 'w', encoding='utf-8', newline='').write(t)
print('JOBMORE patched (%d)' % n if n else 'JOBMORE already patched')
