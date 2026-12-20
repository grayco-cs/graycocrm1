#!/usr/bin/env python3
"""patch PAIDCHECKS (owner 12/19) — "🧾 Got a check" on the job for the PM / APM / Admin, the office's "Checks to deposit" list,
the job's payments timeline (/paidchecks.js), and paid in full → Completed with no closeout tap (/pmcloseout.js paidRule +
/payreview-core.js paidCloseout — both plain files, not in this page).

This script only loads /paidchecks.js right after /pmcloseout.js and refreshes /payreview-core.js from
netlify/functions/_lib/payreview.js (one file, two homes). Marker: id="gc-patch-paidchecks".
Idempotent: prints "patched" or "already patched".   python3 tools/patch_PAIDCHECKS.py [index.html]
Test: tools/tests/test_PAIDCHECKS.mjs
"""
import os, sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
root = os.path.dirname(os.path.abspath(path))
lib = os.path.join(root, 'netlify', 'functions', '_lib', 'payreview.js')
if os.path.exists(lib):
    core = open(lib, encoding='utf-8').read(); dst = os.path.join(root, 'payreview-core.js')
    if not os.path.exists(dst) or open(dst, encoding='utf-8').read() != core:
        open(dst, 'w', encoding='utf-8').write(core); print('payreview-core.js refreshed')
src = open(path, encoding='utf-8').read()
changed = False
MARK = 'id="gc-patch-paidchecks"'
if MARK not in src:
    OLD = '<script src="pmcloseout.js" id="gc-patch-pmcloseout"></script>'
    NEW = OLD + '\n<script src="paidchecks.js" ' + MARK + '></script>   <!-- PAIDCHECKS (owner 12/19): 🧾 Got a check (PM / APM / Admin), Checks to deposit (office), the job\'s payments timeline -->'
    assert src.count(OLD) == 1, ('anchor count != 1', src.count(OLD))
    src = src.replace(OLD, NEW, 1); changed = True
# r294: 💵 Record Payment (the office's ledger: check / ACH / wire / cash / Zelle) writes down WHO recorded it and WHEN, like every other payment
MARK2 = '/*__GC_PAIDCHECKS_WHO__*/'
if MARK2 not in src:
    OLD2 = "var payment = {id:_gcPLUid(), type:type, amount:amount, date:date, method:method, note:note};"
    NEW2 = ("var payment = {id:_gcPLUid(), type:type, amount:amount, date:date, method:method, note:note, " + MARK2 + "by:(function(){try{var e=String((window.__GC_AUTH__&&window.__GC_AUTH__.email&&window.__GC_AUTH__.email())||localStorage.getItem('grayco_user')||'').toLowerCase();"
            "var u=(((window._crm||{}).users)||[]).filter(function(x){return x&&String(x.email||'').toLowerCase()===e;})[0];return (u&&u.name)||e||'staff';}catch(x){return 'staff';}})(), at:new Date().toISOString()};")
    assert src.count(OLD2) == 1, ('ledger anchor count != 1', src.count(OLD2))
    src = src.replace(OLD2, NEW2, 1); changed = True
# r294: and it reaches the cloud (it was saved on that one computer only), the same way an online payment is booked
MARK3 = '/*__GC_PAIDCHECKS_CLOUD__*/'
if MARK3 not in src:
    OLD3 = "async function savePayments(){ await _gcPLSet(PAYMENTS_KEY, _allPayments); }"
    NEW3 = ("async function savePayments(){ await _gcPLSet(PAYMENTS_KEY, _allPayments); " + MARK3 + "try{ window.__GC_MANUAL_SAVE__ = true; if(window.idbSet) window.idbSet(PAYMENTS_KEY, _allPayments); if(window._supaUpsert) window._supaUpsert(PAYMENTS_KEY, _allPayments); if(window._gcManualNow) window._gcManualNow('payment recorded'); }catch(e){} "
            "setTimeout(function(){ try{ window.__GC_MANUAL_SAVE__ = false; }catch(e){} }, 1500); }")
    assert src.count(OLD3) == 1, ('savePayments anchor count != 1', src.count(OLD3))
    src = src.replace(OLD3, NEW3, 1); changed = True
if not changed:
    print('already patched'); sys.exit(0)
open(path, 'w', encoding='utf-8').write(src)
print('patched')
