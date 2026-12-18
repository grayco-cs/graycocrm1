#!/usr/bin/env python3
r"""Idempotent patch PMLSA (owner 12/18): "Steven is getting too many texts from Lsa and he shouldn't get any leads to him unless they are
assigned directly from admin or office no pms get automatic leads. He should get assigned lead by whoever assigned him and all Lsa need to
have phone numbers or they need to automatically be marked not good lead make that a todo for marketing manager to make sure they have
numbers or it's bad".

The server side is edited directly (netlify/functions/_lib/pmlsa.js new; lsarate.js, smsalert.js, bid-alerts.js, texts.js). What this
changes in index.html:
  1. inserts tools/pmlsa_ui.js (window._gcPmlsa) as its own <script id="gc-patch-pmlsa"> before the BARSTILL script:
     ⚙ Settings → 🧹 Remove automatic PM assignments (admins only: preview / apply / undo via texts?pmclean),
     the 📞 Google calls "⚠ Not a good lead — no phone number" chip and "📞 Add the caller's number" (texts?lsaphone), "assigned by <name>";
  2. the Leads list's assign() records who gave the lead (pmAssign: name + role) — W._gcPmlsa.stamp;
  3. the lead form (a PM typed into the Lead Pipeline form) records it too;
  4. the 📞 Google calls row shows the chip / "assigned by" and the add-the-number box.
Usage: python3 tools/patch_PMLSA.py [index.html]
"""
import os, sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
here = os.path.dirname(os.path.abspath(__file__))
src = open(path, encoding='utf-8').read()
MARK = '/* __GC_PATCH_PMLSA__ */'
if MARK in src:
    print('PMLSA: already patched'); sys.exit(0)

def once(s, old, new, what):
    n = s.count(old)
    assert n == 1, ('PMLSA anchor count != 1', what, n, old[:140])
    return s.replace(old, new)

ui = open(os.path.join(here, 'pmlsa_ui.js'), encoding='utf-8').read()
assert MARK in ui and '</script>' not in ui

# 1. the UI block
src = once(src, '<script id="gc-patch-barstill">', '<script id="gc-patch-pmlsa">\n' + ui.rstrip('\n') + '\n</script>\n<script id="gc-patch-barstill">', 'ui block')

# 2. the Leads list's assign()
src = once(src, "if (commercial) delete l.autoAssignedAt;   /* patch HOT2 */ l.assignedAt = at; l.assignedBy = myName();",
    "if (commercial) delete l.autoAssignedAt;   /* patch HOT2 */ l.assignedAt = at; l.assignedBy = myName(); try { if (W._gcPmlsa && s(l.pm) === s(name)) W._gcPmlsa.stamp(l, name); } catch (e) {}   /* patch PMLSA: who gave it (name + role) */", 'hub assign')

# 3. the lead form
src = once(src, "/*LEADSRC2*/ z.assignedBy = who; z.assignedAt = at;",
    "/*LEADSRC2*/ z.assignedBy = who; z.assignedAt = at; try { if (W._gcPmlsa) W._gcPmlsa.stamp(z, z.pm); } catch (e) {}   /* patch PMLSA */", 'lead form')

# 4. the 📞 Google calls row
src = once(src, "+ codeChip(x) + chkChip(x) + (x.pm ?", "+ codeChip(x) + chkChip(x) + (W._gcPmlsa ? W._gcPmlsa.chip(x) : '') /* patch PMLSA */ + (x.pm ?", 'lc chip')
src = once(src, "(x.pm ? '<span style=\"font-size:12.5px;color:#334155\">PM <b>' + esc(x.pm) + '</b></span>' : '') + '</div>';",
    "(x.pm ? '<span style=\"font-size:12.5px;color:#334155\">PM <b>' + esc(x.pm) + '</b></span>' : '') + (W._gcPmlsa ? W._gcPmlsa.by(x) : '') /* patch PMLSA */ + '</div>';", 'lc by')
src = once(src, """  var acts = '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;align-items:center">'""",
    """  var acts = '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;align-items:center">' + (W._gcPmlsa ? W._gcPmlsa.phoneBox(x) : '') /* patch PMLSA */""", 'lc phone box')

open(path, 'w', encoding='utf-8').write(src)
print('PMLSA: patched', path)
