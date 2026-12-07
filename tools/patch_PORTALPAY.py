#!/usr/bin/env python3
"""patch PORTALPAY (owner 12/7: "Customers pay and sign in the portal — card or bank payments, and change orders signed right in the
portal, so money and signatures come in faster and nobody chases paper").

The CRM side (inside patch AUTO5, which already pulls the portal's signatures every minute):
  1. A change order the customer DECLINED in the portal (with their short reason) → the change order's status is "declined" on the
     CRM (declinedBy / declinedAt / declinedReason), so it is no longer counted as open and never asked again. (A signed one was
     already marked approved → the job's contract + COs.)
  2. Online payments (netlify/functions/portal-pay.js, gc_kv "gc_portal_payments", marked "paid" ONLY by the payment company's
     signed webhook) are BOOKED: a payment row on the invoice's ledger (invoicePayments, id PMT-<payment id> — never twice), the
     invoice Paid (or Partly paid), the invoice remembers the payment (onlinePays, so the portal does not count it twice), the
     receipt PDF in the job's documents (📂 Invoices), a note on the job. Nothing is e-mailed or texted from here.
Idempotent: run it twice, the second run says "already patched"."""
import sys
P = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(P, encoding='utf-8').read()
MARK = '/* PORTALPAY */'
if MARK in src:
    print('already patched'); sys.exit(0)

def rep(old, new):
    global src
    assert src.count(old) == 1, (src.count(old), old[:90])
    src = src.replace(old, new)

# 1. a declined change order → status "declined" on the CRM
OLD1 = """function applyDeclined(r){
  var p = A.proj(r.pid); if (!p || (p.esignDeclined || {})[r.id]) return Promise.resolve(false);
  return A.saveProject(r.pid, function(q){"""
NEW1 = """function applyDeclined(r){
  var p = A.proj(r.pid); if (!p || (p.esignDeclined || {})[r.id]) return Promise.resolve(false);
  if (r.kind === 'change_order' && r.refId) { var dco = coList().filter(function(c){ return c && String(c.id) === String(r.refId); })[0];   /* PORTALPAY: the change order itself: declined, with the customer's reason */
    if (dco && coOpen(dco)) setCO(r.refId, function(c){ return Object.assign({}, c, { status: 'declined', customerDeclined: true, declinedBy: 'Customer (portal)', declinedAt: s(r.declined && r.declined.at) || nowIso(), declinedReason: s(r.declined && r.declined.reason).slice(0, 500), updatedAt: nowIso() }); }); }
  return A.saveProject(r.pid, function(q){"""
rep(OLD1, NEW1)

# 2. book the confirmed online payments, every pull
OLD2 = """    return apply().then(askCOs).then(function(){ strips(); return REQS; });"""
NEW2 = """    return apply().then(askCOs).then(function(){ return pullPays(!!manual); }).then(function(){ strips(); return REQS; });   """ + MARK
rep(OLD2, NEW2)

OLD3 = """var DONE_KEY = 'gc_auto5_applied';"""
NEW3 = """/* """ + """PORTALPAY: online payments from the customer portal — booked once the payment company confirmed them (signed webhook → "paid") */
var PAY_KEY = 'gc_portal_payments', PAY_DONE = 'gc_portalpay_booked', PAY_LABEL = { card: 'Card (online)', ach: 'Bank account / ACH (online)' }, payStats = { booked: 0, waiting: 0 };
function invsNow(){ var l = crm().invoices; if (!Array.isArray(l) || !l.length) l = crm().invs; return arr(l); }
function pullPays(manual){
  if (!signedIn()) return Promise.resolve(0);
  return Promise.resolve(I.kvRead(PAY_KEY, !!manual)).then(function(v){ return bookPays(arr(v)); }, function(){ return 0; }).catch(function(e){ stats.errors = s(e && e.message || e); return 0; });
}
function bookPays(list){
  var done = jget(PAY_DONE, {}); if (!done || typeof done !== 'object') done = {};
  var work = list.filter(function(e){ return e && e.status === 'paid' && e.id && e.invId && e.pid && !done[e.id]; });
  payStats.waiting = work.length;
  if (!work.length || typeof W._setInvoices !== 'function') return Promise.resolve(0);
  return Promise.resolve(W.idbGet ? W.idbGet('invoicePayments') : null).then(function(all){
    if (typeof all === 'string') { try { all = JSON.parse(all); } catch (x) { all = null; } }
    all = all && typeof all === 'object' && !Array.isArray(all) ? all : {};
    var booked = [], ledgerChanged = false;
    work.forEach(function(e){
      var inv = invsNow().filter(function(x){ return x && String(x.id) === String(e.invId); })[0];
      if (!inv || String(inv.pid || inv.projectId || '') !== String(e.pid)) return;   /* not on this computer yet (or not that job's): next pull */
      if (arr(inv.onlinePays).map(String).indexOf(String(e.id)) > -1) { done[e.id] = nowIso(); return; }   /* another computer booked it */
      var pmId = 'PMT-' + String(e.id), l = arr(all[e.invId]), day = s(e.paidAt).slice(0, 10) || today();
      if (!l.some(function(x){ return x && x.id === pmId; })) { l.push({ id: pmId, type: 'Payment', amount: Math.round(num(e.amount) * 100) / 100, date: day, method: PAY_LABEL[e.method] || 'Online', note: 'Paid in the customer portal' + (e.pi ? ' — processor ref ' + s(e.pi) : ''), portalPay: String(e.id), by: 'Customer portal', at: s(e.paidAt) || nowIso() }); all[e.invId] = l; ledgerChanged = true; }
      var paid = l.reduce(function(t, x){ return t + num(x && x.amount); }, 0), amt = num(inv.amt != null ? inv.amt : (inv.amount != null ? inv.amount : inv.total)), wasPaid = /^paid$/i.test(s(inv.status));
      W._setInvoices(function(L){ return (Array.isArray(L) ? L : []).map(function(x){
        if (!x || String(x.id) !== String(e.invId)) return x;
        var n = Object.assign({}, x); n.onlinePays = arr(x.onlinePays).map(String).concat([String(e.id)]);
        if (!wasPaid) { if (paid >= amt - 0.01) { n.status = 'paid'; n.paidDate = day; n.partialPaid = undefined; } else { n.status = 'partial'; n.partialPaid = Math.round(paid * 100) / 100; } }
        n.lastPaidDate = day; n.updatedAt = nowIso(); n.updatedBy = 'Customer portal (online payment)'; return n; }); });
      booked.push(e); done[e.id] = nowIso();
    });
    if (ledgerChanged) { try { W.__GC_MANUAL_SAVE__ = true; if (W.idbSet) W.idbSet('invoicePayments', all); if (W._supaUpsert) W._supaUpsert('invoicePayments', all); if (W._gcManualNow) W._gcManualNow('online payment'); } catch (x) {} ST(function(){ try { W.__GC_MANUAL_SAVE__ = false; } catch (x) {} }, 1500); }
    jset(PAY_DONE, done);
    return booked.reduce(function(pr, e){ return pr.then(function(){ return payDoc(e).then(function(){ return A.saveProject(e.pid, function(q){ A.jobNote(q, '💳 Paid online in the customer portal: ' + money(e.amount) + ' — invoice ' + (s(e.invNum) ? '#' + s(e.invNum) : s(e.invId)) + ' (' + (PAY_LABEL[e.method] || 'online') + ').'); }); }).then(function(){ payStats.booked++; }, function(){}); }); }, Promise.resolve()).then(function(){
      if (booked.length) { try { if (W._gcTabChangeSync) W._gcTabChangeSync('online payment'); } catch (x) {} A.emit('gc:portal-paid', { n: booked.length }); }
      return booked.length;
    });
  });
}
/* the receipt PDF (made and stored by the server) → the job's documents (📂 Invoices; the customer has it in their portal already) */
function payDoc(e){
  var rc = e.receipt || {}; if (!/^sb:crm-files\\/[0-9a-f]{64}\\.pdf$/.test(s(rc.ref))) return Promise.resolve(false);
  var id = 'ppdoc_' + s(e.id);
  return Promise.resolve(W.idbGet ? W.idbGet('projectDocs') : null).then(function(all){
    if (!Array.isArray(all)) all = docsNow().slice();
    if (all.concat(docsNow()).some(function(d){ return d && d.id === id; })) return false;
    var t = nowIso(), doc = { id: id, pid: String(e.pid), name: s(rc.name) || 'Payment receipt.pdf', cat: 'Invoices', type: 'application/pdf', ref: rc.ref, hash: s(rc.ref).slice(13, 77), uploaded: s(e.paidAt).slice(0, 10), uploadedAt: s(e.paidAt) || t,
      by: 'Customer portal (online payment)', portalShare: false, source: 'portal-payment', invoiceId: s(e.invId), portalPay: s(e.id), savedAt: t, updatedAt: t };
    var next = all.concat([doc]); DOCS_IDB = next;
    try { W.idbSet('projectDocs', next); } catch (x) {}
    try { if (W._setProjectDocs) W._setProjectDocs(function(prev){ return Array.isArray(prev) ? (prev.some(function(d){ return d && d.id === id; }) ? prev : prev.concat([doc])) : next; }); } catch (x) {}
    try { if (W._crm) W._crm.projectDocs = next; } catch (x) {}
    try { W.__GC_MANUAL_SAVE__ = true; if (W._supaUpsert) W._supaUpsert('projectDocs', next); } catch (x) {}
    ST(function(){ try { W.__GC_MANUAL_SAVE__ = false; } catch (x) {} }, 1500);
    return true;
  });
}
var DONE_KEY = 'gc_auto5_applied';"""
rep(OLD3, NEW3)

OLD4 = """  status: function(){ return Object.assign({ requests: REQS.length, lastPull: lastPull }, stats); } };"""
NEW4 = """  status: function(){ return Object.assign({ requests: REQS.length, lastPull: lastPull, pays: payStats }, stats); }, pullPays: pullPays };   """ + MARK
rep(OLD4, NEW4)

open(P, 'w', encoding='utf-8').write(src)
print('patched')
