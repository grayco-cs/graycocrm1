#!/usr/bin/env python3
"""patch PAYOPTS (owner 12/9): customers see these ways to pay on each open invoice in the portal — (1) card + bank through Stripe (only
when connected), (2) Venmo Business — ONLY on a job the office / an admin allowed ("we don't want Venmo business in there willy nilly"),
(3) check / call us. GrayCo absorbs every fee. The CRM side (index.html):
  1. tools/payopts_block.js after patch NOTIFYROUTE's script: ⚙ Admin → Admin settings → 💳 Customer payments (Owners / admins; the
     server checks — netlify/functions/portal-pay.js ?opts=1), "Venmo for this job" (office / admins), ✓ Confirm received / ✕ Not received.
  2. The office's view of ⚙ Admin leaves the section out (OFFICE_CUT_SECS).
  3. To-Do (patch TD2 stored items): a customer-reported payment (kind payopts_reported) → ✓ Confirm received (the one button) and
     ✕ Not received (⋯ menu); done for everyone once decided.
  4. AUTO5 / PORTALPAY booking: the method on the invoice's ledger row — "Stripe card (online)", "Stripe bank / ACH (online)",
     "Venmo (confirmed by the office)", "Check (confirmed by the office)"; the job note says how it was paid; the waiting reports go to
     window._gcPayOpts (no fetch of its own — the existing minute pull).
  5. 💵 Payment Ledger: the customer-reported payments still waiting (⏳, not counted) + "Venmo for this job"; "Venmo" in Record a Payment.
  6. Invoices & Payments tab: ⏳ reported pill on the invoice's status; "Venmo for this job".
Every anchor must be found exactly once; a second run says "already patched".
Usage: python3 tools/patch_PAYOPTS.py [index.html]"""
import os, sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
here = os.path.dirname(os.path.abspath(__file__))
src = open(path, encoding='utf-8').read()
MARK = '__GC_PATCH_PAYOPTS__'
if MARK in src:
    print('already patched'); sys.exit(0)
block = open(os.path.join(here, 'payopts_block.js'), encoding='utf-8').read()
R = []
def rep(a, b): R.append((a, b))

# 1. the script, right after patch NOTIFYROUTE's
A1 = "try { console.log('[GC] 🔔 Who gets alerts: ⚙ Admin → Admin settings → 🔔 Who gets alerts (patch NOTIFYROUTE) — _gcNotifyRoute'); } catch (e) {}\n})(window);\n</script>\n"
rep(A1, A1 + block)
# 2. the office's ⚙ Admin: not this section
rep("var OFFICE_CUT_SECS = { security: 1, notifyroute: 1 };", "var OFFICE_CUT_SECS = { security: 1, notifyroute: 1, payopts: 1 };   /* patch PAYOPTS: 💳 Customer payments is the Owners' / admins' */")
# 3. the To-Do's buttons
rep("      else if (t.kind === 'paid_before') o.act = { l: '✓ Review & mark paid', f: function(){ call('_gcPaidBeforeSheet'); } };   /* PAIDBEFORE */\n",
    "      else if (t.kind === 'paid_before') o.act = { l: '✓ Review & mark paid', f: function(){ call('_gcPaidBeforeSheet'); } };   /* PAIDBEFORE */\n"
    "      else if (t.kind === 'payopts_reported' && t.ppId) { o.cat = 'money'; o.prio = 'high'; o.act = { l: '✓ Confirm received', f: function(){ call('_gcPayOptsDecide', s(t.ppId), 'confirm', function(){ storeDone(n, id, true); dirty = true; }); } };   /* patch PAYOPTS: a customer-reported Venmo / check payment */\n"
    "        o.act2 = { l: '✕ Not received', f: function(){ call('_gcPayOptsDecide', s(t.ppId), 'not_received', function(){ storeDone(n, id, true); dirty = true; }); } }; }\n")
# 4. the booking (AUTO5 / PORTALPAY)
rep("PAY_LABEL = { card: 'Card (online)', ach: 'Bank account / ACH (online)' }",
    "PAY_LABEL = { card: 'Stripe card (online)', ach: 'Stripe bank / ACH (online)', venmo: 'Venmo (confirmed by the office)', check: 'Check (confirmed by the office)' }   /* patch PAYOPTS */")
rep("  var work = list.filter(function(e){ return e && e.status === 'paid' && e.id && e.invId && e.pid && !done[e.id]; });",
    "  try { if (W._gcPayOpts && W._gcPayOpts.ledger) W._gcPayOpts.ledger(list); } catch (x) {}   /* patch PAYOPTS: the customer-reported payments still waiting */\n"
    "  var work = list.filter(function(e){ return e && e.status === 'paid' && e.id && e.invId && e.pid && !done[e.id]; });")
rep("note: 'Paid in the customer portal' + (e.pi ? ' — processor ref ' + s(e.pi) : '')",
    "note: (/^pr_/.test(s(e.id)) ? 'Customer reported it in the portal' + (e.reported && e.reported.ref ? (e.method === 'venmo' ? ' (Venmo ID …' : ' (check #') + s(e.reported.ref) + ')' : '') + '; confirmed received by ' + (s(e.confirmedBy) || 'the office') : 'Paid in the customer portal' + (e.pi ? ' — processor ref ' + s(e.pi) : ''))")
rep("A.jobNote(q, '💳 Paid online in the customer portal: ' + money(e.amount)",
    "A.jobNote(q, (/^pr_/.test(s(e.id)) ? '💵 Customer payment confirmed by ' + (s(e.confirmedBy) || 'the office') + ': ' : '💳 Paid online in the customer portal: ') + money(e.amount)")
# 5. 💵 Payment Ledger
rep("    // Existing payments table\n",
    "    (window._gcPayOpts ? ((window.gcPaymentLedger && (window.gcPaymentLedger.__inv = inv.id)), window._gcPayOpts.pendingHtml(inv.id, inv.pid)) : ''),   // patch PAYOPTS: ⏳ customer-reported (not counted) + Venmo for this job\n\n    // Existing payments table\n")
rep("              '<option value=\"Zelle\">Zelle</option>',\n",
    "              '<option value=\"Zelle\">Zelle</option>',\n              '<option value=\"Venmo\">Venmo</option>',   // patch PAYOPTS\n")
# 6. Invoices & Payments tab
rep("'<td><span class=\"gc-pi-status '+(isOD?'overdue':status)+'\">'+(isOD?'OVERDUE':status.toUpperCase())+'</span></td>'+",
    "'<td><span class=\"gc-pi-status '+(isOD?'overdue':status)+'\">'+(isOD?'OVERDUE':status.toUpperCase())+'</span>'+(window._gcPayOpts?window._gcPayOpts.pill(inv.id):'')+'</td>'+   // patch PAYOPTS: ⏳ customer-reported\n            ''+")
rep("    // Invoice + payments list\n    projInvs.length ? [",
    "    (window._gcPayOpts && proj ? window._gcPayOpts.jobSlot(proj.id) : ''),   // patch PAYOPTS: Venmo for this job\n\n    // Invoice + payments list\n    projInvs.length ? [")

for a, b in R:
    n = src.count(a)
    assert n == 1, ('anchor count %d (want 1)' % n, a[:120])
for a, b in R:
    src = src.replace(a, b)
open(path, 'w', encoding='utf-8').write(src)
print('patched PAYOPTS')
