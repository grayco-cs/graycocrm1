#!/usr/bin/env python3
"""patch NEXTBILL (night test 12/28): a job's Invoices & Payments form came up filled in with ALL that is left of the contract, also when the customer signed a payment
schedule ("$100 at Deposit, the rest at final completion"). One press on "Save & Send to Customer" would have billed the whole job. The form now starts with the next payment
of that schedule, says so in words, and the invoice counts for that payment (so it is not billed a second time). A job without a schedule is as before.
index.html and tools/payterms_tail.js.   python3 tools/patch_NEXTBILL.py [index.html]     a second run says "already patched" """
import sys, os
H = os.path.dirname(os.path.abspath(__file__)); F = sys.argv[1] if len(sys.argv) > 1 else os.path.join(H, '..', 'index.html')
PT = [("function cardHtml(p){\n  var L = jobDraws(p), cw", """/* patch NEXTBILL: the next payment nobody made an invoice for, and the ones before it that wait as a draft */
function nextBill(p){
  if (!showable(p) || appsWin(p)) return null; var L = jobDraws(p).filter(function(d){ return d.amount > 0; }), wait = [];
  for (var i = 0; i < L.length; i++) { var st = stateOf(p, L[i])[0]; if (st === 'draft') wait.push(short(L[i]) + (/\\$/.test(short(L[i])) ? '' : ' ' + money(L[i].amount))); if (st !== 'later' && st !== 'reached') continue;
    return { id: s(L[i].id), amount: r2(L[i].amount), words: short(L[i]), type: L[i].when === 'signing' ? 'Deposit' : i === L.length - 1 ? 'Final Payment' : 'Progress Payment', reached: st === 'reached' || L[i].when === 'signing', wait: wait }; }
  return L.length ? { none: true, wait: wait } : null;
}
function cardHtml(p){\n  var L = jobDraws(p), cw"""), ("  nextOf: nextOf, forecast: forecast,", "  nextOf: nextOf, nextBill: nextBill, forecast: forecast,")]
IX = [("""  mount._gcProj = proj;
}
""", """  mount._gcProj = proj;
  /* patch NEXTBILL: a job with a payment schedule → the form starts with its next payment, not with the whole contract */
  mount._gcNextBill = null;
  try{
    var _nb = proj && !proj.isInsurance && window._gcPayTerms && window._gcPayTerms.nextBill ? window._gcPayTerms.nextBill(proj) : null, _ty = document.getElementById('gc-pi-type'), _am = document.getElementById('gc-pi-amt'), _ds = document.getElementById('gc-pi-desc'), _no = document.getElementById('gc-pi-note');
    if(proj && _am && window._gcPayTerms && window._gcPayTerms.appsWin && /pay app/.test(window._gcPayTerms.appsWin(proj)||'')){ _am.value = ''; if(_no) _no.textContent = 'This job is billed by pay applications (Job tools \\u203A \\uD83C\\uDFD7 Pay apps). Use this form only for something outside of them.'; }
    if(_nb && _nb.none && _am){ _am.value = ''; if(_no) _no.textContent = 'Every payment on this job\\u2019s payment schedule already has an invoice below. Use this form only for something extra.'; _nb = null; }
    if(_nb && _ty && _am && _nb.amount <= remaining + 0.005){
      mount._gcNextBill = _nb; _ty.value = _nb.type; _am.value = _nb.amount.toFixed(2); if(_ds) _ds.value = _nb.words;
      if(_no) _no.textContent = 'Next on this job\\u2019s payment schedule: ' + _nb.words + (_nb.reached ? '' : ' (not reached yet)') + '. Change the amount if you bill something else.' + (_nb.wait.length ? ' Already a draft below: ' + _nb.wait.join(', ') + '.' : '');
    }
  }catch(e){}
}
"""), ("""      id:_newInvId, pid:proj?proj.id:'', type:'client', drawType:type, desc:desc,
      amt:amt, date:date,""", """      id:_newInvId, pid:proj?proj.id:'', type:'client', drawType:type, desc:desc,
      drawIds:mount&&mount._gcNextBill&&mount._gcNextBill.type===type&&Math.abs(mount._gcNextBill.amount-amt)<0.005?[mount._gcNextBill.id]:undefined,   /* patch NEXTBILL */
      amt:amt, date:date,""")]
def do(f, P):
    s = open(f, encoding='utf-8').read()
    if 'patch NEXTBILL' in s: return 0
    for a, b in P:
        if s.count(a) != 1: sys.exit('NEXTBILL: found %d times in %s: %s' % (s.count(a), f, a[:60]))
        s = s.replace(a, b)
    open(f, 'w', encoding='utf-8').write(s); return 1
n = do(F, PT + IX) + do(os.path.join(H, 'payterms_tail.js'), PT)
print('patched' if n else 'already patched')
