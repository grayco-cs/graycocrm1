#!/usr/bin/env python3
"""patch NEWONLY (owner 12/24: "Start Jan 4 yes"): the words in index.html say January 4, 9 AM, not January 1. The rule itself is on the server
(netlify/functions/_lib/newcust.js). quiettext lines are the same as tools/quiettext_tail.js. Run tools/patch_AUTOREGSYNC.py after this one."""
import pathlib
h = pathlib.Path(__file__).resolve().parent.parent / 'index.html'; x = h.read_text()
L = [
 ("'approved — held until Jan 1 (data-entry mode)'", "'approved, not sent (messages to customers start January 4)'", 1),
 ("'✅ Approved — held until Jan 1 (data-entry mode)' /* patch WELCOMEAPPR */", "'✅ Approved, but not sent: messages to customers start January 4 and nothing from before goes out' /* patch NEWONLY */", 1),
 ("⏸ starts 1/1/2027</span>", "⏸ starts 1/4/2027, new customers only</span>", 1),
 ("(1/1/2027).</span>", "(1/4/2027). After that automatic texts and e-mails go only to customers who are new from that day on.</span>", 1),
 ("s(o.endsLabel || 'Jan 1')", "s(o.endsLabel || 'Jan 4')", 1),
 ("(STATE.ends || 'Jan 1') + ' (12:00 AM Central — customer automations resume by themselves). '", "(STATE.ends || 'Jan 4') + ' (9:00 AM Central; automatic messages then go to new customers only, customers from before see things in their portal). '", 1),
 ("esc(STATE.ends || 'Jan 1') : '')", "esc(STATE.ends || 'Jan 4') : '')", 1),
 ("'<div class=\"gcap-gd\" style=\"margin:0 0 6px\">At 12:00 AM Central on '", "'<div class=\"gcap-gd\" style=\"margin:0 0 6px\">At ' + (pl.date === '2027-01-04' ? '9:00' : '12:00') + ' AM Central on '", 1),
 ("data-entry mode holds all of them until Jan 1)", "data-entry mode holds all of them until January 4)", 1),
 ("esc(L.goLiveDay || 'Jan 1')", "esc(L.goLiveDay || 'January 4')", 1),
]
if all(a not in x for a, b, n in L) and all(b in x for a, b, n in L): print('NEWONLY: already patched')
else:
    for a, b, n in L:
        assert x.count(a) == n, (x.count(a), a[:80]); x = x.replace(a, b)
    h.write_text(x); print('NEWONLY: patched')
