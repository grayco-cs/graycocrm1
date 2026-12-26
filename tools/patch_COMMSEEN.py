#!/usr/bin/env python3
"""patch COMMSEEN (code check 12/25, money 10): "Commission ready" shows the ledger's amount and goes away once it is paid.
  python3 tools/patch_COMMSEEN.py [index.html]

gc_commission_paid is a map (job → the commission worked out); four places still read it as a list, so a paid commission looked unpaid
and the To-Do showed an amount made from the contract. One reader, window._gcCommLog (a map or an old list), and one question,
window._gcCommToWrite: the ledger's commission whose check is not written yet.
Idempotent: a re-run prints "already patched". Every anchor must be there the expected number of times.
"""
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
MARK = '/* patch COMMSEEN'
EDITS = [   # (what, times, old, new)
 ('mark paid', 1,
r"""  window._gcMarkCommissionPaid = function(jobId){
    try{
      var arr=JSON.parse(localStorage.getItem('gc_commission_paid')||'[]');
      if(arr.indexOf(jobId)<0){ arr.push(jobId); localStorage.setItem('gc_commission_paid', JSON.stringify(arr)); }
    }catch(e){}
  };
""",
r"""  /* patch COMMSEEN: the commission ledger is a map (job → what was worked out); an older computer may still have the plain list of paid jobs */
  window._gcCommLog = function(){
    var v=null; try{ v=JSON.parse(localStorage.getItem('gc_commission_paid')||'{}'); }catch(e){}
    if(Array.isArray(v)){ var m={}; v.forEach(function(id){ if(id&&typeof id!=='object') m[id]={paid:true}; }); return m; }
    return v&&typeof v==='object' ? v : {};
  };
  /* a commission still to be paid: in the ledger, and its check is entered but not written → {pm, amount}, else null */
  window._gcCommToWrite = function(jobId){
    var e=window._gcCommLog()[jobId], q=[]; if(!e||!e.checkId) return null;
    try{ q=JSON.parse(localStorage.getItem('gc_check_queue')||'[]'); }catch(x){}
    var c=(Array.isArray(q)?q:[]).filter(function(x){ return x&&x.id===e.checkId&&x.status==='entered'; })[0];
    return c&&parseFloat(c.amount)>0 ? { pm:c.emp||e.pm||'', amount:parseFloat(c.amount) } : null;
  };
  window._gcMarkCommissionPaid = function(jobId, pm, amount){
    try{
      var log=window._gcCommLog(), now=new Date().toISOString();
      log[jobId]=Object.assign(log[jobId]||{ pm:pm||'', amount:parseFloat(amount)||0, at:now, by:'recorded by hand' }, { paid:true, paidAt:now });
      localStorage.setItem('gc_commission_paid', JSON.stringify(log));
    }catch(e){}
  };
"""),
 ('only a commission', 1,
r"""    if(jobId && window._gcMarkCommissionPaid) window._gcMarkCommissionPaid(jobId);
""",
r"""    if(jobId && /commission/i.test(kind||'commission') && window._gcMarkCommissionPaid) window._gcMarkCommissionPaid(jobId, empName, amount);   /* patch COMMSEEN */
"""),
 ('alert', 1,
r"""      var _paidComm=[]; try{ _paidComm=JSON.parse(localStorage.getItem('gc_commission_paid')||'[]'); }catch(e){}
      var _readyComm=_crmP.filter(function(j){ return j&&j._commissionUnlocked&&_paidComm.indexOf(j.id)<0; });
""",
r"""      var _readyComm=_crmP.filter(function(j){ return j&&j._commissionUnlocked&&window._gcCommToWrite&&window._gcCommToWrite(j.id); });   /* patch COMMSEEN */
"""),
 ('to-do', 1,
r"""      var pmU = users.find(function(u){ return u && u.name===job.pm; });
      if(!pmU) return;
      var _c = window._gcResolvePayStructure ? window._gcResolvePayStructure(job, pmU) : {overhead:15,split:40};
      var rev = parseFloat(job.contract||job.contractAmt||0)||0;
      var costs = (window._gcJobSpent?window._gcJobSpent(job.id):expenses.filter(function(e){return e&&e.pid===job.id&&e.status!=='denied';}).reduce(function(s,e){return s+(parseFloat(e.amt)||0);},0));
      var pay = Math.max(0, (rev - rev*(_c.overhead/100) - costs) * (_c.split/100));
      // skip if already paid out
      var already=false; try{ already=(JSON.parse(localStorage.getItem('gc_commission_paid')||'[]')).indexOf(job.id)>=0; }catch(e){}
      if(already) return;
      items.push({priority:'high', icon:'\uD83D\uDCB0', text:'Commission ready: '+fmt$(pay)+' to '+(job.pm||'PM'),""",
r"""      var _cw = window._gcCommToWrite ? window._gcCommToWrite(job.id) : null;   /* patch COMMSEEN: the ledger's amount, until its check is written */
      if(!_cw) return;
      items.push({priority:'high', icon:'\uD83D\uDCB0', text:'Commission ready: '+fmt$(_cw.amount)+' to '+(_cw.pm||job.pm||'PM'),"""),
 ('audit', 1,
r"""      var paid=[]; try{ paid=JSON.parse(localStorage.getItem('gc_commission_paid')||'[]'); }catch(e){}
""",
r"""      var paid=window._gcCommLog ? Object.keys(window._gcCommLog()).map(function(id){ return { pid:id }; }) : [];   /* patch COMMSEEN */
"""),
]
src = open(path, encoding='utf-8', newline='').read()
if MARK in src:
    print('already patched'); sys.exit(0)
for name, want, old, new in EDITS:
    n = src.count(old)
    if n != want: sys.exit('COMMSEEN: "%s" found %d times, expected %d — nothing written' % (name, n, want))
for name, want, old, new in EDITS: src = src.replace(old, new)
open(path, 'w', encoding='utf-8', newline='').write(src)
print('patched: COMMSEEN')
