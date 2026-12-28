#!/usr/bin/env python3
"""patch UNDOONE (12/28): "Undo" in Payment details put the whole bill back as it was before that payment. When two people had worked on the bill in the same moment that was too much:
a part payment somebody else had just recorded went off with it, or one that was already taken off counted again in "paid" and "still open" (no line for it, but the money was wrong).
Now an undo takes back only its own payment (or its own change); everybody else's payments stay as they are and the totals are the sum of the lines. One person alone: exactly as before.
tools/paydetail_tail.js and index.html (the same words). Idempotent. usage: python3 tools/patch_UNDOONE.py [dir]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAIRS = [
 ("/* ↩ undo the latest change: the invoice, its cost row and its register row as they were */\nfunction undo(id, hid){\n",
  """/* patch UNDOONE: r = the bill now, y = as it was before the change e, e = that change. Only e's own payment goes; what other people recorded or took off in between stays that way */
function onlyMine(r, y, e){
  var dead = function(x){ return /^void/.test(low(x && x.status)); }, off = {}, was = {}, mine = 0, more = 0; arr(r.voidedPayments).forEach(function(x){ if (x && x.id) off[x.id] = 1; });
  var old = arr(y.payments).filter(function(x){ return x && !dead(x); }), kept = old.filter(function(x){ return !(x.id && off[x.id]); }); old.forEach(function(x){ if (x.id) was[x.id] = x; });
  var rows = [], pri = []; arr(r.payments).forEach(function(x){ if (!x || dead(x)) return; if (s(x.at) === s(e.at)) { if (x.source === 'prior') { pri.push(x); return; } mine++; if (was[x.id] && !off[x.id]) rows.push(was[x.id]); return; } if (!(x.id && was[x.id])) more++; rows.push(x); });
  if (!mine || !more) { if (kept.length === old.length) return; rows = kept; } else rows = pri.concat(rows);
  var A = amtOf(y), t = r2(rows.reduce(function(a, x){ return a + payAmt(x); }, 0)), full = A > 0 && t >= A - 0.004, l = rows[rows.length - 1], k = l ? s(l.methodKey || l.method) : '';
  y.payments = rows; y.amountPaid = full ? A : t; y.partialPaid = full ? 0 : t; y.openBalance = full ? 0 : r2(A - t); y.paid = full; y.paidDate = full ? s(l.date) : '';
  y.status = full ? 'paid' : t > 0.004 ? 'partial' : /paid|partial/.test(low(y.status)) ? (isBill(r) && (r.approved === true || r.approvedAt) ? 'approved' : 'sent') : y.status;
  y.checkNo = l ? s(l.checkNo) : ''; y.payMethod = l ? MLABEL[k] || k : ''; y.payInfo = l ? { method: k, ref: s(l.ref || l.checkNo), paidFrom: s(l.paidFrom), note: s(l.payNote || l.note), by: s(l.by), at: s(l.at) } : { none: true };
}
/* ↩ undo the latest change: the invoice, its cost row and its register row as they were */
function undo(id, hid){
"""),
 ("  unsnap(y, e.prev);\n  var back = get(y);\n", "  unsnap(y, e.prev); onlyMine(r, y, e);   /* patch UNDOONE */\n  var back = get(y);\n")]
for name in ('tools/paydetail_tail.js', 'index.html'):
    P = os.path.join(R, name); t = open(P, encoding='utf-8', newline='').read()
    if 'patch UNDOONE' in t: print(name + ': already patched'); continue
    for a, b in PAIRS:
        if t.count(a) != 1: print('patch_UNDOONE: %s has a place %d times: %s' % (name, t.count(a), a[:90])); sys.exit(1)
        t = t.replace(a, b)
    open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print(name + ': patched UNDOONE')
