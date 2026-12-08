# TERMINATE (owner 12/8: "If [an Owner] says to terminate employee in the GrayCo text it means to archive their account; all jobs and
# stuff they are working on gets sent directly to admin for them to assign, and the employee is locked out of his accounts
# immediately."): the CRM side — ⚙ Admin → 📥 To assign (Owners only): the open work of someone an Owner terminated by text, one tap
# per item to pick the new person. The block is tools/term_tail.js. Server: netlify/functions/_lib/terminate.js (the text, the lock,
# the archive, the move, UNDO), exec-admin.js (?action=toassign, term-assign). Usage: python3 tools/patch_TERMINATE.py (repo root).
import os, sys
here = os.path.dirname(os.path.abspath(__file__))
p = 'index.html'; s = open(p, encoding='utf-8').read()
MARK = '__GC_PATCH_TERMINATE__'
if MARK in s:
    print('TERMINATE already patched'); sys.exit(0)
def sub(a, b):
    global s
    assert s.count(a) == 1, (a[:80], s.count(a)); s = s.replace(a, b)

# ── 1. the section is the Owners' (hidden from an Executive and from any admin who is not an Owner, like 🧾 Executive activity) ──
sub("var SEC = { api: 'keys', pause: 'purge', roofignite: 'purge', storage: 'purge', cashfc: 'pay', execlog: 'owner' };",
    "var SEC = { api: 'keys', pause: 'purge', roofignite: 'purge', storage: 'purge', cashfc: 'pay', execlog: 'owner', termassign: 'owner' };   /* + patch TERMINATE */")
sub("  var m = me(); if (!m.exec) return list.filter(function(x){ return !(x && x.id === 'execlog' && m.known && !m.owner); });",
    "  var m = me(); if (!m.exec) return list.filter(function(x){ return !(x && (x.id === 'execlog' || x.id === 'termassign') && m.known && !m.owner); });   /* + patch TERMINATE */")

# ── 2. the block, right after the EXEC block ──
js = open(os.path.join(here, 'term_tail.js'), encoding='utf-8').read(); assert '</script' not in js.lower() and MARK in js
anchor = "try { console.log('[GC] 👑 Owners & Executives (patch EXEC) — _gcExecUI'); } catch (e) {}\n})(window);\n</script>\n"
sub(anchor, anchor + '<script id="gc-patch-terminate">\n' + js + '</script>\n')
open(p, 'w', encoding='utf-8').write(s); print('TERMINATE applied')
