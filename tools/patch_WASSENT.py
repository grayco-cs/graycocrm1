#!/usr/bin/env python3
"""patch WASSENT (12/24) — index.html, idempotent. The date sweep (_gcFixInvoiceDates) read the invoices from the browser's disk, which can be some
seconds older than the screen, and put that older list on the screen and in the cloud: a change made in the first seconds (a new due date, "It was
sent") was gone again. Now the newer copy of each invoice counts, and an invoice that is only on the screen yet stays.
"""
import os, sys
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html')
t = open(path, encoding='utf-8').read()
MARK = 'function _wsNewer('
if MARK in t:
    print('already patched'); sys.exit(0)


def rep(a, b):
    global t
    assert t.count(a) == 1, (t.count(a), a[:80])
    t = t.replace(a, b)


rep("window._gcFixInvoiceDates = async function(quiet){\n", """/* patch WASSENT: the newer copy of each invoice in a; one that is only in b stays too (not with same: just the ones in a) */
function _wsNewer(a, b, same){
  if(!Array.isArray(b)||!b.length) return a;
  var by={}, has={}, T=function(x){ var t=Date.parse(x&&x.updatedAt||''); return isFinite(t)?t:0; };
  b.forEach(function(x){ if(x&&x.id!=null) by[x.id]=x; });
  var out=a.map(function(x){ if(!x||x.id==null) return x; has[x.id]=1; var y=by[x.id]; return y&&T(y)>T(x)?y:x; });
  if(!same) b.forEach(function(x){ if(x&&x.id!=null&&!has[x.id]){ has[x.id]=1; out.unshift(x); } });
  return out;
}
window._gcFixInvoiceDates = async function(quiet){
""")
rep("      if(!Array.isArray(list)||!list.length) continue;\n      var changed=0;\n      list.forEach(function(inv){ if(window._gcNormalizeInvoice(inv))", "      if(!Array.isArray(list)||!list.length) continue;\n      if(i===0) list=_wsNewer(list,(window._crm&&window._crm.invoices)||null).map(function(x){ return x&&typeof x==='object'?Object.assign({},x):x; });\n      var changed=0;\n      list.forEach(function(inv){ if(window._gcNormalizeInvoice(inv))")
rep("          try{ if(window._setInvoices) window._setInvoices(list.slice()); }catch(e){}\n          try{ if(window._supaUpsert) window._supaUpsert('invs', list); }catch(e){}\n        }\n      }\n    }\n    // and whatever", "          try{ if(window._setInvoices) window._setInvoices(function(l){ return Array.isArray(l)&&l.length?_wsNewer(l, list, true):list.slice(); }); }catch(e){}\n          try{ if(window._supaUpsert) window._supaUpsert('invs', _wsNewer(list,(window._crm&&window._crm.invoices)||null)); }catch(e){}\n        }\n      }\n    }\n    // and whatever")
rep("""    inv.due=''; inv.dueDate='';
    return (inv.status+'|'+inv.due+'|'+inv.dueDate+'|'+inv.sentDate)!==before;
  }

  var s=window._gcInvSentDate(inv);""", """    inv.due=''; inv.dueDate='';
    if(inv.wasSent){ delete inv.wasSent; delete inv.shownAt; delete inv.shownBy; if(inv.sentHow==='sent before') delete inv.sentHow; inv.draftAt=new Date().toISOString(); }   /* patch WASSENT: "It was sent" is taken back: the next Send is a real one */
    return (inv.status+'|'+inv.due+'|'+inv.dueDate+'|'+inv.sentDate)!==before;
  }

  var s=window._gcInvSentDate(inv);""")
open(path, 'w', encoding='utf-8').write(t)
print('patched')
