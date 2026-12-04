#!/usr/bin/env python3
"""patch ADPPAY — Payroll hands off to ADP (owner 12/4) + the sub check run per sub pay schedule.

  python3 tools/patch_ADPPAY.py [index.html]

Adds the "🏦 ADP hand-off" and "🧾 Sub check run" tabs to Payroll (ADP hand-off opens first), and the block from
tools/adppay_block.js. Every anchor must occur exactly once. Idempotent: a second run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '__GC_ADPPAY__'
if MARK in src:
    print('already patched'); sys.exit(0)

block = open(os.path.join(HERE, 'adppay_block.js'), encoding='utf-8').read()
assert '</script' not in block.lower(), 'the block must not close its own script tag'

EDITS = [
    # 1. the two new tabs, ADP first
    ("var tabs=[['run','Run Payroll'],",
     "var tabs=[/* patch ADPPAY */['adp','🏦 ADP hand-off'],['subrun','🧾 Sub check run'],['run','Run Payroll'],"),
    # 2. their routes
    ("  if(S.tab==='run')          return renderRun(body);",
     "  if(S.tab==='adp')          return window._gcAdpRender ? window._gcAdpRender(body) : renderRun(body);   /* patch ADPPAY */\n"
     "  if(S.tab==='subrun')       return window._gcSubRunRender ? window._gcSubRunRender(body) : null;   /* patch ADPPAY */\n"
     "  if(S.tab==='run')          return renderRun(body);"),
    # 3. Payroll opens on the ADP hand-off
    ("var S = { tab:'run', from:''", "var S = { tab:'adp' /* patch ADPPAY */, from:''"),
    ("if(window._gcOpenPayrollTab) return window._gcOpenPayrollTab('run');",
     "if(window._gcOpenPayrollTab) return window._gcOpenPayrollTab('adp');   /* patch ADPPAY */"),
    # 4. subs: "Per invoice / manual" joins the sub pay terms the CRM already keeps (friday = weekly, nextpayroll = same as payroll)
    ("  thisfriday:  'Always this Friday'\n};\nwindow._gcSubTermsOptions = TERMS;",
     "  thisfriday:  'Always this Friday',\n  manual:      'Per invoice / manual'   /* patch ADPPAY: no automatic pay date — paid with Pay now */\n};\nwindow._gcSubTermsOptions = TERMS;"),
    ("ondemand: 'On receipt' };\nfunction vendorRec(name){",
     "ondemand: 'On receipt', manual: 'Per invoice / manual' /* patch ADPPAY */ };\nfunction vendorRec(name){"),
    ("  if(t==='ondemand')    return String(from).slice(0,10);",
     "  if(t==='ondemand')    return String(from).slice(0,10);\n  if(t==='manual')      return '';   /* patch ADPPAY: per invoice / manual — no automatic date */"),
    # 5. the block, right after the payroll page scripts
    ("console.log('[GC] Payroll employee profiles + pay stubs + approval alert ready.');\n})();\n</script>",
     "\n<script>\n" + block + "</script>"),
]
for old, _ in EDITS:
    n = src.count(old)
    assert n == 1, ('anchor must occur exactly once', old[:70], n)
for old, new in EDITS:
    if old.startswith("console.log('[GC] Payroll employee profiles"):
        src = src.replace(old, old + new, 1)
    else:
        src = src.replace(old, new, 1)
assert src.count(MARK) >= 1
open(path, 'w', encoding='utf-8').write(src)
print('patched ADPPAY')
