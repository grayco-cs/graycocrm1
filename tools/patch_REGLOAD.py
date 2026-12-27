#!/usr/bin/env python3
# patch_REGLOAD.py — the accounting register's automatic pass (window._gcReconcileAccounting):
#   1) it does not post before the shared lists are here (window.__gcPulledOkAt): the shared register was still coming, and every bill
#      got a second line under a new id. It tries again by itself; without signal it works on this computer's own copy.
#   2) the paid day of a line: the bill's own day, its last payment day, or the day the line already has. "Today" is used once only, for
#      a paid customer invoice nobody gave a day (before: that day moved to today every day).
# index.html only, idempotent. Test: tools/tests/test_REGLOAD.mjs
import os, sys
P = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'index.html')
t = open(P, encoding='utf-8', newline='').read()
if all(x in t for x in ('patch REGLOAD:', 'patch REGLOAD (2)', 'patch REGLOAD (3)')): print('REGLOAD: already patched'); sys.exit(0)
def sub(a, b):
    global t
    n = t.count(a)
    if n != 1: print('REGLOAD: place found %d times: %s' % (n, a[:90])); sys.exit(1)
    t = t.replace(a, b)
def one():
    sub("""      var _offers = [], _offer = function(o){ _offers.push(o); };   /* SYNCCPU (REGRECON) */
""", """      var _offers = [], _offer = function(o){ _offers.push(o); };   /* SYNCCPU (REGRECON) */
      /* patch REGLOAD: the paid day a line already has (kept when the bill itself does not say one) */
      var _hadDay = {}, _bareSrc = function(v){ return String(v || '').replace(/^(SUB_|SUPPLIER_)/, ''); };
      try{ ((await window.idbGet('gcAcctRegister')) || []).forEach(function(r){ if(r && r.srcInvId && r.paidDate && !r.deleted && String(r.status || '').toLowerCase() === 'paid') _hadDay[_bareSrc(r.srcInvId)] = r.paidDate; }); }catch(e){}
      var _lastPay = function(iv){ var d = String(iv.lastPaidDate || ''); (Array.isArray(iv.payments) ? iv.payments : []).forEach(function(x){ if(!x || x.void || x.voided || x.deleted || !((parseFloat(x.amount != null ? x.amount : x.amt)) > 0)) return; var y = String(x.date || x.at || ''); if(y > d) d = y; }); return d.slice(0, 10); };
""")
    sub("""paidDate: st==='paid'?(iv.paidDate||iv.recvDate||new Date().toLocaleDateString('en-CA',{timeZone:'America/Chicago'})):'',
          status: st==='paid'?'paid':'invoiced'""", """paidDate: st==='paid'?(iv.paidDate||iv.recvDate||_lastPay(iv)||_hadDay[_bareSrc(iv.id)]||new Date().toLocaleDateString('en-CA',{timeZone:'America/Chicago'})):'',
          status: st==='paid'?'paid':'invoiced'""")
    sub("""          paidDate: st==='paid'?(iv.paidDate||''):'',
          status: st==='paid'?'paid':'owed'""", """          paidDate: st==='paid'?(iv.paidDate||_lastPay(iv)||_hadDay[_bareSrc(iv.id)]||''):'',
          status: st==='paid'?'paid':'owed'""")
    sub("""      if(window._gcStaleGate && window._gcStaleGate.holdSweeps()){ if(window._gcStaleGate.state()==='unknown') (window.__GC_NATIVE_SETTIMEOUT__||setTimeout)(window._gcReconcileAccounting, 20000); return; }
    }catch(e){}
    return _recAcctReal""", """      if(window._gcStaleGate && window._gcStaleGate.holdSweeps()){ if(window._gcStaleGate.state()==='unknown') (window.__GC_NATIVE_SETTIMEOUT__||setTimeout)(window._gcReconcileAccounting, 20000); return; }
      /* patch REGLOAD: never before the shared register is here (no signal: this computer's own copy) */
      if(!window.__gcPulledOkAt && navigator.onLine === true){ if(!window.__gcRegWait){ window.__gcRegWait = (window.__GC_NATIVE_SETTIMEOUT__||setTimeout)(function(){ window.__gcRegWait = 0; window._gcReconcileAccounting(); }, 5000); } return; }
    }catch(e){}
    return _recAcctReal""")
def two():
    # the 20-second pass that posts paid invoices (window._gcPostPaidInvoices): it waits too, and says the day the bill was paid
    sub("""    if(Date.now()-lastRun < 20000) return;       // once every twenty seconds is plenty
""", """    if(Date.now()-lastRun < 20000) return;       // once every twenty seconds is plenty
    if(!window.__gcPulledOkAt && navigator.onLine === true) return;   /* patch REGLOAD (2): not before the shared register is here */
""")
    sub("""              paidDate:iv.paidDate||today(),
              source:low(iv.type)+'invoice'""", """              paidDate:iv.paidDate||String(iv.lastPaidDate||'').slice(0,10)||today(),
              source:low(iv.type)+'invoice'""")
def three():
    # a paid customer invoice without a paid day gets "today" from the page's own status rules, and the pass wrote that over the day its line had
    sub("""          paidDate: st==='paid'?(iv.paidDate||iv.recvDate||""", """          paidDate: st==='paid'?((!_proof(iv)&&_hadDay[_bareSrc(iv.id)])||iv.paidDate||iv.recvDate||""")
    sub("""      var invoices=(window._crm&&window._crm.invoices)||[];
      var projects=(window._crm&&window._crm.projects)||[];
      var changeOrders=(window._crm&&window._crm.changeOrders)||[];
      var expenses=(window._crm&&window._crm.expenses)||[];
      var deletedInv={};""", """      var _proof = function(iv){ var d = String(iv.paidDate || '').slice(0, 10); return !!((d && d !== new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' })) || String(iv.lastPaidDate || '') || (Array.isArray(iv.payments) && iv.payments.length) || (Array.isArray(iv.payHistory) && iv.payHistory.length)); };   /* patch REGLOAD (3): the invoice itself knows when it was paid (a day of "today" with nothing behind it was only filled in) */
      var invoices=(window._crm&&window._crm.invoices)||[];
      var projects=(window._crm&&window._crm.projects)||[];
      var changeOrders=(window._crm&&window._crm.changeOrders)||[];
      var expenses=(window._crm&&window._crm.expenses)||[];
      var deletedInv={};""")
if 'patch REGLOAD' not in t: one()
if 'patch REGLOAD (2)' not in t: two()
if 'patch REGLOAD (3)' not in t: three()
open(P, 'w', encoding='utf-8', newline='').write(t)
print('REGLOAD: patched')
