#!/usr/bin/env python3
"""patch PAYLOST (owner 12/25): 🧮 Data check lists each bill or invoice whose own payment history holds a payment that is no longer on it (an older copy had taken it off,
see patch PAYKEEP). Admin and office only: "Put it back" (one at a time, through Payment details, so the books, the cost line and the history follow and an already paid bill is
refused) or "It was taken off on purpose". Both are written in the bill's history. Nothing happens by itself. Idempotent (onesource-core.js, onesource.js, tools/paydetail_tail.js, page)."""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def go(name, pairs):
    P = os.path.join(R, name); t = open(P, encoding='utf-8', newline='').read()
    if 'patch PAYLOST' in t: print(name + ': already patched'); return
    for a, b in pairs:
        if t.count(a) != 1: print('patch_PAYLOST: %s has a place %d times: %s' % (name, t.count(a), a[:90])); sys.exit(1)
        t = t.replace(a, b)
    open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print(name + ': patched PAYLOST')

go('onesource-core.js', [("function joinHist(win, other){\n", """/* patch PAYLOST: the payment the bill's own history ends with, when it is not on the bill any more (null = nothing is missing). An undone one, or one a person took off later, is no loss. */
function lostPay(r){
  if (!r || isDeadInv(r)) return null; var L = payEntries(r).filter(function(h){ return !h.undone; }).sort(function(a, b){ return s(a.at) < s(b.at) ? -1 : 1; }), h = L[L.length - 1]; if (!h || h.kind === 'undo' || !h.prev) return null;
  if (arr(r.voidedPayments).some(function(x){ return s(x.voidedAt) > s(h.at); })) return null;
  var P = h.prev, i = P.payInfo && typeof P.payInfo === 'object' && !P.payInfo.none ? P.payInfo : {}, rows = payRows(P), last = rows[rows.length - 1] || null, to = {}, was = {}; arr(h.changes).forEach(function(c){ to[c.f] = s(c.to); was[c.f] = s(c.from); });
  var num = function(v){ return money(String(v == null ? '' : v).replace(/[$,\\s]/g, '')); }, before = invGot(Object.assign({}, r, { paid: false, amountPaid: null, partialPaid: null, openBalance: null }, P, { payments: arr(P.payments), voidedPayments: [] })), pick = function(f, v){ return f in to ? to[f] : s(v); };
  var had = last ? money(payAmt(last)) : before, amt = 'Amount paid' in to ? num(to['Amount paid']) : had, all = h.kind === 'record' ? money(before + amt) : money(before - had + amt), now = invGot(r);
  /* "half lost": the totals still say paid, only the status was opened again (two copies mixed) */
  var half = now > all - 0.005; if (!(amt > 0) || (half && (invPaid(r) || all < invAmount(r) - 0.005 || payRows(r).length))) return null;
  return { id: s(h.id), at: s(h.at), by: s(h.by), amount: half ? amt : Math.min(amt, money(all - now)), half: half, before: half ? money(all - amt) : now, open: half ? amt : invBalance(r), date: ymd(pick('Paid date', last ? last.date : P.paidDate)), method: pick('Method', last ? last.method : i.method || P.payMethod), ref: pick('Check # / ref', last ? last.checkNo || last.ref : i.ref || P.checkNo), paidFrom: pick('Paid from', last ? last.paidFrom : i.paidFrom), note: pick('Note', last ? last.payNote || last.note : i.note) };
}
function joinHist(win, other){
"""), ("  payKnown: payKnown, payFields: PAYF,", "  lostPay: lostPay,   /* patch PAYLOST */\n  payKnown: payKnown, payFields: PAYF,")])

go('onesource.js', [("    if (a.act === 'cardBack') return confirmBox(", """    if (a.act === 'payBack') return confirmBox('Put this payment back?', 'It is written on ' + a.no + ' again as it was: ' + a.say + '. Look at the bank or the check first if you are not sure. No money moves and no message is sent.', function(){ payBack(a.id, a.h); });   /* patch PAYLOST */
    if (a.act === 'payOffOk') return confirmBox('Was it taken off on purpose?', 'Then ' + a.no + ' stays as it is now and leaves this list. Your name is written in its history.', function(){ payOffOk(a.id, a.h); });
    if (a.act === 'payOpen') { if (!W._gcPayDetail) return toast('Reload the page and try again.'); return W._gcPayDetail.open(a.id); }
    if (a.act === 'cardBack') return confirmBox("""),
("function applyLedger(id){", """/* patch PAYLOST: bills and invoices whose own history holds a payment that is not on them any more. Admin and office only; a person decides each one. */
function lostList(){
  var P = W._gcPayDetail; if (!isAdminish() || outsider() || !P || !P.back || !P.canUse() || !C.inv.lostPay) return [];
  return arr(crm().invoices).map(function(r){
    var h = C.inv.lostPay(r); if (!h) return null; var cust = C.inv.isCustomer(r), p = projOf({ id: r.pid }) || {}, who = s(cust ? r.client : r.sub || r.vendor), no = s(r.invNum || r.num || r.number || r.qbNum), kind = cust ? 'invoice' : low(r.type) === 'supplier' || r.isSupplier ? 'supplier bill' : 'sub bill';
    var say = C._u.usd(h.amount) + (h.date ? ', ' + usDay(h.date) : '') + (h.method ? ', ' + h.method : '') + (h.ref ? ' ' + h.ref : ''), name = (cust ? 'invoice ' : 'bill ') + (no || 'without a number') + (who ? ' (' + who + ')' : '');
    return { id: 'pay_lost:' + s(r.id) + ':' + h.id, key: 'pay_lost:' + s(r.id), sev: 'high', area: cust ? 'ar' : 'ap', code: 'pay_lost', what: name.charAt(0).toUpperCase() + name.slice(1) + ' says ' + C._u.usd(h.open) + ' is open, but its own history has a payment that is not on it any more.',
      list: ['The payment: ' + say, 'Recorded by ' + (h.by || 'somebody') + (h.at ? ' on ' + usDay(new Date(h.at).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' })) : '')], where: { kind: kind, name: s(p.name), po: s(p.autoPO || p.po), pid: s(r.pid) },
      fix: { label: 'Put it back', act: 'payBack', id: s(r.id), h: h.id, no: name, say: say }, more: [{ label: 'It was taken off on purpose', act: 'payOffOk', id: s(r.id), h: h.id, no: name }, { label: 'Payment details', act: 'payOpen', id: s(r.id) }] };
  }).filter(Boolean);
}
function payBack(id, h){ W._gcPayDetail.back(id, h).then(function(r){ toast(r.ok ? 'The payment is back on the bill.' : 'Not put back. ' + r.error); if (r.ok) S.acted.push({ op: 'payBack', id: id }); CACHE = {}; later(repaint, 300); }); }
function payOffOk(id, h){ W._gcPayDetail.back(id, h, true).then(function(r){ toast(r.ok ? 'Noted. It stays off.' : 'Not saved. ' + r.error); if (r.ok) S.acted.push({ op: 'payOffOk', id: id }); CACHE = {}; later(repaint, 300); }); }
function applyLedger(id){"""),
("  noProof().forEach(function(f){ if (!have[f.id])", """  lostList().forEach(function(f){ if (!have[f.id]) { have[f.id] = 1; r.flags.unshift(f); r.counts[f.sev] = (r.counts[f.sev] || 0) + 1; r.counts.total++; } });   /* patch PAYLOST */
  noProof().forEach(function(f){ if (!have[f.id])""")])

DET = [("/* a note in the history when the PDF is attached / replaced", """/* patch PAYLOST: 🧮 Data check: a payment the history holds but the bill lost. off = a person says it was taken off on purpose (only written down); else it is recorded again as it was, like a person typing it */
function back(id, hid, off){
  if (!canUse()) return Promise.resolve({ ok: false, error: 'Only admins and the office can change payment details.' });
  var M = W.GCOneSrc && W.GCOneSrc.inv, r = findInv(id), h = r && M && M.lostPay ? M.lostPay(r) : null; if (!h || (hid && h.id !== hid)) return Promise.resolve({ ok: false, error: 'Somebody changed this bill in the meantime. Look at it again.' });
  if (!off) return save(id, { add: true, amount: h.amount, date: h.date, method: h.method, ref: h.ref, paidFrom: h.paidFrom, note: h.note, back: h.id, was: h.before, asked: h.half });
  var at = nowIso(), by = myName();
  setInv(function(L){ return L.map(function(x){ if (!x || String(x.id) !== String(r.id)) return x;
    return Object.assign({}, x, { updatedAt: at, payHistory: arr(x.payHistory).map(function(e){ return e.id === h.id ? Object.assign({}, e, { undone: true, undoneBy: by, undoneAt: at }) : e; }).concat([{ id: uid('PH'), at: at, by: by, kind: 'undo', undid: h.id, changes: [{ f: 'Data check', from: money(h.amount) + ' was not on the bill any more', to: 'taken off on purpose' }] }]).slice(-30) }); }); });
  return Promise.resolve({ ok: true });
}
/* a note in the history when the PDF is attached / replaced"""),
("  f = f || {};\n  if (isBill(r) && !isPaid(r) && !f.asked", "  f = f || {}; if (f.back && !arr(r.payments).length) r = Object.assign({}, r, { paid: false, amountPaid: f.was, partialPaid: f.was, openBalance: null, checkNo: '' });   /* patch PAYLOST: what the lost payment left behind does not count twice */\n  if (isBill(r) && !isPaid(r) && !f.asked"),
("    var entry = { id: uid('PH'), at: at, by: by, kind: add ? 'record' : 'edit', changes: changes,", "    if (f.back) changes = changes.concat([{ f: 'Data check', from: 'lost', to: 'put back' }]);   /* patch PAYLOST */\n    var entry = { id: uid('PH'), at: at, by: by, kind: add ? 'record' : 'edit', changes: changes,"),
("save: save, undo: undo, canUse: canUse, paint: paint };", "save: save, undo: undo, back: back, canUse: canUse, paint: paint };")]
DET += [
 ("  else if (!add) { if (!full) y.payments = [Object.assign({ id: uid('PD_'), source: 'paydetail' }, row)]; }",
  "  else if (!add) { if (!full) y.payments = [Object.assign({ id: f.back ? 'PD_' + f.back : uid('PD_'), source: 'paydetail' }, row)]; }"),
 ("    pays.push(Object.assign({ id: uid('PD_'), source: 'paydetail' }, row)); y.payments = pays;",
  "    pays.push(Object.assign({ id: f.back ? 'PD_' + f.back : uid('PD_'), source: 'paydetail' }, row)); y.payments = pays;   /* patch PAYLOST: put back by two people at once = the same row, counted once */")]
REC = [('      if(iv && iv.id!=null && window._gcInvIsPaid && window._gcInvIsPaid(iv)) paid[iv.id]=iv.paidDate||today();',
  "      if(iv && iv.id!=null && window._gcInvIsPaid && window._gcInvIsPaid(iv) && !(window.GCOneSrc && window.GCOneSrc.inv && window.GCOneSrc.inv.lostPay && window.GCOneSrc.inv.lostPay(iv))/* patch PAYLOST: a person decides in Data check, never today's date */) paid[iv.id]=iv.paidDate||today();")]
go('tools/paydetail_tail.js', DET); go('index.html', DET + REC)

# 12/26: on a slow computer the sweep ran before /onesource-core.js was there, so the check above was skipped and a bill with a lost payment was marked paid with today's date.
# The sweep now waits for the rule (at most a minute); without it, a bill that has a payment history is left alone.
def slow():
    p = os.path.join(R, 'index.html'); s = open(p, encoding='utf-8', newline='').read()
    if 'patch PAYLOST2' in s: print('PAYLOST2: already patched'); return
    a = "window._gcReconcilePaid = async function(){\n  var a=null, b=null;\n"
    b = "window.GCOneSrc.inv.lostPay && window.GCOneSrc.inv.lostPay(iv))/* patch PAYLOST:"
    assert s.count(a) == 1 and s.count(b) == 1, (s.count(a), s.count(b))
    s = s.replace(a, "window._gcReconcilePaid = async function(){\n  var a=null, b=null, _rule=function(){ return !!(window.GCOneSrc && window.GCOneSrc.inv && window.GCOneSrc.inv.lostPay); };\n  for(var _w=0; _w<120 && !_rule(); _w++) await new Promise(function(r){ setTimeout(r,500); });   /* patch PAYLOST2: a slow computer runs this before the money rule is loaded */\n")
    s = s.replace(b, "window.GCOneSrc.inv.lostPay && window.GCOneSrc.inv.lostPay(iv)) && (_rule() || !(iv.payHistory && iv.payHistory.length))/* patch PAYLOST:")
    open(p, 'w', encoding='utf-8', newline='').write(s); print('PAYLOST2: patched')
slow()
