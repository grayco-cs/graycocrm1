#!/usr/bin/env python3
"""Idempotent patch PLANSCOPE: 📐 plans-to-bid assistant (phase 1) in the CRM.

What goes into index.html:
  1. <script id="gc-patch-planscope"> at the end of the page: tools/planscope.js (the 📐 window — 📋 Bid review, 📝 Draft scopes,
     📊 Coverage, 🔔 Alert preview, ⚙ Scope rules; the #bidreview=<job> link; the Estimate Builder's 🤖 auto-estimate through the
     server, prices only from our books). Replaced when the file changes.
  2. A "📐 Scopes" button beside "📊 Bids" on each bid-portal job row (staff who can invite: admin / estimator / office).
  3. A "📐 Scopes & review" button in a lead's 📨 Sub bids box, before "Compare by trade".
Server half: netlify/functions/planscope.js, _lib/planscope.js, _lib/planscope-io.js.
Usage: python3 tools/patch_PLANSCOPE.py [index.html]
"""
import os, sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
here = os.path.dirname(os.path.abspath(__file__))
t = open(p, encoding='utf-8').read()
orig = t

def once(anchor, tag):
    c = t.count(anchor)
    assert c == 1, ('PLANSCOPE anchor', tag, c, anchor[:100])

# 2. the bid-portal row button
ROW = ("""          + '<button type="button" class="b" data-sys="bids" data-job="' + esc(j.id) + '" title="Every bid for this job, by trade, lowest first — award / add to the estimate">📊 Bids (' + (+j.bids || 0) + ')</button>'   /* patch BIDEST */\n""")
ROWADD = ("""          + (canInvite() ? '<button type="button" class="b" data-psc-open="' + esc(j.id) + '" title="Scopes from the plans, bid coverage, the bid review">📐 Scopes</button><span data-psc-target="' + esc(j.id) + '"></span>' : '')   /* patch PLANSCOPE */\n""")
if ROWADD not in t:
    once(ROW, 'bid portal row 📊 Bids button (patch BIDEST)')
    t = t.replace(ROW, ROW + ROWADD)
else:
    assert t.count(ROWADD) == 1, 'PLANSCOPE: row button twice'

# 3. the lead's 📨 Sub bids box
LSB = """        + '<button type="button" class="b" data-sys="lbids" data-job="' + esc(r.jobId) + '" data-lead="' + esc(key) + '">Compare by trade</button></div>' + bidsTable(list, r.jobId);"""
LSBADD = """        + (canInvite() && r.jobId && r.job !== false ? '<button type="button" class="b" data-psc-open="' + esc(r.jobId) + '">📐 Scopes &amp; review</button><span data-psc-target="' + esc(r.jobId) + '"></span>' : '')   /* patch PLANSCOPE */\n"""
if LSBADD not in t:
    once(LSB, "lead drawer Sub bids 'Compare by trade'")
    t = t.replace(LSB, LSBADD + LSB)
else:
    assert t.count(LSBADD) == 1, 'PLANSCOPE: lead button twice'

# 1. the script
TAG = '<script id="gc-patch-planscope">'
MARK = '/* patch PLANSCOPE (script) */\n'
js = open(os.path.join(here, 'planscope.js'), encoding='utf-8').read().strip() + '\n'
assert '</script' not in js.lower(), 'PLANSCOPE: a closing script tag in the source'
body = MARK + js
if TAG in t:
    assert t.count(TAG) == 1, 'PLANSCOPE: script tag twice'
    i = t.index(TAG) + len(TAG) + 1; j = t.index('</script>', i)
    if t[i:j] != body:
        t = t[:i] + body + t[j:]; print('PLANSCOPE: script updated')
else:
    assert t.rstrip().endswith('</script>'), 'PLANSCOPE: page end'
    t = t.rstrip() + '\n' + TAG + '\n' + body + '</script>\n'
    print('PLANSCOPE: script added')
assert t.count(MARK) == 1
if t == orig:
    print('PLANSCOPE: already patched')
    sys.exit(0)
open(p, 'w', encoding='utf-8').write(t)
print('PLANSCOPE: patched', p)
