#!/usr/bin/env python3
"""patch PARTPAYPAGES (12/25): two pages still counted only invoices marked "paid" and the bare contract. 1) Payments page: "Paid" is the money received on the job (part payments too,
_gcJobCollected), "Billed" leaves drafts out, and "owed" is the contract with its approved change orders minus that (the same numbers as the job page and the invoice form,
_gcMoneyStrip.bill). 2) Customers, "Total Revenue" and the number under Jobs: per job the contract with its change orders (_gcAcctTotal, as in P&L), or the money received when that
is more; before, one paid invoice replaced the whole contract. Worked out once per change of the lists. Idempotent."""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(R, 'index.html'); t = open(P, encoding='utf-8', newline='').read()
if 'patch PARTPAYPAGES' in t: print('already patched'); sys.exit(0)
def cut(a, z, new):
    global t
    i = t.find(a); j = t.find(z, i) if i >= 0 else -1
    if t.count(a) != 1 or j < 0 or j - i > 1500: print('patch_PARTPAYPAGES: the place is not as expected: ' + a[:70]); sys.exit(1)
    t = t[:i] + new + t[j:]
cut('var _inv=Ba.filter(function(i){return i.pid===p.id&&i.type==="client"});var _billed=', 'return e.jsxs("div",{key:p.id,style:{background:u.card',
    'var _bl=window._gcMoneyStrip.bill(p,{invs:Ba}),_billed=_bl.before,_paid=window._gcJobCollected(p.id),_tot=_bl.known?_bl.contract:_billed,_owed=Math.round((_tot-_paid)*100)/100;/* patch PARTPAYPAGES */')
cut('ue(_owed>0?_owed:p.contract||0)', '}),e.jsx("div",{style:{fontSize:10,color:u.tx2},children:_owed>0?"owed":"contract"})', 'ue(_owed>0?_owed:_tot)')
cut('var _paid=Ba.filter(function(i){return i&&i.type==="client"&&i.status==="paid"&&_pids.indexOf(i.pid)>=0;})', '},Z={id:"",name:"",phone:""',
    'var _cm=window._gcCollectedMap(Ba),_bill=["active","approved","completed","on_hold"];return Math.round(Wt.filter(function(q){return _pids.indexOf(q.id)>=0;}).reduce(function(s,q){var c=_bill.indexOf(q.status)>=0?(window._gcAcctTotal?window._gcAcctTotal(q):(parseFloat(q.contract)||0)):0;return s+Math.max(c||0,_cm[String(q.id)]||0);},0)*100)/100;/* patch PARTPAYPAGES */')
a = 'window._gcJobCollected = collectedFor;\n'
if t.count(a) != 1: print('patch_PARTPAYPAGES: no _gcJobCollected'); sys.exit(1)
t = t.replace(a, a + """/* patch PARTPAYPAGES: the money received on every job at once (the Customers list asks for hundreds), kept until one of the lists changes */
var _cmap = null;
window._gcCollectedMap = function(invs){
  var pp = window._crm && window._crm.projectPayments; if(_cmap && _cmap.i === invs && _cmap.p === pp) return _cmap.m;
  var J = {}, m = {}, at = function(pid){ return J[pid] || (J[pid] = { i: [], p: [] }); }, mf = window.GCOneSrc && window.GCOneSrc.inv;
  (Array.isArray(invs) ? invs : []).forEach(function(v){ if(v && String(v.type||'') === 'client' && !/^(draft|pm_review)$/.test(low(v.status))) at(String(v.pid)).i.push(v); });
  listOf('projectPayments').forEach(function(p){ if(p) at(String(p.pid)).p.push(p); });
  Object.keys(J).forEach(function(k){ m[k] = mf && mf.jobReceipts ? r2(mf.jobReceipts(J[k].i, J[k].p).reduce(function(s, x){ return s + x.amount; }, 0)) : collectedFor(k); });
  _cmap = { i: invs, p: pp, m: m }; return m;
};
""")
open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print('patched PARTPAYPAGES')
