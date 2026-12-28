#!/usr/bin/env python3
"""patch PAIDBACK (12/28): a payment somebody took off came back for everybody.
1) "Paid is paid on every copy" (_gcReconcilePaid, after a click and every 90 s): when any copy of a bill on this computer said paid, every other copy was made paid with the time of now. The screen
   keeps its older copy while a sheet is open, so an old screen that still said "paid" won over the bill whose payment had been taken off on another computer. Now a copy that knows more about the
   payments than the paid one (its history has a later entry, or the payment is marked taken off, or the ledger says a person decided otherwise) is left as it is; and what this job writes is never
   taken for a person's decision.
2) The disk guard ("a blank never wins") put the old check number, date and amount back on a bill whose payment had been taken off. A bill that knows the newest payment entry keeps its own
   payment fields, also the empty ones.
index.html only. Idempotent. usage: python3 tools/patch_PAIDBACK.py [dir]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(R, 'index.html'); t = open(P, encoding='utf-8', newline='').read()
if 'patch PAIDBACK' in t: print('index.html: already patched'); sys.exit(0)
def rep(a, b):
    global t
    if t.count(a) != 1: print('patch_PAIDBACK: a place %d times: %s' % (t.count(a), a[:90])); sys.exit(1)
    t = t.replace(a, b)
rep("  // who is paid, according to ANY copy anywhere (screen included)\n  var paid={};\n", "  // who is paid, according to ANY copy anywhere (screen included)\n  var paid={}, said={};\n")
rep("/* patch PAYLOST: a person decides in Data check, never today's date */) paid[iv.id]=iv.paidDate||today();\n",
    "/* patch PAYLOST: a person decides in Data check, never today's date */){ paid[iv.id]=iv.paidDate||today(); (said[iv.id]=said[iv.id]||[]).push(iv); }\n")
rep("  var fixed=0;\n  function heal(list){\n    var changed=false;\n", """  /* patch PAIDBACK: this copy knows more than every copy that says paid: the payment was taken off (or changed) later. An old screen never brings it back. */
  function knowsMore(iv){
    try{
      var I=window.GCOneSrc&&window.GCOneSrc.inv, L=said[iv.id]||[]; if(!I||!I.join) return false;
      if(L.length && !L.some(function(p){ return p===iv || window._gcInvIsPaid(I.join(p, iv)); })) return true;
      var G=window._gcDecisions&&window._gcDecisions.guard; if(!G) return false;
      var y=G('invs',[Object.assign({}, iv, {status:'paid', paid:true, paidDate:iv.paidDate||paid[iv.id]})])[0];
      return !!y && String(y.status||'').toLowerCase()!=='paid';
    }catch(e){ return false; }
  }
  var fixed=0;
  function heal(list){
    var changed=false;
""")
rep("      if(st!=='paid' || iv.paid!==true){\n        iv.status='paid'; iv.paid=true;\n", "      if(st!=='paid' || iv.paid!==true){\n        if(knowsMore(iv)) return;   /* patch PAIDBACK */\n        window.__gcNotPersonUntil=Math.max(+window.__gcNotPersonUntil||0, Date.now()+300);   /* this job is no person */\n        iv.status='paid'; iv.paid=true;\n")
rep("      if(!filled(out[k])) out[k]=nv;\n    });\n  }catch(e){ return newer; }\n  return out;\n", """      if(!filled(out[k])) out[k]=nv;
    });
    /* patch PAIDBACK: a bill that knows the newest payment entry keeps its own payment fields, also the empty ones (a payment taken off leaves no check number) */
    var PI = Array.isArray(newer.payHistory) && window.GCOneSrc && window.GCOneSrc.inv, kn = PI && PI.payKnown && PI.payFields ? PI.payKnown(newer) : '';
    if(kn && kn >= PI.payKnown(older)){
      PI.payFields.forEach(function(k){ if(filled(newer[k])) return; if(k in newer) out[k]=newer[k]; else delete out[k]; });
      if(!filled(newer.payments) && filled(older.payments)){ out.payments = newer.payments || []; out = PI.join(out, older); }   /* the rows: every one that was not taken off stays */
    }
  }catch(e){ return newer; }
  return out;
""")
open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print('index.html: patched PAIDBACK')
