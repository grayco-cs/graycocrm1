#!/usr/bin/env python3
"""Idempotent patch CUPLOAD: the Projects list's "❓ add contract amount" → 📄 Upload did nothing.

The button called window._gcPostDoc.open() (the generic "Post job files" sheet) inside a try/catch that swallowed any failure,
so a click that could not open that sheet only focused the button; it never opened a file picker.

Now it calls window._gcCUpload.pick(pid) (cupload.js) right inside the click: the file picker opens (PDF / photo), the file is
stored and filed in the job's Docs → Contracts folder, the contract reader runs and a person confirms the amount
(Save / Edit / Cancel). The old sheet stays as the fallback when cupload.js is not loaded."""
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
t = open(p, encoding='utf-8').read()
MARK = '/* patch CUPLOAD */'
if MARK in t:
    print('CUPLOAD: already patched'); sys.exit(0)

def once(old, new):
    global t
    n = t.count(old)
    assert n == 1, ('CUPLOAD anchor count != 1', n, old[:90])
    t = t.replace(old, new)

once("if (isStaffMoney() && W._gcPostDoc && typeof W._gcPostDoc.open === 'function') kids.push(btn(e, '📄 Upload', 'Put the signed contract on this job (its total becomes the contract)', function(){ try { W._gcPostDoc.open({ pid: p.id }); } catch (x) { warn(x); } }, { 'data-gc-ca-up': '1' }));",
     "if (isStaffMoney()) kids.push(btn(e, '📄 Upload', 'Upload the signed contract (PDF or a photo) — it goes in this job\\'s Contracts folder and its amount is read for you to confirm', function(){ " + MARK + " try { if (W._gcCUpload) { W._gcCUpload.pick(p.id); return; } if (W._gcPostDoc && typeof W._gcPostDoc.open === 'function') W._gcPostDoc.open({ pid: p.id }); } catch (x) { warn(x); } }, { 'data-gc-ca-up': '1' }));")
t = t.rstrip('\n') + '\n<script src="cupload.js" defer></script>   <!-- patch CUPLOAD: Projects list 📄 Upload → file picker → Contracts → read the amount → confirm -->\n'
open(p, 'w', encoding='utf-8').write(t)
print('CUPLOAD: patched')
