#!/usr/bin/env python3
"""patch ROWFIX — Projects rows resolve by the job's own id (owner, live: a row showed PO M405 with another job's name and the
click opened a third job).

  python3 tools/patch_ROWFIX.py [index.html]

Root cause: the desk Projects list rows carried no job id in the DOM, so every script that decorates a row (💬 messages, 📸
photos, 🗑 bin, old ✕, ★ won-post) guessed the row's job from the PO / name TEXT through a PO→job map (the first or the last
job with that PO wins) and kept the button when the row was drawn again for another job. Two jobs with one PO (or one name) or
a list holding two copies of a job id (two React rows with the same key) gave decorations, and their clicks, the wrong job.

What it does (each step guarded; a second run prints "already patched"):
  1. loads /rowfix.js (window._gcRowFix: uniq / job / pidOf / jobAt / check — the self-check and the click guard);
  2. the React row: data-pid = jt.id (key is already jt.id), the list drawn once per job id, the name click opens the job by id;
  3. the 💬 list button, the 🗑 bin, the old ✕, the 📸 row button and the ★ read the row's data-pid first (PO / name only when a
     row has none) and a 💬 left from another job is replaced.
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..'))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
src = open(path, encoding='utf-8').read()
orig = src

def rep(old, new, mark):
    global src
    if mark in src:
        return
    assert src.count(old) == 1, (mark, src.count(old))
    src = src.replace(old, new)

# 1. load rowfix.js
A = '<script src="apprinbox.js" defer></script>   <!-- patch APPRINBOX: the Approvals inbox -->'
rep(A, A + '\n<script src="rowfix.js"></script>   <!-- patch ROWFIX: Projects rows, their decorations and clicks resolve by job id -->',
    'src="rowfix.js"')

# 2. the React Projects row
rep('(window._gcPL100?window._gcPL100.cut(kt,Ee+"|"+Ve+"|"+M):kt)/* patch OWN1209: the first 100 */.map(jt=>{',
    '(window._gcPL100?window._gcPL100.cut((window._gcRowFix?window._gcRowFix.uniq(kt):kt),Ee+"|"+Ve+"|"+M):(window._gcRowFix?window._gcRowFix.uniq(kt):kt))/* patch OWN1209: the first 100 */.map(jt=>{',
    'window._gcRowFix.uniq(kt):kt),Ee')
rep('e.jsxs("tr",{"data-gc-jo":(window._gcJOCls?window._gcJOCls(jt):""),style:{borderBottom:`1px solid ${u.bdr}`,background:jt.status==="lost"?"#fef2f210":""}',
    'e.jsxs("tr",{"data-pid":jt.id/* patch ROWFIX */,"data-gc-jo":(window._gcJOCls?window._gcJOCls(jt):""),style:{borderBottom:`1px solid ${u.bdr}`,background:jt.status==="lost"?"#fef2f210":""}',
    '"data-pid":jt.id/* patch ROWFIX */')
rep('e.jsx("b",{style:{cursor:"pointer",color:u.acc2},onClick:()=>{Pe(jt),_("overview")},children:jt.name})',
    'e.jsx("b",{style:{cursor:"pointer",color:u.acc2},onClick:()=>{Pe((window._gcRowFix&&window._gcRowFix.job(jt.id))||jt)/* patch ROWFIX: by id */,_("overview")},children:jt.name})',
    'window._gcRowFix.job(jt.id))||jt)/* patch ROWFIX: by id */')

# 3a. the 💬 list button
rep("        var proj=findProjectByPO(t);\n        if(!proj) continue;\n        if(el.nextSibling && el.nextSibling.className==='__gcListMsgBtn') continue;",
    "        var proj=(window._gcRowFix&&window._gcRowFix.jobAt(el))||(el.closest&&el.closest('tr[data-pid]')?null:findProjectByPO(t));   /* patch ROWFIX: the row's own job */\n"
    "        if(!proj) continue;\n"
    "        if(el.nextSibling && el.nextSibling.className==='__gcListMsgBtn'){ if(el.nextSibling.getAttribute('data-pid')===String(proj.id)) continue; el.nextSibling.remove(); }",
    '/* patch ROWFIX: the row\'s own job */')
# 3b. the old ✕
rep("function idForRow(tr, ix){\n  try{\n    /* the PO is its own cell",
    "function idForRow(tr, ix){\n  try{\n    var _rp=tr.getAttribute&&tr.getAttribute('data-pid'); if(_rp) return _rp;   /* patch ROWFIX */\n    /* the PO is its own cell",
    "var _rp=tr.getAttribute&&tr.getAttribute('data-pid'); if(_rp) return _rp;   /* patch ROWFIX */\n    /* the PO")
# 3c. the 🗑 bin
rep("function idForRow(tr, ix){\n  var c0 = tr.children[0], c1 = tr.children[1];",
    "function idForRow(tr, ix){\n  var _rp = tr.getAttribute && tr.getAttribute('data-pid'); if(_rp) return _rp;   /* patch ROWFIX */\n  var c0 = tr.children[0], c1 = tr.children[1];",
    "if(_rp) return _rp;   /* patch ROWFIX */\n  var c0")
# 3d. the 📸 row button
rep("    var id = (po && byPO[po]) || byName[n] || ''; var b = c1.querySelector('.gcu-rowcam');",
    "    var id = tr.getAttribute('data-pid') || (po && byPO[po]) || byName[n] || ''; var b = c1.querySelector('.gcu-rowcam');   /* patch ROWFIX: the row's id first */",
    "/* patch ROWFIX: the row's id first */")
# 3e. the ★ won-post
rep("    var pid = s(btns[i].getAttribute('data-pid')), q = by[pid]",
    "    var pid = s(tr.getAttribute('data-pid') || btns[i].getAttribute('data-pid')), q = by[pid]",
    "s(tr.getAttribute('data-pid') || btns[i].getAttribute('data-pid'))")

if src == orig:
    print('already patched')
else:
    open(path, 'w', encoding='utf-8').write(src)
    print('patched')
