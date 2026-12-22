#!/usr/bin/env python3
"""patch KEEPPHOTO (overnight test 12/22): a photo / paper / receipt that finished uploading a few seconds after the last tap waited for the NEXT
tap before it was put on the job (the "only your clicks redraw the screen" hold). Close the page first and its record was lost. Now an ADD to
the documents, expenses or invoices goes in by itself as soon as no form is open and nobody is typing (checked on this device only, and only
while something waits). Background lists still wait for a click. Idempotent."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = orig = open(path, encoding='utf-8').read()
E = [("  if(!pending[name]) order.push(name);\n  pending[name]=args; queuedAt[name]=Date.now();\n}\n",
"""  if(!pending[name]) order.push(name);
  pending[name]=args; queuedAt[name]=Date.now();
  if(isAdd && ADDS[name]) addSoon(name);   /* __GC_PATCH_KEEPPHOTO__ */
}
/* patch KEEPPHOTO: an upload that finished after the last tap is put in by itself, once nothing is open on the screen */
var ADDS={ _setProjectDocs:1, _setExpenses:1, _setInvoices:1 }, addWait=null, addNames={};
function addSoon(name){
  addNames[name]=1; if(addWait) return;
  (function look(ms){ addWait=setTimeout(function(){
    addWait=null; var left=Object.keys(addNames).filter(function(n){ return !!pending[n]; });
    if(!left.length){ addNames={}; return; }
    if(!nothingOpen() || inABox() || Date.now()-lastKey<3000) return look(1000);
    addNames={};
    left.forEach(function(n){ var a=pending[n], f=inner[n]; if(!a || typeof f!=='function') return; delete pending[n]; order=order.filter(function(x){ return x!==n; }); try{ f.apply(window, a); }catch(e){} });
  }, ms); })(400);
}
"""),
("function queue(name, args){\n  try{ if(window.__gcSafePark)", "function queue(name, args){\n  var isAdd=!!args && typeof args[0]==='function';   /* KEEPPHOTO: before the hold turns a list into an update */\n  try{ if(window.__gcSafePark)")]
E.append(("  try{ if(document.querySelector('[role=\"dialog\"], .modal:not([hidden]), #_gcInvReview')) return false; }catch(e){}\n  return true;\n}\ndocument.addEventListener('pointerdown'",
"  /* KEEPPHOTO: only a window the person can SEE counts (a hidden panel on the job page held every update for good) */\n  try{ if([].some.call(document.querySelectorAll('[role=\"dialog\"], .modal:not([hidden]), #_gcInvReview'), function(d){ return d.getClientRects().length>0; })) return false; }catch(e){}\n  return true;\n}\ndocument.addEventListener('pointerdown'"))
if 'KEEPPHOTO: only a window the person can SEE' in src: print('KEEPPHOTO: already patched')
else:
    for a, b in E:
        if b in src: continue
        assert src.count(a) == 1, a[:60]; src = src.replace(a, b)
    open(path, 'w', encoding='utf-8').write(src); print('KEEPPHOTO: patched')
