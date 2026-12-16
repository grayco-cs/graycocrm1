#!/usr/bin/env python3
"""patch BUDGETS — Accounting → 💰 Budgets (owner 12/16): yearly overhead budgets (% of collected revenue, % of gross profit or a fixed $),
actual spend from Accounting's own cost rows through an editable mapping (Marketing split: manager / ads / services / other), green / amber /
red, quarterly reviews kept as dated versions, "Copy last year", fixed lines filled from last year's fixed costs, the yearly budget meeting
(Jan 15, or the Friday before; 8 AM admins; 2027 only: the marketing manager at 10 AM) on the personal schedules, and the printable
📄 Budget plan. Admins only (gc_staff role admin); stored in gc_admin_kv "gc_budgets" (docs/admin-data.sql: admins only).

  python3 tools/patch_BUDGETS.py [index.html]

What it does to index.html (every step asserted once; a second run prints "already patched"):
  1. patch K (Accounting): a 💰 Budgets tab after 📈 Cash Forecast, drawn only for admins (window._gcBudgets.canSee); on that tab the body
     is handed to window._gcBudgets.mount(); patch K hands over setTab (window._gcAcctSetTab), its own P&L (window._gcAcctPnL — read only)
     and a CSV for the tab.
  2. patch ACCTUI (the desktop Accounting bar): 💰 Budgets after 📈 Cash forecast, same gate.
  3. patch ROLEAPPS (the admin's Home buttons): 💰 Budgets (admins only).
  4. patch ADM: the office's cut list leaves out the ⚙ Admin → 💰 Budgets card.
  5. appends tools/budgets_block.js (word for word) as <script id="gc-patch-budgets">.
Nothing here writes data by itself; no timers that reach the cloud."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__))
P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(here), 'index.html')
src = open(P, encoding='utf-8').read()
MARK = '__GC_PATCH_BUDGETS__'
if MARK in src:
    print('already patched'); sys.exit(0)
JS = open(os.path.join(here, 'budgets_block.js'), encoding='utf-8').read()
assert JS.startswith('/*' + MARK)
assert '</script' not in JS.lower()

def rep(o, n, tag):
    global src
    assert src.count(o) == 1, ('BUDGETS anchor', tag, src.count(o))
    src = src.replace(o, n)

GATE = "(x[0]!=='k_bud' || !!(window._gcBudgets && window._gcBudgets.canSee()))"
# 1. patch K
rep("['k_cf','📈 Cash Forecast'] /* patch CASHFLOW */,\n",
    "['k_cf','📈 Cash Forecast'] /* patch CASHFLOW */,['k_bud','💰 Budgets'] /* patch BUDGETS */,\n", 'K tabs')
rep("el.innerHTML=TABS.filter(function(x){ return x[0]!=='k_cf' || isAdmin(); }).map(",
    "el.innerHTML=TABS.filter(function(x){ return (x[0]!=='k_cf' || isAdmin()) && " + GATE + "; }).map(", 'K drawTabs')
rep("  var h = t==='k_in'?drawIn(m)",
    "  if(t==='k_bud'){ if(window._gcBudgets && window._gcBudgets.canSee()) window._gcBudgets.mount(body); else body.innerHTML='<div class=\"gck-empty\">Budgets are for the owners.</div>'; V.lastMs=performance.now()-t0; return; }   /* patch BUDGETS */\n"
    "  var h = t==='k_in'?drawIn(m)", 'K render')
rep("CSV.k_cf = function(){ try { return (window._gcCashflow && window._gcCashflow.csv()) || []; } catch (e) { return []; } };\n",
    "CSV.k_cf = function(){ try { return (window._gcCashflow && window._gcCashflow.csv()) || []; } catch (e) { return []; } };\n"
    "/* patch BUDGETS: 💰 Budgets opens its tab and reads patch K's own P&L (read only) */\n"
    "window._gcAcctSetTab = setTab;\n"
    "window._gcAcctPnL = function(R, opt){ RULES.bind(); return computePnL(R, opt||{}); };\n"
    "CSV.k_bud = function(){ try { return (window._gcBudgets && window._gcBudgets.canSee() && window._gcBudgets.csv()) || [['Budgets are for the owners.']]; } catch (e) { return []; } };\n", 'K api')
# 2. patch ACCTUI
rep("['cf', '📈 Cash forecast', 'k_cf'] /* patch CASHFLOW */, ['tools', '🧰 Tools', '']];",
    "['cf', '📈 Cash forecast', 'k_cf'] /* patch CASHFLOW */, ['bud', '💰 Budgets', 'k_bud'] /* patch BUDGETS */, ['tools', '🧰 Tools', '']];", 'ACCTUI nav')
rep("k_w8: 'w8', k_cf: 'cf' /* patch CASHFLOW */ };",
    "k_w8: 'w8', k_cf: 'cf' /* patch CASHFLOW */, k_bud: 'bud' /* patch BUDGETS */ };", 'ACCTUI k2nav')
rep("return x[0] !== 'cf' || !!(W._gcAcctCF && W._gcAcctCF.isAdmin()); } catch (e) { return false; } }).map(",
    "return (x[0] !== 'cf' || !!(W._gcAcctCF && W._gcAcctCF.isAdmin())) && (x[0] !== 'bud' || !!(W._gcBudgets && W._gcBudgets.canSee())); } catch (e) { return false; } }).map(", 'ACCTUI gate')
# 3. patch ROLEAPPS: the admin's Home buttons
rep("  admin:  ['appr', 'leads', 'money', 'viewas', 'systems', 'addjob'],",
    "  admin:  ['appr', 'leads', 'money', 'budgets' /* patch BUDGETS */, 'viewas', 'systems', 'addjob'],", 'RA home')
rep("  viewas:    { ic: '👁', l: 'View as…', show: realAdmin, run: function(){ if (W._gcVASOpen) W._gcVASOpen(); } },",
    "  viewas:    { ic: '👁', l: 'View as…', show: realAdmin, run: function(){ if (W._gcVASOpen) W._gcVASOpen(); } },\n"
    "  budgets:   { ic: '💰', l: 'Budgets', show: function(){ return !!(W._gcBudgets && W._gcBudgets.canSee()); }, run: function(){ W._gcBudgets.open(); } },   /* patch BUDGETS: admins only (role) */", 'RA button')
# 4. patch ADM: not for the office
rep("var OFFICE_CUT_SECS = { security: 1, notifyroute: 1, payopts: 1, stafftexts: 1 };",
    "var OFFICE_CUT_SECS = { security: 1, notifyroute: 1, payopts: 1, stafftexts: 1, budgets: 1 /* patch BUDGETS */ };", 'ADM office cut')
# 5. the block
src = src.rstrip('\n') + '\n<script id="gc-patch-budgets">' + JS + '</script><!-- /BUDGETS -->\n'
open(P, 'w', encoding='utf-8').write(src)
print('patched BUDGETS')
