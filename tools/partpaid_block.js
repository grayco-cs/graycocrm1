/* patch PARTPAID (12/24): a sub or supplier bill that is partly paid. Every pay list and every check asks here what is still owed; the rule itself is
   /onesource-core.js inv.balance (payment rows, the totals of a bank match, a voided payment does not count). Nothing saved is changed by looking.
   window._gcPartPaid(bill) → { bill, paid, left, ret (retainage in what is left), part (something was paid), done (nothing left), retOnly } */
(function(){
'use strict';
var W = window;
function n2(v){ var x = parseFloat(String(v == null ? '' : v).replace(/[$,]/g, '')); return isFinite(x) ? x : 0; }
function r2(v){ return Math.round(n2(v) * 100) / 100; }
function s(v){ return v == null ? '' : String(v).trim(); }
function money(v){ return '$' + n2(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function core(){ var o = W.GCOneSrc && W.GCOneSrc.inv; return o && o.balance && o.got ? o : null; }
function now(iv){
  iv = iv || {}; var bill = r2(iv.amt || iv.amount || 0), M = core(), paid = 0, left = bill;
  if (bill > 0) {
    if (M) { paid = r2(M.got(iv)); left = r2(M.balance(iv)); }
    else if (iv.paid === true || /^paid/i.test(s(iv.status))) { paid = bill; left = 0; }
    else { paid = Math.max(r2(iv.amountPaid), r2(iv.partialPaid)); left = Math.max(0, r2(bill - paid)); }
  }
  var part = paid > 0.004, ret = part && !(iv.retainageReleased || s(iv.retainagePaidAt) || s(iv.retainageReleasedAt)) ? Math.min(left, Math.max(0, r2(iv.retainage))) : 0;
  if (!part) left = bill;
  return { bill: bill, paid: paid, left: left, ret: ret, part: part, done: part && left <= 0.004, retOnly: ret > 0.004 && left - ret <= 0.004 };
}
function line(iv){ var p = now(iv); return p.part && !p.done ? 'Paid so far ' + money(p.paid) + ' / Left ' + money(p.left) + (p.ret > 0 && !p.retOnly ? ' (' + money(p.ret) + ' of it is retainage)' : '') : ''; }
function html(t){ return t ? '<div data-partpaid style="font-size:11px;font-weight:600;color:#92400e;white-space:normal">' + String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</div>' : ''; }
function find(id){ var l = (W._crm && W._crm.invoices) || []; return (Array.isArray(l) ? l : []).filter(function(x){ return x && s(x.id) === s(id); })[0] || null; }
/* paid in part means its status is "partial" (or "sent" again after a void), not "approved": the approval given before still counts */
function approved(iv){ var st = s(iv && iv.status).toLowerCase(); return st === 'approved' || ((st === 'partial' || st === 'sent') && !!(iv.approved === true || iv.approvedAt || (W._gcInvoiceApproved && W._gcInvoiceApproved(iv)))); }
function who(){ try { return s(localStorage.getItem('grayco_user')) || 'office'; } catch (e) { return 'office'; } }
/* the last payment of a partly paid bill gets its own row, so the rows add up to the bill; a bill paid at once is saved as before. The page can run one save twice, and two
   people can press at the same moment: the same payment always has the same id, so it is kept once */
function close(iv, x){
  var p = now(iv), M = core(); if (!p.part || p.done || !M || !M.withPayment) return {};
  var f = M.withPayment(iv, { id: 'LEFT-' + s(iv.id) + '-' + ((iv.payments || []).length + (iv.voidedPayments || []).length + 1), amount: p.left, date: x.date, method: x.method || 'check', checkNo: s(x.checkNo), by: s(x.by) || who(), at: new Date().toISOString(), source: 'check run' });
  return f && f.paid === true ? f : {};
}
/* the list on the screen may be older than the bill: '' = go on, else what to say (nothing is written) */
function stale(iv, shown){
  var p = now(iv); if (!iv) return '';
  if (p.done) return 'This bill is already paid. Nothing was recorded.';
  if (shown != null && Math.abs(p.left - r2(shown)) > 0.004) return 'This bill changed: ' + money(p.left) + ' is left now. Nothing was recorded. Open the list again.';
  return '';
}
function say(m){ try { if (W._gcPT2Note) W._gcPT2Note(m); else if (W._gcToast) W._gcToast(m); } catch (e) {} }
/* a check drafted when the bill was approved: what it is for now. A bill paid at once and then "marked written" stays as it was. */
function check(c){
  var iv = c && c.subInvId ? find(c.subInvId) : null, p = iv ? now(iv) : null, M = core(), rows = iv && M && M.rows ? M.rows(iv).length : ((iv && iv.payments) || []).length;
  if (!p || !p.part || (s(c.status) && c.status !== 'entered') || (p.done && rows < 2)) return { amount: r2(c && c.amount), line: '', done: false, part: false };
  return { amount: p.done ? 0 : Math.min(p.left, r2(c.amount) || p.left), line: p.done ? 'This bill is already paid' : line(iv), done: p.done, part: true };
}
function draftAmount(id, amt){ var iv = find(id), p = iv ? now(iv) : null; return p && p.part && !p.done ? p.left : amt; }
now.line = line; now.html = function(iv){ return html(line(iv)); }; now.box = html; now.find = find; now.approved = approved; now.close = close; now.stale = stale; now.say = say; now.check = check; now.draftAmount = draftAmount;
now.RET = 'Only retainage is left. Use Pay now when it is released';
W._gcPartPaid = now;
})();
