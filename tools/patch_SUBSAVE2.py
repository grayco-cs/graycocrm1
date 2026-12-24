#!/usr/bin/env python3
"""patch_SUBSAVE2.py — follow-up of SUBSAVE:
  · when two copies of one sub are joined on this computer, the newer one wins and what it has emptied stays empty (before: the copy on the screen, however old, and a cleared phone came back)
  · a sub already under `subs` takes the newer copy also when the row has no isSub mark (before: that copy stayed old, and servers that read it used the old phone / trade)
  · the staff list goes through the same guard as jobs, invoices and leads: a newer copy of a person is never put back to an older one by a list that was read before a wait;
    Disable / Enable and the pay structure write a time stamp, so they win over an older copy
Idempotent."""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
if 'patch SUBSAVE2' in src:
    print('already patched'); sys.exit(0)
EDITS = [
  ("var newer = {}, upd = 0; subsOf(full).forEach(", "var newer = {}, upd = 0; (full||[]).forEach("),
  ("               _setCustomers:'customers' };   /*CUSTRACE*/", "               _setUsers:'users',   /* patch SUBSAVE2: the staff list too */\n               _setCustomers:'customers' };   /*CUSTRACE*/"),
  ("Ne.id===ye.id?{...Ne,active:!Ne.active}:Ne", "Ne.id===ye.id?{...Ne,active:!Ne.active,...((window._gcPeopleStamp&&window._gcPeopleStamp(Ne,{active:!Ne.active}))||{}),updatedAt:new Date().toISOString()}:Ne"),
  ("$e.id===F?{...$e,...X}:$e", "$e.id===F?{...$e,...X,...((window._gcPeopleStamp&&window._gcPeopleStamp($e,X))||{}),updatedAt:new Date().toISOString()}:$e"),
  ("""function blend(keep, add){
  var out = {}, k;
""", """function blend(keep, add){
  var sk = stampOf(keep), sa = stampOf(add), later = !!(sk && sa && sk !== sa);   /* patch SUBSAVE2: the newer copy first; what it emptied stays empty */
  if(later && sa > sk){ var older = keep; keep = add; add = older; }
  var out = {}, k;
"""),
  ("    if(!empty || !(k in out)) out[k] = v;\n  }\n  try{\n    var fa = Array.isArray(keep.files)", "    if(!empty || later || !(k in out)) out[k] = v;\n  }\n  try{\n    var fa = Array.isArray(keep.files)"),
  ("window._setUsers=window._setUsers||Ya;", "window._setUsers=window._setUsers||(window.__gcSafeSetter?window.__gcSafeSetter(\"_setUsers\",Ya):Ya);/* patch SUBSAVE2 */"),
]
for a, b in EDITS:
    c = src.count(a); assert c == 1, ('anchor count != 1', a[:80], c)
    src = src.replace(a, b)
open(path, 'w', encoding='utf-8').write(src); print('patched SUBSAVE2')
