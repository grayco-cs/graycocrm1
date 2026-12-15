#!/usr/bin/env python3
"""Idempotent patch WELCOMEAPPR (owner 12/15: "Let the welcome to Grayco texts and customer portals send out but keep all other auto texts
and emails until January 1 ... as approvals to admin ... for the jobs that customers are using portal make sure extra for the pm to use it").

  python3 tools/patch_WELCOMEAPPR.py [index.html]

  1. Loads /welcomeappr-ui.js (the 👷 PM portal panel + the "💬 Portal customer waiting" To-Do line).
  4. ✅ Approvals: a card approved while ⏸ data-entry mode is on whose customer e-mail / text was not sent says
     "✅ Approved — held until Jan 1 (data-entry mode)" (server: portal.js aqSendHold / pause.js trackSkips), not "Scheduled 7:00 AM";
     the "Already handled" line says it too, and "expired, not sent" for a held card that went out of date.
  3. ✅ Approvals rows (rowHtml): an until-Jan-1 welcome / portal-invite card shows the job, the customer's name and the message text.
  2. The 🏠 Portal card's "last visit" answer (lastViewed → show) also tells window._gcWelcomeAppr.seen(pid, lastViewedAt, el), which draws
     the panel inside that card for the job's PM / an admin / the office. Nothing new is fetched (the card already asks once, cached 5 min).
The server side (approval cards, data-entry-mode pass for an approved card) is in netlify/functions (pause.js, golive.js, portal.js).
Every anchor must occur exactly once (else nothing is written). A second run prints "already patched".
"""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
MARK = '__GC_PATCH_WELCOMEAPPR__'
src = open(path, encoding='utf-8').read()
if MARK in src:
    print('already patched'); sys.exit(0)

EDITS = []
def once(old, new, label):
    EDITS.append((old, new, label))

LB = '<script src="lowbid-ui.js"></script>'
once(LB, LB.replace('lowbid-ui.js', 'welcomeappr-ui.js') + '   <!-- patch WELCOMEAPPR (' + MARK + '): 👷 PM portal panel on jobs whose customer uses the portal + the To-Do nudge -->\n' + LB, 'script')

once("  function show(v){ if (el) el.textContent = v ? 'Opened ' + ago(v) : 'Not opened yet'; }",
     "  function show(v){ if (el) el.textContent = v ? 'Opened ' + ago(v) : 'Not opened yet'; try { if (window._gcWelcomeAppr) window._gcWelcomeAppr.seen(pid, v, el); } catch (e) {} }   /* patch WELCOMEAPPR: the PM portal panel */",
     'lastViewed')

once("    + (r.job ? '<div class=\"apx-j\">🏗 ' + esc(r.job) + '</div>' : '')\n",
     "    + (r.job ? '<div class=\"apx-j\">🏗 ' + esc(r.job) + '</div>' : '')\n"
     "    + (W._gcWelcomeAppr && W._gcWelcomeAppr.rowHtml ? W._gcWelcomeAppr.rowHtml(r) : '')   /* patch WELCOMEAPPR: the welcome / portal-invite card — who + the message */\n",
     'approvals row')

W1 = "  var waits = step === 'scheduled' ? '⏰ Scheduled 7:00 AM' /* patch CUSTQUIET */ : "
once(W1, "  var waits = step === 'scheduled' ? (x.pauseHeld === true ? '✅ Approved — held until Jan 1 (data-entry mode)' /* patch WELCOMEAPPR */ : '⏰ Scheduled 7:00 AM') /* patch CUSTQUIET */ : ", 'held label')

A1 = "d.status === 'scheduled' ? 'approved (goes out at 7:00 AM)' : d.status === 'sending' ? 'being sent' : d.status === 'sent' ? 'approved' : d.status;"
once(A1, "d.status === 'scheduled' ? (d.pauseHeld ? 'approved — held until Jan 1 (data-entry mode)' : 'approved (goes out at 7:00 AM)') : d.status === 'expired' ? 'expired, not sent' : d.status === 'sending' ? 'being sent' : d.status === 'sent' ? 'approved' : d.status;   /* patch WELCOMEAPPR */", 'already say')

for old, new, label in EDITS:
    n = src.count(old)
    assert n == 1, ('WELCOMEAPPR anchor count != 1', label, n)
for old, new, label in EDITS:
    src = src.replace(old, new, 1)
open(path, 'w', encoding='utf-8').write(src)
print('WELCOMEAPPR: patched', path, '|', len(EDITS), 'edits')
