#!/usr/bin/env python3
"""patch YEARMONEY (owner 12/9: "just make it consistent"): every screen that shows Contracted / Billed / Collected / Job costs /
Backlog for a year takes them from ONE helper, window._gcYearMoney (patch CONTOTAL):
  Contracted = signed in the year (+ approved change orders by approval date) · Billed = invoice date · Collected = payment date ·
  Job costs = receipt date · Backlog = signed open work not billed by the year end. Which jobs count: window._gcCountsAsContract
  when the page has it. Invoices / receipts / costs are counted by Accounting's rules (window._gcAcctRules).
Screens switched here:
  1. Accounting's counting rules: an invoice's date is its INVOICE date (was the received date first).
  2. Accounting Home / P&L: cash basis by default (the owner's yearly finances are cash basis); Accrual stays one tap away.
  3. Accounting · Classic overview: Contracts signed / Billed / Collected / Job costs of this year (were: contracts by the job's
     last-paid / end date year; billed, collected and costs of all time).
  4. Dark accounting overview + its P&L tab: contract by the job's start year → signed in the period; billed / collected / job
     costs from the helper; the month-by-month "Payments collected" by payment date (was invoice date).
  5. Company Financials: revenue by year = payments received in that year (was paidDate / sent date / invoice date of paid invoices).
The older totals stay in the page as the fallback (and so do the lines patch PROJCLEAN looks for).

  python3 tools/patch_YEARMONEY.py [index.html]

Every anchor must occur exactly once; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '/* patch YEARMONEY */'
if MARK in src:
    print('already patched')
    sys.exit(0)
assert 'W._gcYearMoney = W._gcDashMoney = {' in src, 'patch CONTOTAL (the shared year rules) must be applied first'


def rep(old, new):
    global src
    n = src.count(old)
    assert n == 1, (n, old[:140])
    src = src.replace(old, new)


# 1. Accounting's rules: the invoice date first
rep("invDate: function(iv){ return String(iv.recvDate||iv.date||'').slice(0,10); },",
    "invDate: function(iv){ return String(iv.date||iv.recvDate||'').slice(0,10); },   " + MARK + "   /* the invoice date (Billed by invoice date) */")

# 2. Accounting Home / P&L: cash basis by default
rep("var V = { root:null, props:{}, sig:'', pending:false, sort:{}, filter:{jobs:'all'}, basis:'accrual',",
    "var V = { root:null, props:{}, sig:'', pending:false, sort:{}, filter:{jobs:'all'}, basis:'cash' " + MARK + ",")

# 3. Classic overview: this year's numbers from the helper
rep('var _cos=hr.filter(function(x){return!/^(declined|denied|rejected|void)$/i.test(String(x.status||""))}).reduce(function(a,x){return a+(parseFloat(x.amt)||0)},0);',
    'if(window._gcYearMoney){var _YM=window._gcYearMoney;_tc=_YM.contracted(Wt,_year);_billed=_YM.billed(Ba,_year);_paid=_YM.collected(Ba,_year);_exp=_YM.costs(_year);}' + MARK + '\n'
    'var _cos=hr.filter(function(x){return!/^(declined|denied|rejected|void)$/i.test(String(x.status||""))}).reduce(function(a,x){return a+(parseFloat(x.amt)||0)},0);')
rep('{l:"Total Contract",v:ue(_tc),c:"#d4a017"},\n{l:"Client Billed",v:ue(_billed),c:"#2563eb"},\n{l:"Collected",v:ue(_paid),c:"#22c55e"},',
    '{l:window._gcYearMoney?"Contracts signed "+_year:"Total Contract",v:ue(_tc),c:"#d4a017"},\n{l:window._gcYearMoney?"Billed "+_year:"Client Billed",v:ue(_billed),c:"#2563eb"},\n{l:window._gcYearMoney?"Collected "+_year:"Collected",v:ue(_paid),c:"#22c55e"},')
rep('{l:"Total Job Costs",v:ue(_exp),c:"#ef4444"}',
    '{l:window._gcYearMoney?"Job costs "+_year:"Total Job Costs",v:ue(_exp),c:"#ef4444"}')

# 4a. Dark accounting overview
rep("  var subOwed = DATA.invs.filter(function(i){return i.type==='sub'",
    "  if (window._gcYearMoney) { var _YM = window._gcYearMoney, _mo = _selMonth === '' ? null : parseInt(_selMonth, 10) + 1;   " + MARK + "\n"
    "    tc = _YM.contracted(DATA.projects, _selYear, _mo); billed = _YM.billed(DATA.invs, _selYear, null, _mo); paid = _YM.collected(DATA.invs, _selYear, null, _mo); }\n"
    "  var subOwed = DATA.invs.filter(function(i){return i.type==='sub'")
rep("      var mPaid = DATA.invs.filter(function(i){",
    "      var mPaid = window._gcYearMoney ? window._gcYearMoney.collected(DATA.invs, _selYear, null, m + 1) : DATA.invs.filter(function(i){")
# 4b. Dark accounting P&L tab
rep("  var grossMargin = totalContract>0 ? Math.round((totalContract-totalExp)/totalContract*100) : 0;",
    "  if (window._gcYearMoney) { var _YP = window._gcYearMoney, _mp = _selMonth === '' ? null : parseInt(_selMonth, 10) + 1;   " + MARK + "\n"
    "    totalContract = _YP.contracted(DATA.projects, _selYear, _mp); totalBilled = _YP.billed(DATA.invs, _selYear, null, _mp); collectedThisYear = _YP.collected(DATA.invs, _selYear, null, _mp); totalExp = _YP.costs(_selYear, null, _mp); }\n"
    "  var grossMargin = totalContract>0 ? Math.round((totalContract-totalExp)/totalContract*100) : 0;")
rep("'<div class=\"gc-da-stat\"><div class=\"gc-da-statl\">Expenses ('+_selYear+')</div>",
    "'<div class=\"gc-da-stat\"><div class=\"gc-da-statl\">'+(window._gcYearMoney?'Job costs':'Expenses')+' ('+_selYear+')</div>")

# 5. Company Financials: revenue by the year the money came in
rep("    // profit by year = revenue - expenses (rough)",
    "    if (window._gcYearMoney) revByYear = window._gcYearMoney.collectedByYear(invoices);   " + MARK + "\n    // profit by year = revenue - expenses (rough)")

open(path, 'w', encoding='utf-8').write(src)
print('patched', path)
