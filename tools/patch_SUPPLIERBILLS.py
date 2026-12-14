#!/usr/bin/env python3
"""patch SUPPLIERBILLS — 🏗 Supplier bills → Accounts lists suppliers only (owner, live: "these aren't all suppliers, only a
couple are"); the popup's header and Close button are no longer navy.

  python3 tools/patch_SUPPLIERBILLS.py [index.html]

Root cause: _gcOpenSupplierBills drew a card for every name _gcSupplierAccounts returned, and that function adds every record
on the shared Subs / Vendors list (subs, crews, people, marketing vendors …) — it never looked at what kind of company it was.

What it does (each step guarded; a second run prints "already patched"):
  1. loads /supplierbills.js (window._gcSB: who is a supplier, the Accounts grid, Show all companies, ⋯ Mark as supplier /
     Not a supplier, ＋ Add supplier account, in-page ask / confirm);
  2. the Accounts grid is drawn by _gcSB (typed Supplier — portal supplier sign-up or entered as Supplier — plus anyone with a
     supplier bill; subs and employees never);
  3. light header (slate text on a light band, green ＋ Add a bill kept), a light Close button, slate text (no navy);
  4. the Paid check-number prompt() and the Delete confirm() become in-page modals;
  5. the Add a bill company picker lists suppliers + names already billed.
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..'))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
src = open(path, encoding='utf-8').read()
orig = src

def rep(old, new, mark):
    global src
    if mark in src:
        return
    assert src.count(old) == 1, (mark, src.count(old))
    src = src.replace(old, new)

# 1. load supplierbills.js right after the supplier block
A = "console.log('[GC] Supplier bills ready — _gcOpenSupplierBills().');\n})();\n</script>\n"
rep(A, A + '<script src="supplierbills.js"></script>   <!-- patch SUPPLIERBILLS: Supplier bills → Accounts lists suppliers only -->\n',
    'src="supplierbills.js"')

# 2. the Accounts grid
rep("  var accts=await window._gcSupplierAccounts();\n  var all=due.overdue.concat(due.soon, due.later);",
    "  var accts=await window._gcSupplierAccounts();\n"
    "  var SBV=null; try{ if(window._gcSB) SBV=await window._gcSB.prepare(accts); }catch(e){ SBV=null; }   /* patch SUPPLIERBILLS */\n"
    "  var all=due.overdue.concat(due.soon, due.later);",
    "SBV=await window._gcSB.prepare(accts)")
rep("      +(accts.length?('<div style=\"padding:12px 20px 6px;font-size:13.5px;font-weight:800\">Accounts</div>'",
    "      +(SBV?window._gcSB.html(SBV):'')/* patch SUPPLIERBILLS */+(!SBV&&accts.length?('<div style=\"padding:12px 20px 6px;font-size:13.5px;font-weight:800\">Accounts</div>'",
    "(SBV?window._gcSB.html(SBV):'')/* patch SUPPLIERBILLS */")
rep("  document.body.appendChild(ov);\n\n  document.getElementById('_sbClose').onclick=function(){ ov.remove(); };",
    "  document.body.appendChild(ov);\n  try{ if(SBV&&window._gcSB) window._gcSB.wire(ov); }catch(e){}   /* patch SUPPLIERBILLS */\n\n"
    "  document.getElementById('_sbClose').onclick=function(){ ov.remove(); };",
    "window._gcSB.wire(ov); }catch(e){}   /* patch SUPPLIERBILLS */")

# 3. no navy: header, Close, body text
rep("ov.innerHTML='<div style=\"background:#fff;color:#0f2440;border-radius:12px;width:min(1000px,99vw);box-shadow:0 24px 70px rgba(0,0,0,.45);overflow:hidden\">'\n"
    "    +'<div style=\"padding:16px 20px;background:#0f2440;color:#fff;display:flex;gap:12px;align-items:center;flex-wrap:wrap\">'",
    "ov.innerHTML='<div style=\"background:#fff;color:#0f172a;border-radius:12px;width:min(1000px,99vw);box-shadow:0 24px 70px rgba(0,0,0,.45);overflow:hidden\">'\n"
    "    +'<div data-sb-head style=\"padding:16px 20px;background:#f8fafc;color:#0f172a;border-bottom:1px solid #e2e8f0;border-top:4px solid #b45309;display:flex;gap:12px;align-items:center;flex-wrap:wrap\">'/* patch SUPPLIERBILLS: no navy */",
    "/* patch SUPPLIERBILLS: no navy */")
rep("      +'<div style=\"font-size:12.5px;opacity:.85;margin-top:3px\">'\n        +(due.overdue.length?('<b style=\"color:#fca5a5\">'",
    "      +'<div style=\"font-size:12.5px;color:#475569;margin-top:3px\">'\n        +(due.overdue.length?('<b style=\"color:#b91c1c\">'",
    "+(due.overdue.length?('<b style=\"color:#b91c1c\">'")
rep("<button id=\"_sbClose\" style=\"margin-left:auto;background:#0f2440;color:#fff;border:none;",
    "<button id=\"_sbClose\" style=\"margin-left:auto;background:#e2e8f0;color:#0f172a;border:1px solid #cbd5e1;",
    "background:#e2e8f0;color:#0f172a;border:1px solid #cbd5e1;")

# 4. no browser dialogs
rep("      var no=prompt('Check number for '+row.supplier+' — '+money(row.amt)+'  (leave blank if you don\\'t have it yet)','');",
    "      var no=window._gcSB?await window._gcSB.ask('Check number for '+row.supplier+' — '+money(row.amt)+'  (leave blank if you don\\'t have it yet)',''):'';   /* patch SUPPLIERBILLS: in-page */",
    "/* patch SUPPLIERBILLS: in-page */")
rep("    if(!confirm('Delete this bill for good?')) return;",
    "    if(!(window._gcSB?await window._gcSB.sure('Delete this bill for good?','Delete'):false)) return;   /* patch SUPPLIERBILLS */",
    "await window._gcSB.sure('Delete this bill for good?','Delete')")

# 5. the Add a bill picker
rep("  list.forEach(function(iv){ if(window._gcIsSupplierBill(iv)&&(iv.supplier||iv.vendor)) names[iv.supplier||iv.vendor]=1; });\n  var pj=[];",
    "  var billedN={};   /* patch SUPPLIERBILLS */\n"
    "  list.forEach(function(iv){ if(window._gcIsSupplierBill(iv)&&(iv.supplier||iv.vendor)) { names[iv.supplier||iv.vendor]=1; billedN[iv.supplier||iv.vendor]=1; } });\n  var pj=[];",
    "var billedN={};   /* patch SUPPLIERBILLS */")
rep("+'<datalist id=\"_sb_sups\">'+Object.keys(names).map(",
    "+'<datalist id=\"_sb_sups\">'+(window._gcSB?window._gcSB.pickNames(names,billedN):Object.keys(names)).map(",
    "window._gcSB.pickNames(names,billedN)")

if src == orig:
    print('already patched')
else:
    open(path, 'w', encoding='utf-8').write(src)
    print('patched')
