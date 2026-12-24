#!/usr/bin/env python3
"""patch PAYREST (12/24): after a payment is saved the amount stays empty (it filled itself with everything still owed next to a live "Record Payment": one tap
   too many booked the rest of the invoice). What is left is a small button "Rest: $…". Changes index.html. A second run says "already patched"."""
import os, sys
p = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'index.html'); t = open(p, encoding='utf-8', newline='').read()
if 'patch PAYREST' in t: print('already patched'); sys.exit()
A = """value="'+(remaining > 0 && payments.length===0 ? invAmt.toFixed(2) : remaining > 0 ? remaining.toFixed(2) : '')+'">',"""
B = """value="'+(remaining > 0 && payments.length===0 ? invAmt.toFixed(2) : '')+'">',   /* patch PAYREST: empty once there is a payment; one tap too many must not book the rest */
            (remaining > 0.004 && payments.length ? '<button type="button" id="gc-pl-rest" onclick="document.getElementById(\\'gc-pl-amount\\').value=\\''+remaining.toFixed(2)+'\\'" style="margin-top:6px;background:none;border:1px solid #cbd5e1;border-radius:8px;padding:4px 10px;font-size:12px;color:#374151;cursor:pointer">Rest: '+_gcPLFmt$(remaining)+'</button>' : ''),"""
A2 = "    _pjSent(_ci.id);\n    await savePayments();\n"
B2 = "    _pjSent(_ci.id);\n    _gcPLForget(); ['gc-pl-amount','gc-pl-note'].forEach(function(k){ var x = document.getElementById(k); if(x) x.value = ''; });   /* patch PAYREST: used up */\n    await savePayments();\n"
A3 = "async function loadPayments(){"
B3 = """/* patch PAYREST: the page keeps what was typed in a box for 15 minutes and puts it back into an empty one (gc_field_drafts): never the amount or the check number of
   the payment before, on this invoice or the next */
function _gcPLForget(){ try{ var d = JSON.parse(localStorage.getItem('gc_field_drafts')||'{}'), n = 0; Object.keys(d).forEach(function(k){ if(k.indexOf('|gc-pl-') > -1){ delete d[k]; n++; } }); if(n) localStorage.setItem('gc_field_drafts', JSON.stringify(d)); }catch(e){} }
async function loadPayments(){"""
A4 = "    if(_pjS.state === 'ok') _pjS.state = '';   /* patch PAYLINE: that was about the payment before */\n    renderPL();\n"
B4 = "    if(_pjS.state === 'ok') _pjS.state = '';   /* patch PAYLINE: that was about the payment before */\n    renderPL(); _gcPLForget();\n"
for a, b in [(A, B), (A2, B2), (A3, B3), (A4, B4)]:
    if t.count(a) != 1: sys.exit('PAYREST: %d places instead of 1: %s' % (t.count(a), a[:80]))
    t = t.replace(a, b)
open(p, 'w', encoding='utf-8', newline='').write(t); print('patched')
