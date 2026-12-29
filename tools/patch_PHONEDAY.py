#!/usr/bin/env python3
"""patch PHONEDAY (12/28): on the phone's Documents and Photos page a picture taken or a paper made after 6 PM showed tomorrow's date (the stamp was cut as world time), and
"Sent from here" showed a time 5 to 6 hours ahead. Now the day and the time where the person is. tools/fieldsimple.js is updated word for word. Idempotent."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
A0 = "function dayOf(v){ return s(v).slice(0, 10); }\n"
B0 = A0 + "function hereDay(v){ v = s(v); if (!/T.*(Z|[+-]\\d\\d:?\\d\\d)$/.test(v)) return v.slice(0, 10); var d = new Date(v); return isNaN(d) ? v.slice(0, 10) : d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }   /* patch PHONEDAY: the day where the person is */\n"
L = [(A0, B0),
 ("    sub: [s(r.by), s(r.at).slice(0, 10)].filter(Boolean).join(' · '), at: s(r.at),", "    sub: [s(r.by), hereDay(r.at)].filter(Boolean).join(' · '), at: s(r.at),"),
 ("[it.sub, it.at ? s(it.at).slice(0, 10) : '']", "[it.sub, it.at ? hereDay(it.at) : '']"),
 ("esc(s(x.at).slice(0, 16).replace('T', ' ')) + ' · ' + esc(x.by) + ' → '", "esc(x.at && !isNaN(new Date(x.at)) ? new Date(x.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '') + ' · ' + esc(x.by) + ' → '")]
def one(p):
    t = open(p, encoding='utf-8', newline='').read()
    if all(b in t for a, b in L): print('PHONEDAY: already patched', os.path.basename(p)); return
    for a, b in L:
        if t.count(a) != 1: sys.exit('PHONEDAY: %d places in %s: %s' % (t.count(a), os.path.basename(p), a[:70]))
        t = t.replace(a, b)
    open(p, 'w', encoding='utf-8', newline='').write(t); print('PHONEDAY: patched', os.path.basename(p))
one(P)
if len(sys.argv) < 2: one(os.path.join(here, 'fieldsimple.js'))
