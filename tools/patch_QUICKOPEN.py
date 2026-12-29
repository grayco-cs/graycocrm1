#!/usr/bin/env python3
"""patch QUICKOPEN (12/28): two long freezes at opening, measured with 600 jobs, 4,000 schedule rows and 1,200 invoices.
 1. Phone Home stood still 7.5 s per drawing: for every job the field app asks for the schedule people see, the company filter made that list anew each time and looked every row's
    job up from the start of the job list. The filter now keeps its answer for the same schedule, jobs and person (5 s at most) and looks jobs up in an index.
 2. The computer stood still 6 s about 8 s after opening: every draft invoice was put in the "to approve" list with its own full save. They are now collected and saved once.
The same rows show, the same drafts are listed. Idempotent. usage: python3 tools/patch_QUICKOPEN.py [index.html | dir]"""
import os, sys
here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, 'index.html')
if os.path.isdir(p): p = os.path.join(p, 'index.html')
t = open(p, encoding='utf-8', newline='').read()
if 'patch QUICKOPEN' in t: print('index.html: already patched'); sys.exit(0)
R = []
R.append(("""  var V2 = function(list){
    var out = V.apply(this, arguments);
    try { var f = C.filter(); if ((f === 'all' && !(C.part && C.part())) || !Array.isArray(out)) return out;
      return out.filter(function(x){ if (!x) return false; var pid = x.pid || x.projectId || x.jobId; if (pid) { var j = C.jobById(pid); return j ?""",
"""  /* patch QUICKOPEN: the answer is kept for the same schedule, jobs, company and person (5 s at most): the phone's Home asks once per job */
  var QM = typeof WeakMap === 'function' ? new WeakMap() : null;
  var V2 = function(list){
    var out = V.apply(this, arguments);
    try { var f = C.filter(), pt = !!(C.part && C.part()); if ((f === 'all' && !pt) || !Array.isArray(out)) return out;
      var PL = W._crm && W._crm.projects, vw = C.viewer ? C.viewer() : null, qk = f + '|' + pt + '|' + (C.mine ? C.mine() : []).join(',') + '|' + (vw ? s(vw.email || vw.id || vw.name) : ''), qc = QM && QM.get(out), qn = Date.now();
      if (qc && qc.k === qk && qc.p === PL && qn - qc.at < 5000 && qn >= qc.at) return qc.v;
      var JX = Object.create(null); (Array.isArray(PL) ? PL : []).forEach(function(j){ if (j && typeof j === 'object' && !(s(j.id) in JX)) JX[s(j.id)] = j; });
      var qv = out.filter(function(x){ if (!x) return false; var pid = x.pid || x.projectId || x.jobId; if (pid) { var j = JX[s(pid)] || null; return j ?"""))
R.append((""" : inF('construction'); } return x.scope === 'personal' || inF('construction'); });
    } catch (e) { return out; }
  };""", """ : inF('construction'); } return x.scope === 'personal' || inF('construction'); });
      if (QM) QM.set(out, { k: qk, p: PL, at: qn, v: qv }); return qv;
    } catch (e) { return out; }
  };"""))
R.append(("""  window._gcQueueInvoiceApproval = function(inv){
    if(!inv || !inv.id) return;
    try{
      var q=JSON.parse(localStorage.getItem('gc_invoice_approvals')||'[]');
      if(q.some(function(a){return a.invId===inv.id;})) return; // already queued
      q.unshift({ invId:inv.id, pid:inv.pid, amt:(inv.amt||inv.amount||0), desc:inv.desc||'', createdAt:Date.now(), status:'pending' });
      var _q200""", """  var _qBatch = null;   /* patch QUICKOPEN: the drafts found at opening are collected and saved once */
  window._gcQueueInvoiceApproval = function(inv){
    if(!inv || !inv.id) return;
    try{
      var q=_qBatch ? _qBatch.q : JSON.parse(localStorage.getItem('gc_invoice_approvals')||'[]');
      if(_qBatch ? _qBatch.ids[inv.id] : q.some(function(a){return a.invId===inv.id;})) return; // already queued
      q.unshift({ invId:inv.id, pid:inv.pid, amt:(inv.amt||inv.amount||0), desc:inv.desc||'', createdAt:Date.now(), status:'pending' });
      if(_qBatch){ _qBatch.ids[inv.id]=1; _qBatch.n++; return; }
      _saveQueue(q);
    }catch(e){}
  };
  function _saveQueue(q){
    try{
      var _q200"""))
R.append(("""window.__GC_ALERT_BAR__.addAlert) window.__GC_ALERT_BAR__.addAlert();
    }catch(e){}
  };

  // The approvals list on this computer:""", """window.__GC_ALERT_BAR__.addAlert) window.__GC_ALERT_BAR__.addAlert();
    }catch(e){}
  }

  // The approvals list on this computer:"""))
R.append(("""    var invs=(window._crm&&window._crm.invoices)||[];
    invs.forEach(function(iv){
      if(!iv || iv.type!=='client') return;
      if(_seen[iv.id]) return;
      _seen[iv.id]=true;
      if(iv.status==='draft' && !iv._approvedBy){
        window._gcQueueInvoiceApproval(iv);
      }
    });
  }""", """    var invs=(window._crm&&window._crm.invoices)||[];
    try{ var q0=JSON.parse(localStorage.getItem('gc_invoice_approvals')||'[]'), ids0={}; q0.forEach(function(a){ if(a) ids0[a.invId]=1; }); _qBatch={ q:q0, ids:ids0, n:0 }; }catch(e){ _qBatch=null; }
    try{
    invs.forEach(function(iv){
      if(!iv || iv.type!=='client') return;
      if(_seen[iv.id]) return;
      _seen[iv.id]=true;
      if(iv.status==='draft' && !iv._approvedBy){
        window._gcQueueInvoiceApproval(iv);
      }
    });
    } finally { var _b=_qBatch; _qBatch=null; if(_b && _b.n) _saveQueue(_b.q); }
  }"""))
for a, b in R:
    assert t.count(a) == 1, (t.count(a), a[:80]); t = t.replace(a, b)
open(p, 'w', encoding='utf-8', newline='').write(t); print('index.html: patched')
