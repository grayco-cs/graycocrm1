#!/usr/bin/env python3
"""patch_SUBSAVE.py — a sub changed in the first seconds after opening, or while the sub list was just being written, was lost (screen, disk and cloud):
  · the start-up join of the two sub lists read the screen, waited for the disk, and then put that older screen back → it reads the screen again after the wait
  · a save that came while another one was being written was skipped → it is written right after, one upload for all of them
  · the next change in the same moment started from the list before the last one → the list is current at once
Idempotent."""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
if 'patch SUBSAVE' in src:
    print('already patched'); sys.exit(0)
EDITS = [
  ("    if(typeof window.__GC_SET_SUBLIST__ === 'function'){ window.__GC_SET_SUBLIST__(list.slice()); return true; }",
   "    if(typeof window.__GC_SET_SUBLIST__ === 'function'){ window.__GC_SET_SUBLIST__(list.slice()); try{ if(window._crm) window._crm.subs = list; }catch(e2){} return true; }   /* patch SUBSAVE: current at once, the redraw comes later */"),
  ("""var writing = false;
async function saveBoth(list, why){
  if(!safeToSave(list)) return;
  if(writing) return; writing = true;
  try{
    try{ window.__GC_MANUAL_SAVE__ = true; }catch(e){}
    try{ await window.idbSet('vendors', list); }catch(e){}
    var justSubs = await writeSubsKey(list);
    try{ if(window._crm) window._crm.subs = list; }catch(e){}
    try{
""", """var writing = null, waiting = null;   /* patch SUBSAVE: the list being written, and the newest one that came meanwhile (it was skipped before = lost) */
function sameRows(a, b){ return a.length === b.length && a.every(function(r, i){ return r === b[i]; }); }
async function saveBoth(list, why){
  if(!safeToSave(list)) return;
  if(writing){ waiting = list; return; }
  try{
    try{ window.__GC_MANUAL_SAVE__ = true; }catch(e){}
    var justSubs = null, js;
    do{
      writing = list; waiting = null;
      try{ await window.idbSet('vendors', list); }catch(e){}
      js = await writeSubsKey(list); if(js) justSubs = js;
      if(waiting) list = waiting;
    }while(waiting);
    try{
"""),
  ("  } finally { writing = false; }\n", "  } finally { writing = null; }\n"),
  ("  var S = await read('subs');\n  var one = unify(V, S, live);\n", "  var S = await read('subs');\n  live = onScreen() || live;   /* patch SUBSAVE: as it is now, not before the disk answered */\n  if(!force && busy()) return;\n  var one = unify(V, S, live);\n"),
  ("""    if(writing) return;
    if(!Array.isArray(list) || !list.length) return;
    var snap = list.slice();
    clearTimeout(notifyPending);
""", """    if(!Array.isArray(list) || !list.length) return;
    if(writing){ if(!sameRows(list, waiting || writing)){ clearTimeout(notifyPending); saveBoth(list, 'changed while it was being written'); } return; }   /* patch SUBSAVE */
    var snap = list.slice();
    clearTimeout(notifyPending);
"""),
  ("window._gcOneListState = function(){ return { writing:writing,", "window._gcOneListState = function(){ return { writing:!!writing,"),
]
for a, b in EDITS:
    c = src.count(a); assert c == 1, ('anchor count != 1', a[:80], c)
    src = src.replace(a, b)
open(path, 'w', encoding='utf-8').write(src); print('patched SUBSAVE')
