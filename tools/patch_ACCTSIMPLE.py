#!/usr/bin/env python3
"""patch ACCTSIMPLE (owner 12/4: "so many shiny buttons on accounting can it be easier to use does everything work are we having issues,
its important for office she will be entering pdfs and csvs from quickbooks and what she enters need to automatically match").

Appends tools/acctsimple_block.js as <script id="gc-patch-acctsimple"> (the simple Accounting top, ⬆ Upload from QuickBooks, Needs a
match, ✓ Auto-matched (review), learned rules, e-mailed supplier statements → drafts). See the block's header.

Edits in place (each anchor asserted exactly once):
  · patch QBCSV parseReport: a "Transaction List by Customer / by Vendor" / "Unpaid Bills" section heading is the row's name (the rows
    had no name, so payments matched nothing and records came in nameless); a "Customer:Job" full name keeps the customer as the name
    and the whole Customer:Job for the job match (the CRM's customer name was being overwritten with "Pat Demo:Demo Kitchen").
  · patch QBCSV payTarget: an invoice # in the payment's memo ("Invoice #1043", "inv 1042") picks that invoice first (the payment's
    own Num is the customer's check #).
  · patch QBCSV actionFor: a payment larger than what its invoice still owes is never applied (it was capped silently: the extra
    money vanished) — left out with ⚠ and sent to Needs a match.
  · patch LUMPSUM dupStatements (the "⚠ Bills that look like a monthly statement" check): never a sub (CRM subs, merged subs, a sub
    invoice), only suppliers / card accounts that send statements; an EXACT sum (to the cent) of 2+ open bills of that vendor dated in
    the statement's month; "It is a real separate bill" is kept per bill (gc_kv gc_acct_notstmt); the flag opens Needs a match (inline)
    instead of the full-screen overlay.
  · patch SUPSTMT read(): input.origin is kept on the statement ("📧 from e-mail <date>" / "⬆ upload") and shown in the list.
Idempotent (MARK only inside the appended block; every snippet asserted once).
Usage: python3 tools/patch_ACCTSIMPLE.py [index.html]"""
import os, sys
here = os.path.dirname(os.path.abspath(__file__))
P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(here), 'index.html')
src = open(P, encoding='utf-8').read()
MARK = '__GC_PATCH_ACCTSIMPLE__'
if MARK in src:
    print('already patched'); sys.exit(0)
JS = open(os.path.join(here, 'acctsimple_block.js'), encoding='utf-8').read()
assert JS.startswith('/*' + MARK)
assert '</script' not in JS.lower()

def rep(o, n, tag):
    global src
    assert src.count(o) == 1, ('ACCTSIMPLE anchor', tag, src.count(o))
    assert src.count(n) == 0 or n.find(o) >= 0, ('ACCTSIMPLE new text already there', tag)
    src = src.replace(o, n)

# ── QBCSV parseReport: section heading = name; Customer:Job ──
rep("    if (kind === 'salesbycustomer' && head && !name) { name = head; cust = cust || head; }\n",
    "    if (kind === 'salesbycustomer' && head && !name) { name = head; cust = cust || head; }\n"
    "    /* patch ACCTSIMPLE: \"Transaction List by Customer / by Vendor\", \"Unpaid Bills\": the section heading is the customer / vendor */\n"
    "    if (!name && head && m.name === undefined && !BS_HEAD.test(head) && /by customer|by vendor|unpaid bills|vendor balance|customer balance|open invoices|aging detail/i.test(title)) { name = head; if (/customer|open invoices|a\\/r/i.test(title)) cust = cust || head; }\n"
    "    var jcAS = name.indexOf(':') > 0 ? name : '';   /* patch ACCTSIMPLE: \"Customer:Job\" — the customer is the name, the whole for the job */\n",
    'qbcsv heading')
rep("      name: name, cust: m.nameIsCust ? '' : cust, memo: g('memo'),",
    "      name: jcAS ? jcAS.split(':')[0].trim() : name, cust: jcAS || (m.nameIsCust ? '' : cust), memo: g('memo'),",
    'qbcsv custjob')
# ── QBCSV payTarget: the invoice # in the memo ──
rep("  var h = n ? pool.filter(function(x){ return invNoOf(x) === n; }) : [];\n",
    "  /* patch ACCTSIMPLE: the invoice # written in the payment's memo first (its own Num is usually the customer's check #) */\n"
    "  var rfAS = /(?:\\binv(?:oice)?\\b\\.?\\s*(?:no\\.?|number|#)?\\s*:?\\s*#?\\s*|#\\s*)([A-Za-z]{0,3}-?\\d{3,})/i.exec(s(rec.memo) + ' ' + s(rec.desc)), nrAS = rec.invRef ? poNorm(rec.invRef) : rfAS ? poNorm(rfAS[1]) : '';\n"
    "  var h = nrAS ? pool.filter(function(x){ return invNoOf(x) === nrAS; }) : [];\n"
    "  if (h.length !== 1) h = n ? pool.filter(function(x){ return invNoOf(x) === n; }) : [];\n",
    'qbcsv paytarget')
rep("    if (t) return { action: 'pay', target: t, list: 'invs', becomes:",
    "    /* patch ACCTSIMPLE: a payment is counted once. What QuickBooks' Invoice List already showed as paid (qbListPaid) is not added again;\n"
    "       never more than the invoice still owes (the extra used to be capped away silently); the same amount typed by hand on that\n"
    "       invoice within 10 days waits for the office instead of being counted twice. */\n"
    "    if (t) {\n"
    "      var lpAS = num(t.qbListPaid || 0), apAS = num(t.qbPayApplied || 0), exAS = r2(Math.max(0, apAS + num(rec.amount) - Math.max(lpAS, apAS))), noAS = invNoOf(t) ? '#' + invNoOf(t) : s(t.id);\n"
    "      var owAS = isPaid(t) ? 0 : (t.openBalance != null && t.openBalance !== '' ? num(t.openBalance) : num(amtOf(t)) - num(t.amountPaid || 0));\n"
    "      if (lpAS > 0 && exAS <= 0.005) return { action: 'pay', target: t, list: 'invs', reflected: true, extra: 0, becomes: '✓ already counted — QuickBooks\\' invoice list showed invoice ' + noAS + ' paid this far', include: true, pidFrom: s(t.pid) };\n"
    "      if (cents(exAS) > Math.round(owAS * 100) + 1) return { action: 'skip', over: t, becomes: '⚠ left out — this payment (' + money2(rec.amount) + ') is more than invoice ' + noAS + ' still owes — check it in Needs a match', include: false };\n"
    "      var dAS = function(a, b){ var x = Date.parse(ymd(a)), y = Date.parse(ymd(b)); return isFinite(x) && isFinite(y) ? Math.abs(x - y) / 864e5 : 999; };\n"
    "      var hpAS = (Array.isArray(t.payments) ? t.payments : []).filter(function(q){ return q && q.deleted !== true && !q.qbKey && !/quickbooks/i.test(s(q.source)) && cents(q.amount != null ? q.amount : q.amt) === cents(rec.amount) && dAS(q.date || q.paidDate, rec.date) <= 10; });\n"
    "      if (hpAS.length) return { action: 'skip', over: t, handDup: true, becomes: '⚠ left out — the same ' + money2(rec.amount) + ' is already recorded by hand on invoice ' + noAS + ' — check it in Needs a match', include: false };\n"
    "      if (exAS < num(rec.amount) - 0.005) return { action: 'pay', target: t, list: 'invs', extra: exAS, becomes: '🔄 income: invoice ' + noAS + ' — ' + money2(r2(num(rec.amount) - exAS)) + ' of this was already counted from the invoice list' + (exAS > 0 ? ', ' + money2(exAS) + ' more paid' : ''), include: true, pidFrom: s(t.pid) };\n"
    "    }\n"
    "    if (t) return { action: 'pay', target: t, list: 'invs', becomes:",
    'qbcsv overpay')
# ── QBCSV: QuickBooks says an invoice is still OPEN → qbOpen (patch QBFACT counts QuickBooks invoices before 10/05 as paid "unless
#    QuickBooks says it is open (qbOpen === true)" — but no import ever set it); one that is "paid" only by that date rule is reopened ──
rep("      else if (qbOpen && isPaid(x)) conf.push(",
    "      else if (qbOpen && isPaid(x) && autoPaidAS(x)) { put('status', rec.open < rec.amount ? 'partial' : 'sent', 'QuickBooks says ' + money2(rec.open) + ' is still open → open again (it was only counted paid by its date)'); set.paid = false; set.paidDate = ''; set.openBalance = rec.open; set.qbOpen = true; if (rec.open < rec.amount) { set.qbListPaid = r2(rec.amount - rec.open); set.amountPaid = set.qbListPaid; } }   /* patch ACCTSIMPLE */\n"
    "      else if (qbOpen && isPaid(x)) conf.push(",
    'qbcsv reopen')
rep("    if (rec.date && ymd(x.date) !== rec.date) { if (!s(x.date)) put('date'",
    "    if (list === 'invs' && qbOpen && !isPaid(x) && x.qbOpen !== true && isClient(x)) set.qbOpen = true;   /* patch ACCTSIMPLE */\n"
    "    if (rec.date && ymd(x.date) !== rec.date) { if (!s(x.date)) put('date'",
    'qbcsv qbopen')
rep("function isPaid(x){",
    "/* patch ACCTSIMPLE: \"paid\" only because the CRM counts old QuickBooks invoices as paid — no person, no payment, no check behind it */\n"
    "function autoPaidAS(x){ return isClient(x) && fromQb(x) && !personSet(x) && !x.qbConfirmed && !(Array.isArray(x.payments) && x.payments.length) && !(num(x.amountPaid) > 0) && !s(x.checkNo) && !s(x.paidBy) && !x.qbPayApplied && !x.qbListPaid && !x.paidOutside; }\n"
    "function isPaid(x){",
    'qbcsv autopaid')
# ── QBCSV: a payment's memo never replaces the memo of the INVOICE it pays (re-uploading payments flip-flopped it) ──
rep("  ['qbMemo', 'qbCust', 'qbClass', 'qbNum', 'qbKind', 'qbId', 'qbAccount'].forEach(function(f){ if (pay && f !== 'qbMemo') return;",
    "  ['qbMemo', 'qbCust', 'qbClass', 'qbNum', 'qbKind', 'qbId', 'qbAccount'].forEach(function(f){ if (pay && (f !== 'qbMemo' || !isPayKind(s(x.qbKind) || 'invoice'))) return;   /* patch ACCTSIMPLE */",
    'qbcsv paymemo')
# ── QBCSV: remember what the Invoice List said was paid, so a payment report does not count it again ──
rep("set.amountPaid = r2(rec.amount - rec.open); } }",
    "set.amountPaid = r2(rec.amount - rec.open); set.qbListPaid = r2(rec.amount - rec.open); } }",
    'qbcsv listpaid partial')
rep("if (!x.paidDate) set.paidDate = rec.date; if (x.amountPaid != null) set.amountPaid = r2(rec.amount); } }",
    "if (!x.paidDate) set.paidDate = rec.date; if (x.amountPaid != null) set.amountPaid = r2(rec.amount); set.qbListPaid = r2(rec.amount); } }",
    'qbcsv listpaid paid')
rep("amountPaid: paid ? amt : part ? r2(amt - rec.open) : undefined, openBalance:",
    "amountPaid: paid ? amt : part ? r2(amt - rec.open) : undefined, qbListPaid: act === 'invoice' && (paid || part) ? (paid ? amt : r2(amt - rec.open)) : undefined, qbOpen: act === 'invoice' && !paid && rec.open != null && rec.open > 0 ? true : undefined, openBalance:",
    'qbcsv listpaid new')
rep("    var t = row.target, ta = num(amtOf(t)), pd = r2(num(t.amountPaid || 0) + num(rec.amount)), full = pd >= ta - 0.005;\n"
    "    out.updates.push({ list: 'invs', id: s(t.id), set: full ? { status: 'paid', paid: true, amountPaid: ta, openBalance: 0, paidDate: rec.date || today } : { status: 'partial', amountPaid: pd, openBalance: r2(ta - pd) }, addKey: rec.key });\n",
    "    /* patch ACCTSIMPLE: only the part the Invoice List had not already counted is added (qbListPaid / qbPayApplied) */\n"
    "    var lpAS = num(t0AS(row).qbListPaid || 0), apAS = num(t0AS(row).qbPayApplied || 0), exAS = row.extra != null ? num(row.extra) : r2(Math.max(0, apAS + num(rec.amount) - Math.max(lpAS, apAS)));\n"
    "    var t = row.target, ta = num(amtOf(t)), pd = r2(num(t.amountPaid || 0) + exAS), full = pd >= ta - 0.005, qpAS = r2(apAS + num(rec.amount));\n"
    "    if (exAS <= 0.005) out.updates.push({ list: 'invs', id: s(t.id), set: { qbPayApplied: qpAS }, addKey: rec.key });\n"
    "    else out.updates.push({ list: 'invs', id: s(t.id), set: full ? { status: 'paid', paid: true, amountPaid: ta, openBalance: 0, paidDate: rec.date || today, qbPayApplied: qpAS } : { status: 'partial', amountPaid: pd, openBalance: r2(ta - pd), qbPayApplied: qpAS }, addKey: rec.key });\n",
    'qbcsv recordsfor pay')
rep("function madeId(row, importId){",
    "function t0AS(row){ return (row && row.target) || {}; }   /* patch ACCTSIMPLE */\nfunction madeId(row, importId){",
    'qbcsv t0')
# ── LUMPSUM: the monthly-statement check ──
rep("    if (Math.abs(sum - T) <= 5) return pick;\n",
    "    if (sum === T) return pick;   /* patch ACCTSIMPLE: an exact sum only */\n",
    'lumpsum exact')
OLD_DUP_HEAD = """function dupStatements(all){
  var L = (all || []).filter(function(r){ return isBill(r) && isOpen(r) && !r.notStatement; }), out = [];
  L.forEach(function(b){
    var A = amtOf(b); if (!(A > 0)) return;"""
rep(OLD_DUP_HEAD,
"""/* patch ACCTSIMPLE (owner 12/4: "doesnt make sense why its here this is a sub"): only suppliers / card accounts that send statements —
   never a sub (the CRM's subs incl. merged ones, a sub invoice); "It is a real separate bill" is kept per bill (gc_kv gc_acct_notstmt) */
function stmtOkAS(r){ try { var K = W._gcAcctSimpleCore; if (K && K.stmtVendor) return K.stmtVendor(r, { subs: arr(crm().subs), vendors: arr(crm().vendors), subMatch: W._gcSubMatch || null, isSupplierInv: W._gcIsSupplierInv || null }); } catch (e) {} return /supplier/i.test(s(r && r.payeeType)) || /\\b(supply|supplies|lumber|hardware|building materials|visa|mastercard|amex)\\b/i.test(s(r && (r.sub || r.vendor))); }
function notStmtAS(r){ try { return r.notStatement === true || (typeof W._gcAcctNotStmt === 'function' && W._gcAcctNotStmt(r.id)); } catch (e) { return !!r.notStatement; } }
function dupStatements(all){
  var L = (all || []).filter(function(r){ return isBill(r) && isOpen(r); }), out = [];
  L.forEach(function(b){
    if (notStmtAS(b) || !stmtOkAS(b)) return;
    var A = amtOf(b); if (!(A > 0)) return;""", 'lumpsum dup head')
OLD_DUP_BODY = """    if (others.length < 2) return;
    var tol = Math.max(100, Math.round(c(A) * 0.005)), bd = invDay(b);
    var near = others.filter(function(x){ return !bd || !x.date || (x.date <= bd && x.date >= addDays(bd, -62)); });
    var sumAll = others.reduce(function(a, x){ return a + c(x.open); }, 0), sumNear = near.reduce(function(a, x){ return a + c(x.open); }, 0);
    var hit = null, why = '';
    if (Math.abs(sumAll - c(A)) <= tol) { hit = others; why = 'its amount = the ' + others.length + ' other open bills of ' + partyOf(b); }
    else if (near.length >= 2 && Math.abs(sumNear - c(A)) <= tol) { hit = near; why = 'its amount = the ' + near.length + ' open bills of ' + partyOf(b) + ' dated in the 2 months before it'; }
    else { var sub = subsetHit(A, (near.length >= 2 ? near : others)); if (sub) { hit = sub; why = 'its amount = ' + sub.length + ' of the open bills of ' + partyOf(b); } }
    var says = /statement|stmt|monthly|summary|account summary/i.test([b.desc, b.memo, b.invNum, b.note, (arr(b.files)[0] || {}).name].join(' '));
    if (!hit && says) { hit = others; why = 'it reads like a statement and ' + others.length + ' bills of ' + partyOf(b) + ' are open'; }
"""
assert src.count(OLD_DUP_BODY) == 1, 'lumpsum dup body'
src = src.replace(OLD_DUP_BODY, """    if (others.length < 2) return;
    /* patch ACCTSIMPLE: an EXACT sum (to the cent) of 2+ open bills of the same vendor dated in the statement's month (35 days up to it) */
    var bd = invDay(b); if (!bd) return;
    var near = others.filter(function(x){ return x.date && x.date <= bd && x.date >= addDays(bd, -35); });
    if (near.length < 2) return;
    var sumNear = near.reduce(function(a, x){ return a + c(x.open); }, 0);
    var hit = null, why = '';
    if (sumNear === c(A)) { hit = near; why = 'its amount = the ' + near.length + ' open bills of ' + partyOf(b) + ' dated in the month before it'; }
    else { var sub = subsetHit(A, near); if (sub) { hit = sub; why = 'its amount = ' + sub.length + ' of the open bills of ' + partyOf(b) + ' dated in the month before it, to the cent'; } }
""")
rep("  else if (k === 'flags') flagSheet();\n",
    "  else if (k === 'flags') { if (W._gcAcctSimple && W._gcAcctSimple.open) W._gcAcctSimple.open('needs'); else flagSheet(); }   /* patch ACCTSIMPLE: inline in Needs a match, no overlay */\n",
    'lumpsum flags')
# ── SUPSTMT: where a statement came from (the same edits in its source, tools/supstmt_tail.js, which test_BILLMATCH compares) ──
SS_REPS = []
SS_REPS.append(("    var rec = { id: uid('SS'), supplier: supplier,",
    "    var rec = { id: uid('SS'), origin: input.origin && typeof input.origin === 'object' ? input.origin : { how: file ? 'upload' : 'typed', at: nowIso(), by: myName() },   /* patch ACCTSIMPLE */ supplier: supplier,",
    'supstmt origin'))
SS_REPS.append(("  if (a.arch || b.arch) { var ah = newer(a.arch || { at: '' }, b.arch || { at: '' }); base.arch = ah; }\n",
    "  if (a.arch || b.arch) { var ah = newer(a.arch || { at: '' }, b.arch || { at: '' }); base.arch = ah; }\n"
    "  if (!base.origin) base.origin = a.origin || b.origin;   /* patch ACCTSIMPLE */\n",
    'supstmt merge origin'))
SS_REPS.append(("'</td><td>' + esc(r.stmtNo || '—') + '</td>",
    "'</td><td>' + esc(r.stmtNo || '—') + (r.origin && r.origin.how === 'email' ? ' <span class=\"chip\" data-ss-origin=\"email\">📧 from e-mail ' + esc(String(r.origin.at || '').slice(0, 10)) + '</span>' : r.origin && r.origin.how === 'upload' ? ' <span class=\"chip\" data-ss-origin=\"upload\">⬆ upload</span>' : '') + '</td>",
    'supstmt list origin'))

for o_, n_, t_ in SS_REPS:
    rep(o_, n_, t_)
TAIL = os.path.join(here, 'supstmt_tail.js')
if os.path.exists(TAIL):
    tsrc = open(TAIL, encoding='utf-8').read(); t0 = tsrc
    for o_, n_, t_ in SS_REPS:
        if tsrc.count(n_) == 0:
            assert tsrc.count(o_) == 1, ('ACCTSIMPLE supstmt_tail anchor', t_)
            tsrc = tsrc.replace(o_, n_)
    if tsrc != t0: open(TAIL, 'w', encoding='utf-8').write(tsrc)

src = src.rstrip('\n') + '\n<script id="gc-patch-acctsimple">' + JS + '</script>\n'
open(P, 'w', encoding='utf-8').write(src)
print('patched ACCTSIMPLE')
