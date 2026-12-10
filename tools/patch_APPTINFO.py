#!/usr/bin/env python3
"""patch APPTINFO — "✅ Before you book": when an appointment is set from a lead, only what the customer's portal and papers need is
required (owner 12/10: "when qualifying the lead because each portal gets different papers designs etc make sure when making
appointment the pm makes sure all info we need is in there, other info not needed can be filled out later or by customer").

  python3 tools/patch_APPTINFO.py [repo-dir]

The portal and the papers are worded and laid out by the customer's KIND (netlify/functions/portal.js welcomeOf, _lib/welcome.js
custKind / WORDS, portaldef baseKind), and the first-appointment welcome carries the portal link — so the kind, the name, a mobile or
e-mail, the job address and the type of work must be right when the appointment is made.

What this changes in index.html — one new block (tools/apptinfo_block.js) at the end, after WELCOMEPROFILE's:
  • an inline "✅ Before you book" panel on every path that makes an appointment from a lead:
      1. the lead window (SENDPM's lead page) → 📅 Set appointment → Save the appointment;
      2. GrayCo Field 📅 New appointment (My Schedule / Home / the phone lead page) with a lead or "＋ A new customer…";
      3. 🚀 Convert to job in the lead drawer (the job gets its customer portal link at once);
  • required: customer type (Homeowner / Insurance claim / Property manager / Commercial-GC, pre-filled when the lead says), the
    name (first + last, or the company for a PM / commercial), a mobile OR an e-mail (format checked), street + city + ZIP, the type
    of work (the Leads type list). The rest is "can be filled later or by the customer" (📎 We need from you);
  • the book button stays off with a one-line reason until they are filled; missing boxes are marked; Owner / Admin (by role) can
    "Book anyway" with a reason — logged on the lead (activity + apptInfoSkip);
  • the typed values go onto the lead (stamped in _fe, never a blank) and fill the empty fields of its customer;
  • appointments not tied to a lead (a job, internal meetings, pre-bid rows, crew work) and edits of existing ones are not gated.
Each anchor must occur exactly once; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.join(HERE, '..')
MARK = '__GC_PATCH_APPTINFO__'
P_HTML = os.path.join(ROOT, 'index.html')
BLOCK = open(os.path.join(HERE, 'apptinfo_block.js'), encoding='utf-8').read()
assert MARK in BLOCK

html = open(P_HTML, encoding='utf-8').read()
if MARK in html:
    print('already patched')
    sys.exit(0)


def rep(text, old, new, what):
    n = text.count(old)
    assert n == 1, (what, n)
    return text.replace(old, new)


# the paths the panel hooks (they must be there, once each — the block finds them by these marks)
for what, anchor in [
    ('the lead window: 📅 Set appointment', 'data-spm-appt style="'),
    ('the lead window: Save the appointment', '<button type="button" data-spm-saveappt style="'),
    ('GrayCo Field: the appointment form (With: a lead / a new customer)', "'<option value=\"new\"' + (!sel && it.customer ? ' selected' : '') + '>＋ A new customer…</option></select>' +"),
    ('GrayCo Field: the new lead id on the form', "o.setAttribute('data-pfl-lead', nl.id);"),
    ('GrayCo Field: the save button', "data-pmf-a=\"save\">' + (isNew ? (kind === 'work' ? '🛠 Put it on the schedule' : '📅 Add to my schedule') : '✓ Save changes') + '</button>'"),
    ('the lead drawer: 🚀 Convert to job', '<button type="button" class="b pri" data-d="convert">🚀 Convert to job</button>'),
    ('the Leads type list', 'W._gcLeadTypes = { list: LEAD_TYPES.slice(), of: typesOf };'),
]:
    assert html.count(anchor) == 1, (what, html.count(anchor))

# the block, right after WELCOMEPROFILE's (the end of the page)
END_WP = "(patch WELCOMEPROFILE)'); } catch (e) {}\n})();\n</script>"
html = rep(html, END_WP, END_WP + '\n' + BLOCK.rstrip('\n'), 'after WELCOMEPROFILE')

open(P_HTML, 'w', encoding='utf-8').write(html)
print('patched APPTINFO')
