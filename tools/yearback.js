/* patch YEARBACK: old work typed in later counts in its own year. The date boxes keep the last day used while someone is putting in a pile,
   say "Counts in 2026" when the year is not this year, and "Paid on" is the day a payment is booked. A job can be marked
   "Old job, just adding it in" (dataEntry.via = 'old-job', the mark every quiet rule already reads). tools/yearback.js is the same text. */
(function(){
'use strict';
var W = window, D = document; if (W._gcYB) return;
var NEW = '2027-01-08', SIT = 30 * 6e4, MARK = 'old-job';
var later = function(f, ms){ return (W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout).call(W, f, ms); };
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"]/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
/* the Memphis day of a date or of a moment */
function dayOf(v){
  if (v == null || v === '' || v === true) return '';
  if (typeof v !== 'number' && !/^\d{12,13}$/.test(s(v))) {
    var t = s(v), m = /^(20\d\d|19\d\d)-\d\d-\d\d/.exec(t); if (!m) return '';
    if (!/T\d\d:\d\d/.test(t) || /T00:00:00(\.0+)?Z?$/.test(t)) return t.slice(0, 10);
    v = Date.parse(t);
  }
  var d = new Date(Number(v)); if (!isFinite(d.getTime())) return '';
  try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d); } catch (e) { return d.toISOString().slice(0, 10); }
}
function today(){ return dayOf(Date.now()); }
/* a day somebody may type for something that already happened */
function past(v){ v = s(v).slice(0, 10); return /^20\d\d-\d\d-\d\d$/.test(v) && isFinite(Date.parse(v + 'T12:00:00Z')) && v <= today() ? v : ''; }
function said(v){ var d = new Date(v + 'T12:00:00Z'); try { return d.toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric', year: 'numeric' }); } catch (e) { return v; } }

/* ── the last day used, per form, for this sitting ── */
var MEM = {};
function last(k){ var m = MEM[k]; return m && Date.now() - m.at < SIT ? m.v : ''; }
function keep(k, v){ if (past(v) && v !== today()) MEM[k] = { v: v, at: Date.now() }; else if (v) delete MEM[k]; }

/* ── the year of the job (owner 12/29: a job still active counts in the current year; what is put in for a job that was over before this year counts
   in the year it was over). seat(p) = the day a new entry starts on, '' = today. A customer's payment keeps its real day, except on a job marked
   "Old job, just adding it in". ── */
var OVER = /^\s*(complete|completed|closed|closed out|done|finished|paid in full|cancel|lost|archived)/i;
function over(p){ return !!p && (OVER.test(s(p.status)) || !!s(p.closedAt)); }
function seat(p, kind){
  var y = today().slice(0, 4); if (y < '2027' || !over(p) || ((kind === 'pay' || kind === 'paid') && !marked(p))) return '';
  var d = dayOf(p.completionDate) || dayOf(p.completedAt) || dayOf(p.closedAt) || (past(dayOf(p.endDate))); if (d) return d.slice(0, 4) < y ? d : '';
  var c = dayOf(p.created) || dayOf(p.createdAt); return marked(p) || (c && c.slice(0, 4) < y) ? (y - 1) + '-12-31' : '';
}
function jobs(){ return arr((W._crm || {}).projects); }
/* the job a date box is about: the job picked on the same form, else the job page it stands on */
function jobOf(el){
  var L = jobs(), by = {}; L.forEach(function(p){ if (p && p.id) by[s(p.id)] = p; });
  for (var n = el.parentElement, i = 0; n && n !== D.body && i < 10; n = n.parentElement, i++) {
    var q = n.querySelectorAll('select,input[type="hidden"]'); if (q.length > 40) break;
    for (var j = 0; j < q.length; j++) { if (by[s(q[j].value)]) return by[s(q[j].value)]; if (/job|pid|proj/i.test(q[j].id) && q[j].tagName === 'SELECT') return null; }
  }
  return by[s(W._gcOpenPid)] || null;
}

/* ── date boxes: [selector, form, is it a new entry] ── */
var isNew = { exc: function(){ return !s((D.getElementById('gc-exc-eid') || {}).value); }, ie: function(el){ return !!el.getAttribute('data-yb-new'); }, yes: function(){ return true; }, no: function(){ return false; } };
var BOX = [['[data-yb-paid]', 'paid', isNew.yes], ['#gc-pi-date', 'inv', isNew.yes], ['#_ie_date', 'inv', isNew.ie], ['#gc-exc-f-date', 'cost', isNew.exc], ['#_leDate', 'cost', isNew.yes], ['#gc-pf-date', 'cost', isNew.yes],
  ['#cj-l-date', 'cost', isNew.yes], ['#gc-man-date', 'cost', isNew.yes], ['#_cgDate', 'cost', isNew.yes], ['#gc-pl-date', 'pay', isNew.yes], ['#_pay_date', 'pay', isNew.yes], ['#gc-pd-date', 'pay', isNew.no], ['#gc-chk-date', 'pay', isNew.no],
  ['[data-aa-f="date"]', 'pay', isNew.yes], ['#_tpDate', 'pay', isNew.yes], ['#_rcDate', 'pay', isNew.yes], ['#gc-co-date', 'co', isNew.yes], ['[data-a="day"]', 'small', isNew.yes], ['[data-ab-day]', '', isNew.no], ['.gcab [data-p="date"]', 'pay', isNew.yes], ['[data-f="doneAt"]', '', isNew.no], ['#_sb_bdate', 'bill', isNew.no], ['#_ie_sent', '', isNew.no], ['[data-lp="date"]', '', isNew.no],
  ['[data-f="invDate"]', '', isNew.no], ['[data-np="signed"],[data-np="fin"]', '', isNew.no], ['[data-yb]', '', function(el){ return /^new:/.test(el.getAttribute('data-yb')); }]];
var ALL = BOX.map(function(b){ return b[0]; }).join(',');
function info(el){ for (var i = 0; i < BOX.length; i++) if (el.matches(BOX[i][0])) return { k: BOX[i][1] || s(el.getAttribute('data-yb')).replace(/^(new|edit):?/, ''), fresh: BOX[i][2](el) }; return null; }
function put(el, v){
  try { Object.getOwnPropertyDescriptor(W.HTMLInputElement.prototype, 'value').set.call(el, v); } catch (e) { el.value = v; }
  el.__ybSet = 1; try { el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); } finally { el.__ybSet = 0; }
}
function hint(el){
  var v = s(el.value), y = /^20\d\d-\d\d-\d\d$/.test(v) && v.slice(0, 4) !== today().slice(0, 4) ? v.slice(0, 4) : '', h = el.__ybH;
  if (h && !h.isConnected) h = el.__ybH = null;
  if (!y) { if (h) { h.remove(); el.__ybH = null; } return; }
  if (!h) { h = D.createElement('span'); h.className = 'gc-yb-h'; h.setAttribute('role', 'note'); h.style.cssText = 'display:block;font:600 12px/1.4 Inter,Arial,sans-serif;color:' + (light(el) ? '#475569' : '#cbd5e1') + ';margin:2px 0 6px;white-space:nowrap;text-transform:none;letter-spacing:0'; h.__in = el; el.insertAdjacentElement('afterend', h); el.__ybH = h; }
  var t = 'Counts in ' + y; if (h.textContent !== t) h.textContent = t;
}
/* what is behind the box: dark words on a light card, light words on a dark one */
function light(el){
  for (var p = el.parentElement; p; p = p.parentElement) { var m = /rgba?\((\d+), ?(\d+), ?(\d+)(?:, ?([\d.]+))?/.exec(getComputedStyle(p).backgroundColor); if (m && (m[4] == null || +m[4] > 0.5)) return (+m[1] * 3 + +m[2] * 6 + +m[3]) / 10 > 128; if (m && m[4] !== '0' && +m[4] > 0) return false; }
  return true;
}
/* the day a new entry starts on: the last day typed for this same job, else the job's own rule; with no job known, the last day typed on this form */
function startOn(el, k){
  var p = jobOf(el); if (!p || k === 'small') return last(k);
  return last(k + '|' + p.id) || seat(p, k);
}
function begin(el){
  var f = info(el); if (!f || !f.fresh || !f.k || el.__ybHand || !(el.value === today() || el.__ybAuto === el.value)) return;
  var v = startOn(el, f.k) || (el.__ybAuto ? today() : ''); if (v && v !== el.value) { el.__ybAuto = v; put(el, v); }
}
function scan(){
  Array.prototype.forEach.call(D.querySelectorAll('.gc-yb-h'), function(h){ if (!h.__in || !h.__in.isConnected) h.remove(); });
  Array.prototype.forEach.call(D.querySelectorAll(ALL), function(el){
    if (!el.__yb) { el.__yb = 1; begin(el); }
    hint(el);
  });
}
var due = 0;
function soon(){ [60, 350, 1200].forEach(function(ms){ later(function(){ if (ms === 60) due = 0; try { scan(); } catch (e) {} }, ms); }); }
D.addEventListener('click', function(){ if (!due) { due = 1; soon(); } }, true);
['input', 'change'].forEach(function(t){ D.addEventListener(t, function(e){
  var el = e.target; if (el && el.tagName === 'SELECT' && t === 'change') later(function(){ Array.prototype.forEach.call(D.querySelectorAll(ALL), function(b){ if (b.__yb) { begin(b); hint(b); } }); }, 30);
  if (!el || el.type !== 'date' || !el.matches || !el.matches(ALL)) return;
  el.__yb = 1; hint(el); if (t === 'change' || !el.__ybSet) { var f = info(el); if (f && f.k && !el.__ybSet && (f.fresh || f.k === 'paid')) { el.__ybHand = 1; keep(f.k, el.value); var p = jobOf(el); if (p) { if (el.value === today()) MEM[f.k + '|' + p.id] = { v: el.value, at: Date.now() }; else keep(f.k + '|' + p.id, el.value); } } }
}, true); });

/* ── "Paid on" ── */
function paidOn(){
  var L = D.querySelectorAll('[data-yb-paid]');
  for (var i = L.length - 1; i >= 0; i--) if (L[i].getClientRects().length) return past(L[i].value) || today();
  return today();
}
/* the same as a moment (noon in Memphis); today = now */
function paidAt(){ var d = paidOn(); return d === today() ? new Date().toISOString() : d + 'T18:00:00.000Z'; }
/* a form where "Paid" is picked shows its "Paid on" box; it starts on the last day used, else the invoice's own day */
function paidShow(sel, wrapId, dateId){
  var w = D.getElementById(wrapId), i = w && w.querySelector('[data-yb-paid]'); if (!i) return;
  var on = /^paid$/i.test(sel.value); if (on && w.style.display === 'none') { i.value = last('paid') || past((D.getElementById(dateId) || {}).value) || today(); hint(i); }
  w.style.display = on ? '' : 'none';
}
function paidStart(){ return last('paid') || today(); }
function paidBox(css, box){ return '<label class="gc-yb-paid" style="display:inline-block;font:600 12px Inter,Arial,sans-serif;' + (css || '') + '">Paid on <input type="date" data-yb-paid value="' + paidStart() + '" max="' + today() + '" style="font:inherit;padding:6px 8px;border:1px solid #cbd5e1;border-radius:7px;background:#fff;color:#0f172a;' + (box || '') + '"></label>'; }
function paidReact(e){ return e.jsx('span', { style: { display: 'inline-block' }, dangerouslySetInnerHTML: paidReact.h || (paidReact.h = { __html: paidBox('color:#475569') }) }); }

/* ── jobs ── */
/* the one place a person's status or date change on an invoice goes through */
(function(){ var f = W._gcSaidSent; if (typeof f !== 'function' || f.__yb) return; W._gcSaidSent = function(x, was, dated){ return f(carry(x, was), was, dated); }; W._gcSaidSent.__yb = 1; })();
var OWN = [['contractSignedOn', 'signed'], ['contractSignedAt', 'signed'], ['soldAt', 'sold'], ['soldDate', 'sold'], ['startDate', 'started'], ['completionDate', 'finished'], ['paidInFullAt', 'paid'], ['endDate', 'end date']];
function own(p){
  var best = null; if (!p) return null;
  OWN.map(function(o){ return [p[o[0]], o[1]]; }).concat([[p.contractSigned && p.contractSigned.at, 'signed'], [p.estSigned && p.estSigned.at, 'signed']]).forEach(function(x){ var d = dayOf(x[0]); if (d && (!best || d < best.d)) best = { d: d, w: x[1] }; });
  return best;
}
function marked(p){ return !!(p && p.dataEntry && p.dataEntry.via === MARK); }
/* why nothing goes out by itself for this job ('' = it is a new one) */
function why(p){
  if (!p) return ''; if (p.dataEntry) return marked(p) ? 'marked as an old job' : 'put in from older papers';
  var o = own(p); if (o && o.d < NEW) return (o.w === 'end date' ? 'end date ' : o.w + ' ') + said(o.d);
  var c = dayOf(p.createdAt) || dayOf(p.created); return c && c < NEW ? 'added ' + said(c) : '';
}
function words(p){ var y = why(p); return y ? 'Nothing goes out by itself for this job: ' + y + '. Send still sends.' : ''; }
function mark(on){ var n = ''; try { n = s((W._gcMeUser && W._gcMeUser() || {}).name); } catch (e) {} return on ? { via: MARK, at: new Date().toISOString(), by: n } : null; }
/* the line on the job page: only for a job put in after the start that is quiet because it is old */
function line(e, p){
  var c = dayOf(p && (p.createdAt || p.created)); if (!(marked(p) || (c >= NEW && why(p)))) return null;
  return e.jsx('div', { 'data-yb-line': '1', style: { fontSize: 12, color: '#475569', marginTop: 3 }, children: words(p) });
}
/* Edit project: Signed on + the old-job box */
function fields(e, z, set, Row, inp){
  var w = words(z);
  return e.jsxs(e.Fragment, { children: [
    e.jsx(Row, { l: 'Signed on', children: e.jsx('input', { style: inp, type: 'date', 'data-yb': 'edit', 'data-yb-f': 'signed', value: z.contractSignedOn || '', onChange: function(G){ set(Object.assign({}, z, { contractSignedOn: G.target.value })); } }) }),
    e.jsxs('div', { style: { gridColumn: 'span 2', alignSelf: 'end' }, children: [
      e.jsxs('label', { style: { display: 'flex', gap: 8, alignItems: 'center', fontSize: 13, cursor: 'pointer' }, children: [e.jsx('input', { type: 'checkbox', 'data-yb-old': '1', checked: !!z.dataEntry, onChange: function(G){ set(Object.assign({}, z, { dataEntry: mark(G.target.checked) })); } }), 'Old job, just adding it in'] }),
      w ? e.jsx('div', { 'data-yb-why': '1', style: { fontSize: 12, color: '#475569', marginTop: 3 }, children: w }) : null] })] });
}
/* the year a job is listed under: its own earliest day, else the day it was added */
function jobYear(p){
  try { var k = W._gcJOCls ? W._gcJOCls(p) : ''; if (k === 'active' || k === 'bidding') return today().slice(0, 4); } catch (e) {}   /* patch YEARTURN: not finished = this year */
  var q = seat(p, 'cost'), c0 = dayOf(p && p.createdAt) || dayOf(p && p.created); if (q && c0 >= '2027-01-01') { var w = own(p); return w && w.d < q ? w.d.slice(0, 4) : q.slice(0, 4); }   /* an old job put in now is listed in its own year */
  var c = dayOf(p && p.created) || dayOf(p && p.createdAt), o = p && ['contractSignedOn', 'contractSignedAt', 'soldAt', 'startDate', 'completionDate'].map(function(k){ return dayOf(p[k]); }).filter(Boolean).sort()[0] || '';
  var d = o && (!c || o < c) ? o : c || o; d = (d || '2025-01-01').slice(0, 4); var ty = today().slice(0, 4); return d > ty ? ty : d;   /* never a year that has not begun (a day written after 6 PM) */
}
/* the finished day when nobody typed one: the end date of a job marked old, else today */
function doneDay(p){ return dayOf(p && p.completionDate) || (marked(p) && past(dayOf(p.endDate))) || today(); }
/* a sub bill got another day: its cost line and its register line go with it */
function moved(iv, d){
  d = s(d).slice(0, 10); if (!iv || !/^\d{4}-\d\d-\d\d$/.test(d)) return; var id = s(iv.id), at = new Date().toISOString();
  if (W._setExpenses) W._setExpenses(function(l){ return arr(l).map(function(x){ return x && s(x.subInvId) === id && x._fromSub && s(x.date).slice(0, 10) !== d ? Object.assign({}, x, { date: d, updatedAt: at }) : x; }); });
}
/* a person changed a record: the invoice's day goes with its sent day, "Paid" gets the day in the Paid on box */
function carry(x, was){
  if (!x) return x; was = was || {}; var f = {}, low = function(v){ return s(v).toLowerCase(); }, sub = low(x.type) === 'sub';
  if (sub && was.id && s(x.recvDate).slice(0, 10) !== s(was.recvDate).slice(0, 10) && /^\d{4}-\d\d-\d\d/.test(s(x.recvDate))) { f.date = s(x.recvDate).slice(0, 10); moved(x, f.date); }
  if (!sub && was.id && s(x.date) !== s(was.date) && s(was.sentDate) && s(was.sentDate).slice(0, 10) === s(was.date).slice(0, 10) && s(x.sentDate) === s(was.sentDate)) f.sentDate = s(x.date);
  if (low(x.status) === 'paid' && low(was.status) !== 'paid') f.paidDate = dayOf(x.lastPaidDate) || paidOn();
  return Object.keys(f).length ? Object.assign({}, x, f) : x;
}
/* the short date on a bank line ("12/28", no year): the last one that has been */
function yearFor(mm, dd){ var t = today(), y = +t.slice(0, 4), p = function(n){ return ('0' + n).slice(-2); }; return String(p(mm) + '-' + p(dd) > t.slice(5) ? y - 1 : y); }

/* ── money paid to subs in a year, each payment once, on its own day ── */
function subPaid(year, only){
  year = s(year); var out = [], dead = /void|den(y|ied)|reject|declin|cancel|duplicate/i, C = W._crm || {}, M = W.GCOneSrc && W.GCOneSrc.inv;
  var add = function(n, a, d, id){ n = s(n); d = dayOf(d); if (n && parseFloat(a) && (!d || d.slice(0, 4) === year)) out.push({ name: n, amount: parseFloat(a) || 0, date: d, id: s(id) }); };
  var ok = function(x){ return x && x.deleted !== true && !x.archived && !dead.test(s(x.status)) && !s(x._dupOf) && (!only || only[x.pid] || only[x.jobId]); };
  var I = arr(C.invoices || C.invs), bills = {}; I.forEach(function(v){ if (v && v.type === 'sub') bills[s(v.id)] = 1; });
  arr(C.expenses).forEach(function(x){
    if (!ok(x) || (s(x.subInvId) && bills[s(x.subInvId)])) return;   /* the sub's own bill has it, below */
    var n = x.sub || x.subName || x.vendor || x.payee || x.paidTo || '';
    if (n && (/sub|vendor|labor|subcontract/i.test(s(x.type) + s(x.category)) || x.sub || x.vendor || x.subName || x.payee)) add(n, x.amt || x.amount, x.date || x.paidDate, x.subId);
  });
  I.forEach(function(v){
    if (!ok(v) || v.type !== 'sub') return; var n = v.sub || v.vendor || v.company, R = null;
    if (arr(v.payments).length && M && M.receipts) { try { R = M.receipts(v); } catch (e) {} }
    if (R && R.length) R.forEach(function(r){ add(n, r.amount, r.date, v.subId); });
    else if (s(v.status).toLowerCase() === 'paid' || v.paid === true) add(n, v.amt || v.amount, v.paidDate || v.date, v.subId);
  });
  var Q = []; try { Q = JSON.parse(localStorage.getItem('gc_check_queue') || '[]'); } catch (e) {}
  arr(Q).forEach(function(c){ if (c && /^(written|signed)$/.test(s(c.status)) && c.isSub && !c.subInvId && !c.billPay) add(c.payee || c.sub, c.amount, c.payDate || c.writtenDate || c.date); });
  return out;
}

W._gcYB = { NEW: NEW, seat: seat, over: over, jobOf: jobOf, dayOf: dayOf, today: today, past: past, last: last, scan: scan, paidOn: paidOn, paidBox: paidBox, paidStart: paidStart, paidReact: paidReact, own: own, marked: marked, why: why, words: words, mark: mark,
  line: line, fields: fields, jobYear: jobYear, doneDay: doneDay, moved: moved, carry: carry, paidAt: paidAt, paidShow: paidShow, yearFor: yearFor, subPaid: subPaid };
})();
