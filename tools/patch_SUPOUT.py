#!/usr/bin/env python3
"""SUPOUT: Accounting > Money out did not show the bills typed in with "Add a supplier bill" anywhere (Everyone we owe has them), so somebody paying from
this page missed them. They now have their own section under the Friday groups, with their own total; the four numbers on top stay what they were and the
section says so. The note about the Friday rule said the rule of before 12/14. Idempotent."""
import sys, os
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
if os.path.isdir(p): p = os.path.join(p, 'index.html')
t = open(p, encoding='utf-8', newline='').read()
if 'patch SUPOUT' in t: print(p + ' already patched'); sys.exit(0)
def rep(a, b):
    global t
    assert t.count(a) == 1, (t.count(a), a[:70])
    t = t.replace(a, b)
rep("""  if(!rows.length) h+='<div class="gck-sec"><div class="gck-empty">Nothing waiting to be paid'""", """  /* patch SUPOUT: bills typed in as a supplier bill are paid on their own due date */
  var sup=((crm().invoices)||[]).filter(function(x){ return x && /^supplier$/i.test(String(x.type||'')) && !x.deleted && !/^(paid|void|voided|cancel+ed|denied|rejected|draft|deleted|merged)$/i.test(String(x.status||'').trim()); }).map(function(x){
    var P=window._gcPartPaid?window._gcPartPaid(x):null, j=(crm().projects||[]).filter(function(p){ return p&&p.id===x.pid; })[0]||{};
    return {id:x.id, pid:x.pid||'', who:x.sub||x.supplier||x.vendor||'', num:x.invNum||x.num||'', job:j.name||'', pay:String(x.dueDate||x.due||'').slice(0,10), recv:String(x.recvDate||x.date||'').slice(0,10), amount:P?P.left:(parseFloat(x.amt!=null?x.amt:x.amount)||0), part:P&&window._gcPartPaid.line?window._gcPartPaid.line(x):''}; })
    .filter(function(x){ return x.amount>0.004 && matches({a:x.who,b:x.job,c:x.num,d:String(x.amount),e:x.pay}); }).sort(function(a,b){ return String(a.pay||'9').localeCompare(String(b.pay||'9')); });
  if(sup.length) h+='<div class="gck-sec" id="gck-out-sup"><div class="gck-sech"><h2>Supplier bills · paid on their own due date</h2><div class="r"><b>'+money(sum(sup))+'</b> <button type="button" class="gck-btn s gck-noprint" onclick="window._gcOpenPayEveryone&&window._gcOpenPayEveryone()">Everyone we owe</button></div></div>'
    +table('out_sup',[
      {h:'Due', v:function(x){ return x.pay; }, f:function(x){ return x.pay?fmtDay(x.pay):'no due date'; }},
      {h:'Supplier', v:function(x){ return x.who; }, f:function(x){ return esc(x.who)+(x.num?' <span class="gck-tag">'+esc(x.num)+'</span>':'')+(x.part&&window._gcPartPaid.box?window._gcPartPaid.box(x.part):''); }},
      {h:'Job', m:1, v:function(x){ return x.job; }, f:function(x){ return x.pid?jobLink(x.pid, x.job):''; }},
      {h:'Received', m:1, v:function(x){ return x.recv; }, f:function(x){ return x.recv?fmtDay(x.recv):''; }},
      {h:'Amount', n:1, v:function(x){ return x.amount; }, f:function(x){ return '<button class="gck-a" data-act="inv:'+esc(x.id)+'">'+money(x.amount)+'</button>'; }}
    ], sup, ['Total','','','',money(sum(sup))])+'<div class="gck-note">Not counted in the four numbers at the top.</div></div>';
  if(!rows.length && !sup.length) h+='<div class="gck-sec"><div class="gck-empty">Nothing waiting to be paid'""")
rep("""in by Wednesday → paid the following Friday; Thursday–Sunday → the following Friday; subs marked""", """in by Wednesday → paid Friday of the next week; Thursday to Sunday → the Friday after that; subs marked""")
rep("""x.recv||'',x.amount,[x.held||x.note||'',x.part].filter(Boolean).join(' · ')]; })); };
  return h;
}

/* ── NEXT 8 WEEKS""", """x.recv||'',x.amount,[x.held||x.note||'',x.part].filter(Boolean).join(' · ')]; })).concat(sup.map(function(x){ return [x.pay,'supplier','supplier bill',x.who,x.job,x.num,x.recv,x.amount,x.part]; })); };
  return h;
}

/* ── NEXT 8 WEEKS""")
open(p, 'w', encoding='utf-8', newline='').write(t); print(p + ' patched')
