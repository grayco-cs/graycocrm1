#!/usr/bin/env python3
"""patch SUBAUTO (owner approved 12/9) — the CRM page (index.html) side of the sub autopilot for expiring documents, and the bid
pipeline's "who may post" on the CRM page.

  1. ⚡ Automations: the new row sub_doc_expiry (group 'sub', effect A, ON by default) in the word-for-word copy of
     netlify/functions/_lib/automations.js.
  2. Subs tab: "⚠ Expired papers" above the table (every sub / supplier whose insurance, workers' comp, license or W-9 date has passed,
     with the last reminder), and on a sub's record "Expiry reminders sent: …" (tools/subauto_tail.js → window._gcSubAuto).
  3. 📢 Put on bid portal (CRM page): the office may post / edit too, and the bid's estimator by e-mail (the server gates changed with it:
     bid-hub posterRole, _lib/ppready.js canSee / canPost); ✅ Approvals "📢 Ready to post" waits on "an Owner, the office or the bid's
     estimator".
Idempotent: every anchor is asserted to be there exactly once; a second run prints "already patched".
Usage: python3 tools/patch_SUBAUTO.py [index.html]"""
import os, sys
here = os.path.dirname(os.path.abspath(__file__))
P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(here), 'index.html')
MARK = '__GC_PATCH_SUBAUTO__'
src = open(P, encoding='utf-8').read()
if MARK in src:
    print('SUBAUTO: already patched'); sys.exit(0)

def rep(old, new, tag):
    global src
    n = src.count(old)
    assert n == 1, ('SUBAUTO anchor', tag, n)
    src = src.replace(old, new)

# 1. the automations row (the same line as netlify/functions/_lib/automations.js)
auto = open(os.path.join(os.path.dirname(here), 'netlify', 'functions', '_lib', 'automations.js'), encoding='utf-8').read()
row = [l for l in auto.split('\n') if l.startswith("  ['sub_doc_expiry', 'sub', 'A',")]
assert len(row) == 1, ('SUBAUTO automations row in automations.js', len(row))
W9 = "  ['w9_requests', 'sub', 'C', 0, 0, 'server', 'W-9 requests', 'W-9 requests put on ✅ Approvals.'],\n"
rep(W9, W9 + row[0] + '\n', 'automations row')

# 2. the Subs tab: the expired list above the table, the line on a sub's record
rep('children:"Save"})]}),L.length===0?e.jsx(Zn,{t:"No subs",d:"Add subcontractors to track compliance"})',
    'children:"Save"})]}),window._gcSubAuto?e.jsx("div",{"data-subauto-host":"list",dangerouslySetInnerHTML:{__html:window._gcSubAuto.listHtml(L)}}):null/* patch SUBAUTO: ⚠ Expired papers */,L.length===0?e.jsx(Zn,{t:"No subs",d:"Add subcontractors to track compliance"})',
    'Subs tab list')
rep('dangerouslySetInnerHTML:{__html:window._gcSubMerge.detailHtml(w)}}):null/* patch SUBMERGE: merged from · undo · one papers list */,',
    'dangerouslySetInnerHTML:{__html:window._gcSubMerge.detailHtml(w)}}):null/* patch SUBMERGE: merged from · undo · one papers list */,'
    'window._gcSubAuto?e.jsx("div",{"data-subauto-host":"line","data-sub-id":String(w.id||""),dangerouslySetInnerHTML:{__html:window._gcSubAuto.line(w)}}):null/* patch SUBAUTO: Expiry reminders sent */,',
    'sub record line')

# 3. who may post on the bid portal (CRM page)
rep("  if (c.l && (mine(c.l.pm) || mine(c.l.estimator) || mine(c.l.pmEmail))) return true;\n",
    "  if (/office/i.test(role())) return true;   /* patch SUBAUTO (owner 12/9): the office posts / edits bid-portal jobs too */\n"
    "  if (c.l && (mine(c.l.pm) || mine(c.l.estimator) || mine(c.l.pmEmail) || mine(c.l.estimatorEmail))) return true;   /* patch SUBAUTO: + the bid's estimator by e-mail */\n",
    'bid post canPost')
rep("canBulk: function(){ return isAdmin() || isEst(); }",
    "canBulk: function(){ return isAdmin() || isEst() || /office/i.test(role()); }",
    'bid post canBulk')
rep("waits: 'an Owner or the bid’s estimator'", "waits: 'an Owner, the office or the bid’s estimator'", 'ready-to-post waits')

# 4. the block (window._gcSubAuto)
tail = open(os.path.join(here, 'subauto_tail.js'), encoding='utf-8').read()
assert MARK in tail
rep('<script id="gc-patch-projtbl">', tail + '<script id="gc-patch-projtbl">', 'block')

open(P, 'w', encoding='utf-8').write(src)
print('SUBAUTO: patched')
