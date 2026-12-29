#!/usr/bin/env python3
"""patch ACCTNOW (owner 12/28: "Running accounts needs to be done asap I need to enter some jobs … We have a lot of data entry to still put in"): typing jobs into a
running account. A small job has its own address and its real dates (done, invoiced, paid), one after the other; an account stays open when its invoices are paid; a big
project of the same customer stays its own project and is put on the account by a person; sub bills go on a small job like receipts; commission of small jobs waits.
The page's copies of _lib/acctjob.js, tools/acctjob_tail.js and tools/acctboard.js are kept by tools/patch_ACCTBOARD.py (called here). Idempotent."""
import os, subprocess, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); F = os.path.join(R, 'index.html'); n = []
subprocess.check_call([sys.executable, os.path.join(R, 'tools/patch_ACCTBOARD.py')])
t = t0 = open(F, encoding='utf-8', newline='').read()
def one(a, b, w):
    global t
    if b in t: return
    if t.count(a) != 1: sys.exit('ACCTNOW: anchor %s found %d times' % (w, t.count(a)))
    t = t.replace(a, b); n.append(w)
one("if(!job) return {ok:false, why:'job not found'};", "if(!job) return {ok:false, why:'job not found'};\n  if(job.acctJob===true) return {ok:false, acct:true, why:'a running account: its small jobs are not worked out by themselves yet'};   /* patch ACCTNOW: never once for the whole account */", 'commission')
one("if(/bid|lead|lost|cancel/.test(st)) return p;              // never touch a job we did not do", "if(/bid|lead|lost|cancel/.test(st)) return p;              // never touch a job we did not do\n    if(p.acctJob===true) return p;   /* patch ACCTNOW: a running account stays open */", 'open')
one("function matchesFor(rec){\n  if (!rec) return [];", "function matchesFor(rec){\n  if (!rec || rec.acctJob === true) return [];   /* patch ACCTNOW: a new account is never folded into a job */", 'own')
one("jt.acctJob===!0&&window._gcAcctBoard?window._gcAcctBoard.row(jt,e,_abo):null", "(jt.acctJob===!0||jt.acctPid||jt.fromWorkOrder)&&window._gcAcctBoard?window._gcAcctBoard.row(jt,e,_abo):null", 'row')
one("""      (mine || []).forEach(function(x, j){ if(x && typeof x === 'object' && x.id != null) have[String(x.id)] = j; });
      others.forEach(function(oc){ var l = oc[f]; if(!Array.isArray(l)) return;""", """      /* patch ACCTNOW: two people added a small job at the same moment: both are kept, the later one gets the next number */
      var L2 = others.map(function(oc){ return oc[f]; }), AJ2 = f === 'workOrders' && Array.isArray(mine) ? window._gcAcctJobLib : null;
      if(AJ2 && AJ2.apart) L2 = L2.map(function(l){ if(!Array.isArray(l)) return l; var q = AJ2.apart(mine, l); if(q.mine.some(function(x, j){ return x !== mine[j]; })){ mine = q.mine; ch = true; } return q.theirs; });
      (mine || []).forEach(function(x, j){ if(x && typeof x === 'object' && x.id != null) have[String(x.id)] = j; });
      L2.forEach(function(l){ if(!Array.isArray(l)) return;""", 'two people')
if t != t0: open(F, 'w', encoding='utf-8', newline='').write(t)
print('ACCTNOW: ' + ('patched ' + ', '.join(n) if n else 'already patched'))
