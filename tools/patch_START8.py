#!/usr/bin/env python3
"""patch START8 (owner 12/28: "lets move the jan 4 date to jan 8"): the words in index.html say January 8 (a Friday), 9 AM Central. The moment itself is on
the server in ONE place, netlify/functions/_lib/startday.js; this list is every sentence of the page that names the day. The quiettext, designprice and
epahud lines are the same as in tools/*_tail.js. Run tools/patch_AUTOREGSYNC.py after it. A second run says "already patched"."""
import pathlib
h = pathlib.Path(__file__).resolve().parent.parent / 'index.html'; x = h.read_text()
L = [(a, a.replace('Monday January 4', 'Friday January 8').replace('January 4', 'January 8').replace('Jan 4', 'Jan 8').replace('1/4/2027', '1/8/2027').replace('2027-01-04', '2027-01-08')) for a in [
 "'approved, not sent (messages to customers start January 4)'",
 "messages to customers start January 4 and nothing from before goes out' /* patch NEWONLY */",
 "s(o.endsLabel || 'Jan 4')",
 "(STATE.ends || 'Jan 4') + ' (9:00 AM Central;",
 "esc(STATE.ends || 'Jan 4') : '')",
 "holds all of them until January 4)",
 "esc(L.goLiveDay || 'January 4')",
 "did NOT go out (messages to customers start January 4): call",
 "⏸ starts 1/4/2027, new customers only</span>",
 "to end (1/4/2027). After that",
 "for every Admin, from Monday January 4, 2027 until the first room",
 "if (day < '2027-01-04' || !isAdmin()) return [];",
 "due: '2027-01-04', title: 'Go over design prices",
]] + [("until an admin turns it off (planned: Jan 3).", "until it ends by itself on January 8 or an admin turns it off.")]
if not any(a in x for a, b in L): print('START8: already patched')
else:
    for a, b in L:
        assert x.count(a) == 1, (x.count(a), a); x = x.replace(a, b)
    h.write_text(x); print('START8: patched')
