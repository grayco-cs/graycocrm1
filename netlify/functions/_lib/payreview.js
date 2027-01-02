/* netlify/functions/_lib/payreview.js — patch PAYREVIEW (review 7, owner decisions 12/14): payroll & time, ADP pays, the CRM figures.

   ONE file, two homes (like payplan.js / apprrisk.js): node require()s it (_lib/payreview-srv.js, auto-pay.js, autoclockout.js, the test);
   tools/patch_PAYREVIEW.py copies the same text to /payreview-core.js, loaded by index.html → window._gcPayReviewCore.
   Pure: no I/O, no timers, no logging, no dates from the clock (the caller passes "today").

   THE OWNER'S DECISIONS (12/14) this file holds:
   1. (patch PAYREL, owner 12/28: from Thu Dec 31, 2026 the paydays are the 1st and the 15th: _lib/paydays.js = /paydays-core.js. sched / periodAt /
      periodFor / periodContaining / workweekOf / draftDue below ask that file. The 14-day calendar described here stays for the days before it.)
      PAY FREQUENCY until Dec 24, 2026: EVERY 2 WEEKS (biweekly). The cut-off weekday stays (payrollSettings.weekStartDay / payLagDays — default work week
      Thursday–Wednesday, the Wednesday cut-off, paid that Friday). A period is 14 days = two 7-day work weeks; overtime is figured per
      work week (over 40 in that week), never over the 14 days. The FIRST PERIOD START DATE is an Admin setting
      (payrollSettings.payAnchorStart, Payroll → Settings); until an admin sets it, the default is the period that was current when this
      was built (REF_DAY), worked out from the existing schedule — marked "confirm with ADP" until payAnchorConfirmed is ticked.
   2. TO ADP: gross pay and hours only (regular / overtime by work week, per company code). ADP does all taxes and deductions; nothing
      here figures withholding or net pay (snapshot() leaves them out).
   3. THE ADP FILE'S NUMBERS come from the run an admin / the office approved — a frozen snapshot (run.adpSnapshot), never rebuilt.
   4. ONE ADP FILE PER COMPANY CODE (three LLCs). Each employee is mapped to a company (Admin field); an unmapped employee, or a company
      without a code, blocks the export with a clear list (splitByCompany).
   5. THE SERVER BUILDS THE DRAFT at 6 AM Central the day after the cut-off (draftDue) — _lib/payreview-srv.js.
   6. FORGOTTEN CLOCK-OUT: no CRM activity after 5 PM → clocked out AT 5:00 PM and flagged for the office (forgotOut). Someone who
      clocked in at / after 5 PM is never clocked out — flagged only.
   7. COMMISSION: ONE calculator (commissionPlan): the confirmed contract's terms when there are any, otherwise the job pay structure;
      PAYABLE WHEN THE CUSTOMER PAYS — this wins even when a contract says "earned when completed" (contractNote shows a note).
   8. PMCLOSEOUT (owner 12/14: "PMs don't get paid until the job is closed out by them manually"): a PM's job pay (commission / job pay
      structure) for a job is payable only when the customer has paid AND the job's own PM closed it out by hand (job.pmCloseout, set ONLY
      by the PM's ✅ Complete / ✅ Confirm my closeout, or an Admin's logged "PM closeout waived" for a PM who is no longer active).
      Until then it shows as "Waiting on PM closeout" and stays off the ADP file; once closed out it rides on the period of the closeout.
      A job is Complete (final) only when the closeout checklist passes (money, papers, punch) AND the PM closed it out; 100 % progress is
      "work done", never Complete. No automation ever closes out (guardSave puts any other "Complete" back). Estimators / sales keep their rule. */
(function(root){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function n2(v){ var x = parseFloat(String(v == null ? '' : v).replace(/[$,]/g, '')); return isFinite(x) ? x : 0; }
function r2(v){ return Math.round((n2(v) + 1e-9) * 100) / 100; }
function pad(n){ return (n < 10 ? '0' : '') + n; }
function d10(v){ var t = s(v).slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : ''; }
function ms(d){ return Date.parse(d + 'T12:00:00Z'); }
function memDay(v){ try { var o = {}; new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(v)).forEach(function(p){ o[p.type] = p.value; }); return o.year + '-' + o.month + '-' + o.day; } catch (e) { return s(v).slice(0, 10); } }   /* a time stamp's day in Memphis (this file also runs in the page) */
function addDays(d, n){ var x = new Date(ms(d) + n * 864e5); return x.getUTCFullYear() + '-' + pad(x.getUTCMonth() + 1) + '-' + pad(x.getUTCDate()); }
function dow(d){ return new Date(ms(d)).getUTCDay(); }
function between(a, b){ return Math.round((ms(b) - ms(a)) / 864e5); }
function money(v){ var x = r2(v); return (x < 0 ? '-$' : '$') + Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
var DN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

var REF_DAY = '2026-12-14';   /* the day this was built: the default first period is the weekly period that was current then */
var OLD_FREQ = 'biweekly', LEN = 14, OLD_PER_YEAR = 26;
var FREQ = 'semimonthly', PER_YEAR = 24, FIRST_PAY = '2026-12-31';   /* patch PAYREL: the first payday of the 1st / 15th rule */
function PDY(){ return root ? root._gcPayDaysCore : require('./paydays.js'); }
var END_MIN = 17 * 60;        /* 5:00 PM Central */
var COMPANIES = [               /* the three LLCs (owner 12/14) — an admin enters each ADP company code */
  { id: 'construction', name: 'GrayCo Construction', coCode: '' },
  { id: 'mitigation', name: 'GrayCo Mitigation', coCode: '' },
  { id: 'environmental', name: 'GrayCo Environmental', coCode: '' }
];
var COMPANY_RULE = 'Company rule (owner 12/14): commission is payable when the customer pays — even when a contract says it is earned when the job is completed.';

/* ── 1. the pay schedule ───────────────────────────────────────────────────────────────────────────────── */
/* the existing weekly settings (payrollSettings.weekStartDay + payLagDays, or the older hoursCutoffDay) — same rules as the page's
   window._gcPayScheduleFrom: default Thursday → Wednesday, paid that Friday (4, 2) */
function weekly(set){
  set = set || {}; var ws = parseInt(set.weekStartDay, 10), lag = parseInt(set.payLagDays, 10);
  if (!(ws >= 0 && ws <= 6)) { var c = parseInt(set.hoursCutoffDay, 10);
    if (c === 0 || c === 3 || c === 6) { ws = (c + 1) % 7; if (!(lag >= 0)) lag = ((5 - c + 7) % 7) || 7; } else ws = 4; }
  if (!(lag >= 0 && lag <= 27)) lag = ((5 - (ws + 6) % 7 + 7) % 7) || 7;
  return { weekStartDay: ws, payLagDays: lag, endDay: (ws + 6) % 7, payDay: ((ws + 6) % 7 + lag) % 7 };
}
/* the default first-period start: the weekly period current on REF_DAY (its payday is the first one on / after REF_DAY) */
function defaultAnchor(set){
  var w = weekly(set), pay = addDays(REF_DAY, (w.payDay - dow(REF_DAY) + 7) % 7), end = addDays(pay, -w.payLagDays);
  return addDays(end, -6);
}
/* the 14-day calendar of before (runs and days up to the payday of Dec 24, 2026) */
function oldSched(set){
  set = set || {}; var w = weekly(set), a = d10(set.payAnchorStart), anchor = a || defaultAnchor(set);
  var ws = dow(anchor), end = (ws + 6) % 7, pay = (end + w.payLagDays) % 7;
  return { freq: OLD_FREQ, len: LEN, perYear: OLD_PER_YEAR, anchor: anchor, anchorSet: !!a, confirmed: !!a && set.payAnchorConfirmed === true,
    weekStartDay: ws, endDay: end, payLagDays: w.payLagDays, payDay: pay,
    label: 'Every 2 weeks — work weeks ' + DN[ws] + '–' + DN[end] + ', cut-off ' + DN[end] + ' 11:59 PM, paid ' + (w.payLagDays <= 3 ? 'that ' : 'the ') + DN[pay] + (w.payLagDays <= 3 ? '' : ' after'),
    note: !a ? 'First period start not set — using ' + anchor + ' (the period that was current on ' + REF_DAY + '). Confirm with ADP.' : (set.payAnchorConfirmed === true ? '' : 'Confirm the first period start date with ADP.') };
}
function adj(adjust, d){ try { return typeof adjust === 'function' ? (adjust(d) || d) : d; } catch (e) { return d; } }
/* period k (0 = the one starting on the anchor) */
function oldAt(sc, k, adjust){
  var start = addDays(sc.anchor, k * LEN), end = addDays(start, LEN - 1), nominal = addDays(end, sc.payLagDays), payday = adj(adjust, nominal);
  return { id: 'PR_' + start, k: k, start: start, end: end, nominal: nominal, payday: payday, frequency: OLD_FREQ, perYear: OLD_PER_YEAR, old: true, weeks: [start, addDays(start, 7)],
    draftDay: addDays(end, 1), label: start + ' → ' + end, moved: payday !== nominal };
}
/* the period whose hours include a day */
function oldContaining(sc, day, adjust){ return oldAt(sc, Math.floor(between(sc.anchor, d10(day) || sc.anchor) / LEN), adjust); }
/* the run paid on the first pay date on / after a day (the page's _gcPayPeriodFor: "on a Thursday: tomorrow's run") */
function oldFor(sc, day, adjust){
  day = d10(day) || sc.anchor;
  var k = Math.ceil((between(sc.anchor, day) - (LEN - 1) - sc.payLagDays) / LEN), p = oldAt(sc, k, adjust);
  if (p.payday < day) p = oldAt(sc, k + 1, adjust);
  var back = oldAt(sc, k - 1, adjust); if (back.payday >= day) p = back;   /* a pay date moved earlier (holiday) */
  return p;
}
/* ── patch PAYREL: THE PAYDAY RULE (paydays.js) under the names every caller knows ── */
function sched(set){ var p = PDY().sched(set || {}); p.old = oldSched(set || {}); return p; }
function scOf(sc){ return sc && sc.old ? sc : sched(sc); }
function periodAt(sc, k){ return PDY().periodAt(scOf(sc), k); }
/* the check paid on the first payday on / after a day. Up to Dec 24, 2026: the calendar of before */
function periodFor(sc, day, adjust){
  sc = scOf(sc); day = d10(day); if (!day) return PDY().periodFor(sc, '');
  if (day < FIRST_PAY) { var o = oldFor(sc.old, day, adjust); if (o.payday >= day && o.payday < FIRST_PAY) return o; }
  return PDY().periodFor(sc, day);
}
/* the check that pays a work day. A day of the calendar before, already paid: that old period */
function periodContaining(sc, day, adjust){
  sc = scOf(sc); day = d10(day);
  if (day && !(sc.paidThrough && day > sc.paidThrough)) { var o = oldContaining(sc.old, day, adjust); if (o.payday < FIRST_PAY) return o; }
  return PDY().periodContaining(sc, day);
}
/* the start of the work week holding a day (overtime is per work week): Sunday; the days paid before the new calendar keep their old week */
function workweekOf(sc, day){
  sc = scOf(sc); day = d10(day); if (!day) return '';
  if (sc.paidThrough ? day <= sc.paidThrough : day < '2026-12-20') { var o = oldContaining(sc.old, day); if (o.payday < FIRST_PAY) return addDays(sc.old.anchor, 7 * Math.floor(between(sc.old.anchor, day) / 7)); }
  return PDY().workweekOf(sc, day);
}
/* the server's draft: from the approval morning (6 AM Central) until the payday; the caller looks whether that check is there already */
function draftDue(sc, today, hour){ return PDY().draftDue(scOf(sc), today, hour); }
/* patch PAYREL: the days whose commission is on this check: turned in (paid by the customer, closed out) by the approval Wednesday, from the day
   after the approval before. A period of the calendar before: its own days */
function commissionWindow(sc, per){
  if (!per || per.old || per.k == null || !per.approveDay) return { from: per ? per.start : '', to: per ? per.end : '' };
  sc = scOf(sc); var b = per.k > 0 ? periodAt(sc, per.k - 1) : null;
  return { from: b && b.start && !b.empty && !b.needs ? addDays(b.approveDay, 1) : per.start, to: per.approveDay };
}
/* patch PAYREL: ONE commission is paid ONE time. A commission check of that job and person (waiting or written), or the ledger → { amount, check } else null */
function commissionCheck(jobId, person, ledger, queue){
  var w = low(person), e = ledger && !Array.isArray(ledger) && ledger[jobId], hit = null;
  if (Array.isArray(ledger) && ledger.map(s).indexOf(s(jobId)) >= 0) return { amount: 0, check: 'ledger' };
  arr(queue).forEach(function(c){ if (hit || s(c.jobId || c.pid) !== s(jobId) || low(c.type) !== 'commission' || low(c.dir || 'out') !== 'out' || /void|denied|cancel|deleted/.test(low(c.status)) || c.dupOf || c.archived || (s(c.emp || c.payee) && low(c.emp || c.payee) !== w)) return; hit = { amount: r2(c.amount || c.amt), check: s(c.id) || 'check' }; });
  if (hit || !e || typeof e !== 'object') return hit;
  if (low(e.pm || e.who) === w && (n2(e.amount != null ? e.amount : e.amt) > 0 || e.paid)) return { amount: r2(e.amount != null ? e.amount : e.amt), check: s(e.checkId) || 'ledger' };
  if (low(e.bringer) === w && n2(e.bringerAmount) > 0) return { amount: r2(e.bringerAmount), check: s(e.checkId2) || 'ledger' };
  return e.paid && !(e.pm || e.who) ? { amount: 0, check: 'ledger' } : null;
}
/* the payroll run that has the commission of that job for that person (approved, paid or waiting) → the run, else null */
function commissionRun(jobId, person, runs){
  return arr(runs).filter(function(r){ return !/denied|void|deleted|cancel/.test(low(r.status)) && !(r.auto === true && low(r.status) === 'draft') && arr(r.lines).some(function(L){ return low(L.status) !== 'denied' && low(L.name) === low(person) && arr(L.comm && L.comm.jobs).some(function(j){ return s(j.job) === s(jobId) && Math.abs(n2(j.amount)) > 0.004; }); }); })[0] || null;
}
/* patch PAYREL: the same pay on two payrolls. run = the one about to be approved; runs = all. Who is on another APPROVED payroll of the same payday or the
   same days with the same kind of pay → [{ name, what, run, payDate }]. A bonus, a reimbursement or a correction may come twice; hours from the clock
   already leave out paid days. */
function twice(run, runs, only){
  var out = [], pd = d10(run && (run.payDate || run.payday)), a = d10(run && run.from), b = d10(run && run.to);
  function live(L){ return L && low(L.status) !== 'denied' && n2(L.gross) > 0; }
  function kinds(L){ var P = arr(L.grossParts), pt = low(L.payType), k = {}; P.forEach(function(p){ var l = s(p.label); if (/^salary/i.test(l)) k.salary = 1; else if (/^commission/i.test(l)) k.commission = 1; else if (/^day rate/i.test(l)) k.days = 1; });
    if (!P.length) { if (pt === 'salary' || pt === 'salary_commission') k.salary = 1; if (pt === 'commission') k.commission = 1; if (pt === 'day_rate') k.days = 1; }
    if (n2(L.hours) + n2(L.otHours) > 0 && pt === 'hourly') k.hours = 1; return k; }
  arr(run && run.lines).forEach(function(L, i){
    if (!live(L) || (only != null && i !== only)) return; var K = kinds(L);
    arr(runs).forEach(function(r){
      if (s(r.id) === s(run.id) || !/^(approved|paid)$/.test(low(r.status)) || r.noBooks || s(r.source) === 'paystub-entry') return;
      var rp = d10(r.payDate || r.payday), ra = d10(r.from), rb = d10(r.to), sameDay = !!pd && rp === pd, days = !!(a && b && ra && rb && ra <= b && rb >= a); if (!sameDay && !days) return;
      arr(r.lines).forEach(function(M){ if (!live(M) || !(s(M.empId) && s(M.empId) === s(L.empId) || low(M.name) === low(L.name))) return; var Q = kinds(M), w = [];
        if (K.salary && Q.salary) w.push('salary'); if (K.days && Q.days && days) w.push('days'); if (K.hours && Q.hours && days && !L.clock) w.push('hours');
        if (K.commission && Q.commission) { var J = arr(L.comm && L.comm.jobs), N = arr(M.comm && M.comm.jobs); if (J.length && N.length ? J.some(function(x){ return N.some(function(y){ return s(x.job) === s(y.job); }); }) && days : true) w.push('commission'); }
        if (w.length && !out.some(function(x){ return x.name === s(L.name); })) out.push({ name: s(L.name), what: w.join(' and '), run: s(r.id), payDate: rp }); });
    });
  });
  return out;
}
function twiceText(list){ return !list || !list.length ? '' : 'Not approved: ' + list.map(function(x){ return x.name + ' (' + x.what + ')'; }).join(', ') + (list.length === 1 ? ' is' : ' are') + ' already on the approved payroll of ' + PDY().nice(list[0].payDate) + '. Nobody is paid twice. Deny this one, or void the other one first.'; }
/* checks a year of ONE check: the 1st / 15th paydays 24, a weekly 1099 run 52, a run of before its own length */
function perYearOf(o){
  o = o || {}; var f = low(o.frequency), a = d10(o.from), b = d10(o.to), pd = d10(o.payDate); if (f === 'weekly') return 52; if (f === FREQ) return PER_YEAR;
  if (pd && pd < FIRST_PAY) return PDY().runPerYear(a, b) || 0;
  if (pd ? PDY().isPayday(pd) : b && b > '2026-12-23') return PER_YEAR;
  return PDY().runPerYear(a, b) || (pd ? PER_YEAR : 0);
}

/* ── PAYBIWEEKLY (owner 12/18): W-2 employees are ALWAYS paid every 2 weeks; weekly pay is for 1099 contractors only ─────────
   The worker type decides (never a name): a 1099 is payType contractor_1099 / 1099, a day-rate person whose day-rate tax is not W-2,
   or employment / workerType / taxType "1099". Everyone else (hourly, salary, commission, owner draw …) is W-2 for this rule.
   payFreqOf(profile) → 'biweekly' | 'weekly' (1099 only); an old W-2 record set to weekly is treated as every 2 weeks. */
function is1099(p){
  p = p || {}; var pt = low(p.payType);
  if (pt === 'contractor_1099' || pt === '1099') return true;
  if (pt === 'day_rate' && low(p.dayTax) !== 'w2') return true;
  return low(p.employment) === '1099' || /1099/.test(low(p.workerType)) || low(p.taxType) === '1099';
}
function rawFreq(p){ p = p || {}; return low(p.period || p.frequency || p.payFreq).replace(/[^a-z]/g, ''); }
function allowedFreqs(p){ return is1099(p) ? ['weekly', 'biweekly'] : ['biweekly']; }
/* the word 'biweekly' on a person = "with the payroll" (kept: an old page left open rewrites any other word); the count comes from the calendar */
function payFreqOf(p){ var f = rawFreq(p); return (f === 'weekly' && is1099(p)) ? 'weekly' : 'biweekly'; }
/* a W-2 record that says weekly (or anything but every 2 weeks) → every 2 weeks. Returns true when it changed the record. */
function fixFreq(p){
  if (!p || typeof p !== 'object' || is1099(p)) return false;
  var ch = false;
  ['period', 'frequency'].forEach(function(k){ if (p[k] != null && s(p[k]) !== '' && low(p[k]) !== 'biweekly') { p[k] = 'biweekly'; ch = true; } });
  if (!s(p.period)) { p.period = 'biweekly'; }
  if (ch) p.w2WeeklyFixed = true;
  return ch;
}
/* the whole list: { list (copies), fixed: [names of W-2 records that were weekly] } — the stored list is not touched */
function normalizeFreqs(list){
  var fixed = [];
  var out = arr(list).map(function(p){ var c = Object.assign({}, p), was = rawFreq(p); if (fixFreq(c) && was === 'weekly') fixed.push(s(p.name) || s(p.userId) || s(p.id)); return c; });
  return { list: out, fixed: fixed };
}
/* checks a year of a run: its own word or pay date (perYearOf); from its dates alone 7 days → 52, 14 → 26 as before, else 0 */
function runPerYear(from, to, which, payDate){ return which || payDate ? perYearOf({ from: from, to: to, frequency: which && typeof which === 'object' ? which.frequency : which, payDate: payDate }) : PDY().runPerYear(from, to); }

/* ── hours: regular vs overtime per work week (the page's hoursFor / weekSplit rules, PAYEM + CERTROLE) ─────────────── */
function minutes(t){ var a = s(t).split(':'); return (+a[0] || 0) * 60 + (+a[1] || 0); }
function X(){ return root ? root._gcPayExactCore : require('./payexact.js'); }   /* patch PAYEXACT: the one payroll rule reads every punch */
function rowHours(r){ var x = X().read(r || {}); return x.state === 'ok' ? x.mins / 60 : 0; }
function weekSplit(total, emerg, otAfter){
  total = Math.max(0, n2(total)); otAfter = n2(otAfter) || 40;
  var em = Math.min(total, Math.max(0, n2(emerg))), over = Math.max(0, total - otAfter), prem = Math.min(total, em + over);
  return { total: r2(total), straight: r2(total - prem), em: r2(em), ot: r2(prem - em), premium: r2(prem), over: r2(over) };
}
/* one person's time-clock rows in a period → { reg, ot (all 1.5× hours), em, otOnly, cls, total, weeks, open } — patch PAYEXACT: the one payroll rule */
function hours(sc, rows, from, to, otAfter){
  var h = X().hours({ rows: rows, from: from, to: to, weekStartDay: dow(workweekOf(sc, from)), otAfter: otAfter }), cls = h.cls;
  return { reg: r2(h.total - h.ot - cls), cls: cls, ot: h.ot, em: h.em, otOnly: h.otOnly, total: h.total, open: h.open.length + h.needs.length,
    weeks: h.weeks.map(function(w){ return { week: w.week, total: w.total, reg: r2(w.total - w.ot - w.cls), cls: w.cls, ot: w.ot, em: w.em, otOnly: w.otOnly }; }) };
}
/* the rate in effect on a day (prof.rateHistory: the newest rate is on the profile). Hourly pay uses the rate of each day worked (payexact.js); a salary the one of the period's last day */
function rateAsOf(prof, field, date){
  var cur = n2(prof && prof[field]), d = d10(date), hist = arr(prof && prof.rateHistory);
  var later = hist.filter(function(e){ return e.field === field && s(e.effective).slice(0, 10) > d; }).sort(function(a, b){ return s(a.effective).localeCompare(s(b.effective)); });
  return later.length ? n2(later[0].from) : cur;
}

/* ── 6. forgotten clock-out ──────────────────────────────────────────────────────────────────────────────────── */
/* entry { date, clockIn }, lastAct (minute of the person's last CRM activity that day, or null), today, nowMin, idleMin →
   null (nothing yet) | { out: '17:00', flag: 'auto_5pm', why } | { flagOnly: 'late_in' | 'worked_late', why } */
function forgotOut(e, lastAct, today, nowMin, idleMin){
  var day = d10(e && e.date); if (!day) return null;
  var yday = addDays(today, -1); if (day !== today && day !== yday) return null;   /* older days are the office's */
  var past = day < today, inMin = minutes(e.actualIn || e.clockIn);
  idleMin = n2(idleMin) > 0 ? n2(idleMin) : 30;
  if (inMin >= END_MIN) return past ? { flagOnly: 'late_in', why: 'clocked in at / after 5 PM and still clocked in the next morning — never clocked out by the CRM' } : null;
  if (lastAct != null && lastAct >= END_MIN) return past ? { flagOnly: 'worked_late', why: 'CRM activity after 5 PM (last ' + hm(lastAct) + ') and still clocked in the next morning — the office sets the time' } : null;
  if (!past && nowMin < END_MIN + idleMin) return null;   /* wait a little after 5 PM before deciding */
  return { out: '17:00', flag: 'auto_5pm', why: 'still clocked in after 5 PM with no CRM activity after 5 PM' + (lastAct != null ? ' (last activity ' + hm(lastAct) + ')' : ' (no CRM activity that day)') + ' — clocked out at 5:00 PM' };
}
function hm(min){ min = Math.max(0, Math.min(1439, Math.round(min))); var h = Math.floor(min / 60), m = min % 60; return ((h % 12) || 12) + ':' + pad(m) + ' ' + (h < 12 ? 'AM' : 'PM'); }

/* ── 7. commission: ONE calculator, payable when the customer pays ─────────────────────────────────────────── */
/* the confirmed contract's commission parts (payplan: confirmed, not set aside, not "check", no open question) */
function contractComms(versions, payplan, onDate){
  if (!payplan || !arr(versions).length) return [];
  var p = payplan.planAt ? payplan.planAt(versions, onDate) : null;
  return arr(p && p.comps).filter(function(c){ return /commission/.test(s(c.type)) && (payplan.usable ? payplan.usable(c, c._v) : !!c.confirm); });
}
/* which source a person's commission comes from */
function commissionSource(versions, payplan, onDate){ return contractComms(versions, payplan, onDate).length ? 'contract' : 'job_pay_structure'; }
/* the company rule applied to a contract part: whatever the paper says about WHEN it is earned, it is PAID as the customer pays */
function companyTiming(c){
  var p = Object.assign({}, (c && c.params) || {}), e = low(p.earned), pw = low(p.pay_when);
  if (pw === 'paid_in_full') return c;   /* "paid once the customer has paid in full" is already a customer-pays rule — kept as written */
  if (e === 'signed' || e === 'completed' || (pw && pw !== 'collected' && pw !== 'paid_in_full')) { p.contract_earned = p.earned; p.earned = 'collected'; p.pay_when = 'collected'; }
  return Object.assign({}, c, { params: p, companyRule: e === 'signed' || e === 'completed' });
}
function contractNote(c){
  var e = low(c && c.params && (c.params.contract_earned || c.params.earned));
  return e === 'completed' || e === 'signed' ? 'This contract says commission is earned when the job is ' + (e === 'signed' ? 'signed' : 'completed') + '. ' + COMPANY_RULE : '';
}
/* the plan versions with the company timing rule applied to every commission part (what payplan.calc is given) */
function withCompanyRule(versions){
  return arr(versions).map(function(v){ return Object.assign({}, v, { components: arr(v.components).map(function(c){ return /commission/.test(s(c.type)) ? companyTiming(c) : c; }) }); });
}
/* job pay structure (no confirmed contract): (billed − overhead % − costs) × split %, default 15 / 40, PAYABLE when the customer has paid
   (every client invoice paid and the contract fully billed) — being 100% complete is no longer required (owner 12/14, decision 7) */
function jobStructure(o){
  /* patch COMMDEF15 (owner 12/17): nothing saved → the company default — own leads (o.own) 15 % overhead / 50 % to the PM, GrayCo leads 15 / 40 */
  var revenue = n2(o.revenue), costs = n2(o.costs), oh = o.overhead != null && o.overhead !== '' ? n2(o.overhead) : 15, sp = o.split != null && o.split !== '' ? n2(o.split) : (o.own === true ? 50 : 40);
  var profit = revenue - revenue * oh / 100 - costs, pay = r2(Math.max(0, profit * sp / 100));
  var ready = commissionPayable(o);
  return { pay: pay, profit: r2(profit), ready: ready, overhead: oh, split: sp,
    why: sp + '% × (' + money(revenue) + ' billed − ' + oh + '% overhead − ' + money(costs) + ' costs) = ' + money(pay) + (ready ? ' — customer has paid' : ' — waiting on the customer’s payment') };
}
function commissionPayable(o){ return !!(o && o.allPaid && o.fullyBilled && o.unlocked !== false); }
/* the ONE entry point: { source, lines: [{ job, amount, why }], total, notes } for a person and period */
function commissionPlan(input){
  input = input || {}; var src = commissionSource(input.versions, input.payplan, input.to), out = { source: src, lines: [], pending: [], notes: [], total: 0, waiting: [], waitingTotal: 0 };
  var gate = input.pmGate !== false;   /* PMCLOSEOUT */
  if (src === 'contract') {
    var g = gate ? gateJobs(input.jobs) : { jobs: input.jobs, held: [] }, ga = gate ? gateJobs(input.allJobs || input.jobs) : { jobs: input.allJobs };
    var res = input.payplan.calc(withCompanyRule(input.versions), { from: input.from, to: input.to, payDate: input.payDate, jobs: g.jobs, allJobs: ga.jobs }, { frequency: FREQ, weekOf: input.weekOf });
    out.lines = arr(res.lines).filter(function(l){ return /commission|clawback|holdback|draw/.test(s(l.type)); }).map(function(l){ return { job: s(l.job), amount: r2(l.amount), why: s(l.why) }; });
    out.pending = arr(res.pending); out.notes = arr(res.notes).map(String);
    contractComms(input.versions, input.payplan, input.to).forEach(function(c){ var n = contractNote(c); if (n && out.notes.indexOf(n) < 0) out.notes.push(n); });
    if (g.held.length) {   /* what the held money would pay (collected from PM_GATE_START to the end of this period) — shown, not paid */
      var only = g.held.map(function(j){ return Object.assign({}, j, { roles: ['pm'] }); });
      var hr = input.payplan.calc(withCompanyRule(input.versions), { from: PM_GATE_START < input.to ? PM_GATE_START : input.from, to: input.to, payDate: input.payDate, jobs: only, allJobs: only }, { frequency: FREQ, weekOf: input.weekOf });
      var by = {}; arr(hr.lines).filter(function(l){ return /commission/.test(s(l.type)); }).forEach(function(l){ by[s(l.job)] = r2((by[s(l.job)] || 0) + n2(l.amount)); });
      g.held.forEach(function(j){ if (by[j.id] > 0) out.waiting.push({ job: s(j.id), name: s(j.name), amount: by[j.id], why: WAIT_PM }); });
    }
  } else {
    arr(input.structureJobs).forEach(function(j){
      var x = jobStructure(j); if (!x.ready || !(x.pay > 0)) return;
      if (j.alreadyPaid) return;
      var pd = d10(j.paidInFullAt), at = d10(j.pmCloseoutAt), gated = gate && j.pmGate !== false && (!pd || pd >= PM_GATE_START);
      if (gated && !at) { out.waiting.push({ job: s(j.id), name: s(j.name), amount: x.pay, why: WAIT_PM }); return; }
      var when = gated && at && (!pd || at > pd) ? at : pd;
      if (when && (when < input.from || when > input.to)) return;
      out.lines.push({ job: s(j.id), amount: x.pay, why: s(j.name) + ': ' + x.why + (gated && at ? ' — PM closed out ' + at : '') });
    });
  }
  out.total = r2(out.lines.reduce(function(t, l){ return t + n2(l.amount); }, 0));
  out.waitingTotal = r2(out.waiting.reduce(function(t, l){ return t + n2(l.amount); }, 0));
  if (out.waiting.length) out.notes.push('⏳ ' + WAIT_PM + ': ' + out.waiting.map(function(w){ return (w.name || w.job) + ' ' + money(w.amount); }).join(', ') + ' — not on this check (the job’s PM closes it out by hand)');
  return out;
}

/* ── 8. PMCLOSEOUT: the PM's manual closeout gates the PM's job pay; the job is Complete (final) only after it ─────────────── */
var PM_GATE_START = '2026-12-14';   /* money collected before this day was paid under the old rule (never held back or paid twice) */
var WAIT_PM = 'Waiting on PM closeout';
var DONE_RX = /^(complete|completed|closed|closed out|closed-out|done|final)$/i;
function isDone(st){ return DONE_RX.test(s(st)); }
function pmNameOf(p){ return s(p && (p.pm || p.pmName)); }
/* the job's assigned PM is this user (by the job's PM fields: id / e-mail, or the PM name) */
function isJobPm(u, p){
  if (!u || !p) return false; var e = low(u.email), id = low(u.id), nm = low(u.name);
  function is(v){ v = low(v); return !!v && (v === e || v === id); }
  return is(p.pmEmail) || is(p.pmId) || is(p.pmUserId) || (!!nm && (low(p.pm) === nm || low(p.pmName) === nm));
}
/* patch CLOSEPHONE: who may close out as the job's PM: the CRM's one rule for "is a PM" (pickroles.js kinds: role, profile or second role; the PM
   pickers and the bid site use it too), plus the Insurance PM and the Roofing Manager (positions-core.js "jobs.close"). An assistant, a
   superintendent, a foreman or a supervisor never, whatever else is written in the role. One rule for the press, the confirm and the card; anybody
   else: an admin or the office closes the job. A role an admin made comes in as the role it works like (pmcloseout.js roleOf). */
var CLOSE_NO = "Only the job's project manager, the office or an admin can close this job. Ask the office.";
var NOT_PM = /\bassis|\basst\b|\bapm\b|super|foreman/, ALSO_PM = /^(senior )?insurance( restoration)?( manager)?$|^roofing manager$/;
function pickRoles(){
  if (root && root._gcPickRoles) return root._gcPickRoles;
  if (typeof require !== 'function') return null;
  try { return require('./pickroles.js'); } catch (e) {}
  try { var up = './netlify/functions/_lib/pickroles.js'; return require(up); } catch (e) { return null; }
}
function roleWords(r){ return low(r).replace(/\./g, '').replace(/_+/g, ' ').replace(/\s+/g, ' ').trim(); }
function pmRole(u){
  if (!u || typeof u !== 'object') u = { role: u };
  var K = pickRoles(), main = roleWords(u.role), more = [u.role2, u.profile].map(roleWords).map(function(x){ return NOT_PM.test(x) ? '' : x; });
  if (!K || NOT_PM.test(main)) return false;
  return ALSO_PM.test(main) || K.kinds({ role: main, role2: more[0], profile: more[1] }).pm === true;
}
function closerPm(u, p){ return isJobPm(u, p) && u.noClose !== true && pmRole(u); }
/* the PM's closeout date ('' = not closed out). Only a PM press / confirm, or an Admin's waiver, counts — never an automation. */
function pmCloseoutAt(p){
  var c = p && p.pmCloseout; if (!c || typeof c !== 'object' || c.auto === true || c.undone) return '';
  if (c.how !== 'pm' && c.how !== 'waived' && c.how !== 'staff' && c.how !== 'paid') return '';   /* STAFFCLOSE (owner 12/15): an admin / the office may close out any job; PAIDCHECKS (owner 12/19): paid in full closes it out */
  return d10(c.at);
}
/* patch OWEONCE: the day the PM's job pay counts from: the turn-in day an admin or the office typed on the job, else the closeout. The gate stays: no closeout = '' */
function payTurnInAt(p){ var at = pmCloseoutAt(p), t = p && p.commTurnedIn, d = t && /^\d{4}-\d\d-\d\d$/.test(s(t.date)) ? s(t.date) : ''; return at && d ? d : at; }
/* the closeout checklist from facts the page / server gathers about one job:
   { invoices: n, unpaid: [names], retainageHeld: $, billsUnpaid: [names], contractSigned: bool, cosUnsigned: [names], lienNeeded: bool,
     lienOnFile: bool, closeoutDocs: bool, inspectionTracked: bool, inspectionClosed: bool, punchOpen: n } */
/* patch CLOSEPHONE: no-charge work: no contract price, no invoice, no approved change order with an amount — and only when the invoice and
   change-order lists were really read (f.listsRead; an empty list on a slow phone is not "nothing to bill") */
function looksFree(f){ var m = f && f.money; return !!m && m.ok === true && !(n2(m.contractTotal) > 0) && !(n2(m.billed) > 0) && !(n2(f.invoices) > 0) && !signedWork(f); }
/* signed (an estimate or a contract) is never no-charge, also with the contract price still empty */
function signedWork(f){ return !!f && (f.signed === true || n2(f.signedAmt) > 0); }
function noCharge(f){ return looksFree(f) && f.listsRead === true && !(n2(f.money.coTotal) > 0) && !(n2(f.money.coWaiting) > 0) && !(n2(f.coMoney) > 0); }
function closeoutChecklist(f){
  f = f || {}; var un = arr(f.unpaid && f.unpaid.map ? f.unpaid.map(function(x){ return typeof x === 'object' ? x : { name: x }; }) : []).map(function(x){ return s(x.name); });
  var bills = (Array.isArray(f.billsUnpaid) ? f.billsUnpaid : []).map(s), cos = (Array.isArray(f.cosUnsigned) ? f.cosUnsigned : []).map(s);
  var L = [
    /* patch CLOSEPHONE: no contract price and no invoice = no-charge / warranty work (owner 12/19): nothing to wait for; with a contract price it still waits (COMPLETE GATE) */
    { k: 'paid', req: true, l: !(n2(f.invoices) > 0) && noCharge(f) ? 'Nothing to bill (no contract price, no invoice)' : 'Every customer invoice paid in full', ok: (n2(f.invoices) > 0 || noCharge(f)) && !un.length, why: !(n2(f.invoices) > 0) ? (noCharge(f) ? '' : 'no customer invoice on the job yet') : un.length ? un.length + ' not paid: ' + un.slice(0, 4).join(', ') : '' },
    { k: 'retainage', req: true, l: 'Retainage released and collected', ok: !(n2(f.retainageHeld) > 0.005), why: n2(f.retainageHeld) > 0.005 ? money(f.retainageHeld) + ' retainage still held' : '' },
    { k: 'bills', l: 'Every sub / vendor bill paid', ok: !bills.length, why: bills.length ? bills.length + ' not paid: ' + bills.slice(0, 4).join(', ') : '' },
    { k: 'contract', l: 'Signed contract on file', ok: !!f.contractSigned, why: f.contractSigned ? '' : 'no signed contract on the job' },
    { k: 'cos', l: 'Every change order signed', ok: !cos.length, why: cos.length ? cos.length + ' not signed: ' + cos.slice(0, 4).join(', ') : '' }
  ];
  if (f.lienNeeded) L.push({ k: 'lien', l: 'Lien waivers this job needs', ok: !!f.lienOnFile, why: f.lienOnFile ? '' : 'the job needs lien waivers — none on file' });
  L.push({ k: 'docs', l: 'Closeout / warranty papers on file', ok: !!f.closeoutDocs, why: f.closeoutDocs ? '' : 'no closeout checklist or warranty paper on the job (📦 Closeout docs)' });
  if (f.inspectionTracked) L.push({ k: 'inspection', l: 'Final inspection / permit closed', ok: !!f.inspectionClosed, why: f.inspectionClosed ? '' : 'the permit / final inspection is not closed' });
  L.push({ k: 'punch', l: 'Punch list done', ok: !(n2(f.punchOpen) > 0), why: n2(f.punchOpen) > 0 ? n2(f.punchOpen) + ' punch item(s) open' : '' });
  return L;
}
/* patch CUSTTEXT3 COMPLETE GATE (owner 12/17: "it's only marked completed once everything is paid and complete — no matter what, it will
   not be complete until it's paid"): the money on one job. invs / cos: the CRM's invoice and change-order lists (any job; filtered here).
   Customer invoices only; void / cancelled / archived / deleted ones never count; a draft is neither billed nor owed.
   Contract total = the contract + approved / signed change orders; billed = the customer invoices' amounts.
   → { ok, unpaidAmt, unpaidCount, unbilled, contractTotal, billed, msg } — ok false means the job may not become Completed. */
var M_VOID = /void|cancel|archiv|delet|declin|reject|written.?off/i, M_DRAFT = /draft|review|pending approval/i, M_PAID = /^(paid|paid in full|closed)$/i;
function custInv(i){ var ty = low(i.type); return !i.vendor && !i.sub && !i.subId && (ty === 'client' || ty === 'customer' || ty === 'invoice' || !ty); }
function invAmt(i){ return n2(i.amt != null ? i.amt : i.amount != null ? i.amount : i.total); }
/* patch MONEYFLOW: what was received — the rule of /onesource-core.js inv.got written out (this file stands alone; tools/tests/test_MONEYFLOW_fn.mjs
   checks both give the same number): the payment rows (a voided / bounced one does not count), else the total kept on the invoice */
function invPaidAmt(i){
  var a = invAmt(i), all = arr(i.payments), sum = 0; if (i.paid === true) return a;
  all.forEach(function(x){ if (x.deleted === true || x.voided === true || /void|bounced|reversed|failed|returned|declined/.test(low(x.status))) return; sum += n2(x.amount != null && x.amount !== '' ? x.amount : x.amt); });
  sum = Math.round(sum * 100) / 100; var has = i.openBalance != null && i.openBalance !== '', ob = n2(i.openBalance), ap = n2(i.amountPaid);
  if (all.length) return ap > sum && has && Math.abs(ap + ob - a) < 0.01 ? ap : sum;
  var p = Math.max(ap, n2(i.paidAmount), n2(i.partialPaid), n2(i.paidAmt), n2(i.received), typeof i.paid === 'number' ? i.paid : 0); if (p > 0) return Math.min(p, a);
  return has && ob >= 0 && ob < a ? a - ob : 0;
}
/* patch SIGNFIRST (owner 12/28): a change order is in the job's total when the customer signed it, or it is billed already (/signfirst-core.js) */
function coIn(c, p, invs, cos){ var R = typeof window !== 'undefined' && window && window._gcSignFirstCore; if (!R && typeof require === 'function') { try { R = require('./signfirst-core.js'); } catch (e) { R = null; } }
  return R ? R.coCounts(c, { invs: Array.isArray(invs) ? invs : [], job: p, cos: cos }) : /^(approved|signed|executed|paid|complete|completed)$/i.test(s(c.status)) || !!c.signedAt || c.signed === true; }
function moneyOpen(p, invs, cos){
  p = p || {}; var pid = s(p.id), unpaidAmt = 0, unpaidCount = 0, billed = 0, real = 0;
  arr(invs).forEach(function(i){
    if (s(i.pid || i.projectId || i.jobId) !== pid || !custInv(i) || i.archived || i.deleted || i._deleted || M_VOID.test(s(i.status))) return;
    if (M_DRAFT.test(s(i.status))) return;
    var a = invAmt(i); billed += a; if (!s(i.fromPayment)) real++;   /* patch ACCTANS: not an invoice made from a payment */
    if (M_PAID.test(s(i.status))) return;
    var bal = a - invPaidAmt(i); if (bal > 0.005) { unpaidAmt += bal; unpaidCount++; }
  });
  var coT = 0, coW = 0, seen = {};
  arr(cos).forEach(function(c){ var k = s(c.id); if (s(c.pid || c.projectId) !== pid || (k && seen[k]) || c.archived || c.deleted) return; if (k) seen[k] = 1;
    var a = n2(c.amt != null ? c.amt : c.amount); if (coIn(c, p, invs, cos)) coT += a; else if (/^approved$/i.test(s(c.status))) coW += a; });
  var contract = n2(p.contract || p.contractAmount), total = contract > 0 ? contract + coT : 0, unbilled = total > 0 ? Math.max(0, total - billed) : 0;
  unpaidAmt = r2(unpaidAmt); unbilled = r2(unbilled) > 0.5 ? r2(unbilled) : 0;
  var parts = [];
  if (unpaidCount) parts.push(money(unpaidAmt) + ' still unpaid on ' + unpaidCount + ' invoice' + (unpaidCount === 1 ? '' : 's'));
  if (unbilled) parts.push(money(unbilled) + ' of the contract not billed yet');
  return { ok: !parts.length, unpaidAmt: unpaidAmt, unpaidCount: unpaidCount, unbilled: unbilled, contractTotal: r2(total), coTotal: r2(coT), coWaiting: r2(coW), billed: r2(billed), onlyDeposits: billed > 0 && !real && !(total > 0), msg: parts.length ? 'Can\u2019t complete yet \u2014 ' + parts.join(' and ') : '' };
}
function closeoutMissing(f){ return closeoutChecklist(f).filter(function(x){ return !x.ok; }); }
/* CLOSEOUT2 (owner 12/17): only the money stops a closeout — every customer invoice paid and retainage collected (req). Everything
   else on the list is encouraged, shown as ticks, never required. */
function closeoutBlocking(f){ return closeoutMissing(f).filter(function(x){ return x.req === true; }); }
/* the closeout papers the PM is encouraged to get (ticks, never required). f.papers: { warranty, completion, photos, lien, permit } (true = on file) */
var CO_PAPERS = [['warranty', 'Warranty certificate'], ['completion', 'Certificate of completion'], ['photos', 'Final photos'], ['lien', 'Lien waivers'], ['permit', 'Permit final']];
function closeoutPapers(f){ var pp = (f && f.papers) || {}; return CO_PAPERS.map(function(x){ return { k: x[0], l: x[1], ok: !!pp[x[0]], enc: true }; }); }
/* the job's closeout stage (status names the owner uses) */
function jobStage(p, f){
  p = p || {}; var miss = f ? closeoutMissing(f) : [], pc = pmCloseoutAt(p), pm = pmNameOf(p) || 'the PM';
  if (pc && isDone(p.status)) return { k: 'final', label: 'Complete (final)', note: p.pmCloseout.how === 'waived' ? 'PM closeout waived by ' + s(p.pmCloseout.by) + ' ' + pc + (p.pmCloseout.reason ? ' — ' + s(p.pmCloseout.reason) : '') : (s(p.pmCloseout.how) === 'paid' ? 'Closed out by itself: paid in full' : 'Closed out by ' + s(p.pmCloseout.by || pm)) + ' ' + pc + (s(p.pmCloseout.noCharge) ? ' — no charge: ' + s(p.pmCloseout.noCharge) : ''), missing: [] };
  if (isDone(p.status) && !pc) return { k: 'legacy', label: 'Complete (no PM closeout on file)', note: pm + ' has not confirmed the closeout — the PM’s pay for this job waits on it', missing: miss };
  var blk = miss.filter(function(x){ return x.req === true; });   /* CLOSEOUT2: only the money holds the closeout */
  if (blk.length && (p.closeoutReady || p.closeoutWaiting || n2(p.pct) >= 100)) return { k: 'waiting', label: 'Closeout — waiting on: ' + blk.map(function(x){ return x.l; }).join(' · '), missing: miss };
  if (p.closeoutReady && !blk.length) return { k: 'waiting_pm', label: 'Closeout — waiting on ' + pm + ' to close out', note: 'Checked by ' + s(p.closeoutReady.by) + ' ' + d10(p.closeoutReady.at) + ' — ' + pm + ' still needs to confirm the closeout to be paid', missing: [] };
  if (n2(p.pct) >= 100) return { k: 'work_done', label: 'Work done (100 %) — not Complete', missing: miss };
  return { k: 'open', label: s(p.status) || 'Open', missing: miss };
}
/* patch JOBTRAIL (owner 12/28: "there has to be a trace for it to be approved as final" · "he can't finish job and turn in without all expenses checked"):
   f.trail = jobtrail-core.js hold(): what is missing. After the money, before anything is written; "Close out anyway" does not pass it. Only an
   Admin's reason (trailWaive) or, for a job from before the start, the office's one tap (trailOlder) lifts it: both are already in the hold. */
function trailNo(p, f, free){ var h = f && (free && f.trailFree && /warrant|no.?charge|call.?back|good.?will|courtesy|\bfree\b|\bredo\b|touch.?up|donat/i.test(s(f.whyFree)) ? f.trailFree : f.trail); return h && h.ok === false && !isDone(p && p.status) ? { ok: false, trail: h, msg: h.say } : null; }
function logLine(p, line){ return arr(p && p.closeoutLog).concat([line]).slice(-50); }
/* ✅ Complete pressed. who: { name, id, email, admin, office } (the signed-in person), facts as closeoutChecklist, now ISO.
   → { ok, final, patch, missing, msg }. Only the job's PM's press makes it Complete (final); an admin / office press after the checklist
   passes records closeoutReady and leaves the job "Closeout — waiting on <PM>". */
function pressComplete(p, who, f, now, force){
  p = p || {}; who = who || {}; now = s(now) || new Date().toISOString();
  var pm = closerPm(who, p), may = pm || who.admin === true || who.office === true, by = s(who.name) || low(who.email);
  if (!may) return { ok: false, refused: true, msg: CLOSE_NO };
  if (pmCloseoutAt(p) && isDone(p.status)) return { ok: true, final: true, already: true, patch: null, msg: 'Already Complete (final).' };
  if (f && f.money && f.money.ok === false && !isDone(p.status)) return { ok: false, money: f.money, msg: f.money.msg };   /* COMPLETE GATE: never while money is open — not even "Close out anyway" (a job already Completed keeps its status; its PM may still confirm the closeout) */
  /* patch CLOSEPHONE: no-charge work: one short reason, kept with the name and the day */
  var free = noCharge(f) && !isDone(p.status), why = s(f && f.whyFree).slice(0, 60); if (free && why.length < 3) return { ok: false, needWhy: true, msg: 'Type why it was no charge (for example: warranty), then tap Close out job again.' };
  var tn = trailNo(p, f, free); if (tn) return tn;   /* patch JOBTRAIL */
  var miss = closeoutMissing(f), blk = miss.filter(function(x){ return x.req === true; }), staff = !pm && (who.admin === true || who.office === true);   /* CLOSEOUT2: blk = what stops it (the money) */
  /* STAFFCLOSE (owner 12/15: "admin can closeout anything they want … office can closeout too"): an admin / the office closes out any
     job — the checklist passing, or "Close out anyway" (force) with what was still open logged; the PM closes out their own */
  if (staff && (!blk.length || force === true)) {
    var dayS = memDay(now), roleS = who.admin ? 'admin' : 'office', openS = miss.map(function(x){ return x.l; });
    return { ok: true, final: true, patch: { status: 'completed', completionDate: p.completionDate || dayS, completedAt: p.completedAt || now, completedBy: by, completedById: s(who.id), completedByRole: roleS,
      pmCloseout: { how: 'staff', noCharge: free ? why : undefined, role: roleS, at: now, by: by, byId: s(who.id), byEmail: low(who.email), forced: blk.length ? true : undefined, open: miss.length ? openS : undefined }, closeoutWaiting: null, closeoutAsk: null,
      closeoutLog: logLine(p, { at: now, by: by, what: 'closed out by ' + roleS + ' — ✅ Complete (final)' + (free ? ' — no charge: ' + why : '') + (miss.length ? '; still open: ' + openS.join(', ') : '') }) },
      msg: '✅ Complete — closed out by ' + by + (miss.length ? ' (still open: ' + openS.join(', ') + ')' : '') + '.' };
  }
  if (blk.length) return { ok: false, missing: miss, blocking: blk, patch: { closeoutWaiting: { at: now, by: by, missing: miss.map(function(x){ return x.l; }) }, closeoutLog: logLine(p, { at: now, by: by, what: 'pressed ✅ Close out job — waiting on: ' + blk.map(function(x){ return x.l; }).join(', ') }) },
    msg: 'Not complete yet — waiting on: ' + blk.map(function(x){ return x.l + (x.why ? ' (' + x.why + ')' : ''); }).join('; ') };
  if (pm) {
    var day = memDay(now);
    return { ok: true, final: true, patch: { status: 'completed', completionDate: p.completionDate || day, completedAt: p.completedAt || now, completedBy: by, completedById: s(who.id), completedByRole: 'pm',
      pmCloseout: { how: 'pm', noCharge: free ? why : undefined, at: now, by: by, byId: s(who.id), byEmail: low(who.email), open: miss.length ? miss.map(function(x){ return x.l; }) : undefined }, closeoutWaiting: null, closeoutLog: logLine(p, { at: now, by: by, what: 'PM closed out the job — ✅ Complete (final)' + (free ? ' — no charge: ' + why : '') + (miss.length ? '; not on file (encouraged): ' + miss.map(function(x){ return x.l; }).join(', ') : '') }) }, msg: '✅ Complete — closed out by ' + by + '.' };
  }
  return { ok: true, final: false, patch: { closeoutReady: { at: now, by: by, byId: s(who.id), role: who.admin ? 'admin' : 'office' }, closeoutWaiting: null,
    closeoutLog: logLine(p, { at: now, by: by, what: 'checklist passed — waiting on ' + (pmNameOf(p) || 'the PM') + ' to close out' }) },
    msg: 'Checklist passed. Completed by ' + by + ' — ' + (pmNameOf(p) || 'the PM') + ' still needs to confirm the closeout (✅ Confirm my closeout) for the job to be Complete and to be paid.' };
}
/* ✅ Confirm my closeout — the job's PM only (the same as his own ✅ Complete) */
function confirmCloseout(p, who, f, now){
  if (!closerPm(who, p)) return { ok: false, refused: true, msg: CLOSE_NO };
  return pressComplete(p, who, f, now);
}
/* Admin: "PM closeout waived" — only when the job's PM is no longer active; logged; the checklist must still pass */
function waiveCloseout(p, who, f, pmActive, reason, now){
  who = who || {}; now = s(now) || new Date().toISOString();
  if (who.admin !== true) return { ok: false, refused: true, msg: 'Only an admin can waive the PM closeout.' };
  if (pmActive) return { ok: false, refused: true, msg: (pmNameOf(p) || 'The PM') + ' is still active — the PM closes out the job.' };
  if (!s(reason)) return { ok: false, msg: 'Say why the PM closeout is waived (for the log).' };
  if (f && f.money && f.money.ok === false && !isDone(p.status)) return { ok: false, money: f.money, msg: f.money.msg };   /* COMPLETE GATE */
  var tn = trailNo(p, f, false); if (tn) return tn;   /* patch JOBTRAIL */
  var miss = closeoutBlocking(f); if (miss.length) return { ok: false, missing: miss, msg: 'Not complete yet — waiting on: ' + miss.map(function(x){ return x.l; }).join('; ') };   /* CLOSEOUT2: the money only */
  var by = s(who.name) || low(who.email), day = memDay(now);
  return { ok: true, final: true, patch: { status: 'completed', completionDate: p.completionDate || day, completedAt: p.completedAt || now, completedBy: by, completedById: s(who.id), completedByRole: 'admin',
    pmCloseout: { how: 'waived', at: now, by: by, byId: s(who.id), pm: pmNameOf(p), reason: s(reason).slice(0, 300) }, closeoutLog: logLine(p, { at: now, by: by, what: 'PM closeout waived (' + (pmNameOf(p) || 'PM') + ' no longer active): ' + s(reason).slice(0, 300) }) },
    msg: 'PM closeout waived by ' + by + ' — the job is Complete (final).' };
}
/* PAIDCHECKS (owner 12/19: "If jobs are paid in full then job is immediately changed to completed and no close out tabs need to be
   clicked"): the job's customer invoices paid in full → Completed, closed out by "Paid in full" (how 'paid'), on the day the last
   payment came in. One rule for every computer (pmcloseout.js runs it after every invoice save, on load and on the heartbeat).
   p: the job; mo: moneyOpen(p, …); f: { retainageHeld } (optional); lastPay: the newest payment time on its invoices (ISO / day);
   picked: when a person last picked the job's status by hand (ISO, '' = never). → { ok, why, patch, paidDay }.
   Never: archived / cancelled / lost / bid / lead / history jobs, a job already Complete, money still open (or nothing billed), or a
   status a person picked AFTER the last payment (a person's pick is undone only when a new payment comes in after it). */
var PAID_SKIP = /archiv|cancel|lost|dead|declin|^bid|bidding|^lead|estimate|prospect/i;
function paidCloseout(p, mo, f, lastPay, picked, now){
  p = p || {}; now = s(now) || new Date().toISOString();
  if (!p.id || p.archived || p.deleted || p.importedHistory || p.historyOnly || PAID_SKIP.test(s(p.status))) return { ok: false, why: 'not a job this rule touches' };
  if (isDone(p.status)) return { ok: false, why: 'already complete' };
  if (p.acctJob === true) return { ok: false, why: 'a running account stays open' };   /* patch ACCTNOW */
  if (!mo || mo.ok !== true || !(n2(mo.billed) > 0.005)) return { ok: false, why: mo && mo.msg ? mo.msg : 'nothing billed yet' };
  if (mo.onlyDeposits) return { ok: false, why: 'only payments so far and no contract amount — add the contract amount' };   /* patch ACCTANS */
  if (f && n2(f.retainageHeld) > 0.005) return { ok: false, why: money(f.retainageHeld) + ' retainage still held' };
  if (f && f.trail && f.trail.ok === false && f.trail.older !== true) return { ok: false, trail: f.trail, why: f.trail.paidLabel || 'Paid, papers missing' };   /* patch JOBTRAIL: the payment is recorded; the job is Completed as soon as they are there. A job from before goes on as it did */
  var lp = s(lastPay), pk = s(picked);
  if (pk && !(lp && lp > pk)) return { ok: false, why: 'a person picked the status after the last payment', picked: pk };
  /* r294: the Central day of the last payment (a payment at 8 PM Chicago is that day's money, not tomorrow's UTC day) */
  var ct = function(v){ v = s(v); if (!/T\d/.test(v)) return d10(v); var t = Date.parse(v); if (!isFinite(t)) return d10(v);
    try { var c = new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }); if (/^\d{4}-\d{2}-\d{2}$/.test(c)) return c; } catch (e) {} return d10(v); };
  var day = d10(f && f.paidDay) || ct(lp) || ct(now), end = d10(p.completionDate) || day;   /* patch YEARBACK: the day on the check, not the day it was typed in */
  return { ok: true, paidDay: day, patch: { status: 'completed', completionDate: p.completionDate || day, completedAt: p.completedAt || (end < ct(now) ? end + 'T18:00:00.000Z' : now), completedBy: 'Paid in full', completedByRole: 'paid',
    paidInFull: true, paidInFullAt: day, pmCloseout: { how: 'paid', at: day, by: 'Paid in full', pm: pmNameOf(p), stampedAt: now }, closeoutWaiting: null, closeoutAsk: null, closeoutReady: null,
    closeoutLog: logLine(p, { at: now, by: 'Paid in full', what: 'every customer invoice paid in full (' + day + ') — Completed, no closeout tap needed' }) } };
}
/* every save of the jobs list: a job newly set to Complete / Completed / Closed WITHOUT the PM's closeout is put back to what it was
   (pipeline drag, status dropdowns, bulk edits, 100 %, automations, stage sync) and marked closeoutAsk — the PM's to-do.
   prev: { id: status } as last saved. → { list, reverted: [{ id, name, from, to, pm }] } */
function guardSave(prev, list, who, via, now, staff, moneyOf, trailOf){
  prev = prev || {}; now = s(now) || new Date().toISOString(); var reverted = [], blocked = [];
  var out = (Array.isArray(list) ? list : []).map(function(p){
    if (!p || typeof p !== 'object' || !p.id || !isDone(p.status)) return p;
    var was = prev[s(p.id)]; if (was === undefined || isDone(was) || p.importedHistory === true) return p;
    /* COMPLETE GATE (owner 12/17): newly set Complete / Completed / Closed / Done while money is open → put back, whoever / whatever set it
       (status picker, board drag, voice, 100 %, automations, the PM's own closeout, an admin) — jobs already Completed stay as they are */
    var mo = typeof moneyOf === 'function' ? moneyOf(p) : null, tr = null;
    if (!(mo && mo.ok === false) && typeof trailOf === 'function') { tr = trailOf(p); if (tr && tr.ok === false && !(tr.older === true && s(p.pmCloseout && p.pmCloseout.how) === 'paid')) mo = { ok: false, msg: tr.say, trail: tr }; }   /* patch JOBTRAIL: the same for its papers and the expenses check, however it is set */
    if (mo && mo.ok === false) {
      blocked.push({ id: s(p.id), name: s(p.name), from: was, to: s(p.status), msg: mo.msg, money: mo.trail ? null : mo, trail: mo.trail || null });
      var q = Object.assign({}, p, { status: was, completeBlocked: { at: now, by: s(who) || 'the CRM', via: s(via) || 'save', wanted: s(p.status), msg: mo.msg }, updatedAt: now });
      ['completedAt', 'completionDate', 'completedBy', 'completedByRole', 'completedById', '_completedAt', '_manualComplete', 'pmCloseout'].forEach(function(k){ delete q[k]; });
      return q;
    }
    if (pmCloseoutAt(p)) return p;   /* old jobs loaded from QuickBooks history are not new completions */
    /* STAFFCLOSE: an admin / the office setting it Complete themselves (a person's own action, not an automation) closes it out */
    if (staff && typeof staff === 'object' && (staff.role === 'admin' || staff.role === 'office')) return Object.assign({}, p, { completedBy: p.completedBy || s(who), completedByRole: staff.role, completedAt: p.completedAt || now,
      pmCloseout: { how: 'staff', role: staff.role, at: now, by: s(who), byId: s(staff.id), via: s(via) || 'save' }, closeoutAsk: null, closeoutLog: logLine(p, { at: now, by: s(who), what: 'set to “' + s(p.status) + '” by ' + staff.role + ' — closed out' }), updatedAt: now });
    reverted.push({ id: s(p.id), name: s(p.name), from: was, to: s(p.status), pm: pmNameOf(p) });
    return Object.assign({}, p, { status: was, closeoutAsk: { at: now, by: s(who) || 'the CRM', via: s(via) || 'save', wanted: s(p.status) }, updatedAt: now });
  });
  return { list: out, reverted: reverted, blocked: blocked };
}
/* the PM gate on a commission plan's jobs (contract path): collections from PM_GATE_START on are paid on the later of the payment
   and the PM's closeout; with no closeout they are held. → { jobs (shifted), held: [jobs with the held collections] } */
function gateJobs(jobs){
  var held = [];
  var out = arr(jobs).map(function(j){
    if (!Array.isArray(j.roles) || j.roles.indexOf('pm') < 0 || j.pmGate === false) return j;
    var at = d10(j.pmCloseoutAt), hc = [];
    var col = arr(j.collections).map(function(x){ var d = d10(x.date); if (!d || d < PM_GATE_START) return x; if (!at) { hc.push(x); return null; } return d < at ? Object.assign({}, x, { date: at, paidOn: d }) : x; }).filter(Boolean);
    var pf = d10(j.paidInFullAt), pf2 = pf && pf >= PM_GATE_START ? (!at ? '' : (pf < at ? at : pf)) : pf;
    if (!at && hc.length) held.push(Object.assign({}, j, { collections: hc, paidInFullAt: pf }));
    return Object.assign({}, j, { collections: col, paidInFullAt: pf2 });
  });
  return { jobs: out, held: held };
}

/* ── 2 + 3. the frozen ADP snapshot: gross + hours only (no withholding, no net) ──────────────────────────────── */
function part(L, rx){ return r2(arr(L.grossParts).filter(function(p){ return rx.test(s(p.label)); }).reduce(function(t, p){ return t + n2(p.amount); }, 0)); }
function snapRow(L){
  var pt = low(L.payType);
  return { key: s(L.empId || L.userId || L.name), empId: s(L.empId || L.userId), name: s(L.name), payType: pt,
    regHours: pt === 'hourly' ? r2(L.hours) : 0, otHours: pt === 'hourly' ? r2(L.otHours) : 0, rate: r2(L.rate), emHours: r2(L.emHours), clsHours: r2(L.clsHours),
    days: pt === 'day_rate' ? r2(L.dayCount) : 0, dayAmount: pt === 'day_rate' ? part(L, /^Day rate/) : 0,
    salary: part(L, /^Salary/), commission: part(L, /^Commission/), correction: part(L, /^Correction /), rates: pt === 'hourly' && arr(L.rates).length > 1 ? arr(L.rates).map(function(x){ return { rate: r2(x.rate), hours: r2(x.hours) }; }) : [],   /* patch PAYFULL */
    bonus: r2(n2(L.pmBonus) + part(L, /^Bonus$/)), reimbursement: r2(L.reimbursement),
    gross: r2(L.gross), taxType: s(L.taxType), payNote: payNote(L) };
}
/* patch PAYEXACT: what the hours columns cannot say: a correction of a paid week, two rates in one period (the note column of the ADP sheet) */
function payNote(L){
  var out = arr(L.corrections).map(function(c){ return 'Correction ' + s(c.from) + ' to ' + s(c.to) + ': ' + money(c.amount) + ' (in the gross)'; });
  if (arr(L.rates).length > 1) out.push('Two rates: ' + arr(L.rates).map(function(x){ return n2(x.hours).toFixed(2) + ' h at ' + money(x.rate); }).join(', '));
  return out.join('. ');
}
/* the snapshot taken when a run is approved (never rebuilt; a re-approval after an edit takes a new one) */
function snapshot(run){
  run = run || {};
  return { at: s(run.approvedAt) || s(run.updatedAt), runId: s(run.id), approvedBy: s(run.approvedBy), approvedAt: s(run.approvedAt), from: d10(run.from), to: d10(run.to), payDate: d10(run.payDate),
    grossOnly: true, rows: arr(run.lines).filter(function(L){ return L.status !== 'denied'; }).map(snapRow) };
}
/* the approved run for a period (by its dates or its pay date) — newest approval wins */
function approvedRunFor(runs, per){
  return arr(runs).filter(function(r){ return /^(approved|paid)$/.test(s(r.status)) && ((d10(r.from) === per.start && d10(r.to) === per.end) || d10(r.payDate) === d10(per.payDate || per.payday)); })
    .sort(function(a, b){ return s(b.approvedAt).localeCompare(s(a.approvedAt)); })[0] || null;
}
/* patch PAYFULL: every approved run of a period, newest approval first (one check can be approved on its own) */
function ofPeriod(r, per){ return (d10(r.from) === per.start && d10(r.to) === per.end) || d10(r.payDate) === d10(per.payDate || per.payday); }
function approvedRunsFor(runs, per){
  return arr(runs).filter(function(r){ return r && /^(approved|paid)$/.test(s(r.status)) && !r.noBooks && s(r.source) !== 'paystub-entry' && ofPeriod(r, per); })
    .sort(function(a, b){ return s(b.approvedAt).localeCompare(s(a.approvedAt)); });
}
/* who of this period still waits for an approval (their pay is not on the ADP sheet yet) */
function waitingFor(runs, per, have){
  var out = [];
  arr(runs).forEach(function(r){ if (!r || low(r.status) !== 'pending' || !ofPeriod(r, per)) return;
    arr(r.lines).forEach(function(L){ if (!L || low(L.status) === 'denied' || low(L.taxType) === '1099' || /^(contractor_1099|owner_draw)$/.test(low(L.payType)) || !(n2(L.gross) > 0)) return;
      if ((have || {})[low(L.name)] || out.indexOf(s(L.name)) >= 0) return; out.push(s(L.name)); }); });
  return out;
}
/* ADP sheet rows from a snapshot (the shape the ADP hand-off already uses) — the snapshot's numbers, as approved */
function adpRows(snap, cfg){
  cfg = cfg || {}; var fileNos = cfg.fileNos || {};
  return arr(snap && snap.rows).map(function(r){
    var is1099 = r.payType === 'contractor_1099' || r.taxType === '1099';
    var row = Object.assign({}, r, { fileNo: s(fileNos[r.key]), notes: s(r.payNote), include: !(is1099 || r.payType === 'owner_draw'), edit: {}, fromRun: s(snap.runId) });
    if (is1099) row.why = '1099 — paid as a vendor, not through ADP payroll';
    if (r.payType === 'owner_draw') row.why = 'Owner draw — not ADP payroll';
    return row;
  });
}
/* the run was changed after the snapshot (an admin edited it) → re-approve to refresh what goes to ADP */
function snapshotStale(run){ var a = s(run && run.adpSnapshot && run.adpSnapshot.at); return !!a && !!s(run.reopenedForEdit) && s(run.reopenedForEdit) > a; }

/* ── 4. one file per company code ──────────────────────────────────────────────────────────────────────────── */
function companies(cfg){
  var have = arr(cfg && cfg.companies);
  return COMPANIES.map(function(c){ var x = have.find(function(h){ return s(h.id) === c.id; }) || {}; return { id: c.id, name: s(x.name) || c.name, coCode: s(x.coCode) }; })
    .concat(have.filter(function(h){ return h.id && !COMPANIES.some(function(c){ return c.id === h.id; }); }).map(function(h){ return { id: s(h.id), name: s(h.name) || s(h.id), coCode: s(h.coCode) }; }));
}
/* rows (included ones) → { ok, groups: [{ company, coCode, rows }], unmapped: [names], noCode: [company names] } */
function splitByCompany(rows, cfg){
  var cos = companies(cfg), map = (cfg && cfg.companyOf) || {}, groups = {}, unmapped = [], noCode = [];
  arr(rows).forEach(function(r){
    if (!r.include) return;
    var c = cos.find(function(x){ return x.id === s(map[r.key]); });
    if (!c) { unmapped.push(s(r.name) || s(r.key)); return; }
    (groups[c.id] = groups[c.id] || { company: c.name, companyId: c.id, coCode: c.coCode, rows: [] }).rows.push(r);
  });
  Object.keys(groups).forEach(function(k){ if (!groups[k].coCode && noCode.indexOf(groups[k].company) < 0) noCode.push(groups[k].company); });
  var list = Object.keys(groups).map(function(k){ return groups[k]; }).sort(function(a, b){ return a.company.localeCompare(b.company); });
  var why = [];
  if (unmapped.length) why.push('No company picked for: ' + unmapped.join(', ') + ' (Payroll → 🏦 ADP hand-off → ADP file settings → Company per employee).');
  if (noCode.length) why.push('No ADP company code for: ' + noCode.join(', ') + ' (ADP file settings → Companies).');
  return { ok: !unmapped.length && !noCode.length && list.length > 0, groups: list, unmapped: unmapped, noCode: noCode, why: why.join(' ') };
}

/* CONTRACTADMIN (owner 12/14: "Contracts are ADMIN ONLY, they can see pay though"): a commission plan with the contract taken out —
   the amounts per job stay (pay), the contract's words / terms / notes go (the "why" of a contract line quotes its terms). The job pay
   structure (no contract) is not a contract and is kept as it is. jobs: [{ id, name }] for the job names. */
var CONTRACT_HIDDEN = 'Contract on file — admin only';
function payOnly(c, jobs){
  c = c || {}; if (c.source !== 'contract') return c;
  var nm = {}; arr(jobs).forEach(function(j){ if (j && j.id != null) nm[s(j.id)] = s(j.name) || s(j.id); });
  var notes = Array.isArray(c.notes) ? c.notes.map(s) : [], extra = notes.filter(function(n){ return n && n.indexOf(COMPANY_RULE) < 0; }).length;
  return { source: 'contract', contractHidden: true, total: r2(c.total),
    lines: arr(c.lines).map(function(l){ var j = s(l.job); return { job: j, amount: r2(l.amount), why: (nm[j] || j || 'Commission') + ': ' + money(l.amount) + ' (' + CONTRACT_HIDDEN + ')' }; }),
    pending: arr(c.pending).map(function(p){ return { amount: p && p.amount != null ? r2(p.amount) : null, trigger: 'waiting on the customer’s payment' }; }),
    waiting: arr(c.waiting).map(function(w){ var j = s(w.job); return { job: j, name: nm[j] || s(w.name) || j, amount: r2(w.amount), why: WAIT_PM }; }), waitingTotal: r2(c.waitingTotal),   /* PMCLOSEOUT */
    notes: (notes.some(function(n){ return n.indexOf(COMPANY_RULE) >= 0; }) ? [COMPANY_RULE] : [])
      .concat(extra ? [extra + ' contract item(s) need an admin to look (' + CONTRACT_HIDDEN + ')'] : [])
      .concat(notes.filter(function(n){ return n.indexOf(WAIT_PM) >= 0; }).slice(0, 1)) };
}

var API = { REF_DAY: REF_DAY, FREQ: FREQ, LEN: LEN, PER_YEAR: PER_YEAR, END_MIN: END_MIN, COMPANIES: COMPANIES, COMPANY_RULE: COMPANY_RULE,
  commissionWindow: commissionWindow, commissionCheck: commissionCheck, commissionRun: commissionRun, twice: twice, twiceText: twiceText, perYearOf: perYearOf, oldSched: oldSched, FIRST_PAY: FIRST_PAY,   /* patch PAYREL */
  weekly: weekly, defaultAnchor: defaultAnchor, sched: sched, periodAt: periodAt, periodFor: periodFor, periodContaining: periodContaining, workweekOf: workweekOf, draftDue: draftDue,
  rowHours: rowHours, weekSplit: weekSplit, hours: hours, rateAsOf: rateAsOf, forgotOut: forgotOut, hm: hm,
  contractComms: contractComms, commissionSource: commissionSource, companyTiming: companyTiming, contractNote: contractNote, withCompanyRule: withCompanyRule,
  jobStructure: jobStructure, commissionPayable: commissionPayable, commissionPlan: commissionPlan, payOnly: payOnly, CONTRACT_HIDDEN: CONTRACT_HIDDEN,
  snapRow: snapRow, snapshot: snapshot, approvedRunFor: approvedRunFor, approvedRunsFor: approvedRunsFor, waitingFor: waitingFor, adpRows: adpRows, snapshotStale: snapshotStale, companies: companies, splitByCompany: splitByCompany,
  addDays: addDays, dow: dow, money: money,
  is1099: is1099, payFreqOf: payFreqOf, allowedFreqs: allowedFreqs, fixFreq: fixFreq, normalizeFreqs: normalizeFreqs, runPerYear: runPerYear,   /* PAYBIWEEKLY */
  PM_GATE_START: PM_GATE_START, WAIT_PM: WAIT_PM, isDone: isDone, isJobPm: isJobPm, closerPm: closerPm, pmRole: pmRole, pmNameOf: pmNameOf, pmCloseoutAt: pmCloseoutAt, payTurnInAt: payTurnInAt, closeoutChecklist: closeoutChecklist, closeoutMissing: closeoutMissing, closeoutBlocking: closeoutBlocking, closeoutPapers: closeoutPapers, CO_PAPERS: CO_PAPERS,
  jobStage: jobStage, pressComplete: pressComplete, confirmCloseout: confirmCloseout, waiveCloseout: waiveCloseout, guardSave: guardSave, gateJobs: gateJobs, moneyOpen: moneyOpen, looksFree: looksFree, signedWork: signedWork, noCharge: noCharge, paidCloseout: paidCloseout };
if (root) root._gcPayReviewCore = API;
if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : null);
