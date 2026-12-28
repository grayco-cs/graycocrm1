#!/usr/bin/env python3
"""INVNO: two invoices typed for one job both read "#INV-<PO>" on the customer's statement, the portal and the PDF, and the Send window called the same
invoice by a piece of its record id. "+ New Client Invoice" now gives each its own number when it is saved: INV-<PO>, then INV-<PO>-2, -3 …
Invoices saved before, and numbers from QuickBooks, keep what they show. The number has its own field, gcNo: QuickBooks matching and
the duplicate checks compare invNum / qbNum and must not see it. onesource-core.js, invsend.js and the server's statement and PDF read it too. Idempotent."""
import sys, os
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
if os.path.isdir(p): p = os.path.join(p, 'index.html')
t = open(p, encoding='utf-8', newline='').read()
if 'patch INVNO' in t: print(p + ' already patched'); sys.exit(0)
def rep(a, b):
    global t
    assert t.count(a) == 1, (t.count(a), a[:70])
    t = t.replace(a, b)
rep('id:$t("INV"),status:L.type==="client"&&(', 'id:$t("INV"),gcNo:L.type==="client"&&window._gcNextInvNo?window._gcNextInvNo(L.po,_pidFix||L.pid):void 0,status:L.type==="client"&&(')
rep("var invNum = inv.po ? ('INV-'+inv.po) : ('INV-'+String(invId).slice(-6));", "var invNum = inv.gcNo ? inv.gcNo : inv.po ? ('INV-'+inv.po) : ('INV-'+String(invId).slice(-6));")
rep("var invNum = inv.po ? 'INV-'+inv.po : 'INV-'+invId.slice(-6).toUpperCase();", "var invNum = inv.gcNo ? inv.gcNo : inv.po ? 'INV-'+inv.po : 'INV-'+invId.slice(-6).toUpperCase();")
rep("var invNum=inv.po?('INV-'+inv.po):('INV-'+String(inv.id).slice(-6));", "var invNum=inv.gcNo?inv.gcNo:inv.po?('INV-'+inv.po):('INV-'+String(inv.id).slice(-6));")
rep("function invNum(inv){ return inv.po?('INV-'+inv.po):('INV-'+String(inv.id).slice(-6)); }", "function invNum(inv){ return inv.gcNo?inv.gcNo:inv.po?('INV-'+inv.po):('INV-'+String(inv.id).slice(-6)); }")
rep("W._gcInvTab = W._gcInvTab || 'subs';\nfunction retab(){", """W._gcInvTab = W._gcInvTab || 'subs';
/* patch INVNO: the next number for a job's customer invoice: INV-<PO>, then INV-<PO>-2 … (every invoice of the job counts, also a void one, so a number is never used twice) */
W._gcNextInvNo = function(po, pid){
  po = s(po).slice(0, 24); if (!po) return undefined;
  var all = arr((W._crm || {}).invoices).filter(function(x){ return low(x.type) === 'client'; }), used = {}, n = 0;
  all.forEach(function(x){ used[low(x.gcNo || x.invNum || x.num)] = 1; if ((pid && s(x.pid) === s(pid)) || low(x.po) === low(po)) n++; });
  var base = 'INV-' + po, no = n ? base + '-' + (n + 1) : base; while (used[low(no)]) { n++; no = base + '-' + (n + 1); }
  return no;
};
function retab(){""")
open(p, 'w', encoding='utf-8', newline='').write(t); print(p + ' patched')
