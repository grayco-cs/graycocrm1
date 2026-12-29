/* patch PAYEXACT (owner 12/28: "fix payroll it is too fluctuating … more accurate, any hourly employee now clocks in through the crm").
   The payroll rule itself is payexact-core.js (the server requires the same file); the payroll engine asks it for every hourly person. Here:
     · Run Payroll / Approvals: who needs a clock-out (type the time, Save), who is on the clock now (not in the total), who has no clock-ins;
     · a run that waits is checked against the time clock again before it can be approved — changed hours are shown first, never taken quietly;
     · Payroll → Settings: the 2027 figures from the official source, an Admin can change each one;
     · Admins: one line with the payroll lines saved twice in the past (left out of every total, nothing changed) and the list. */
(function(W, D){
'use strict';
if (W._gcPayExact) return;
function X(){ return W._gcPayExactCore; }
function P(){ return W.__GC_PAY; }
function s(v){ return v == null ? '' : String(v).trim(); }
function n2(v){ var x = parseFloat(String(v == null ? '' : v).replace(/[$,]/g, '')); return isFinite(x) ? x : 0; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function arr(v){ return Array.isArray(v) ? v : []; }
function money(v){ return X().money(v); }
function day(d){ var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s(d)); return m ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(m[0] + 'T12:00:00Z').getUTCDay()] + ' ' + (+m[2]) + '/' + (+m[3]) : s(d); }
function clk(t){ var m = /^(\d{1,2}):(\d{2})/.exec(s(t)); return m ? ((+m[1] % 12) || 12) + ':' + m[2] + (+m[1] < 12 ? ' AM' : ' PM') : s(t); }
function hm(mins){ return Math.floor(mins / 60) + ' h ' + ('0' + Math.round(mins % 60)).slice(-2) + ' min'; }
var BOX = 'background:#fff;border:1px solid #dde5ef;border-radius:10px;padding:12px 16px;margin-bottom:12px;font-size:13px;color:#1f2937;', AMB = 'background:#fffbeb;border:1px solid #fcd34d;color:#78350f;border-radius:10px;padding:12px 16px;margin-bottom:12px;font-size:13px;';
var INP = 'padding:7px 8px;border:1px solid #cbd5e1;border-radius:7px;font-size:14px;font-family:inherit;color:#111827;background:#fff;', BT = 'padding:8px 14px;border-radius:7px;border:none;background:#2563eb;color:#fff;font-weight:700;font-size:12.5px;cursor:pointer;font-family:inherit;';

/* everyone's clock in a period: { needs: [{ name, id, date, clockIn, guess, why }], open: [...], none: [names], paid: [names] } */
async function look(from, to, payDate){
  var p = P(), out = { needs: [], open: [], none: [], paid: [] }, profs = (await p.profiles()).filter(function(x){ return x && x.active !== false && s(x.payType) === 'hourly' && !(W._gc1099 && W._gc1099.skipPay(x)); });
  for (var i = 0; i < profs.length; i++) {
    var r = await p.clockPay(profs[i], from, to, payDate), h = r.hours, nm = profs[i].name;
    h.needs.forEach(function(x){ out.needs.push(Object.assign({ name: nm }, x)); }); h.open.forEach(function(x){ out.open.push(Object.assign({ name: nm }, x)); });
    if (r.frozen) out.paid.push(nm); else if (!h.days.length && !h.open.length && !h.needs.length) out.none.push(nm);
  }
  /* patch PAYFULL: people who left with hours in this period, and clock entries of somebody who is not on the payroll list */
  out.left = []; out.strangers = [];
  try { var all = await p.profiles(), sk = function(x){ return !!(W._gc1099 && W._gc1099.skipPay(x)); }, lv = X().leavers(all, sk);
    for (var j = 0; j < lv.length; j++) { var q = await p.clockPay(lv[j], from, to, payDate), g = q.hours; g.needs.forEach(function(x){ out.needs.push(Object.assign({ name: lv[j].name }, x)); }); if (!q.frozen && (g.days.length || g.needs.length)) out.left.push(lv[j].name); }
    var T = W._gcTimeClock, rows = T && T.list ? X().punches([await T.list()], function(id){ return !!(W._gcIsTombstoned && W._gcIsTombstoned('timesheets', id)); }) : [];
    out.strangers = X().strangers({ rows: rows, profs: all, users: (W._crm && W._crm.users) || [], from: from, to: to, skip: function(u){ return sk(u) || s(u.employment) === '1099'; } }); } catch (e) {}
  out.unread = !!(W._gcTimeClock && W._gcTimeClock.unread && W._gcTimeClock.unread());
  return out;
}
function needRows(list){
  return list.map(function(x){ return '<div data-px-need="' + esc(x.id) + '" style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:8px;"><span style="min-width:210px;"><b>' + esc(x.name) + '</b> · ' + esc(day(x.date)) + ', in ' + esc(clk(x.clockIn))
    + '<span style="display:block;font-size:11.5px;color:#92400e;">' + (x.long ? 'Out ' + esc(clk(x.guess)) + ' the next morning is ' + hm(x.long) + '. Is that right?' : x.guess ? 'The CRM put ' + esc(clk(x.guess)) + ' because nobody clocked out. Is that right?' : x.why === 'no clock-out' ? 'No clock-out.' : 'The times do not fit.') + '</span></span>'
    + '<input type="time" data-px-out="' + esc(x.id) + '" value="' + esc(x.guess) + '" aria-label="Clock-out for ' + esc(x.name) + '" style="' + INP + '"><button data-px-save="' + esc(x.id) + '" style="' + BT + '">Save</button><span data-px-msg="' + esc(x.id) + '" style="font-size:12px;"></span></div>'; }).join('');
}
function noticeHtml(c){
  var h = c.unread ? '<div data-px-unread="1" style="' + AMB + '"><b>The newest clock-ins are not here yet.</b> Hours can still be missing. Check the connection and open this again before anyone is paid.</div>' : '';
  if (c.needs.length) h += '<div data-px-needs="' + c.needs.length + '" style="' + AMB + '"><b>Needs a clock-out</b> — these days are not paid until the time is in.' + needRows(c.needs) + '</div>';
  var l = [];
  if (c.open.length) l.push('<div data-px-open="' + c.open.length + '"><b>On the clock now</b> (not in these totals): ' + c.open.map(function(x){ return esc(x.name) + ' since ' + esc(clk(x.clockIn)) + ', ' + hm(x.mins); }).join(' · ') + '</div>');
  if (c.none.length) l.push('<div data-px-none="' + c.none.length + '"><b>No clock-ins</b> this period, 0.00: ' + c.none.map(esc).join(', ') + '</div>');
  if ((c.left || []).length) l.push('<div data-px-left="' + c.left.length + '"><b>Left the company, last hours:</b> ' + c.left.map(esc).join(', ') + '</div>');   /* patch PAYFULL */
  if ((c.strangers || []).length) l.push('<div data-px-strangers="' + c.strangers.length + '" style="color:#92400e"><b>Clocked hours, not on this payroll:</b> ' + c.strangers.map(function(x){ return esc(x.name) + ' (' + x.days + (x.days === 1 ? ' day)' : ' days)'); }).join(', ') + '. Set up the pay on the Employees tab, then press Calculate payroll again.</div>');
  if (c.paid.length) l.push('<div data-px-paid="' + c.paid.length + '"><b>Already paid</b> for this period: ' + c.paid.map(esc).join(', ') + '</div>');
  if (l.length) h += '<div style="' + BOX + 'line-height:1.7;">' + l.join('') + '</div>';
  return h;
}
/* the office types the clock-out: the entry is changed like in Timesheets (an office edit is never changed by the CRM again) */
async function saveOut(id, out){
  if (!/^\d{1,2}:\d{2}$/.test(s(out))) return { ok: false, why: 'Type the clock-out time.' };
  var T = W._gcTimeClock, list = T && await T.list(); list = Array.isArray(list) ? list : [];
  var e = list.filter(function(r){ return r && s(r.id) === s(id); })[0]; if (!e) return { ok: false, why: 'This entry is not here any more. Open the page again.' };
  var span = s(e.clockIn) + '-' + s(out), t = X().read(Object.assign({}, e, { clockOut: s(out), manual: true, outOk: true, outOkFor: span })); if (t.state !== 'ok' || !(t.mins > 0)) return { ok: false, why: 'That time does not fit the clock-in.' };
  var at = new Date().toISOString();
  if (e.autoOut && s(e.clockOut) !== s(out)) e.outBefore = s(e.clockOut);
  Object.assign(e, { clockOut: s(out), manual: true, outOk: true, outOkFor: span, outOkBy: P().me(), outOkAt: at, updatedAt: at, savedAt: at });
  await T.save(list); return { ok: true };
}
function wire(root, after){
  Array.prototype.forEach.call(root.querySelectorAll('[data-px-save]'), function(b){ b.onclick = async function(){
    var id = b.getAttribute('data-px-save'), msg = root.querySelector('[data-px-msg="' + id + '"]'), inp = root.querySelector('[data-px-out="' + id + '"]'); if (b.disabled) return; b.disabled = true;
    var r = await saveOut(id, inp && inp.value); if (!r.ok) { b.disabled = false; msg.style.color = '#b45309'; msg.textContent = r.why; return; }
    msg.style.color = '#166534'; msg.textContent = 'Saved'; if (after) after();
  }; });
}

/* ── a run that waits, against the clock ── */
var HR = /^(Regular hours|Overtime|Emergency call-out|📘 Class|Class|Correction |Set hours|Manual amount|Entered by hand)/;
function hourlyOf(L){ var g = arr(L.grossParts); return g.length ? X().r2(g.reduce(function(t, x){ return t + (x && HR.test(s(x.label)) ? n2(x.amount) : 0); }, 0)) : X().r2(n2(L.gross) - n2(L.pmBonus) - n2(L.bonus)); }
function profOf(profs, L){ return profs.filter(function(p){ return p && ((s(L.empId) && (s(p.userId) === s(L.empId) || s(p.id) === s(L.empId))) || s(p.name).toLowerCase() === s(L.name).toLowerCase()); })[0] || null; }
async function changed(run, all){
  if (run.reopenedForEdit) return [];   /* paid before and opened again: its hours stay as they were paid */
  var p = P(), profs = await p.profiles(), out = [], seen = {};
  for (var i = 0; i < arr(run.lines).length; i++) { var L = run.lines[i], pr = L && profOf(profs, L); if (!L || L.status === 'denied') { if (pr) seen[s(pr.id)] = 1; continue; } if (!pr || s(L.payType || pr.payType) !== 'hourly') continue; seen[s(pr.id)] = 1;
    var r = await p.clockPay(pr, run.from, run.to, run.payDate, { emHours: L.clock && L.clock.emHours, skipRun: run.id }), was = X().r2(n2(L.hours) + n2(L.otHours)), h = r.hours.total;
    if (Math.abs(was - h) > 0.005 || Math.abs(hourlyOf(L) - r.gross) > 0.005) out.push({ idx: i, name: L.name, was: was, hours: h, wasPay: hourlyOf(L), pay: r.gross }); }
  /* someone whose hours came in after the run was made — only when this run is the one of the whole period */
  if (!run.splitFrom && !run.enteredManually && arr(run.lines).length > 1) for (var k = 0; k < profs.length; k++) { var q = profs[k]; if ((q.active === false && X().leavers(profs).indexOf(q) < 0) || s(q.payType) !== 'hourly' || seen[s(q.id)] || (W._gc1099 && W._gc1099.skipPay(q))) continue;
    if (arr(all).some(function(r2){ return r2 && r2.id !== run.id && !/denied|void/.test(s(r2.status)) && r2.auto !== true && s(r2.from) <= s(run.to) && s(r2.to) >= s(run.from) && arr(r2.lines).some(function(L2){ return L2 && s(L2.name) === s(q.name); }); })) continue;
    var y = await p.clockPay(q, run.from, run.to, run.payDate, {}); if (y.gross > 0) out.push({ idx: -1, prof: q, name: q.name, was: 0, hours: y.hours.total, wasPay: 0, pay: y.gross }); }
  return out;
}
/* take the clock's hours into a waiting run (its other parts and typed deductions follow the engine) */
async function recalc(runId){
  var p = P(), all = await p.runs(), run = all.filter(function(r){ return r && s(r.id) === s(runId); })[0]; if (!run || !/^(draft|pending)$/.test(s(run.status))) return { ok: false };
  var ch = await changed(run, all), profs = await p.profiles(), set = await p.settings(), yr = s(run.payDate).slice(0, 4), others = all.filter(function(r){ return r !== run; }), at = new Date().toISOString();
  for (var i = 0; i < ch.length; i++) {
    var c = ch[i], old = c.idx >= 0 ? run.lines[c.idx] : null, pr = c.prof || profOf(profs, old), ytd = p.ytdFor(others, pr.userId || pr.name, yr, run.payDate), ex = { payDate: run.payDate, skipRun: run.id };
    if (old) { if (n2(old.bonus) > 0) ex.bonus = old.bonus; if (n2(old.reimbursement) > 0) ex.reimbursement = old.reimbursement; if (n2(old.pmBonus) > 0) { ex.pmBonus = old.pmBonus; ex.pmBonusKey = old.pmBonusKey; } if (old.clock && old.clock.emHours != null) ex.emHours = old.clock.emHours; }
    var N = await p.computeLine(pr, run.from, run.to, set, ytd, null, ex); N.ytdBefore = ytd;
    if (old) { N.status = old.status; N.checkNo = old.checkNo; N.edits = arr(old.edits).concat([{ at: at, by: p.me(), note: 'from the time clock: ' + c.was.toFixed(2) + ' → ' + c.hours.toFixed(2) + ' hours, ' + money(c.wasPay) + ' → ' + money(c.pay) }]); run.lines[c.idx] = N; } else run.lines.push(N);
  }
  if (ch.length) { run.totals = p.totalsOf(run.lines); run.updatedAt = at; run.history = arr(run.history).concat([{ at: at, by: p.me(), action: 'hours from the time clock', note: ch.map(function(c){ return c.name + ' ' + c.was.toFixed(2) + ' → ' + c.hours.toFixed(2); }).join(', ') }]); await p.saveRuns(all); }
  return { ok: true, changed: ch };
}
function changeText(ch){ return ch.map(function(c){ return '<b>' + esc(c.name) + '</b> ' + c.was.toFixed(2) + ' → ' + c.hours.toFixed(2) + ' hours, ' + money(c.wasPay) + ' → ' + money(c.pay); }).join('<br>'); }
var SAY = {}, UNREAD = {}, STOP = {};   /* what an approval just changed / that the time clock could not be read, until the page is drawn again */
/* the line in a waiting run's card */
async function runMount(el, again){
  var id = el.getAttribute('data-px-run'), all = await P().runs(), run = all.filter(function(r){ return r && s(r.id) === id; })[0]; if (!run) return;
  var c = await look(run.from, run.to, run.payDate), ch = await changed(run, all), h = ''; c.none = []; c.paid = [];
  if (UNREAD[id]) { h += '<div data-px-unread="approve" style="' + AMB + '"><b>Not approved.</b> The time clock could not be read just now, so the hours could not be checked. Check the connection, then press Approve again.</div>'; delete UNREAD[id]; c.unread = false; }
  if (STOP[id]) { h += '<div data-px-stop="1" style="background:#fef2f2;border:1px solid #fca5a5;color:#991b1b;border-radius:10px;padding:12px 16px;margin-bottom:12px;font-size:13px;font-weight:700;">' + esc(STOP[id]) + '</div>'; delete STOP[id]; }   /* patch PAYREL */
  if (SAY[id]) { h += '<div data-px-say="1" style="' + AMB + '"><b>Not approved yet.</b> The time clock changed since these checks were made. These are the new numbers — look at them, then approve.<br>' + SAY[id] + '</div>'; delete SAY[id]; }
  if (ch.length) h += '<div data-px-changed="' + ch.length + '" style="' + AMB + '"><b>The time clock changed</b> since these checks were made:<br>' + changeText(ch) + '<div style="margin-top:8px;"><button data-px-recalc="1" style="' + BT + '">Use the clock’s hours</button></div></div>';
  el.innerHTML = h || noticeHtml(c) ? '<div style="margin-top:10px;">' + h + noticeHtml(c) + '</div>' : '';
  wire(el, again); var b = el.querySelector('[data-px-recalc]'); if (b) b.onclick = async function(){ if (b.disabled) return; b.disabled = true; b.textContent = 'Working it out…'; await recalc(id); again(); };
}
/* patch PAYREL: what an approval may not go through: the same pay already approved (also a server draft of this payday), no payday or no days */
function stop(run, all, only){
  var C = W._gcPayReviewCore, t = ''; if (!C || run.reopenedForEdit) return false;
  if (!/^\d{4}-\d\d-\d\d/.test(s(run.payDate)) || !s(run.from) || !s(run.to)) t = 'Not approved: this payroll has no pay date or no days. Open Run Payroll and make it again.';
  else t = C.twiceText(C.twice(run, all, only));
  if (t) STOP[s(run.id)] = t; return !!t;
}
/* before a run is approved: the crew's punches read again; anything that moved is put in the run and shown, and the run waits for a second look */
async function beforeApprove(runId, only){
  var T = W._gcTimeClock, read = true; if (T && T.fresh) { try { read = await T.fresh(); } catch (e) { read = false; } }
  var all = await P().runs(), run = all.filter(function(r){ return r && s(r.id) === s(runId); })[0]; if (!run) return true;
  if (read === false && !run.reopenedForEdit) { var profs = await P().profiles(); if (arr(run.lines).some(function(L){ var pr = L && L.status !== 'denied' && profOf(profs, L); return !!pr && s(L.payType || pr.payType) === 'hourly'; })) { UNREAD[s(runId)] = 1; return false; } }   /* hourly hours nobody could check: nothing is recorded */
  var ch = await changed(run, all); if (only != null) ch = ch.filter(function(c){ return c.idx === only; });
  if (ch.length) { await recalc(runId); SAY[s(runId)] = changeText(ch); return false; }
  return !stop(run, all, only);
}

/* ── one line for the Admins: saved twice in the past ── */
async function books(){ var reg = null, runs = null; try { reg = await W.idbGet('gcAcctRegister'); runs = await W.idbGet('payrollRuns'); } catch (e) {} return X().books(arr(reg), arr(runs)); }
var OPEN = {};
async function twiceMount(el){
  if (!el || !P().isAdmin()) return; var b = await books(), c = { noTax: 0 }; try { c = X().cost(await P().runs()); } catch (e) {}
  var ln = function(x){ return '<tr><td style="padding:5px 8px;">' + esc(x.date) + '</td><td style="padding:5px 8px;">' + esc(x.who) + '</td><td style="padding:5px 8px;text-align:right;">' + money(x.amount) + '</td></tr>'; };
  function box(k, l, text){ return l.length ? '<div data-px-' + k + '="' + l.length + '" style="' + BOX + 'color:#475569;">' + text + ' <button data-px-list="' + k + '" style="border:none;background:none;color:#2563eb;font-weight:700;cursor:pointer;font-size:13px;padding:4px 0;font-family:inherit;">' + (OPEN[k] ? 'Hide the list' : 'See the list') + '</button>'
    + (OPEN[k] ? '<table style="border-collapse:collapse;margin-top:6px;font-size:12.5px;">' + l.map(ln).join('') + '</table>' : '') + '</div>' : ''; }
  var one = function(l, a, z){ return l.length === 1 ? a : z; };
  el.innerHTML = box('twice', b.extra, b.extra.length + ' payroll line' + one(b.extra, ' was', 's were') + ' saved twice in the past, ' + money(b.extraTotal) + '. ' + one(b.extra, 'It is', 'They are') + ' left out of every total; nothing saved was changed.')
    + box('off', b.off, b.off.length + ' payroll line' + one(b.off, ' belongs', 's belong') + ' to a run that was denied, voided or marked as not for these books, ' + money(b.offTotal) + '. ' + one(b.off, 'It is', 'They are') + ' left out of every total; nothing saved was changed.')
    + (c.noTax ? '<div data-px-notax="' + c.noTax + '" style="' + BOX + 'color:#475569;">Employer taxes were never entered for ' + c.noTax + ' payroll run' + (c.noTax === 1 ? '' : 's') + '. The books count 7.65% for Social Security and Medicare, ' + money(c.estTax) + '; unemployment tax is not in.</div>' : '');
  Array.prototype.forEach.call(el.querySelectorAll('[data-px-list]'), function(t){ t.onclick = function(){ var k = t.getAttribute('data-px-list'); OPEN[k] = !OPEN[k]; twiceMount(el); }; });
}

/* ── Payroll → Settings: 2027 ── */
var F27 = [['ssRate', 'Social Security rate'], ['ssWageBase', 'Social Security wage base'], ['medRate', 'Medicare rate'], ['addlMedRate', 'Additional Medicare rate'], ['addlMedThreshold', 'Additional Medicare threshold'], ['futaRate', 'FUTA rate'], ['futaWageBase', 'FUTA wage base'],
  ['sutaRate', 'Tennessee unemployment rate (your own notice)'], ['sutaWageBase', 'Tennessee unemployment wage base'], ['msRate', 'Mississippi income tax rate'], ['msSutaRate', 'Mississippi unemployment rate (your own notice)'], ['msSutaBase', 'Mississippi unemployment wage base']];
function settings27(set, CSS){
  var o = X().OFFICIAL[2027], src = X().SOURCE[2027], mine = (set.byYear || {})['2027'] || {};
  return '<div data-px-27="1" style="' + CSS.card + '"><b style="font-size:13px;">2027 — from the official source, dated</b><div style="' + CSS.sub + '">Used by itself for checks dated January 1, 2027 or later. Looked up ' + esc(src.looked) + '. Change a number only when the government or the state tells you a different one.</div>'
    + '<table style="width:100%;border-collapse:collapse;margin-top:8px;">' + F27.map(function(f){ var v = mine[f[0]] != null && mine[f[0]] !== '' ? mine[f[0]] : o[f[0]], need = v === '';
        return '<tr><td style="' + CSS.td + '"><b>' + esc(f[1]) + '</b></td><td style="' + CSS.td + '"><input data-px-set="' + f[0] + '" value="' + esc(v) + '"' + (need ? ' placeholder="Needs info"' : '') + ' inputmode="decimal" style="' + CSS.inp + 'width:130px;' + (need ? 'border-color:#f59e0b;' : '') + '">' + (need ? ' <span data-px-info="' + f[0] + '" style="font-size:11.5px;color:#b45309;font-weight:700;">Needs info — until then the figure above is used</span>' : '') + '</td></tr>'; }).join('')
    + '</table><div style="' + CSS.sub + 'margin-top:8px;">Federal withholding: ' + esc(src.federal) + '. Social Security, Medicare, FUTA: ' + esc(src.social) + '. States: ' + esc(src.state) + '. Unemployment: ' + esc(src.suta.replace(/^Needs info: /, '')) + '.</div></div>';
}
function read27(root, out){
  var o = X().OFFICIAL[2027], y = {}; Array.prototype.forEach.call(root.querySelectorAll('[data-px-set]'), function(i){ var k = i.getAttribute('data-px-set'), v = s(i.value).replace(/[$,%\s]/g, ''); if (v !== '' && isFinite(+v) && +v !== o[k]) y[k] = +v; });
  out.byYear = Object.assign({}, out.byYear, { 2027: y });
}
/* what a 2027 run still misses */
function missing27(set){ var m = (set.byYear || {})['2027'] || {}; return ['sutaRate', 'sutaWageBase'].some(function(k){ return m[k] == null || m[k] === ''; }); }
W._gcPayExact = { look: look, noticeHtml: noticeHtml, wire: wire, saveOut: saveOut, changed: changed, recalc: recalc, runMount: runMount, beforeApprove: beforeApprove, books: books, twiceMount: twiceMount, settings27: settings27, read27: read27, missing27: missing27, day: day, clk: clk };
})(window, document);
