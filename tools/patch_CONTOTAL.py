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
function invOn(i){ return day(i.date) || day(i.recvDate) || day(i.sentDate) || day(i.created); }
function gone(i){
  try { if (W._gcIsTombstoned && (W._gcIsTombstoned('invs', i.id) || W._gcIsTombstoned('invoices', i.id))) return true; } catch (e) {}
  try { if (W._gcIsFolded && W._gcIsFolded('invs', i.id)) return true; } catch (e) {}
  return false;
}
function billedByJob(invs, ids, end){
  var out = {}, seen = {};
  arr(invs).forEach(function(i){
    if (!i || i.type !== 'client' || !ids[String(i.pid)] || BILLED_OUT.test(low(i.status)) || i.needsReview === true) return;
    if (i.id) { if (seen[i.id]) return; seen[i.id] = 1; }
    if (gone(i)) return;
    var d = invOn(i); if (d && d > end) return;
    out[i.pid] = (out[i.pid] || 0) + num(i.amt != null ? i.amt : i.amount);
  });
  return out;
}
function r2(x){ return Math.round(x * 100) / 100; }

/* jobs: the jobs in view (company / person), NOT cut by year. year: the picked year. */
function contracted(jobs, year){
  var y = String(year), t = 0, ids = {}, rows = [];
  arr(jobs).forEach(function(p){
    if (!counts(p)) return; ids[String(p.id)] = 1;
    var s = signedOn(p);
    if (s.date.slice(0, 4) === y) { t += value(p); rows.push({ id: p.id, kind: 'contract', on: s.date, from: s.from, amount: value(p) }); }
  });
  approvedCOs(ids).forEach(function(c){ var d = coOn(c); if (d.slice(0, 4) === y) { t += coAmt(c); rows.push({ id: c.pid, kind: 'change order', on: d, amount: coAmt(c) }); } });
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
  var billed = billedByJob(invs, ids, end), t = 0, rows = [];
  open.forEach(function(p){
    var left = value(p) + (cos[p.id] || 0) - (billed[p.id] || 0);
    if (left > 0.005) { t += left; rows.push({ id: p.id, contract: value(p), changeOrders: cos[p.id] || 0, billed: billed[p.id] || 0, left: r2(left) }); }
  });
  return { total: r2(t), rows: rows };
}
/* cash in: payments received in the year. ids: the jobs in view (null = every invoice) */
function paidOf(i){
  var P = arr(i.payments).filter(function(q){ return q && num(q.amount != null ? q.amount : q.amt) !== 0; });
  if (P.length) return P.map(function(q){ return { on: day(q.date) || day(q.at) || day(i.paidDate) || invOn(i), amount: num(q.amount != null ? q.amount : q.amt) }; });
  var got = num(i.amountPaid);
  if (got > 0) return [{ on: day(i.paidDate) || invOn(i), amount: got }];
  if (low(i.status) === 'paid' || i.paid === true) return [{ on: day(i.paidDate) || invOn(i), amount: num(i.amt != null ? i.amt : i.amount) }];
  return [];
}
function collected(invs, year, ids){
  var y = String(year), t = 0, seen = {}, rows = [];
  arr(invs).forEach(function(i){
    if (!i || i.type !== 'client' || /^(draft|void|denied|cancell?ed)$/.test(low(i.status)) || i.needsReview === true) return;
    if (ids && !ids[String(i.pid)]) return;
    if (i.id) { if (seen[i.id]) return; seen[i.id] = 1; }
    if (gone(i)) return;
    paidOf(i).forEach(function(q){ if (q.on.slice(0, 4) === y) { t += q.amount; rows.push({ id: i.id, pid: i.pid, on: q.on, amount: q.amount }); } });
  });
  return { total: r2(t), rows: rows };
}
function idsOf(jobs){ if (!jobs) return null; var m = {}; arr(jobs).forEach(function(p){ if (p && p.id) m[String(p.id)] = 1; }); return m; }
W._gcDashMoney = {
  collected: function(invs, year, jobs){ try { return collected(invs, year, idsOf(jobs)).total; } catch (e) { return 0; } },
  contracted: function(jobs, year){ try { return contracted(jobs, year).total; } catch (e) { return 0; } },
  backlog: function(jobs, year, invs){ try { return backlog(jobs, year, invs).total; } catch (e) { return 0; } },
  why: function(jobs, year, invs, all){ return { collected: collected(invs, year, all ? null : idsOf(jobs)), contracted: contracted(jobs, year), backlog: backlog(jobs, year, invs) }; },
  signedOn: signedOn, invOn: invOn, paidOf: paidOf, num: num, day: day, counts: counts, value: value, finishedBy: finishedBy,
  clientInvoices: function(invs){ var seen = {}; return arr(invs).filter(function(i){
    if (!i || i.type !== 'client' || /^(draft|void|denied|cancell?ed)$/.test(low(i.status)) || i.needsReview === true) return false;
    if (i.id) { if (seen[i.id]) return false; seen[i.id] = 1; } return !gone(i); }); },
  collectedRows: function(invs, year, jobs){ return collected(invs, year, idsOf(jobs)).rows; },
  contractedRows: function(jobs, year){ return contracted(jobs, year).rows; },
  backlogRows: function(jobs, year, invs){ return backlog(jobs, year, invs).rows; },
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

# 5. Collected (cash in) — the headline income; profit from cash in
rep('return _s;})(),B=_cEa.filter(',
    'return _s;})(),_cash=window._gcDashMoney?window._gcDashMoney.collected(_cBa,_yr,y?null:_allMyJobs):We,B=_cEa.filter(')
rep('{l:"Revenue (billed)",v:ue(We)},',
    '{l:"Collected (cash in)",v:ue(_cash)},{l:"Billed (invoices sent)",v:ue(We)},')
rep('{l:"Gross Profit",v:ue(We-U),c:We-U>=0?u.grn:u.red},{l:"Gross Margin",v:(We>0?(Math.round((We-U)/We*1000)/10)+"%":"—"),c:We-U>=0?u.grn:u.red}',
    '{l:"Gross Profit",v:ue(_cash-U),c:_cash-U>=0?u.grn:u.red},{l:"Gross Margin",v:(_cash>0?(Math.round((_cash-U)/_cash*1000)/10)+"%":"—"),c:_cash-U>=0?u.grn:u.red}')

# 6. REVCHECK's "QuickBooks $X · CRM-only $Y" line finds the billed tile by its label: the new label too
rep('if (e.childElementCount === 0 && /^revenue \\(billed\\)$/i.test(s(e.textContent))) { lab = e; break; }',
    'if (e.childElementCount === 0 && /^(revenue \\(billed\\)|billed \\(invoices sent\\))$/i.test(s(e.textContent))) { lab = e; break; }   ' + MARK)

open(path, 'w', encoding='utf-8').write(src)
print('patched', path)
