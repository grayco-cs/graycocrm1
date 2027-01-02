#!/usr/bin/env python3
"""patch TWOBUYS: two purchases at the same store, on the same day, for the same job and the same amount are two costs when each has its own receipt number.

The old guard against double entries (GrayCo - THE SAME BILL, ONCE) and the one that joins two computers' lists
(same record, two ids) looked at the job, the words, the day and the amount only: the second receipt never showed, and a moment later it was out of the shared list
(a copy stayed in the folded list). Now two costs whose own numbers (receipt, ticket, order, invoice, check) are both there and differ stay two.
A copy, a number on one side only, and every rule for invoices and sub bills stay as they were.
  python3 tools/patch_TWOBUYS.py [index.html]      a second run says "already patched" """
import os, sys
P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'index.html')
t = open(P, encoding='utf-8', newline='').read()
if 'patch TWOBUYS' in t: print('already patched'); sys.exit(0)
def rep(o, n, k=1):
    global t
    assert t.count(o) == k, ('TWOBUYS anchor', o[:70], t.count(o)); t = t.replace(o, n)
rep("window._gcDupSignature = function(row, kind){ return kind==='inv' ? invSig(row) : expSig(row); };\n",
"""window._gcDupSignature = function(row, kind){ return kind==='inv' ? invSig(row) : expSig(row); };
/* patch TWOBUYS: two costs that each carry their own number of the same kind, and the numbers differ, are two purchases */
var OWN_NO=['receiptNo','ticketNo','orderNo','invNum','invNo','invoiceNumber','checkNo'];
function ownNo(v){ return low(v).replace(/[^a-z0-9]/g,'').replace(/^0+/,''); }
function twoBuys(a,b){
  var differ=false, i, x, y;
  for(i=0;i<OWN_NO.length;i++){ x=ownNo(a&&a[OWN_NO[i]]); y=ownNo(b&&b[OWN_NO[i]]); if(x&&y){ if(x===y) return false; differ=true; } }
  return differ;
}
window._gcTwoBuys = twoBuys;
function parted(by){                                     // a pile of look-alikes → one pile per purchase
  var out={};
  Object.keys(by).forEach(function(sig){
    var piles=[];
    by[sig].forEach(function(r){ var p=piles.filter(function(l){ return !l.some(function(z){ return twoBuys(z,r); }); })[0]; if(p) p.push(r); else piles.push([r]); });
    piles.forEach(function(l,i){ out[i? sig+'#'+(i+1) : sig]=l; });
  });
  return out;
}
""")
rep("""      (by[sig]=by[sig]||[]).push(r);
    });
    Object.keys(by).forEach(function(sig){""", """      (by[sig]=by[sig]||[]).push(r);
    });
    if(kind!=='inv') by=parted(by);   /* patch TWOBUYS */
    Object.keys(by).forEach(function(sig){""")
rep("""    (by[sig]=by[sig]||[]).push(r);
  });

  var dropIds={}, replaced={}, removed=0;""", """    (by[sig]=by[sig]||[]).push(r);
  });
  if(kind!=='inv') by=parted(by);   /* patch TWOBUYS */

  var dropIds={}, replaced={}, removed=0;""")
rep("    (known[sg]=known[sg]||[]).push(n2(r.amt!=null?r.amt:r.amount));\n", "    (known[sg]=known[sg]||[]).push({a:n2(r.amt!=null?r.amt:r.amount), r:r});\n")
rep("""      var same = known[sg].some(function(a){ return a===amt; });
      if(amt===0 || same){""", """      var inv=(key==='invs'||key==='invoices'), like=known[sg].filter(function(k){ return inv || !twoBuys(k.r,r); });   /* patch TWOBUYS */
      var same = like.some(function(k){ return k.a===amt; });
      if(like.length && (amt===0 || same)){""")
rep("    if(sg) (known[sg]=known[sg]||[]).push(n2(r&&(r.amt!=null?r.amt:r.amount)));\n", "    if(sg) (known[sg]=known[sg]||[]).push({a:n2(r&&(r.amt!=null?r.amt:r.amount)), r:r});\n")
rep("  if(a.subInvId && b.subInvId) return a.subInvId===b.subInvId;\n", "  if(a.subInvId && b.subInvId) return a.subInvId===b.subInvId;\n  if(window._gcTwoBuys && window._gcTwoBuys(a,b)) return false;   /* patch TWOBUYS: each its own receipt number */\n")
rep("(!handEntered(x) && !handEntered(r) && isCostRow(x) && isCostRow(r) && x.pid===r.pid", "(!handEntered(x) && !handEntered(r) && !(window._gcTwoBuys && window._gcTwoBuys(x,r)) /* patch TWOBUYS */ && isCostRow(x) && isCostRow(r) && x.pid===r.pid")
# the money sweep (every few minutes) looked at the amount, the day, the store and the words, not even at the job
rep("""    arr.forEach(function(r){
      var k=moneyKey(r);
      if(k===null){ order.push(r); return; }         // unkeyable""", """    arr.forEach(function(r){
      var k=moneyKey(r);
      if(costs && k && k.indexOf('sig:')===0){ var k0=k, n=1; while(best[k] && apartCosts(best[k], r)) k=k0+'#'+(++n); }   /* patch TWOBUYS */
      if(k===null){ order.push(r); return; }         // unkeyable""")
rep("  function dedupeArray(arr, pick){\n", """  /* patch TWOBUYS: costs on two different jobs, or with two different receipt numbers, are two purchases */
  function apartCosts(a, b){
    if(a.id!=null && a.id!=='' && String(a.id)===String(b.id)) return false;
    if(a.pid && b.pid && String(a.pid)!==String(b.pid)) return true;
    return !!(window._gcTwoBuys && window._gcTwoBuys(a, b));
  }
  function dedupeArray(arr, pick, costs){
""")
rep("          var r1 = dedupeArray(exps);\n", "          var r1 = dedupeArray(exps, null, true);   /* patch TWOBUYS */\n")
rep("  if(a.subInvId && b.subInvId && a.subInvId!==b.subInvId) return false;\n", "  if(a.subInvId && b.subInvId && a.subInvId!==b.subInvId) return false;\n  if(!ca && !sa && window._gcTwoBuys && window._gcTwoBuys(a, b)) return false;   /* patch TWOBUYS: two receipts, each its own number */\n")
open(P, 'w', encoding='utf-8', newline='').write(t); print('patched TWOBUYS')
