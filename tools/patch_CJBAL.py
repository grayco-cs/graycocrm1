#!/usr/bin/env python3
"""patch CJBAL (code check 12/25, money 2): the completion packet tells the customer what HE still owes.
  python3 tools/patch_CJBAL.py [index.html]

  · _cjBalance added every unpaid invoice of the job: subs' and suppliers' bills, voided ones, and the full amount of a part-paid one.
    Now: the customer's live invoices, what is still owed on each (GCOneSrc.inv.balance).
  · a last invoice still in draft (_cjUnsent) is not owed yet, but the packet does not say PAID IN FULL and the job does not complete by itself.
Idempotent: a re-run prints "already patched". Every anchor must be there the expected number of times.
"""
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
MARK = '/* patch CJBAL'
EDITS = [   # (what, times, old, new)
 ('balance', 1,
r"""  var owed=0;(invs||[]).forEach(function(x){if(x&&x.pid===pid){var st=(x.status||"").toLowerCase();if(st!=="paid"&&x.type!=="payment")owed+=parseFloat(x.amt)||0;}});
  return Math.round(owed*100)/100;
};
""",
r"""  /* patch CJBAL: the customer's own live invoices and what is left on each — never a sub's bill, a voided invoice or money already paid */
  var M=window.GCOneSrc.inv,owed=0;(invs||[]).forEach(function(x){if(x&&x.pid===pid&&x.type!=="payment"&&M.isCustomer(x)&&!M.isDead(x)&&!/draft|pm_review/i.test(x.status||""))owed+=M.balance(x);});
  return Math.max(0,Math.round(owed*100)/100);
};
window._cjUnsent=function(pid,invs){
  var M=window.GCOneSrc.inv;return (invs||[]).some(function(x){return !!(x&&x.pid===pid&&!M.isSubBill(x)&&!M.isDead(x)&&/draft|pm_review/i.test(x.status||"")&&M.amount(x)>0.005);});
};
"""),
 ('dialog', 1,
r"""    var paid=owed<=0;
    var h='<div style="background:'""",
r"""    var _wait=owed<=0&&window._cjUnsent(pid,invs),paid=owed<=0&&!_wait;   /* patch CJBAL */
    var h='<div style="background:'"""),
 ('dialog words', 1,
r"""— $0.00 owed':'⚠ <b>Balance due: $'+owed.toLocaleString()+'</b> — collect final payment to auto-complete')""",
r"""— $0.00 owed':_wait?'⚠ <b>An invoice on this job is still a draft</b> — send it before the packet can say paid in full':'⚠ <b>Balance due: $'+owed.toLocaleString("en-US",{minimumFractionDigits:2})+'</b> — collect final payment to auto-complete')"""),
 ('packet words', 1,
r"""  var bal=owed<=0?'<b style="color:#1E7145">PAID IN FULL — $0.00 owed</b>':'<b style="color:#b91c1c">Balance due: $'+owed.toLocaleString()+'</b>';""",
r"""  var bal=owed<=0?(window._cjUnsent(proj.id,invs)?'<b>Nothing is due today. Your last invoice will follow.</b>':'<b style="color:#1E7145">PAID IN FULL — $0.00 owed</b>'):'<b style="color:#b91c1c">Balance due: $'+owed.toLocaleString("en-US",{minimumFractionDigits:2})+'</b>';"""),
 ('packet sent', 1,
r"""    if(owed<=0)window._cjMarkComplete(pid,owed,true);""",
r"""    if(owed<=0&&!window._cjUnsent(pid,window._cjInvCache||[]))window._cjMarkComplete(pid,owed,true);"""),
 ('after a payment', 1,
r"""    if(owed>0)return;
    var projects=((window._crm||{}).projects||[]).filter(Boolean);var p=projects.find(function(x){return x.id===pid;});""",
r"""    if(owed>0||window._cjUnsent(pid,invs||[]))return;
    var projects=((window._crm||{}).projects||[]).filter(Boolean);var p=projects.find(function(x){return x.id===pid;});"""),
]
src = open(path, encoding='utf-8', newline='').read()
if MARK in src:
    print('already patched'); sys.exit(0)
for name, want, old, new in EDITS:
    n = src.count(old)
    if n != want: sys.exit('CJBAL: "%s" found %d times, expected %d — nothing written' % (name, n, want))
for name, want, old, new in EDITS: src = src.replace(old, new)
open(path, 'w', encoding='utf-8', newline='').write(src)
print('patched: CJBAL')
