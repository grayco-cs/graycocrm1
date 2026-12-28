#!/usr/bin/env python3
"""patch MONEYSAME three money screens say the same as the shared rules
  python3 tools/patch_MONEYSAME.py [index.html]

patch MONEYSAME (code check 12/25, money 5, 6, 7; the owner looks at the pictures before it goes live).

  Verify Job Costs: Total costs = the job cost rule (_gcJobCostsSync), the list is made by that same rule, the contract has the
  approved change orders. It counted a sub bill twice, counted denied ones and left out supplier bills.
  Tax Center: billed / collected from the shared year rule (_gcYearMoney), as Overview and P&L; a year picker on the page, and it
  opens on last year from January 1 to April 15.
  Company Financials: the top totals from the same shared rule as Revenue by Year below them (part-paid and overdue invoices in).
Idempotent: a re-run prints "already patched". Every anchor must be there the expected number of times.
"""
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
MARK = '/* patch MONEYSAME'
EDITS = [   # (what, times, old, new)
 ('cost rule lists its rows', 1,
r"""window._gcJobCostsSync = function(pid){
  var tot=0, subSeen={};
""",
r"""window._gcJobCostsSync = function(pid, each){   /* patch MONEYSAME: each(row, amount) = every row that is counted */
  var tot=0, subSeen={};
"""),
 ('cost line', 1,
r"""    if(e.subInvId) subSeen[String(e.subInvId)]=1;
    tot+=amt;
""",
r"""    if(e.subInvId) subSeen[String(e.subInvId)]=1;
    tot+=amt; if(each) each(e, amt);
"""),
 ('bill', 1,
r"""    tot+=n(b.amt||b.amount);
  });
  return r2(tot);
""",
r"""    tot+=n(b.amt||b.amount); if(each) each(b, n(b.amt||b.amount));
  });
  return r2(tot);
"""),
 ('contract', 1,
r"""    var subInvs=invoices.filter(function(iv){return iv&&iv.pid===jobId&&iv.type==='sub';});
    var contract=parseFloat(job.contract||job.contractAmt||0)||0;
""",
r"""    var contract=(window._gcAcctTotal&&window._gcAcctTotal(job))||parseFloat(job.contract||job.contractAmt||0)||0;   /* patch MONEYSAME: with approved change orders */
"""),
 ('expenses list', 1,
r"""    // Gather all costs tied to this job
    var jobExpenses=expenses.filter(function(e){return e&&e.pid===jobId&&e.status!=='denied'&&!e._dupOf&&e.archived!==true;});   /*PMEXP*/
""",
r"""    // Gather all costs tied to this job
"""),
 ('sums', 1,
r"""    var expTotal=jobExpenses.reduce(function(s,e){return s+(parseFloat(e.amt||e.amount)||0);},0);
    var subTotal=subInvs.reduce(function(s,iv){return s+(parseFloat(iv.amt||iv.amount)||0);},0);
    var totalCosts=expTotal+subTotal;

""",
r""""""),
 ('by category', 1,
r"""    var byCat={}; jobExpenses.forEach(function(e){ var k=catOf(e); byCat[k]=(byCat[k]||0)+(parseFloat(e.amt||e.amount)||0); });
""",
r"""    /* patch MONEYSAME: the total and its list from the one job cost rule; a sub or supplier bill and its own cost line are one cost */
    var byCat={}, subTotal=0, supTotal=0, bills={}; invoices.forEach(function(iv){ if(iv&&(iv.type==='sub'||iv.type==='supplier')) bills[iv.id]=iv; });
    var totalCosts=window._gcJobCostsSync(jobId, function(r, a){ var b=r.subInvId?bills[r.subInvId]:(bills[r.id]===r?r:null);
      if(b&&b.type==='supplier') supTotal+=a; else if(b||r.subInvId) subTotal+=a; else { var k=catOf(r); byCat[k]=(byCat[k]||0)+a; } });
"""),
 ('suppliers line', 1,
r"""<span style="color:#cbd5e1;">Subcontractors</span><span style="color:#e2e8f0;font-weight:700;">'+money(subTotal)+'</span></div>';
    html+=""",
r"""<span style="color:#cbd5e1;">Subcontractors</span><span style="color:#e2e8f0;font-weight:700;">'+money(subTotal)+'</span></div>';
    if(supTotal) html+='<div style="display:flex;justify-content:space-between;font-size:13px;padding:5px 0;"><span style="color:#cbd5e1;">Suppliers</span><span style="color:#e2e8f0;font-weight:700;">'+money(supTotal)+'</span></div>';
    html+="""),
 ('expenses var', 1,
r"""    var expenses=(window._crm&&window._crm.expenses)||[];
    var job=projects.find(function(p){return p.id===jobId;});
    if(!job){ alert('Job not found.'); return; }

    // Gather""",
r"""    var job=projects.find(function(p){return p.id===jobId;});
    if(!job){ alert('Job not found.'); return; }

    // Gather"""),
 ('tax year', 1,
r"""function renderTax(){
  var year = new Date().getFullYear();
""",
r"""/* patch MONEYSAME: the year on the Tax page — picked there, else last year from January 1 to April 15 (the year being filed) */
var _taxYear = 0;
function taxYear(){ var d = new Date(); return _taxYear || (d.getMonth() < 3 || (d.getMonth() === 3 && d.getDate() <= 15) ? d.getFullYear() - 1 : d.getFullYear()); }
function renderTax(){
  var year = taxYear(), thisYear = new Date().getFullYear();
  var years = getAvailableYears(); [year, thisYear - 1].forEach(function(y){ if (years.indexOf(y) < 0) years.push(y); }); years.sort(function(a,b){return b-a;});
"""),
 ('tax money', 1,
r"""  var netProfitAccrual = grossRevenue - totalDeductible;
""",
r"""  if (window._gcYearMoney) { grossRevenue = window._gcYearMoney.billed(DATA.invs, year); collectedRevenue = window._gcYearMoney.collected(DATA.invs, year); }   /* patch MONEYSAME: as Overview and P&L */
  var netProfitAccrual = grossRevenue - totalDeductible;
"""),
 ('upload year', 1,
r"""  var _thisYear = year;
  return [
""",
r"""  var _thisYear = thisYear;
  return [
    '<div style="display:flex;align-items:center;gap:8px;margin-bottom:12px;"><label for="gc-da-taxyear" style="font-size:12px;font-weight:700;color:#888;">Show tax year</label><select id="gc-da-taxyear" class="gc-da-input" onchange="gcDarkAcct.taxYear(this.value)">'+years.map(function(y){return '<option value="'+y+'"'+(y===year?' selected':'')+'>'+y+'</option>';}).join('')+'</select></div>',
"""),
 ('pick', 1,
r"""  gotoPage: function(tabKey, page){
    _pages[tabKey] = page;
    this.tab(tabKey);
  },
  reassignInvoiceJob:""",
r"""  gotoPage: function(tabKey, page){
    _pages[tabKey] = page;
    this.tab(tabKey);
  },
  taxYear: function(y){   /* patch MONEYSAME */
    _taxYear = parseInt(y, 10) || 0;
    var body = document.getElementById('gc-da-body');
    if(body){ body.innerHTML = renderTax(); try{ window.gcTaxDocs.refresh(); }catch(e){} }
  },
  reassignInvoiceJob:"""),
 ('financials', 1,
r"""    if (window._gcYearMoney) revByYear = window._gcYearMoney.collectedByYear(invoices);   /* patch YEARMONEY */
""",
r"""    if (window._gcYearMoney) revByYear = window._gcYearMoney.collectedByYear(invoices);   /* patch YEARMONEY */
    if (window._gcYearMoney) {   /* patch MONEYSAME: billed and collected by the same rule as the years below */
      totalBilled=0; totalCollected=0;
      window._gcYearMoney.clientInvoices(invoices).forEach(function(iv){ totalBilled+=window._gcYearMoney.num(iv.amt!=null?iv.amt:iv.amount); });
      Object.keys(revByYear).forEach(function(y){ totalCollected+=revByYear[y]; });
    }
"""),
]
src = open(path, encoding='utf-8', newline='').read()
if MARK in src:
    print('already patched'); sys.exit(0)
for name, want, old, new in EDITS:
    n = src.count(old)
    if n != want: sys.exit('MONEYSAME: "%s" found %d times, expected %d — nothing written' % (name, n, want))
for name, want, old, new in EDITS: src = src.replace(old, new)
open(path, 'w', encoding='utf-8', newline='').write(src)
print('patched: MONEYSAME')
