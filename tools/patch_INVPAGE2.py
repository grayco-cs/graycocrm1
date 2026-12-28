#!/usr/bin/env python3
"""INVPAGE2: four things the office hit on ▥ Invoices.
 1 Due date: a due date typed on "+ New Client Invoice" (or in EDIT) was saved in `due` only; a minute later the page filled `dueDate` with "30 days from
   today". The list showed the typed day, but the customer's portal, statement, reminders and Money in used the other one. Both now carry the typed day.
   Invoices saved before keep what they have.
 2 EDIT on a draft (or part-paid) invoice showed "paid" in the status box, because the box did not have that status.
 3 The Pay day card said every open sub bill is "pending" for the next Friday, though the pay rule puts most of them on a later one; on a bank holiday the
   pay day is the business day before.
 4 The Supplier Invoices tab said (0) and "No sub invoices" while supplier bills typed in under More were open: they are listed there now.
 5 An approved sub bill said only "Docs missing": it now says which paper, by the same rule as the Subs page (which also knows the date read from the certificate).
Idempotent."""
import sys, os
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
if os.path.isdir(p): p = os.path.join(p, 'index.html')
t = open(p, encoding='utf-8', newline='').read()
if 'patch INVPAGE2' in t: print(p + ' already patched'); sys.exit(0)
def rep(a, b):
    global t
    assert t.count(a) == 1, (t.count(a), a[:70])
    t = t.replace(a, b)
rep('Y({...L,due:W.target.value})', 'Y({...L,due:W.target.value,dueDate:W.target.value,dueTyped:!!W.target.value})')
rep('y({...Q,due:X.target.value})', 'y({...Q,due:X.target.value,dueDate:X.target.value,dueTyped:!!X.target.value})')
rep("""    if (inv.dueDate || !inv.recvDate) return;
    var recv""", """    if (!inv.dueDate && /^\\d{4}-\\d{2}-\\d{2}/.test(inv.due || "")) { inv.dueDate = String(inv.due).slice(0, 10); return; }   /* patch INVPAGE2: the due day a person typed */
    if (inv.dueDate || !inv.recvDate) return;
    var recv""")
rep('children:["received","approved","paid","rejected"].map(Re=>', 'children:[...new Set([Q.status||"received","received","approved","paid","rejected"])].map(Re=>')
rep('children:["paid","not paid","draw","sent","overdue"].map(X=>', 'children:[...new Set([Q.status||"draft","paid","not paid","draw","sent","overdue"])].map(X=>')
rep('children:["Next: ",Ut(w)," · ",ue(Ve.reduce((W,F)=>W+(parseFloat(F.amt)||0),0))," pending"]', 'children:(()=>{const _pd=window._gcPayDay?window._gcPayDay.forDay(Lt()).payday:w,_am=F=>window._gcPartPaid?window._gcPartPaid(F).left:(parseFloat(F.amt)||0),_all=Ve.reduce((W,F)=>W+_am(F),0),_now=Ve.filter(F=>F.payDate&&String(F.payDate).slice(0,10)<=_pd).reduce((W,F)=>W+_am(F),0);return["Next: ",Ut(_pd)," · ",ue(_now)," to pay",_all-_now>.004?" · "+ue(_all-_now)+" on later pay days or no date yet":""]})()')
rep("""l: 'Supplier Invoices (' + nSup + ')', on: H === 'sub' && sup }];
}""", """l: 'Supplier Invoices (' + (nSup + supBills().length) + ')', on: H === 'sub' && sup }];
}
/* patch INVPAGE2: bills typed in with "Add a supplier bill" (or from a statement), still open; the office's and admins' list */
function supBills(){ return allowed() ? arr((W._crm || {}).invoices).filter(function(x){ return x && !x.deleted && W._gcSupplierBillOpen && W._gcSupplierBillOpen(x) && (!W._gcCo || W._gcCo.pass(x, 'inv')); }) : []; }
function supList(tb, after, on){
  var el = D.getElementById('gc-il-sup'), l = on ? supBills() : []; if (!l.length) { if (el) el.remove(); return; }
  if (!el) { el = D.createElement('div'); el.id = 'gc-il-sup'; el.setAttribute('data-gc-keep', '1'); el.style.cssText = 'margin:0 0 12px;border:1px solid #d8dce2;border-radius:8px;background:#fff;padding:10px 12px;font:13px Inter,Arial,sans-serif;overflow-x:auto'; }
  if (after.nextElementSibling !== el) after.after(el);
  var left = function(x){ return W._gcPartPaid ? W._gcPartPaid(x).left : (parseFloat(x.amt) || 0); }, usd = function(n){ return '$' + (+n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }, P = projects();
  l = l.slice().sort(function(a, b){ return s(a.dueDate || a.due || '9') < s(b.dueDate || b.due || '9') ? -1 : 1; });
  var h = '<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:6px"><b>Open supplier bills · ' + usd(l.reduce(function(n, x){ return n + left(x); }, 0)) + '</b><button type="button" onclick="window._gcOpenSupplierBills()" style="border:1px solid #cbd5e1;background:#f8fafc;border-radius:8px;padding:7px 12px;font-weight:700;cursor:pointer">Pay, edit or add a supplier bill</button></div><table style="width:100%;border-collapse:collapse">'
    + l.slice(0, 60).map(function(x){ var j = P.filter(function(p){ return p && p.id === x.pid; })[0] || {}, d = s(x.dueDate || x.due).slice(0, 10); return '<tr style="border-top:1px solid #e5e7eb"><td style="padding:6px 8px 6px 0"><b>' + esc(s(x.sub || x.supplier || x.vendor)) + '</b> ' + esc(s(x.invNum || x.num)) + '</td><td style="padding:6px 8px">' + esc(s(j.name)) + '</td><td style="padding:6px 8px;white-space:nowrap">' + (d ? 'due ' + (+d.slice(5, 7)) + '/' + (+d.slice(8)) + '/' + d.slice(2, 4) : 'no due date') + '</td><td style="padding:6px 0;text-align:right;white-space:nowrap">' + usd(left(x)) + '</td></tr>'; }).join('') + '</table>' + (l.length > 60 ? '<div style="padding-top:6px">and ' + (l.length - 60) + ' more</div>' : '');
  if (el.__h !== h) { el.innerHTML = h; el.__h = h; }
}""")
rep("""if (!tb || !allowed()) { if (btn) btn.remove(); var u0 = D.getElementById('gc-il-unclear'); if (u0) u0.remove(); return; }""", """if (!tb || !allowed()) { if (btn) btn.remove(); var u0 = D.getElementById('gc-il-unclear'); if (u0) u0.remove(); supList(null, null, false); return; }""")
rep("""    } else if (un) { un.remove(); SIG = ''; }
  } catch (e) {}
}
RI.call(W, function(){ if (!D.hidden) paint(); }, 2000);""", """    } else if (un) { un.remove(); SIG = ''; }
    var u1 = D.getElementById('gc-il-unclear'); supList(tb, u1 && u1.parentElement === tb.parentElement ? u1 : tb, W._gcInvTab === 'suppliers' && !!onTab && /^Supplier Invoices/.test(s(onTab.textContent)));
  } catch (e) {}
}
RI.call(W, function(){ if (!D.hidden) paint(); }, 2000);""")
rep('X=xe&&xe.insExp&&oa(xe.insExp)>0&&(xe.wcExempt||xe.wcExp&&oa(xe.wcExp)>0)&&xe.w9,de=', 'X=xe&&(window._gcOffFeat?!window._gcOffFeat.payBlock(xe).length:xe.insExp&&oa(xe.insExp)>0&&(xe.wcExempt||xe.wcExp&&oa(xe.wcExp)>0)&&xe.w9),de=')
rep('xe=kn.find(Re=>Re.name===W.sub&&Re.isSub),X=', 'xe=kn.find(Re=>Re.name===W.sub&&Re.isSub)||window._gcSubFind&&window._gcSubFind(M,W.sub),X=')
rep('children:"⛔ Docs missing"}', 'children:"⛔ "+(xe?(window._gcOffFeat?window._gcOffFeat.payBlock(xe).join(", "):"Docs missing"):"not on the subs list")}')
rep("if (!t) { if (e.target && e.target.id === 'gc-il') close(); return; }", "if (!t) { if (e.target && e.target.id === 'gc-il') close(); else if (e.target && /^(Client|Sub|Supplier) Invoices \\(\\d+\\)$/.test(s(e.target.textContent))) { ST.call(W, paint, 60); ST.call(W, paint, 400); } return; }")
open(p, 'w', encoding='utf-8', newline='').write(t); print(p + ' patched')
