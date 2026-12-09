#!/usr/bin/env python3
"""patch CONTOTAL (owner 12/9: the Dashboard's CONTRACTED tile did not go up after ~$500k of new jobs were added).

Cause: the tile summed the contracts of jobs whose "year" was the picked year, and a job's year was the year of its last paid
invoice, else its END date, else its start. A job running over New Year (planned end in January) was a next-year job, so four
new signed jobs (planned to finish in January) were left out of this year entirely.

Owner rule for the Dashboard money tiles (12/9): CASH BASIS, money counted in the year it happened, not by the job's year.
  * Collected (cash in)   = the headline income: payments RECEIVED in the picked year (each payment's date; a paid invoice with
                            no payment rows: its paid date, else its invoice date), every job in view.
  * Billed (invoices sent) = client invoices by INVOICE date (date, else the received date) — secondary.   (was received date first)
  * Job costs             = expenses by the receipt date (already so: window._gcStableSpent).
  * Gross profit / margin = Collected - Job costs.   (was Billed - Job costs)
  * Contracted            = contracts SIGNED in the picked year (the signed date; a job with no signed date: sold date, start
                            date, the day it became active, the day it was entered) + approved change orders by approval date.
  * Backlog (unbilled)    = a new tile: at the end of the picked year (today for this year), the contract + approved change
                            orders of open jobs signed by then, less what was invoiced on them by then.
  A job running over two years shows in each year with only that year's payments / costs / invoices; it stays one job.
  Which jobs count for Contracted / Backlog: window._gcCountsAsContract when the page has it, else the statuses the tile always
  counted (active / approved / on hold / completed, any capital letters). QuickBooks customer rows (QB_ ids) are not jobs.

  python3 tools/patch_CONTOTAL.py [index.html]

Every anchor must occur exactly once; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '/* patch CONTOTAL */'
if MARK in src:
    print('already patched')
    sys.exit(0)


def rep(old, new):
    global src
    n = src.count(old)
    assert n == 1, (n, old[:140])
    src = src.replace(old, new)


CORE = r"""<script id="gc-patch-contotal">
/* patch CONTOTAL (owner 12/9): the Dashboard counts money in the year it happened, not by the job's year.
   Contracted = contracts signed in the year (+ approved change orders by approval date); Backlog = unbilled contract remaining
   on open jobs at the end of the year. Pure functions of the lists handed in; nothing stored changes. */
(function(){
var W = window;
function low(v){ return String(v == null ? '' : v).toLowerCase().trim(); }
function num(v){ if (typeof v === 'number') return isFinite(v) ? v : 0; var x = parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return isFinite(x) ? x : 0; }
function day(v){
  if (v == null || v === '') return '';
  if (typeof v === 'number' || /^\d{12,13}$/.test(String(v))) { var d = new Date(Number(v)); return isFinite(d.getTime()) ? d.toISOString().slice(0, 10) : ''; }
  var s = String(v); return /^\d{4}-\d\d-\d\d/.test(s) ? s.slice(0, 10) : '';
}
function arr(v){ return Array.isArray(v) ? v : []; }
var LIVE = /^(active|approved|on[ _-]?hold|completed?)$/;
var BILLED_OUT = /^(draft|void|denied|cancell?ed|rejected)$/;
function isQBRow(p){ return /^QB_/.test(String(p && p.id || '')); }
function counts(p){
  if (!p || typeof p !== 'object' || p.deleted === true || isQBRow(p)) return false;
  if (typeof W._gcCountsAsContract === 'function') { try { return !!W._gcCountsAsContract(p); } catch (e) {} }
  return LIVE.test(low(p.status));
}
function value(p){ return num(p.contract != null && p.contract !== '' ? p.contract : p.contractAmount); }
function firstActive(p){
  var best = '';
  [p.statusLog, p.statusHistory].forEach(function(L){ arr(L).forEach(function(x){
    if (!x || !/^(active|approved)$/.test(low(x.to))) return; var d = day(x.at); if (d && (!best || d < best)) best = d; }); });
  return best;
}
/* the day the contract was signed, and where that came from */
function signedOn(p){
  var o = function(x, k){ return x && typeof x === 'object' ? x[k] : null; };
  var c = [[o(p.contractSigned, 'at'), 'signed'], [p.contractSignedAt, 'signed'], [o(p.estSigned, 'at'), 'signed'],
           [o(p.contractFrom, 'signedAt'), 'signed'], [p.soldAt, 'sold'], [p.startDate, 'start'], [firstActive(p), 'activated'],
           [p.createdAt, 'entered'], [p.created, 'entered']];
  for (var i = 0; i < c.length; i++) { var d = day(c[i][0]); if (d) return { date: d, from: c[i][1] }; }
  return { date: '', from: '' };
}
function finishedBy(p, end){
  if (!/^(completed?|closed|done|finished)$/.test(low(p.status))) return false;
  var d = day(p.completionDate) || day(p.completedAt);
  return !d || d <= end;
}
function crm(){ return W._crm || {}; }
function changeOrders(){ var a = arr(crm().changeOrders); return a.length ? a : arr(crm().cos); }
function coOn(c){ return day(c.approvedAt) || day(c.signedAt) || day(c.date) || day(c.created) || day(c.createdAt); }
function coAmt(c){ return num(c.amt != null ? c.amt : c.amount); }
function approvedCOs(ids){
  return changeOrders().filter(function(c){ return c && ids[String(c.pid)] && c.deleted !== true && !c._filed && low(c.status) === 'approved'; });
}
/* ── THE YEAR RULES (owner 12/9: "just make it consistent") — one place for every screen:
     Contracted = signed in the year (+ approved change orders by approval date) · Billed = invoice date ·
     Collected = payment date · Job costs = receipt date · Backlog = signed open work not billed by the year end.
   Invoices and costs follow Accounting's counting rules (window._gcAcctRules) when the page has them: the same invoices once, the
   same receipts, the same once-counted costs. An undated row counts on today (as Accounting's ranges do). */
function RU(){ var R = W._gcAcctRules; return R && typeof R.receipts === 'function' && typeof R.invoiceCounts === 'function' ? R : null; }
function todayIso(){ var d = W.__GC_DV_TODAY__ ? null : new Date(); return W.__GC_DV_TODAY__ || (d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')); }
function invAmt(i){ return num(i.amt != null ? i.amt : i.amount); }
function invOn(i){ var R = RU(); if (R) { var d = day(R.invDate(i)); if (d) return d; } return day(i.date) || day(i.recvDate) || day(i.sentDate) || day(i.created); }
function gone(i){
  try { if (W._gcIsTombstoned && (W._gcIsTombstoned('invs', i.id) || W._gcIsTombstoned('invoices', i.id))) return true; } catch (e) {}
  try { if (W._gcIsFolded && W._gcIsFolded('invs', i.id)) return true; } catch (e) {}
  return false;
}
function invCounts(i){
  if (!i) return false;
  var R = RU(); if (R) return !!R.invoiceCounts(i);
  if (!(i.type === 'client' || i.type === 'customer') || /^(draft|void|denied|cancell?ed)$/.test(low(i.status)) || i.needsReview === true || gone(i)) return false;
  return invAmt(i) !== 0;
}
/* every counted client invoice once: the same id once, then the same identity (job | amount | day) once */
function clientInvoices(invs){
  var seen = {};
  return arr(invs).filter(function(i){
    if (!invCounts(i)) return false;
    if (i.id) { if (seen[i.id]) return false; seen[i.id] = 1; }
    var ck = 'c:' + (W._gcInvIdKey ? W._gcInvIdKey(i) : (String(i.pid || '') + '|' + invAmt(i).toFixed(2) + '|' + invOn(i)));
    if (seen[ck]) return false; seen[ck] = 1; return true;
  });
}
/* money received on one invoice, each payment on its own date (Accounting's receipts) */
function paidOf(i){
  var R = RU(), out;
  if (R) out = arr(R.receipts(i)).map(function(x){ return { on: day(x.date) || invOn(i) || todayIso(), amount: num(x.amount) }; });
  else {
    var P = arr(i.payments);
    if (P.length) out = P.map(function(q){ return { on: day(q.date) || day(q.paidDate) || day(i.paidDate) || invOn(i) || todayIso(), amount: num(q.amount != null ? q.amount : q.amt) }; });
    else {
      var a = invAmt(i), c = 0;
      if (low(i.status) === 'paid' || i.paid === true) c = a;
      else if (num(i.amountPaid) > 0) c = Math.min(num(i.amountPaid), a);
      out = c ? [{ on: day(i.paidDate) || invOn(i) || todayIso(), amount: c }] : [];
    }
  }
  return out.filter(function(q){ return Math.abs(q.amount) > 0.004; });
}
function inPeriod(d, year, month){ return d.slice(0, 4) === String(year) && (!month || +d.slice(5, 7) === +month); }
function idsOf(jobs){ if (!jobs) return null; var m = {}; arr(jobs).forEach(function(p){ if (p && p.id) m[String(p.id)] = 1; }); return m; }
function billed(invs, year, ids, month){
  var t = 0, rows = [];
  clientInvoices(invs).forEach(function(i){
    if (ids && !ids[String(i.pid)]) return;
    var d = invOn(i) || todayIso(); if (!inPeriod(d, year, month)) return;
    t += invAmt(i); rows.push({ id: i.id, pid: i.pid, on: d, amount: invAmt(i) });
  });
  return { total: r2(t), rows: rows };
}
function collected(invs, year, ids, month){
  var t = 0, rows = [];
  clientInvoices(invs).forEach(function(i){
    if (ids && !ids[String(i.pid)]) return;
    paidOf(i).forEach(function(q){ if (inPeriod(q.on, year, month)) { t += q.amount; rows.push({ id: i.id, pid: i.pid, on: q.on, amount: q.amount }); } });
  });
  return { total: r2(t), rows: rows };
}
/* job costs on their receipt date: the once-counting cost engine (window._gcSpendRows), costs on jobs only */
function costPid(e){ var p = e && e.pid; if (p && typeof p === 'object' && p.job) return String(p.job.id || ''); return p === '__overhead__' ? '' : String(p == null ? '' : p).trim(); }
function costAmt(e){ var R = W._gcAcctRules; if (R && R.costAmount) return num(R.costAmount(e)); var a = num(e.amt != null ? e.amt : e.amount); if (a < 0 && e.__reg && !/refund|credit|return|rebate/i.test(String(e.category || '') + ' ' + String(e.desc || ''))) a = -a; return a; }
function costOn(e){ var R = W._gcAcctRules; return day(R && R.costDate ? R.costDate(e) : (e.date || e.recvDate)) || todayIso(); }
function jobCostRows(){
  var r = null; try { if (W._gcSpendRows) r = W._gcSpendRows({ jobsOnly: true }); } catch (e) {}
  if (!r) r = arr(W._crm && W._crm.expenses).filter(function(e){ return e && costPid(e) && !/denied/i.test(String(e.status || '')); });
  return r;
}
function costs(year, ids, month){
  var t = 0, rows = [];
  jobCostRows().forEach(function(e){
    var pid = costPid(e); if (!pid || (ids && !ids[pid])) return;
    var d = costOn(e); if (year != null && !inPeriod(d, year, month)) return;
    t += costAmt(e); rows.push({ e: e, pid: pid, on: d, amount: r2(costAmt(e)) });
  });
  return { total: r2(t), rows: rows };
}
function billedByJob(invs, ids, end){
  var out = {};
  clientInvoices(invs).forEach(function(i){
    if (!ids[String(i.pid)]) return;
    var d = invOn(i) || todayIso(); if (d > end) return;
    out[i.pid] = (out[i.pid] || 0) + invAmt(i);
  });
  return out;
}
function r2(x){ return Math.round(x * 100) / 100; }

/* jobs: the jobs in view (company / person), NOT cut by year. year: the picked year. */
function contracted(jobs, year, month){
  var t = 0, ids = {}, rows = [];
  arr(jobs).forEach(function(p){
    if (!counts(p)) return; ids[String(p.id)] = 1;
    var s = signedOn(p);
    if (s.date && inPeriod(s.date, year, month)) { t += value(p); rows.push({ id: p.id, kind: 'contract', on: s.date, from: s.from, amount: value(p) }); }
  });
  approvedCOs(ids).forEach(function(c){ var d = coOn(c); if (d && inPeriod(d, year, month)) { t += coAmt(c); rows.push({ id: c.pid, kind: 'change order', on: d, amount: coAmt(c) }); } });
  return { total: r2(t), rows: rows };
}
function backlog(jobs, year, invs){
  var end = String(year) + '-12-31', ids = {}, open = [];
  arr(jobs).forEach(function(p){
    if (!counts(p)) return;
    var s = signedOn(p); if (s.date && s.date > end) return;
    if (finishedBy(p, end)) return;
    ids[String(p.id)] = 1; open.push(p);
  });
  var cos = {}; approvedCOs(ids).forEach(function(c){ var d = coOn(c); if (d && d > end) return; cos[c.pid] = (cos[c.pid] || 0) + coAmt(c); });
  var bj = billedByJob(invs, ids, end), t = 0, rows = [];
  open.forEach(function(p){
    var left = value(p) + (cos[p.id] || 0) - (bj[p.id] || 0);
    if (left > 0.005) { t += left; rows.push({ id: p.id, contract: value(p), changeOrders: cos[p.id] || 0, billed: bj[p.id] || 0, left: r2(left) }); }
  });
  return { total: r2(t), rows: rows };
}
function invList(invs){ if (invs) return invs; var c = W._crm || {}; return arr(c.invoices).length ? c.invoices : arr(c.invs); }
function safe(f, d){ try { return f(); } catch (e) { try { console.warn('[GC] year rules', e); } catch (x) {} return d; } }
W._gcYearMoney = W._gcDashMoney = {
  /* totals — invs: an invoice list (null = the CRM's), jobs: the jobs in view (null = every job), month 1-12 (optional) */
  contracted: function(jobs, year, month){ return safe(function(){ return contracted(jobs, year, month).total; }, 0); },
  billed: function(invs, year, jobs, month){ return safe(function(){ return billed(invList(invs), year, idsOf(jobs), month).total; }, 0); },
  collected: function(invs, year, jobs, month){ return safe(function(){ return collected(invList(invs), year, idsOf(jobs), month).total; }, 0); },
  costs: function(year, jobs, month){ return safe(function(){ return costs(year, idsOf(jobs), month).total; }, 0); },
  backlog: function(jobs, year, invs){ return safe(function(){ return backlog(jobs, year, invList(invs)).total; }, 0); },
  collectedByYear: function(invs){ var o = {}; safe(function(){ clientInvoices(invList(invs)).forEach(function(i){ paidOf(i).forEach(function(q){ var y = q.on.slice(0, 4); o[y] = r2((o[y] || 0) + q.amount); }); }); }); return o; },
  /* the rows behind each number */
  contractedRows: function(jobs, year, month){ return contracted(jobs, year, month).rows; },
  billedRows: function(invs, year, jobs, month){ return billed(invList(invs), year, idsOf(jobs), month).rows; },
  collectedRows: function(invs, year, jobs, month){ return collected(invList(invs), year, idsOf(jobs), month).rows; },
  costRows: function(year, jobs, month){ return costs(year, idsOf(jobs), month).rows; },
  backlogRows: function(jobs, year, invs){ return backlog(jobs, year, invList(invs)).rows; },
  why: function(jobs, year, invs, all){ invs = invList(invs); var ids = all ? null : idsOf(jobs); return { contracted: contracted(jobs, year), billed: billed(invs, year, ids), collected: collected(invs, year, ids), costs: costs(year, ids), backlog: backlog(jobs, year, invs) }; },
  /* the pieces */
  signedOn: signedOn, invOn: invOn, paidOf: paidOf, num: num, day: day, counts: counts, value: value, finishedBy: finishedBy, clientInvoices: clientInvoices,
  costPid: costPid, costAmt: costAmt, costOn: costOn, jobCostRows: jobCostRows,
  approvedCOs: function(jobs){ return approvedCOs(idsOf(jobs) || {}); }, coOn: coOn, coAmt: coAmt
};
})();
</script>
"""

# 1. the rule, in its own script (before CONTRACTAMT's, which the page already loads)
rep('<script id="gc-patch-contractamt">', CORE + '<script id="gc-patch-contractamt">')

# 2. Contracted: signed in the year (the old sum stays as the fallback)
rep('_contracted=T.filter(',
    '_contracted=window._gcDashMoney?window._gcDashMoney.contracted(_allMyJobs,_yr)' + MARK + ':T.filter(')

# 3. Backlog tile beside it
rep('{l:"Contracted",v:ue(_contracted)},',
    '{l:"Contracted",v:ue(_contracted)},...(window._gcDashMoney?[{l:"Backlog (unbilled)",v:ue(window._gcDashMoney.backlog(_allMyJobs,_yr,_cBa))}]:[]),')

# 4. Revenue: by invoice date (the received date only when there is no invoice date)
rep('var _d=String(N.recvDate||N.date||"");if(_d&&parseInt(_d.slice(0,4),10)!==_yr)return;if(!y&&',
    'var _d=String(N.date||N.recvDate||"");' + MARK + 'if(_d&&parseInt(_d.slice(0,4),10)!==_yr)return;if(!y&&')

# 4b. Billed tile: the shared rule (invoice date, Accounting's counting) — the old sum stays as the fallback
rep('We=(function(){/* 33.129 (audit): Revenue is what has been BILLED',
    'We=window._gcYearMoney?window._gcYearMoney.billed(_cBa,_yr,y?null:_allMyJobs)' + MARK + ':(function(){/* 33.129 (audit): Revenue is what has been BILLED')

# 5. Collected (cash in) — the headline income; profit from cash in
rep('return _s;})(),B=_cEa.filter(',
    'return _s;})(),_cash=window._gcYearMoney?window._gcYearMoney.collected(_cBa,_yr,y?null:_allMyJobs):We,B=_cEa.filter(')
rep('{l:"Revenue (billed)",v:ue(We)},',
    '{l:"Collected (cash in)",v:ue(_cash)},{l:"Billed (invoices sent)",v:ue(We)},')
rep('{l:"Gross Profit",v:ue(We-U),c:We-U>=0?u.grn:u.red},{l:"Gross Margin",v:(We>0?(Math.round((We-U)/We*1000)/10)+"%":"—"),c:We-U>=0?u.grn:u.red}',
    '{l:"Gross Profit",v:ue(_cash-U),c:_cash-U>=0?u.grn:u.red},{l:"Gross Margin",v:(_cash>0?(Math.round((_cash-U)/_cash*1000)/10)+"%":"—"),c:_cash-U>=0?u.grn:u.red}')

# 6. REVCHECK's "QuickBooks $X · CRM-only $Y" line finds the billed tile by its label: the new label too
rep('if (e.childElementCount === 0 && /^revenue \\(billed\\)$/i.test(s(e.textContent))) { lab = e; break; }',
    'if (e.childElementCount === 0 && /^(revenue \\(billed\\)|billed \\(invoices sent\\))$/i.test(s(e.textContent))) { lab = e; break; }   ' + MARK)

open(path, 'w', encoding='utf-8').write(src)
print('patched', path)
