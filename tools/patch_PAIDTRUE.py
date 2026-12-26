#!/usr/bin/env python3
"""patch PAIDTRUE (code check 12/25, money 1 + 8): a job is completed on money that came in, and a voided invoice holds nothing.

  python3 tools/patch_PAIDTRUE.py [index.html]

  · "Mark job complete" said "the final payment is not in yet" and completed the job anyway, and marked every customer invoice paid
    (sent, part-paid, voided ones). It stops after the message.
  · _gcMarkJobPaid no longer makes money up: an invoice becomes paid only when nothing is owed on it (GCOneSrc.inv.balance). A
    customer's check (amount given) goes on the oldest open invoices. FINAL completes the job only when no invoice is open.
  · one list, window._gcLiveInvs (customer invoices of a job, not voided / cancelled / denied / archived / draft), decides "is it all
    paid" for the completion, the commission, the My pay screen and the CRM audit.
  · second step (PAIDTRUE 2): FINAL ticked while an invoice is open is remembered; the job completes when those invoices are paid.
Idempotent: a re-run prints "already patched". Every anchor must be there exactly once.
"""
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
MARK = '/* patch PAIDTRUE'
EDITS = [
 ("the list", 1,
"""  function isFinalPaymentIn(job, invoices){
    var clientInvs=(invoices||[]).filter(function(iv){return iv&&iv.pid===job.id&&iv.type==='client';});
""",
"""  /* patch PAIDTRUE: the customer invoices of a job that count — not voided, cancelled, denied, archived or draft */
  window._gcLiveInvs = function(list, pid){
    var M=window.GCOneSrc&&window.GCOneSrc.inv;
    return (list||[]).filter(function(iv){
      if(!iv||iv.pid!==pid||iv.type!=='client') return false;
      if(M&&M.isDead ? M.isDead(iv) : (iv.deleted===true||iv.archived===true||/void|deleted|declined|denied|cancel|rejected/i.test(iv.status||''))) return false;
      return !/draft|pm_review/i.test(iv.status||'');
    });
  };
  function isFinalPaymentIn(job, invoices){
    var clientInvs=window._gcLiveInvs(invoices, job.id);
"""),
 ("final payment", 1,
"""    return (allPaid && fullyBilled) || job._finalPaymentRecorded===true;
""",
"""    return allPaid && (fullyBilled || job._finalPaymentRecorded===true);   /* patch PAIDTRUE: an invoice still open is never "final payment in" */
"""),
 ("button gate", 1,
"""      var payIn = isFinalPaymentIn(job, invoices);
      var punch = isPunchClear(job);
""",
"""      var _pc=window._gcPayReviewCore, _c=window._crm||{}, _mo=_pc&&_pc.moneyOpen ? _pc.moneyOpen(job, invoices, (_c.changeOrders||[]).concat(_c.cos||[])) : null;   /* patch PAIDTRUE: the complete gate's own rule (no contract amount, nothing owed) */
      var payIn = isFinalPaymentIn(job, invoices) || !!(_mo&&_mo.ok);
      var punch = isPunchClear(job);
"""),
 ("button stop", 1,
"""It will complete automatically when the final payment is recorded.'); }
""",
"""It will complete automatically when the final payment is recorded.'); return; }   /* patch PAIDTRUE */
"""),
 ("mark paid", 1,
"""  window._gcMarkJobPaid = function(jobId, isFinal){
    var invoices=(window._crm&&window._crm.invoices)||[];
    var today=window._gcDay();
    if(window._setInvoices){
      window._setInvoices(function(list){ return (list||[]).map(function(iv){
        if(iv&&iv.pid===jobId&&iv.type==='client'&&(iv.status||'').toLowerCase()!=='paid'){
          return Object.assign({}, iv, { status:'paid', paidDate:today, recvDate:today });
        }
        return iv;
      }); });
    }
    // if final, also mark the job complete so the chain (thank-you + commission) fires
    if(isFinal && window._setProjects){
      window._setProjects(function(list){ return (list||[]).map(function(p){
        return p&&p.id===jobId ? Object.assign({}, p, { pct:100, status:(/(completed|closed)/i.test(p.status||'')?p.status:'completed'), _finalPaymentRecorded:true, _finalPaidDate:today }) : p;
      }); });
    }
""",
"""  /* patch PAIDTRUE: only money really received closes an invoice. amt = a customer's check not yet on an invoice: it goes on the oldest open ones */
  window._gcMarkJobPaid = function(jobId, isFinal, amt){
    var today=window._gcDay(), M=window.GCOneSrc&&window.GCOneSrc.inv, payId='PAY-'+Date.now().toString(36).toUpperCase(), left=null;
    function owed(iv){ return M&&M.balance ? M.balance(iv) : ((iv.status||'').toLowerCase()==='paid' ? 0 : (parseFloat(iv.amt||iv.amount)||0)); }
    function settle(list){
      var put=Math.max(0, parseFloat(amt)||0), next={}, open=0;
      window._gcLiveInvs(list, jobId).sort(function(a,b){ return String(a.date||a.due||'').localeCompare(String(b.date||b.due||'')); }).forEach(function(iv){
        var n=iv, b=owed(iv);
        if(b>0.005 && put>0.005 && M && M.withPayment){
          var take=Math.min(put,b), f=M.withPayment(iv, { id:payId+'-'+iv.id, amount:take, date:today, method:'Check' });
          if(f){ n=Object.assign({}, iv, f); put=Math.round((put-take)*100)/100; b=owed(n); }
        }
        if(Math.abs(b)<=0.005){ if((n.status||'').toLowerCase()!=='paid'){ var d=n.paidDate||n.lastPaidDate||today; n=Object.assign({}, n, { status:'paid', paidDate:d, recvDate:n.recvDate||d }); } }
        else if(b>0) open+=b;
        if(n!==iv) next[iv.id]=Object.assign(n, { updatedAt:new Date().toISOString() });
      });
      left=open;
      return Object.keys(next).length ? (list||[]).map(function(iv){ return iv&&next[iv.id]&&iv.pid===jobId ? next[iv.id] : iv; }) : list;
    }
    if(window._setInvoices) window._setInvoices(settle);
    // if final, also mark the job complete so the chain (thank-you + commission) fires — only when no invoice of the job is still open
    function finish(){
      if(left===null) settle((window._crm&&window._crm.invoices)||[]);
      if(left>0.005){ setTimeout(function(){ if(window._gcPT2Note||window._gcToast) (window._gcPT2Note||window._gcToast)('The job is not completed: an invoice on it still has money owed. It can be completed when that is paid or voided.'); }, 700); return; }
      if(window._setProjects) window._setProjects(function(list){ return (list||[]).map(function(p){
        return p&&p.id===jobId ? Object.assign({}, p, { pct:100, status:(/(completed|closed)/i.test(p.status||'')?p.status:'completed'), _finalPaymentRecorded:true, _finalPaidDate:today }) : p;
      }); });
    }
    if(isFinal){ if(left===null) setTimeout(finish, 120); else finish(); }
"""),
 ("record a check", 1,
"        if(window._gcMarkJobPaid) window._gcMarkJobPaid(jobId, isFinal);\n        ov.remove();",
"        if(window._gcMarkJobPaid) window._gcMarkJobPaid(jobId, isFinal, amt);   /* patch PAIDTRUE */\n        ov.remove();"),
 ("check written", 1,
"      if(window._gcMarkJobPaid) window._gcMarkJobPaid(chk.jobId, !!chk.isFinal);\n",
"      if(window._gcMarkJobPaid) window._gcMarkJobPaid(chk.jobId, !!chk.isFinal, chk.amount);   /* patch PAIDTRUE */\n"),
 ("commission", 1,
"    var clientInvs=(invoices||[]).filter(function(iv){return iv&&iv.pid===job.id&&iv.type==='client';});\n    // Ready only when FINAL",
"    var clientInvs=window._gcLiveInvs(invoices, job.id);   /* patch PAIDTRUE */\n    // Ready only when FINAL"),
 ("my pay", 1,
"      var clientInvs=invoices.filter(function(iv){return iv&&iv.pid===job.id&&iv.type==='client';});\n      // Commission is READY",
"      var clientInvs=window._gcLiveInvs(invoices, job.id);   /* patch PAIDTRUE */\n      // Commission is READY"),
 ("CRM audit", 2,
"        var cInvs=_cbp(p.id).filter(function(iv){return iv&&iv.pid===p.id&&iv.type==='client';});   /*LAGFIX2*/",
"        var cInvs=window._gcLiveInvs(_cbp(p.id), p.id);   /*LAGFIX2*/   /* patch PAIDTRUE */"),
]
MARK2 = '/* PAIDTRUE 2'
MORE = [   # on top of EDITS (also for a page that already has them)
 ("open invoices", 1,
"""payId='PAY-'+Date.now().toString(36).toUpperCase(), left=null;
""",
"""payId='PAY-'+Date.now().toString(36).toUpperCase(), left=null, openIds=[];
"""),
 ("open list", 1,
"""      var put=Math.max(0, parseFloat(amt)||0), next={}, open=0;
""",
"""      var put=Math.max(0, parseFloat(amt)||0), next={}, open=0; openIds=[];
"""),
 ("open one", 1,
"""        else if(b>0) open+=b;
""",
"""        else if(b>0){ open+=b; openIds.push(String(iv.id)); }
"""),
 ("remember FINAL", 1,
"""      if(left>0.005){ setTimeout(function(){ if(window._gcPT2Note||window._gcToast) (window._gcPT2Note||window._gcToast)('The job is not completed: an invoice on it still has money owed. It can be completed when that is paid or voided.'); }, 700); return; }
""",
"""      if(left>0.005){   /* PAIDTRUE 2: FINAL is remembered, with the invoices still open (_gcFinalLater completes the job when they are paid) */
        if(window._setProjects) window._setProjects(function(list){ return (list||[]).map(function(p){ return p&&p.id===jobId&&!/(completed|closed)/i.test(p.status||'') ? Object.assign({}, p, { _finalTicked:{ at:today, open:openIds.slice() } }) : p; }); });
        setTimeout(function(){ if(window._gcPT2Note||window._gcToast) (window._gcPT2Note||window._gcToast)('The job is not completed yet: an invoice on it still has money owed. It completes by itself when that is paid or voided.'); }, 700); return; }
"""),
 ("finish later", 1,
"""  window._gcRunJobCompleteChain = function(){
    if(window.__GC_IS_TYPING__ || document.hidden) return;
""",
"""  /* PAIDTRUE 2: a job whose FINAL payment was ticked while an invoice was open → completed once each of those invoices is paid or voided,
     nothing else is owed and no draft invoice is still to go out. An invoice this computer has not loaded counts as open. */
  window._gcFinalLater = function(){
    var C=window._crm||{}, invs=C.invoices||[], M=window.GCOneSrc&&window.GCOneSrc.inv, go={}, drop={}, any=false;
    function dead(iv){ return M&&M.isDead ? M.isDead(iv) : /void|deleted|declined|denied|cancel|rejected/i.test(iv.status||''); }
    function settled(iv){ return M&&M.balance ? M.balance(iv)<=0.005 : (iv.status||'').toLowerCase()==='paid'; }
    (C.projects||[]).forEach(function(p){
      var f=p&&p._finalTicked; if(!f||!f.at) return;
      if(/completed|closed|archiv|cancel|lost|dead/i.test(p.status||'')||p.archived||p.deleted){ drop[p.id]=1; any=true; return; }
      var mine=invs.filter(function(iv){ return iv&&iv.pid===p.id&&iv.type==='client'&&!dead(iv); }), live=window._gcLiveInvs(invs, p.id);
      if(!live.length||mine.length>live.length||!live.every(settled)) return;
      if(!(f.open||[]).every(function(id){ return invs.some(function(iv){ return iv&&String(iv.id)===id&&(dead(iv)||settled(iv)); }); })) return;
      go[p.id]=1; any=true;
    });
    if(any&&window._setProjects) window._setProjects(function(list){ return (list||[]).map(function(p){
      return p&&go[p.id] ? Object.assign({}, p, { pct:100, status:'completed', _finalPaymentRecorded:true, _finalPaidDate:window._gcDay(), _finalTicked:null }) : p&&drop[p.id] ? Object.assign({}, p, { _finalTicked:null }) : p;
    }); });
  };

  window._gcRunJobCompleteChain = function(){
    if(window.__GC_IS_TYPING__ || document.hidden) return;
    try{ window._gcFinalLater(); }catch(e){}
"""),
]
src = open(path, encoding='utf-8', newline='').read()
todo = [e for m, e in ((MARK, EDITS), (MARK2, MORE)) if m not in src]
if not todo:
    print('already patched'); sys.exit(0)
for edits in todo:
    for name, want, old, new in edits:
        n = src.count(old)
        if n != want: sys.exit('PAIDTRUE: "%s" found %d times, expected %d — nothing written' % (name, n, want))
        src = src.replace(old, new)
open(path, 'w', encoding='utf-8', newline='').write(src)
print('patched: PAIDTRUE')
