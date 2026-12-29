/* ============================================================================
   GrayCo — CASH FLOW FORECAST, 30 / 60 / 90 days (patch CASHFLOW).   /cashflow-core.js
   Owners (and the office, where the existing accounting gate already lets her into the cash screens).

   ONE pure file (no I/O, no timers): the CRM page loads it (window._gcCashflowCore) and the test requires it.
   It reads the records the CRM already has (QuickBooks-synced / imported invoices, sub + supplier bills, pay apps,
   draw plans, payroll runs and pay profiles, credit cards) and NEVER writes anything back, least of all to QuickBooks.

   The rules (owner's standing rules):
     • Nothing invented. A record with no date goes to the UNDATED bucket (shown with its total, never spread over weeks).
       A record with no amount is left out and listed as "amount unknown".
     • Money in: open client invoices on their due date, moved by the customer's own pay history when there is
       enough of it (≥ 3 paid invoices with a due date and a payment date: the median days after due); pay apps
       sent / waiting (their due date when one is on file, else undated); retainage held on pay apps (undated —
       no release date exists); the deposit draw of a signed job with no deposit invoice yet (undated unless a due
       date is on the draw); drafted draw invoices with a due date.
     • Money out: sub bills on their pay Friday (the company's pay rule, _gcSubPayDate), the part held back as
       retainage owed to the sub (undated); supplier bills on the pay date the CRM set on them, else their due date; payroll runs already made (gross and
       the employer taxes on their own lines); for the weeks with no run yet, the payroll estimate from each person's
       pay profile on the biweekly payday (every 2 weeks for W-2 — weekly only for a 1099 contractor; the CRM's own pay calendar); card payments on
       the card's due day; the staff-entered recurring expenses; one-off manual items.
     • Past due (a date before today, still open) is counted in this week and marked "past due".
     • What-ifs change only the forecast on screen: delay an item N days, move it to a date, leave it out, or
       "customers pay on the due date" (ignore pay history).
   ========================================================================== */
(function (root) {
'use strict';

function n2(v){ var x = parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return isFinite(x) ? x : 0; }
function r2(v){ return Math.round(n2(v) * 100) / 100; }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function pad(n){ return (n < 10 ? '0' : '') + n; }
function ymdD(d){ return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function dt(v){
  if (!v) return null; var t = String(v);
  var m = t.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return new Date(+m[1], +m[2] - 1, +m[3], 12);
  var m2 = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); if (m2) return new Date(+m2[3], +m2[1] - 1, +m2[2], 12);
  return null;
}
function day(v){ var d = dt(v); return d ? ymdD(d) : ''; }
function addDays(v, n){ var d = dt(v); if (!d) return ''; d.setDate(d.getDate() + n); return ymdD(d); }
function daysBetween(a, b){ var x = dt(a), y = dt(b); if (!x || !y) return 0; return Math.round((y - x) / 864e5); }
function mondayOf(v){ var d = dt(v); if (!d) return ''; d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return ymdD(d); }
function fridayOnOrAfter(v){ var d = dt(v); if (!d) return ''; d.setDate(d.getDate() + ((5 - d.getDay() + 7) % 7)); return ymdD(d); }
/* PAYBIWEEKLY (owner 12/18): W-2 employees are always paid every 2 weeks; only a 1099 contractor may be weekly (the worker type decides) */
function is1099(p){ p = p || {}; var pt = low(p.payType); return pt === 'contractor_1099' || pt === '1099' || (pt === 'day_rate' && low(p.dayTax) !== 'w2') || low(p.employment) === '1099' || /1099/.test(low(p.workerType)) || low(p.taxType) === '1099'; }
function payFreq(p){ var f = low((p && (p.period || p.frequency || p.payFreq)) || '').replace(/[^a-z]/g, ''); return f === 'weekly' && is1099(p) ? 'weekly' : 'biweekly'; }
function amtOf(x){ return n2(x && (x.amt != null ? x.amt : x.amount)); }
function median(a){ if (!a.length) return 0; var b = a.slice().sort(function(x, y){ return x - y; }), m = Math.floor(b.length / 2); return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; }

var HORIZON = 91;          /* 13 weeks ≈ 90 days */
var LAG_MIN_SAMPLES = 3;   /* a customer's pay habit needs at least 3 paid invoices */

var CAT = {
  invoice: { dir: 'in', label: 'Open invoices' },
  draw: { dir: 'in', label: 'Draw invoices not sent yet' },
  payapp: { dir: 'in', label: 'Pay apps (G702) sent / waiting' },
  retainage_in: { dir: 'in', label: 'Retainage to collect' },
  deposit: { dir: 'in', label: 'Deposits on signed jobs' },
  manual_in: { dir: 'in', label: 'Manual items (in)' },
  bill_sub: { dir: 'out', label: 'Sub bills' },
  bill_supplier: { dir: 'out', label: 'Supplier bills' },
  retainage_out: { dir: 'out', label: 'Retainage owed to subs' },
  payroll: { dir: 'out', label: 'Payroll (gross)' },
  payroll_tax: { dir: 'out', label: 'Payroll taxes (employer)' },
  card: { dir: 'out', label: 'Card payments' },
  recurring: { dir: 'out', label: 'Recurring expenses' },
  manual_out: { dir: 'out', label: 'Manual items (out)' }
};

/* ── the counting rules (patch K's _gcAcctRules when given, else the same rules written out) ── */
function rulesOf(h){
  var R = h && h.rules;
  var isClient = function(iv){ return !!(iv && (iv.type === 'client' || iv.type === 'customer')); };
  var needsReview = R && R.needsReview ? R.needsReview : function(iv){ return !!(iv && (iv.needsReview === true || low(iv.needsReview) === 'true' || low(iv.type) === 'client-review' || low(iv.status) === 'needs_review')); };
  var tomb = function(id){ try { return !!(h && h.tomb && h.tomb(id)); } catch (e) { return false; } };
  var collected = R && R.collected ? R.collected : function(iv){ return (typeof window !== 'undefined' && window.GCOneSrc ? window.GCOneSrc : require('./onesource-core.js')).inv.got(iv); };   /* patch MONEYFLOW: the one paid / owed rule */
  var revenueRows = function(invoices){
    if (R && R.revenueRows && h.useAppRevenueRows) return R.revenueRows();
    var seen = {}, out = [];
    arr(invoices).forEach(function(iv){
      if (!isClient(iv)) return;
      var st = low(iv.status); if (/^(draft|void|denied|cancell?ed)$/.test(st)) return;
      if (needsReview(iv) || tomb(iv.id) || !amtOf(iv)) return;
      if (iv.id != null) { if (seen['i' + iv.id]) return; seen['i' + iv.id] = 1; }
      out.push(iv);
    });
    return out;
  };
  return { isClient: isClient, needsReview: needsReview, collected: collected, revenueRows: revenueRows, tomb: tomb };
}
function custKey(iv, P){ var p = P && P[iv.pid]; return low(iv.client || iv.customer || (p && (p.client || p.customer)) || ''); }
function custName(iv, P){ var p = P && P[iv.pid]; return s(iv.client || iv.customer || (p && (p.client || p.customer))) || '(no customer)'; }
function projMap(projects){ var m = {}; arr(projects).forEach(function(p){ if (p && p.id != null) m[p.id] = p; }); return m; }
function jobName(P, pid, fb){ var p = P[pid]; return p ? s(p.name || p.address) : s(fb); }

/* ── a customer's pay habit: median days paid after the due date (paid invoices only) ── */
function customerLags(invoices, projects, hooks){
  var RU = rulesOf(hooks || {}), P = projMap(projects), by = {};
  RU.revenueRows(invoices).forEach(function(iv){
    var a = amtOf(iv); if (!(a > 0)) return;
    var due = day(iv.dueDate || iv.due); if (!due) return;
    if (RU.collected(iv) < a - 0.01) return;                       /* fully paid only */
    var last = '';
    arr(iv.payments).forEach(function(x){ var d = day(x && (x.date || x.paidDate)); if (d > last) last = d; });
    if (!last) last = day(iv.paidDate || iv.paidAt);
    if (!last) return;                                               /* no payment date → not evidence */
    var k = custKey(iv, P); if (!k) return;
    (by[k] = by[k] || []).push(daysBetween(due, last));
  });
  var out = {};
  Object.keys(by).forEach(function(k){ var L = by[k]; if (L.length >= LAG_MIN_SAMPLES) out[k] = { days: Math.round(median(L)), n: L.length }; });
  return out;
}

/* ── collect: every expected movement of money, from the records that exist ── */
function collect(raw, hooks){
  raw = raw || {}; hooks = hooks || {};
  var t = day(raw.today) || ymdD(new Date()), end = addDays(t, HORIZON - 1);
  var RU = rulesOf(hooks), P = projMap(raw.projects), items = [], unknown = [];
  var lags = customerLags(raw.invoices, raw.projects, hooks);
  function push(it){ it.amount = r2(it.amount); if (!(it.amount > 0)) return; it.dir = CAT[it.cat].dir; it.date = day(it.date); items.push(it); }

  /* 1. open client invoices */
  RU.revenueRows(raw.invoices).forEach(function(iv){
    var bal = r2(amtOf(iv) - RU.collected(iv)); if (!(bal > 0.004)) return;
    var due = day(iv.dueDate || iv.due), k = custKey(iv, P), lag = lags[k], date = due, basis = 'due date', note = '';
    if (!due) { basis = 'no due date'; note = 'Invoice ' + (day(iv.date) ? 'dated ' + day(iv.date) : 'with no date') + ' has no due date'; }
    else if (lag && lag.days) { date = addDays(due, lag.days); basis = 'pay history'; note = 'Pays about ' + Math.abs(lag.days) + ' day' + (Math.abs(lag.days) === 1 ? '' : 's') + (lag.days > 0 ? ' after' : ' before') + ' the due date (' + lag.n + ' paid invoices)'; }
    push({ key: 'inv:' + s(iv.id), cat: 'invoice', label: 'Invoice ' + s(iv.invNum || iv.qbNum || iv.po || String(iv.id || '').slice(-6)), who: custName(iv, P), pid: s(iv.pid), job: jobName(P, iv.pid, iv.project),
      amount: bal, date: date, due: due, lagDays: lag && due ? lag.days : 0, basis: basis, note: note, ref: { kind: 'inv', id: s(iv.id) } });
  });
  /* 2. draw invoices drafted, not sent yet — only with a due date on them (else undated) */
  arr(raw.invoices).forEach(function(iv){
    if (!RU.isClient(iv) || low(iv.status) !== 'draft' || RU.needsReview(iv) || RU.tomb(iv.id) || iv.deleted === true) return;
    var a = amtOf(iv); if (!(a > 0)) return;
    push({ key: 'draw:' + s(iv.id), cat: 'draw', label: s(iv.drawType || 'Draw') + ' (draft, not sent)', who: custName(iv, P), pid: s(iv.pid), job: jobName(P, iv.pid, iv.project),
      amount: a, date: day(iv.dueDate || iv.due), basis: day(iv.dueDate || iv.due) ? 'due date on the draft' : 'no due date', note: 'Waiting on ✅ Approvals / not sent', ref: { kind: 'inv', id: s(iv.id) } });
  });
  /* 3. pay apps (G702) sent or waiting, not paid; retainage held on them */
  var invPayApp = {};
  arr(raw.invoices).forEach(function(iv){ if (iv && (iv.payAppId || iv.payApp)) invPayApp[s(iv.payAppId || (iv.payApp && iv.payApp.id) || iv.payApp)] = 1; });
  arr(raw.projects).forEach(function(p){
    if (!p || p.id == null || /cancel|lost|dead|archiv/i.test(s(p.status))) return;
    var apps = arr(p.payApps).filter(function(a){ return a && a.id && !a.removed; }).sort(function(a, b){ return n2(a.n) - n2(b.n); });
    var sent = apps.filter(function(a){ return a.status !== 'draft'; });
    sent.forEach(function(a){
      if (/paid|void|rejected|denied/i.test(s(a.status)) || invPayApp[s(a.id)]) return;
      var d = day(a.dueDate || a.payDue);
      push({ key: 'payapp:' + s(p.id) + ':' + s(a.id), cat: 'payapp', label: 'Pay app #' + s(a.n), who: s(p.client || p.customer) || '(no customer)', pid: s(p.id), job: jobName(P, p.id),
        amount: n2(a.due), date: d, basis: d ? 'due date' : 'no due date', note: (a.status === 'queued' ? 'Waiting on ✅ Approvals / sent' : s(a.status)) + (day(a.date) ? ' · applied ' + day(a.date) : ''), ref: { kind: 'job', id: s(p.id) } });
    });
    if (sent.length) {
      var held = Math.max(0, r2(n2(sent[sent.length - 1].retainage) - n2(p.retainageBilled)));
      push({ key: 'retin:' + s(p.id), cat: 'retainage_in', label: 'Retainage held on pay apps', who: s(p.client || p.customer) || '(no customer)', pid: s(p.id), job: jobName(P, p.id),
        amount: held, date: day(p.retainageDue), basis: day(p.retainageDue) ? 'release date on the job' : 'no release date', note: 'Billed when the job is finished (🏗 Pay apps → Bill retainage)', ref: { kind: 'job', id: s(p.id) } });
    }
    /* 4. the deposit of a signed job (a draw plan) with no deposit invoice yet */
    var dp = p.drawPlan;
    if (dp && typeof dp === 'object' && !/complete|closed|done/i.test(s(p.status)) && hooks.drawsOf) {
      var draws = []; try { draws = arr(hooks.drawsOf(p)); } catch (e) { draws = []; }
      var d1 = draws.filter(function(d){ return d && (d.id === 'd1' || d.id === 'ded') && /signing|ncdep|mitstart/.test(s(d.ms)); })[0];
      var invoiced = arr(raw.invoices).some(function(iv){ return iv && String(iv.pid) === String(p.id) && !/void|cancel|deleted/i.test(s(iv.status)) && (arr(iv.drawIds).indexOf(d1 && d1.id) >= 0 || /deposit|deductible/i.test(s(iv.drawType) + ' ' + s(iv.desc))); });
      var paid = false; try { paid = !!(hooks.depositPaid && hooks.depositPaid(p)); } catch (e) {}
      if (d1 && !invoiced && !paid && !p.depositPaid && !p.depositReceived) {
        if (d1.amount == null || !(n2(d1.amount) > 0)) unknown.push({ key: 'dep:' + s(p.id), cat: 'deposit', label: s(d1.label || 'Deposit'), job: jobName(P, p.id), why: 'amount not on file' });
        else push({ key: 'dep:' + s(p.id), cat: 'deposit', label: s(d1.label || 'Deposit'), who: s(p.client || p.customer) || '(no customer)', pid: s(p.id), job: jobName(P, p.id),
          amount: n2(d1.amount), date: day(d1.due || dp.depositDue), basis: day(d1.due || dp.depositDue) ? 'due date on the draw' : 'no due date', note: 'Signed job, no deposit invoice yet', ref: { kind: 'job', id: s(p.id) } });
      }
    }
  });

  /* 5. sub + supplier bills not paid */
  arr(raw.invoices).forEach(function(iv){
    if (!iv) return; var ty = low(iv.type); if (ty !== 'sub' && ty !== 'supplier') return;
    var st = low(iv.status);
    if (RU.needsReview(iv) || RU.tomb(iv.id)) return;
    var a = amtOf(iv); if (!(a > 0)) return;
    var ret = Math.max(0, Math.min(a, n2(iv.retainage)));
    var who = s(iv.sub || iv.vendor || iv.supplier) || (ty === 'sub' ? '(sub not set)' : '(supplier not set)');
    if (!/^(paid|void|denied|rejected|cancell?ed)$/.test(st)) {
      var paidPart = r2(arr(iv.payments).reduce(function(t2, x){ return t2 + n2(x && (x.amount != null ? x.amount : x.amt)); }, 0) || n2(iv.amountPaid));
      var net = r2(a - ret - paidPart);
      var date = '', basis = '';
      if (ty === 'sub') { try { date = hooks.subPayDate ? day(hooks.subPayDate(iv)) : ''; } catch (e) { date = ''; } basis = date ? 'pay Friday (company rule)' : 'no pay date'; if (!date && day(iv.payDate || iv.payDateOverride)) { date = day(iv.payDate || iv.payDateOverride); basis = 'pay date on the bill'; } }
      else { date = day(iv.payDateOverride || iv.payDate); basis = date ? 'pay date on the bill (company rule)' : ''; if (!date) { date = day(iv.dueDate || iv.due); basis = date ? 'due date' : 'no due date'; } }
      push({ key: (ty === 'sub' ? 'sub:' : 'sup:') + s(iv.id), cat: ty === 'sub' ? 'bill_sub' : 'bill_supplier', label: (ty === 'sub' ? 'Sub bill' : 'Supplier bill') + (iv.invNum ? ' #' + s(iv.invNum) : ''), who: who, pid: s(iv.pid), job: jobName(P, iv.pid, iv.project),
        amount: net, date: date, basis: basis, note: (hooks.approved && !hooks.approved(iv) ? 'waiting on approval' : '') + (ret ? (hooks.approved && !hooks.approved(iv) ? ' · ' : '') + 'retainage held back' : ''), ref: { kind: 'inv', id: s(iv.id) } });
    }
    /* the part held back is owed to the sub until it is released */
    if (ret > 0 && !/^(void|denied|rejected|cancell?ed)$/.test(st) && iv.retainageReleased !== true && !s(iv.retainagePaidAt) && !s(iv.retainageReleasedAt)) {
      push({ key: 'subret:' + s(iv.id), cat: 'retainage_out', label: 'Retainage held' + (iv.invNum ? ' · bill #' + s(iv.invNum) : ''), who: who, pid: s(iv.pid), job: jobName(P, iv.pid, iv.project),
        amount: ret, date: day(iv.retainageDue), basis: day(iv.retainageDue) ? 'release date on the bill' : 'no release date', note: 'Owed when the job is finished', ref: { kind: 'inv', id: s(iv.id) } });
    }
  });

  /* 6. payroll: runs that exist, then the estimate for the paydays (every 2 weeks; a weekly 1099 every week) with no run yet */
  var runPay = {};
  arr(raw.payrollRuns).forEach(function(r){
    if (!r) return; var st = low(r.status);
    if (/^(void|voided|denied|paid|deleted)$/.test(st)) return;
    var pd = day(r.payDate || r.payday || r.date); if (!pd || pd < t) return;
    if (r.auto === true && st === 'draft' && day(r.to) >= t) return;   /* patch PAYEXACT2: the pay period still runs: the usual estimate stays */
    var L = arr(r.lines);
    if (L.length && L.every(function(x){ return low(x && x.status) === 'paid'; })) return;
    runPay[pd] = 1;
    var gross = 0, tax = 0;
    L.forEach(function(x){ gross += n2(x.gross); tax += n2(x.employerSS) + n2(x.employerMed) + n2(x.futa) + n2(x.suta); });
    if (!L.length) gross = n2(r.totalGross || r.total);
    var wait = /^(draft|pending|)$/.test(st);   /* patch PAYEXACT: a run nobody approved is an estimate */
    var who = (wait ? 'Payroll estimate' : 'Payroll run') + (r.from ? ' ' + day(r.from) + ' – ' + day(r.to) : '');
    push({ key: 'pay:' + s(r.id), cat: 'payroll', label: who, who: L.length + ' people', amount: gross, date: pd, basis: 'payroll run', est: wait, note: wait ? 'calculated, not approved yet' : 'approved / made', ref: { kind: 'payroll', id: s(r.id) } });
    push({ key: 'paytax:' + s(r.id), cat: 'payroll_tax', label: 'Employer taxes · ' + who, who: 'SS + Medicare' + (tax ? ' + FUTA / SUTA when on the run' : ''), amount: tax, date: pd, basis: 'payroll run', est: wait, note: '', ref: { kind: 'payroll', id: s(r.id) } });
  });
  var anchor = ''; try { anchor = hooks.payAnchor ? day(hooks.payAnchor()) : ''; } catch (e) {}
  if (!anchor) anchor = fridayOnOrAfter(t);
  arr(raw.payrollProfiles).forEach(function(p){
    if (!p || p.active === false) return;
    var pt = low(p.payType), per = payFreq(p);   /* PAYBIWEEKLY: W-2 every 2 weeks (ADP); weekly only for a 1099 contractor */
    var ppy = per === 'weekly' ? 52 : 26;
    var amt = 0;
    if (pt === 'salary' || pt === 'salary_commission' || pt === 'contractor_1099') amt = n2(p.annualSalary) / ppy;
    else if (pt === 'hourly') amt = n2(p.hourlyRate) * 40 * (52 / ppy);
    else if (pt === 'day_rate') amt = n2(p.dayRate) * 5 * (52 / ppy);
    if (!(amt > 0)) { if (s(p.name)) unknown.push({ key: 'payest:' + s(p.id || p.name), cat: 'payroll', label: 'Payroll estimate · ' + s(p.name), why: 'no pay rate on the profile' }); return; }
    var taxed = pt !== 'contractor_1099' && !(pt === 'day_rate' && low(p.dayTax) !== 'w2');
    var id = s(p.id || p.name), PDS = null; if (per !== 'weekly' && hooks.paydays) { try { PDS = hooks.paydays(t, end); } catch (e) { PDS = null; } }
    if (Array.isArray(PDS) && PDS.length) {   /* patch PAYREL: the paydays of the 1st and the 15th: a salary by its checks a year, hourly and day pay by the work weeks in each check */
      PDS.forEach(function(x){ var q = day(x.payday); if (!q || q < t || q > end || runPay[q]) return;
        var a2 = r2(/^(salary|salary_commission|contractor_1099)$/.test(pt) ? n2(p.annualSalary) / (x.perYear || 24) : amt / 2 * (x.weeks || 2));
        push({ key: 'payest:' + id + ':' + q, cat: 'payroll', label: 'Payroll estimate · ' + s(p.name), who: pt.replace(/_/g, ' '), amount: a2, date: q, basis: 'estimate (pay profile)', est: true, note: 'payday', ref: { kind: 'payroll' } });
        if (taxed) push({ key: 'paytaxest:' + id + ':' + q, cat: 'payroll_tax', label: 'Employer taxes (estimate) · ' + s(p.name), who: 'SS + Medicare 7.65%', amount: a2 * 0.0765, date: q, basis: 'estimate (pay profile)', est: true, note: '', ref: { kind: 'payroll' } }); });
      return; }
    var step = per === 'weekly' ? 7 : 14;
    var d = anchor; while (d > t) d = addDays(d, -step); while (d < t) d = addDays(d, step);
    for (; d <= end; d = addDays(d, step)) {
      var pd = d; try { if (hooks.payDateAdjust) pd = day(hooks.payDateAdjust(d)) || d; } catch (e) {}
      if (runPay[pd] || runPay[d]) continue;
      push({ key: 'payest:' + id + ':' + d, cat: 'payroll', label: 'Payroll estimate · ' + s(p.name), who: pt.replace(/_/g, ' '), amount: amt, date: pd, basis: 'estimate (pay profile)', est: true, note: per + ' payday', ref: { kind: 'payroll' } });
      if (taxed) push({ key: 'paytaxest:' + id + ':' + d, cat: 'payroll_tax', label: 'Employer taxes (estimate) · ' + s(p.name), who: 'SS + Medicare 7.65%', amount: amt * 0.0765, date: pd, basis: 'estimate (pay profile)', est: true, note: '', ref: { kind: 'payroll' } });
    }
  });

  /* 7. card payments on the card's due day: what is on the card since its last recorded payment */
  arr(raw.cards).forEach(function(c){
    if (!c || c.active === false) return;
    var dd = parseInt(c.dueDay, 10), name = low(c.name);
    var lastPay = '';
    arr(raw.reg).forEach(function(r){ if (r && r.type === 'cardpayment' && (low(r.card || r.payee || r.desc).indexOf(name) >= 0 || r.cardId === c.id)) { var x = day(r.date); if (x > lastPay) lastPay = x; } });
    var owed = 0; arr(raw.charges).forEach(function(x){ if (x && x.cardId === c.id && day(x.date) > lastPay) owed += n2(x.amount || x.amt); });
    var due = '';
    if (dd >= 1 && dd <= 31) { var td = dt(t); var mk = function(y, m){ return ymdD(new Date(y, m, Math.min(dd, new Date(y, m + 1, 0).getDate()), 12)); }; due = mk(td.getFullYear(), td.getMonth()); if (due < t) due = mk(td.getFullYear(), td.getMonth() + 1); }
    push({ key: 'card:' + s(c.id), cat: 'card', label: 'Card payment · ' + s(c.name || ('Card ' + s(c.last4))), who: s(c.name), amount: owed, date: due, basis: due ? 'card due day' : 'no due day on the card', note: lastPay ? 'charges since the payment on ' + lastPay : 'charges on file', ref: { kind: 'card', id: s(c.id) } });
  });

  /* 8. recurring expenses (staff list) */
  arr(raw.recurring).forEach(function(rc){
    if (!rc || rc.archived || rc.active === false) return;
    var a = n2(rc.amount); if (!(a > 0)) { unknown.push({ key: 'rec:' + s(rc.id), cat: 'recurring', label: s(rc.label), why: 'no amount' }); return; }
    var dates = recurDates(rc, t, end);
    if (dates === null) { push({ key: 'rec:' + s(rc.id), cat: 'recurring', label: s(rc.label) || 'Recurring expense', who: s(rc.freq || 'monthly'), amount: a, date: '', basis: 'no day / start date entered', note: 'Enter the day it is paid', ref: { kind: 'rec', id: s(rc.id) } }); return; }
    dates.forEach(function(d){ push({ key: 'rec:' + s(rc.id) + ':' + d, cat: 'recurring', label: s(rc.label) || 'Recurring expense', who: s(rc.freq || 'monthly'), amount: a, date: d, basis: 'recurring (' + s(rc.freq || 'monthly') + ')', note: s(rc.note), ref: { kind: 'rec', id: s(rc.id) } }); });
  });
  /* 9. one-off manual items */
  arr(raw.manual).forEach(function(m){
    if (!m || m.archived) return;
    var dir = m.dir === 'in' ? 'in' : 'out';
    push({ key: 'man:' + s(m.id), cat: dir === 'in' ? 'manual_in' : 'manual_out', label: s(m.label) || 'Manual item', who: s(m.who) || 'entered by ' + (s(m.by) || 'staff'), amount: n2(m.amount), date: day(m.date), basis: day(m.date) ? 'entered' : 'no date entered', note: s(m.note), manual: true, ref: { kind: 'man', id: s(m.id) } });
  });
  return { today: t, end: end, items: items, unknown: unknown, lags: lags };
}

/* the dates of one recurring expense in [from, to]; null = not enough to place it (→ undated) */
function recurDates(rc, from, to){
  var f = low(rc.freq) || 'monthly', out = [];
  if (f === 'monthly' || f === 'quarterly' || f === 'yearly') {
    var dom = parseInt(rc.day, 10), start = day(rc.start);
    if (!(dom >= 1 && dom <= 31) && start) dom = dt(start).getDate();
    if (!(dom >= 1 && dom <= 31)) return null;
    var step = f === 'monthly' ? 1 : f === 'quarterly' ? 3 : 12;
    var base = start ? dt(start) : dt(from), y = base.getFullYear(), m = base.getMonth();
    if (!start) { /* monthly with a day only: every month */ step = f === 'monthly' ? 1 : step; if (f !== 'monthly') return null; }
    for (var i = 0; i < 400; i++) {
      var d = ymdD(new Date(y, m, Math.min(dom, new Date(y, m + 1, 0).getDate()), 12));
      if (d > to) break;
      if (d >= from && (!rc.until || d <= day(rc.until))) out.push(d);
      m += step; while (m > 11) { m -= 12; y++; }
    }
    return out;
  }
  var st = day(rc.start); if (!st) return null;
  var stp = f === 'weekly' ? 7 : f === 'biweekly' ? 14 : 0; if (!stp) return null;
  var x = st; while (x < from) x = addDays(x, stp);
  for (; x <= to; x = addDays(x, stp)) if (!rc.until || x <= day(rc.until)) out.push(x);
  return out;
}

/* ── what-ifs: change the forecast on screen only ── */
function applyWhatIfs(items, whatifs, opt){
  opt = opt || {};
  var W = {}; arr(whatifs).forEach(function(w){ if (w && w.on !== false && !w.archived && w.key) W[w.key] = w; });
  var nolag = arr(whatifs).some(function(w){ return w && w.on !== false && !w.archived && w.kind === 'nolag'; });
  return items.map(function(it){
    var o = Object.assign({}, it), w = W[it.key];
    if (nolag && o.cat === 'invoice' && o.due && o.lagDays) { o.date = o.due; o.whatif = 'paid on the due date'; }
    if (w) {
      if (w.kind === 'skip') { o.skipped = true; o.whatif = 'left out'; }
      else if (w.kind === 'delay' && o.date) { var n = parseInt(w.days, 10) || 0; o.date = addDays(o.date, n); o.whatif = 'delayed ' + n + ' day' + (Math.abs(n) === 1 ? '' : 's'); }
      else if (w.kind === 'move' && day(w.date)) { o.date = day(w.date); o.whatif = 'moved to ' + day(w.date); }
      else if (w.kind === 'amount' && isFinite(parseFloat(w.amount))) { o.amount = r2(w.amount); o.whatif = 'amount changed'; }
    }
    return o;
  });
}

/* ── the forecast: weeks, the running balance, the 30 / 60 / 90 totals, the undated bucket ── */
function forecast(col, opt){
  opt = opt || {};
  var t = col.today, mon = mondayOf(t), items = applyWhatIfs(col.items, opt.whatifs);
  var start = opt.start == null || opt.start === '' || !isFinite(parseFloat(opt.start)) ? null : r2(opt.start);
  var lowLine = opt.low == null || opt.low === '' || !isFinite(parseFloat(opt.low)) ? null : r2(opt.low);
  var nW = Math.ceil((daysBetween(mon, col.end) + 1) / 7), weeks = [];
  for (var i = 0; i < nW; i++) { var f = addDays(mon, i * 7); weeks.push({ i: i, from: f, to: addDays(f, 6), in: 0, out: 0, net: 0, items: [] }); }
  var undated = { in: 0, out: 0, items: [] }, live = [];
  items.forEach(function(it){
    if (it.skipped) { live.push(it); return; }
    if (!it.date) { undated.items.push(it); undated[it.dir] += it.amount; live.push(it); return; }
    var d = it.date; it.pastDue = d < t; if (it.pastDue) d = t;
    it.when = d; live.push(it);
    if (d > col.end) { it.beyond = true; return; }
    var w = weeks[Math.floor(daysBetween(mon, d) / 7)]; if (!w) return;
    w[it.dir] += it.amount; w.items.push(it);
  });
  var run = start == null ? 0 : start, lowest = null;
  weeks.forEach(function(w){ w.in = r2(w.in); w.out = r2(w.out); w.net = r2(w.in - w.out); run = r2(run + w.net); w.balance = run; w.below = lowLine != null && start != null && run < lowLine; if (lowest == null || run < lowest.balance) lowest = { balance: run, week: w.from }; });
  var totals = {};
  [30, 60, 90].forEach(function(n){
    var lim = addDays(t, n - 1), tin = 0, tout = 0;
    live.forEach(function(it){ if (it.skipped || !it.when || it.when > lim) return; if (it.dir === 'in') tin += it.amount; else tout += it.amount; });
    totals[n] = { in: r2(tin), out: r2(tout), net: r2(tin - tout), end: start == null ? null : r2(start + tin - tout), to: lim };
  });
  var byCat = {};
  live.forEach(function(it){ if (it.skipped || !it.when || it.when > addDays(t, 89)) return; var c = byCat[it.cat] || (byCat[it.cat] = { cat: it.cat, label: CAT[it.cat].label, dir: it.dir, amount: 0, n: 0 }); c.amount = r2(c.amount + it.amount); c.n++; });
  undated.in = r2(undated.in); undated.out = r2(undated.out);
  return { today: t, start: start, low: lowLine, weeks: weeks, totals: totals, undated: undated, items: live, byCat: byCat, lowest: start == null ? null : lowest,
    belowWeeks: weeks.filter(function(w){ return w.below; }).map(function(w){ return w.from; }), unknown: col.unknown || [], lags: col.lags || {} };
}

var API = { collect: collect, forecast: forecast, applyWhatIfs: applyWhatIfs, customerLags: customerLags, recurDates: recurDates, CAT: CAT, HORIZON: HORIZON, LAG_MIN_SAMPLES: LAG_MIN_SAMPLES,
  util: { day: day, addDays: addDays, mondayOf: mondayOf, daysBetween: daysBetween, r2: r2, n2: n2 } };
if (typeof module === 'object' && module.exports) module.exports = API;
if (root) root._gcCashflowCore = API;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
