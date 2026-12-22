#!/usr/bin/env python3
"""patch DOCWORDS (owner 12/22: "dropping customer paper on jobs in portal doesn't email them unless it's invoice"): a dropped paper goes on the
portal and e-mails nobody (that was so already). The 📣 choice is a message a person sends on purpose — the page said it waits on ✅ Approvals,
but a person's own click sends it: the words now say what happens. index.html + tools/docshare_part.js. A second run says "already patched"."""
import os
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
PAIRS = [
 ("Files the rules block stay 🔒 CRM only. 📣 sends ONE message per job listing its files — it waits on ✅ Approvals.", "👁 puts it on the portal — nobody is e-mailed. 📣 also sends the customer ONE message when you tap Send. Files the rules block stay 🔒 CRM only."),
 ("with the portal link. It waits on ✅ Approvals — nothing goes out until it is approved there.", "with the portal link. It goes to the customer when you tap Send (after hours: in the morning)."),
 ("' is waiting on ✅ Approvals — nothing goes out until it is approved.'", "(r.state === 'sent' ? ' was sent to the customer.' : ' is in ✅ Approvals — not sent yet.') /* patch DOCWORDS */"),
 ("the customer was told (through ✅ Approvals)", "a message to the customer was made"),
 ("""">📣 Send to ✅ Approvals</button></div>';""", """">📣 Send to the customer</button></div>';"""),
 ("btn.textContent = 'Sending to ✅ Approvals…';", "btn.textContent = 'Sending…';"),
 ("btn.disabled = false; btn.textContent = '📣 Send to ✅ Approvals';", "btn.disabled = false; btn.textContent = '📣 Send to the customer';"),
]
def patch(name):
    f = os.path.join(R, name); t = open(f, encoding='utf-8').read()
    if 'patch DOCWORDS' in t: print(name + ': already patched'); return
    for a, b in PAIRS:
        assert t.count(a) == 1, (name, t.count(a), a[:80]); t = t.replace(a, b)
    open(f, 'w', encoding='utf-8').write(t); print(name + ': patched')
for n in ('index.html', 'tools/docshare_part.js'): patch(n)
