#!/usr/bin/env python3
"""patch LEADNUDGE — 🚨 Leads at risk: 🔔 Nudge and 🔁 Switch on each row (owner 12/10: "be able to push the notification or switch
   PMs/estimators on the job etc").
   1. index.html: the inlined copy of netlify/functions/_lib/lead-watch.js (between the LEADWATCH core markers) is replaced with the file
      as it is now (asgAt: an owner's 🔁 Switch restarts the clock for the new person — l.lwSwitch).
   2. index.html (the Leads hub): its people() (the Assign ▾ list) is on window._gcLeadsHub.people; PORTALSTAGE's sePeople (the
      👤 Give to… list) on window._gcPortalStage.people — the Switch picker shows the same people the existing pickers do.
   3. index.html (the LEADWATCH script): the row's 🔔 Nudge / 🔁 Switch buttons, the "Nudged 10:42 AM by …" line under the chip, the inline
      Switch picker, the clicks (tools/patch_LEADNUDGE_block.js), the card's one-line help, the API (nudge / switchLead / nudgeState).
   Server: bid-inbox.js ?lwnudge=1 → netlify/functions/_lib/leadnudge.js (route.js kind "lead_nudge").
   Every anchor must occur exactly once. Idempotent: a second run prints "already patched" and changes nothing.
   Usage: python3 tools/patch_LEADNUDGE.py   (from the repo root)"""
import io, os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IDX = os.path.join(ROOT, 'index.html')
MARK = '__GC_PATCH_LEADNUDGE__'
t = io.open(IDX, encoding='utf-8').read()
if MARK in t:
    print('LEADNUDGE: already patched'); sys.exit(0)

def rep(a, new):
    global t
    n = t.count(a)
    if n != 1: sys.exit('LEADNUDGE: anchor %r found %d times' % (a[:90], n))
    t = t.replace(a, new)

# 1. the core, word for word
core = io.open(os.path.join(ROOT, 'netlify/functions/_lib/lead-watch.js'), encoding='utf-8').read().rstrip('\n')
if '</script' in core or 'patch LEADNUDGE' not in core: sys.exit('LEADNUDGE: lead-watch.js is not the LEADNUDGE version')
B0 = '/* __LEADWATCH_CORE_BEGIN__ netlify/functions/_lib/lead-watch.js, inlined word for word: */\n'
E0 = '/* __LEADWATCH_CORE_END__ */'
for a in (B0, E0):
    if t.count(a) != 1: sys.exit('LEADNUDGE: core marker %r found %d times' % (a[:60], t.count(a)))
i = t.index(B0) + len(B0); j = t.index(E0, i)
if 'lead-watch.js: EVERY CUSTOMER LEAD' not in t[i:j]: sys.exit('LEADNUDGE: the inlined core is not lead-watch.js')
t = t[:i] + core + '\n' + t[j:]

# 2. the people of the existing pickers
rep("W._gcLeadsHub = { kit: W._gcLeadsHubKit, redraw: redraw,",
    "W._gcLeadsHub = { kit: W._gcLeadsHubKit, redraw: redraw, people: people /* patch LEADNUDGE: the Assign ▾ people */,")
rep("start: seStart, active: seActive,",
    "people: sePeople /* patch LEADNUDGE: the 👤 Give to… people */, start: seStart, active: seActive,")

# 3. the card
rep("function actsHtml(l){ var id = esc(l.id);\n  return '<button type=\"button\" data-lw-done=\"'",
    "function actsHtml(l){ var id = esc(l.id);\n  return lnActs(l) /* patch LEADNUDGE */ + '<button type=\"button\" data-lw-done=\"'")
rep("+ ' ' + what + '</span></span></span>'",
    "+ ' ' + what + '</span></span>' + lnLine(l) /* patch LEADNUDGE */ + '</span>'")
rep("+ actsHtml(l) + '</div>';",
    "+ actsHtml(l) + lnPanel(l) /* patch LEADNUDGE */ + '</div>';")
rep("✕ Clear takes one off for good (it comes back if something new happens on it).</div>'",
    "✕ Clear takes one off for good (it comes back if something new happens on it). 🔔 Nudge reminds the person on it (once an hour); 🔁 Switch gives it to someone else.</div>'")
blk = io.open(os.path.join(ROOT, 'tools/patch_LEADNUDGE_block.js'), encoding='utf-8').read().rstrip('\n')
if '</script' in blk: sys.exit('LEADNUDGE: the block must not contain </script')
rep("/* ── the company filter never hides a lead at risk ── */",
    "/* " + MARK + " */\n" + blk + "\n\n/* ── the company filter never hides a lead at risk ── */")
rep("W._gcLeadWatch = { core: C, list: list, clear: lrClear,",
    "W._gcLeadWatch = { core: C, list: list, clear: lrClear, nudge: lnNudge, switchLead: lnSwitch, nudgeState: function(){ return LN; },   /* patch LEADNUDGE */")

io.open(IDX, 'w', encoding='utf-8').write(t)
print('LEADNUDGE applied')
