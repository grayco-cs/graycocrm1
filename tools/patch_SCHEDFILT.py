#!/usr/bin/env python3
"""Idempotent patch SCHEDFILT: the OLD dark-navy "Filter:" panel on the Schedule screen (👁 Everyone + a chip per person,
"👥 People: everyone", "🏗 All jobs") kept coming back (owner 12/11: "i know this is wrong and old keeps coming back
sometimes"). It came from one early module, "GrayCo Schedule Filter Bar — by person + by job": a MutationObserver on
<body> (direct children only) + a 2 s timer that inserted the panel next to any h1/h2 with "schedule" in it. React
redraws drop it, and then ANY new child of <body> (a toast, a menu, a modal, a banner) rebuilt it — so it came and went.
Worse, while it was gone a person or job picked in it stayed on (window._gcSchedPersonFilter / _gcSchedJobFilter)
and silently hid schedule items with no visible control to clear it.

The Schedule screen's own filters replaced it: the tabs (My Schedule / Personal Only / Active Company / Tentative /
Everything), 👁 View As (whose schedule), and the job chips (one job). Those cover what the old panel did (person → View
As + that person's tab; job → the job chip), so the old module is removed, not hidden: no observer, no timer, no navy.
The two globals stay, fixed at null, because the compiled Schedule screen and PREBIDSCHED still read them.

Second part (anchor): TIMEOFF's "Who's out — next 2 weeks" card was placed under the old panel, and without it fell back
to after h1.parentNode.parentNode — the Schedule screen's whole wrapping row — so it dropped below the table. It now
goes right after the Schedule heading block (h1.parentNode), the spot it held under the old panel: near the top."""
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
t = open(p, encoding='utf-8').read()
MARK = '/* patch SCHEDFILT'
done = []
START = "/* ===== GrayCo Schedule Filter Bar — by person + by job ===== */\n"
END = "  console.log('[GC] Schedule filter module loaded.');\n})();\n"
if MARK + ':' in t: done.append('module')
else:
  assert t.count(START) == 1, 'SCHEDFILT: expected 1 old Schedule Filter Bar module, found %d' % t.count(START)
  assert t.count(END) == 1, 'SCHEDFILT: expected 1 end of the old module, found %d' % t.count(END)
  a = t.index(START); b = t.index(END, a) + len(END)
  old = t[a:b]
  assert "bar.id='gc-sched-filterbar'" in old and 'new MutationObserver' in old and old.count('\n') < 200, 'SCHEDFILT: the old module is not what was expected'
  NEW = (START +
         MARK + ": the old navy \"Filter:\" panel (👁 Everyone / person chips / 👥 People / 🏗 All jobs) is gone for good. It was\n"
         "   rebuilt by a <body> observer whenever a toast / menu / modal appeared, so it kept coming back. The Schedule screen's own\n"
         "   tabs, 👁 View As and job chips are the filters now. These two stay null: the Schedule screen and PREBIDSCHED read them. */\n"
         "(function(){\n"
         "  window._gcSchedPersonFilter = null;  // array of names, or null = everyone (nothing sets it any more)\n"
         "  window._gcSchedJobFilter = null;     // pid, or null = all jobs (nothing sets it any more)\n"
         "})();\n")
  t = t[:a] + NEW + t[b:]
AMARK = '/* patch SCHEDFILT anchor'
AOLD = "row = fb && fb.parentNode && main.contains(fb) ? fb : h1.parentNode && h1.parentNode.parentNode; if (!row || !row.parentNode) return;   /* under the Filter bar (else the header) */"
ANEW = "row = fb && fb.parentNode && main.contains(fb) ? fb : h1.parentNode; if (!row || !row.parentNode) return;   " + AMARK + ": right under the Schedule heading block, near the top (the old Filter bar is gone; its parent's parent is the whole screen row, which put the card below the table) */"
if AMARK in t: done.append('anchor')
else:
  assert t.count(AOLD) == 1, 'SCHEDFILT: expected 1 Who-is-out card anchor, found %d' % t.count(AOLD)
  t = t.replace(AOLD, ANEW)
if len(done) == 2: print('SCHEDFILT: already patched'); sys.exit(0)
open(p, 'w', encoding='utf-8').write(t); print('SCHEDFILT: patched' + (' (already: ' + ', '.join(done) + ')' if done else ''))
