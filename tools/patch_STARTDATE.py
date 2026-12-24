#!/usr/bin/env python3
"""patch STARTDATE (owner 12/24: "Start Jan 4 yes"): the words in index.html say January 4, 9 AM Central, not January 1. The moment itself is on the
server (pause.js ENDS_AT, golive.js GOLIVE_AT). quiettext lines are the same as tools/quiettext_tail.js. Run tools/patch_AUTOREGSYNC.py after it."""
import pathlib
h = pathlib.Path(__file__).resolve().parent.parent / 'index.html'; x = h.read_text()
L = [
 ("'approved — held until Jan 1 (data-entry mode)'", "'approved — held until January 4 (data-entry mode)'"),
 ("'✅ Approved — held until Jan 1 (data-entry mode)' /*", "'✅ Approved — held until January 4 (data-entry mode)' /*"),
 ("⏸ starts 1/1/2027</span>", "⏸ starts 1/4/2027</span>"),
 ("(1/1/2027).</span>", "(1/4/2027).</span>"),
 ("s(o.endsLabel || 'Jan 1')", "s(o.endsLabel || 'Jan 4')"),
 ("(STATE.ends || 'Jan 1') + ' (12:00 AM Central — customer", "(STATE.ends || 'Jan 4') + ' (9:00 AM Central — customer"),
 ("esc(STATE.ends || 'Jan 1') : '')", "esc(STATE.ends || 'Jan 4') : '')"),
 ("0 0 6px\">At 12:00 AM Central on '", "0 0 6px\">At 9:00 AM Central on '"),
 ("glDate(extra.date) + ' at 12:00 AM Central?'", "glDate(extra.date) + ' at 9:00 AM Central?'"),
 ("holds all of them until Jan 1)", "holds all of them until January 4)"),
 ("esc(L.goLiveDay || 'Jan 1')", "esc(L.goLiveDay || 'January 4')"),
]
if all(a not in x and b in x for a, b in L): print('STARTDATE: already patched')
else:
    for a, b in L:
        assert x.count(a) == 1, (x.count(a), a); x = x.replace(a, b)
    h.write_text(x); print('STARTDATE: patched')
