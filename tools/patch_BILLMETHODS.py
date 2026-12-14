#!/usr/bin/env python3
"""patch BILLMETHODS — every way GrayCo bills and gets paid, set per job (owner 12/14).

  python3 tools/patch_BILLMETHODS.py [index.html]

What it changes in index.html (each step guarded by its own marker; a second run prints "already patched"):
  1. Loads /billmethods-core.js (the rules — the same file the portal server and the reminders use) and /billmethods.js
     (Job → 🧰 Job tools → 💳 Billing, the bills engine, payments in, the Financial Summary tile) at the end of the page.
  2. 🧰 Job tools: "💳 Billing" (admin / office / PM / APM by role; never on the superintendent's field bar); "🏗 Pay apps" also shows
     when the job's billing method is a schedule of values / AIA-style pay app.
  3. Approved "💳 Suggested billing setup" card (srvapply op set_billing) → the CRM applies it with the job's own save path.
  4. 🏗 Pay apps: retainage default is NONE (was 5 % residential / 10 % commercial) unless the job / its billing setup says a %;
     retainage on completed work and on stored materials can differ, and "reduced after 50 % complete" — from the billing setup;
     the printed pages are GrayCo's own "Application and Certificate for Payment" + "Continuation Sheet" (no AIA form numbers,
     GrayCo's own certification words); + "Period from".
  5. The contract reader (CAMT) and 📄 Post job files (DOCFILL): a contract that STATES billing requirements → a suggested setup
     on ✅ Approvals (window._gcBillMethods.fromContract / .suggest); _gcCAmt.fetchText is exposed for 💳 Billing → 📄 Read billing terms.
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..'))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
src = open(path, encoding='utf-8').read()
orig = src

def rep(old, new, mark):
    global src
    if mark in src:
        return
    n = src.count(old)
    assert n == 1, (mark, n)
    src = src.replace(old, new)

# ── 1. the page half ──────────────────────────────────────────────────────────────────────────────────────
if 'src="billmethods.js"' not in src:
    src = src.rstrip('\n') + '\n<script src="billmethods-core.js"></script><script src="billmethods.js"></script>   <!-- patch BILLMETHODS: every billing method per job, payments in, contract billing terms -->\n'

# ── 2. 🧰 Job tools ─────────────────────────────────────────────────────────────────────────────────────────
rep("""  if (jobGroup(p) === 'commercial' || appsOf(p).length) { var held = retainageHeld(p);""",
    """  if (!field && W._gcBillMethods && W._gcBillMethods.moneyRole()) h += '<button type="button" data-a8b="billing">💳 Billing</button>';   /* patch BILLMETHODS-T1 */
  if (jobGroup(p) === 'commercial' || appsOf(p).length || (W._gcBillMethods && W._gcBillMethods.usesPayApps(p))) { var held = retainageHeld(p);""",
    'BILLMETHODS-T1')
rep("""  if (k === 'payapps') return openPayApps(pid);
  if (k === 'equipment') return openEquipment(pid);""",
    """  if (k === 'payapps') return openPayApps(pid);
  if (k === 'billing') { if (W._gcBillMethods) W._gcBillMethods.open(pid); else toast('Reload the page and try again.'); return; }   /* patch BILLMETHODS-T2 */
  if (k === 'equipment') return openEquipment(pid);""",
    'BILLMETHODS-T2')

# ── 3. an approved suggested billing setup ─────────────────────────────────────────────────────────────────
rep("""  if (a.op === 'set_expense_job') { var x = srvRec(c.expenses, d.expenseId);""",
    """  if (a.op === 'set_billing') { return W._gcBillMethods && W._gcBillMethods.applyApproved ? W._gcBillMethods.applyApproved(a) : null; }   /* patch BILLMETHODS-A1: a suggested billing setup a person approved */
  if (a.op === 'set_expense_job') { var x = srvRec(c.expenses, d.expenseId);""",
    'BILLMETHODS-A1')
_PA = """    var probe = a.op === 'create_invoice' ? (a.data && a.data.invoice) : """
if src.count(_PA) == 0 and 'BILLMETHODS-A2' not in src:   # r232: ESTREVIEW put sched_from_template first — wrap after it
    _PB = """    var probe = a.op === 'sched_from_template' ? srvRec((W._crm || {}).projects, (a.data || {}).pid || a.pid) : a.op === 'create_invoice' ? (a.data && a.data.invoice) : """
    rep(_PB, """    var probe = a.op === 'sched_from_template' ? srvRec((W._crm || {}).projects, (a.data || {}).pid || a.pid) : a.op === 'set_billing' ? srvRec((W._crm || {}).projects, (a.data || {}).pid || a.pid) : /* patch BILLMETHODS-A2 */ a.op === 'create_invoice' ? (a.data && a.data.invoice) : """, 'BILLMETHODS-A2')
rep("""    var probe = a.op === 'create_invoice' ? (a.data && a.data.invoice) : """,
    """    var probe = a.op === 'set_billing' ? srvRec((W._crm || {}).projects, (a.data || {}).pid || a.pid) : /* patch BILLMETHODS-A2 */ a.op === 'create_invoice' ? (a.data && a.data.invoice) : """,
    'BILLMETHODS-A2')

# ── 4. 🏗 Pay apps ──────────────────────────────────────────────────────────────────────────────────────────
rep("""(isFinite(parseFloat(v)) ? Math.max(0, Math.min(50, parseFloat(v))) : (jobGroup(p) === 'commercial' ? 10 : 5)); }   /* LEGAL2-patch: 5% residential, 10% commercial */""",
    """(isFinite(parseFloat(v)) ? Math.max(0, Math.min(50, parseFloat(v))) : (W._gcBillCore ? W._gcBillCore.setupOf(p).retainage.work : 0)); }   /* LEGAL2-patch: 5% residential, 10% commercial */   /* patch BILLMETHODS-R1 (owner 12/14): retainage default NONE — the job's % or its billing setup's (the contract's) */""",
    'BILLMETHODS-R1')
rep("""var total = sum('G'), ret = r2(total * rp / 100), earned = r2(total - ret);""",
    """var total = sum('G'), ret = r2(total * rp / 100);
  try {   /* patch BILLMETHODS-R2: retainage on work vs stored materials + reduced after 50 % (the billing setup); a % typed on this pay app wins */
    var _bc = W._gcBillCore, _bs = _bc && _bc.setupOf(p);
    if (_bs && !(app.retainagePct != null && app.retainagePct !== '' && num(app.retainagePct) !== num(_bs.retainage.work))) {
      _bs.retainage.work = rp;
      var _st = sum('F'), _rs = _bc.retainageSplit(_bs, r2(total - _st), _st, r2(orig + cos));
      ret = _rs.total;
      var _acc = 0; rows.forEach(function(r, i){ r.I = i === rows.length - 1 ? r2(ret - _acc) : r2((r.G - r.F) * _rs.workRate + r.F * _rs.storedRate); _acc = r2(_acc + r.I); });
    }
  } catch (_e) {}
  var earned = r2(total - ret);""",
    'BILLMETHODS-R2')
rep("""pdfHead(doc, 'APPLICATION AND CERTIFICATE FOR PAYMENT (G702)', 'Application #' + app.n + ' · Period to ' + s(app.periodTo)""",
    """pdfHead(doc, 'APPLICATION AND CERTIFICATE FOR PAYMENT' /* patch BILLMETHODS-P1: GrayCo's own layout, no form numbers */, 'Application #' + app.n + (app.periodFrom ? ' · Period ' + s(app.periodFrom) + ' to ' : ' · Period to ') + s(app.periodTo)""",
    'BILLMETHODS-P1')
rep("""doc.addPage(); pdfHead(doc, 'CONTINUATION SHEET (G703)', 'Application #' + app.n + ' · Period to ' + s(app.periodTo)""",
    """doc.addPage(); pdfHead(doc, 'CONTINUATION SHEET' /* patch BILLMETHODS-P2 */, 'Application #' + app.n + (app.periodFrom ? ' · Period ' + s(app.periodFrom) + ' to ' : ' · Period to ') + s(app.periodTo)""",
    'BILLMETHODS-P2')
rep("""['4. Total completed & stored to date (G703 col. G)', c.l4]""",
    """['4. Total completed & stored to date (Continuation Sheet col. G)' /* BILLMETHODS-P3 */, c.l4]""",
    'BILLMETHODS-P3')
rep("""'5. Retainage (' + c.rp + '% of completed work & stored material)'""",
    """'5. Retainage (' + (c.storedRet != null ? c.rp + '% of completed work, ' + c.storedRet + '% of stored material' : c.rp + '% of completed work & stored material') + ')' /* BILLMETHODS-P4 */""",
    'BILLMETHODS-P4')
rep("""The undersigned Contractor certifies that to the best of the Contractor\\'s knowledge, information and belief the Work covered by this Application for Payment has been completed in accordance with the Contract Documents, that all amounts have been paid by the Contractor for Work for which previous Certificates for Payment were issued and payments received from the Owner, and that current payment shown herein is now due.""",
    """GrayCo Construction Services, LLC states that the work billed on this application was performed as described in our contract, that the amounts shown are correct to the best of our knowledge, that the work covered by our earlier applications has been paid for from the payments we received, and that the current payment shown above is now due.<!-- BILLMETHODS-P5 -->""".replace('<!-- BILLMETHODS-P5 -->', ' '),
    'GrayCo Construction Services, LLC states that the work billed on this application')
rep("""(payAppFmtOf(p, app) === 'standard' ? '' : '(AIA G702 / G703) ')""",
    """(payAppFmtOf(p, app) === 'standard' ? '' : '(AIA-style application and continuation sheet) ' /* BILLMETHODS-P6 */)""",
    'BILLMETHODS-P6')
rep("""<div class="gc-a8-note">AIA G702 / G703 from the schedule of values. Change orders""",
    """<div class="gc-a8-note">AIA-style Application and Certificate for Payment + Continuation Sheet (GrayCo layout) from the schedule of values — the job’s 💳 Billing sets retainage (work / stored / after 50 %), terms and the customer’s own form.<!-- BILLMETHODS-P7 --> Change orders""",
    'BILLMETHODS-P7')
rep("""<label>Period to <input type="date" data-a8="periodTo" value="' + esc(draft.periodTo) + '"></label>' +""",
    """<label>Period from <input type="date" data-a8="periodFrom" value="' + esc(draft.periodFrom || '') + '"></label><!-- BILLMETHODS-P8 --><label>Period to <input type="date" data-a8="periodTo" value="' + esc(draft.periodTo) + '"></label>' +""",
    'BILLMETHODS-P8')
rep("""    var pt = O.sh.querySelector('[data-a8="periodTo"]'); if (pt) draft.periodTo = pt.value || draft.periodTo;""",
    """    var pt = O.sh.querySelector('[data-a8="periodTo"]'); if (pt) draft.periodTo = pt.value || draft.periodTo;
    var pf = O.sh.querySelector('[data-a8="periodFrom"]'); if (pf) draft.periodFrom = pf.value || '';   /* patch BILLMETHODS-P9 */""",
    'BILLMETHODS-P9')
# the stored-materials rate for the printed line 5
rep("""  return { rows: rows, rp: rp, l1: orig, l2: cos, l3: r2(orig + cos), l4: total, l5: ret, l6: earned,""",
    """  var storedRet = null; try { var _b2 = W._gcBillCore && W._gcBillCore.setupOf(p); if (_b2 && _b2.retainage.stored != null && _b2.retainage.stored !== rp && sum('F') > 0) storedRet = _b2.retainage.stored; } catch (_e2) {}   /* BILLMETHODS-P10 */
  return { storedRet: storedRet, rows: rows, rp: rp, l1: orig, l2: cos, l3: r2(orig + cos), l4: total, l5: ret, l6: earned,""",
    'BILLMETHODS-P10')

# ── 5. contract reading → a suggested billing setup ────────────────────────────────────────────────────────
rep("""      try { if (ft && ft.t && W._gcWarranty && W._gcWarranty.termFor) wt = W._gcWarranty.termFor(s(p.id), ft.t, docName(d)) || wt; } catch (eW) { warn(eW); }""",
    """      try { if (ft && ft.t && W._gcWarranty && W._gcWarranty.termFor) wt = W._gcWarranty.termFor(s(p.id), ft.t, docName(d)) || wt; } catch (eW) { warn(eW); }
      try { if (ft && ft.t && W._gcBillMethods && W._gcBillMethods.fromContract) W._gcBillMethods.fromContract(s(p.id), d, ft.t); } catch (eB) { warn(eB); }   /* patch BILLMETHODS-C1: the billing terms it states → a suggested setup on ✅ Approvals (nothing applied) */""",
    'BILLMETHODS-C1')
rep("""W._gcCAmt.camt2 = { view: unsureView""",
    """W._gcCAmt.fetchText = fetchTextV;   /* patch BILLMETHODS-C2: 💳 Billing → 📄 Read billing terms */
W._gcCAmt.camt2 = { view: unsureView""",
    'BILLMETHODS-C2')
rep("""  if (m.audience === 'sub') return Promise.resolve(null);   /* a sub's paper is the sub's cost, never the customer's contract */""",
    """  if (m.audience === 'sub') return Promise.resolve(null);   /* a sub's paper is the sub's cost, never the customer's contract */
  try { if (fill.billing && W._gcBillMethods && W._gcBillMethods.suggest) { var _rc = o.rec || {}, _it = o.it || {}; setTimeout(function(){ W._gcBillMethods.suggest(String(m.job.pid), fill.billing, { file: s(_it.name), docId: s(_rc.id) }); }, 4000); } } catch (eBM) {}   /* patch BILLMETHODS-C3: the billing terms the paper states → a suggested setup on ✅ Approvals */""",
    'BILLMETHODS-C3')

if src == orig:
    print('already patched')
else:
    open(path, 'w', encoding='utf-8').write(src)
    print('patched ' + path)
