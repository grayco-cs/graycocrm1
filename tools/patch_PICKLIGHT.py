#!/usr/bin/env python3
# patch PICKLIGHT (owner 12/4, screenshot of New appointment → With: "Can't see these need them black"):
# the one-tap pick list (_gcOnePicker) was drawn dark (navy box, pale text); the white theme turned its box white
# and left the text pale. Now it is drawn light on purpose: white box, black text, light-blue selected row. No navy.
import sys, os
p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '..', 'index.html')
t = open(p, encoding='utf-8').read()
if '/*PICKLIGHT*/' in t:
    print('PICKLIGHT already patched'); sys.exit(0)
R = [
 ("pop.style.cssText = 'position:fixed;z-index:2147483001;background:#0f2440;border:1px solid #2563eb;'",
  "pop.style.cssText = 'position:fixed;z-index:2147483001;background:#fff;color:#111827;border:1px solid #d1d5db;'/*PICKLIGHT*/"),
 ("+ 'border-radius:10px;box-shadow:0 14px 44px rgba(0,0,0,.5);overflow:hidden;width:'+w+'px;'",
  "+ 'border-radius:10px;box-shadow:0 14px 44px rgba(0,0,0,.18);overflow:hidden;width:'+w+'px;'"),
 ("+ 'border-bottom:1px solid #1e3a5f;background:#0a1628;color:#fff;font-size:14px;outline:none;';",
  "+ 'border-bottom:1px solid #e5e7eb;background:#fff;color:#111827;font-size:16px;outline:none;';"),
 ("row.style.cssText='padding:11px 12px;cursor:pointer;font-size:14px;border-bottom:1px solid #16233b;'\n        + 'color:'+(o.disabled?'#64748b':'#e2e8f0')+';'+(isSel?'background:#1e3a5f;font-weight:700;':'');",
  "row.style.cssText='padding:11px 12px;cursor:pointer;font-size:15px;border-bottom:1px solid #eef0f3;background:#fff;'\n        + 'color:'+(o.disabled?'#6b7280':'#111827')+' !important;'+(isSel?'background:#dbeafe;font-weight:700;':'');"),
 ("row.onmouseenter=function(){ row.style.background='#1e40af'; };\n        row.onmouseleave=function(){ row.style.background=isSel?'#1e3a5f':'transparent'; };",
  "row.onmouseenter=function(){ row.style.background='#eff6ff'; };\n        row.onmouseleave=function(){ row.style.background=isSel?'#dbeafe':'#fff'; };"),
 ("none.style.cssText='padding:14px 12px;color:#64748b;font-size:13px;text-align:center;';",
  "none.style.cssText='padding:14px 12px;color:#4b5563;font-size:14px;text-align:center;';"),
 ("if(active>=0 && visible[active]) visible[active].style.background='transparent';",
  "if(active>=0 && visible[active]) visible[active].style.background='#fff';"),
 ("visible[active].style.background='#1e40af';",
  "visible[active].style.background='#eff6ff';"),
]
for a, b in R:
    n = t.count(a); assert n == 1, ('PICKLIGHT anchor found %d times' % n, a[:90])
    t = t.replace(a, b)
open(p, 'w', encoding='utf-8').write(t)
print('PICKLIGHT applied')
