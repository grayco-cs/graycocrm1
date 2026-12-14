/* netlify/functions/_lib/payreview.js — patch PAYREVIEW (review 7, owner decisions 12/14): payroll & time, ADP pays, the CRM figures.

   ONE file, two homes (like payplan.js / apprrisk.js): node require()s it (_lib/payreview-srv.js, auto-pay.js, autoclockout.js, the test);
   tools/patch_PAYREVIEW.py copies the same text to /payreview-core.js, loaded by index.html → window._gcPayReviewCore.
   Pure: no I/O, no timers, no logging, no dates from the clock (the caller passes "today").

   THE OWNER'S DECISIONS (12/14) this file holds:
   1. PAY FREQUENCY: EVERY 2 WEEKS (biweekly). The cut-off weekday stays (payrollSettings.weekStartDay / payLagDays — default work week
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
      PAYABLE WHEN THE CUSTOMER PAYS — this wins even when a contract says "earned when completed" (contractNote shows a note). */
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
function addDays(d, n){ var x = new Date(ms(d) + n * 864e5); return x.getUTCFullYear() + '-' + pad(x.getUTCMonth() + 1) + '-' + pad(x.getUTCDate()); }
function dow(d){ return new Date(ms(d)).getUTCDay(); }
function between(a, b){ return Math.round((ms(b) - ms(a)) / 864e5); }
function money(v){ var x = r2(v); return (x < 0 ? '-$' : '$') + Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
var DN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

var REF_DAY = '2026-12-14';   /* the day this was built: the default first period is the weekly period that was current then */
var FREQ = 'biweekly', LEN = 14, PER_YEAR = 26;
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
/* sched(payrollSettings) → the company's biweekly schedule */
function sched(set){
  set = set || {}; var w = weekly(set), a = d10(set.payAnchorStart), anchor = a || defaultAnchor(set);
  var ws = dow(anchor), end = (ws + 6) % 7, pay = (end + w.payLagDays) % 7;
  return { freq: FREQ, len: LEN, perYear: PER_YEAR, anchor: anchor, anchorSet: !!a, confirmed: !!a && set.payAnchorConfirmed === true,
    weekStartDay: ws, endDay: end, payLagDays: w.payLagDays, payDay: pay,
    label: 'Every 2 weeks — work weeks ' + DN[ws] + '–' + DN[end] + ', cut-off ' + DN[end] + ' 11:59 PM, paid ' + (w.payLagDays <= 3 ? 'that ' : 'the ') + DN[pay] + (w.payLagDays <= 3 ? '' : ' after'),
    note: !a ? 'First period start not set — using ' + anchor + ' (the period that was current on ' + REF_DAY + '). Confirm with ADP.' : (set.payAnchorConfirmed === true ? '' : 'Confirm the first period start date with ADP.') };
}
function adj(adjust, d){ try { return typeof adjust === 'function' ? (adjust(d) || d) : d; } catch (e) { return d; } }
/* period k (0 = the one starting on the anchor) */
function periodAt(sc, k, adjust){
  var start = addDays(sc.anchor, k * LEN), end = addDays(start, LEN - 1), nominal = addDays(end, sc.payLagDays), payday = adj(adjust, nominal);
  return { id: 'PR_' + start, k: k, start: start, end: end, nominal: nominal, payday: payday, frequency: FREQ, weeks: [start, addDays(start, 7)],
    draftDay: addDays(end, 1), label: start + ' → ' + end, moved: payday !== nominal };
}
/* the period whose hours include a day */
function periodContaining(sc, day, adjust){ return periodAt(sc, Math.floor(between(sc.anchor, d10(day) || sc.anchor) / LEN), adjust); }
/* the run paid on the first pay date on / after a day (the page's _gcPayPeriodFor: "on a Thursday: tomorrow's run") */
function periodFor(sc, day, adjust){
  day = d10(day) || sc.anchor;
  var k = Math.ceil((between(sc.anchor, day) - (LEN - 1) - sc.payLagDays) / LEN), p = periodAt(sc, k, adjust);
  if (p.payday < day) p = periodAt(sc, k + 1, adjust);
  var back = periodAt(sc, k - 1, adjust); if (back.payday >= day) p = back;   /* a pay date moved earlier (holiday) */
  return p;
}
/* the start of the 7-day work week holding a day (overtime is per work week) */
function workweekOf(sc, day){ return addDays(sc.anchor, 7 * Math.floor(between(sc.anchor, d10(day)) / 7)); }
/* the server's draft: 6 AM Central or later on the day after a period's cut-off → that period (else null) */
function draftDue(sc, today, hour, adjust){
  var p = periodContaining(sc, addDays(today, -1), adjust);
  return p.end === addDays(today, -1) && hour >= 6 ? p : null;
}

/* ── hours: regular vs overtime per work week (the page's hoursFor / weekSplit rules, PAYEM + CERTROLE) ─────────────── */
function minutes(t){ var a = s(t).split(':'); return (+a[0] || 0) * 60 + (+a[1] || 0); }
function rowHours(r){
  if (!r || !s(r.clockIn) || !s(r.clockOut)) return 0;
  var m = minutes(r.clockOut) - minutes(r.clockIn); if (m <= 0 && r.emergency) m += 1440; if (m <= 0) return 0;
  var h = m / 60 - (n2(r.breakMins) > 0 ? n2(r.breakMins) / 60 : 0); return h > 0 ? h : 0;
}
function weekSplit(total, emerg, otAfter){
  total = Math.max(0, n2(total)); otAfter = n2(otAfter) || 40;
  var em = Math.min(total, Math.max(0, n2(emerg))), over = Math.max(0, total - otAfter), prem = Math.min(total, em + over);
  return { total: r2(total), straight: r2(total - prem), em: r2(em), ot: r2(prem - em), premium: r2(prem), over: r2(over) };
}
/* one person's time-clock rows in a period → { reg, ot (all 1.5× hours), em, otOnly, cls, total, weeks, open } */
function hours(sc, rows, from, to, otAfter){
  var byWeek = {}, emWeek = {}, clWeek = {}, open = 0;
  arr(rows).forEach(function(r){
    var d = d10(r.date); if (!d || d < from || d > to || r.payroll === false) return;
    if (s(r.clockIn) && !s(r.clockOut)) { open++; return; }
    var h = rowHours(r); if (h <= 0) return;
    var wk = workweekOf(sc, d); byWeek[wk] = (byWeek[wk] || 0) + h;
    if (r.code === 'reqclass' || r.code === 'training') { clWeek[wk] = (clWeek[wk] || 0) + h; return; }
    if (r.emergency) emWeek[wk] = (emWeek[wk] || 0) + h;
  });
  var reg = 0, ot = 0, em = 0, cls = 0, weeks = [];
  Object.keys(byWeek).sort().forEach(function(wk){
    var x = weekSplit(byWeek[wk], emWeek[wk] || 0, otAfter), c = Math.min(r2(clWeek[wk] || 0), x.straight);
    reg += x.straight - c; cls += c; ot += x.premium; em += x.em;
    weeks.push({ week: wk, total: x.total, reg: r2(x.straight - c), cls: r2(c), ot: x.premium, em: x.em, otOnly: x.ot });
  });
  return { reg: r2(reg), cls: r2(cls), ot: r2(ot), em: r2(em), otOnly: r2(ot - em), total: r2(reg + cls + ot), weeks: weeks, open: open };
}
/* the rate in effect on a day (prof.rateHistory: the newest rate is on the profile; a period is paid at its LAST day's rate) */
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
  var revenue = n2(o.revenue), costs = n2(o.costs), oh = o.overhead != null && o.overhead !== '' ? n2(o.overhead) : 15, sp = o.split != null && o.split !== '' ? n2(o.split) : 40;
  var profit = revenue - revenue * oh / 100 - costs, pay = r2(Math.max(0, profit * sp / 100));
  var ready = commissionPayable(o);
  return { pay: pay, profit: r2(profit), ready: ready, overhead: oh, split: sp,
    why: sp + '% × (' + money(revenue) + ' billed − ' + oh + '% overhead − ' + money(costs) + ' costs) = ' + money(pay) + (ready ? ' — customer has paid' : ' — waiting on the customer’s payment') };
}
function commissionPayable(o){ return !!(o && o.allPaid && o.fullyBilled && o.unlocked !== false); }
/* the ONE entry point: { source, lines: [{ job, amount, why }], total, notes } for a person and period */
function commissionPlan(input){
  input = input || {}; var src = commissionSource(input.versions, input.payplan, input.to), out = { source: src, lines: [], pending: [], notes: [], total: 0 };
  if (src === 'contract') {
    var res = input.payplan.calc(withCompanyRule(input.versions), { from: input.from, to: input.to, payDate: input.payDate, jobs: input.jobs, allJobs: input.allJobs }, { frequency: FREQ, weekOf: input.weekOf });
    out.lines = arr(res.lines).filter(function(l){ return /commission|clawback|holdback|draw/.test(s(l.type)); }).map(function(l){ return { job: s(l.job), amount: r2(l.amount), why: s(l.why) }; });
    out.pending = arr(res.pending); out.notes = arr(res.notes).map(String);
    contractComms(input.versions, input.payplan, input.to).forEach(function(c){ var n = contractNote(c); if (n && out.notes.indexOf(n) < 0) out.notes.push(n); });
  } else {
    arr(input.structureJobs).forEach(function(j){
      var x = jobStructure(j); if (!x.ready || !(x.pay > 0)) return;
      var pd = d10(j.paidInFullAt); if (pd && (pd < input.from || pd > input.to)) return;
      if (j.alreadyPaid) return;
      out.lines.push({ job: s(j.id), amount: x.pay, why: s(j.name) + ': ' + x.why });
    });
  }
  out.total = r2(out.lines.reduce(function(t, l){ return t + n2(l.amount); }, 0));
  return out;
}

/* ── 2 + 3. the frozen ADP snapshot: gross + hours only (no withholding, no net) ──────────────────────────────── */
function part(L, rx){ return r2(arr(L.grossParts).filter(function(p){ return rx.test(s(p.label)); }).reduce(function(t, p){ return t + n2(p.amount); }, 0)); }
function snapRow(L){
  var pt = low(L.payType);
  return { key: s(L.empId || L.userId || L.name), empId: s(L.empId || L.userId), name: s(L.name), payType: pt,
    regHours: pt === 'hourly' ? r2(L.hours) : 0, otHours: pt === 'hourly' ? r2(L.otHours) : 0, rate: r2(L.rate), emHours: r2(L.emHours), clsHours: r2(L.clsHours),
    days: pt === 'day_rate' ? r2(L.dayCount) : 0, dayAmount: pt === 'day_rate' ? part(L, /^Day rate/) : 0,
    salary: part(L, /^Salary/), commission: part(L, /^Commission/), bonus: r2(n2(L.pmBonus) + part(L, /^Bonus$/)), reimbursement: r2(L.reimbursement),
    gross: r2(L.gross), taxType: s(L.taxType) };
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
/* ADP sheet rows from a snapshot (the shape the ADP hand-off already uses) — the snapshot's numbers, as approved */
function adpRows(snap, cfg){
  cfg = cfg || {}; var fileNos = cfg.fileNos || {};
  return arr(snap && snap.rows).map(function(r){
    var is1099 = r.payType === 'contractor_1099' || r.taxType === '1099';
    var row = Object.assign({}, r, { fileNo: s(fileNos[r.key]), notes: '', include: !(is1099 || r.payType === 'owner_draw'), edit: {}, fromRun: s(snap.runId) });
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
    notes: (notes.some(function(n){ return n.indexOf(COMPANY_RULE) >= 0; }) ? [COMPANY_RULE] : [])
      .concat(extra ? [extra + ' contract item(s) need an admin to look (' + CONTRACT_HIDDEN + ')'] : []) };
}

var API = { REF_DAY: REF_DAY, FREQ: FREQ, LEN: LEN, PER_YEAR: PER_YEAR, END_MIN: END_MIN, COMPANIES: COMPANIES, COMPANY_RULE: COMPANY_RULE,
  weekly: weekly, defaultAnchor: defaultAnchor, sched: sched, periodAt: periodAt, periodFor: periodFor, periodContaining: periodContaining, workweekOf: workweekOf, draftDue: draftDue,
  rowHours: rowHours, weekSplit: weekSplit, hours: hours, rateAsOf: rateAsOf, forgotOut: forgotOut, hm: hm,
  contractComms: contractComms, commissionSource: commissionSource, companyTiming: companyTiming, contractNote: contractNote, withCompanyRule: withCompanyRule,
  jobStructure: jobStructure, commissionPayable: commissionPayable, commissionPlan: commissionPlan, payOnly: payOnly, CONTRACT_HIDDEN: CONTRACT_HIDDEN,
  snapRow: snapRow, snapshot: snapshot, approvedRunFor: approvedRunFor, adpRows: adpRows, snapshotStale: snapshotStale, companies: companies, splitByCompany: splitByCompany,
  addDays: addDays, dow: dow, money: money };
if (root) root._gcPayReviewCore = API;
if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : null);
