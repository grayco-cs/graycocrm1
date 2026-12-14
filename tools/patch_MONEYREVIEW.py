#!/usr/bin/env python3
"""patch MONEYREVIEW — the owner's decisions on Review 6, job money (12/14).

  python3 tools/patch_MONEYREVIEW.py [index.html]

What it changes in index.html (each step guarded by its own marker; a second run prints "already patched"):
  1. Loads /moneyreview.js (pay app = the invoice, the Retainage tile, the bank payment file) at the end of the page.
  2. Sub ACH: Payroll → 🧾 Sub check run gets "🏦 Bank payment file (CSV)" (approved bills of the run only, one row per sub, no bank
     details kept); the "QuickBooks bill-pay" wording is gone ("Paid with" → Check # / ACH ref / Bank file ref).
  3. A sub bill waiting on the PM goes to the office after 48 hours (was 24): the approvals routing (routeGroups) and its words.
  4. Money In / 📬 Collections read a partly paid invoice right: RULES.collected counts partialPaid (what the portal card / bank
     payments and the CRM's payment ledger write) — before, a partly paid invoice showed its whole amount as still owed.
  5. Past-due reminders: AUTOAPPROVE's page copy of the per-kind series allowlist (window._gcAutoAp.SERIES_AUTO / seriesMaySend —
     the same list as _lib/autoappr.js; INSREVIEW's adjuster_followup + MONEYREVIEW's payment_reminder) and the switch's words
     (the automations registry copy, word for word as _lib/automations.js).
  6. 🏗 Pay apps says the approved pay app IS the invoice (never type a second one).
  7. Accounting setup: the "QuickBooks: send GrayCo a copy of every invoice" step is gone (QuickBooks retired, owner 12/13).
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
if 'src="moneyreview.js"' not in src:
    src = src.rstrip('\n') + '\n<script src="moneyreview.js"></script>   <!-- patch MONEYREVIEW: pay app = the invoice, the Retainage tile, the bank payment file -->\n'

# ── 2. Sub check run: the bank payment file, no QuickBooks bill-pay ─────────────────────────────────────────
rep("""<option value="ach">ACH ref</option><option value="qb">QuickBooks bill-pay ref</option></select>""",
    """<option value="ach">ACH ref</option><option value="bank">Bank file ref</option></select><!-- MONEYREVIEW-B1 -->""",
    'MONEYREVIEW-B1')
rep("""'<div style="margin-top:8px;display:flex;gap:8px;"><button data-sr="csv" style="' + C.btn2 + '">Download list (CSV for checks / ACH / QuickBooks)</button></div></div>'""",
    """'<div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap;"><button data-sr="csv" style="' + C.btn2 + '">Download list (CSV for checks)</button><button data-sr="bank" style="' + C.btn2 + '">🏦 Bank payment file (CSV)</button></div>'
    + '<div style="' + C.sub + 'margin-top:6px;">Bank payment file: the approved bills of this run only, one row per sub, for the bank\\'s bulk payment / ACH upload. No sub bank details are kept in the CRM — the bank pays the payee it already has. Retainage held on a bill stays held.<!-- MONEYREVIEW-B2 --></div></div>'""",
    'MONEYREVIEW-B2')
rep("""  if (a === 'csv') { download('sub-check-run-' + run.date + '.csv', subRunCsv(run)); SR.msg = 'Downloaded the list for ' + run.date + '.'; return renderSubs(body); }""",
    """  if (a === 'csv') { download('sub-check-run-' + run.date + '.csv', subRunCsv(run)); SR.msg = 'Downloaded the list for ' + run.date + '.'; return renderSubs(body); }
  if (a === 'bank') {   /* patch MONEYREVIEW-B3 (owner 12/14, Review 6 decision 1): the bank's ACH upload from the approved bills (moneyreview.js) */
    var bf = W._gcMoneyReview && W._gcMoneyReview.bankFile ? W._gcMoneyReview.bankFile(run, invs()) : null;
    if (!bf) { SR.msg = 'Reload the page and try again.'; SR.bad = true; return renderSubs(body); }
    if (!bf.payees) { SR.msg = 'No approved bills in this run yet' + (bf.left.length ? ' (' + bf.left.length + ' waiting: ' + bf.left.slice(0, 3).map(function(x){ return x.sub + ' — ' + x.why; }).join('; ') + ')' : '') + '.'; SR.bad = true; return renderSubs(body); }
    download('bank-payments-' + run.date + '.csv', bf.csv);
    SR.msg = 'Bank payment file for ' + run.date + ': ' + bf.payees + ' sub' + (bf.payees === 1 ? '' : 's') + ', ' + money(bf.total) + (bf.left.length ? ' — left out ' + bf.left.length + ': ' + bf.left.slice(0, 3).map(function(x){ return x.sub + ' (' + x.why + ')'; }).join(', ') : '') + '. Upload it in the bank, then mark each line paid with the bank ref.';
    return renderSubs(body);
  }""",
    'MONEYREVIEW-B3')

# ── 3. a sub bill at the PM step → the office after 48 h ─────────────────────────────────────────────────────
rep("""    return mine || (off && (!pm || now - since(a.createdAt) >= DAY));   /* patch APOFFICE2: sooner = optional, behind "👷 PM approvals" */""",
    """    return mine || (off && (!pm || now - since(a.createdAt) >= 2 * DAY));   /* patch APOFFICE2: sooner = optional, behind "👷 PM approvals" */   /* patch MONEYREVIEW-E1 (owner 12/14): a sub bill → the office after 48 h (the server hands it off with a note to the PM: _lib/moneyreview.js) */""",
    'MONEYREVIEW-E1')
rep("""   JOB-COST APPROVAL ROUTING (owner 10/27): sub invoices and job expenses are asked of the job's PM; after 24 hours without
   the PM (or at once when the job has no PM) of the OFFICE.""",
    """   JOB-COST APPROVAL ROUTING (owner 10/27): sub invoices and job expenses are asked of the job's PM; after 24 hours without
   the PM (or at once when the job has no PM) of the OFFICE. MONEYREVIEW-E2 (owner 12/14): a SUB BILL waits 48 hours for the PM.""",
    'MONEYREVIEW-E2')
rep("""job-cost approvals: PM → office after 24 h; sooner from 👷 PM approvals (patch SUBINV, APOFFICE2)""",
    """job-cost approvals: PM → office after 48 h (sub bills, MONEYREVIEW-E3) / 24 h (expenses); sooner from 👷 PM approvals (patch SUBINV, APOFFICE2)""",
    'MONEYREVIEW-E3')
rep("""  "approvals.costs": ["Approvals", "Job costs after 24 h or with no PM"],""",
    """  "approvals.costs": ["Approvals", "Job costs (sub bills after 48 h, expenses after 24 h) or with no PM"],   /* MONEYREVIEW-E4 */""",
    'MONEYREVIEW-E4')
rep("""  'approvals.costs': 'Job costs (sub invoices, expenses) after 24 h or with no PM',""",
    """  'approvals.costs': 'Job costs (sub bills after 48 h, expenses after 24 h) or with no PM',   /* MONEYREVIEW-E5 */""",
    'MONEYREVIEW-E5')

# ── 4. Money In: a partly paid invoice ──────────────────────────────────────────────────────────────────────
rep("""    var pd=n2(iv.amountPaid); if(pd>0) return Math.min(pd, a);""",
    """    var pd=n2(iv.amountPaid); if(pd>0) return Math.min(pd, a);
    /* patch MONEYREVIEW-P1: the CRM's payment ledger / the portal's card and bank payments (bookPays) write partialPaid on a partly paid invoice */
    var pp=n2(iv.partialPaid); if(pp>0 && !/^paid$/.test(low(iv.status))) return Math.min(pp, a);""",
    'MONEYREVIEW-P1')

# r232: INSREVIEW already put the page copy in (adjuster_followup only) → add payment_reminder to its SERIES_AUTO line
_IX = "var SERIES_AUTO = Object.freeze({ adjuster_followup: 'Adjuster follow-ups (every 7 days): only the first one per claim needs approval; the rest go by themselves while the adjuster has not answered' });"
if "payment_reminder: 'Past-due invoice reminders" not in src and 'INSREVIEW-X' in src and src.count(_IX) == 1:
    src = src.replace(_IX, "var SERIES_AUTO = Object.freeze({ adjuster_followup: 'Adjuster follow-ups (every 7 days): only the first one per claim needs approval; the rest go by themselves while the adjuster has not answered', payment_reminder: 'Past-due invoice reminders: the office approves the FIRST reminder per invoice; the later steps of that invoice go by themselves (customer quiet hours; data-entry mode holds all of them until Jan 1)' });   /* patch MONEYREVIEW: + payment_reminder */")
# ── 5. past-due reminders: the series allowlist (page copy) + the switch's words ─────────────────────────────
rep("""W._gcAutoAp = { cfg: cfg, cfgOf: cfgOf, load: load, dueAt: dueAt, excluded: excluded,""",
    """/* INSREVIEW-X — page copy of _lib/autoappr.js SERIES_AUTO / seriesMaySend: the ONE per-kind series exception (an explicit allowlist, not a
   general rule). adjuster_followup: after a PERSON approved the first follow-up of a claim, the later 7-day follow-ups of that claim go by
   themselves while the adjuster has not answered. A 24 h auto-approval or an auto-approve rule never starts a series. */
var SERIES_AUTO = Object.freeze({ adjuster_followup: 'Adjuster follow-ups (every 7 days): only the first one per claim needs approval; the rest go by themselves while the adjuster has not answered', payment_reminder: 'Past-due invoice reminders: the office approves the FIRST reminder per invoice; the later steps of that invoice go by themselves (customer quiet hours; data-entry mode holds all of them until Jan 1)' });   /* patch MONEYREVIEW (owner 12/14, Review 6 decision 5): + payment_reminder (_lib/auto-ar.js) */
function personApproved(x){ if (!x || typeof x !== 'object' || s(x.status) !== 'sent' || x.autoApproved) return false; var ap = arr(x.approvals); if (!ap.length) return false; return !ap.some(function(a){ return !a || a.auto === true || low(a.role) === 'auto' || /auto-?approved/i.test(s(a.by)); }); }
function seriesMaySend(kind, firstCard){ var k = low(kind); if (!Object.prototype.hasOwnProperty.call(SERIES_AUTO, k)) return false; if (!firstCard || low(firstCard.kind) !== k) return false; return personApproved(firstCard); }
W._gcAutoAp = { SERIES_AUTO: SERIES_AUTO, seriesMaySend: seriesMaySend, personApproved: personApproved, cfg: cfg, cfgOf: cfgOf, load: load, dueAt: dueAt, excluded: excluded,""",
    'payment_reminder: \'Past-due invoice reminders')
rep("""'Past-due reminders (AUTO-AR)', 'Past-due reminders put on ✅ Approvals.'],""",
    """'Past-due reminders (AUTO-AR)', 'Past-due reminders. Owner 12/14 (MONEYREVIEW): OFF until data-entry mode ends Jan 1 (the go-live turns it on). Then the office approves the FIRST reminder of each invoice on ✅ Approvals; the later ones for that invoice go by themselves (customer quiet hours apply) while it stays unpaid.'],""",
    "Owner 12/14 (MONEYREVIEW): OFF until data-entry mode ends Jan 1 (the go-live turns it on).")

# ── 6. 🏗 Pay apps: the approved pay app IS the invoice ──────────────────────────────────────────────────────
rep("""Each pay app goes to the GC / owner only after ✅ Approvals (PM, then admin) — the PDF is attached.</div>';""",
    """Each pay app goes to the GC / owner only after ✅ Approvals (PM, then admin) — the PDF is attached. <b>Once approved, the pay app IS the invoice</b>: the CRM makes its invoice by itself (Money In, reminders) — never type a second one.<!-- MONEYREVIEW-PA --></div>';""",
    'MONEYREVIEW-PA')

# ── 7. Accounting setup: no QuickBooks invoice-copy step ─────────────────────────────────────────────────────
import re
m = re.search(r"\n  \{ id: 'acct_qbmail', t: 'QuickBooks: send GrayCo a copy of every invoice'[^\n]*\n", src)
if m and 'MONEYREVIEW-Q1' not in src:
    src = src[:m.start()] + "\n  /* MONEYREVIEW-Q1 (owner 12/13–12/14): the \"QuickBooks: send GrayCo a copy of every invoice\" step is gone — QuickBooks is retired */\n" + src[m.end():]
assert 'MONEYREVIEW-Q1' in src

if src == orig:
    print('already patched')
else:
    open(path, 'w', encoding='utf-8').write(src)
    print('patched ' + path)
