#!/usr/bin/env python3
"""Idempotent patch EDITMIX (owner 12/3, URGENT): on a job page the header was one job (Head Start · PO O875) and the
✏️ Edit Project form right under it showed another record (the AutoMax "Commercial bid inquiry" job, PO Y768, bidding,
Construction, PM Unassigned). Saving would have written that job's values — and its id — over the Head Start job.
Cause: the form's open flag (q) and its values (z) live on the Projects screen, not on the job. "Delete Project" (inside the
form), "← All Projects" and every other way to another job left the form open with the old job's values; the header is
re-read from the job list by id, the form never was. Save did list.map(p => p.id === header.id ? {...p, ...form} : p): the
old job's whole record, id included, over the header's job.
• ✏️ Edit Project remembers the job (id) and a copy of it (window._gcEditMix.open).
• Another job on screen: nothing typed → the form re-binds to the header's job; typed → a small note, values kept, Save off.
• Save (window._gcEditMix.save): refused (toast, values kept) when the form's id ≠ the header's id or the job is deleted;
  otherwise only the fields changed in the form go onto the job as it is now (a sync's newer fields are kept), id = header's.
• The job changed underneath → "↻ Reload the form" note; deleted → note, Save off. Delete Project closes the form.
• ESTGROUP: estimates with no job / lead are grouped by client + street only when the address starts with a house number
  (never an empty or placeholder address such as "x", "TBD", "multiple").
Runtime: tools/editmix_tail.js (appended). Console: window._gcEditMix.state()"""
import sys, os
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
t = open(p, encoding='utf-8').read()
MARK = '__GC_PATCH_EDITMIX__'
if MARK in t: print('EDITMIX: already patched'); sys.exit(0)
def once(old, new):
    global t
    n = t.count(old); assert n == 1, ('EDITMIX anchor', n, old[:90]); t = t.replace(old, new)

# 1. ✏️ Edit Project: remember which job the form is for (and a copy of it)
once('onClick:()=>{De({...j}),ke(!0)},children:"✏️ Edit Project"}',
     'onClick:()=>{try{window._gcEditMix&&window._gcEditMix.open(j)}catch(_em){}/* patch EDITMIX */De({...j}),ke(!0)},children:"✏️ Edit Project"}')

# 2. the note above the form (another job / changed / deleted); re-binds an untouched form to the header's job
once('q&&e.jsxs("div",{style:{...Ke,marginBottom:12,borderLeft:`3px solid ${u.acc}`},children:[e.jsx("b",{style:{fontSize:14},children:"Edit Project"})',
     'q&&window._gcEditMix?window._gcEditMix.note(e,j,z,De,ke):null/* patch EDITMIX */,q&&e.jsxs("div",{style:{...Ke,marginBottom:12,borderLeft:`3px solid ${u.acc}`},children:[e.jsx("b",{style:{fontSize:14},children:"Edit Project"})')

# 3. Save: the values come from _gcEditMix.save(header job, form) — null = refused (the typed values stay)
once('e.jsx("button",{style:ht,onClick:(__adE)=>{/* patch ACTIVEDATES */',
     'e.jsx("button",{style:ht,onClick:((__emZ)=>(__adE)=>{const z=window._gcEditMix?window._gcEditMix.save(j,__emZ):__emZ;if(!z)return;/* patch EDITMIX */ /* patch ACTIVEDATES */')
once('se("Project updated"),ke(!1)},children:"Save"})',
     'se("Project updated"),ke(!1)})(z),children:"Save"})')

# 4. Delete Project (inside the form) closes the form
once('Wn(G=>G.filter(St=>St.id!==j.id)),Pe(null),se("Project deleted',
     'Wn(G=>G.filter(St=>St.id!==j.id)),ke(!1)/* patch EDITMIX */,Pe(null),se("Project deleted')

# 5. ESTGROUP: no client + address group without a real street (house number + name); never on "", "x", "TBD", "multiple"
once("function street(a){ var m = /^\\s*(\\d+)\\s+([A-Za-z0-9]+)/.exec(s(a)); return m ? (m[1] + ' ' + m[2]).toLowerCase() : normT(s(a).split(',')[0]); }",
     "function street(a){ var m = /^\\s*([1-9]\\d*)\\s+([A-Za-z][A-Za-z0-9]*)/.exec(s(a)); return m ? (m[1] + ' ' + m[2]).toLowerCase() : ''; }   /* patch EDITMIX: no house number → no street key (an empty / \"x\" / \"TBD\" / \"multiple\" address never groups) */")

# 6. the runtime
tail = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'editmix_tail.js'), encoding='utf-8').read()
assert '</script>' not in tail
t = t.rstrip('\n') + '\n<script>\n' + tail + '</script>\n'
assert t.count(MARK) == 1
open(p, 'w', encoding='utf-8').write(t)
print('EDITMIX: patched')
