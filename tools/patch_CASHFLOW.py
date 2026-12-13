#!/usr/bin/env python3
"""patch CASHFLOW — Accounting → 📈 Cash Forecast: 30 / 60 / 90 days, weekly chart of the projected balance with a low-balance line,
the totals, a drill-down list of every item, recurring expenses, one-off items and what-ifs.

  python3 tools/patch_CASHFLOW.py [index.html]

Who: the owners (gc_staff role admin) — and the office only where patch K's own cash gate (isAdmin() → _gcIsOfficeFull, patch
OFFICEFULL) already opens the cash screens for her. The low-balance line: admins only (also in docs/cashflow.sql).

What this patch does to index.html (patch K, "ACCOUNTING, ONE HOME"):
  1. patch K hands its own read-only pieces to the new screen: window._gcAcctCF (isAdmin, loadExtras, the payroll / card lists it
     already reads, openJob / openInvoice) and the CSV builder for the new tab;
  2. a 📈 Cash Forecast tab after 📅 Next 8 Weeks — drawn only for people who pass patch K's cash gate;
  3. on that tab patch K's render hands its body to window._gcCashflow.mount() (cashflow-ui.js), which keeps its own screen (a data
     refresh never wipes what someone is typing);
  4. (no Home card: the desktop Home keeps its six cards — the tab is in both tab bars);
  5. loads /cashflow-core.js (the pure rules, also used by the test) and /cashflow-ui.js right after patch K.
  6. the desktop tab bar (patch ACCTUI) gets 📈 Cash forecast after 📅 Next 8 weeks, same gate.
Nothing writes to QuickBooks; no timer; no polling. Every step is guarded by its own marker; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
orig = src

def rep(old, new, mark):
    global src
    if mark in src:
        return
    assert src.count(old) == 1, (mark, src.count(old))
    src = src.replace(old, new)

# 1. patch K's read-only pieces for the forecast
rep("window._gcAcctRender = render;\n",
    "window._gcAcctRender = render;\n"
    "/* patch CASHFLOW: the forecast screen (cashflow-ui.js) reads through these — nothing here writes */\n"
    "window._gcAcctCF = { isAdmin: isAdmin, loadExtras: loadExtras, extra: function(){ return EXTRA; }, openJob: openJob, openInvoice: openInvoice };\n"
    "CSV.k_cf = function(){ try { return (window._gcCashflow && window._gcCashflow.csv()) || []; } catch (e) { return []; } };\n",
    "window._gcAcctCF = { isAdmin: isAdmin")

# 2. the tab (cash gate)
rep("['k_out','⬆ Money Out'],['k_w8','📅 Next 8 Weeks'],\n",
    "['k_out','⬆ Money Out'],['k_w8','📅 Next 8 Weeks'],['k_cf','📈 Cash Forecast'] /* patch CASHFLOW */,\n",
    "['k_cf','📈 Cash Forecast']")
rep("el.innerHTML=TABS.map(function(x){",
    "el.innerHTML=TABS.filter(function(x){ return x[0]!=='k_cf' || isAdmin(); }).map(function(x){",
    "x[0]!=='k_cf' || isAdmin()")

# 3. render: the forecast keeps its own screen
rep("  var h = t==='k_in'?drawIn(m)",
    "  if(t==='k_cf'){ if(isAdmin() && window._gcCashflow) window._gcCashflow.mount(body); else body.innerHTML='<div class=\"gck-empty\">'+(isAdmin()?'Loading the cash forecast…':'The cash forecast is for the owners.')+'</div>'; V.lastMs=performance.now()-t0; return; }   /* patch CASHFLOW */\n"
    "  var h = t==='k_in'?drawIn(m)",
    "if(t==='k_cf'){ if(isAdmin() && window._gcCashflow)")

# 5. the two files, right after patch K
TAG = ('<script src="cashflow-core.js"></script>   <!-- patch CASHFLOW: the forecast rules (pure; the test uses the same file) -->\n'
       '<script src="cashflow-ui.js"></script>   <!-- patch CASHFLOW: Accounting → 📈 Cash Forecast -->\n')
rep("</script>\n<script>/* __GC_PATCH_N1__ */",
    "</script>\n" + TAG + "<script>/* __GC_PATCH_N1__ */",
    'src="cashflow-ui.js"')

# 6. the desktop Accounting tab bar (patch ACCTUI draws its own over patch K's): 📈 Cash forecast after Next 8 weeks, same gate
rep("['pnl', '💰 Profit & loss', 'k_pnl'], ['w8', '📅 Next 8 weeks', 'k_w8'], ['tools', '🧰 Tools', '']];",
    "['pnl', '💰 Profit & loss', 'k_pnl'], ['w8', '📅 Next 8 weeks', 'k_w8'], ['cf', '📈 Cash forecast', 'k_cf'] /* patch CASHFLOW */, ['tools', '🧰 Tools', '']];",
    "['cf', '📈 Cash forecast', 'k_cf'] /* patch CASHFLOW */")
rep("var K2NAV = { k_home: 'home', k_in: 'in', k_out: 'out', k_match: 'match', k_jobs: 'jobs', k_pnl: 'pnl', k_w8: 'w8' };",
    "var K2NAV = { k_home: 'home', k_in: 'in', k_out: 'out', k_match: 'match', k_jobs: 'jobs', k_pnl: 'pnl', k_w8: 'w8', k_cf: 'cf' /* patch CASHFLOW */ };",
    "k_cf: 'cf' /* patch CASHFLOW */")
rep("  return NAV.map(function(x){ return '<button type=\"button\" class=\"acu-t'",
    "  return NAV.filter(function(x){ try { return x[0] !== 'cf' || !!(W._gcAcctCF && W._gcAcctCF.isAdmin()); } catch (e) { return false; } }).map(function(x){ return '<button type=\"button\" class=\"acu-t'",
    "x[0] !== 'cf' || !!(W._gcAcctCF && W._gcAcctCF.isAdmin())")

if src == orig:
    print('already patched')
else:
    open(path, 'w', encoding='utf-8').write(src)
    print('patched CASHFLOW')
