#!/usr/bin/env python3
"""Idempotent patch SUBJOB (owner 12/10): "i added sub here it should put the job in their portal, it made an auto pop up email
i dont want that, i just want it in their portal"
- The job's Subs & Vendors form: "Add to Project" no longer opens a Gmail compose by itself (the old setTimeout(Ta(V), 800)).
  The row's ✉️ is the manual way to e-mail a sub. Adding from the form sends the sub nothing.
- The row is tied to the sub's record (id → e-mail → exact name) on add, on a status change and on Select / Award, so the job is
  in their portal; status Removed archives the row (the job leaves their portal), another status revives it.
- Each row: "✓ In their portal" / "Not on the portal yet — 📨 Invite" (opens the 🔗 link sheet) / "Not tied to a sub in the Subs list".
Server side: portal-access s-link op 'account', rowIsSub e-mail match (a row with no id). Runtime: tools/subjob_tail.js (appended).
Console: window._gcSubJob.state()"""
import sys, os
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
t = open(p, encoding='utf-8').read()
MARK = '__GC_PATCH_SUBJOB__'
if MARK in t: print('SUBJOB: already patched'); sys.exit(0)
assert '__GC_PATCH_SUBJOBS__' in t, 'SUBJOB needs patch SUBJOBS first'
def once(old, new):
    global t
    n = t.count(old); assert n == 1, ('SUBJOB anchor', n, old[:100]); t = t.replace(old, new)

# 1. no automatic e-mail after "Add to Project"
once('V.email&&setTimeout(()=>{Ta(V)},800)}},Yr=',
     'void 0/* patch SUBJOB: no automatic e-mail — the row\'s ✉️ is the person\'s choice */}},Yr=')
# 2. the row's status select: tie the row; Removed archives, another status revives
once('onChange:V=>{const pe=[...va];pe[nn]={...pe[nn],status:V.target.value},Wn(',
     'onChange:V=>{const pe=[...va];pe[nn]=window._gcSubJob?window._gcSubJob.status(pe[nn],V.target.value,n.name):{...pe[nn],status:V.target.value}/* patch SUBJOB */,Wn(')
# 3. Select / Award tick: tie the row
once('ya=Ze=>{const nn=[...j.subs||[]];nn[Ze]={...nn[Ze],selected:!nn[Ze].selected},Wn(',
     'ya=Ze=>{const nn=[...j.subs||[]];nn[Ze]=window._gcSubJob?window._gcSubJob.link({...nn[Ze],selected:!nn[Ze].selected}):{...nn[Ze],selected:!nn[Ze].selected}/* patch SUBJOB */,Wn(')
# 4. the row's portal note under the name
once('e.jsx("b",{style:{cursor:"pointer",color:u.acc2},onClick:()=>Yr(Ze,nn),children:Ze.name}),',
     'e.jsx("b",{style:{cursor:"pointer",color:u.acc2},onClick:()=>Yr(Ze,nn),children:Ze.name}),window._gcSubJob?window._gcSubJob.rowNote(e,Ze):null/* patch SUBJOB: in their portal / not on the portal yet — 📨 Invite */,')
# 5. the manual ✉️
once('onClick:()=>Ta(Ze),title:"Email scope to sub",children:"📧"}',
     'onClick:()=>Ta(Ze),title:"E-mail this sub the scope (opens Gmail — only when you tap)",children:"✉️"}')

# 6. the runtime
tail = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'subjob_tail.js'), encoding='utf-8').read()
assert '</script>' not in tail and MARK in tail
t = t.rstrip('\n') + '\n<script>\n' + tail + '</script>\n'
assert t.count(MARK) == 1
open(p, 'w', encoding='utf-8').write(t)
print('SUBJOB: patched')
