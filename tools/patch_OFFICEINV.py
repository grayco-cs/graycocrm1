#!/usr/bin/env python3
"""patch OFFICEINV: 1) Invoices page → "Create & Send Invoice" saves a draft and opens the CRM's own Send window (invsend.js); it is "sent" only when the
server says so, and no Gmail window is left to finish by hand. "Preview / Save PDF" saves a draft too. 2) What is left on the job (that form, the job's
invoice tab, the invoice paper) comes from one place, _gcMoneyStrip.bill: the contract with its approved change orders, minus what is billed (this
invoice once). More billed than the contract: staff read it in words in the form and on the tab; the customer's paper leaves the line out. A second run prints "already patched"."""
import os
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html')
t = open(p, encoding='utf-8', newline='').read()
E = [
 # 1 the form
 ("""'<label style="font-size:12px;font-weight:700;color:#334155">Customer email'+
        '<input id="_ciEmail" type="email" placeholder="client@example.com" style="width:100%;""",
  """'<label style="font-size:12px;font-weight:700;color:#334155">Goes to (the address on the job)'+
        '<input id="_ciEmail" type="email" readonly placeholder="No e-mail on this job" style="background:#f8fafc;width:100%;"""),
 ("""'<div id="_ciBilled" style="font-size:11px;color:#64748b;background:#f8fafc;border-radius:6px;padding:8px"></div>'+
    '</div>'+""",
  """'<div id="_ciBilled" style="font-size:12px;color:#334155;background:#f8fafc;border-radius:6px;padding:8px"></div>'+
      '<div id="_ciErr" role="alert" style="font-size:13px;font-weight:700;color:#b91c1c"></div>'+
    '</div>'+"""),
 ("""cursor:pointer">📧 Save & Email Customer</button>'+""", """cursor:pointer">📧 Save & Send to Customer</button>'+"""),
 ("""    var billed=jInvs.reduce(function(s,i){return s+(parseFloat(i.amt)||0);},0);
    drawEl.value=(jInvs.length+1);""", """    drawEl.value=(jInvs.length+1);"""),
 ("""    var contract=parseFloat(p.contract||0);
    billedEl.innerHTML='<b>'+(p.client||'—')+'</b> · Contract: $'+contract.toLocaleString()+' · Previously billed: $'+billed.toLocaleString()+' · Remaining: $'+(contract-billed).toLocaleString();
""", """    var bl=window._gcMoneyStrip.bill(p,{invs:invs}), f$=window._gcMoneyStrip.money;   /* patch OFFICEINV */
    billedEl.innerHTML='<b>'+String(p.client||'—').replace(/[&<>]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;'}[c];})+'</b> · '+(bl.known?'Contract'+(bl.cos?' with change orders':'')+': '+f$(bl.contract):'No contract amount on this job yet')+' · Billed before: '+f$(bl.before)+(bl.known?' · '+(bl.over?bl.say:'Left to bill: '+f$(bl.left)):'');
"""),
 ("""    if(!amt){ alert('Enter an invoice amount first.'); return; }
    var p=projs.find(function(x){return x.id===jid;})||{};
    // Save the client invoice record so it shows on the Invoices tab + P&L""",
  """    var ciErr=document.getElementById('_ciErr');
    if(!amt){ if(ciErr) ciErr.textContent='Type the amount first.'; return; }
    if(buildAndSave.busy) return; buildAndSave.busy=true;
    var p=projs.find(function(x){return x.id===jid;})||{};
    // Save the client invoice record so it shows on the Invoices tab + P&L. A draft: "sent" is said only when the server sent it (patch OFFICEINV)"""),
 ("""drawNum:draw,drawType:'Draw #'+draw,status:'sent',recvDate:""", """drawNum:draw,drawType:'Draw #'+draw,status:'draft',date:new Date(Date.now()-new Date().getTimezoneOffset()*6e4).toISOString().slice(0,10),createdAt:new Date().toISOString(),recvDate:"""),
 ("""    if(doEmail) invRec=window._gcSaidSent(invRec,null);   /* patch SENTPROOF: a look at the PDF is no send */
    var freshInvs=await _gcIDBget('invs'); freshInvs.push(invRec); await _gcIDBput('invs', freshInvs);
    // reflect live in React
    if(window._crm){ try{ window._crm.invoices && window._crm.invoices.push(invRec); }catch(e){} }
""", """    var freshInvs=await _gcIDBget('invs'); try{ freshInvs=window._gcMergeInvoiceLists(freshInvs,(window._crm&&window._crm.invoices)||[]); }catch(e){} freshInvs.push(invRec); await _gcIDBput('invs', freshInvs);
    try{ if(window._gcMergeInvoices) window._gcMergeInvoices(freshInvs); }catch(e){}
    try{ if(window._supaUpsert) window._supaUpsert('invs', freshInvs); }catch(e){}
    // reflect live in React
    if(window._crm){ try{ if(window._crm.invoices && !window._crm.invoices.some(function(i){return i&&i.id===invRec.id;})) window._crm.invoices.push(invRec); }catch(e){} }
"""),
 ("""    if(window.gcDocLib && window.gcDocLib.generate){
      window.gcDocLib.generate('invoice', p, true);
    }
    if(doEmail){""", """    if(!doEmail && window.gcDocLib && window.gcDocLib.generate){
      window.gcDocLib.generate('invoice', p, true);
    }
    if(doEmail){   /* patch OFFICEINV: the CRM's own Send, its paper and every hold; a draft until it really went */"""),
]
a, z = "      var subject=encodeURIComponent('Invoice — '+(p.name||'GrayCo')+' — Draw #'+draw);", "        alert('No customer email on file — enter one to email the invoice.');\n      }\n"
SEND = """      bg.remove(); await new Promise(function(r){ setTimeout(r, 250); });
      if(window._gcInvSend) window._gcInvSend.ask(invRec.id);
      else { try{ window._gcToast&&window._gcToast('Saved as a draft, not sent. Open the CRM again, then press Send on the invoice.', true); }catch(e){} }
      return;
"""
E2 = [
 # 2 the job's invoice tab
 ("""  var contract = proj ? (parseFloat(proj.contract)||0) : 0;
  var totalBilled = projInvs.reduce(function(s,i){return s+(parseFloat(i.amt)||0);},0);
  var totalCollected = projInvs.filter(function(i){return i.status==='paid';}).reduce(function(s,i){return s+(parseFloat(i.amt)||0);},0);
  var remaining = contract - totalBilled;
""", """  var bill = window._gcMoneyStrip.bill(proj, {invs: allInvs}), contract = bill.contract, totalBilled = bill.before, totalCollected = bill.paid, remaining = bill.left;   /* patch OFFICEINV: as on the job's head */
"""),
 ("""      stat('Contract',fmt$(contract),'#d4a017'),""", """      stat('Contract', bill.known ? fmt$(contract) : 'Not set', '#d4a017'),"""),
 ("""      stat('To Bill',fmt$(remaining), remaining<0?'#dc2626':remaining===0?'#16a34a':'#e67e22'),
    '</div>',
""", """      stat(bill.over ? 'Billed above the contract' : 'To Bill', !bill.known ? '\\u2014' : fmt$(bill.over || remaining), bill.over ? '#dc2626' : remaining===0 ? '#16a34a' : '#e67e22'),
    '</div>',
    bill.cos || bill.over ? '<div data-pi-say style="font-size:12px;margin:-6px 0 14px;">' + (bill.cos ? 'The contract has ' + fmt$(bill.cos) + ' of approved change orders in it. ' : '') + bill.say + '</div>' : '',
"""),
 # 3 the paper
 ("""      var totalBilled = projInvs.reduce(function(s,i){return s+(parseFloat(i.amt)||0);},0);
      var totalPaid   = projInvs.filter(function(i){return i.status==='paid';}).reduce(function(s,i){return s+(parseFloat(i.amt)||0);},0);
      var invNum """, """      var bill = window._gcMoneyStrip.bill(p, {invs: invs, cur: filled ? lastInv : null});   /* patch OFFICEINV: the contract with its approved change orders, this invoice once, the payments that really came */
      var invNum """),
 ("""      var balAfter = parseFloat(j.contract||0) - totalBilled - (filled&&lastInv.amt?parseFloat(lastInv.amt):0);
      var invAmtRaw = filled&&lastInv.amt ? parseFloat(lastInv.amt) : 0;
""", ""),
 ("""fmt$(totalBilled-invAmtRaw)+'</td></tr>',""", """fmt$(bill.before)+'</td></tr>',"""),
 ("""color:#16a34a">'+fmt$(totalPaid)+'</td></tr>',
              '<tr><td style="padding:3px 0;color:#555;border-top:1px solid #eee">This Invoice""", """color:#16a34a">'+fmt$(bill.paid)+'</td></tr>',
              '<tr><td style="padding:3px 0;color:#555;border-top:1px solid #eee">This Invoice"""),
 ("""              '<tr><td style="padding:3px 0;color:#555">Remaining Balance</td>',
                '<td style="text-align:right;padding:3px 0;color:#dc2626;font-weight:700">'+fmt$(balAfter)+'</td></tr>',
""", """              !bill.known || bill.over ? '' : '<tr><td style="padding:3px 0;color:#555">Remaining Balance</td><td style="text-align:right;padding:3px 0;font-weight:700">'+fmt$(bill.left)+'</td></tr>',   /* the customer's paper: no line when more is billed than the contract (staff see that in the form and on the job's tab) */
"""),
]
n = 0
for x, y in E + E2:
    if y and y in t: continue
    if not y and x not in t: continue
    assert t.count(x) == 1, (t.count(x), x[:110]); t = t.replace(x, y); n += 1
if SEND not in t:
    assert t.count(a) == 1 and t.count(z) == 1; i = t.index(a); j = t.index(z, i) + len(z); assert 0 < j - i < 2500; t = t[:i] + SEND + t[j:]; n += 1
if n: open(p, 'w', encoding='utf-8', newline='').write(t)
print('index.html: patched (%d)' % n if n else 'index.html: already patched')
