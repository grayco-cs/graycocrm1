/* ============================================================================
   GrayCo — PAYROLL & TIME, ADP PAYS (patch PAYREVIEW, owner decisions 12/14, review 7)   /payreview-ui.js
   The rules: /payreview-core.js (window._gcPayReviewCore — the server requires the same file, netlify/functions/_lib/payreview.js).

   What this page part does (no timers of its own; nothing polls the cloud; nothing is sent to anyone):
     1. THE 1ST AND THE 15TH (patch PAYREL, owner 12/28): the CRM's pay-period helpers (_gcPayPeriodFor, _gcPayPeriodContaining, _gcCurrentPayPeriod,
        _gcNextPayPeriod, _gcPrevPayPeriod, _gcCommissionWindow, _gcPayApprove) answer from paydays-core.js — Run Payroll, Enter by hand, the ADP
        hand-off, the sub check run and the server all agree. "Paid through" (the last work day already paid) is an Admin setting (Payroll →
        Settings) and has no default: without it no period is given.
     2. ADP gets gross pay and hours only: the Run Payroll screen hides the CRM's withholding / net columns (ADP figures them).
     3. The ADP sheet is taken from the APPROVED run's frozen snapshot (run.adpSnapshot, taken when the run is approved) — never rebuilt.
     4. One ADP file per company code; each employee is mapped to a company (ADP file settings, admin); unmapped → the download is blocked
        with the list.
     5. Payroll → 🏦 ADP hand-off → "Server payroll drafts": the server's draft (6 AM of the approval Wednesday), every line and how it was
        figured; approving its ✅ Approvals card saves it here as the approved run (window._gcPayReviewApply, through srvapply).
     7. Commission: one calculator — a confirmed contract's terms (paid when the customer pays, even when the paper says "earned when
        completed": a note says so), otherwise the job pay structure.
   Who: payroll (admins + the payroll office) by role, never by name.
   ============================================================================ */
(function(){
'use strict';
var W = window;
if (W.__GC_PAYREVIEW__) return; W.__GC_PAYREVIEW__ = true;
var CORE = W._gcPayReviewCore; if (!CORE) { try { console.warn('[GC] PAYREVIEW: payreview-core.js did not load'); } catch (e) {} return; }
function s(v){ return v == null ? '' : String(v).trim(); }
function n2(v){ var x = parseFloat(String(v == null ? '' : v).replace(/[$,]/g, '')); return isFinite(x) ? x : 0; }
function r2(v){ return Math.round(n2(v) * 100) / 100; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(v){ return '$' + n2(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function lsGet(k){ try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
function lsSet(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
function P(){ return W.__GC_PAY || null; }
function canSee(){ try { return !!(P() && P().canSee()); } catch (e) { return false; } }
function isAdmin(){ try { return !!(P() && P().isAdmin()); } catch (e) { return false; } }
function todayC(){ try { var o = {}; new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()).forEach(function(p){ o[p.type] = p.value; }); return o.year + '-' + o.month + '-' + o.day; } catch (e) { return new Date().toISOString().slice(0, 10); } }

/* ── 1. the schedule (synchronous: the copy of payrollSettings this computer keeps — gc_pay_schedule + gc_pay_anchor) ── */
var PDC = W._gcPayDaysCore;
function setNow(){ return Object.assign({}, lsGet('gc_pay_schedule') || {}, lsGet('gc_pay_anchor') || {}); }
function sched(){ return CORE.sched(setNow()); }
function adjust(d){ try { return W._gcPayDateAdjust ? W._gcPayDateAdjust(d) : d; } catch (e) { return d; } }
function nice(d){ return d ? PDC.nice(s(d).slice(0, 10)) : ''; }
function shape(p){ var o = {}; ['id', 'k', 'start', 'end', 'payday', 'nominal', 'moved', 'label', 'weeks', 'old', 'approveDay', 'adpDay', 'adpHour', 'sameDay', 'lastDay', 'needs', 'say', 'empty', 'flags'].forEach(function(x){ if (p[x] !== undefined) o[x] = p[x]; });
  o.frequency = p.old ? 'biweekly' : CORE.FREQ; o.perYear = p.perYear || CORE.PER_YEAR; return o; }
function remember(set){ if (set && typeof set === 'object') lsSet('gc_pay_anchor', { payAnchorStart: s(set.payAnchorStart), payAnchorConfirmed: set.payAnchorConfirmed === true, payPaidThrough: s(set.payPaidThrough) }); }
W._gcPayPeriodFor = function(ds){ return shape(CORE.periodFor(sched(), s(ds).slice(0, 10) || todayC(), adjust)); };
W._gcPayPeriodContaining = function(ds){ return shape(CORE.periodContaining(sched(), s(ds).slice(0, 10) || todayC(), adjust)); };
W._gcCurrentPayPeriod = function(){ return W._gcPayPeriodFor(todayC()); };
W._gcNextPayPeriod = function(p){ p = p && p.payday ? p : W._gcCurrentPayPeriod(); return W._gcPayPeriodFor(CORE.addDays(p.payday, 1)); };
/* the check before one: back over the change (the last one of the calendar before was paid Dec 24, 2026) */
W._gcPrevPayPeriod = function(p){ p = p && p.payday ? p : W._gcCurrentPayPeriod(); if (!p.old && p.k > 0) return shape(CORE.periodAt(sched(), p.k - 1)); return W._gcPayPeriodFor(p.old ? CORE.addDays(p.payday, -14) : '2026-12-24'); };
/* which commission a run carries: turned in by the approval Wednesday of its payday, from the day after the approval before */
W._gcCommissionWindow = function(from, to, payDate){
  try { var sc = sched(), pd = s(payDate).slice(0, 10), per = pd ? CORE.periodFor(sc, pd) : CORE.periodContaining(sc, s(to).slice(0, 10)); if (per && !per.old && per.payday && (pd ? per.payday === pd : per.end === s(to).slice(0, 10))) { var w = CORE.commissionWindow(sc, per); return { from: w.from || from, to: w.to || to }; } } catch (e) {}
  return { from: from, to: to }; };
/* the clock of a run: the work week it is read in, and from which day (the Sunday of a first week that is partly paid already: overtime looks at the whole week) */
W._gcPayClockWin = function(from, to, payDate){
  var sc = sched(), f = s(from).slice(0, 10), t = s(to).slice(0, 10), pd = s(payDate).slice(0, 10), wk = f ? CORE.workweekOf(sc, f) : '';
  if (!f || (pd ? pd < CORE.FIRST_PAY : t <= '2026-12-23')) return { weekStartDay: wk ? CORE.dow(wk) : sc.old.weekStartDay, clockFrom: '' };
  var sun = CORE.addDays(f, -CORE.dow(f)); return { weekStartDay: 0, clockFrom: sun < f && sc.paidThrough && CORE.addDays(f, -1) === sc.paidThrough ? sun : '' };
};
W._gcWorkWeekStart = function(day){ return CORE.workweekOf(sched(), s(day).slice(0, 10)); };
W._gcPayApprove = function(day){
  var t = s(day).slice(0, 10) || todayC(), per = CORE.periodFor(sched(), t, adjust), PD = W._gcPayDay || {};
  var ap = per.approveDay || (PD.prevBizDay ? PD.prevBizDay(per.payday) : CORE.addDays(per.payday, -1)), wd = function(d){ return PD.wdName ? PD.wdName(d) : d; };
  return { today: ap === t, approveDay: ap, payday: per.payday, nominal: per.nominal, moved: per.payday !== per.nominal, why: per.payday !== per.nominal && PD.why ? PD.why(per.nominal) : '', approveWd: wd(ap), payWd: wd(per.payday), isPayDay: per.payday === t };
};
W._gcSetPayrollAnchor = function(){ try { console.log('[GC] Paydays are the 1st and the 15th — set "Paid through" in 💵 Payroll → Settings (admin).'); } catch (e) {} };
/* the copy of the anchor this computer keeps, refreshed when payroll settings load (once, like the schedule's own copy) */
(W.__GC_NATIVE_SETTIMEOUT__ || setTimeout)(function(){ try { if (P() && P().settings) P().settings().then(remember, function(){}); } catch (e) {} }, 1800);

/* ── PAYBIWEEKLY (owner 12/18): the schedule words, the work-week cut-off and who may be paid weekly ─────────────────────────────
   · _gcPaySchedule / _gcPayHoursCutoff answer from the payday rule (work weeks Sunday to Saturday), so Run Payroll's
     words, overtime weeks (weekKey) and the contract run view agree with the server's draft.
   · W-2 employees are ALWAYS paid with the payroll (the 1st and the 15th; the stored word stays "biweekly"); only 1099 contractors may be weekly (by worker type, never a name). An old W-2 record set to
     weekly is read as every 2 weeks (payFreqOf) and stored that way on the next payroll-profile save; admins get a one-time notice with the count. */
var DN7 = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
W._gcPaySchedule = function(){ var sc = sched(); return { weekStartDay: sc.weekStartDay, payLagDays: sc.old.payLagDays, endDay: sc.endDay, payDay: null, label: sc.label, freq: CORE.FREQ, anchor: sc.anchor, needs: sc.needs }; };
W._gcPayHoursCutoff = function(){ return sched().endDay; };
var NOTICE_KEY = 'gc_pay_w2weekly_notice';
function fromCloud(v){
  try {
    if (!v || typeof v !== 'object' || Array.isArray(v) || !Object.keys(v).length) return;   /* nothing read: keep what we have */
    remember(v);
    if (((v.weekStartDay != null && v.weekStartDay !== '') || (v.hoursCutoffDay != null && v.hoursCutoffDay !== '')) && W._gcPaySetSchedule) W._gcPaySetSchedule(v);
  } catch (e) {}
}
function freqOf(p){ return CORE.payFreqOf(p || {}); }
function freqLabel(p){ return freqOf(p) === 'weekly' ? 'Every week (1099)' : '1st and 15th (24 a year)'; }
function freqOptionsHtml(p){
  var cur = freqOf(p || {});
  return CORE.allowedFreqs(p || {}).map(function(v){ return '<option value="' + v + '"' + (cur === v ? ' selected' : '') + '>' + (v === 'weekly' ? 'Every week — 1099 contractors only' : '1st and 15th (24 a year)') + '</option>'; }).join('');
}
/* the profile editor: the "How often paid" choices follow the pay type picked on the same card */
function wireFreq(body){
  if (!body) return;
  var per = body.querySelector('select[data-p="period"]'), pt = body.querySelector('select[data-p="payType"]'), dt = body.querySelector('select[data-p="dayTax"]');
  if (!per || !pt) return;
  var redo = function(){ var p = { payType: pt.value, dayTax: dt ? dt.value : '', period: per.value }; per.innerHTML = freqOptionsHtml(p); per.title = CORE.is1099(p) ? '' : 'W-2 employees are paid on the 1st and the 15th (ADP). Weekly is for 1099 contractors only.'; };
  pt.addEventListener('change', redo); if (dt) dt.addEventListener('change', redo); redo();
}
function noticeGet(){ return lsGet(NOTICE_KEY) || null; }
function noteFixed(n){ n = parseInt(n, 10) || 0; if (n <= 0) return; var o = noticeGet(); if (o && o.shown) return; lsSet(NOTICE_KEY, { n: Math.max(n, (o && o.n) || 0), at: new Date().toISOString(), shown: false }); }
function noticeText(n){ return n + ' W-2 employee' + (n === 1 ? ' was' : 's were') + ' set to weekly; W-2 employees are paid on the 1st and the 15th.'; }
/* the one-time notice (admins): shown until an admin taps "Got it" */
function w2NoticeHtml(){
  if (!isAdmin()) return ''; var o = noticeGet(); if (!o || o.shown || !(o.n > 0)) return '';
  return '<div data-pr-w2notice="' + o.n + '" style="background:#fffbeb;border:1px solid #fcd34d;color:#92400e;border-radius:10px;padding:10px 14px;font-size:12px;margin-bottom:12px;display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;">'
    + '<span>⚠ ' + esc(noticeText(o.n)) + ' Weekly is for 1099 contractors only.</span>'
    + '<button type="button" onclick="window._gcPayReview.w2NoticeDone(this)" style="padding:5px 10px;border-radius:7px;border:1px solid #d1d5db;background:#fff;font-size:12px;cursor:pointer;">Got it</button></div>';
}
function w2NoticeDone(btn){ var o = noticeGet() || {}; o.shown = true; o.shownAt = new Date().toISOString(); lsSet(NOTICE_KEY, o); try { var b = btn && btn.closest && btn.closest('[data-pr-w2notice]'); if (b) b.remove(); } catch (e) {} }
/* the payroll page's profile list: read W-2 weekly as every 2 weeks; saved lists never carry a W-2 weekly */
function wrapPay(){
  var p = P(); if (!p || p.__pbwWrapped) return !!p;
  if (typeof p.profiles === 'function') { var rd = p.profiles; p.profiles = function(){ return Promise.resolve(rd.apply(this, arguments)).then(function(list){ if (!Array.isArray(list)) return list; var n = CORE.normalizeFreqs(list); noteFixed(n.fixed.length); return list;   /* counted, never changed in place (no sync write); every screen reads a W-2 as every 2 weeks */ }); }; }
  if (typeof p.saveProfiles === 'function') { var sv = p.saveProfiles; p.saveProfiles = function(list){ var n = 0; if (Array.isArray(list)) list.forEach(function(x){ var was = x && String(x.period || x.frequency || '').toLowerCase(); if (CORE.fixFreq(x) && was === 'weekly') n++; }); noteFixed(n); return sv.apply(this, arguments); }; }
  /* ANCHOREV (12/22): the first period start an admin saved was kept only on the computer that saved it — every other computer used the
     default pay weeks. Now every read of the payroll settings brings it (and the work week) to this computer. */
  ['settings', 'get'].forEach(function(fn){ var rd = p[fn]; if (typeof rd !== 'function') return;
    p[fn] = function(k){ return Promise.resolve(rd.apply(this, arguments)).then(function(v){ if (fn === 'settings' || (p.K_SET && k === p.K_SET)) fromCloud(v); return v; }); }; });
  p.__pbwWrapped = true; return true;
}
/* the Pay structures screen (one frequency per person): W-2 → the 1st and the 15th; weekly is refused for a W-2 */
function wrapFreqFns(){
  var gf = W._gcPayFrequency;
  if (typeof gf === 'function' && !gf.__pbw) {
    var nf = function(x){
      var p = (x && typeof x === 'object') ? x : null, nm = p ? String(p.name || '') : String(x || ''), map = lsGet('gc_pay_frequency') || {};
      try { gf.apply(this, arguments); } catch (e) {}
      var w2 = !CORE.is1099(p || {}), f = w2 ? 'biweekly' : CORE.payFreqOf(Object.assign({}, p || {}, { period: (p && (p.frequency || p.period)) || map[nm] || 'biweekly' }));
      return { frequency: f, periods: f === 'weekly' ? 52 : 24, w2: w2, words: f === 'weekly' ? 'paid every week (1099)' : 'paid on the 1st and the 15th' }; };
    nf.__pbw = true; W._gcPayFrequency = nf;
  }
  var sf = W._gcSetPayFrequency;
  if (typeof sf === 'function' && !sf.__pbw) {
    var ns = async function(name, freq){
      if (String(freq || '').toLowerCase() === 'weekly') {
        var profs = []; try { profs = (P() && P().profiles) ? await P().profiles() : []; } catch (e) { profs = []; }
        var pr = (profs || []).filter(function(x){ return x && String(x.name || '').trim().toLowerCase() === String(name || '').trim().toLowerCase(); })[0] || {};
        if (!CORE.is1099(pr)) return false;   /* W-2 → never weekly */
      }
      return sf.apply(this, arguments);
    };
    ns.__pbw = true; W._gcSetPayFrequency = ns;
  }
}
wrapPay(); wrapFreqFns();
(W.__GC_NATIVE_SETTIMEOUT__ || setTimeout)(function(){ wrapPay(); wrapFreqFns(); try { if (canSee() && P().settings) P().settings().catch(function(){}); } catch (e) {} }, 2600);

/* Payroll → Settings: the paydays and "Paid through" (admin). Nothing is filled in by the CRM: empty = no payroll is made */
function settingsRowHtml(set, CSS){
  var sc = CORE.sched(set || {}), td = (CSS && CSS.td) || 'padding:6px 8px;', inp = (CSS && CSS.inp) || '', a = isAdmin();
  return '<tr data-pr-payday-row="1"><td style="' + td + '"><b>Paydays</b><div style="font-size:11px;color:#64748b;">' + esc(sc.label) + '</div></td><td style="' + td + '"><b>The 1st and the 15th</b><div data-pr-nextpay="1" style="font-size:12px;color:#334155;margin-top:3px;">' + nextTwo(sc) + '</div></td></tr>'
    + '<tr data-pr-anchor-row="1"><td style="' + td + '"><b>Paid through</b><div style="font-size:11px;color:#64748b;">The last work day that is already paid. The first check starts the day after. Look at the last payroll report from ADP: the end date of the pay period.</div>'
    + (sc.needs ? '<div data-pr-anchor-note="1" style="font-size:12px;color:#b45309;font-weight:700;margin-top:3px;">⚠ Needed before the first payroll of the 1st and 15th can be made.</div>' : '') + '</td>'
    + '<td style="' + td + '"><input type="date" data-pr-paidthrough="1" data-was="' + esc(sc.paidThrough) + '" value="' + esc(sc.paidThrough) + '" onchange="window._gcPayReview.paidThroughSay(this)" style="' + inp + '"' + (a ? '' : ' disabled') + '>'
    + '<div data-pr-pt-say="1" style="font-size:12px;margin-top:4px;color:#334155;">' + (sc.needs ? '' : esc(sayPer(CORE.periodFor(sc, todayC())))) + '</div>'
    + (a ? '' : '<div style="font-size:11px;color:#64748b;">Only an admin changes it.</div>') + '</td></tr>';
}
function sayPer(p){ return !p || p.old ? '' : p.say ? p.say : 'The check of ' + nice(p.payday) + ' pays ' + nice(p.start) + ' to ' + nice(p.end) + '.'; }
function nextTwo(sc){ var p = PDC.periodFor(sc, todayC()), q = PDC.periodAt(sc, p.k + 1); return [p, q].map(function(x){ return '<b>' + esc(nice(x.payday)) + '</b>: approve ' + esc(nice(x.approveDay)) + ', to ADP by ' + esc(nice(x.adpDay)) + ', 4 PM'; }).join('<br>'); }
/* what the picked day means, before it is saved */
async function paidThroughSay(i){
  var box = i && i.parentNode && i.parentNode.querySelector('[data-pr-pt-say]'); if (!box) return; var r = await paidThroughCheck(i.value);
  box.setAttribute('data-ok', r.ok ? '1' : '0'); box.style.color = r.ok ? '#166534' : '#b91c1c';
  box.innerHTML = r.ok ? esc(r.say) + (r.warn ? '<div style="color:#92400e;margin-top:3px;">' + esc(r.warn) + '</div>' : '') : 'Not possible: ' + esc(r.why);
}
async function paidThroughCheck(v){ var runs = []; try { runs = await P().runs(); } catch (e) { return { ok: false, why: 'The payroll runs could not be read just now. Try again.', warn: '', say: '' }; } return PDC.checkPaidThrough(v, todayC(), runs); }
/* Save settings: "" = fine, else why "Paid through" can not be saved (nothing is saved then). Once it is filled in, it is never emptied */
async function readSettings(body, out){
  if (!isAdmin()) return '';
  var a = body.querySelector('[data-pr-paidthrough]'), v = a ? s(a.value) : '', was = a ? s(a.getAttribute('data-was')) : '';
  if (a && v !== was) { if (!v) return '"Paid through" can not be empty again. Put the last day already paid.'; var c = await paidThroughCheck(v); if (!c.ok) return '"Paid through" was not saved. ' + c.why; out.payPaidThrough = v; out.payPaidThroughBy = P().me ? s(P().me()) : ''; out.payPaidThroughAt = new Date().toISOString(); }
  remember(out); return '';
}

/* ── 2. gross pay + hours only ── */
function grossOnly(){ var v = lsGet('gc_pay_gross_only'); return v !== false; }
function grossOnlyNote(){ return '<div data-pr-grossonly="1" style="background:#ecfdf5;border:1px solid #6ee7b7;color:#065f46;border-radius:10px;padding:10px 14px;font-size:12px;margin-bottom:14px;">🏦 <b>ADP figures taxes, deductions and net pay.</b> The CRM hands ADP gross pay and hours only (regular / overtime per work week, per company code) — its own withholding estimate is not used.</div>'; }
try { var st = document.createElement('style'); st.textContent = 'body.gc-pr-gross table[data-pr-lines] th:nth-child(n+4):nth-child(-n+8),body.gc-pr-gross table[data-pr-lines] td:nth-child(n+4):nth-child(-n+8){display:none}'; document.head.appendChild(st);
  if (grossOnly()) document.body.classList.add('gc-pr-gross'); } catch (e) {}

/* ── 3. the frozen snapshot ── */
function freeze(run){ try { if (run && /^(approved|paid)$/.test(s(run.status))) run.adpSnapshot = CORE.snapshot(run); } catch (e) {} return run; }
/* ADP sheet rows: the approved run's snapshot; office notes / "on file" ticks are kept (the numbers never change here) */
async function adpBuild(per, cfg){
  var runs = []; try { runs = await P().runs(); } catch (e) {}
  per.fromRun = ''; per.snapAt = ''; per.snapLate = false; per.snapStale = false;
  /* patch PAYFULL: every approved run of the period (a check that was approved alone, then the rest), one row per person; the newest approval first */
  var list = CORE.approvedRunsFor(runs, { start: per.start, end: per.end, payDate: per.payDate }), have = {}, rows = [], old = {};
  (per.rows || []).forEach(function(r){ if (r) old[r.key] = r; });
  list.forEach(function(run){
    var snap = run.adpSnapshot; if (!snap || !(snap.rows || []).length) { snap = CORE.snapshot(run); per.snapLate = true; }
    per.fromRun += (per.fromRun ? ', ' : '') + s(run.id); if (s(snap.at) > per.snapAt) per.snapAt = s(snap.at); if (CORE.snapshotStale(run)) per.snapStale = true;
    CORE.adpRows(snap, cfg).forEach(function(r){ var k = s(r.name).toLowerCase() || r.key, o = have[k]; if (o) { if (r2(r.gross) > 0) o.also = (o.also || []).concat([{ run: s(run.id), gross: r2(r.gross) }]); return; } have[k] = r; rows.push(r); });
  });
  return rows.map(function(r){ var o = old[r.key]; if (o) { if (s(o.notes) && s(o.notes) !== s(o.payNote)) r.notes = s(o.notes); if (o.include === false) r.include = false; if (s(o.fileNo) && !r.fileNo) r.fileNo = s(o.fileNo); } return r; });
}
/* patch PAYFULL: who of the period is not approved yet (it can not be marked Ready without them), and who was approved after the sheet was locked */
async function adpWait(per){
  var runs = [], have = {}; per.pending = []; per.since = []; try { runs = await P().runs(); } catch (e) { return per; }
  (per.rows || []).forEach(function(r){ if (r) have[s(r.name).toLowerCase()] = 1; }); per.pending = CORE.waitingFor(runs, per, have);
  if (s(per.status) !== 'draft') CORE.approvedRunsFor(runs, per).forEach(function(run){ CORE.adpRows(CORE.snapshot(run), {}).forEach(function(r){ if (r.include && r2(r.gross) > 0 && !have[s(r.name).toLowerCase()] && per.since.indexOf(r.name) < 0) per.since.push(r.name); }); });
  return per;
}
/* patch PAYFULL: marked sent / paid on the ADP page: the runs of the period say so too. A run that went to ADP is voided, never deleted; paid = paid */
async function adpMark(per, to, was){
  var all = await P().runs(), at = new Date().toISOString(), n = 0, ids = s(per.fromRun).split(/,\s*/);
  all.forEach(function(r){ if (!r || ids.indexOf(s(r.id)) < 0) return;
    if (to === 'sent' && was !== 'paid') { r.adpSentAt = at; n++; } else if (to === 'paid') { r.adpSentAt = r.adpSentAt || at; r.adpPaidAt = at; if (s(r.status) === 'approved') { r.status = 'paid'; r.paidAt = at; r.paidVia = 'ADP'; } n++; }
    else if (to === 'sent' && was === 'paid') { delete r.adpPaidAt; if (r.paidVia === 'ADP' && s(r.status) === 'paid') { r.status = 'approved'; r.paidAt = ''; r.paidVia = ''; } n++; } else if (to === 'ready' && was === 'sent') { r.adpSentAt = ''; n++; }
    r.updatedAt = at; r.history = (Array.isArray(r.history) ? r.history : []).concat([{ at: at, by: P().me ? P().me() : '', action: 'ADP: ' + to }]); });
  if (n) await P().saveRuns(all); return n;
}
/* the runs this sheet was made from do not count any more, or were approved again with other numbers → why (nothing goes to ADP from it), else ''.
   patch PAYVOID2 + PAYFULL: a sheet can be made of several approved runs (per.fromRun = their ids) */
async function adpCheck(per){
  if (!per || !per.rows) return '';
  var runs = null; try { runs = await P().runs(); } catch (e) {} if (!Array.isArray(runs)) return 'The payroll runs could not be read just now. Nothing was made; try again in a moment.';
  var why = '', ids = s(per.fromRun).split(/,\s*/).filter(Boolean);
  if (!ids.length && !CORE.approvedRunsFor(runs, per).length) return per.rows.length ? 'No payroll run of this period is approved. Nothing goes to ADP from this sheet.' : '';
  ids.forEach(function(id){ if (why) return;
    var r = runs.filter(function(x){ return x && s(x.id) === id; })[0], st = r ? s(r.status) : '', at = r ? s((r.adpSnapshot || {}).at || r.approvedAt) : '';
    why = !r ? 'is not in payroll any more' : /^void(ed)?$/.test(st) ? 'was voided' + (r.voidedAt ? ' on ' + s(r.voidedAt).slice(0, 10) : '') + (r.voidedBy ? ' by ' + s(r.voidedBy) : '') : !/^(approved|paid)$/.test(st) ? 'is open for a change and not approved'
      : s(per.snapAt) && at && at > s(per.snapAt) ? 'was approved again after a change' : ''; });
  if (!why) return '';
  if (per.status === 'sent' || per.status === 'paid') return 'The payroll run of this sheet ' + why + ' and this period was already sent to ADP. Call ADP. No file is made from this sheet; an admin can reopen it.';
  return 'The payroll run of this sheet ' + why + '. Nothing goes to ADP from it. ' + (per.status === 'ready' ? 'Press Back to Draft, then ' : 'Press ') + 'Reload from the approved run.';
}
function periodNote(per, bad){
  if (bad) return '<div data-pr-badrun="' + esc(per.fromRun) + '" style="background:#fef2f2;border:1px solid #fca5a5;color:#991b1b;border-radius:8px;padding:8px 10px;font-size:13px;font-weight:700;margin:8px 0;">' + esc(bad) + '</div>';
  var w = (per.pending || []).length ? '<div data-pr-pending="' + per.pending.length + '" style="background:#fffbeb;border:1px solid #fcd34d;color:#92400e;border-radius:8px;padding:8px 10px;font-size:12px;margin:8px 0;"><b>Still waiting for approval, not on this sheet:</b> ' + per.pending.map(esc).join(', ') + '.</div>' : '';   /* patch PAYFULL */
  if ((per.since || []).length) w += '<div data-pr-since="' + per.since.length + '" style="background:#fffbeb;border:1px solid #fcd34d;color:#92400e;border-radius:8px;padding:8px 10px;font-size:12px;margin:8px 0;"><b>Approved after this sheet was locked, not on it:</b> ' + per.since.map(esc).join(', ') + '. Move it back to Draft to add them, or enter them in ADP by hand.</div>';
  return periodNote0(per) + w;
}
function periodNote0(per){
  if (!per.fromRun) return '<div data-pr-norun="1" style="background:#fffbeb;border:1px solid #fcd34d;color:#92400e;border-radius:8px;padding:8px 10px;font-size:12px;margin:8px 0;">No APPROVED payroll run for this period yet. The ADP numbers come only from the run the office / an owner approved — approve the server\'s draft card (✅ Approvals) or a run in 💵 Payroll → Approvals, then open this again.</div>';
  return '<div data-pr-fromrun="' + esc(per.fromRun) + '" style="background:#ecfdf5;border:1px solid #6ee7b7;color:#065f46;border-radius:8px;padding:8px 10px;font-size:12px;margin:8px 0;">Numbers from the approved run <b>' + esc(per.fromRun) + '</b>' + (per.snapAt ? ' (frozen ' + esc(per.snapAt.slice(0, 16).replace('T', ' ')) + ')' : '') + ' — not recalculated. Gross pay and hours only; ADP does taxes.'
    + (per.snapLate ? ' (approved before the snapshot rule — taken from its saved lines)' : '') + (per.snapStale ? ' <b>⚠ The run was reopened after it was approved — approve it again to refresh these numbers.</b>' : '') + '</div>';
}

/* ── 4. one file per company code ── */
function companiesHtml(cfg, people, C){
  var cos = CORE.companies(cfg), map = cfg.companyOf || {}, inp = (C && C.inp) || '';
  return '<div data-pr-companies="1" style="margin-top:12px;"><div style="font-size:12px;font-weight:700;">Companies (one ADP file per company code)</div>'
    + '<div style="font-size:11px;color:#6b7280;margin:2px 0 6px;">Each LLC has its own ADP company code — confirm them with ADP. Every employee on the file must be mapped to a company, or the download is blocked.</div>'
    + '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:6px;">'
    + cos.map(function(c){ return '<label style="font-size:11px;color:#6b7280;">' + esc(c.name) + ' — ADP company code<br><input data-prco-code="' + esc(c.id) + '" value="' + esc(c.coCode) + '" style="' + inp + 'width:120px;"></label>'; }).join('') + '</div>'
    + '<div style="margin-top:8px;font-size:12px;font-weight:700;">Company per employee</div><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:6px;">'
    + (people || []).map(function(pp){ return '<label style="font-size:11px;color:#6b7280;">' + esc(pp.name) + '<br><select data-prco-emp="' + esc(pp.key) + '" style="' + inp + '"><option value="">— pick —</option>'
      + cos.map(function(c){ return '<option value="' + esc(c.id) + '"' + (s(map[pp.key]) === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') + '</select></label>'; }).join('') + '</div></div>';
}
function readCompanies(body, cfg){
  var cos = CORE.companies(cfg);
  Array.prototype.forEach.call(body.querySelectorAll('[data-prco-code]'), function(i){ var c = cos.find(function(x){ return x.id === i.getAttribute('data-prco-code'); }); if (c) c.coCode = s(i.value); });
  cfg.companies = cos;
  var map = Object.assign({}, cfg.companyOf || {});
  Array.prototype.forEach.call(body.querySelectorAll('[data-prco-emp]'), function(sel){ var k = sel.getAttribute('data-prco-emp'); if (s(sel.value)) map[k] = s(sel.value); else delete map[k]; });
  cfg.companyOf = map; return cfg;
}
/* the download: one file per company code (blocked with a clear list when someone is unmapped / a code is missing) */
function adpFiles(cfg, per, bank, exportTable){
  if (!per.fromRun) return { blocked: 'No approved run for this period — the ADP file is made only from the approved run.' };
  /* patch PAYFULL: pay that is in the gross but not in the file stops the download until it has a code or a note */
  var AC = W._gcAdp && W._gcAdp.core, open = AC && AC.openFlags ? AC.openFlags(per.rows).filter(function(r){ return n2(r.correction) && !s(cfg.codes && cfg.codes.correction); }) : [];
  if (open.length) return { blocked: 'The ADP files were not made. A correction of an earlier period is not in the hours: ' + open.map(function(r){ return s(r.name) + ' ' + money(r.correction); }).join(', ') + '. Enter the correction code in ADP file settings, or enter it in ADP by hand and write a note on the row.' };
  var sp = CORE.splitByCompany(per.rows, cfg);
  if (!sp.ok) return { blocked: 'The ADP files were not made. ' + (sp.why || 'Nobody is on the file.') };
  var files = [], rows = [[]], skipped = (per.rows || []).filter(function(r){ return r && !r.include; }).map(function(r){ return { name: r.name, why: r.why || 'left out' }; });
  sp.groups.forEach(function(g){
    var c2 = Object.assign({}, cfg, { coCode: g.coCode }), t = exportTable(c2, Object.assign({}, per, { rows: g.rows }), bank);
    t.fileName = t.fileName.replace(/\.csv$/i, '') + (t.fileName.indexOf(g.coCode) >= 0 ? '' : '_' + g.coCode) + '.csv';
    files.push({ fileName: t.fileName, csv: t.csv, company: g.company, coCode: g.coCode, lines: t.rows.length - 1 }); rows = rows.concat(t.rows.slice(1));
  });
  return { files: files, rows: rows, skipped: skipped, fileName: files.map(function(f){ return f.fileName; }).join(', '), csv: '' };
}
/* the ADP hand-off asks the same calendar: a check by its payday, and the ones around it */
function adpPer(p){ return { id: p.old ? 'ADP_' + p.start + '_' + p.end : 'ADP_' + p.payday, start: p.start, end: p.end, payDate: p.payday, nominal: p.nominal, approveDay: p.approveDay || '', adpDay: p.adpDay || '', needs: p.needs || '', say: p.say || '', old: !!p.old }; }
function adpSched(){ return { freq: 'biweekly', anchorPayDate: CORE.periodFor(sched(), todayC()).nominal, lagDays: sched().old.payLagDays }; }   /* kept in the saved ADP settings for an old page; the page asks adpCal */
var adpCal = { periodOf: function(payDate){ return adpPer(W._gcPayPeriodFor(payDate)); },
  around: function(today, back, ahead){ var c = W._gcPayPeriodFor(today), out = [c], x = c, i; for (i = 0; i < (back || 0); i++) { x = W._gcPrevPayPeriod(x); out.unshift(x); } x = c; for (i = 0; i < (ahead || 0); i++) { x = W._gcNextPayPeriod(x); out.push(x); } return out.map(adpPer); } };
/* "Send to ADP by Wed Dec 30, 4 PM" on a check's page and in the list */
function adpByHtml(per){
  if (!per || !per.adpDay || /^(sent|paid)$/.test(s(per.status))) return ''; var c = PDC.central(Date.now()), st = PDC.adpState({ adpDay: per.adpDay, adpHour: 16 }, c.ymd, c.hour);
  return '<div data-pr-adpby="' + st + '" style="' + (st === 'late' ? 'background:#fef2f2;border:1px solid #fca5a5;color:#991b1b;' : st === 'today' ? 'background:#fffbeb;border:1px solid #fcd34d;color:#92400e;' : 'background:#f8fafc;border:1px solid #e2e8f0;color:#334155;') + 'border-radius:8px;padding:8px 10px;font-size:13px;margin:8px 0;"><b>'
    + (st === 'late' ? 'ADP needed this by ' + esc(nice(per.adpDay)) + ', 4 PM. Call ADP.' : (st === 'today' ? 'Send to ADP today by 4 PM.' : 'Send to ADP by ' + esc(nice(per.adpDay)) + ', 4 PM.')) + '</b> Payday ' + esc(nice(per.payDate)) + '.</div>';
}
function scheduleCardHtml(cfg, C){
  var sc = sched();
  return '<div data-pr-sched="1" style="' + ((C && C.card) || '') + '"><div style="' + ((C && C.h2) || '') + '">Paydays: the 1st and the 15th</div>'
    + '<div style="' + ((C && C.sub) || '') + '">' + esc(sc.label) + '<div style="margin-top:6px;">' + nextTwo(sc) + '</div>'
    + (sc.needs ? '<b data-pr-sched-note="1" style="color:#b45309;">⚠ ' + esc(sc.needs) + ' Payroll → Settings → Paid through (admin).</b>' : '<span>Paid through ' + esc(nice(sc.paidThrough)) + '.</span>') + '</div></div>';
}

/* ── 5. the server's payroll drafts (payroll staff; read through the payroll-only adp function) ── */
var DR = { list: null, err: '', open: {} };
function post(body){
  return W.fetch('/.netlify/functions/adp', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' })
    .then(function(r){ return r.json().catch(function(){ return { ok: false, error: 'The server answered ' + r.status + '.' }; }); }, function(){ return { ok: false, error: 'Cannot reach the server.' }; });
}
function nextDraft(){ var p = CORE.periodFor(sched(), todayC(), adjust); return p.needs || p.say || 'The next one, for ' + nice(p.payday) + ', is made ' + nice(p.draftDay) + ' at 6 AM.'; }
function draftsHtml(){ return canSee() ? '<div id="_prDrafts" data-pr-drafts="1"></div>' : ''; }
/* patch PAYWEEKLY: the week between two paydays, with the pay. It is approved on its card in Approvals */
function weekBox(C){
  var w = DR.week; if (!w || !w.week) return ''; var k = w.week, no = 'padding:5px 0;border-top:1px solid #f3f4f6;font-size:13px;display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;', chg = w.changes || [];
  return '<div data-pr-week="' + esc(k.sun) + '" style="' + C + '"><div style="font-size:15px;font-weight:800;">Payroll week ' + esc(nice(k.from)) + ' to ' + esc(nice(k.to)) + '</div>'
    + '<div style="font-size:13px;margin:3px 0 6px;">' + w.people.length + (w.people.length === 1 ? ' person, ' : ' people, ') + r2(w.hours).toFixed(2) + ' hours, <b>' + money(w.gross) + '</b>. Paid with the payroll of ' + esc(nice(k.payday)) + '.</div>'
    + (w.approved ? '<div data-pr-weekok="1" style="font-size:13px;font-weight:700;color:#15803d;">Approved by ' + esc(w.approved.by) + '.</div>' : '<div style="font-size:13px;color:#92400e;">Waiting for approval. <button data-pr-weekgo="1" style="min-height:36px;padding:6px 12px;border-radius:7px;border:1px solid #d1d5db;background:#fff;color:#1f2937;font-size:13px;font-weight:700;cursor:pointer;">Open Approvals</button></div>')
    + (chg.length ? '<div data-pr-weekchg="' + chg.length + '" style="font-size:13px;color:#92400e;margin-top:4px;"><b>Changed after it was approved:</b> ' + esc(chg.join(', ')) + '. The payroll pays the new hours and says so on its card.</div>' : '')
    + ((w.check || []).length ? '<div data-pr-weekcheck="' + w.check.length + '" style="font-size:13px;color:#92400e;margin-top:4px;"><b>To check:</b><br>' + w.check.map(esc).join('<br>') + '</div>' : '')
    + '<details style="margin-top:8px;"><summary style="cursor:pointer;font-size:13px;font-weight:700;padding:6px 0;">Hours and pay (' + w.people.length + ')</summary>'
    + w.people.map(function(l){ return '<div style="' + no + '"><b>' + esc(l.name) + '</b><span>' + n2(l.reg).toFixed(2) + ' h' + (n2(l.ot) ? ' + ' + n2(l.ot).toFixed(2) + ' h at 1.5' : '') + (n2(l.cls) ? ' + ' + n2(l.cls).toFixed(2) + ' h class' : '') + ' · <b>' + money(l.gross) + '</b></span></div>'; }).join('') + '</details>'
    + '<div style="font-size:12px;color:#6b7280;margin-top:6px;">Salary, commission and the sub checks come with the payroll of the payday.</div></div>';
}
function weeksHtml(r){   /* the weeks in a payroll */
  var l = r.weeks || []; if (l.length < 2) return '';
  return '<div data-pr-weeks="' + l.length + '" style="font-size:13px;margin-top:6px;">' + l.map(function(w){ return '<div style="padding:3px 0;">Week ' + esc(nice(w.from)) + ' to ' + esc(nice(w.to)) + ': ' + r2(w.hours).toFixed(2) + ' hours, ' + money(w.gross) + '. ' + (w.last ? 'Approved with this payroll.' : !w.by ? 'Not approved yet, this payroll approves it too.' : 'Approved by ' + esc(w.by) + '.' + ((w.changes || []).length ? ' <b style="color:#92400e;">Changed since: ' + esc(w.changes.join(', ')) + '.</b>' : '')) + '</div>'; }).join('') + '</div>';
}
function drawDrafts(box){
  var C = 'background:#fff;border:1px solid #e5e7eb;border-radius:10px;padding:14px 16px;margin-bottom:12px;color:#1f2937;';
  var th = 'padding:6px 8px;text-align:left;font-size:10px;font-weight:700;color:#6b7280;text-transform:uppercase;border-bottom:1px solid #e5e7eb;white-space:nowrap;', td = 'padding:6px 8px;font-size:12px;border-bottom:1px solid #f3f4f6;vertical-align:top;';
  if (DR.list == null) { box.innerHTML = '<div style="' + C + '"><b>Server payroll drafts</b><div style="font-size:12px;color:#6b7280;">Loading…</div></div>'; return; }
  var list = DR.list || [];
  box.innerHTML = weekBox(C) + '<div style="' + C + '"><div style="font-size:15px;font-weight:800;margin:0 0 4px;">🖥 Server payroll drafts</div>'
    + '<div style="font-size:12px;color:#6b7280;margin-bottom:8px;">The server makes each payroll at 6 AM of its approval Wednesday — gross pay and hours only (ADP does taxes). On a Wednesday without a payroll it makes a card for the week. Approve the payroll card on ✅ Approvals and it becomes the approved run the ADP files are made from.</div>'
    + (DR.err ? '<div style="background:#fffbeb;border:1px solid #fcd34d;color:#92400e;border-radius:8px;padding:8px 10px;font-size:12px;">' + esc(DR.err) + '</div>' : '')
    + (!list.length && !DR.err ? '<div data-pr-nodrafts="1" style="font-size:12px;color:#6b7280;">No server draft yet. ' + esc(nextDraft()) + '</div>' : '')
    + list.map(function(d){
      var r = d.run || {}, open = !!DR.open[d.id];
      return '<div data-pr-draft="' + esc(d.id) + '" style="border:1px solid #e5e7eb;border-radius:8px;padding:8px 10px;margin-top:8px;">'
        + '<div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center;"><div><b>' + esc(r.from) + ' → ' + esc(r.to) + '</b> · payday ' + esc(nice(r.payDate)) + ' · ' + (r.lines || []).length + ' people · '
        + (d.applied ? '<span style="color:#16a34a;font-weight:700;">approved → saved as run ' + esc(d.applied.runId || d.id) + '</span>' : '<span style="color:#b45309;font-weight:700;">waiting on ✅ Approvals</span>') + '</div>'
        + '<button data-pr-dopen="' + esc(d.id) + '" style="padding:6px 10px;border-radius:7px;border:1px solid #d1d5db;background:#fff;font-size:12px;cursor:pointer;">' + (open ? 'Hide lines' : 'Show lines') + '</button></div>'
        + ((r.notOn || []).length ? '<div data-pr-noton="' + r.notOn.length + '" style="font-size:12px;color:#92400e;margin-top:4px;"><b>Clocked hours, not on this payroll:</b> ' + r.notOn.map(function(x){ return esc(x.name) + ' (' + x.days + (x.days === 1 ? ' day)' : ' days)'); }).join(', ') + '. Set up the pay on the Employees tab; the hours then come with the next run.</div>' : '')   /* patch PAYFULL */
        + weeksHtml(r)
        + (r.anchorNote ? '<div style="font-size:11px;color:#b45309;margin-top:4px;">⚠ ' + esc(r.anchorNote) + '</div>' : '')
        + (open ? '<div style="overflow-x:auto;"><table style="width:100%;border-collapse:collapse;margin-top:6px;"><thead><tr>' + ['Employee', 'Pay type', 'Reg hrs', 'OT / 1.5× hrs', 'Gross', 'Check', 'How'].map(function(h){ return '<th style="' + th + '">' + h + '</th>'; }).join('') + '</tr></thead><tbody>'
          + (r.lines || []).map(function(L){ return '<tr data-pr-dline="' + esc(L.empId || L.name) + '"><td style="' + td + '"><b>' + esc(L.name) + '</b></td><td style="' + td + '">' + esc(L.payType || '—') + '</td><td style="' + td + '">' + (n2(L.hours) ? r2(L.hours).toFixed(2) : '') + '</td><td style="' + td + '">' + (n2(L.otHours) ? r2(L.otHours).toFixed(2) : '') + '</td>'
            + '<td style="' + td + '"><b>' + money(L.gross) + '</b></td><td style="' + td + 'font-size:12px;color:#b45309;white-space:normal;min-width:150px;">' + esc((L.flags || []).join('; ')) + '</td><td style="' + td + 'font-size:12px;color:#374151;white-space:normal;min-width:240px;">' + esc((L.grossParts || []).map(function(p){ return p.label + ' ' + money(p.amount) + (p.hours ? ' (' + p.hours + ' h × ' + money(p.rate) + ')' : ''); }).concat((L.trace || []).map(function(t){ return t.label + ': ' + t.detail; })).join(' · ')) + '</td></tr>'; }).join('') + '</tbody></table></div>' : '')
        + '</div>';
    }).join('') + '</div>';
  Array.prototype.forEach.call(box.querySelectorAll('[data-pr-dopen]'), function(b){ b.onclick = function(){ var k = b.getAttribute('data-pr-dopen'); DR.open[k] = !DR.open[k]; drawDrafts(box); }; });
  var go = box.querySelector('[data-pr-weekgo]'); if (go) go.onclick = function(){ if (typeof W._gcOpenApprovals === 'function') W._gcOpenApprovals(); };
}
function draftsMount(body){
  var box = body && body.querySelector('#_prDrafts'); if (!box) return;
  drawDrafts(box);
  if (DR.list != null && DR.at && Date.now() - DR.at < 60e3) return;   /* read when the tab is opened, at most once a minute — no timer */
  post({ op: 'payDrafts' }).then(function(r){ DR.at = Date.now(); DR.list = r && r.ok ? (r.drafts || []) : []; DR.week = r && r.ok ? r.week || null : null; DR.err = r && r.ok ? '' : ((r && r.error) || 'Could not read the server drafts.'); var b2 = document.getElementById('_prDrafts'); if (b2) drawDrafts(b2); });
}
/* the approved card → the approved run (srvapply op create_payroll_run; this computer must be a payroll computer) */
/* the employer's Social Security, Medicare and unemployment tax on a gross-only run, from the payroll engine (the year's own figures, the wage bases
   and what each person had this year). The books read it from the run (employerCost); the hours, the gross and the ADP file stay as they are. */
var OUR = ['preTax', 'otherDed', 'taxable', 'ssWages', 'medWages', 'fed', 'ss', 'med', 'addlMed', 'state', 'stateName', 'withholdState', 'net', 'employerSS', 'employerMed', 'futa', 'suta', 'sutaState', 'taxYear'];
function hasMath(L){ return !!(L && (L.our || n2(L.fed) || n2(L.ss) || n2(L.med) || n2(L.net) || n2(L.employerSS))); }
/* patch PAYFULL: the whole check as the CRM works it out is kept on the line (L.our), to hold against ADP's figures; all = the runs before it, with theirs */
async function employerCost(run, all, only){
  var p = P(), profs = await p.profiles(), set = await p.settings(), y = s(run.payDate).slice(0, 4), t = { ss: 0, med: 0, futa: 0, suta: 0, by: [], how: 'worked out by the CRM from the gross' };
  for (var i = 0; i < (run.lines || []).length; i++) {
    var L = run.lines[i], g = r2(L && L.gross); if (!(g > 0) || s(L.status) === 'denied' || n2(L.employerSS) > 0 || (only && hasMath(L)) || s(L.taxType) === '1099') continue;
    var pr = profs.filter(function(x){ return x && ((s(L.empId) && (s(x.userId) === s(L.empId) || s(x.id) === s(L.empId))) || s(x.name).toLowerCase() === s(L.name).toLowerCase()); })[0]; if (!pr || CORE.is1099(pr)) continue;
    var ytd = p.ytdFor(all, pr.userId || pr.name, y, run.payDate), ex = { payDate: run.payDate, pmBonus: 0 }, N = await p.computeLine(pr, run.from, run.to, set, ytd, g, ex);
    if (Math.abs(n2(N.gross) - g) > 0.005) N = await p.computeLine(pr, run.from, run.to, set, ytd, r2(2 * g - n2(N.gross)), ex);
    if (Math.abs(n2(N.gross) - g) < 0.01) { L.our = {}; OUR.forEach(function(k){ if (N[k] != null) L.our[k] = N[k]; }); }
    t.ss += n2(N.employerSS); t.med += n2(N.employerMed); t.futa += n2(N.futa); t.suta += n2(N.suta); t.by.push({ empId: s(L.empId), tax: r2(n2(N.employerSS) + n2(N.employerMed) + n2(N.futa) + n2(N.suta)) });
  }
  ['ss', 'med', 'futa', 'suta'].forEach(function(k){ t[k] = r2(t[k]); }); t.total = r2(t.ss + t.med + t.futa + t.suta); return t;
}
/* patch PAYFULL: approved runs that were saved with the gross only get our figures once, in pay-date order (the year's wage bases follow). Nothing else on them changes. */
async function fillOurs(all){
  var n = 0, l = (all || []).filter(function(r){ return r && /^(approved|paid)$/.test(s(r.status)) && s(r.payDate) && (r.lines || []).some(function(L){ return L && r2(L.gross) > 0 && s(L.status) !== 'denied' && s(L.taxType) !== '1099' && !hasMath(L) && !L.ourTried; }); }).sort(function(a, b){ return s(a.payDate).localeCompare(s(b.payDate)); });
  for (var i = 0; i < l.length; i++) { await employerCost(l[i], all, true); (l[i].lines || []).forEach(function(L){ if (L && r2(L.gross) > 0 && !hasMath(L)) L.ourTried = 1; }); n++; }
  return n;
}
W._gcPayReviewApply = async function(a){
  if (!canSee() || !P()) return null;
  var id = s(a && a.data && a.data.draftId); if (!id) return { ok: false, note: 'no draft id' };
  var r = await post({ op: 'payDrafts' }); if (!r || !r.ok) return null;
  var d = (r.drafts || []).filter(function(x){ return x && x.id === id; })[0]; if (!d || !d.run) return { ok: false, note: 'the draft is not on the server any more' };
  var all = await P().runs(); all = Array.isArray(all) ? all : [];
  if (all.some(function(x){ return x && x.id === id; })) { post({ op: 'payDraftApplied', draftId: id, runId: id }); return { ok: true, note: 'already saved' }; }
  var at = new Date().toISOString(), run = JSON.parse(JSON.stringify(d.run));
  run.status = 'approved'; run.approvedBy = 'Approved card' + (a.approvedBy ? ' (' + s(a.approvedBy) + ')' : ''); run.approvedAt = s(a.approvedAt) || at; run.approvedVia = 'card ' + s(a.card); run.updatedAt = at;
  (run.lines || []).forEach(function(L){ L.status = 'approved'; });
  var two = CORE.twice(run, all); if (two.length) return { ok: false, note: CORE.twiceText(two) };   /* patch PAYREL: approved by hand in the meantime: nobody is paid twice */
  try { await fillOurs(all); } catch (e) {}   /* patch PAYFULL */
  try { run.employerCost = await employerCost(run, all); } catch (e) {}   /* patch PAYEXACT: what the company pays on top, for the books (ADP files and pays it) */
  freeze(run);
  /* the automatic drafts of the same payday and the ones waiting for the same people are done with: kept, never approvable beside this one */
  all.forEach(function(x){ if (x && x.auto === true && s(x.status) === 'draft' && s(x.payDate).slice(0, 10) === s(run.payDate)) { x.status = 'voided'; x.voidedAt = at; x.voidedBy = 'CRM'; x.voidReason = 'The payroll of ' + s(run.payDate) + ' was approved from the server draft'; x.updatedAt = at; } });
  all.push(run); await P().saveRuns(all);
  post({ op: 'payDraftApplied', draftId: id, runId: run.id });
  return { ok: true, note: 'payroll run ' + run.id + ' saved as approved (ADP snapshot frozen)' };
};

/* ── 7. commission: one calculator ── */
var PLANS = { at: 0, people: null };
function plans(){
  if (PLANS.people && Date.now() - PLANS.at < 5 * 60e3) return Promise.resolve(PLANS.people);
  return W.fetch('/.netlify/functions/pay-contract?all=1', { cache: 'no-store' }).then(function(r){ return r.json(); }).then(function(j){ PLANS.at = Date.now(); PLANS.people = j && j.ok ? (j.people || {}) : {}; PLANS.tba = j && j.tba || {}; PLANS.adminOnly = !!(j && j.adminOnly); PLANS.onFile = j && j.onFile || {}; return PLANS.people; }, function(){ return {}; });
}
function wrapPlan(){
  var PP = W._gcPayPlan; if (!PP || PP.__prWrapped) return !!PP;
  var calc = PP.calc, rule = PP.ruleText;
  PP.calc = function(versions, inp, opts){ return calc(CORE.withCompanyRule(versions), inp, opts); };
  if (typeof rule === 'function') PP.ruleText = function(c){ var t = rule.apply(this, arguments), n = CORE.contractNote(c); return n ? t + ' — ⚠ ' + CORE.COMPANY_RULE : t; };
  PP.__prWrapped = true; return true;
}
function wrapComm(){
  var cp = W._gcCommissionForPM; if (typeof cp !== 'function' || cp.__prOne) return;
  var one = async function(pmName, from, to, payDate){
    try {
      var PP = W._gcPayPlan, PC = W._gcPayContract; if (!PP || !PC) return cp.apply(this, arguments);
      var people = await plans(), profs = await P().profiles(), nm = s(pmName).toLowerCase();
      var prof = (profs || []).filter(function(p){ return p && s(p.name).toLowerCase() === nm; })[0], pid = prof ? s(prof.userId || prof.id) : '', vers = people[pid] || [];
      if (PLANS.adminOnly ? !PLANS.onFile[pid] : CORE.commissionSource(vers, PP, to) !== 'contract') return cp.apply(this, arguments);
      var users = (W._crm && W._crm.users) || [], u = users.filter(function(x){ return x && s(x.id) === pid; })[0] || null;
      var pays = []; try { pays = await W.idbGet('projectPayments'); } catch (e) {} pays = Array.isArray(pays) ? pays : [];
      var jobs = ((W._crm && W._crm.projects) || []).map(function(p){ var j = PC.jobOf(p, pays, u); if (j) j.pmCloseoutAt = CORE.payTurnInAt ? CORE.payTurnInAt(p) : ''; return j; });   /* PMCLOSEOUT */
      var c;
      if (PLANS.adminOnly) {   /* CONTRACTADMIN (owner 12/14): not an admin — the server figures the contract commission and sends the amounts only */
        var rr = await W.fetch('/.netlify/functions/pay-contract', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'commission', person: pid, from: from, to: to,
          jobs: jobs.filter(function(j){ return (j.roles || []).length; }), allJobs: jobs }) }).then(function(r){ return r.json(); }, function(){ return null; }).catch(function(){ return null; });
        if (!(rr && rr.ok)) { var why = '⚠ The contract commission could not be figured just now (the server did not answer) — try again before you approve.'; return { total: 0, earned: 0, alreadyOnACheck: 0, source: 'contract', detail: [], notes: [why], note: why }; }   /* never the old calculator for a contract person */
        c = rr.commission; if (!c || c.source !== 'contract') return cp.apply(this, arguments);
      } else c = CORE.commissionPlan({ versions: vers, payplan: PP, from: from, to: to, jobs: jobs.filter(function(j){ return (j.roles || []).length; }), allJobs: jobs });
      /* patch PAYREL: a job whose commission has its own check (waiting or written) is not on a payroll again */
      var nmj = {}, Q = lsGet('gc_check_queue'), LG = lsGet('gc_commission_paid'), off = []; jobs.forEach(function(j){ if (j) nmj[s(j.id)] = s(j.name) || s(j.id); });
      c.lines = (c.lines || []).filter(function(l){ if (!s(l.job) || !(n2(l.amount) > 0) || !CORE.commissionCheck(l.job, pmName, LG, Q)) return true; off.push(l); return false; });
      if (off.length) { c.total = r2(c.lines.reduce(function(x, l){ return x + n2(l.amount); }, 0)); c.notes = (c.notes || []).concat(off.map(function(l){ return (nmj[s(l.job)] || s(l.job)) + ' ' + money(l.amount) + ' has its own commission check (Checks), so it is not on this payroll'; })); }
      return { jobs: c.lines.map(function(l){ return { job: s(l.job), amount: n2(l.amount) }; }), total: c.total, earned: c.total, alreadyOnACheck: r2(off.reduce(function(x, l){ return x + n2(l.amount); }, 0)), source: 'contract', waiting: c.waiting || [], waitingTotal: c.waitingTotal || 0, detail: c.lines.map(function(l){ return { job: l.job, commission: l.amount, why: l.why }; }), notes: c.notes,
        note: (c.total ? money(c.total) + ' of commission this period from the confirmed contract (paid when the customer pays)' + (c.contractHidden ? ' — ' + CORE.CONTRACT_HIDDEN : '') : 'no contract commission payable this period') + (c.notes.length ? ' — ' + c.notes.join(' · ') : '') };
    } catch (e) { return cp.apply(this, arguments); }
  };
  Object.keys(cp).forEach(function(k){ one[k] = cp[k]; });
  one.__prOne = true; one.__noOwnerComm = cp.__noOwnerComm; W._gcCommissionForPM = one;
}
wrapPlan(); wrapComm();
(W.__GC_NATIVE_SETTIMEOUT__ || setTimeout)(function(){ wrapPlan(); wrapComm(); }, 2500);   /* once more after late scripts wrap it */

W._gcPayReview = { freqOf: freqOf, freqLabel: freqLabel, freqOptionsHtml: freqOptionsHtml, wireFreq: wireFreq, fixFreq: function(p){ return CORE.fixFreq(p); }, noteFixed: noteFixed, noticeText: noticeText, w2NoticeHtml: w2NoticeHtml, w2NoticeDone: w2NoticeDone,   /* PAYBIWEEKLY */
  sched: sched, settingsRowHtml: settingsRowHtml, readSettings: readSettings, paidThroughSay: paidThroughSay, paidThroughCheck: paidThroughCheck, adpByHtml: adpByHtml, nice: nice, sayPer: sayPer, grossOnly: grossOnly, grossOnlyNote: grossOnlyNote, freeze: freeze,
  adpBuild: adpBuild, adpWait: adpWait, adpMark: adpMark, adpCheck: adpCheck, fillOurs: fillOurs, hasMath: hasMath, periodNote: periodNote, companiesHtml: companiesHtml, readCompanies: readCompanies, adpFiles: adpFiles, adpSched: adpSched, adpCal: adpCal, scheduleCardHtml: scheduleCardHtml,
  draftsHtml: draftsHtml, draftsMount: draftsMount, _dr: DR, core: CORE };
try { console.log('[GC] 💵 Payroll on the 1st and the 15th; ADP gets gross + hours from the approved run (patch PAYREVIEW)'); } catch (e) {}
})();
