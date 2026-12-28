#!/usr/bin/env python3
"""patch OUTBACK (12/28): a change that waits on a computer because its upload failed is put onto the office's copy later. When the thing had been changed and changed right back in the meantime
(a payment recorded and taken off, a job on hold and Active again) the office's copy looked untouched and the old change went over it: the payment was back, the job on hold again.
localsafe-core.js: a field with a later time of its own (jobs carry one per field) and the paid part of a bill with a later line in its payment history are never written over.
Idempotent. usage: python3 tools/patch_OUTBACK.py [dir]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def go(name, pairs):
    P = os.path.join(R, name); t = open(P, encoding='utf-8', newline='').read()
    if 'patch OUTBACK' in t: print(name + ': already patched'); return
    for a, b in pairs:
        if t.count(a) != 1: print('patch_OUTBACK: %s has a place %d times: %s' % (name, t.count(a), a[:90])); sys.exit(1)
        t = t.replace(a, b)
    open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print(name + ': patched OUTBACK')
go('localsafe-core.js', [
 ("function applyEntry(cur, e, tombs){", """/* patch OUTBACK: changed again later (and maybe right back): the later one stands, whatever it looks like. A job's fields carry their own time; the paid part of a bill has its history */
var PAIDPART = /^(status|paid|paidDate|lastPaidDate|openBalance|amountPaid|partialPaid|checkNo|payMethod|payInfo)$/;
function decidedLater(cur, e, f){
  var fe = isObj(cur._fe) && cur._fe[f], at = s(e.at && e.at[f]); if (!at) return false;
  if (fe && s(fe.at || fe.t) > at) return true;
  return /^inv(s|oices)$/.test(e.k) && PAIDPART.test(f) && Array.isArray(cur.payHistory) && cur.payHistory.some(function(h){ return h && /^(record|edit|undo)$/.test(s(h.kind)) && s(h.at) > at; });
}
function applyEntry(cur, e, tombs){"""),
 ("    else if (e.was && e.was[f] != null && hc === e.was[f]) { next = v; take = true; }", "    else if (decidedLater(cur, e, f)) return;\n    else if (e.was && e.was[f] != null && hc === e.was[f]) { next = v; take = true; }")])
