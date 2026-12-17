#!/usr/bin/env python3
"""patch CLOSEOUT2 — owner decisions 12/17 (closeout, money matching, supplier drafts, MS tax, photo jobs).
  · MS contractors tax (ms_tax_add): loads /mstax-core.js (window.GCMsTax) and the auto-check asks it — 3.5 % is added only to a
    Mississippi estimate that does not have it yet (a tax line, a 3.5 % tax percent, or the builder's own MS switch); a Tennessee /
    Arkansas address is never Mississippi because a city shares a name.
  · cc_pct_sync is gone from the runtime: _gcAutoInvoiceFromProgress does nothing; the amount-only _gcAutoMarkPaid and its 2-minute
    page timer are gone (the server's payment matcher does it). The old code: tools/archive/cc_pct_sync_page.js.
  · expense_job_autofill: the page's JOBFILL no longer moves card charges (the server sweep does, once per charge); an approved
    set_expense_job never moves a charge someone already put on another job.
  · supplier orders: every PO the CRM makes is a DRAFT (no ✅ Approvals card, nothing e-mailed); 📨 Send on the draft (Proposals →
    Supplier orders) is the person's tap that puts the supplier e-mail on ✅ Approvals as before.
  · closeout autopilot: closeout() no longer completes or archives a job (the old code: tools/archive/closeout_autopilot_page.js); the
    11-month check-up To-Do stays.
  · approved server changes: apply_payment (paid, or the balance lowered for a part payment, with how it matched) and own_lead_decide
    (a new photo job's own-lead decision, through GCPmTrackCore).
  · loads /paymatch-ui.js — the "💵 Which invoice is this payment for?" sheet (#paymatch=<payment>).
Idempotent: marker __GC_PATCH_CLOSEOUT2__; prints "already patched" on rerun. Run tools/patch_AUTOREGSYNC.py too (the registry).
Usage: python3 tools/patch_CLOSEOUT2.py [index.html]"""
import os, sys, shutil
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..')
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
out_dir = os.path.dirname(os.path.abspath(path))
if os.path.abspath(out_dir) != os.path.abspath(ROOT):
    for f in ('mstax-core.js', 'paymatch-ui.js', 'pmcloseout.js'):
        shutil.copyfile(os.path.join(ROOT, f), os.path.join(out_dir, f))
    shutil.copyfile(os.path.join(ROOT, 'netlify', 'functions', '_lib', 'payreview.js'), os.path.join(out_dir, 'payreview-core.js'))
src = open(path, encoding='utf-8').read()
MARK = '__GC_PATCH_CLOSEOUT2__'
# 0 · the ⚡ panel's "waiting" list no longer names the removed cc_pct_sync (idempotent on its own: also runs on an already patched page)
FIX0_OLD = "cc_pct_sync: 'job % updates from CompanyCam', "
FIX0_PILE_OLD = "var pile = Object.keys(STATE).filter(function(k){ return !st.settings[k]; })"
FIX0_PILE_NEW = "var pile = Object.keys(STATE).filter(function(k){ return R.BY[k] && !st.settings[k]; })   /* patch CLOSEOUT2: only keys still on the list */"
fixed0 = False
if src.count(FIX0_OLD) == 1:
    src = src.replace(FIX0_OLD, ''); fixed0 = True
if src.count(FIX0_PILE_OLD) == 1 and FIX0_PILE_NEW not in src:
    src = src.replace(FIX0_PILE_OLD, FIX0_PILE_NEW); fixed0 = True
if MARK in src:
    if fixed0: open(path, 'w', encoding='utf-8').write(src); print('patched CLOSEOUT2 (panel list)')
    else: print('already patched')
    sys.exit(0)
def once(a, b):
    global src
    n = src.count(a)
    assert n == 1, 'anchor found %d times: %r' % (n, a[:100])
    src = src.replace(a, b)

# 1 · MS contractors tax: the rules from /mstax-core.js
once("""</script><script>
/* ===== MS Contractors Tax (3.5%) auto-check: flag + add for PM review on Mississippi jobs ===== */""",
"""</script><script src="mstax-core.js"></script><script>
/* ===== MS Contractors Tax (3.5%) auto-check: flag + add for PM review on Mississippi jobs ===== */""")
once("""  function estIsMS(e){
    if(!e) return false;
""", """  function estIsMS(e){
    if(!e) return false;
    /* __GC_PATCH_CLOSEOUT2__ (owner 12/17): the state field, then a written state / zip decide (a TN / AR address is never MS) */
    if(window.GCMsTax){ var _j=null; try{ _j = window._gcEstTpl && window._gcEstTpl.jobOfEst ? window._gcEstTpl.jobOfEst(e) : null; }catch(x){}
      var _r = window.GCMsTax.isMS(e, _j); if(_r !== null) return _r;
      try{ if(_j && window.GCLegal && window.GCLegal.stateOf(_j) === 'MS') return true; }catch(x){}
      return false; }
""")
once("""  function taxApplied(e){
    // Tax is applied when the estimate's job state is MS (the builder adds 3.5% then).
""", """  function taxApplied(e){
    if(window.GCMsTax) return !!window.GCMsTax.taxPresent(e);   /* patch CLOSEOUT2: a tax line, a 3.5 % tax percent or the MS switch — never twice */
    // Tax is applied when the estimate's job state is MS (the builder adds 3.5% then).
""")

# 2 · cc_pct_sync out of the runtime, the amount-only mark-paid and its page timer gone (archived in tools/archive/cc_pct_sync_page.js)
a = src.index('/* ===== GrayCo Accounting Automation — hands-off money flow ===== */')
end = "console.log('[GC] Accounting automation active (auto-invoice + auto-mark-paid).');\n})();"
b = src.index(end, a) + len(end)
assert src.count('/* ===== GrayCo Accounting Automation — hands-off money flow ===== */') == 1
src = src[:a] + """/* ===== GrayCo Accounting Automation — patch CLOSEOUT2 (owner 12/17) =====
   "CompanyCam % -> job %" (cc_pct_sync) is removed; payments are matched to invoices by the server (netlify/functions/_lib/paymatch.js,
   the 15-minute server sweep: a sure match is recorded by itself, anything else asks the office "Which invoice is this payment for?").
   The old page code (and its 2-minute timer): tools/archive/cc_pct_sync_page.js. */
(function(){
  window._gcAutoInvoiceFromProgress = function(){ return 0; };
  window._gcAutoMarkPaid = function(){ return 0; };
})();""" + src[b:]

# 3 · card charges: the server sweep puts them on the job (no page timer); an approved change never moves a charge placed by hand
once("""  var dueE = [];
  expenses().forEach(function(x){
    if (s(x.pid) || x.overhead || (FILLED['e' + x.id] || 0) >= 12) return;""",
"""  var dueE = [];   /* patch CLOSEOUT2 (owner 12/17): the server's sweep puts these on the job now (srvjobs expense_job_autofill) — not this timer */
  [].forEach(function(x){
    if (s(x.pid) || x.overhead || (FILLED['e' + x.id] || 0) >= 12) return;""")
once("""  if (a.op === 'set_expense_job') { var x = srvRec(c.expenses, d.expenseId); if (!x) return null; if (String(x.pid || '') === String(d.pid)) return { ok: true, note: 'already on the job' };""",
"""  if (a.op === 'set_expense_job') { var x = srvRec(c.expenses, d.expenseId); if (!x) return null; if (String(x.pid || '') === String(d.pid)) return { ok: true, note: 'already on the job' };
    if (d.onlyIfNoJob && (String(x.pid || '') || String(x.jobId || '') || x.overhead)) return { ok: true, note: 'left alone — someone already put it on a job' };   /* patch CLOSEOUT2 */""")

# 4 · approved server changes: a payment on its invoice, a photo job's own-lead decision
once("""  var iv = srvRec(c.invoices, d.invoiceId); if (!iv) return null;
  if (a.op === 'mark_paid') {""",
"""  if (a.op === 'own_lead_decide') return srvOwnLead(c, d, at);   /* patch CLOSEOUT2 */
  var iv = srvRec(c.invoices, d.invoiceId); if (!iv) return null;
  if (a.op === 'apply_payment') return srvPayment(iv, d, at, by);   /* patch CLOSEOUT2 */
  if (a.op === 'mark_paid') {""")
once("""/* patch ESTREVIEW: an approved "🗓 Draft schedule" card → the job type's template (the CRM's own picker first) on the job's schedule */
function srvSched(a, c, d){""",
"""/* patch CLOSEOUT2: a payment the server matched (or the office picked) → on its invoice: the payment listed once (by its id), amountPaid /
   openBalance, and paid in full when nothing is left (with how it matched). A part payment only lowers the balance. */
function srvPayment(iv, d, at, by){
  var pys = Array.isArray(iv.payments) ? iv.payments : [], pid = String(d.paymentId || '');
  if (!pid) return { ok: false, note: 'no payment id' };
  if (String(iv.paymentId || '') === pid || pys.some(function(y){ return y && String(y.id || y.paymentId || '') === pid; })) return { ok: true, note: 'already recorded' };
  var r2 = function(n){ return Math.round((+n || 0) * 100) / 100; }, tot = r2(iv.amt != null ? iv.amt : iv.amount);
  var before = +iv.amountPaid > 0 ? r2(iv.amountPaid) : r2(pys.reduce(function(t, y){ return t + (+(y && y.amount) || 0); }, 0));
  var amt = r2(d.amount), paid = r2(before + amt), bal = r2(Math.max(0, tot - paid)), how = String(d.how || 'matched');
  var f = { payments: pys.concat([{ id: pid, paymentId: pid, amount: amt, date: d.paidDate || at.slice(0, 10), how: how, by: by, at: at }]), amountPaid: paid, openBalance: bal, paidVia: how + ' — ' + by, updatedAt: at };
  if (bal <= 0.005) { f.status = 'paid'; f.paid = true; f.paidDate = d.paidDate || at.slice(0, 10); f._autoPaid = true; f.paymentId = pid; }
  return srvPatch(W._setInvoices, iv.id, f) ? { ok: true, note: bal <= 0.005 ? 'paid in full' : 'part payment — ' + bal + ' left' } : null;
}
/* patch CLOSEOUT2: a new photo job's own-lead decision (the ✅ Approvals card: an admin, or the office after 24 h) */
function srvOwnLead(c, d, at){
  var p = srvRec(c.projects, d.pid), PT = W.GCPmTrackCore; if (!p || !PT || typeof W._setProjects !== 'function') return null;
  var cl = p.ownLeadClaim; if (!cl || cl.state !== 'pending') return { ok: true, note: 'already decided' };
  var f = d.decision === 'confirm' ? PT.confirmFields(String(cl.pm || d.pm || p.pm || ''), String(d.by || 'an admin'), at, cl) : PT.rejectFields(String(d.by || 'an admin'), at, cl);
  return srvPatch(W._setProjects, p.id, Object.assign({}, f, { updatedAt: at })) ? { ok: true, note: d.decision === 'confirm' ? 'own lead confirmed' : 'a GrayCo lead' } : null;
}
/* patch ESTREVIEW: an approved "🗓 Draft schedule" card → the job type's template (the CRM's own picker first) on the job's schedule */
function srvSched(a, c, d){""")
once("""    var probe = a.op === 'sched_from_template' ? """, """    var probe = a.op === 'own_lead_decide' ? srvRec((W._crm || {}).projects, (a.data || {}).pid) : /* patch CLOSEOUT2 */ a.op === 'sched_from_template' ? """)

# 5 · supplier orders: drafts only; 📨 Send is the person's tap (then ✅ Approvals e-mails it, as before)
once("""      cost: r2(g.items.reduce(function(a, i){ return a + i.qty * i.cost; }, 0)), status: g.v.email ? 'waiting' : 'needs-supplier', createdAt: nowIso(), updatedAt: nowIso(), by: 'CRM (signed estimate)' };""",
"""      cost: r2(g.items.reduce(function(a, i){ return a + i.qty * i.cost; }, 0)), status: 'draft', needsSupplier: !g.v.email || undefined, createdAt: nowIso(), updatedAt: nowIso(), by: 'CRM (signed estimate)' };   /* patch CLOSEOUT2: a draft — nothing e-mailed until a person taps 📨 Send */""")
once("""  return savePos(list).then(function(){
    return Promise.all(list.filter(function(po){ return po.supplierEmail; }).map(function(po){ return queuePo(po, p); }));   /* patch PMFIELD2: one queuePo() */
  }).then(function(){""",
"""  return savePos(list).then(function(){
    return null;   /* patch CLOSEOUT2 (owner 12/17): drafts only — no ✅ Approvals card here; 📨 Send on the draft puts the e-mail there */
  }).then(function(){""")
once("""function officeTodo(key, label, noteTxt, pid){
  try {
    var ot = JSON.parse(localStorage.getItem('gc_office_tasks') || '[]');
    if (ot.some(function(t){ return t && t._estinKey === key && !t.done; })) return;""",
"""/* patch CLOSEOUT2: 📨 Send on a draft PO — the person's tap; the supplier e-mail then waits on ✅ Approvals exactly as before */
function sendDraftPo(id){
  var po = S.pos.filter(function(x){ return x && s(x.id) === s(id); })[0]; if (!po) return Promise.resolve({ ok: false, error: 'That order is gone.' });
  if (s(po.status) !== 'draft') return Promise.resolve({ ok: true, already: true });
  var p = proj(po.pid); if (!p) return Promise.resolve({ ok: false, error: 'No job.' });
  if (!po.supplierEmail) return Promise.resolve({ ok: false, error: 'Pick the supplier first — ' + s(po.supplier) + ' has no order e-mail (Vendors).' });
  var up = Object.assign({}, po, { status: 'waiting', sendTappedAt: nowIso(), updatedAt: nowIso() });
  return savePos([up]).then(function(){ return queuePo(up, p); }).then(function(){ return { ok: true }; });
}
function officeTodo(key, label, noteTxt, pid){
  try {
    var ot = JSON.parse(localStorage.getItem('gc_office_tasks') || '[]');
    if (ot.some(function(t){ return t && t._estinKey === key && !t.done; })) return;""")
once("""  if (k === 'pos' && e) return makePOs(e).then(function(r){ toast(r.ok ? r.count + ' supplier order draft(s) — the e-mails wait on ✅ Approvals' : r.error, !r.ok); TAB = 'pos'; open('pos'); });""",
"""  if (k === 'pos' && e) return makePOs(e).then(function(r){ toast(r.ok ? r.count + ' supplier order draft(s) — tap 📨 Send on each to e-mail the supplier' : r.error, !r.ok); TAB = 'pos'; open('pos'); });
  if (k === 'posend' && id) { t.disabled = true; return sendDraftPo(id).then(function(r){ toast(r.ok ? '📨 Sent to ✅ Approvals — the supplier e-mail goes out once approved' : r.error, !r.ok); paint(); }); }   /* patch CLOSEOUT2 */""")
once("""'Pick the supplier (Vendors e-mail)' : (W.GCPoPaper && W.GCPoPaper.status(po) !== 'draft') ? W.GCPoPaper.label(po) : 'Draft — e-mail waits on ✅ Approvals') + '</span><button class="gces-b" data-popaper="open" data-id="' + esc(po.id) + '">📄 PO paper</button></div>'; }).join('')""",
"""'Pick the supplier (Vendors e-mail)' : (W.GCPoPaper && W.GCPoPaper.status(po) !== 'draft') ? W.GCPoPaper.label(po) : s(po.status) === 'waiting' ? 'Waiting on ✅ Approvals' : 'Draft — not sent') + '</span><button class="gces-b" data-popaper="open" data-id="' + esc(po.id) + '">📄 PO paper</button>' + (s(po.status) === 'draft' ? '<button class="gces-b" data-es="posend" data-id="' + esc(po.id) + '">📨 Send</button>' : '') + '</div>'; }).join('')   /* patch CLOSEOUT2 */""")
once("""    if (poOn) w.po.forEach(function(e){ jobs.push(function(){ return makePOs(e); }); });""",
"""    if (poOn) w.po.forEach(function(e){ jobs.push(function(){ return makePOs(e, { auto: true }); }); });   /* patch CLOSEOUT2: drafts */""")

# 6 · the closeout autopilot never completes or archives a job (tools/archive/closeout_autopilot_page.js)
a = src.index('function closeout(pid, paid){')
b = src.index('function checkupTick(){', a)
assert src.count('function closeout(pid, paid){') == 1
src = src[:a] + """function closeout(pid, paid){
  /* patch CLOSEOUT2 (owner 12/17): nothing completes or archives a job by itself. The server sends the job's PM the closeout checklist
     notice (srvjobs closeout_autopilot); the PM (or an admin / the office) taps ✅ Close out job once it is fully paid (pmcloseout.js),
     which also sets the 11-month check-up date below. The old code: tools/archive/closeout_autopilot_page.js. */
  return Promise.resolve(null);
}
""" + src[b:]

# 7 · the payment question's sheet
once('<script src="pmcloseout.js" id="gc-patch-pmcloseout"></script>',
     '<script src="pmcloseout.js" id="gc-patch-pmcloseout"></script>\n<script src="paymatch-ui.js" id="gc-patch-closeout2"></script>   <!-- __GC_PATCH_CLOSEOUT2__ (owner 12/17): "💵 Which invoice is this payment for?" sheet -->')

open(path, 'w', encoding='utf-8').write(src)
print('patched CLOSEOUT2')
