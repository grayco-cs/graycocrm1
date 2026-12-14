#!/usr/bin/env python3
"""patch JOBTOOLSBTN (owner 12/14: "everything below this make a button like those buttons at top, it's too busy";
then "I want to see the ones I'll use the most, like automations and portals; the rest are tools").
On the desk job page only ⚙ Automations, 🔗 Portals, the 🧰 Job tools row, the crew-cert warning and one compact
"needs action now" area (the next REQUIRED step with its buttons; an overdue / blocking warning) stay in view.
Every other panel in #gc-job-widgets (🧭 Steps & papers, 🦺 Safety docs, 📏 Measure / Plans, …) becomes a button in the
🧰 Job tools row (count badge when something is missing) that opens the same panel in a side drawer (bottom sheet on a
phone). Past 4 buttons they go in ⋯ More. The script lives in tools/jobtoolsbtn.js and is inlined here. Idempotent."""
import pathlib, sys
here = pathlib.Path(__file__).resolve().parent
p = here.parent / 'index.html'
s = p.read_text(encoding='utf-8')
if '__GC_PATCH_JOBTOOLSBTN__' in s:
    print('already patched'); sys.exit(0)
js = (here / 'jobtoolsbtn.js').read_text(encoding='utf-8')
assert '</script' not in js
anchor = '})(window);\n</script>\n<script id="gc-patch-jobsteps">'
assert s.count(anchor) == 1, 'anchor'
s = s.replace(anchor, '})(window);\n</script>\n<script id="gc-patch-jobtoolsbtn">\n' + js + '</script>\n<script id="gc-patch-jobsteps">')
p.write_text(s, encoding='utf-8')
print('patched')
