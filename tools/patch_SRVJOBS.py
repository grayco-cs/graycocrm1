#!/usr/bin/env python3
"""Idempotent patch SRVJOBS: the CRM page stands down for automations the server now runs (srvjobs-scheduled.js).
The automations GET carries srv = { key: last server run }; while that is fresh (< 2 h) the page's own copy of
appt_confirmations / supplier_po_drafts / proposal_maker (own-PDF estimates only) does nothing. No new timers."""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '/* __GC_PATCH_SRVJOBS__ */'
MARK2 = '/* __GC_PATCH_SRVJOBS2__ */'
MARK3 = '/* __GC_PATCH_SRVJOBS3__ */'
if MARK in src and MARK2 in src and MARK3 in src:
    print('already patched'); sys.exit(0)

EDITS = [
    ("S.serverHeld = o.held || {};",
     "S.serverHeld = o.held || {}; S.srv = (o.srv && typeof o.srv === 'object') ? o.srv : {};   " + MARK),
    ("function gate(key, count){\n  if (on(key)) { ran(key); return true; }",
     "/* patch SRVJOBS: the server runs these now (netlify/functions/_lib/srvjobs.js) — while its last run is fresh (< 2 h) the page stands down\n"
     "   (no 'held', no 'ran': the switch is ON, the server does the work). A stale server run → the page takes over again by itself. */\n"
     "var SRV_DEFER = { appt_confirmations: 1, supplier_po_drafts: 1, proposal_maker: 1 }, SRV_FRESH = 2 * 3600e3;\n"
     "function srvOwns(key){ if (!SRV_DEFER[key]) return false; var t = Date.parse(String(((S.srv || {})[key]) || '')); return isFinite(t) && Date.now() - t < SRV_FRESH && Date.now() - t > -10 * 60e3; }\n"
     "function gate(key, count){\n  if (on(key)) { if (key !== 'proposal_maker' && srvOwns(key)) return false; ran(key); return true; }"),
    ("W._gcAutoGate = gate;",
     "W._gcAutoGate = gate;\nW._gcSrvOwns = srvOwns;   /* patch SRVJOBS */"),
    ("var pmOn = !!(W._gcAutoOn && W._gcAutoOn('proposal_maker')), poOn = !!(W._gcAutoOn && W._gcAutoOn('supplier_po_drafts'));",
     "var pmOn = !!(W._gcAutoOn && W._gcAutoOn('proposal_maker')), poOn = !!(W._gcAutoOn && W._gcAutoOn('supplier_po_drafts'));\n"
     "  /* patch SRVJOBS: the server drafts the supplier POs, and the proposals of estimates whose customer copy is their own PDF */\n"
     "  var srvPo = !!(W._gcSrvOwns && W._gcSrvOwns('supplier_po_drafts')), srvPm = !!(W._gcSrvOwns && W._gcSrvOwns('proposal_maker'));\n"
     "  var srvProp = function(e){ return srvPm && e.estinNow !== true && e.customerSees !== 'template' && /^sb:crm-files\\/[0-9a-f]{64}\\.pdf$/.test(s(e.sourceRef)); };\n"
     "  if (srvPo) poOn = false;"),
    ("      if (eligible(e) === 'ok') pm.push(e);",
     "      if (eligible(e) === 'ok' && !srvProp(e)) pm.push(e);   /* patch SRVJOBS */"),
    ("    if (!poOn && w.po.length && W._gcAutoGate) W._gcAutoGate('supplier_po_drafts'",
     "    if (!poOn && !srvPo && w.po.length && W._gcAutoGate) W._gcAutoGate('supplier_po_drafts'"),
]
def run(edits):
    global src
    for old, new in edits:
        assert src.count(old) == 1, ('anchor count != 1', old[:60], src.count(old))
    for old, new in edits:
        src = src.replace(old, new, 1)
if MARK not in src:
    run(EDITS)

# ── round 2: record changes become server DRAFT cards; approved ones are applied here through the page's own setters ──
APPLIER = r'''
/* patch SRVJOBS round 2: an APPROVED record change (draw invoice draft, mark paid, job link, archive) comes with the automations
   answer (o.apply); this computer claims it (one computer at a time), applies it with the CRM's own setters (merged by id,
   updatedAt stamped) and says done. Nothing is applied before the record is on this computer (it waits for the next answer). */
var APPLYING = {};
function srvRec(list, id){ return (Array.isArray(list) ? list : []).filter(function(x){ return x && String(x.id) === String(id); })[0] || null; }
function srvPatch(setter, id, f){ if (typeof setter !== 'function') return false; setter(function(l){ return (Array.isArray(l) ? l : []).map(function(x){ return x && String(x.id) === String(id) ? Object.assign({}, x, f) : x; }); }); return true; }
function srvApplyOne(a){
  var c = W._crm || {}, d = a.data || {}, at = new Date().toISOString(), by = 'Approved card' + (a.approvedBy ? ' (' + a.approvedBy + ')' : '');
  if (a.op === 'create_invoice') {
    var inv = d.invoice; if (!inv || !inv.id || typeof W._setInvoices !== 'function') return null;
    if (srvRec(c.invoices, inv.id)) return { ok: true, note: 'already there' };
    inv = Object.assign({}, inv, { updatedAt: at, approvedVia: by });
    W._setInvoices(function(l){ l = Array.isArray(l) ? l : []; return l.some(function(r){ return r && r.id === inv.id; }) ? l : l.concat([inv]); });
    T(function(){ try { if (W._gcQueueInvoiceApproval) W._gcQueueInvoiceApproval(inv); } catch (e) {} }, 400);   /* the customer send still waits for its own approval */
    return { ok: true, note: 'draft invoice made' };
  }
  if (a.op === 'set_expense_job') { var x = srvRec(c.expenses, d.expenseId); if (!x) return null; if (String(x.pid || '') === String(d.pid)) return { ok: true, note: 'already on the job' };
    return srvPatch(W._setExpenses, d.expenseId, { pid: d.pid, jobLinkedAt: at, jobLinkedBy: by, jobLinkedHow: String(d.how || 'approved card'), updatedAt: at }) ? { ok: true } : null; }
  var iv = srvRec(c.invoices, d.invoiceId); if (!iv) return null;
  if (a.op === 'mark_paid') { if (/paid/i.test(String(iv.status || ''))) return { ok: true, note: 'already paid' };
    return srvPatch(W._setInvoices, iv.id, { status: 'paid', paidDate: d.paidDate || at.slice(0, 10), _autoPaid: true, paidVia: 'payment of the same amount — ' + by, paymentId: d.paymentId || '', updatedAt: at }) ? { ok: true } : null; }
  if (a.op === 'set_invoice_job') { if (String(iv.pid || '') === String(d.pid)) return { ok: true, note: 'already on the job' };
    return srvPatch(W._setInvoices, iv.id, { pid: d.pid, updatedAt: at }) ? { ok: true } : null; }
  if (a.op === 'archive_invoice') { if (iv.archived) return { ok: true, note: 'already archived' };   /* archive, never delete */
    return srvPatch(W._setInvoices, iv.id, { archived: true, archivedAt: at, archivedBy: by, archivedWhy: String(d.why || ''), statusBeforeArchive: iv.status || '', status: 'void', updatedAt: at }) ? { ok: true } : null; }
  return null;
}
function srvApply(list){
  if (!signedIn() || !Array.isArray(list) || !list.length || !W._crm) return;
  list.slice(0, 10).forEach(function(a){
    if (!a || !a.id || APPLYING[a.id]) return;
    var probe = a.op === 'create_invoice' ? (a.data && a.data.invoice) : (a.op === 'set_expense_job' ? srvRec((W._crm || {}).expenses, (a.data || {}).expenseId) : srvRec((W._crm || {}).invoices, (a.data || {}).invoiceId));
    if (!probe || (a.op === 'create_invoice' && typeof W._setInvoices !== 'function')) return;   /* not on this computer yet */
    APPLYING[a.id] = 1;
    call('POST', { op: 'apply_claim', id: a.id }).then(function(r){
      if (!r || !r.ok) { delete APPLYING[a.id]; return; }
      var res = null; try { res = srvApplyOne(r.item || a); } catch (e) { res = { ok: false, note: String(e && e.message || e) }; }
      if (!res) res = { ok: false, note: 'the record is not on this computer' };
      return call('POST', { op: 'apply_done', id: a.id, result: res }).then(function(){ delete APPLYING[a.id]; try { console.log('[GC] ✅ approved change ' + a.op + ': ' + (res.note || (res.ok ? 'done' : 'failed'))); } catch (e) {} });
    }, function(){ delete APPLYING[a.id]; });
  });
}
'''
EDITS2 = [
    ("var SRV_DEFER = { appt_confirmations: 1, supplier_po_drafts: 1, proposal_maker: 1 }, SRV_FRESH = 2 * 3600e3;",
     "var SRV_DEFER = { appt_confirmations: 1, supplier_po_drafts: 1, proposal_maker: 1, progress_autodraw: 1, auto_mark_paid: 1, expense_job_autofill: 1, legacy_po_route: 1, dup_invoice_delete: 1 }, SRV_FRESH = 2 * 3600e3;   " + MARK2 + APPLIER),
    ("S.srv = (o.srv && typeof o.srv === 'object') ? o.srv : {};",
     "S.srv = (o.srv && typeof o.srv === 'object') ? o.srv : {}; try { if (Array.isArray(o.apply) && o.apply.length) T(function(){ srvApply(o.apply); }, 0); } catch (e) {}"),
    ("W._gcSrvOwns = srvOwns;   /* patch SRVJOBS */", "W._gcSrvOwns = srvOwns;   /* patch SRVJOBS */\nW._gcSrvApply = srvApply;"),
    # the page's own PO drafts: a blank quantity stays blank ("enter qty"), never a made-up 1
    ("l.push({ desc: m.name || m.desc, qty: num(m.qty) || 1, cost: num(m.uc != null ? m.uc : m.cost), unit: m.unit, cat: m.cat, type: 'material', supplier: m.supplier || m.vendor || '' });",
     "l.push({ desc: m.name || m.desc, qty: num(m.qty) || 1, _rawQty: m.qty, cost: num(m.uc != null ? m.uc : m.cost), unit: m.unit, cat: m.cat, type: 'material', supplier: m.supplier || m.vendor || '' });   /* SRVJOBS: _rawQty — the PO keeps a blank blank */"),
    ("qty: num(l.qty) || 1, unit: s(l.unit), cat: s(l.cat), cost: num(l.cost) }",
     "qty: (num(l._rawQty !== undefined ? l._rawQty : l.qty) > 0 ? num(l._rawQty !== undefined ? l._rawQty : l.qty) : null), unit: s(l.unit), cat: s(l.cat), cost: num(l.cost) }"),
    ("'<tr><td style=\"padding:4px 8px\">' + esc(i.desc) + '</td><td style=\"padding:4px 8px;text-align:right\">' + esc(String(i.qty)) + '</td>",
     "'<tr><td style=\"padding:4px 8px\">' + esc(i.desc) + '</td><td style=\"padding:4px 8px;text-align:right\">' + (i.qty == null ? '<b style=\"color:#b45309\">enter qty</b>' : esc(String(i.qty))) + '</td>"),
    # invoice_autopost: never part of "turn on everything" (a customer send without a person's approval)
    ("  ['invoice_autopost', 'rec', 'C', 0, 0, 'page', 'Invoice 1-day auto-post', 'A client draft waiting 24 h is approved by itself → sent (shows in the portal).'],",
     "  ['invoice_autopost', 'rec', 'C', 0, 0, 'page', 'Invoice 1-day auto-post', 'A client draft waiting 24 h is approved by itself → sent (shows in the portal). Owner decision 12/13: stays OFF — it sends to a customer without a person approving it. Never part of “turn on everything”.', 0, 1],"),
]
if MARK2 not in src:
    run(EDITS2)

# ── round 3: expense 5-day rules (expense_autopost) as server cards; approved ones applied here ──
EDITS3 = [
    ("legacy_po_route: 1, dup_invoice_delete: 1 }, SRV_FRESH = 2 * 3600e3;",
     "legacy_po_route: 1, dup_invoice_delete: 1, expense_autopost: 1 }, SRV_FRESH = 2 * 3600e3;   " + MARK3),
    ("  var iv = srvRec(c.invoices, d.invoiceId); if (!iv) return null;\n",
     "  if (a.op === 'post_expense' || a.op === 'escalate_expense') return srvExpense(a, c, d, at, by);   /* round 3 */\n  var iv = srvRec(c.invoices, d.invoiceId); if (!iv) return null;\n"),
    ("function srvApply(list){",
     "/* round 3: the expense approvals list (gc_expense_approvals, kept on each computer and in the cloud) */\n"
     "function srvExpense(a, c, d, at, by){\n"
     "  var x = srvRec(c.expenses, d.expenseId); if (!x) return null;\n"
     "  var q = []; try { q = JSON.parse(localStorage.getItem('gc_expense_approvals') || '[]') || []; } catch (e) { q = []; }\n"
     "  q = q.map(function(e){ if (!e || String(e.expId) !== String(d.expenseId)) return e; return a.op === 'post_expense' ? Object.assign({}, e, { status: 'auto_posted', postedAt: at, postedBy: by }) : (e.status === 'pending_pm' ? Object.assign({}, e, { status: 'escalated', escalatedAt: at }) : e); });\n"
     "  try { localStorage.setItem('gc_expense_approvals', JSON.stringify(q)); if (typeof W._supaUpsert === 'function') W._supaUpsert('gc_expense_approvals', q); } catch (e) {}\n"
     "  if (a.op === 'escalate_expense') return { ok: true, note: 'escalated' };\n"
     "  if (x._posted) return { ok: true, note: 'already posted' };\n"
     "  var exps = (c.expenses || []).map(function(e){ return e && e.id === x.id ? Object.assign({}, e, { _posted: true, approved: true, postedHow: String(d.how || 'approved card'), postedAt: at, updatedAt: at }) : e; });\n"
     "  if (typeof W._gcApplySync === 'function') W._gcApplySync('expenses', exps); else if (typeof W._setExpenses === 'function') W._setExpenses(function(){ return exps; }); else return null;\n"
     "  return { ok: true, note: 'posted to the job' };\n}\n"
     "function srvApply(list){"),
    ("var probe = a.op === 'create_invoice' ? (a.data && a.data.invoice) : (a.op === 'set_expense_job' ?",
     "var probe = a.op === 'create_invoice' ? (a.data && a.data.invoice) : (/^(set_expense_job|post_expense|escalate_expense)$/.test(a.op) ?"),
]
if MARK3 not in src:
    run(EDITS3)
open(path, 'w', encoding='utf-8').write(src)
print('patched SRVJOBS')
