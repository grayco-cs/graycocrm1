#!/usr/bin/env python3
"""PAYWHO: the window "Record a customer payment" listed every open invoice of every customer by its description only ("Draw 1", "Draw 1", "Deposit"),
so nobody could tell whose it was, and "Apply oldest first" put a customer's check on another customer's invoice. When less than the check was put on
invoices the rest was dropped without a word, and a second press on Record payment while it was saving could write the payment twice. Each line now
says customer, job and invoice number; with more than one customer open the customer is picked first; the money must add up; one press = one payment.
Idempotent."""
import sys, os
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
if os.path.isdir(p): p = os.path.join(p, 'index.html')
t = open(p, encoding='utf-8', newline='').read()
if 'patch PAYWHO' in t: print(p + ' already patched'); sys.exit(0)
def rep(a, b):
    global t
    assert t.count(a) == 1, (t.count(a), a[:70])
    t = t.replace(a, b)
rep("""    open.sort(function(a,b){ return String(a.due||a.dueDate||'').localeCompare(String(b.due||b.dueDate||'')); });

    var ov=document.createElement('div');
    ov.id='_gcPayOv';
""", """    open.sort(function(a,b){ return String(a.due||a.dueDate||'').localeCompare(String(b.due||b.dueDate||'')); });
    /* patch PAYWHO: whose invoice is it? */
    var _jobs={}; ((window._crm&&window._crm.projects)||[]).forEach(function(p){ if(p) _jobs[p.id]=p; });
    var whoOf=function(i){ return String(i.client||i.customer||(_jobs[i.pid]||{}).client||'').trim()||'(no customer)'; };
    var _names=[]; open.forEach(function(i){ var n=whoOf(i); if(_names.indexOf(n)<0) _names.push(n); }); _names.sort();

    var ov=document.createElement('div');
    ov.id='_gcPayOv';
""")
rep("""      +'<div style="display:flex;gap:8px;margin-bottom:8px">'
        +'<button id="_pay_auto\"""", """      +(_names.length>1?('<div style="margin-bottom:12px"><label style="font-size:11px;font-weight:700">Which customer paid?</label>'
        +'<select id="_pay_who" style="width:100%;padding:9px;border:1px solid #ccd;border-radius:7px;font-size:14px"><option value="">Everyone with an open invoice</option>'
        +_names.map(function(n){ return '<option value="'+esc(n)+'">'+esc(n)+'</option>'; }).join('')+'</select></div>'):'')
      +'<div style="display:flex;gap:8px;margin-bottom:8px">'
        +'<button id="_pay_auto\"""")
rep("""          return '<tr data-id="'+esc(i.id)+'" style="border-bottom:1px solid #eee">'
            +'<td style="padding:7px 6px"><input type="checkbox" class="_pay_ck\"""", """          return '<tr data-id="'+esc(i.id)+'" data-who="'+esc(whoOf(i))+'" style="border-bottom:1px solid #eee">'
            +'<td style="padding:7px 6px"><input type="checkbox" class="_pay_ck\"""")
rep("""              +(i.job?('<div style="color:#667;font-size:11px">'+esc(i.job)+'</div>'):'')+'</td>'""", """              +'<div style="color:#556;font-size:12px">'+esc([whoOf(i), (_jobs[i.pid]||{}).name||i.job||'', (i.invNum||i.num)?'#'+(i.invNum||i.num):''].filter(Boolean).join(' · '))+'</div></td>'""")
rep("""    document.getElementById('_pay_auto').onclick=function(){
      var left=parseFloat(document.getElementById('_pay_total').value)||0;
      ov.querySelectorAll('._pay_amt').forEach(function(el){
        var bal=parseFloat(el.getAttribute('data-bal'))||0;
""", """    var _who=document.getElementById('_pay_who'), _payMsg=function(t){ var m=document.getElementById('_pay_msg'); m.style.color='#b91c1c'; m.textContent=t; };
    if(_who) _who.onchange=function(){
      ov.querySelectorAll('#_pay_rows tr').forEach(function(tr){ var on=!_who.value||tr.getAttribute('data-who')===_who.value; tr.style.display=on?'':'none';
        if(!on){ tr.querySelector('._pay_amt').value=''; tr.querySelector('._pay_ck').checked=false; } });
      document.getElementById('_pay_msg').textContent=''; refresh();
    };
    document.getElementById('_pay_auto').onclick=function(){
      if(_who && !_who.value){ _payMsg('Pick the customer who paid first, so the money does not go on someone else\\'s invoice.'); _who.focus(); return; }
      var left=parseFloat(document.getElementById('_pay_total').value)||0;
      ov.querySelectorAll('._pay_amt').forEach(function(el){
        if(_who && el.closest('tr').style.display==='none') return;
        var bal=parseFloat(el.getAttribute('data-bal'))||0;
""")
rep("""      if(over.length && !(window._gcOk||window.confirm)('One or more amounts are more than the invoice balance. Record anyway?')) return;

      var invs2=await getInvs();
""", """      if(_payBusy) return;
      var _tot=parseFloat(document.getElementById('_pay_total').value)||0, _put=Math.round(applied()*100)/100;
      if(_tot>0 && _put<_tot-0.005){ _payMsg(money(_tot-_put)+' of the '+money(_tot)+' is not on an invoice yet. Put it on one, or change the amount received. Money paid ahead: Accounting > Money in > Record one payment for several invoices keeps it as a credit.'); return; }
      if(_tot>0 && _put>_tot+0.005){ _payMsg('The invoices get '+money(_put)+', but '+money(_tot)+' was received. Make them the same.'); return; }
      if(over.length && !(window._gcOk||window.confirm)('One or more amounts are more than the invoice balance. Record anyway?')) return;
      _payBusy=true; try{ this.disabled=true; this.textContent='Saving...'; }catch(e){}

      var invs2=await getInvs();
""")
rep("""    document.getElementById('_pay_save').onclick=async function(){
""", """    var _payBusy=false;   /* patch PAYWHO: one press, one payment */
    document.getElementById('_pay_save').onclick=async function(){
""")
open(p, 'w', encoding='utf-8', newline='').write(t); print(p + ' patched')
