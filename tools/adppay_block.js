/* ============================================================================
   GrayCo — PAYROLL → ADP HAND-OFF   (patch ADPPAY)   __GC_ADPPAY__

   Owner 12/4: ADP runs GrayCo's payroll (taxes, withholding, direct deposit). The CRM only gathers the hours and pay
   inputs and hands them to ADP. Paydays are the 1st and the 15th, by direct deposit.

   Payroll → 🏦 ADP hand-off:
     • the pay schedule (every 2 weeks by default; an admin sets the anchor pay date) and each period's status:
       Draft → Ready → Sent to ADP → Paid (confirmed). Periods are archived, never deleted.
     • one input sheet per period, one row per employee, built from what the CRM already has (time clock, day rates,
       commission, the PM year-end bonus) — regular hours, OT, day-rate days, commission, bonus, reimbursement, notes.
       Missing data is a FLAG, never an invented number. Admin / office edit it until it is marked Ready.
     • the hand-off: a file in ADP's pay-data import layout (Co Code, Batch ID, File #, Reg Hours, O/T Hours, Earnings
       3/4/5 Code + Amount) — column names, earnings codes, company code and file name are admin-editable; and, later, the
       ADP API (netlify/functions/adp.js, only once ADP issues the connection).
     • direct deposit per employee — kept ONLY on the server (netlify/functions/adp.js, encrypted), shown masked here.
       Nothing about it is kept in this browser (no localStorage, no IndexedDB, no gc_kv).
   Payroll → 🧾 Sub check run: subs are vendors (1099), never on the ADP file. Each sub has a pay schedule (weekly by
   default — in by Wednesday, paid that Friday; same as payroll; per invoice / manual). Reuses the sub invoices the CRM
   already keeps (invs, type 'sub') and the check-run settings (gc_checkrun_settings). "Pay now" pays one invoice outside
   the run, with a reason that is logged.
   Settings + periods live in payrollSettings.adp (payroll-only, docs/security-data.sql). Who: by role, never by name.
   ========================================================================== */
(function(){
'use strict';
var W = typeof window !== 'undefined' ? window : {};
if (W.__GC_ADPPAY__) return; W.__GC_ADPPAY__ = true;
var FN = '/.netlify/functions/adp';

/* ── pure helpers (tested in node too: window._gcAdp.core) ───────────────────────────────────────────────── */
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function n2(v){ var x = parseFloat(String(v == null ? '' : v).replace(/[$,]/g, '')); return isFinite(x) ? x : 0; }
function r2(v){ return Math.round(n2(v) * 100) / 100; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(v){ return '$' + n2(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function pad(n){ return String(n).padStart(2, '0'); }
function ymd(d){ return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function dt(ds){ var d = new Date(s(ds).slice(0, 10) + 'T12:00:00'); return isNaN(d.getTime()) ? null : d; }
function addDays(ds, n){ var d = dt(ds); if (!d) return ''; d.setDate(d.getDate() + n); return ymd(d); }
function dow(ds){ var d = dt(ds); return d ? d.getDay() : -1; }
function daysBetween(a, b){ return Math.round((dt(b) - dt(a)) / 864e5); }
var DN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function short(ds){ var d = dt(ds); return d ? DN[d.getDay()] + ' ' + (d.getMonth() + 1) + '/' + d.getDate() : ''; }

var STATUS = ['draft', 'ready', 'sent', 'paid'];
var STATUS_LABEL = { draft: 'Draft', ready: 'Ready', sent: 'Sent to ADP', paid: 'Paid (confirmed)' };
var DEFAULT_HEADERS = { coCode: 'Co Code', batchId: 'Batch ID', fileNo: 'File #', reg: 'Reg Hours', ot: 'O/T Hours',
  bankName: 'Bank Name', routing: 'Routing #', account: 'Account #', acctType: 'Account Type', depAmount: 'Deposit Amount', depPct: 'Deposit %' };
var DEFAULTS = {
  freq: 'biweekly', anchorPayDate: '', lagDays: 5, coCode: '', batchPrefix: 'GC', fileName: 'PR{co}EPI.csv',
  slots: [3, 4, 5], headers: DEFAULT_HEADERS,
  codes: { dayRate: 'DAY', commission: 'C', bonus: 'B', reimbursement: 'R', salary: '', correction: '' },   /* '' = not on the file */
  includeBank: false, fileNos: {}, periods: {}, sendLog: []
};
function cfgOf(set){
  var a = (set && set.adp && typeof set.adp === 'object') ? set.adp : {};
  var c = Object.assign({}, DEFAULTS, a);
  c.headers = Object.assign({}, DEFAULT_HEADERS, a.headers || {});
  c.codes = Object.assign({}, DEFAULTS.codes, a.codes || {});
  c.fileNos = Object.assign({}, a.fileNos || {});
  c.periods = Object.assign({}, a.periods || {});
  c.sendLog = Array.isArray(a.sendLog) ? a.sendLog.slice() : [];
  c.freq = 'biweekly';   /* PAYBIWEEKLY (owner 12/18): W-2 payroll is every 2 weeks — no weekly ADP file */
  c.lagDays = (a.lagDays != null && a.lagDays !== '' && n2(a.lagDays) >= 0 && n2(a.lagDays) <= 13) ? Math.round(n2(a.lagDays)) : DEFAULTS.lagDays;
  c.includeBank = a.includeBank === true;
  try { if (W._gcPayReview && W._gcPayReview.adpSched) Object.assign(c, W._gcPayReview.adpSched()); } catch (e) {}   /* patch PAYREVIEW: the CRM's every-2-weeks schedule */
  return c;
}
function periodLen(cfg){ return cfg.freq === 'weekly' ? 7 : 14; }
/* the pay dates: anchor + k × 14 days (weekly: 7). Without an anchor: the next Friday, marked "not set". */
var DEFAULT_ANCHOR = '2026-01-02';   /* a Friday — used only until an admin sets the real anchor pay date */
function anchorOf(cfg){ return dt(cfg.anchorPayDate) ? s(cfg.anchorPayDate).slice(0, 10) : DEFAULT_ANCHOR; }
/* patch PAYREL: on the page the one payday calendar answers (the 1st and the 15th); the lines below stay for the days before it and for the plain file */
function cal(){ return typeof window !== 'undefined' && window._gcPayReview && window._gcPayReview.adpCal ? window._gcPayReview.adpCal : null; }
function periodFor(cfg, payDate){
  if (cal()) return cal().periodOf(payDate);
  var end = addDays(payDate, -cfg.lagDays), start = addDays(end, -(periodLen(cfg) - 1));
  return { id: 'ADP_' + start + '_' + end, start: start, end: end, payDate: (typeof window !== 'undefined' && window._gcPayDateAdjust ? window._gcPayDateAdjust(payDate) : payDate), nominal: payDate };   /* OWNANS */
}
function payDateOnOrAfter(cfg, ds, today){
  if (cal()) return cal().periodOf(ds).payDate;
  var a = anchorOf(cfg, today), L = periodLen(cfg), k = Math.ceil(daysBetween(a, ds) / L);
  return addDays(a, k * L);
}
function periodsAround(cfg, today, back, ahead){
  if (cal()) return cal().around(today, back, ahead);
  var cur = payDateOnOrAfter(cfg, today, today), L = periodLen(cfg), out = [];
  for (var k = -(back || 0); k <= (ahead || 0); k++) out.push(periodFor(cfg, addDays(cur, k * L)));
  return out;
}
function canMove(from, to, admin){
  var i = STATUS.indexOf(from), j = STATUS.indexOf(to);
  if (i < 0 || j < 0 || i === j) return false;
  if (j === i + 1) return true;                     /* forward one step */
  if (j === i - 1) return from === 'ready' || admin; /* office may unlock Ready → Draft; only an admin reopens Sent / Paid */
  return false;
}

/* one employee's row from a payroll line (P.computeLine) — nothing is made up: missing data is a flag */
function rowFromLine(prof, L, cfg){
  var pt = low(L.payType || prof.payType), key = s(prof.userId || prof.name);
  var parts = Array.isArray(L.grossParts) ? L.grossParts : [];
  function part(rx){ return r2(parts.filter(function(p){ return rx.test(s(p.label)); }).reduce(function(a, p){ return a + n2(p.amount); }, 0)); }
  var is1099 = pt === 'contractor_1099' || s(L.taxType) === '1099';
  var row = { key: key, name: s(prof.name), payType: pt || '', fileNo: s(cfg.fileNos[key]),
    regHours: pt === 'hourly' ? r2(L.hours) : 0, otHours: pt === 'hourly' ? r2(L.otHours) : 0, emHours: r2(L.emHours), rate: r2(L.rate),
    days: pt === 'day_rate' ? r2(L.dayCount) : 0, dayAmount: pt === 'day_rate' ? part(/^Day rate/) : 0,
    salary: part(/^Salary$/), commission: part(/^Commission$/), bonus: r2(n2(L.pmBonus)), reimbursement: 0, notes: '',
    setHours: (L.trace || []).some(function(t){ return t && t.label === 'Set hours'; }),
    include: !(is1099 || pt === 'owner_draw'), edit: {} };
  if (is1099) row.why = '1099 — paid as a vendor, not through ADP payroll';
  if (pt === 'owner_draw') row.why = 'Owner draw — not ADP payroll';
  return row;
}
var EDITABLE = ['fileNo', 'regHours', 'otHours', 'days', 'dayAmount', 'commission', 'bonus', 'reimbursement', 'notes'];
/* a rebuild keeps what the office typed */
function mergeRows(fresh, old){
  var byKey = {}; (old || []).forEach(function(r){ if (r) byKey[r.key] = r; });
  var out = fresh.map(function(r){
    var o = byKey[r.key]; if (!o) return r;
    var x = Object.assign({}, r, { edit: Object.assign({}, o.edit || {}), notes: s(o.notes), include: o.include, reimbursement: r2(o.reimbursement) });
    Object.keys(x.edit).forEach(function(f){ if (x.edit[f]) x[f] = o[f]; });
    delete byKey[r.key]; return x;
  });
  Object.keys(byKey).forEach(function(k){ if (byKey[k].edit && Object.keys(byKey[k].edit).length) out.push(Object.assign({}, byKey[k], { gone: true })); });
  return out;
}
function flagsFor(row){
  if (!row.include) return [];
  var f = [];
  if (!row.payType) f.push('Pay type not set (Payroll → Employees)');
  if (row.payType === 'hourly' && !(n2(row.regHours) + n2(row.otHours))) f.push('No time-clock hours this period');
  if (row.payType === 'hourly' && !n2(row.rate) && !row.edit.regHours) f.push('No hourly rate on file');
  if (row.payType === 'day_rate' && !n2(row.days)) f.push('No days worked found');
  if (!s(row.fileNo)) f.push('No ADP file #');
  if (row.gone) f.push('No longer on the payroll employee list');
  /* patch PAYFULL: pay the hours columns do not say. The CRM's own note never clears these, a note of the office does */
  if (n2(row.correction) && !(CFG_NOW && s(CFG_NOW.codes.correction))) f.push('Correction of ' + money(row.correction) + ' for an earlier period is not in the file: enter the correction code (ADP file settings), or enter it in ADP by hand and write a note');
  if ((row.rates || []).length > 1) f.push('Two pay rates (' + row.rates.map(function(x){ return hrs(x.hours) + ' h at ' + money(x.rate); }).join(', ') + '): the file has hours only. Enter this pay in ADP by hand, then write a note');
  if ((row.also || []).length) f.push('Also on another approved run of this period (' + row.also.map(function(x){ return money(x.gross); }).join(', ') + '): look at both, then write a note');
  return f;
}
/* open flags: a flag is cleared by fixing the value, or by a note on the row (the office explains) */
function openFlags(rows){ return (rows || []).filter(function(r){ return r && flagsFor(r).length && (!s(r.notes) || s(r.notes) === s(r.payNote)); }); }

/* the ADP file: one line per employee (more lines when there are more earnings than slots); never a sub */
function csvCell(v){
  var t = s(v);
  if (/^[=+\-@\t\r]/.test(t) && !/^-?\d+(\.\d+)?$/.test(t)) t = "'" + t;   /* a spreadsheet must never run a formula */
  return /[",\r\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
}
function hrs(v){ return n2(v) ? r2(v).toFixed(2) : ''; }
function amt(v){ return n2(v) ? r2(v).toFixed(2) : ''; }
function batchIdFor(cfg, per){ return s(per.batchId) || (s(cfg.batchPrefix) + per.payDate.slice(5, 7) + per.payDate.slice(8, 10)).slice(0, 6); }
function fileNameFor(cfg, per){ return s(cfg.fileName || DEFAULTS.fileName).replace('{co}', s(cfg.coCode) || 'XXX').replace('{batch}', batchIdFor(cfg, per)).replace(/[^A-Za-z0-9._-]/g, '_'); }
function exportTable(cfg, per, bank){
  var H = cfg.headers, slots = (cfg.slots || [3, 4, 5]).slice(0, 6), withBank = !!bank;
  var head = [H.coCode, H.batchId, H.fileNo, H.reg, H.ot];
  slots.forEach(function(n){ head.push('Earnings ' + n + ' Code', 'Earnings ' + n + ' Amount'); });
  if (withBank) head.push(H.bankName, H.routing, H.account, H.acctType, H.depAmount, H.depPct);
  var rows = [head], skipped = [], batch = batchIdFor(cfg, per);
  (per.rows || []).forEach(function(r){
    if (!r || !r.include || r.vendor || r.isSub) { if (r && !r.include) skipped.push({ name: r.name, why: r.why || 'left out' }); return; }
    var earn = [];
    [['dayAmount', 'dayRate'], ['commission', 'commission'], ['bonus', 'bonus'], ['correction', 'correction'], ['reimbursement', 'reimbursement'], ['salary', 'salary']].forEach(function(p){
      var code = s(cfg.codes[p[1]]); if (code && n2(r[p[0]])) earn.push([code, amt(r[p[0]])]);
    });
    var first = true;
    do {
      var line = [cfg.coCode, batch, r.fileNo, first ? hrs(r.regHours) : '', first ? hrs(r.otHours) : ''];
      slots.forEach(function(){ var e = earn.shift(); line.push(e ? e[0] : '', e ? e[1] : ''); });
      if (withBank) {
        var b = first && bank[r.key];
        line.push(b ? b.bankName : '', b ? b.routing : '', b ? b.account : '', b ? b.type : '',
          b && b.split && b.split.mode === 'amount' ? amt(b.split.value) : '', b && b.split && b.split.mode === 'percent' ? String(b.split.value) : '');
      }
      rows.push(line); first = false;
    } while (earn.length);
  });
  return { rows: rows, skipped: skipped, csv: rows.map(function(l){ return l.map(csvCell).join(','); }).join('\r\n') + '\r\n', fileName: fileNameFor(cfg, per) };
}

/* ── subs: the check run (gc_checkrun_settings + the sub invoices the CRM already keeps) ──────────────────── */
var SUB_SCHED = { weekly: 'Paydays (in by Wednesday, approved by Thursday 2 PM)', payroll: 'Same as payroll (the 1st and the 15th)', manual: 'Per invoice / manual', terms: 'Its own terms (Net 30 …)' };
/* A sub's schedule IS its existing pay terms (sub record payTerms / gc_sub_pay_terms, window._gcSubTerms — the store the CRM
   already keeps): friday → weekly (the default), nextpayroll → same as payroll, manual → per invoice. Any other terms the
   office set (Net 30, on receipt …) keep the pay date the CRM already stamped on the invoice. */
var TERMS_OF = { weekly: 'friday', payroll: 'nextpayroll', manual: 'manual' };
function schedOfTerms(t){ t = low(t) || 'friday'; return t === 'friday' || t === 'thisfriday' ? 'weekly' : t === 'nextpayroll' ? 'payroll' : t === 'manual' ? 'manual' : 'terms'; }
function crsOf(raw){ var d = { cutoffDay: 3, payDay: 5, weeksAfter: 0, requireApproval: true, requireCompliance: true, payNowLog: [] };
  var o = Object.assign(d, raw || {}); o.payNowLog = Array.isArray(raw && raw.payNowLog) ? raw.payNowLog.slice() : []; return o; }
/* patch PAYFULL: the pay dates of a sub bill come from the one rule (window._gcSubPay → /subpay-core.js: payroll Fridays) */
function SPR(){ return typeof window !== 'undefined' && window._gcSubPay || null; }
function weeklyPayDate(ds){ return SPR() ? SPR().dateFor(ds).payDate : ''; }
function termsOfInv(inv){ return low(inv && inv.payTerms) || 'friday'; }   /* in the page: window._gcSubTerms */
function enteredOf(inv){ return SPR() && SPR().recvOf ? SPR().recvOf(inv) : s(inv.recvDate || inv.date || inv.createdAt).slice(0, 10); }   /* patch PAYFULL: also a date typed as 1/5/2027 */
/* patch SUBHOLIDAY: a weekend or bank holiday → the business day before, as payroll does */
function bizDay(d){ return d && typeof window !== 'undefined' && window._gcPayDateAdjust ? window._gcPayDateAdjust(d) : d; }
/* the run a sub invoice belongs to (a date), or '' for a manual sub */
function subRunDate(inv, crs, cfg, today, termsOf){
  var sch = schedOfTerms((termsOf || termsOfInv)(inv));
  if (s(inv.payDateOverride)) return s(inv.payDateOverride).slice(0, 10);
  if (sch === 'manual') return '';
  if (sch === 'terms' && s(inv.payDate)) return bizDay(s(inv.payDate).slice(0, 10));   /* patch PAYFULL */
  return bizDay((SPR() ? (SPR().byRule(inv) ? SPR().info(inv, today).payDate : SPR().dateOf(inv)) : '') || s(inv.payDate).slice(0, 10));
}
function isPaid(inv){ var st = low(inv.status); return st === 'paid' || st === 'rejected' || st === 'void' || st === 'voided' || !!inv.deleted; }
function ppOf(){ return typeof window !== 'undefined' && window._gcPartPaid || null; }   /* patch PARTPAID: what is still owed on a bill */
function leftOf(iv){ return ppOf() ? ppOf()(iv).left : r2(iv.amt); }
function subRun(runDate, invs, crs, cfg, today, termsOf){
  var out = { date: runDate, lines: [], held: [], manual: [], later: [], total: 0 };
  (invs || []).forEach(function(iv){
    if (!iv || low(iv.type) !== 'sub' || (SPR() && SPR().dead ? SPR().dead(iv) : isPaid(iv))) return;
    var sch = schedOfTerms((termsOf || termsOfInv)(iv)), rd = subRunDate(iv, crs, cfg, today, termsOf);
    var row = { id: s(iv.id), sub: s(iv.sub || iv.vendor) || '(no sub)', amt: leftOf(iv), part: ppOf() ? ppOf().line(iv) : '', invNum: s(iv.invNum), entered: enteredOf(iv), schedule: sch, runDate: rd, late: !!rd && rd < runDate };
    if (ppOf() && ppOf()(iv).done) return;   /* patch PARTPAID */
    if (!rd) { if (sch !== 'manual') row.why = 'The payroll calendar is still loading'; out.manual.push(row); return; }
    if (crs.requireApproval && low(iv.status) !== 'approved' && !(ppOf() && ppOf().approved(iv))) {   /* patch PAYFULL: a bill that waits for its yes stands apart, with who has to say it, also after its Thursday went by */
      var inf = SPR() && SPR().byRule(iv) ? SPR().info(iv, today) : null; if (((inf && inf.first) || rd) > runDate) { out.later.push(row); return; }
      row.waits = true; row.pm = SPR() ? SPR().pmOf(iv) : ''; row.why = SPR() ? (SPR().waitFull||SPR().waitText)(iv) : 'not approved yet'; out.held.push(row); return; }
    if (rd > runDate) { out.later.push(row); return; }
    if (ppOf() && ppOf()(iv).retOnly) { row.why = ppOf().RET; out.held.push(row); return; }   /* patch PARTPAID */
    var dvh = SPR() && SPR().hold ? SPR().hold(iv, { run: runDate }) : null; if (dvh) { row.why = dvh.why; row.davis = dvh.kind === 'davis'; row.kind = dvh.kind; out.held.push(row); return; }   /* patch DAVIS: no certified payroll, no pay */
    out.lines.push(row); out.total = r2(out.total + row.amt);
  });
  out.lines.sort(function(a, b){ return (a.sub + a.entered).localeCompare(b.sub + b.entered); });
  return out;
}
/* patch PAYFULL: the run dates are the payroll Fridays, and any other day a bill was given (by hand, Pay ASAP, its own terms) */
function subRunDates(crs, cfg, today, n, bills, termsOf){
  var set = {}; (SPR() ? SPR().paydays(today, 1, n || 3) : []).forEach(function(w){ set[w.payDate] = 'payroll'; });
  if (!Object.keys(set).length) periodsAround(cfg, today, 1, 1).forEach(function(p){ set[p.payDate] = 'payroll'; });
  var last = Object.keys(set).sort().pop() || '';
  (bills || []).forEach(function(iv){ if (!iv || low(iv.type) !== 'sub' || isPaid(iv) || (ppOf() && ppOf()(iv).done)) return; var d = subRunDate(iv, crs, cfg, today, termsOf); if (d && d >= today && d <= last && !set[d]) set[d] = 'day'; });
  return Object.keys(set).sort().map(function(d){ return { date: d, kind: set[d] }; });
}
function subRunCsv(run){
  var rows = [['Vendor', 'Invoice #', 'Amount', 'Pay date', 'Memo']].concat(run.lines.map(function(l){ return [l.sub, l.invNum, l.amt.toFixed(2), run.date, 'Sub invoice entered ' + l.entered + (l.part ? ' - ' + l.part : '')]; }));
  return rows.map(function(l){ return l.map(csvCell).join(','); }).join('\r\n') + '\r\n';
}

var core = { cfgOf: cfgOf, periodFor: periodFor, periodsAround: periodsAround, payDateOnOrAfter: payDateOnOrAfter, canMove: canMove,
  rowFromLine: rowFromLine, mergeRows: mergeRows, flagsFor: flagsFor, openFlags: openFlags, exportTable: exportTable, csvCell: csvCell,
  crsOf: crsOf, weeklyPayDate: weeklyPayDate, schedOfTerms: schedOfTerms, TERMS_OF: TERMS_OF, subRunDate: subRunDate, subRun: subRun, subRunDates: subRunDates, subRunCsv: subRunCsv,
  STATUS: STATUS, STATUS_LABEL: STATUS_LABEL, DEFAULTS: DEFAULTS, SUB_SCHED: SUB_SCHED };
W._gcAdp = { core: core };
if (typeof module !== 'undefined' && module.exports) module.exports = core;
if (typeof document === 'undefined') return;

/* ── the page ─────────────────────────────────────────────────────────────────────────────────────────────── */
var C = {
  card: 'background:#fff;border:1px solid #e5e7eb;border-radius:10px;padding:14px 16px;margin-bottom:12px;color:#1f2937;',
  h2: 'font-size:15px;font-weight:800;margin:0 0 6px;color:#1f2937;',
  sub: 'font-size:12px;color:#6b7280;margin:2px 0 8px;line-height:1.5;',
  btn: 'padding:7px 12px;border-radius:7px;border:none;background:#0d9488;color:#fff;font-weight:700;font-size:12px;cursor:pointer;font-family:inherit;',
  btn2: 'padding:7px 12px;border-radius:7px;border:1px solid #d1d5db;background:#fff;color:#374151;font-weight:600;font-size:12px;cursor:pointer;font-family:inherit;',
  btnW: 'padding:7px 12px;border-radius:7px;border:none;background:#b45309;color:#fff;font-weight:700;font-size:12px;cursor:pointer;font-family:inherit;',
  inp: 'padding:5px 7px;border:1px solid #d1d5db;border-radius:6px;font-size:12px;font-family:inherit;color:#1f2937;background:#fff;',
  th: 'padding:6px 8px;text-align:left;font-size:10px;font-weight:700;color:#6b7280;text-transform:uppercase;border-bottom:1px solid #e5e7eb;white-space:nowrap;',
  td: 'padding:6px 8px;font-size:12px;border-bottom:1px solid #f3f4f6;vertical-align:top;',
  warn: 'background:#fffbeb;border:1px solid #fcd34d;color:#92400e;border-radius:8px;padding:8px 10px;font-size:12px;margin:8px 0;',
  ok: 'background:#ecfdf5;border:1px solid #6ee7b7;color:#065f46;border-radius:8px;padding:8px 10px;font-size:12px;margin:8px 0;'
};
var CHIP = { draft: '#6b7280', ready: '#0d9488', sent: '#7c3aed', paid: '#16a34a' };
function chip(st){ return '<span data-adp-chip="' + esc(st) + '" style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;color:#fff;background:' + (CHIP[st] || '#6b7280') + ';">' + esc(STATUS_LABEL[st] || st) + '</span>'; }
function P(){ return W.__GC_PAY || null; }
function me(){ try { return s(localStorage.getItem('grayco_user')); } catch (e) { return ''; } }
function isAdmin(){ try { return !!(P() && P().isAdmin()); } catch (e) { return false; } }
function canSee(){ try { return !!(P() && P().canSee()); } catch (e) { return false; } }
function today(){ return ymd(new Date()); }
function post(body){
  return W.fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' })
    .then(function(r){ return r.text().then(function(t){ var o = {}; try { o = JSON.parse(t); } catch (e) { o = { error: 'The server answered ' + r.status + '.' }; } o.__status = r.status; return o; }); },
      function(){ return { ok: false, error: 'Cannot reach the server.', __status: 0 }; });
}
function download(name, text){
  try { var b = new Blob([text], { type: 'text/csv;charset=utf-8' }), u = URL.createObjectURL(b), a = document.createElement('a');
    a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function(){ URL.revokeObjectURL(u); }, 0);
    W.__gcAdpLastDownload = { name: name, bytes: text.length, at: Date.now() };   /* the name only — never the contents */
  } catch (e) {}
}
/* read payrollSettings fresh each time (another computer may have changed it); never write it before it has loaded */
async function rawSet(){ var p = P(), v = null; try { v = await p.get(p.K_SET); } catch (e) {} return (v && typeof v === 'object' && !Array.isArray(v)) ? v : null; }
var CFG_NOW = cfgOf({});   /* the last ADP settings read, for the synchronous check-run hook below */
async function loadCfg(){ var v = await rawSet(); CFG_NOW = cfgOf(v || (await P().settings())); return CFG_NOW; }
async function saveCfg(cfg){
  var v = await rawSet();
  if (!v) throw new Error('Payroll settings have not loaded on this computer yet — try again in a moment.');
  await P().saveSettings(Object.assign({}, v, { adp: cfg })); return cfg;
}

var ST = { view: 'list', perId: '', status: null, bank: null, bankErr: '', audit: null, msg: '', msgBad: false, reveal: {}, editBank: '', subDate: '', showArchive: false };
function say(m, bad){ ST.msg = m; ST.msgBad = !!bad; }
function msgHtml(){ return ST.msg ? '<div id="_adpMsg" style="' + (ST.msgBad ? C.warn : C.ok) + '">' + esc(ST.msg) + '</div>' : ''; }

async function build(per, cfg){ if (W._gcPayReview && W._gcPayReview.adpBuild) return W._gcPayReview.adpBuild(per, cfg); return build0(per, cfg); }   /* patch PAYREVIEW: the approved run's frozen snapshot, never rebuilt */
async function build0(per, cfg){
  var p = P(), set = await p.settings(), runs = [];
  try { runs = await p.runs(); } catch (e) {}
  var profs = (await p.profiles()).filter(function(x){ return x && x.active !== false; });
  var fresh = [];
  for (var i = 0; i < profs.length; i++) {
    var pr = profs[i], key = s(pr.userId || pr.name), L;
    try { L = await p.computeLine(pr, per.start, per.end, set, p.ytdFor(runs, key, per.payDate.slice(0, 4), per.payDate), null, { payDate: per.payDate }); }
    catch (e) { L = { payType: pr.payType, grossParts: [], hours: 0, otHours: 0 }; }
    fresh.push(rowFromLine(pr, L, cfg));
  }
  return mergeRows(fresh, per.rows);
}
function getPer(cfg, base){ var x = cfg.periods[base.id]; if (!x) return Object.assign({}, base, { status: 'draft', rows: null, history: [] });
  if ((x.status || 'draft') === 'draft' && base.adpDay) { if (x.start !== base.start || x.end !== base.end) x.rows = null; ['start', 'end', 'payDate', 'nominal', 'approveDay', 'adpDay', 'needs', 'say'].forEach(function(k){ x[k] = base[k]; }); }   /* patch PAYREL: "Paid through" was corrected: the sheet follows */
  return x; }
function move(per, to){ per.history = (per.history || []).concat([{ at: new Date().toISOString(), by: me(), from: per.status, to: to }]); per.status = to; per[to + 'At'] = new Date().toISOString(); }

async function render(body){
  if (!canSee()) { body.innerHTML = '<div style="' + C.card + '"><b>Payroll is for admins and the office.</b></div>'; return; }
  var cfg = await loadCfg();
  if (!ST.status) { ST.status = await post({ op: 'status' }); }
  if (ST.view === 'period') return renderPeriod(body, cfg);
  var t = today(), list = periodsAround(cfg, t, 2, 2);
  var saved = Object.keys(cfg.periods).map(function(k){ return cfg.periods[k]; }).filter(Boolean);
  var shownIds = {}; list.forEach(function(p){ shownIds[p.id] = 1; });
  var archive = saved.filter(function(p){ return !shownIds[p.id]; }).sort(function(a, b){ return b.payDate.localeCompare(a.payDate); });
  var api = (ST.status && ST.status.api) || { connected: false }, bank = (ST.status && ST.status.bank) || { ready: false };
  body.innerHTML = msgHtml()
    + '<div style="' + C.card + '"><div style="' + C.h2 + '">🏦 ADP runs payroll — the CRM gets it ready</div>'
    + '<div style="' + C.sub + '">ADP works out taxes and withholding and pays everyone by direct deposit. Here you check each period\'s hours and pay inputs, mark them Ready, and hand them to ADP.</div>'
    + '<div data-adp-api="' + (api.connected ? 'on' : 'off') + '" style="' + (api.connected ? C.ok : C.warn) + '">' + (api.connected ? 'ADP is connected.' : 'ADP not connected yet — use the export file.') + '</div>'
    + '</div>'
    + scheduleCard(cfg)
    + '<div style="' + C.card + '"><div style="' + C.h2 + '">Pay periods</div><table style="width:100%;border-collapse:collapse;"><thead><tr>'
    + ['Period', 'Pay date', 'Status', ''].map(function(h){ return '<th style="' + C.th + '">' + h + '</th>'; }).join('') + '</tr></thead><tbody>'
    + list.map(function(b){ var p = getPer(cfg, b); return perRow(p, (cal() ? p.payDate : p.nominal || p.payDate) === payDateOnOrAfter(cfg, t, t)); }).join('')
    + '</tbody></table>'
    + (archive.length ? '<div style="margin-top:8px;"><button data-adp="archive" style="' + C.btn2 + '">' + (ST.showArchive ? 'Hide' : 'Show') + ' archive (' + archive.length + ')</button></div>'
      + (ST.showArchive ? '<table style="width:100%;border-collapse:collapse;margin-top:6px;"><tbody>' + archive.map(function(p){ return perRow(p, false); }).join('') + '</tbody></table>' : '') : '')
    + '</div>'
    + bankCard(bank)
    + (isAdmin() ? fileCard(cfg) : '')
    + (W._gcAdpCheck ? W._gcAdpCheck.row(cfg) : '')   /* patch PAYFULL: Check ADP against our math */
    + guideCard();
  wire(body, cfg);
  try { if (W._gcPayReview) W._gcPayReview.draftsMount(body); } catch (e) {}   /* patch PAYREVIEW: the server's payroll drafts */
}
function perRow(p, cur){
  return '<tr data-adp-per="' + esc(p.id) + '"' + (cur ? ' style="background:#f0fdfa;"' : '') + '><td style="' + C.td + '">' + short(p.start) + ' → ' + short(p.end) + (cur ? ' <b style="color:#0d9488;">current</b>' : '') + '</td>'
    + '<td style="' + C.td + '">' + esc(p.payDate) + '</td><td style="' + C.td + '">' + chip(p.status || 'draft') + '</td>'
    + '<td style="' + C.td + '"><button data-adp="open" data-id="' + esc(p.id) + '" data-pay="' + esc(cal() ? p.payDate : p.nominal || p.payDate) + '" style="' + C.btn2 + '">Open</button></td></tr>';
}
function scheduleCard(cfg){ if (W._gcPayReview && W._gcPayReview.scheduleCardHtml) return W._gcPayReview.scheduleCardHtml(cfg, C) + W._gcPayReview.draftsHtml(); return scheduleCard0(cfg); }   /* patch PAYREVIEW */
function scheduleCard0(cfg){
  var a = isAdmin(), dis = a ? '' : ' disabled';
  return '<div style="' + C.card + '"><div style="' + C.h2 + '">Pay schedule</div>'
    + '<div style="' + C.sub + '">' + (cfg.freq === 'weekly' ? 'Every week' : 'Every 2 weeks') + ', paid by ADP direct deposit. '
    + (s(cfg.anchorPayDate) ? 'Anchor pay date ' + esc(cfg.anchorPayDate) + '.' : '<b style="color:#b45309;">An admin needs to set the anchor pay date (any real payday).</b>') + ' The hours period ends ' + cfg.lagDays + ' days before the pay date, so ADP has time to run it.</div>'
    + '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:end;">'
    + '<label style="font-size:11px;color:#6b7280;">How often<br><select id="_adpFreq" style="' + C.inp + '"' + dis + '><option value="biweekly"' + (cfg.freq !== 'weekly' ? ' selected' : '') + '>Every 2 weeks</option></select></label>'
    + '<label style="font-size:11px;color:#6b7280;">Anchor pay date<br><input id="_adpAnchor" type="date" value="' + esc(cfg.anchorPayDate) + '" style="' + C.inp + '"' + dis + '></label>'
    + '<label style="font-size:11px;color:#6b7280;">Days from period end to pay date<br><input id="_adpLag" type="number" min="0" max="13" value="' + cfg.lagDays + '" style="' + C.inp + 'width:70px;"' + dis + '></label>'
    + (a ? '<button data-adp="saveSched" style="' + C.btn + '">Save schedule</button>' : '<span style="font-size:11px;color:#6b7280;">Only an admin changes the schedule.</span>')
    + '</div></div>';
}
function bankCard(bank){
  var accts = ST.bank || [];
  var head = '<div style="' + C.card + '" id="_adpBank"><div style="' + C.h2 + '">Direct deposit (bank info)</div>'
    + '<div style="' + C.sub + '">Kept on the server only, encrypted, never on this computer. Shown masked; an admin or owner can reveal one (every reveal and change is logged with who, when and the last 4 digits). The office enters it — employees do not have a screen for this.</div>';
  if (!bank.ready) return head + '<div data-adp-bank="notready" style="' + C.warn + '">The server isn\'t set up for bank info yet. Nothing can be saved until it is (see the setup note).</div></div>';
  if (ST.bank == null) return head + '<button data-adp="loadBank" style="' + C.btn2 + '">Show direct deposit info</button></div>';
  var profs = ST.people || [];
  return head + (ST.bankErr ? '<div style="' + C.warn + '">' + esc(ST.bankErr) + '</div>' : '')
    + '<table style="width:100%;border-collapse:collapse;"><thead><tr>' + ['Employee', 'Bank', 'Type', 'Routing', 'Account', 'Split', 'Changed', ''].map(function(h){ return '<th style="' + C.th + '">' + h + '</th>'; }).join('') + '</tr></thead><tbody>'
    + profs.map(function(pp){
      var a = accts.filter(function(x){ return x.empKey === pp.key; })[0], rv = ST.reveal[pp.key];
      var row = '<tr data-adp-acct="' + esc(pp.key) + '"><td style="' + C.td + '"><b>' + esc(pp.name) + '</b></td>'
        + '<td style="' + C.td + '">' + esc(a ? a.bankName : '—') + '</td><td style="' + C.td + '">' + esc(a ? a.type : '') + '</td>'
        + '<td style="' + C.td + 'font-family:monospace;" data-adp-routing>' + esc(rv ? rv.routing : (a ? a.routingMasked : '')) + '</td>'
        + '<td style="' + C.td + 'font-family:monospace;" data-adp-account>' + esc(rv ? rv.account : (a ? a.acctMasked : '')) + '</td>'
        + '<td style="' + C.td + '">' + esc(a ? (a.split.mode === 'amount' ? money(a.split.value) : a.split.mode === 'percent' ? a.split.value + '%' : 'All') : '') + '</td>'
        + '<td style="' + C.td + 'font-size:11px;color:#6b7280;">' + esc(a ? s(a.updatedAt).slice(0, 10) + ' ' + a.updatedBy : '') + '</td>'
        + '<td style="' + C.td + 'white-space:nowrap;"><button data-adp="editBank" data-key="' + esc(pp.key) + '" style="' + C.btn2 + '">' + (a ? 'Change' : 'Add') + '</button>'
        + (a && isAdmin() ? ' <button data-adp="' + (rv ? 'hide' : 'reveal') + '" data-key="' + esc(pp.key) + '" style="' + C.btn2 + '">' + (rv ? 'Hide' : 'Reveal') + '</button>' : '') + '</td></tr>';
      if (ST.editBank === pp.key) row += '<tr><td colspan="8" style="' + C.td + 'background:#f9fafb;">'
        + '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:end;" data-adp-form="' + esc(pp.key) + '">'
        + '<input data-bf="bankName" placeholder="Bank name" value="' + esc(a ? a.bankName : '') + '" style="' + C.inp + '" autocomplete="off">'
        + '<input data-bf="routing" placeholder="Routing # (9 digits)' + (a ? ' — blank keeps ' + esc(a.routingMasked) : '') + '" inputmode="numeric" autocomplete="off" style="' + C.inp + 'width:210px;">'
        + '<input data-bf="account" placeholder="Account #' + (a ? ' — blank keeps ' + esc(a.acctMasked) : '') + '" inputmode="numeric" autocomplete="off" style="' + C.inp + 'width:210px;">'
        + '<select data-bf="type" style="' + C.inp + '"><option value="checking">Checking</option><option value="savings"' + (a && a.type === 'savings' ? ' selected' : '') + '>Savings</option></select>'
        + '<select data-bf="splitMode" style="' + C.inp + '"><option value="full">All of the pay</option><option value="amount"' + (a && a.split.mode === 'amount' ? ' selected' : '') + '>A set amount</option><option value="percent"' + (a && a.split.mode === 'percent' ? ' selected' : '') + '>A percent</option></select>'
        + '<input data-bf="splitValue" placeholder="Amount or %" value="' + esc(a && a.split.mode !== 'full' ? a.split.value : '') + '" style="' + C.inp + 'width:90px;">'
        + '<button data-adp="saveBank" data-key="' + esc(pp.key) + '" style="' + C.btn + '">Save</button><button data-adp="cancelBank" style="' + C.btn2 + '">Cancel</button></div></td></tr>';
      return row;
    }).join('') + '</tbody></table>'
    + '<div style="margin-top:8px;"><button data-adp="audit" style="' + C.btn2 + '">' + (ST.audit ? 'Hide' : 'Show') + ' the change log</button></div>'
    + (ST.audit ? '<table style="width:100%;border-collapse:collapse;margin-top:6px;" data-adp-audit><tbody>' + ST.audit.slice(0, 100).map(function(x){
        return '<tr><td style="' + C.td + '">' + esc(s(x.at).replace('T', ' ').slice(0, 16)) + '</td><td style="' + C.td + '">' + esc(x.by) + '</td><td style="' + C.td + '">' + esc(x.action) + '</td><td style="' + C.td + '">' + esc(x.name || x.empKey) + '</td><td style="' + C.td + '">' + (x.acctLast4 ? 'acct ••••' + esc(x.acctLast4) : '') + '</td></tr>'; }).join('') + '</tbody></table>' : '')
    + '</div>';
}
function fileCard(cfg){
  var people = ST.people || [];
  return '<div style="' + C.card + '"><div style="' + C.h2 + '">ADP file settings (admin)</div>'
    + '<div style="' + C.sub + '">Confirm these with your ADP rep: the company code, the earnings codes ADP set up for GrayCo, and each employee\'s ADP file number. Leave a code blank to keep that kind of pay off the file.</div>'
    + '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:8px;">'
    + fld('Company code', 'coCode', cfg.coCode) + fld('Batch ID start (+ MMDD)', 'batchPrefix', cfg.batchPrefix) + fld('File name ({co}, {batch})', 'fileName', cfg.fileName)
    + fld('Day-rate earnings code', 'codes.dayRate', cfg.codes.dayRate) + fld('Commission code', 'codes.commission', cfg.codes.commission) + fld('Bonus code', 'codes.bonus', cfg.codes.bonus)
    + fld('Correction code (pay of an earlier period)', 'codes.correction', cfg.codes.correction)   /* patch PAYFULL */
    + fld('Reimbursement code', 'codes.reimbursement', cfg.codes.reimbursement) + fld('Salary code (blank = ADP pays the salary it has)', 'codes.salary', cfg.codes.salary)
    + Object.keys(DEFAULT_HEADERS).map(function(k){ return fld('Column: ' + DEFAULT_HEADERS[k], 'headers.' + k, cfg.headers[k]); }).join('')
    + '</div>'
    + '<div style="margin-top:10px;font-size:12px;font-weight:700;">ADP file # per employee</div><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:6px;">'
    + people.map(function(pp){ return '<label style="font-size:11px;color:#6b7280;">' + esc(pp.name) + '<br><input data-fileno="' + esc(pp.key) + '" value="' + esc(cfg.fileNos[pp.key] || '') + '" style="' + C.inp + 'width:120px;"></label>'; }).join('')
    + '</div>'
    + (W._gcPayReview ? W._gcPayReview.companiesHtml(cfg, people, C) : '')   /* patch PAYREVIEW: one file per company code */
    + '<label style="display:block;margin-top:10px;font-size:12px;"><input type="checkbox" id="_adpIncBank"' + (cfg.includeBank ? ' checked' : '') + '> Put bank (direct deposit) info in the export file</label>'
    + '<div style="' + C.warn + '">ADP usually keeps direct deposit info on its own side, so this is OFF by default. When it is on, the file holds full account numbers: download it only to upload to ADP, never e-mail it, and delete it from the computer right after.</div>'
    + '<button data-adp="saveFile" style="' + C.btn + '">Save file settings</button></div>';
}
function fld(label, path, val){ return '<label style="font-size:11px;color:#6b7280;">' + esc(label) + '<br><input data-cfg="' + esc(path) + '" value="' + esc(val) + '" style="' + C.inp + 'width:100%;box-sizing:border-box;"></label>'; }
function guideCard(){
  return '<details style="' + C.card + '" data-adp-guide><summary style="font-weight:800;cursor:pointer;">How to upload this to ADP</summary><ol style="font-size:12px;line-height:1.7;color:#374151;">'
    + '<li>Open the pay period, check every row, clear the flags (fix the number or write a note), and mark it <b>Ready</b>.</li>'
    + '<li>Click <b>Download ADP file</b>. It is a CSV in ADP\'s pay-data import layout (Co Code, Batch ID, File #, Reg Hours, O/T Hours, Earnings 3/4/5 Code + Amount).</li>'
    + '<li>ADP Workforce Now: Process → Payroll → Payroll Cycle → Pay Data → Import (or "Import Pay Data"), choose the file. ADP RUN: Payroll → Import payroll data (or "Payroll Data Import"), choose the file and match the columns the first time.</li>'
    + '<li>Check the totals ADP shows against the sheet here, then submit payroll in ADP.</li>'
    + '<li>Back here, click <b>Mark sent to ADP</b>. When the deposits land, click <b>Mark paid (confirmed)</b>.</li>'
    + '<li>Delete the downloaded file from the computer. Subs are never on this file — they are paid in the Sub check run.</li>'
    + '</ol><div style="font-size:11px;color:#6b7280;">First time: ask your ADP rep to confirm the company code, the earnings codes and each employee\'s file number, and enter them in ADP file settings.</div></details>';
}

async function renderPeriod(body, cfg){
  var base = periodFor(cfg, ST.perPay), per = getPer(cfg, base), edit = per.status === 'draft' && canSee(), a = isAdmin();
  if (!per.rows || (per.status === 'draft' && W._gcPayReview && W._gcPayReview.adpBuild)) { if (!per.rows) body.innerHTML = '<div style="' + C.card + '">Pulling hours and pay from the CRM…</div>'; var _nr = await build(per, cfg); if (_nr.length || !per.rows) per.rows = _nr; }   /* patch PAYFULL: a draft shows every check that is approved by now; notes and ticks stay */
  if (W._gcPayReview && W._gcPayReview.adpWait) await W._gcPayReview.adpWait(per);
  var old = W._gcPayReview && W._gcPayReview.adpCheck ? await W._gcPayReview.adpCheck(per) : '';   /* patch PAYVOID2: the run of this sheet was voided or changed */
  var open = openFlags(per.rows), api = (ST.status && ST.status.api) || {};
  var cols = [['regHours', 'Reg hrs'], ['otHours', 'OT hrs'], ['days', 'Day-rate days'], ['dayAmount', 'Day-rate $'], ['commission', 'Commission'], ['bonus', 'Bonus'], ['correction', 'Correction'], ['reimbursement', 'Reimburse']];
  body.innerHTML = msgHtml() + '<div style="' + C.card + '" data-adp-period="' + esc(per.id) + '">'
    + '<div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;align-items:center;"><div><div style="' + C.h2 + '">' + short(per.start) + ' → ' + short(per.end) + ' · pay date ' + esc(per.payDate) + ' ' + chip(per.status) + '</div>'
    + '<div style="' + C.sub + '">Batch ' + esc(batchIdFor(cfg, per)) + '. Every number comes from the approved payroll run (frozen when it was approved) — gross pay and hours only. ' + (edit ? 'Write notes or untick someone; to change a number, fix the run and approve it again.' : 'Locked — move it back to Draft to change it.') + '</div></div>'
    + '<button data-adp="back" style="' + C.btn2 + '">← All periods</button></div>'
    + (W._gcPayReview && W._gcPayReview.adpByHtml ? W._gcPayReview.adpByHtml(per) : '') + (!per.start && per.say ? '<div data-adp-noperiod="1" style="' + C.warn + '">' + esc(per.say) + '</div>' : '')   /* patch PAYREL */
    + (W._gcPayReview ? W._gcPayReview.periodNote(per, old) : '')   /* patch PAYREVIEW */
    + (open.length ? '<div data-adp-flags="' + open.length + '" style="' + C.warn + '">' + open.length + ' row' + (open.length === 1 ? '' : 's') + ' flagged. Fix the number or write a note on the row before marking Ready.</div>' : '')
    + '<div style="overflow-x:auto;"><table style="width:100%;border-collapse:collapse;"><thead><tr><th style="' + C.th + '">On file</th><th style="' + C.th + '">Employee</th><th style="' + C.th + '">ADP file #</th>'
    + cols.map(function(c){ return '<th style="' + C.th + '">' + c[1] + '</th>'; }).join('') + '<th style="' + C.th + '">Notes</th><th style="' + C.th + '">Flags</th></tr></thead><tbody>'
    + per.rows.map(function(r, i){
      var fl = flagsFor(r);
      return '<tr data-adp-row="' + esc(r.key) + '"' + (r.include ? '' : ' style="opacity:.55;"') + '><td style="' + C.td + '"><input type="checkbox" data-inc="' + i + '"' + (r.include ? ' checked' : '') + (edit ? '' : ' disabled') + '></td>'
        + '<td style="' + C.td + '"><b>' + esc(r.name) + '</b><div style="font-size:10px;color:#6b7280;">' + esc(r.payType || 'no pay type') + (r.salary ? ' · salary ' + money(r.salary) + ' (ADP pays it)' : '') + (r.setHours ? ' · set hours, no clock-ins' : '') + (n2(r.gross) ? '<br>' + (r.payType === 'hourly' && n2(r.regHours) + n2(r.otHours) ? hrs(r.regHours) + (n2(r.otHours) ? ' + ' + hrs(r.otHours) : '') + ' h' + ((r.rates || []).length > 1 ? ' at ' + r.rates.map(function(x){ return money(x.rate); }).join(' and ') : n2(r.rate) ? ' at ' + money(r.rate) : '') + ' = ' : '') + 'gross ' + money(r.gross) : '') + (r.why ? ' · ' + esc(r.why) : '') + '</div></td>'
        + cell(i, 'fileNo', r.fileNo, edit, 80)
        + cols.map(function(c){ return cell(i, c[0], n2(r[c[0]]) ? r2(r[c[0]]) : '', edit && !r.fromRun && EDITABLE.indexOf(c[0]) >= 0, 70); }).join('')   /* patch PAYREVIEW: the approved numbers are not typed over */
        + cell(i, 'notes', r.notes, edit, 150)
        + '<td style="' + C.td + 'color:#b45309;font-size:11px;" data-adp-rowflags>' + esc(fl.join('; ')) + '</td></tr>';
    }).join('') + '</tbody></table></div>'
    + '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;">'
    + (edit ? '<button data-adp="save" style="' + C.btn2 + '">Save changes</button><button data-adp="pull" style="' + C.btn2 + '">Reload from the approved run</button>' : '')
    + (per.status === 'draft' ? '<button data-adp="to" data-to="ready" style="' + C.btn + '"' + (open.length || (per.pending || []).length ? ' disabled title="' + (open.length ? 'Clear the flags first' : 'Someone still waits for approval') + '"' : '') + '>Mark Ready</button>' : '')
    + (per.status === 'ready' ? '<button data-adp="to" data-to="draft" style="' + C.btn2 + '">Back to Draft</button>' : '')
    + (per.status === 'ready' || per.status === 'sent' ? '<button data-adp="download" style="' + C.btn + '">Download ADP file</button>' : '')
    + (per.status === 'ready' ? '<button data-adp="api" style="' + C.btn2 + '"' + (api.connected && a ? '' : ' disabled') + ' title="' + (api.connected ? 'Send through the ADP API' : 'ADP not connected yet — use the export file') + '">Send through ADP</button>' : '')
    + (per.status === 'ready' ? '<button data-adp="to" data-to="sent" style="' + C.btn + '">Mark sent to ADP</button>' : '')
    + (per.status === 'sent' ? '<button data-adp="to" data-to="paid" style="' + C.btn + '">Mark paid (confirmed)</button>' : '')
    + (a && (per.status === 'sent' || per.status === 'paid') ? '<button data-adp="to" data-to="' + (per.status === 'sent' ? 'ready' : 'sent') + '" style="' + C.btn2 + '">Reopen</button>' : '')
    + '</div>'
    + (cfg.includeBank ? '<div style="' + C.warn + '">This export will include bank account numbers. Handle the file carefully and delete it after uploading.</div>' : '')
    + ((per.history || []).length ? '<div style="font-size:11px;color:#6b7280;margin-top:8px;">' + per.history.map(function(h){ return esc(s(h.at).slice(0, 16).replace('T', ' ') + ' ' + h.by + ': ' + h.from + ' → ' + h.to); }).join('<br>') + '</div>' : '')
    + '</div>';
  ST.per = per;
  wire(body, cfg);
}
function cell(i, f, v, edit, w){
  return '<td style="' + C.td + '">' + (edit ? '<input data-row="' + i + '" data-f="' + f + '" value="' + esc(v) + '" style="' + C.inp + 'width:' + w + 'px;">' : esc(v)) + '</td>';
}
function readRows(body, per){
  Array.prototype.forEach.call(body.querySelectorAll('[data-row]'), function(inp){
    var r = per.rows[+inp.getAttribute('data-row')], f = inp.getAttribute('data-f'); if (!r || EDITABLE.indexOf(f) < 0) return;
    var v = f === 'notes' || f === 'fileNo' ? s(inp.value) : r2(inp.value), old = f === 'notes' || f === 'fileNo' ? s(r[f]) : r2(r[f]);
    if (v !== old) { r[f] = v; if (f !== 'notes') r.edit[f] = true; }
  });
  Array.prototype.forEach.call(body.querySelectorAll('[data-inc]'), function(c){ var r = per.rows[+c.getAttribute('data-inc')]; if (r) r.include = !!c.checked; });
}
async function savePer(cfg, per){ cfg = await loadCfg(); per.savedAt = new Date().toISOString(); per.savedBy = me(); cfg.periods[per.id] = per; await saveCfg(cfg); return cfg; }
async function people(){
  var l = []; try { l = (await P().profiles()).filter(function(x){ return x && x.active !== false; }); } catch (e) {}
  return l.map(function(x){ return { key: s(x.userId || x.name), name: s(x.name) }; });
}

function wire(body, cfg){
  Array.prototype.forEach.call(body.querySelectorAll('[data-adp]'), function(b){
    b.onclick = function(){ act(b.getAttribute('data-adp'), b, body, cfg); };
  });
}
async function act(a, b, body, cfg){
  ST.msg = '';
  try {
    if (a === 'open') { ST.view = 'period'; ST.perPay = b.getAttribute('data-pay'); return render(body); }
    if (a === 'back') { ST.view = 'list'; return render(body); }
    if (a === 'archive') { ST.showArchive = !ST.showArchive; return render(body); }
    if (a === 'saveSched') {
      if (!isAdmin()) return;
      cfg = await loadCfg();
      cfg.freq = 'biweekly';   /* PAYBIWEEKLY */
      cfg.anchorPayDate = s(body.querySelector('#_adpAnchor').value);
      cfg.lagDays = Math.max(0, Math.min(13, Math.round(n2(body.querySelector('#_adpLag').value))));
      await saveCfg(cfg); say('Pay schedule saved.'); return render(body);
    }
    if (a === 'saveFile') {
      if (!isAdmin()) return;
      cfg = await loadCfg();
      Array.prototype.forEach.call(body.querySelectorAll('[data-cfg]'), function(i){ var p = i.getAttribute('data-cfg').split('.'); if (p.length === 2) cfg[p[0]][p[1]] = s(i.value); else cfg[p[0]] = s(i.value); });
      Array.prototype.forEach.call(body.querySelectorAll('[data-fileno]'), function(i){ var k = i.getAttribute('data-fileno'); if (s(i.value)) cfg.fileNos[k] = s(i.value); else delete cfg.fileNos[k]; });
      cfg.includeBank = !!body.querySelector('#_adpIncBank').checked;
      if (W._gcPayReview) W._gcPayReview.readCompanies(body, cfg);   /* patch PAYREVIEW */
      await saveCfg(cfg); say('ADP file settings saved.'); return render(body);
    }
    if (a === 'loadBank') { return loadBank(body); }
    if (a === 'editBank') { ST.editBank = b.getAttribute('data-key'); return render(body); }
    if (a === 'cancelBank') { ST.editBank = ''; return render(body); }
    if (a === 'saveBank') {
      var key = b.getAttribute('data-key'), f = Array.prototype.filter.call(body.querySelectorAll('[data-adp-form]'), function(x){ return x.getAttribute('data-adp-form') === key; })[0], v = {};
      Array.prototype.forEach.call(f.querySelectorAll('[data-bf]'), function(i){ v[i.getAttribute('data-bf')] = i.value; });
      var pp = (ST.people || []).filter(function(x){ return x.key === key; })[0] || {};
      var r = await post({ op: 'bankSave', empKey: key, name: pp.name, bankName: v.bankName, routing: v.routing, account: v.account, type: v.type, splitMode: v.splitMode, splitValue: v.splitValue });
      v = null; Array.prototype.forEach.call(f.querySelectorAll('input'), function(i){ i.value = ''; });   /* the numbers leave the page */
      if (!r.ok) { say(r.notReady ? "The server isn't set up for bank info yet. Nothing was saved." : (r.error || 'Could not save.'), true); return render(body); }
      ST.editBank = ''; say('Direct deposit saved for ' + (pp.name || 'the employee') + ' (account ' + r.account.acctMasked + ').'); return loadBank(body);
    }
    if (a === 'reveal') {
      var k2 = b.getAttribute('data-key'), r2x = await post({ op: 'bankReveal', empKey: k2 });
      if (!r2x.ok) { say(r2x.error || 'Could not show it.', true); return render(body); }
      ST.reveal[k2] = { routing: r2x.routing, account: r2x.account }; say('Shown — this was logged. Click Hide when done.'); return render(body);
    }
    if (a === 'hide') { delete ST.reveal[b.getAttribute('data-key')]; return render(body); }
    if (a === 'audit') { if (ST.audit) { ST.audit = null; return render(body); } var au = await post({ op: 'audit' }); ST.audit = au.ok ? au.log : []; if (!au.ok) say(au.error || 'Could not read the log.', true); return render(body); }

    var per = ST.per; if (!per) return;
    if ((a === 'download' || a === 'api' || (a === 'to' && /^(ready|sent)$/.test(b.getAttribute('data-to')) && STATUS.indexOf(b.getAttribute('data-to')) > STATUS.indexOf(per.status))) && W._gcPayReview && W._gcPayReview.adpCheck) {   /* patch PAYVOID2 */
      var gone = await W._gcPayReview.adpCheck(per); if (gone) { say(gone, true); return render(body); } }
    if (a === 'save' || a === 'pull' || a === 'to') { if (per.status === 'draft') readRows(body, per); }
    if (a === 'pull') { per.rows = await build(per, cfg); await savePer(cfg, per); say('Reloaded from the approved run; your notes were kept.'); return render(body); }
    if (a === 'save') { await savePer(cfg, per); say('Saved.'); return render(body); }
    if (a === 'to') {
      var to = b.getAttribute('data-to');
      if (!canMove(per.status, to, isAdmin())) { say('That step is not allowed here.', true); return render(body); }
      if (to === 'ready' && (per.pending || []).length) { say('Still waiting for approval: ' + per.pending.join(', ') + '. Approve or deny first.', true); return render(body); }   /* patch PAYFULL */
      if (to === 'ready' && openFlags(per.rows).length) { say('Clear the flags first (fix the number or write a note).', true); return render(body); }
      var wasSt = per.status; move(per, to); await savePer(cfg, per); try { if (W._gcPayReview && W._gcPayReview.adpMark) await W._gcPayReview.adpMark(per, to, wasSt); } catch (e) {}   /* patch PAYFULL: the run itself says so too */
      say('Marked ' + STATUS_LABEL[to] + '.'); return render(body);
    }
    if (a === 'download') {
      var bank = null;
      if (cfg.includeBank) {
        if (!isAdmin()) { say('Only an admin or owner can download a file with bank info.', true); return render(body); }
        var keys = per.rows.filter(function(r){ return r.include; }).map(function(r){ return r.key; });
        var bx = await post({ op: 'bankExport', empKeys: keys });
        if (!bx.ok) { say((bx.error || 'Could not read bank info') + ' — the file was not made.', true); return render(body); }
        bank = {}; bx.accounts.forEach(function(x){ bank[x.empKey] = x; });
      }
      if (W._gcPayReview) cfg = await loadCfg();   /* patch PAYREVIEW: the latest company codes (another computer may have set them) */
      var t = (W._gcPayReview && W._gcPayReview.adpFiles) ? W._gcPayReview.adpFiles(cfg, per, bank, exportTable) : exportTable(cfg, per, bank); bank = null;   /* patch PAYREVIEW: one file per company code */
      if (t.blocked) { say(t.blocked, true); return render(body); }
      (t.files || [t]).forEach(function(f){ download(f.fileName, f.csv); });
      cfg = await loadCfg(); cfg.sendLog.push({ at: new Date().toISOString(), by: me(), period: per.id, run: s(per.fromRun), file: t.fileName, rows: t.rows.length - 1, bank: !!cfg.includeBank }); await saveCfg(cfg);
      say('Downloaded ' + t.fileName + ' (' + (t.rows.length - 1) + ' lines' + (t.skipped.length ? '; left out: ' + t.skipped.map(function(x){ return x.name; }).join(', ') : '') + '). Upload it to ADP, then mark it sent.');
      return render(body);
    }
    if (a === 'api') {
      var r3 = await post({ op: 'apiSubmit', batch: { coCode: cfg.coCode, batchId: batchIdFor(cfg, per), rows: per.rows.filter(function(r){ return r.include; }).map(function(r){
        var L = [];
        if (n2(r.regHours)) L.push({ code: 'REG', hours: r2(r.regHours) });
        if (n2(r.otHours)) L.push({ code: 'OT', hours: r2(r.otHours) });
        [['dayAmount', 'dayRate'], ['commission', 'commission'], ['bonus', 'bonus'], ['correction', 'correction'], ['reimbursement', 'reimbursement']].forEach(function(p){ var c = s(cfg.codes[p[1]]); if (c && n2(r[p[0]])) L.push({ code: c, amount: r2(r[p[0]]) }); });
        return { fileNo: r.fileNo, lines: L }; }) } });
      say(r3.ok ? 'Sent to ADP.' : (r3.error || 'ADP not connected yet — use the export file.'), !r3.ok);
      if (r3.ok) { move(per, 'sent'); await savePer(cfg, per); }
      return render(body);
    }
  } catch (e) { say('Something went wrong: ' + s(e && e.message).slice(0, 120), true); return render(body); }
}
async function loadBank(body){
  ST.people = await people();
  var r = await post({ op: 'bankList' });
  if (!r.ok) { ST.bank = []; ST.bankErr = r.notReady ? "The server isn't set up for bank info yet." : (r.error || 'Could not read direct deposit info.'); }
  else { ST.bank = r.accounts || []; ST.bankErr = ''; }
  return render(body);
}
W._gcAdpRender = async function(body){ if (!ST.people) ST.people = await people(); return render(body); };
W._gcAdpReset = function(){ ST.view = 'list'; ST.status = null; ST.bank = null; ST.reveal = {}; ST.audit = null; ST.people = null; ST.msg = ''; };

/* ── 🧾 Sub check run ───────────────────────────────────────────────────────────────────────────────────── */
var CRK = 'gc_checkrun_settings';
function crsRaw(){ try { return W._gcCheckRunSettings ? W._gcCheckRunSettings() : JSON.parse(localStorage.getItem(CRK) || '{}'); } catch (e) { return {}; } }
function crsSave(o){   /* the same store and the same two steps as the existing check run's own save */
  var keep = Object.assign({}, crsRaw(), o);
  try { localStorage.setItem(CRK, JSON.stringify(keep)); } catch (e) {}
  try { if (W._supaUpsert) W._supaUpsert(CRK, keep); } catch (e) {}
  return keep;
}
function termsOf(inv){ try { if (W._gcSubTerms) return low(W._gcSubTerms(inv)) || 'friday'; } catch (e) {} return termsOfInv(inv); }
function invs(){ var c = W._crm || {}; var l = c.invoices || c.invs || []; return Array.isArray(l) ? l : []; }
function isSupplierName(nm){ try { return !!(W._gcIsSupplierInv && W._gcIsSupplierInv({ sub: nm, vendor: nm, type: 'sub' })); } catch (e) { return false; } }
function subsList(){ var c = W._crm || {}; var l = c.subs || []; return (Array.isArray(l) ? l : []).filter(function(x){ return x && !x.deleted && s(x.company || x.name) && !isSupplierName(s(x.company || x.name)); }); }   /* suppliers' bills are not sub pay */
function setInv(id, patch){
  if (!W._setInvoices) return false;
  W._setInvoices(function(prev){
    var next = (Array.isArray(prev) ? prev : []).map(function(p){ return p && p.id === id ? Object.assign({}, p, patch) : p; });
    try { if (W.idbSet) W.idbSet('invs', next); } catch (e) {}
    try { if (W._supaUpsert) W._supaUpsert('invs', next); } catch (e) {}
    return next;
  });
  return true;
}
var SR = { msg: '', bad: false, payNow: '' }, TYPED = {};
async function renderSubs(body){
  if (!canSee()) { body.innerHTML = '<div style="' + C.card + '"><b>Payroll is for admins and the office.</b></div>'; return; }
  body.setAttribute('data-sr-body', '1');   /* patch PAYFULL */
  try { if (W._gcDavis && W._gcDavis.loadHolds) await W._gcDavis.loadHolds(); } catch (e) {}   /* patch DAVIS: check run */
  var cfg = await loadCfg(), crs = crsOf(crsRaw()), t = today(), dates = subRunDates(crs, cfg, t, 3, invs(), termsOf);
  if (!SR.date) SR.date = (dates.filter(function(d){ return d.date >= t; })[0] || dates[0]).date;
  if (!dates.some(function(d){ return d.date === SR.date; })) dates = dates.concat([{ date: SR.date, kind: SPR() && SPR().paydays(SR.date, 0, 0).some(function(w){ return w.payDate === SR.date; }) ? 'payroll' : 'day' }]).sort(function(a, b){ return a.date < b.date ? -1 : 1; });   /* patch PAYFULL */
  var run = subRun(SR.date, invs(), crs, cfg, t, termsOf);
  var subs = subsList();
  try { var foc = document.activeElement, fid = foc && body.contains(foc) && foc.getAttribute('data-srref'); if (fid) { TYPED[fid] = TYPED[fid] || {}; TYPED[fid].on = true; TYPED[fid].at = foc.selectionStart; } } catch (e) {}   /* patch RUNTYPE */
  body.innerHTML = (SR.msg ? '<div id="_srMsg" style="' + (SR.bad ? C.warn : C.ok) + '">' + esc(SR.msg) + '</div>' : '')
    + '<div style="' + C.card + '"><div style="' + C.h2 + '">🧾 Sub check run</div>'
    + '<div style="' + C.sub + '">Subs are paid as vendors (1099) — never through ADP payroll and never on the ADP file. ' + (crs.cutoffDay === 3 ? 'In by the Wednesday before a payday and approved by your project manager by 2 PM the next day, Thursday: paid that payday. Paydays are the 1st and the 15th; when a payday is a Thursday, both by 2 PM that Wednesday. Otherwise: the next payday.' : 'In by ' + DN[crs.cutoffDay] + ' of a payroll week and approved by the project manager by the day before payday: paid that payday. Otherwise: the next payday.') + '</div>'
    + '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:end;"><label style="font-size:11px;color:#6b7280;">Run date<br><select id="_srDate" data-gc-selfdraw="1" style="' + C.inp + '">'
    + dates.map(function(d){ return '<option value="' + d.date + '"' + (d.date === SR.date ? ' selected' : '') + '>' + short(d.date) + ' ' + d.date + (d.kind === 'payroll' ? ' (payday)' : ' (set for a bill)') + '</option>'; }).join('') + '</select></label>'
    + (isAdmin() ? '<label style="font-size:11px;color:#6b7280;">Cut-off day<br>' + daySel('_srCut', crs.cutoffDay) + '</label><label style="font-size:11px;color:#6b7280;">Pay day<br><span id="_srPay" title="Set in Payroll > Settings" style="display:inline-block;padding:7px 2px;font-size:13px;color:#1f2937;">The 1st and the 15th</span></label><button data-sr="saveRule" style="' + C.btn2 + '">Save rule</button>' : '')
    + '</div></div>'
    + '<div style="' + C.card + '" data-sr-run="' + esc(run.date) + '"><div style="' + C.h2 + '">' + run.lines.length + ' invoice' + (run.lines.length === 1 ? '' : 's') + ' · ' + money(run.total) + ' — pay ' + esc(run.date) + '</div>'
    + tbl(['Sub', 'Invoice', 'Entered', 'Schedule', 'Amount', 'Paid with'], run.lines.map(function(l){
        return '<tr data-sr-line="' + esc(l.id) + '"><td style="' + C.td + '"><b>' + esc(l.sub) + '</b>' + (l.late ? ' <b style="color:#b45309;">late</b>' : '') + '</td><td style="' + C.td + '">' + esc(l.invNum || '—') + '</td><td style="' + C.td + '">' + esc(l.entered) + '</td><td style="' + C.td + '">' + esc(({ weekly: 'Paydays', payroll: 'Same as payroll', manual: 'Per invoice', terms: 'Its own terms' })[l.schedule] || l.schedule) + '</td>'
          + '<td style="' + C.td + 'text-align:right;font-weight:700;">' + money(l.amt) + (l.part ? ppOf().box(l.part) : '') + '</td><td style="' + C.td + 'white-space:nowrap;"><select data-srvia="' + esc(l.id) + '" style="' + C.inp + '"><option value="check">Check #</option><option value="ach">ACH ref</option><option value="bank">Bank file ref</option></select><!-- MONEYREVIEW-B1 --> <input data-srref="' + esc(l.id) + '" placeholder="number / ref" style="' + C.inp + 'width:100px;"> <button data-sr="paid" data-id="' + esc(l.id) + '" style="' + C.btn + '">Mark paid</button>' + (W._gcOwnCheck ? ' ' + W._gcOwnCheck.button(l.id) : '') + '</td></tr>'; }).join(''))
    + '<div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap;"><button data-sr="csv" style="' + C.btn2 + '">Download list (CSV for checks)</button><button data-sr="bank" style="' + C.btn2 + '">🏦 Bank payment file (CSV)</button></div>'
    + '<div style="' + C.sub + 'margin-top:6px;">Bank payment file: the approved bills of this run only, one row per sub, for the bank\'s bulk payment / ACH upload. No sub bank details are kept in the CRM — the bank pays the payee it already has. Retainage held on a bill stays held.<!-- MONEYREVIEW-B2 --></div></div>'
    + (run.held.some(function(l){ return l.waits; }) ? '<div style="' + C.card + '" data-sr-waits><div style="' + C.h2 + '">Waiting for a project manager</div>' + tbl(['Sub', 'Entered', 'Amount', 'Who', 'What it needs'], run.held.filter(function(l){ return l.waits; }).map(function(l){ return '<tr data-sr-wait="' + esc(l.id) + '"><td style="' + C.td + '">' + esc(l.sub) + '</td><td style="' + C.td + '">' + esc(l.entered) + '</td><td style="' + C.td + '">' + money(l.amt) + '</td><td style="' + C.td + 'font-weight:700;">' + esc(l.pm || 'Admin or office') + '</td><td style="' + C.td + 'color:#b45309;">' + esc(l.why) + '</td></tr>'; }).join('')) + '</div>' : '')   /* patch PAYFULL */
    + (run.held.some(function(l){ return !l.waits; }) ? '<div style="' + C.card + '"><div style="' + C.h2 + '">Held back</div>' + tbl(['Sub', 'Entered', 'Amount', 'Why'], run.held.filter(function(l){ return !l.waits; }).map(function(l){ return '<tr><td style="' + C.td + '">' + esc(l.sub) + '</td><td style="' + C.td + '">' + esc(l.entered) + '</td><td style="' + C.td + '">' + money(l.amt) + (l.part ? ppOf().box(l.part) : '') + '</td><td style="' + C.td + 'color:#b45309;">' + esc(l.why) + (l.davis ? ' <button data-db-stop="' + esc(l.id) + '" style="' + C.btn2 + '">What is missing</button>' : '') + '</td></tr>'; }).join('')) + '</div>' : '')
    + (SPR() && SPR().runRows ? SPR().runRows(SR.date, termsOf) : '')   /* patch PAYFULL: what is not on it and why; our own checks */
    + payNowCard(run, crs)
    + '<div style="' + C.card + '"><div style="' + C.h2 + '">Pay schedule per sub</div><div style="' + C.sub + '">New subs are paid on the paydays, the 1st and the 15th. Admin or office can change it.</div>'
    + tbl(['Sub', 'Schedule'], subs.map(function(su){ var nm = s(su.company || su.name), t0 = termsOf({ sub: nm, type: 'sub' }), sch = schedOfTerms(t0);
        return '<tr><td style="' + C.td + '">' + esc(nm) + '</td><td style="' + C.td + '"><select data-srsched="' + esc(nm) + '" data-was="' + esc(sch) + '" style="' + C.inp + '">' + Object.keys(SUB_SCHED).filter(function(o){ return o !== 'terms' || sch === 'terms'; }).map(function(o){ return '<option value="' + o + '"' + (o === sch ? ' selected' : '') + '>' + esc(o === 'terms' ? 'Its own terms (' + t0 + ')' : SUB_SCHED[o]) + '</option>'; }).join('') + '</select></td></tr>'; }).join(''))
    + '<button data-sr="saveSched" style="' + C.btn2 + 'margin-top:8px;">Save schedules</button></div>';
  /* patch RUNTYPE: a number typed for the next bill while this one is being saved stays in its line */
  Array.prototype.forEach.call(body.querySelectorAll('[data-srref],[data-srvia]'), function(x){
    var v = x.hasAttribute('data-srvia'), id = x.getAttribute(v ? 'data-srvia' : 'data-srref'), was = TYPED[id];
    if (was && was[v ? 'via' : 'ref']) x.value = was[v ? 'via' : 'ref'];
    x.addEventListener(v ? 'change' : 'input', function(){ (TYPED[id] = TYPED[id] || {})[v ? 'via' : 'ref'] = x.value; });
    if (!v && was && was.on) { was.on = false; try { x.focus(); x.setSelectionRange(was.at, was.at); } catch (e) {} }
  });
  Array.prototype.forEach.call(body.querySelectorAll('[data-sr]'), function(b){ b.onclick = function(){ srAct(b.getAttribute('data-sr'), b, body, run, crs); }; });
  var ds = body.querySelector('#_srDate'); if (ds) ds.onchange = function(){ SR.date = ds.value; SR.msg = ''; renderSubs(body); };
}
function daySel(id, v){ return '<select id="' + id + '" style="' + C.inp + '">' + DN.map(function(d, i){ return '<option value="' + i + '"' + (i === +v ? ' selected' : '') + '>' + d + '</option>'; }).join('') + '</select>'; }
function tbl(h, rows){ return '<div style="overflow-x:auto;"><table style="width:100%;border-collapse:collapse;"><thead><tr>' + h.map(function(x){ return '<th style="' + C.th + '">' + x + '</th>'; }).join('') + '</tr></thead><tbody>' + (rows || '<tr><td style="' + C.td + 'color:#9ca3af;" colspan="' + h.length + '">Nothing here.</td></tr>') + '</tbody></table></div>'; }
function payNowCard(run, crs){
  var open = invs().filter(function(iv){ return iv && low(iv.type) === 'sub' && !(SPR() && SPR().dead ? SPR().dead(iv) : isPaid(iv)) && !(ppOf() && ppOf()(iv).done); });
  return '<div style="' + C.card + '"><div style="' + C.h2 + '">Pay now (outside the run)</div><div style="' + C.sub + '">For a sub who must be paid right away. A reason is required and kept in the log.</div>'
    + '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:end;"><select id="_pnInv" style="' + C.inp + 'max-width:320px;">' + open.map(function(iv){ return '<option value="' + esc(iv.id) + '" data-left="' + leftOf(iv) + '">' + esc((iv.sub || '(no sub)') + ' · ' + money(leftOf(iv)) + (ppOf() && ppOf()(iv).part ? ' left' : '') + (iv.invNum ? ' · inv ' + iv.invNum : '') + (ppOf() && ppOf().cleared && !ppOf().cleared(iv) ? ' · not approved yet' : '')) + '</option>'; }).join('') + '</select>'
    + '<input id="_pnReason" placeholder="Reason (required)" style="' + C.inp + 'width:220px;"><input id="_pnRef" placeholder="Check # / ACH ref" style="' + C.inp + 'width:130px;">'
    + '<button data-sr="payNow" style="' + C.btnW + '">Pay now</button></div>'
    + (crs.payNowLog.length ? '<div style="font-size:11px;color:#6b7280;margin-top:8px;" data-sr-log>' + crs.payNowLog.slice(-10).reverse().map(function(x){ return esc(s(x.at).slice(0, 16).replace('T', ' ') + ' ' + x.by + ' paid ' + x.sub + ' ' + money(x.amt) + ' — ' + x.reason); }).join('<br>') + '</div>' : '')
    + '</div>';
}
async function srAct(a, b, body, run, crs){
  SR.msg = ''; SR.bad = false;
  if (a === 'saveRule') { if (!isAdmin()) return; crsSave({ cutoffDay: +body.querySelector('#_srCut').value }); if (SPR()) await SPR().load(); SR.date = ''; SR.msg = 'Check-run rule saved.'; return renderSubs(body); }
  if (a === 'saveSched') {   /* saved as the sub's pay terms, with the CRM's own tool (on the sub record), then the invoices are re-stamped */
    var n = 0, bad = '';
    Array.prototype.forEach.call(body.querySelectorAll('[data-srsched]'), function(sel){
      var v = sel.value, nm = sel.getAttribute('data-srsched'); if (v === sel.getAttribute('data-was') || !TERMS_OF[v]) return;
      var r = null;
      try { if (W._gcVendorAcct && W._gcVendorAcct.setVendor) r = W._gcVendorAcct.setVendor(nm, { payTerms: TERMS_OF[v] }); else r = { ok: !!(W._gcSetSubDefaultTerms && W._gcSetSubDefaultTerms(nm, TERMS_OF[v])) }; } catch (e) { r = { ok: false, error: e.message }; }
      if (r && r.ok) n++; else bad = (r && r.error) || 'Could not save ' + nm;
    });
    try { if (W._gcStampSubTerms) await W._gcStampSubTerms(true); } catch (e) {}
    SR.msg = bad || ('Pay schedule saved for ' + n + ' sub' + (n === 1 ? '' : 's') + '.'); SR.bad = !!bad; return renderSubs(body);
  }
  if (a === 'csv') { download('sub-check-run-' + run.date + '.csv', subRunCsv(run)); SR.msg = 'Downloaded the list for ' + run.date + '.'; return renderSubs(body); }
  if (a === 'bank') {   /* patch MONEYREVIEW-B3 (owner 12/14, Review 6 decision 1): the bank's ACH upload from the approved bills (moneyreview.js) */
    var bf = W._gcMoneyReview && W._gcMoneyReview.bankFile ? W._gcMoneyReview.bankFile(run, invs()) : null;
    if (!bf) { SR.msg = 'Reload the page and try again.'; SR.bad = true; return renderSubs(body); }
    if (!bf.payees) { SR.msg = 'No approved bills in this run yet' + (bf.left.length ? ' (' + bf.left.length + ' waiting: ' + bf.left.slice(0, 3).map(function(x){ return x.sub + ' — ' + x.why; }).join('; ') + ')' : '') + '.'; SR.bad = true; return renderSubs(body); }
    download('bank-payments-' + run.date + '.csv', bf.csv);
    if (bf.paid) crsSave({ bankFiles: (Array.isArray(crs.bankFiles) ? crs.bankFiles : []).concat([{ date: run.date, at: new Date().toISOString(), by: me(), paid: bf.paid }]).slice(-12) });   /* patch BILLONCE */
    SR.msg = 'Bank payment file for ' + run.date + ': ' + bf.payees + ' sub' + (bf.payees === 1 ? '' : 's') + ', ' + money(bf.total) + (bf.left.length ? ' — left out ' + bf.left.length + ': ' + bf.left.slice(0, 3).map(function(x){ return x.sub + ' (' + x.why + ')'; }).join(', ') : '') + '. Upload it in the bank, then mark each line paid with the bank ref.';
    return renderSubs(body);
  }
  if (a === 'paid') {
    var id = b.getAttribute('data-id'), ref = s((body.querySelector('[data-srref="' + id + '"]') || {}).value), via = s((body.querySelector('[data-srvia="' + id + '"]') || {}).value) || 'check';
    if (W._gcDavis && W._gcDavis.stop && W._gcDavis.stop(id)) return;   /* patch DAVIS */
    if (ppOf() && ppOf().pay) {   /* patch BILLONCE: one place pays a bill; the bank file closes only what it paid, the retainage stays held back */
      var sh = (run.lines.filter(function(l){ return l.id === id; })[0] || {}).amt, amt = null;
      if (via === 'bank') { var bfs = (Array.isArray(crs.bankFiles) ? crs.bankFiles : []).filter(function(f){ return f && f.date === run.date && f.paid && f.paid[id] != null && !(f.off && f.off[id]); }), nf = bfs.length ? null : W._gcMoneyReview && W._gcMoneyReview.bankFile ? W._gcMoneyReview.bankFile(run, invs()) : null; amt = bfs.length ? bfs[bfs.length - 1].paid[id] : nf && nf.paid && nf.paid[id] != null ? nf.paid[id] : null; if (nf && nf.paid && nf.paid[id] == null) { SR.msg = 'The bank file does not pay this bill. Nothing was recorded.'; SR.bad = true; return renderSubs(body); } }
      var rp = await ppOf().pay(id, { shown: via === 'bank' ? null : sh, amount: amt, checkNo: ref, method: via, by: me(), more: { paidRun: run.date } });
      if (rp.ok) delete TYPED[id];   /* patch RUNTYPE */
      SR.msg = !rp.ok ? rp.error : rp.left > 0.004 ? 'Paid ' + money(rp.amount) + '. ' + money(rp.left) + ' is still owed' + (ppOf()(ppOf().find(id)).retOnly ? ': the retainage stays held back.' : '.') : 'Marked paid.'; SR.bad = !rp.ok; return renderSubs(body);
    }
    var pp = ppOf(), b0 = pp && pp.find(id), old = !pp ? '' : pp.stale(b0, (run.lines.filter(function(l){ return l.id === id; })[0] || {}).amt); if (old) { SR.msg = old; SR.bad = true; return renderSubs(body); }   /* patch PARTPAID */
    setInv(id, Object.assign(pp ? pp.close(b0, { date: today(), checkNo: ref, method: via, by: me() }) : {}, { status: 'paid', paid: true, paidDate: today(), checkNo: via === 'check' ? ref : '', payRef: ref, paidVia: via, paidBy: me(), paidRun: run.date, updatedAt: new Date().toISOString() }));
    SR.msg = 'Marked paid.'; return renderSubs(body);
  }
  if (a === 'payNow') {
    var iid = s(body.querySelector('#_pnInv') && body.querySelector('#_pnInv').value), why = s(body.querySelector('#_pnReason').value), rf = s(body.querySelector('#_pnRef').value);
    if (!iid) { SR.msg = 'Pick the invoice.'; SR.bad = true; return renderSubs(body); }
    if (W._gcDavis && W._gcDavis.stop && W._gcDavis.stop(iid)) return;   /* patch DAVIS */
    if (why.length < 3) { SR.msg = 'Pay now needs a reason.'; SR.bad = true; return renderSubs(body); }
    var lk = SPR() && SPR().papers ? SPR().papers(ppOf().find(iid) || {}) : null;   /* patch PAYFULL: without the papers it is said first; the second press pays, with the reason kept */
    if (lk && SR.sure !== iid + '|' + why) { SR.sure = iid + '|' + why; SR.msg = lk.why + '. Press Pay now again to pay anyway; your reason is kept.'; SR.bad = true; await renderSubs(body); var ri = body.querySelector('#_pnReason'), rr = body.querySelector('#_pnRef'), rs = body.querySelector('#_pnInv'); if (rs) rs.value = iid; if (ri) ri.value = why; if (rr) rr.value = rf; return; }
    SR.sure = '';
    var iv = invs().filter(function(x){ return x && x.id === iid; })[0] || {}, at = new Date().toISOString(), left = leftOf(iv);
    if (ppOf() && ppOf().pay) {   /* patch BILLONCE */
      var o1 = body.querySelector('#_pnInv').selectedOptions[0], rn = await ppOf().pay(iid, { shown: o1 && o1.getAttribute('data-left'), checkNo: rf, method: 'check', by: me(), anyway: true /* outside the run on purpose, with a reason */, row: lk ? { noPapers: lk.why, why: why } : { why: why }, more: { paidVia: 'pay-now', payNow: { at: at, by: me(), reason: why } } });
      if (!rn.ok) { SR.msg = rn.error; SR.bad = true; return renderSubs(body); }
      crsSave({ payNowLog: crs.payNowLog.concat([{ at: at, by: me(), invId: iid, sub: s(iv.sub), amt: rn.amount, reason: why, ref: rf }]) }); SR.msg = 'Paid now — logged with the reason.'; return renderSubs(body);
    }
    var pn = ppOf(), po = body.querySelector('#_pnInv').selectedOptions[0], od = !pn ? '' : pn.stale(iv, po && po.getAttribute('data-left')); if (od) { SR.msg = od; SR.bad = true; return renderSubs(body); }   /* patch PARTPAID */
    setInv(iid, Object.assign(pn ? pn.close(iv, { date: today(), checkNo: rf, method: 'check', by: me() }) : {}, { status: 'paid', paid: true, paidDate: today(), checkNo: rf, payRef: rf, paidVia: 'pay-now', paidBy: me(), payNow: { at: at, by: me(), reason: why }, updatedAt: at }));
    crsSave({ payNowLog: crs.payNowLog.concat([{ at: at, by: me(), invId: iid, sub: s(iv.sub), amt: left, reason: why, ref: rf }]) });
    SR.msg = 'Paid now — logged with the reason.'; return renderSubs(body);
  }
}
W._gcSubRunRender = renderSubs;
W._gcSubRunShow = function(d, body){ SR.date = s(d); SR.msg = ''; if (body) renderSubs(body); };   /* patch PAYFULL */

/* The Friday "Checks to write" list (window._gcChecksDue) follows each sub's pay schedule too: a "same as payroll" sub waits
   for the payroll pay date; a "per invoice / manual" sub is held there (paid with Pay now). Wrapped ONCE; the wrapper keeps
   the flags of what it wraps (the same way the other check-run hooks do), so nothing is wrapped twice. No cloud reads. */
function hookChecksDue(){
  var f = W._gcChecksDue;
  if (typeof f !== 'function' || f.__adpsched) return !!(f && f.__adpsched);
  var w = async function(onDate){
    var out = await f.apply(this, arguments);
    try {
      if (!out || !Array.isArray(out.subs)) return out;
      var day = s(onDate || out.date || today()).slice(0, 10), crs = crsOf(crsRaw()), keep = [];
      out.subs.forEach(function(r){
        var iv = invs().filter(function(x){ return x && x.id === r.id; })[0];
        if (!iv || s(iv.payDateOverride)) { keep.push(r); return; }
        var sch = schedOfTerms(termsOf(iv));
          if (sch !== 'manual') { keep.push(r); return; }   /* patch PAYFULL: payroll Fridays for all of them (the list itself asked the rule) */
        out.total = r2(n2(out.total) - n2(r.amt));
        r.why = 'Per invoice / manual — pay it with Pay now'; (out.blocked = out.blocked || []).push(r);
      });
      out.subs = keep;
    } catch (e) {}
    return out;
  };
  Object.keys(f).forEach(function(k){ w[k] = f[k]; });
  w.__adpsched = true; W._gcChecksDue = w; return true;
}
/* "Next pay run" (same as payroll) subs are paid on the ADP pay date; "per invoice / manual" ones get no automatic date.
   Every other terms value goes on to the CRM's own rules (the wrappers already there are kept, with their flags). */
function hookSubPayDate(){
  var f = W._gcSubPayDate;
  if (typeof f !== 'function' || f.__adpsched) return !!(f && f.__adpsched);
  var w = function(inv){
    try {
      if (inv && !s(inv.payDateOverride)) {
        var t = termsOf(inv);
        if (t === 'manual') return '';
      }
    } catch (e) {}
    return f.apply(this, arguments);
  };
  Object.keys(f).forEach(function(k){ w[k] = f[k]; });
  w.__adpsched = true; W._gcSubPayDate = w; return true;
}
[0, 3000, 12000].forEach(function(ms){ setTimeout(function(){ try { if (P()) loadCfg().catch(function(){}); hookChecksDue(); hookSubPayDate(); } catch (e) {} }, ms); });
W._gcAdp.render = W._gcAdpRender; W._gcAdp.renderSubs = renderSubs;
})();
