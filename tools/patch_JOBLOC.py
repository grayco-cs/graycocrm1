#!/usr/bin/env python3
"""Idempotent patch JOBLOC: where a job IS (owner 12/14: the customer portal header said "Somerville TN" for a job at
Cordova High School — Somerville was another job of the same customer).

1. CORE: netlify/functions/_lib/jobloc.js (the one rule: THIS job's site address = the CRM header's 📍 field, job.address)
   is copied to /jobloc-core.js and loaded with /jobloc-ui.js (window._gcJobLoc, staff warnings).
2. HEADER: the CRM job header (client · type · 📍 address · PM) shows an amber "⚠ Add the job site address …" when the job has
   no site address, or "⚠ Site address matches <other job> — correct?" when another job of the same customer has the same
   site address and a different name.
3. JOBPAGE: the same line under 📍 on 🗂 the job page; SUBSHEET: and on the 🔧 Sub portal sheet ("what <sub> sees").
4. PREFILL: picking an existing customer no longer copies the customer record's address (their office / billing address, or
   the address of the job that first created the customer) into a NEW job's site address — it goes to billingAddress only:
   Launch Job → Client Name, Estimate → Client, Customer 360 → New job / New lead.
Usage: python3 tools/patch_JOBLOC.py [index.html]"""
import os, sys, shutil
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
t = open(p, encoding='utf-8').read()
t0 = t

def sub(name, old, new):
    global t
    if new in t:
        return
    assert t.count(old) == 1, ('JOBLOC anchor', name, t.count(old))
    t = t.replace(old, new)
    print('JOBLOC:', name)

# 1. CORE (the server's file, byte for byte)
src = os.path.join(ROOT, 'netlify', 'functions', '_lib', 'jobloc.js')
dst = os.path.join(os.path.dirname(os.path.abspath(p)), 'jobloc-core.js')
if not os.path.exists(dst) or open(dst, encoding='utf-8').read() != open(src, encoding='utf-8').read():
    shutil.copyfile(src, dst); print('JOBLOC: jobloc-core.js copied')
GN = '<script src="greetname.js"></script>   <!-- patch GREETCO: who a customer message / button is addressed to (the server requires the same file) -->'
sub('SCRIPTS', GN, GN + '\n<script src="jobloc-core.js"></script>   <!-- patch JOBLOC: the job\'s site address rule (the server requires the same file) -->\n<script src="jobloc-ui.js"></script>   <!-- patch JOBLOC: staff warnings — no site address / the same site as another job -->')

# 2. HEADER (the React job header)
sub('HEADER',
'children:["📍 ",j.address]}):"No address"," · PM: "',
'children:["📍 ",j.address]}):"No address",(window._gcJobLoc&&window._gcJobLoc.text(j))?e.jsx("span",{"data-jobloc":"1",role:"note",style:{display:"inline-block",margin:"0 0 0 6px",padding:"1px 8px",borderRadius:10,background:"#fef3c7",color:"#92400e",fontWeight:700,fontSize:11},children:"⚠ "+window._gcJobLoc.text(j)}):null/* patch JOBLOC */," · PM: "')

# 3. JOBPAGE + SUBSHEET
sub('JOBPAGE',
"""'<span class="v mut" data-fs-v="address">No address yet</span>') +
      r('👷',""",
"""'<span class="v mut" data-fs-v="address">No address yet</span>') +
      (W._gcJobLoc ? W._gcJobLoc.rowHtml(p) : '') +   /* patch JOBLOC */
      r('👷',""")
sub('SUBSHEET',
"""    (po ? '<div>🧾 PO for materials: <b>' + esc(po) + '</b></div>' : '') +""",
"""    (W._gcJobLoc ? W._gcJobLoc.rowHtml(p) : '') +   /* patch JOBLOC: staff only — the sheet is the CRM's */
    (po ? '<div>🧾 PO for materials: <b>' + esc(po) + '</b></div>' : '') +""")

# 4. PREFILL — the customer's own address is billing, never the new job's site
sub('PREFILL_LAUNCH',
'address:y.address||T.address}))},"Type or select existing customer")',
'address:T.address,billingAddress:y.address||T.billingAddress/* patch JOBLOC: the customer\'s address is billing — never the new job\'s site */}))},"Type or select existing customer")')
sub('PREFILL_EST',
'T=>{Q(L=>({...L,client:T.name,address:T.address||L.address}))}',
'T=>{Q(L=>({...L,client:T.name,address:L.address,billingAddress:T.address||L.billingAddress/* patch JOBLOC */}))}')
sub('PREFILL_360JOB',
"W._gcLaunchPrefill({ client: name, clientPhone: s(c.phone), clientEmail: s(c.email), address: s(c.address) })",
"W._gcLaunchPrefill({ client: name, clientPhone: s(c.phone), clientEmail: s(c.email), address: '', billingAddress: s(c.address) /* patch JOBLOC: type the new job's site */ })")
sub('PREFILL_360LEAD',
"email: s(c.email), address: s(c.address), source: 'Existing customer'",
"email: s(c.email), address: '', billingAddress: s(c.address) /* patch JOBLOC */, source: 'Existing customer'")

if t == t0:
    print('JOBLOC: already patched')
else:
    open(p, 'w', encoding='utf-8').write(t)
