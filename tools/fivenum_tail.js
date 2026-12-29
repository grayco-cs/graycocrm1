/* patch FIVENUM (owner 12/27, scorecard answer 8): five numbers first each morning on the Dashboard, for the admins and the office only.
   Owed to us · Bills due this week · Collected this month · Jobs losing money · Bids due. Each number is read from the page it opens
   (Accounting's own totals, the Leads page's own "Due in 7 days" box), so it is that page's number; a tap opens the list behind it.
   Until the first pull is in it says "loading", never $0.00. No timer of its own: the Dashboard draws it, patch DASHVIEWS looks again. */
(function(W, D){
'use strict';
if (W._gcFive) return;
var EL = null, KEY = '', VAL = null, AT = 0;
function role(){ try { return W._gcDashViews ? W._gcDashViews.role() : ''; } catch (e) { return ''; } }
function may(){ return /^(owner|exec|office)$/.test(role()); }
function on(company, person){ return !!company && !person && may() && typeof W._gcFiveAcct === 'function'; }
function money(v){ v = +v || 0; return (v < 0 ? '-$' : '$') + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function esc(x){ return String(x == null ? '' : x).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function n(k, one, many){ return k + ' ' + (k === 1 ? one : many); }
function ready(){ try { return !W._gcDashMoney || !W._gcDashMoney.ready || !!W._gcDashMoney.ready(); } catch (e) { return true; } }
/* the numbers: worked out again only when the lists behind them changed (or each half minute, for the clock) */
function values(){
  if (!ready()) return null;
  var c = W._crm || {}, a = [c.invoices, c.expenses, c.projects, c.changeOrders, c.leads], k = a.map(function(x){ return x ? x.length : 0; }).join('|') + '|' + (W._gcCo ? W._gcCo.filter() : '');
  if (VAL && k === KEY && Date.now() - AT < 30000 && a.every(function(x, i){ return x === (VAL.refs || [])[i]; })) return VAL;
  var A = null, b = null;
  try { A = W._gcFiveAcct(function(){ VAL = null; paint(); }); } catch (e) { A = null; }
  try { b = W._gcLeadsHub && W._gcLeadsHub.bidsDue ? W._gcLeadsHub.bidsDue() : null; } catch (e) { b = null; }
  VAL = { a: A, b: b, refs: a }; KEY = k; AT = Date.now();
  return VAL;
}
function boxes(v){
  var A = v && v.a, L = 'loading…', mo = new Date().toLocaleDateString('en-US', { month: 'long' }), ph = false;
  try { ph = !!(W._gcAppLeadsView && W._gcAppLeadsView()); } catch (e) {}   /* on the phone Leads shows the admins priority 10 bids only, the office none (owner 12/7): the box says so */
  var x = function(k){ return A && A[k]; }, no = function(k){ var v1 = x(k); return !v1 ? L : v1.bad ? '—' : ''; }, gone = 'not there right now';   /* patch DASHODD: a number that cannot be worked out says so, the others stay */
  return [
    ['owed', 'Owed to us', no('owed') || money(A.owed.total), no('owed') ? '' : n(A.owed.n, 'open invoice', 'open invoices'), ''],
    ['bills', 'Bills due this week', no('bills') || money(A.bills.total), no('bills') ? '' : (A.bills.late ? money(A.bills.late) + ' of it is late' : n(A.bills.n, 'to pay', 'to pay')), !no('bills') && A.bills.late ? 'bad' : ''],
    ['collected', 'Collected this month', no('collected') || money(A.collected.total), no('collected') ? '' : mo, ''],
    ['losing', 'Jobs losing money', no('losing') || String(A.losing.n), no('losing') ? '' : (A.losing.n ? 'costs over the contract' : 'none'), !no('losing') && A.losing.n ? 'bad' : ''],
    ['bids', 'Bids due', ph && role() === 'office' ? '–' : v && v.b != null ? String(v.b) : L, ph && role() === 'office' ? 'see them on the computer' : v && v.b != null ? (ph ? 'priority 10, next 7 days' : 'next 7 days') : '', '']].map(function(b){ if (b[2] === '—') { b[3] = gone; b[4] = 'wait'; } return b; });
}
function css(){
  if (D.getElementById('gc-five-css')) return;
  var st = D.createElement('style'); st.id = 'gc-five-css';
  st.textContent = '#gc-five{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px;margin:0 0 14px}'
    + '#gc-five button{display:block;min-width:0;text-align:left;background:#fff;border:1px solid #e5e7eb;border-radius:8px;padding:11px 12px;cursor:pointer;font-family:inherit;color:#1f2937}'
    + '#gc-five button:hover,#gc-five button:focus-visible{border-color:#15803d;outline:0;box-shadow:0 0 0 1px #15803d}'
    + '#gc-five span{display:block;font-size:12px;font-weight:600;color:#4b5563}#gc-five b{display:block;font-size:21px;line-height:1.25;margin:3px 0 1px;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}'
    + '#gc-five small{display:block;font-size:11px;color:#6b7280;min-height:14px}#gc-five .bad b{color:#b91c1c}#gc-five .wait b{font-size:14px;color:#6b7280;font-weight:600}'
    + '@media (max-width:900px){#gc-five{grid-template-columns:repeat(2,minmax(0,1fr))}#gc-five button:first-child{grid-column:1/-1}#gc-five b{font-size:19px}}';
  D.head.appendChild(st);
}
function paint(){
  try {
    var el = EL; if (!el || !el.isConnected) return;
    if (!may()) { if (el.__h) { el.innerHTML = ''; el.__h = ''; } return; }
    css();
    var h = boxes(values()).map(function(b){ var w = b[2] === 'loading…'; return '<button type="button" data-five="' + b[0] + '" class="' + (w ? 'wait' : b[4]) + '" title="Open the list"><span>' + esc(b[1]) + '</span><b>' + esc(b[2]) + '</b><small>' + esc(b[3]) + '</small></button>'; }).join('');
    if (el.__h !== h) { el.innerHTML = h; el.__h = h; }
  } catch (e) { try { console.warn('[GC] FIVENUM', e); } catch (x) {} }
}
function ref(el){ if (el) { EL = el; paint(); } }
D.addEventListener('click', function(ev){
  var b = ev.target && ev.target.closest ? ev.target.closest('#gc-five [data-five]') : null; if (!b || !may()) return;
  ev.preventDefault(); var k = b.getAttribute('data-five');
  try { if (k === 'bids') W._gcLeadsHub.showBidsDue(); else W._gcFiveOpen(k); } catch (e) { try { console.warn('[GC] FIVENUM', e); } catch (x) {} }
});
W._gcFive = { on: on, ref: ref, paint: paint, shown: function(){ return !!(EL && EL.isConnected && EL.__h); }, values: values };
})(window, document);
