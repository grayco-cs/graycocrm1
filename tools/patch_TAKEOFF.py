#!/usr/bin/env python3
"""TAKEOFF: a bill marked paid by mistake in the Sub check run / Everyone we owe (wrong line, ACH or "Pay now") could not be opened again: Payment details said
"No changes yet" and had no undo; only a written check had a Void button, in the Checks window. Payment details now has "Take this payment off" for such a
payment: a reason is asked, the bill is open again, the payment stays in the bill's voided list, and its check (if it had one) is marked void.
Changes index.html and the two word-for-word copies tools/partpaid_block.js and tools/paydetail_tail.js. Idempotent."""
import sys, os
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
if os.path.isdir(p): p = os.path.join(p, 'index.html')
T = os.path.join(os.path.dirname(os.path.abspath(p)), 'tools')
A = [("if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('click', function(ev){ var b = ev.target && ev.target.closest && ev.target.closest('[data-bill-ask]');",
"""/* patch TAKEOFF: a payment recorded from the check run / Pay now on the wrong bill comes off again (asked: why). Its check, if it had one, is void */
function takeOff(id, after){
  var iv = find(id), l = (iv && iv.payments) || [], x = l[l.length - 1]; if (!x || s(x.source) !== 'check run') return null;
  var c = queue().filter(function(k){ return k && s(k.billPay) === s(x.id) && /^(written|signed)$/.test(s(k.status)); })[0], no = s(x.checkNo) || s(x.ref);
  return win('Take this payment off?', '<div style="font-size:14px;line-height:1.5"><b>' + money(x.amount) + '</b> to ' + e(iv.sub || iv.supplier || iv.vendor) + (no ? ', ' + (s(x.method) === 'check' ? 'check ' : 'ref ') + e(no) : '') + '<br>The bill is open again' + (c ? ' and the check is marked void' : '') + '. If the money already went out, stop it at the bank first.</div><input placeholder="Why (required)" style="' + SEL + '">', 'Take it off', function(ov){
    var v = s(ov.querySelector('input').value); if (v.length < 3) return 'Say why.';
    if (c) W._gcVoidCheck(c.id, v); else if (!voided({ id: '', status: 'written', subInvId: s(id), billPay: s(x.id) }, v)) return 'That did not work. Close this and open the bill again.';
    if (after) after(); return ''; });
}
if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('click', function(ev){ var b = ev.target && ev.target.closest && ev.target.closest('[data-bill-ask]');"""),
("now.askVoid = askVoid; now.err = '';", "now.askVoid = askVoid; now.takeOff = takeOff; now.err = '';")]
B = [("""  }).join('') : '<div class="hist" style="color:#94a3b8">No changes yet.</div>';
""", """  }).join('') : '<div class="hist" style="color:#94a3b8">No changes yet.</div>';
  /* patch TAKEOFF: paid from the check run (no undo above): it can be taken off */
  var lastPay = arr(r.payments).slice(-1)[0]; if (d.bill && !lastId && lastPay && s(lastPay.source) === 'check run' && W._gcPartPaid && W._gcPartPaid.takeOff) hist += '<div class="row" style="margin-top:6px"><button type="button" data-pd="takeoff">↩ Take this payment off</button></div>';
"""),
("""  if (a === 'undo') {
    return undo(u.id, b""", """  if (a === 'takeoff') { W._gcPartPaid.takeOff(u.id, function(){ if (UI !== u) return; u.add = false; after(function(){ draw(); msg('↩ Taken off. The bill is open again.', true); }); }); return; }   /* patch TAKEOFF */
  if (a === 'undo') {
    return undo(u.id, b""")]
done = 0
for f, reps in ((p, A + B), (os.path.join(T, 'partpaid_block.js'), A), (os.path.join(T, 'paydetail_tail.js'), B)):
    t = open(f, encoding='utf-8', newline='').read()
    if 'patch TAKEOFF' in t: print(f + ' already patched'); continue
    for a, b in reps:
        assert t.count(a) == 1, (f, t.count(a), a[:80])
        t = t.replace(a, b)
    open(f, 'w', encoding='utf-8', newline='').write(t); done += 1; print(f + ' patched')
