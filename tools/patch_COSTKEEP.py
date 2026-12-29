#!/usr/bin/env python3
"""patch COSTKEEP (found 12/29) — the clean-up that runs 6.5 s after opening took a cost for a double when it had the same job, amount and words as
   another one, whatever the store or the day ("Lumber", twice the same amount). It left the screen, came back with the next read, and stayed out of
   the job's cost on that computer; opened by an admin or the office it was taken out of the
   shared list too, for everyone. Now it only takes the second row of the SAME sub bill, as before; the same purchase twice is found by the
   same-purchase check (samebuy.js), which archives and can be undone. Rows it took off before count again, unless a person deleted them.
   Run again: already patched. Test: tools/tests/test_COSTKEEP.mjs"""
import os, sys
F = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html')
t = open(F, encoding='utf-8', errors='surrogateescape', newline='').read()
if 'patch COSTKEEP' in t: print('already patched'); sys.exit(0)
def once(a, b):
    global t
    if t.count(a) != 1: sys.exit('COSTKEEP: %d of: %s' % (t.count(a), a[:90]))
    t = t.replace(a, b)
once("""    exp.forEach(function(e){
      if(!e){ return; }
      // key: prefer""", """    exp.forEach(function(e){
      if(!e){ return; }
      if(!e.subInvId){ out.push(e); return; }   /* patch COSTKEEP: only the same sub bill twice */
      // key: prefer""")
once("""async function gcDedupeExpenses(){
""", """/* patch COSTKEEP: what the clean-up took off before by the amount and the words is not held back any more (that list made this computer take the cost
   out of the shared list too). What a person deleted has its tombstone and stays deleted. Once per computer, before anything is read; the old list is kept. */
try{ (function(){ var K='gc_deleted_expenses', M='gc_costkeep_was'; if(localStorage.getItem(M)!==null) return;
  var l=JSON.parse(localStorage.getItem(K)||'[]')||[], T=JSON.parse(localStorage.getItem('gc_tombstones')||'{}')||{}; if(!Array.isArray(l)) l=[];
  localStorage.setItem(M, JSON.stringify(l)); if(l.length) localStorage.setItem(K, JSON.stringify(l.filter(function(id){ return !!T['expenses:'+id]; }))); })(); }catch(_cke){}
async function gcDedupeExpenses(){
""")
once("""      // key: prefer the linked sub-invoice id; else job+amount+normalized-desc
      var amt = Math.abs(parseFloat(e.amt!=null?e.amt:e.amount)||0);
      var descN = ((e.desc||'')+'').toLowerCase().replace(/\\s+/g,' ').trim();
      var key = e.subInvId ? ('sub:'+e.subInvId)
              : ((e.pid||'')+'|'+amt.toFixed(2)+'|'+descN);
""", """      var key = 'sub:'+e.subInvId;
""")
open(F, 'w', encoding='utf-8', errors='surrogateescape', newline='').write(t); print('patched')
