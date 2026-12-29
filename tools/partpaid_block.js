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
function core(){ var o = W.GCOneSrc && W.GCOneSrc.inv; return o && o.balance && o.got && o.join ? o : null; }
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
/* may a check go out for this bill? A sub bill has to be approved, as on every pay list (unless the office turned that rule off); a supplier bill has no approval */
function cleared(iv){ if (!iv || /^supplier$/i.test(s(iv.type)) || approved(iv) || (W._gcInvoiceApproved && W._gcInvoiceApproved(iv))) return true; try { return (JSON.parse(localStorage.getItem('gc_checkrun_settings') || '{}') || {}).requireApproval === false; } catch (e) { return false; } }
var NOTYET = 'This bill is not approved yet';
function who(){ try { return s(localStorage.getItem('grayco_user')) || 'office'; } catch (e) { return 'office'; } }
/* every payment of a bill gets its own row, so the rows add up to the bill and a voided check can be taken off again. The page can run one save twice, and two people can press
   at the same moment: the same payment always has the same id, so it is kept once. x.amount: only that much (the rest stays owed) */
function rowId(iv){ var l = (iv.payments || []).concat(iv.voidedPayments || []), n = l.length + 1, id = function(){ return 'LEFT-' + s(iv.id) + '-' + n; }; while (l.some(function(p){ return p && s(p.id) === id(); })) n++; return id(); }
function close(iv, x){
  var p = now(iv), M = core(), a = x.amount == null ? p.left : r2(x.amount); if (p.done || !(a > 0) || !M || !M.withPayment) return {};
  return M.withPayment(iv, Object.assign({ id: x.rowId || rowId(iv), amount: a, date: x.date || today(), method: x.method || 'check', checkNo: x.method && x.method !== 'check' ? '' : s(x.checkNo), ref: s(x.checkNo), by: s(x.by) || who(), at: x.at || new Date().toISOString(), source: 'check run' }, x.row)) || {};
}
function today(){ var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function dead(iv){ return !!iv && (iv.deleted === true || /^(void|voided|rejected|denied|cancell?ed)$/i.test(s(iv.status))); }
function dayText(d){ var m = /^(\d{4})-(\d\d)-(\d\d)/.exec(s(d)); return m ? 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[+m[2] - 1] + ' ' + (+m[3]) + ', ' + m[1] : ''; }
/* "Already paid on Dec 24, 2026, check 4501" */
function said(iv){
  var M = core(), l = M && M.rows ? M.rows(iv) : iv.payments || [], x = l[l.length - 1] || {}, d = dayText(x.date || x.at || iv.paidDate || iv.lastPaidDate), no = s(x.checkNo) || s(iv.checkNo), other = s(x.ref) || s(iv.payRef);
  return 'Already paid' + (d ? ' on ' + d : '') + (no ? ', check ' + no : other ? ', ref ' + other : ', no check number');
}
/* the list on the screen may be older than the bill: '' = go on, else what to say (nothing is written) */
function stale(iv, shown){
  if (!iv) return ''; var p = now(iv);
  if (p.done) return said(iv) + '. Nothing was recorded.';
  if (dead(iv)) return 'This bill is void. Nothing was recorded.';
  if (shown != null && Math.abs(p.left - r2(shown)) > 0.004) return 'This bill changed: ' + money(p.left) + ' is left now. Nothing was recorded. Open the list again.';
  return '';
}
function say(m){ now.err = m; try { if (W._gcPT2Note) W._gcPT2Note(m); else if (W._gcToast) W._gcToast(m); } catch (e) {} }

/* ── patch BILLONCE (12/24): one bill, one check ──
   A check drafted when a bill was approved belongs to that bill by the bill's id, nothing else. No id = a question to a person. */
function queue(){ try { var q = JSON.parse(localStorage.getItem('gc_check_queue') || '[]'); return Array.isArray(q) ? q : []; } catch (e) { return []; } }
function keep(q){ try { localStorage.setItem('gc_check_queue', JSON.stringify(q)); } catch (e) {} }
function billOf(c){ return s(c && (c.subInvId || c.billId)); }
function forBill(c){ return !!c && s(c.dir || 'out') !== 'in' && !c.noBill && !!(billOf(c) || c.isSub || /^(sub\b|subcontract|supplier)/i.test(s(c.type))); }
/* a drafted check as it stands now: { amount, line (what to say), done (bill paid), ask (which bill?), hold (why it is not to be written) } */
function check(c){
  var o = { amount: r2(c && c.amount), line: '', done: false, part: false }; if (!c || (s(c.status) && c.status !== 'entered') || !forBill(c)) return o;
  if (!billOf(c)) { o.ask = true; o.line = 'Which bill is this check for?'; return o; }
  var iv = find(billOf(c)); if (!iv || !/^(sub|supplier)$/i.test(s(iv.type))) { o.hold = o.line = 'Its bill is not on file. Look at it, or void this check'; return o; }
  if (dead(iv)) { o.hold = o.line = 'Its bill is void. Void this check'; return o; }
  var p = now(iv); o.part = p.part;
  if (p.done) { o.done = true; o.amount = 0; o.line = said(iv); return o; }
  if (!cleared(iv)) { o.hold = o.line = NOTYET; return o; }
  if (p.retOnly) { o.hold = o.line = now.RET; o.amount = p.left; o.own = true; return o; }
  o.own = true; o.amount = Math.min(p.left, o.amount || p.left); o.line = line(iv); return o;
}
function draftAmount(id, amt){ var iv = find(id), p = iv ? now(iv) : null; return p && p.part && !p.done ? p.left : amt; }

/* the bill as the other computers left it: read once, when a person pays. The payments of both are kept, the newer copy gives the rest. No answer, or an empty one = nothing is written. */
function read(path){
  var u = '', k = ''; try { u = s(localStorage.getItem('grayco_sb_url')).replace(/\/$/, ''); k = s(localStorage.getItem('grayco_sb_key')); } catch (e) {}
  if (!u || !k || typeof W.fetch !== 'function') return Promise.reject(new Error('no answer'));   /* no address or key on this computer: nobody was asked */
  return W.fetch(u + '/rest/v1/' + path, { headers: { apikey: k, Authorization: 'Bearer ' + k }, cache: 'no-store' }).then(function(r){ if (!r || !r.ok) throw new Error('no answer'); return r.json(); }).then(function(l){ if (!Array.isArray(l)) throw new Error('no answer'); return l; });
}
function cloudBill(id){
  var rec = false; try { rec = !!(W._gcScope && W._gcScope.on && W._gcScope.on('gc_rec_read')); } catch (e) {}
  var hit = function(l){ return (Array.isArray(l) ? l : []).filter(function(x){ return x && s(x.id) === s(id); })[0] || null; };
  var job = rec ? read('gc_rec?select=id,data&kind=eq.inv&id=eq.' + encodeURIComponent(id)).then(function(l){ return l && l[0] && l[0].data || null; })
    : read('gc_kv?key=in.(invs,invs__manifest)&select=key,value').then(function(l){
        var by = {}; l.forEach(function(r){ var v = r.value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } by[r.key] = v; });
        if (by.invs__manifest && by.invs__manifest.chunked && W._gcSbReadChunked) return W._gcSbReadChunked('invs').then(function(c){ if (!Array.isArray(c) || !c.length) throw new Error('no answer'); return hit(c); });
        if (!Array.isArray(by.invs) || !by.invs.length) throw new Error('no answer'); return hit(by.invs); });
  return Promise.race([job, new Promise(function(a, no){ (W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout).call(W, function(){ no(new Error('no answer')); }, 12000); })]);
}
function put(id, f){
  var set = function(l){ return (Array.isArray(l) ? l : []).map(function(p){ return p && s(p.id) === s(id) ? f(p) : p; }); };
  try { W.__GC_MANUAL_SAVE__ = true; if (W._gcManualNow) W._gcManualNow('check written'); } catch (e) {}
  if (W._setInvoices) W._setInvoices(function(prev){ var next = set(prev); try { if (W.idbSet) W.idbSet('invs', next); } catch (e) {} try { if (W._supaUpsert) W._supaUpsert('invs', next); } catch (e) {} return next; });
  else if (W._crm && W._crm.invoices) W._crm.invoices = set(W._crm.invoices);
  setTimeout(function(){ W.__GC_MANUAL_SAVE__ = false; }, 2000);
}
/* may this bill be paid now? → { error } or { iv } */
function look(id, shown){
  var iv = find(id), e = iv ? stale(iv, shown) : 'This bill is not on this computer yet. Nothing was recorded.'; if (e) return Promise.resolve({ error: e, iv: iv });
  return cloudBill(id).then(function(c){
    if (!c) return { error: 'The other computers do not have this bill: it was just made here, or it was removed there. Nothing was recorded. Look at the bill and try again in a minute.', iv: iv };
    var M = core(), here = find(id) || iv, mine = s(here.updatedAt), theirs = s(c && c.updatedAt), y = here;
    y = theirs > mine ? (M ? M.join(c, here) : c) : (M ? M.join(here, c) : here);
    if (y !== here && !approved(y) && approved(theirs > mine ? c : here)) y = Object.assign({}, y, { approved: true });   /* its status is "partial" now; the approval stays */
    if (y !== here) put(id, function(){ return y; });
    var e2 = stale(y, shown); return e2 ? { error: e2, iv: y } : { iv: y };
  }, function(){ return { error: 'The other computers could not be asked if this bill is paid already. Nothing was recorded. Try again in a minute.', iv: iv }; });
}
/* the payment is on the bill? (the page saves a moment later) */
function landed(id, row, a){
  var t0 = Date.now(), yes = function(){ var b = find(id); return !!b && (b.payments || []).some(function(p){ return p && s(p.id) === row && Math.abs(r2(p.amount) - a) < 0.005; }); };
  return new Promise(function(go){ (function again(){ if (yes()) return go(true); if (Date.now() - t0 > 6000) return go(false); (W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout).call(W, again, 60); })(); });
}
function reg(row){ try { if (W._gcAddToRegister) W._gcAddToRegister(row); } catch (e) {} }
function regRow(iv, paid){
  var sup = /^supplier$/i.test(s(iv.type)), w = s(sup ? iv.supplier || iv.vendor : iv.sub || iv.vendor), d = s(iv.desc || iv.invNum || iv.po) || '\u2014', a = r2(iv.amt || iv.amount);
  return { srcInvId: iv.id, pid: iv.pid || '', type: 'expense', category: sup ? 'Supplier' : 'Subcontractor', vendor: w, payee: w, desc: (sup ? 'Supplier ' : 'Sub ') + (paid ? 'paid: ' : 'invoice: ') + d, po: iv.po || '', amt: a, amount: a,
    date: paid ? iv.paidDate || today() : s(iv.date) || today(), paidDate: paid ? iv.paidDate || today() : '', source: sup ? 'supplierinvoice' : 'subinvoice', method: paid ? 'payment' : 'invoice', direction: 'out', isIncome: false, status: paid ? 'paid' : 'pending' };
}
/* what this computer wrote itself: when two computers write the same drafted check, only one copy of it is left after the sync, and the other number would be lost */
var MINE = 'gc_checks_written_here';
function mine(){ try { var l = JSON.parse(localStorage.getItem(MINE) || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } }
/* one check for one payment: the drafted one is it (or a new one); a bill paid without a check needs no drafted check */
function settle(id, x){
  var q = queue(), at = x.at, used = false, by = s(x.by) || who(), isChk = x.method === 'check', l = q.filter(function(c){ return c && c.status === 'entered' && billOf(c) === s(id); }), pick = isChk ? l.filter(function(c){ return c.id === x.checkId; })[0] || l[0] : null;
  if (isChk && !pick) { var iv = find(id) || {}, sup = /^supplier$/i.test(s(iv.type)); pick = { id: 'CHK' + Date.now() + Math.random().toString(36).slice(2, 5), dir: 'out', isSub: !sup, subInvId: s(id), emp: s(sup ? iv.supplier || iv.vendor : iv.sub || iv.vendor), jobId: s(iv.pid), type: sup ? 'supplier bill' : 'sub invoice', ref: s(iv.invNum) ? 'Invoice ' + s(iv.invNum) : s(iv.desc), status: 'entered', createdAt: at, createdBy: by }; q.unshift(pick); l.push(pick); }
  keep(q.map(function(c){
    if (l.indexOf(c) < 0) return c;
    if (c === pick) { used = Object.assign({}, c, { status: 'written', amount: x.amount, checkNo: s(x.checkNo) || s(c.checkNo), payDate: x.date || today(), writtenBy: by, writtenAt: at, updatedAt: at, billPay: x.rowId, writeId: x.writeId }, x.chk || {}); return used; }
    return Object.assign({}, c, { status: 'voided', voidNote: 'Not needed: the bill was paid ' + (isChk ? 'by another check' : 'by ' + x.method + (s(x.checkNo) ? ' ' + s(x.checkNo) : '')), updatedAt: at });
  }).slice(0, 500));
  if (used) try { localStorage.setItem(MINE, JSON.stringify([used].concat(mine()).slice(0, 60))); } catch (e) {}
  return used;
}
var BUSY = {};
/* patch PAYFULL: x.date (the day on the check), x.row (what else is kept with the payment), x.chk (… with the check), x.fresh (a bill made with its check: nobody has it yet) */
function begin(id, b){ var add = function(l){ l = Array.isArray(l) ? l : []; return l.some(function(p){ return p && s(p.id) === id; }) ? l : [b].concat(l); }; if (find(id)) return look(id); put(id, function(p){ return p; }); if (W._setInvoices) W._setInvoices(function(prev){ var next = add(prev); try { if (W.idbSet) W.idbSet('invs', next); } catch (e) {} return next; }); else if (W._crm) W._crm.invoices = add(W._crm.invoices);
  var t0 = Date.now(); return new Promise(function(go){ (function again(){ var iv = find(id); if (iv) return go({ iv: iv }); if (Date.now() - t0 > 6000) return go({ error: 'The bill could not be saved. Nothing was recorded. Try again.' }); (W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout).call(W, again, 60); })(); }); }
/* pay a bill: x = { shown (left as the list showed it), seen (the amount that was shown to be written), amount (less than what is left), checkNo, method, checkId, book, more (fields for the bill) } → { ok, amount, left } | { ok: false, error } */
function pay(id, x){
  id = s(id); x = x || {}; if (BUSY[id]) return Promise.resolve({ ok: false, error: 'This bill is being saved. Wait a moment.' }); BUSY[id] = true;
  return (x.fresh ? begin(id, x.fresh) : look(id, x.shown)).then(function(r){
    if (r.error) return { ok: false, error: r.error };
    var iv = r.iv, p = now(iv), a = x.amount == null ? p.left : r2(x.amount), at = new Date().toISOString(), by = s(x.by) || who(), m = s(x.method) || 'check';
    if (x.seen != null && Math.abs(a - r2(x.seen)) > 0.004) return { ok: false, error: 'This bill changed: ' + money(a) + ' is to be paid now. Nothing was recorded. Open the list again.' };
    if (!(a > 0) || a > p.left + 0.004) return { ok: false, error: money(a) + ' is more than the ' + money(p.left) + ' that is left on this bill. Nothing was recorded.' };
    if (!x.anyway && !cleared(iv)) return { ok: false, error: NOTYET + '. Nothing was recorded.' };
    var hd = W._gcSubPay && W._gcSubPay.hold ? W._gcSubPay.hold(iv, { method: m, anyway: !!x.anyway }) : null; if (hd) return { ok: false, error: hd.why + '. Nothing was recorded.', hold: hd };   /* patch PAYFULL: papers, a bank file that went out, a check that waits for its invoice */
    if (!core()) return { ok: false, error: 'The page is still loading. Nothing was recorded. Try again.' };
    var P = { rowId: rowId(iv), amount: a, date: s(x.date).slice(0, 10) || today(), row: x.row, checkNo: x.checkNo, method: m, by: by, at: at }, full = a >= p.left - 0.004, stamp = approved(iv) && !iv.approvedAt && iv.approved !== true ? { approved: true } : {};
    var more = Object.assign({}, stamp, full ? { checkNo: m === 'check' ? s(x.checkNo) : '', payRef: s(x.checkNo), paidVia: m, paidBy: by } : {}, x.more || {});
    put(id, function(b){ var f = close(b, P); return f.payments ? Object.assign({}, b, f, more, { updatedAt: at }) : b; });
    return landed(id, P.rowId, a).then(function(yes){
    if (!yes) return { ok: false, error: 'The payment could not be saved on the bill, so no check was recorded. Open the bill and look before you try again.' };
    /* a save that was already on its way with the bill as it was before may come in after this one: the payment stays (its row), its check number is put back */
    (W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout).call(W, function(){ var b = find(id), has = function(r){ return s(r && r.id) === P.rowId; }; if (b && (b.payments || []).some(has) && !(b.payments || []).filter(has)[0].editedAt && Object.keys(more).some(function(k){ return more[k] && !b[k]; })) put(id, function(z){ return Object.assign({}, z, more, { updatedAt: new Date().toISOString() }); }); }, 1500);
    var pd = find(id) || iv, cks = (pd.payments || []).filter(function(y){ return y && s(y.id) !== 'PRIOR-' + id; }).map(function(y){ return { no: s(y.checkNo) || s(y.ref), date: s(y.date).slice(0, 10), amount: r2(y.amount), account: s(y.account) }; }), sofar = { paidSoFar: r2(now(pd).paid), checks: cks };   /* patch PAYFULL: the bill's own line in the register names every check; still one line per bill */
    if (full) reg(Object.assign(regRow(Object.assign({}, iv, { paidDate: P.date }), true), sofar)); else reg(Object.assign(regRow(iv, false), sofar, { _sofar: 1 }));
    var c = settle(id, { rowId: P.rowId, amount: a, checkNo: x.checkNo, method: m, by: by, at: at, checkId: x.checkId, date: P.date, chk: x.chk, writeId: at + '-' + Math.random().toString(36).slice(2, 7) });
    /* the list of checks paid out: the same payment has the same id on every computer. The register has the bill itself, so it is not posted there again, and it is nobody's commission */
    if (x.book) try { var L = JSON.parse(localStorage.getItem('gc_employee_payments') || '[]'), bid = 'PAY-' + P.rowId; if (!L.some(function(y){ return y && y.id === bid; })) { L.unshift({ id: bid, emp: s(c && c.emp) || s(iv.sub || iv.supplier || iv.vendor), amount: a, kind: s(c && c.type) || 'sub invoice', jobId: s(iv.pid), note: s(c && c.ref) + ' (check written)', date: P.date, by: by, checkNo: s(x.checkNo), subInvId: id }); localStorage.setItem('gc_employee_payments', JSON.stringify(L.slice(0, 1000))); } } catch (e) {}
    return { ok: true, amount: a, left: r2(p.left - a), check: c && c.id, row: P.rowId };
    });
  }).then(function(r){ delete BUSY[id]; now.err = r.ok ? '' : r.error; fire(); return r; }, function(){ delete BUSY[id]; now.err = 'That did not work. Nothing was recorded.'; return { ok: false, error: now.err }; });
}
function fire(){ try { if (W.__GC_REFRESH_UI__) setTimeout(W.__GC_REFRESH_UI__, 60); if (W._gcRefreshCheckRun) setTimeout(W._gcRefreshCheckRun, 200); } catch (e) {} }
/* "Mark Written" on a drafted check of a bill */
function write(c, o){
  o = o || {}; var v = check(c);
  if (v.ask) { pick(c.id); return Promise.resolve({ ok: false, error: 'First say which bill this check is for.' }); }
  if (v.done || v.hold) { var t = v.line + '. Nothing was recorded.'; say(t); return Promise.resolve({ ok: false, error: t }); }
  return pay(billOf(c), { checkId: c.id, amount: o.whole ? null : v.amount, seen: o.seen, shown: o.shown, checkNo: s(o.checkNo) || s(c.checkNo), book: true }).then(function(r){ if (!r.ok) say(r.error); return r; });
}
/* a written check is voided: its payment comes off the bill again (only that payment; never a bill it was not written for). A drafted one only leaves the list */
function voided(c, why){
  var id = billOf(c), row = s(c && c.billPay), M = core(), iv = id && find(id); if (!iv || !row || !M || !/^(written|signed)$/.test(s(c.status))) return false;
  if (queue().some(function(k){ return k && k.id !== c.id && s(k.billPay) === row && /^(written|signed)$/.test(s(k.status)); })) return false;   /* another check stands for this payment */
  var at = new Date().toISOString(), sup = /^supplier$/i.test(s(iv.type)), was = now(iv).done;
  put(id, function(b){ var f = M.withoutPayment(b, row, s(why) || 'Check voided'); if (!f) return b; if (f.status === 'sent') f.status = sup ? 'open' : approved(b) || b.approved === true ? 'approved' : 'sent'; return Object.assign({}, b, f, { checkNo: '', payRef: '', paidVia: '', updatedAt: at }); });
  var rest = (find(id) || iv), pr = (rest.payments || []).filter(function(y){ return y && s(y.id) !== row; }), sf = { paidSoFar: r2(pr.reduce(function(t, y){ return t + r2(y.amount); }, 0)), checks: pr.map(function(y){ return { no: s(y.checkNo) || s(y.ref), date: s(y.date).slice(0, 10), amount: r2(y.amount), account: s(y.account) }; }) };   /* patch PAYFULL */
  reg(Object.assign(regRow(iv, false), sf, was ? { _reopen: 1 } : { _sofar: 1 }));   /* patch VOIDLINE: the bill's own line on the register says owed again */
  try { var L = JSON.parse(localStorage.getItem('gc_employee_payments') || '[]'), n = 0; L = L.map(function(y){ if (!y || y.id !== 'PAY-' + row || y.voided) return y; n++; return Object.assign({}, y, { voided: true, amountWas: y.amount, amount: 0, voidWhy: s(why), updatedAt: at }); }); if (n) localStorage.setItem('gc_employee_payments', JSON.stringify(L)); } catch (e) {}
  if (W._gcOwnCheck) W._gcOwnCheck.after(id, s(why)); fire(); return true;   /* patch PAYFULL */
}
/* two computers wrote a check for the same payment before they knew of each other: one payment on the bill, and a person says which check it was */
function twins(){
  var q = queue(), by = {}, add = [], day = Date.now() - 45 * 864e5, up = /^(written|signed)$/;
  mine().forEach(function(m){
    if (Date.parse(m.writtenAt) < day || !s(m.billPay)) return; var iv = find(billOf(m)), x = ((iv && iv.payments) || []).filter(function(p){ return p && s(p.id) === s(m.billPay); })[0]; if (!x || (x.editedAt && !x.checkAt)) return; if (x.checkAt) { if (s(x.checkAt) === s(m.writtenAt) && !q.concat(add).some(function(k){ return k && s(k.billPay) === s(m.billPay) && s(k.writtenAt) === s(m.writtenAt); })) add.push(Object.assign({}, m, { id: 'TWIN-' + m.writeId })); return; }   /* taken off again, or a person has answered (checkAt = the check that went out) */
    var has = function(at){ return q.concat(add).some(function(k){ return k && s(k.billPay) === s(m.billPay) && s(k.writtenAt) === s(at); }); };
    var other = q.some(function(k){ return k && s(k.billPay) === s(m.billPay) && s(k.writtenAt) !== s(m.writtenAt) && up.test(s(k.status)); }), far = s(x.at) && s(x.at) !== s(m.writtenAt); if (!other && !far) return;
    if (!has(m.writtenAt)) add.push(Object.assign({}, m, { id: 'TWIN-' + m.writeId }));
    if (far && !has(x.at)) add.push(Object.assign({}, m, { id: 'TWIN-' + s(x.at) + '-' + s(m.billPay), checkNo: s(x.checkNo), writtenBy: s(x.by), writtenAt: s(x.at), updatedAt: s(x.at), writeId: s(x.at) }));   /* the other computer's check, as its payment says it */
  });
  if (add.length) { q = add.concat(q); keep(q); }
  var over = 0; q = q.map(function(c){ if (!c || !s(c.billPay) || !up.test(s(c.status))) return c; var iv = find(billOf(c)), x = ((iv && iv.payments) || []).filter(function(p){ return p && s(p.id) === s(c.billPay); })[0]; if (!x || !x.checkAt || s(x.checkAt) === s(c.writtenAt)) return c; over++; return Object.assign({}, c, { status: 'voided', voidNote: 'Not written: check ' + (s(x.checkNo) || '(no number)') + ' paid this bill', updatedAt: s(x.editedAt) }); });
  if (over) keep(q);   /* the same answer for the copy of another computer */
  q.forEach(function(c){ if (!c || !s(c.billPay) || !up.test(s(c.status))) return; var l = by[c.billPay] = by[c.billPay] || []; if (!l.some(function(k){ return s(k.writtenAt) === s(c.writtenAt); })) l.push(c); });
  return Object.keys(by).filter(function(k){ return by[k].length > 1; }).map(function(k){ return { id: k, checks: by[k] }; });
}
var TWO = 'Two checks for one bill: which one was really written?';
/* what has to be asked, for the lists: drafted checks without their bill, drafted checks that are not to be written, two checks for one payment */
function asks(){
  var l = []; queue().forEach(function(c){ if (!c || c.status !== 'entered' || !forBill(c)) return; var v = check(c); if (v.ask || (v.hold && !v.own)) l.push({ id: c.id, who: s(c.emp), what: s(c.type || 'Check') + (s(c.ref) ? ' \u2014 ' + s(c.ref) : ''), jobId: s(c.jobId), amt: r2(c.amount), why: v.line, ask: !!v.ask }); });
  twins().forEach(function(t){ l.push({ id: t.id, who: s(t.checks[0].emp), what: t.checks.map(function(c){ return 'check ' + (s(c.checkNo) || '(no number)'); }).join(' and ') + ', ' + money(t.checks[0].amount), jobId: s(t.checks[0].jobId), amt: 0, why: TWO, ask: true, two: true }); });
  return l;
}
function e(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function askBtn(id){ return '<button type="button" data-bill-ask="' + e(id) + '" style="background:#0f766e;color:#fff;border:none;border-radius:6px;padding:6px 11px;font-weight:800;cursor:pointer;font-size:12px;font-family:inherit">Answer</button>'; }
function win(title, html, okText, onOk, extra){
  var D = document, old = D.getElementById('gc-bill-ask'); if (old) old.remove(); var ov = D.createElement('div'); ov.id = 'gc-bill-ask'; ov.style.cssText = 'position:fixed;inset:0;z-index:2147483600;background:rgba(17,24,39,.6);display:flex;align-items:center;justify-content:center;padding:14px;font-family:Inter,Arial,sans-serif';
  var bs = 'border-radius:8px;padding:11px 15px;font-weight:700;font-size:14px;cursor:pointer;font-family:inherit;';
  ov.innerHTML = '<div role="dialog" style="background:#fff;color:#1f2937;border-radius:12px;width:min(500px,100%);padding:18px;box-sizing:border-box"><div style="font-size:17px;font-weight:800;margin-bottom:6px">' + e(title) + '</div>' + html + '<div data-ask-msg style="color:#b91c1c;font-size:13px;font-weight:700;margin:8px 0;min-height:16px"></div><div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end">' + (extra || '') +
    '<button type="button" data-ask-x style="' + bs + 'border:1px solid #d1d5db;background:#fff;color:#374151">Close</button><button type="button" data-ask-ok style="' + bs + 'border:none;background:#0f766e;color:#fff">' + e(okText) + '</button></div></div>';
  D.body.appendChild(ov); ov.querySelector('[data-ask-x]').onclick = function(){ ov.remove(); }; ov.querySelector('[data-ask-ok]').onclick = function(){ var m = onOk(ov); if (m) ov.querySelector('[data-ask-msg]').textContent = m; else ov.remove(); }; return ov;
}
var SEL = 'width:100%;box-sizing:border-box;padding:11px;border:1px solid #cbd5e1;border-radius:8px;font-size:15px;background:#fff;color:#1f2937;margin-top:8px';
/* the question, answered by a person: which bill a drafted check is for, or which of two checks was written */
function pick(id, after){
  var done = function(){ fire(); if (after) after(); }, t = twins().filter(function(x){ return x.id === id || x.id.replace(/[^\w-]/g, '') === id; })[0], at = function(){ return new Date().toISOString(); };
  if (t) return win(TWO, '<div style="font-size:14px;line-height:1.5">' + e(t.checks[0].emp) + ', ' + money(t.checks[0].amount) + '. The bill is paid once. Pick the check that went out; the other one is voided here. If both went out, stop one at the bank first.</div><select style="' + SEL + '"><option value="">Pick the check</option>' +
    t.checks.map(function(c){ return '<option value="' + e(c.id) + '">' + e('Check ' + (s(c.checkNo) || '(no number)') + ', ' + dayText(c.writtenAt) + ', by ' + s(c.writtenBy)) + '</option>'; }).join('') + '</select>', 'Save', function(ov){
    var v = ov.querySelector('select').value, w = t.checks.filter(function(c){ return c.id === v; })[0], a = at(); if (!w) return 'Pick the check that went out.';
    keep(queue().map(function(c){ return c && c.id !== v && s(c.billPay) === t.id && /^(written|signed)$/.test(s(c.status)) ? Object.assign({}, c, { status: 'voided', voidNote: 'Not written: check ' + (s(w.checkNo) || '(no number)') + ' paid this bill (said by ' + who() + ')', updatedAt: a }) : c && c.id === v ? Object.assign({}, c, { updatedAt: a }) : c; }));
    put(billOf(w), function(b){ return Object.assign({}, b, { checkNo: s(w.checkNo), payRef: s(w.checkNo), payments: (b.payments || []).map(function(p){ return s(p.id) === t.id ? Object.assign({}, p, { checkNo: s(w.checkNo), ref: s(w.checkNo), checkAt: s(w.writtenAt), editedAt: a }) : p; }), updatedAt: a }); }); done(); return ''; });
  var c = queue().filter(function(x){ return x && x.id === id; })[0]; if (!c) return null;
  var L = ((W._crm && W._crm.invoices) || []).filter(function(iv){ return iv && /^(sub|supplier)$/i.test(s(iv.type)) && !dead(iv); }), nm = function(iv){ return s(iv.sub || iv.supplier || iv.vendor); }, same = function(iv){ return nm(iv).toLowerCase() === s(c.emp).toLowerCase(); };
  var opt = function(iv){ var p = now(iv); return '<option value="' + e(iv.id) + '">' + e([same(iv) ? '' : nm(iv), s(iv.invNum) ? 'Invoice ' + s(iv.invNum) : s(iv.desc) || 'Bill', s(iv.date), p.done ? said(iv) : money(p.left) + ' left' + (cleared(iv) ? '' : ', not approved yet')].filter(Boolean).join(' · ')) + '</option>'; }, grp = function(t, l){ return l.length ? '<optgroup label="' + e(t) + '">' + l.map(opt).join('') + '</optgroup>' : ''; };
  return win('Which bill is this check for?', '<div style="font-size:14px;line-height:1.5"><b>' + money(c.amount) + '</b> to ' + e(c.emp) + (s(c.ref) ? '<br>' + e(c.ref) : '') + '</div><select style="' + SEL + '"><option value="">Pick the bill</option>' + grp(s(c.emp) + ', not paid', L.filter(function(iv){ return same(iv) && !now(iv).done; })) + grp(s(c.emp) + ', paid', L.filter(function(iv){ return same(iv) && now(iv).done; })) + grp('Other bills, not paid', L.filter(function(iv){ return !same(iv) && !now(iv).done; })) + '<option value="-">It is not for a bill</option></select>', 'Save', function(ov){
    var v = ov.querySelector('select').value; if (!v) return 'Pick the bill.'; var a = at(); keep(queue().map(function(x){ return x && x.id === id ? Object.assign({}, x, v === '-' ? { noBill: true } : { subInvId: v }, { billSaidBy: who(), billSaidAt: a, updatedAt: a }) : x; })); done(); return ''; });
}
/* why is it voided? (an in-page question) */
function askVoid(id, after){ return win('Void this check?', '<div style="font-size:14px;line-height:1.5">If the check was written, its bill is open again.</div><input placeholder="Why (required)" style="' + SEL + '">', 'Void', function(ov){ var v = s(ov.querySelector('input').value); if (v.length < 3) return 'Say why.'; W._gcVoidCheck(id, v); if (after) after(); return ''; }); }
/* patch TAKEOFF: a payment recorded from the check run / Pay now on the wrong bill comes off again (asked: why). Its check, if it had one, is void */
function takeOff(id, after){
  var iv = find(id), l = (iv && iv.payments) || [], x = l[l.length - 1]; if (!x || s(x.source) !== 'check run') return null;
  var c = queue().filter(function(k){ return k && s(k.billPay) === s(x.id) && /^(written|signed)$/.test(s(k.status)); })[0], no = s(x.checkNo) || s(x.ref);
  return win('Take this payment off?', '<div style="font-size:14px;line-height:1.5"><b>' + money(x.amount) + '</b> to ' + e(iv.sub || iv.supplier || iv.vendor) + (no ? ', ' + (s(x.method) === 'check' ? 'check ' : 'ref ') + e(no) : '') + '<br>The bill is open again' + (c ? ' and the check is marked void' : '') + '. If the money already went out, stop it at the bank first.</div><input placeholder="Why (required)" style="' + SEL + '">', 'Take it off', function(ov){
    var v = s(ov.querySelector('input').value); if (v.length < 3) return 'Say why.';
    if (c) W._gcVoidCheck(c.id, v); else if (!voided({ id: '', status: 'written', subInvId: s(id), billPay: s(x.id) }, v)) return 'That did not work. Close this and open the bill again.';
    if (after) after(); return ''; });
}
if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('click', function(ev){ var b = ev.target && ev.target.closest && ev.target.closest('[data-bill-ask]'); if (!b) return; ev.preventDefault(); ev.stopPropagation(); var id = b.getAttribute('data-bill-ask'); pick(id, function(){ if (document.getElementById('_peOv') && W._gcOpenPayEveryone) W._gcOpenPayEveryone(); else { var x = b.closest('tr'); if (x) x.remove(); } }); }, true);
now.pay = pay; now.look = look; now.said = said; now.dead = dead; now.forBill = forBill; now.billOf = billOf; now.write = write; now.voided = voided; now.asks = asks; now.askBtn = askBtn; now.pick = pick; now.askVoid = askVoid; now.takeOff = takeOff; now.err = '';
now.paid = function(id){ var iv = find(id); return !!iv && (now(iv).done || dead(iv)); };
now.line = line; now.html = function(iv){ return html(line(iv)); }; now.box = html; now.find = find; now.approved = approved; now.cleared = cleared; now.close = close; now.stale = stale; now.say = say; now.check = check; now.draftAmount = draftAmount;
now.win = win; now.SEL = SEL; now.queue = queue; now.keep = keep; now.put = put; now.reg = reg; now.regRow = regRow; now.fire = fire;   /* patch PAYFULL */
now.RET = 'Only retainage is left. Use Pay now when it is released';
W._gcPartPaid = now;
})();
