#!/usr/bin/env python3
"""patch_UNSENTGO.py [index.html] — __GC_PATCH_UNSENTGO__ — "1 invoice made but NOT sent yet · Open" in the morning window (and on the To-Do list).
A PM has no Invoices menu entry: the row said "not on your tab list" and stopped with an error. It opens the job of that invoice at its Invoices; people with the
Invoices page go there as before. A sub's bill (nobody sends it) is not counted. Test: tools/tests/test_UNSENTGO_fn.mjs. A second run prints "already patched"."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
if '__GC_PATCH_UNSENTGO__' in src:
    print('already patched'); sys.exit(0)
def rep(old, new):
    global src
    assert src.count(old) == 1, (old[:80], src.count(old)); src = src.replace(old, new)
rep("""      var myUnsent=invs.filter(function(iv){
        if(!iv) return false;
""", """      UNSENT=[];
      var myUnsent=invs.filter(function(iv){
        if(!iv || iv.type==='sub' || iv.type==='vendor' || iv.type==='supplier') return false;   /* patch UNSENTGO: a bill we got is not ours to send */
""")
rep("""      if(myUnsent.length){
        out.push({icon:'📤',""", """      UNSENT=myUnsent;
      if(myUnsent.length){
        out.push({icon:'📤',""")
rep("""();document.getElementById(\\'_dailyDig\\').remove()') : '';""", """();var d=document.getElementById(\\'_dailyDig\\');if(d)d.remove()') : '';""")
rep("""  function lines(){
    var u=me(); var name=(u.name||'').split(' ')[0]||'there';
""", """  var UNSENT=[];
  function lines(){
    var u=me(); var name=(u.name||'').split(' ')[0]||'there';
""")
rep("""      try{ if(window._setView){ window._setView('invoices'); } }catch(e){}
      var d=document.getElementById('_dailyDig'); if(d) d.remove();
""", """      var d=document.getElementById('_dailyDig'); if(d) d.remove();
      /* __GC_PATCH_UNSENTGO__ — no Invoices page for this person: the invoice's own job, at its Invoices */
      try{ if(typeof window._gcViewAllowed==='function' && !window._gcViewAllowed('invoices') && typeof window._navToJob==='function'){
        lines(); var iv=UNSENT[0], pid=iv && (iv.pid||iv.projectId);
        if(!pid && iv && iv.project) pid=(((crm().projects)||[]).filter(function(p){ return p && p.name===iv.project; })[0]||{}).id;
        if(pid){ window._navToJob(pid); setTimeout(function(){ try{ window._gcOpenJobTab(pid,'invoices'); }catch(e){} }, 900); return; }
      } }catch(e){}
      try{ if(window._setView){ window._setView('invoices'); } }catch(e){}
""")
open(path, 'w', encoding='utf-8').write(src)
print('patched')
