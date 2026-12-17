#!/usr/bin/env python3
r"""Idempotent patch LEADNAME (owner 12/17, on the "Jump Back In" cards "Free estimate — Google LSA c…" / "Commercial bid inquiry — All …"):
  "Don't put these in our system as free estimate. Put them in as name or address. And commercial bid inquiry … name it the same way and
  just make the project check commercial. Google LSA calls are usually residential by default."

In index.html:
  1. a new <script id="gc-patch-leadname"> right after the Lead Inbox block (gc-patch-ld2): netlify/functions/_lib/leadname.js word
     for word (window.GCLeadName) + tools/leadname_ui.js (window._gcLeadNameSync, window._gcTidyNames, ⚙ Settings → 🧹 Tidy lead names,
     admins only).
  2. LD2 fromItem calls window._gcLeadNameSync(l, it, prev): a new lead remembers the robot's name; the server's robot rename (the
     caller's name arrived) reaches the CRM lead unless a person renamed it.
Re-running it refreshes the copied files (so the page stays word for word with them) and never adds a second block.
Usage: python3 tools/patch_LEADNAME.py [index.html]
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '/* __GC_PATCH_LEADNAME__ */'
core = open(os.path.join(ROOT, 'netlify', 'functions', '_lib', 'leadname.js'), encoding='utf-8').read()
core = core[core.index('/* LEADNAME-CORE-BEGIN */'):core.index('/* LEADNAME-CORE-END */') + len('/* LEADNAME-CORE-END */')]
ui = open(os.path.join(HERE, 'leadname_ui.js'), encoding='utf-8').read()
assert '</script' not in core.lower() and '</script' not in ui.lower()
block = '<script id="gc-patch-leadname">\n' + MARK + '\n' + core + '\n' + ui.rstrip('\n') + '\n</script>'
out = src
OPEN = '<script id="gc-patch-leadname">'
if OPEN in out:
    a = out.index(OPEN); b = out.index('</script>', a) + len('</script>')
    out = out[:a] + block + out[b:]
else:
    a = out.index('<script id="gc-patch-ld2">'); b = out.index('</script>', a) + len('</script>')
    out = out[:b] + '\n' + block + out[b:]
CALL = "  try { if (window._gcLeadNameSync) window._gcLeadNameSync(l, it, prev); } catch (e) {}   /* patch LEADNAME: the server's robot rename reaches the CRM lead (never over a person's name) */\n"
ANCH = "  try { if (window._gcLeadKeep) window._gcLeadKeep.apply(l); } catch (e) {}\n"
if CALL not in out:
    a = out.index('<script id="gc-patch-ld2">'); b = out.index('</script>', a)
    blk = out[a:b]
    assert blk.count(ANCH) == 1, ('LEADNAME: LD2 anchor count', blk.count(ANCH))
    out = out[:a] + blk.replace(ANCH, ANCH + CALL) + out[b:]
if out == src:
    print('LEADNAME: already patched')
else:
    open(path, 'w', encoding='utf-8').write(out)
    print('LEADNAME: patched')
