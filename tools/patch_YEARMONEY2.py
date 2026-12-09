#!/usr/bin/env python3
"""patch YEARMONEY2 (owner 12/9, after YEARROLL): the per-job profit screens follow the same year rules (window._gcYearMoney).
  1. Accounting → Job profit: a Collected column (payments by payment date, in the chosen range). Profit = collected − costs,
     margin = profit ÷ collected. Billed (invoice date) stays as its own column.
  2. The job's 📊 Job P&L line (Expenses tab): a year picker. "All time" (the default) is the old line; a year shows
     Contracted (signed that year + change orders approved that year) · Billed · Collected · Job costs of that year and
     Profit = collected − job costs.
  3. 📊 P&L by job (💎 menu → P&L (auto)): a year picker. "All time" (the default) is the old table; a year shows each job's
     Contracted / Billed / Collected / Job costs of that year and Profit = collected − job costs.

  python3 tools/patch_YEARMONEY2.py [index.html]

Every anchor must occur exactly once; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '/* patch YEARMONEY2 */'
if MARK in src:
    print('already patched')
    sys.exit(0)
assert 'W._gcYearMoney = W._gcDashMoney = {' in src, 'patch CONTOTAL (the shared year rules) must be applied first'


def rep(old, new):
    global src
    n = src.count(old)
    assert n == 1, (n, old[:140])
    src = src.replace(old, new)


# 1. Accounting → Job profit: Collected, profit on cash
rep("  var map={}; pnl.jobs.forEach(function(j){ map[j.pid]=j; });\n  var LIVE={active:1,approved:1,completed:1,complete:1,on_hold:1};",
    "  var map={}; pnl.jobs.forEach(function(j){ map[j.pid]=j; });\n"
    "  var _cash={}; try{ computePnL(R, {pm:opt.pm, basis:'cash'}).jobs.forEach(function(j){ _cash[j.pid]=j; if(!map[j.pid]) map[j.pid]={pid:j.pid, name:j.name, po:j.po, pm:j.pm, rev:0, cost:j.cost, profit:r2(-j.cost), revRows:[], costRows:j.costRows}; }); }catch(e){}   " + MARK + "\n"
    "  var LIVE={active:1,approved:1,completed:1,complete:1,on_hold:1};")
rep("    var margin = j.rev>0 ? (j.profit/j.rev*100) : (j.cost>0 ? -Infinity : NaN);\n    var contract=contractWithCOs(p), billedAll=r2(allBilled[k]||0);",
    "    var _cj=_cash[k], collected=r2(_cj?_cj.rev:0), cprofit=r2(collected-j.cost);   /* profit = collected − costs (cash basis) */\n"
    "    var margin = collected>0 ? (cprofit/collected*100) : (j.cost>0 ? -Infinity : NaN);\n"
    "    var contract=contractWithCOs(p), billedAll=r2(allBilled[k]||0);")
rep("    if(j.rev>0 && margin<goal) flags.push('below goal');",
    "    if(collected>0 && margin<goal) flags.push('below goal');")
rep("      billed:j.rev, costs:j.cost, profit:j.profit, margin:margin, contract:contract, billedAll:billedAll,",
    "      billed:j.rev, collected:collected, colRows:_cj?_cj.revRows:[], costs:j.cost, profit:cprofit, margin:margin, contract:contract, billedAll:billedAll,")
rep("  var t={billed:0,costs:0,profit:0,problems:0};\n  rows.forEach(function(r){ t.billed+=r.billed; t.costs+=r.costs;",
    "  var t={billed:0,collected:0,costs:0,profit:0,problems:0};\n  rows.forEach(function(r){ t.billed+=r.billed; t.collected+=r.collected; t.costs+=r.costs;")
rep("  t.billed=r2(t.billed); t.costs=r2(t.costs); t.profit=r2(t.profit);\n  return { rows:rows, totals:t, pnl:pnl };",
    "  t.billed=r2(t.billed); t.collected=r2(t.collected); t.costs=r2(t.costs); t.profit=r2(t.profit);\n  return { rows:rows, totals:t, pnl:pnl };")
rep("      {h:'Costs', n:1, v:function(r){ return r.costs; }, f:function(r){ return mcell(r.costs, 'jcost:'+r.pid); }},",
    "      {h:'Collected', n:1, v:function(r){ return r.collected; }, f:function(r){ return mcell(r.collected, 'jcol:'+r.pid); }},\n"
    "      {h:'Costs', n:1, v:function(r){ return r.costs; }, f:function(r){ return mcell(r.costs, 'jcost:'+r.pid); }},")
rep("money(sum(rows.map(function(r){ return {amount:r.billed}; }))), money(sum(rows.map(function(r){ return {amount:r.costs}; }))), '<span id=\"gck-jobs-profit\">'",
    "money(sum(rows.map(function(r){ return {amount:r.billed}; }))), '<span id=\"gck-jobs-collected\">'+money(sum(rows.map(function(r){ return {amount:r.collected}; })))+'</span>', money(sum(rows.map(function(r){ return {amount:r.costs}; }))), '<span id=\"gck-jobs-profit\">'")
rep("<div class=\"gck-note\">Billed = client invoices (revenue = billed). Costs = every cost on the job, each counted once (a sub bill is one cost; client payments are never costs; refunds lower costs). Margin = profit ÷ billed.",
    "<div class=\"gck-note\">Billed = client invoices, by invoice date. Collected = payments received, by payment date. Costs = every cost on the job, each counted once (a sub bill is one cost; client payments are never costs; refunds lower costs). Profit = collected − costs (cash basis); margin = profit ÷ collected.")
rep("[['Job','PO','Type','Kind','PM','Status','Billed','Costs','Profit',",
    "[['Job','PO','Type','Kind','PM','Status','Billed','Collected','Costs','Profit',")
rep("return [r.name,r.po,r.type,r.kind,r.pm,r.status,r.billed,r.costs,r.profit,",
    "return [r.name,r.po,r.type,r.kind,r.pm,r.status,r.billed,r.collected,r.costs,r.profit,")
rep("    case 'jrev': case 'jcost': case 'jrevp': case 'jcostp': {",
    "    case 'jcol': { var jc=m.jobs.rows.filter(function(x){ return x.pid===v; })[0]; if(!jc) return; return drill('Collected · '+(jc.name||''), (jc.colRows||[]).map(revDrill)); }   " + MARK + "\n"
    "    case 'jrev': case 'jcost': case 'jrevp': case 'jcostp': {")

# 2. The job's 📊 Job P&L line: a year picker
rep("function jobPL(pid){\n  var j = jobById(pid); if (!j) return null;",
    "function jobPL(pid, yr){\n  var j = jobById(pid); if (!j) return null;\n  if (yr && W._gcYearMoney) return jobPLYear(j, parseInt(yr, 10));   " + MARK)
rep("function plHtml(pid){\n  var p = jobPL(pid); if (!p) return '';",
    "function plHtmlAll(pid){\n  var p = jobPL(pid); if (!p) return '';")
rep("/* ── 📋 jobs with no expenses yet (active, or finished in the last 12 months) ── */",
    r"""/* patch YEARMONEY2 — the year view: the shared year rules (window._gcYearMoney) for one job */
var PLY = ''; try { PLY = sessionStorage.getItem('gc_jobpl_year') || ''; } catch (e) {}
function jobPLYear(j, y){
  var YM = W._gcYearMoney, J = [j], cos = 0, byCat = {};
  YM.contractedRows(J, y).forEach(function(r){ if (r.kind === 'change order') cos += +r.amount || 0; });
  YM.costRows(y, J).forEach(function(r){ var e = r.e || {}, c = s(e.category || e.cat) || 'Other'; byCat[c] = Math.round(((byCat[c] || 0) + (+r.amount || 0)) * 100) / 100; });
  var paid = YM.collected(null, y, J), spent = YM.costs(y, J), profit = Math.round((paid - spent) * 100) / 100;
  return { year: y, contract: YM.contracted(J, y), cos: Math.round(cos * 100) / 100, spent: spent, byCat: byCat, invoiced: YM.billed(null, y, J), paid: paid,
           profit: profit, margin: paid ? Math.round(profit / paid * 1000) / 10 : 0 };
}
function plYears(){ var now = new Date().getFullYear(), out = []; for (var y = now + 1; y >= now - 4; y--) out.push(y); if (PLY && out.indexOf(+PLY) < 0) out.push(+PLY); return out; }
function plPicker(){
  return '<select data-gcx-plyear aria-label="Year" style="margin-left:6px;font-size:12px;padding:1px 4px;border:1px solid #cbd5e1;border-radius:6px;background:#fff">' +
    '<option value=""' + (PLY ? '' : ' selected') + '>All time</option>' + plYears().map(function(y){ return '<option value="' + y + '"' + (String(y) === String(PLY) ? ' selected' : '') + '>' + y + '</option>'; }).join('') + '</select>';
}
function plHtmlYear(pid){
  var p = jobPL(pid, PLY); if (!p) return '';
  var cats = Object.keys(p.byCat).sort(function(a, b){ return p.byCat[b] - p.byCat[a]; }), y = p.year;
  return '<div data-gcx-plview="' + y + '" style="margin-top:8px;padding:8px 10px;background:#fff;border:1px solid #e2e8f0;border-radius:8px;font-size:12.5px"><b>📊 Job P&L</b> · Contracted ' + y + ' ' + money(p.contract) + (p.cos ? ' (incl. COs ' + money(p.cos) + ')' : '') +
    ' · Billed ' + money(p.invoiced) + ' · Collected ' + money(p.paid) + ' · Job costs ' + money(p.spent) +
    ' · <b style="color:' + (p.profit >= 0 ? '#16a34a' : '#dc2626') + '">Profit ' + money(p.profit) + (p.paid ? ' (' + p.margin + '%)' : '') + '</b>' +
    '<div class="gcx-m" style="margin-top:3px">' + y + ' only: contract by the signed date (+ change orders by approval date) · billed by invoice date · collected by payment date · costs by receipt date. Profit = collected − job costs.</div>' +
    (cats.length ? '<div class="gcx-m" style="margin-top:3px">' + cats.map(function(c){ return esc(c) + ' ' + money(p.byCat[c]); }).join(' · ') + '</div>' : '') + '</div>';
}
function plHtml(pid){
  var h = (PLY && W._gcYearMoney) ? plHtmlYear(pid) : plHtmlAll(pid);
  return W._gcYearMoney ? h.replace('<b>📊 Job P&L</b>', '<b>📊 Job P&L</b>' + plPicker()) : h;
}
D.addEventListener('change', function(ev){
  var t = ev.target; if (!t || !t.hasAttribute || !t.hasAttribute('data-gcx-plyear')) return;
  PLY = t.value || ''; try { sessionStorage.setItem('gc_jobpl_year', PLY); } catch (e) {}
  later(tick, 0);
}, true);

/* ── 📋 jobs with no expenses yet (active, or finished in the last 12 months) ── */""")

# 3. 📊 P&L by job: a year picker (a wrapper after the screen's own code)
JS = r"""<script id="gc-patch-yearmoney2">
/* patch YEARMONEY2 — 📊 P&L by job: "All time" (the old table) or one year by the shared year rules (window._gcYearMoney) */
(function(){
'use strict';
var W = window, D = document;
if (W.__GC_YEARMONEY2__) return; W.__GC_YEARMONEY2__ = true;
var orig = W._gcOpenPnL; if (typeof orig !== 'function') return;
var Y = '';
function n(v){ var x = parseFloat(v); return isNaN(x) ? 0 : x; }
function money(v){ v = n(v); return (v < 0 ? '-$' : '$') + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function years(){ var now = new Date().getFullYear(), out = []; for (var y = now + 1; y >= now - 4; y--) out.push(y); if (Y && out.indexOf(+Y) < 0) out.push(+Y); return out; }
function picker(){
  return '<select id="_pnlYear" aria-label="Year" style="margin-left:10px;font-size:13px;padding:3px 6px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;color:#0f172a">' +
    '<option value=""' + (Y ? '' : ' selected') + '>All time</option>' + years().map(function(y){ return '<option value="' + y + '"' + (String(y) === String(Y) ? ' selected' : '') + '>' + y + '</option>'; }).join('') + '</select>';
}
function wire(){ var s = D.getElementById('_pnlYear'); if (s) s.onchange = function(){ open(s.value || ''); }; }
function scoped(){
  var all = (W._crm && W._crm.projects) || [];
  var mine = (W._gcCanSeeMoney && !W._gcCanSeeMoney() && W._gcMyProjects) ? W._gcMyProjects() : all;
  var real = W._gcRealJobs ? W._gcRealJobs(mine) : mine.filter(function(p){ return W._gcJobCounts ? W._gcJobCounts(p) : true; });
  return { jobs: real, scoped: !!(W._gcCanSeeMoney && !W._gcCanSeeMoney()) };
}
function yearData(y){
  var YM = W._gcYearMoney, S = scoped(), rows = [], t = { contract: 0, billed: 0, collected: 0, costs: 0, profit: 0 };
  S.jobs.forEach(function(p){
    if (!p || !p.id) return;
    var J = [p], r = { pid: p.id, name: p.name || p.address || p.id, pm: p.pm || '', contract: YM.contracted(J, y), billed: YM.billed(null, y, J), collected: YM.collected(null, y, J), costs: YM.costs(y, J) };
    if (!(r.contract || r.billed || r.collected || r.costs)) return;
    r.profit = Math.round((r.collected - r.costs) * 100) / 100; r.margin = r.collected > 0 ? r.profit / r.collected * 100 : null;
    rows.push(r); ['contract', 'billed', 'collected', 'costs', 'profit'].forEach(function(k){ t[k] += r[k]; });
  });
  Object.keys(t).forEach(function(k){ t[k] = Math.round(t[k] * 100) / 100; });
  rows.sort(function(a, b){ return b.profit - a.profit; });
  return { year: y, jobs: rows, totals: t, scoped: S.scoped };
}
function renderYear(y){
  var d = yearData(y), t = d.totals;
  var old = D.getElementById('_pnlOv'); if (old) old.remove();
  var ov = D.createElement('div'); ov.id = '_pnlOv'; ov.setAttribute('data-pnl-year', String(y));
  ov.style.cssText = 'position:fixed;inset:0;z-index:2147483520;background:rgba(15,23,42,.55);display:flex;align-items:flex-start;justify-content:center;padding:18px 12px;overflow:auto;font-family:Arial,sans-serif';
  var th = 'padding:7px 10px;text-align:right;font-size:10px;font-weight:800;color:#64748b;text-transform:uppercase;border-bottom:1px solid #e2e8f0;white-space:nowrap';
  var td = 'padding:8px 10px;text-align:right;font-size:12.5px;border-bottom:1px solid #f1f5f9;white-space:nowrap;font-variant-numeric:tabular-nums';
  function row(r){
    var neg = r.profit < 0;
    return '<tr data-pnl-pid="' + esc(r.pid) + '"><td style="' + td + ';text-align:left;font-weight:700">' + esc(r.name) + '<div style="font-size:10.5px;color:#64748b;font-weight:400">' + esc(r.pm) + '</div></td>' +
      '<td style="' + td + '">' + money(r.contract) + '</td><td style="' + td + '">' + money(r.billed) + '</td><td style="' + td + '">' + money(r.collected) + '</td>' +
      '<td style="' + td + '">' + money(r.costs) + '</td><td style="' + td + ';font-weight:800;color:' + (neg ? '#b91c1c' : '#166534') + '">' + money(r.profit) + '</td>' +
      '<td style="' + td + '">' + (r.margin == null ? '—' : r.margin.toFixed(1) + '%') + '</td></tr>';
  }
  ov.innerHTML = '<div style="background:#fff;color:#0f172a;border-radius:12px;width:min(1080px,99vw);box-shadow:0 24px 70px rgba(0,0,0,.35);overflow:hidden">' +
    '<div style="padding:16px 20px;border-bottom:1px solid #e2e8f0"><div style="font-size:19px;font-weight:800">Profit &amp; loss by job' + picker() + '</div>' +
    '<div style="font-size:12.5px;color:#475569;margin-top:3px">' + d.jobs.length + ' job' + (d.jobs.length === 1 ? '' : 's') + (d.scoped ? ' (yours)' : '') + ' · ' + y +
    ' · collected <b>' + money(t.collected) + '</b> · job costs ' + money(t.costs) + ' · profit <b id="_pnlYearProfit">' + money(t.profit) + '</b></div></div>' +
    '<div style="max-height:76vh;overflow:auto"><table style="width:100%;border-collapse:collapse"><thead><tr>' +
    '<th style="' + th + ';text-align:left">Job</th><th style="' + th + '">Contracted ' + y + '</th><th style="' + th + '">Billed</th><th style="' + th + '">Collected</th><th style="' + th + '">Job costs</th><th style="' + th + '">Profit</th><th style="' + th + '">Margin</th></tr></thead><tbody>' +
    (d.jobs.length ? d.jobs.map(row).join('') : '<tr><td colspan="7" style="padding:16px;color:#64748b">Nothing signed, billed, collected or spent on a job in ' + y + '.</td></tr>') + '</tbody>' +
    (d.jobs.length ? '<tfoot><tr style="background:#f8fafc" data-pnl-total="1"><td style="' + td + ';text-align:left;font-weight:800">Total</td><td style="' + td + '">' + money(t.contract) + '</td><td style="' + td + '">' + money(t.billed) + '</td><td style="' + td + '">' + money(t.collected) + '</td><td style="' + td + '">' + money(t.costs) + '</td><td style="' + td + ';font-weight:800;color:' + (t.profit < 0 ? '#b91c1c' : '#166534') + '">' + money(t.profit) + '</td><td style="' + td + '"></td></tr></tfoot>' : '') +
    '</table></div><div style="padding:12px 20px;border-top:1px solid #e2e8f0;display:flex;gap:9px;align-items:center;flex-wrap:wrap">' +
    '<span style="font-size:12px;color:#64748b">' + y + ' only: contracted by the signed date (+ change orders by approval date) · billed by invoice date · collected by payment date · job costs by receipt date. Profit = collected − job costs. MS tax and commission show under All time.</span>' +
    '<button id="_pnlClose" style="margin-left:auto;background:#2563eb;color:#fff;border:none;border-radius:7px;padding:10px 17px;font-weight:800;cursor:pointer">Close</button></div></div>';
  D.body.appendChild(ov);
  D.getElementById('_pnlClose').onclick = function(){ ov.remove(); };
  wire();
  return d;
}
async function open(y){
  if (arguments.length && y !== undefined) Y = y == null ? '' : String(y);
  if (Y && W._gcYearMoney) return renderYear(parseInt(Y, 10));
  var r = await orig.apply(this, []);
  try {
    var ov = D.getElementById('_pnlOv'), h = ov && ov.firstElementChild && ov.firstElementChild.firstElementChild && ov.firstElementChild.firstElementChild.firstElementChild;
    if (h && W._gcYearMoney && !D.getElementById('_pnlYear')) { h.insertAdjacentHTML('beforeend', picker()); wire(); }
  } catch (e) {}
  return r;
}
W._gcOpenPnL = open;
W._gcPnLYear = function(y){ return W._gcYearMoney ? yearData(parseInt(y, 10)) : null; };
})();
</script>
"""
rep('<script id="gc-patch-contractamt">', JS + '<script id="gc-patch-contractamt">')

open(path, 'w', encoding='utf-8').write(src)
print('patched', path)
