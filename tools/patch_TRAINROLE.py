#!/usr/bin/env python3
"""patch_TRAINROLE.py [index.html] — __GC_PATCH_TRAINROLE__ — 🎓 Training knows the field team and the bookkeeper.
A Field Technician, a Crew Lead or a Laborer read "Required for you (Project Manager): 0 of 32 parts" and got a To-Do to finish a Project Manager's courses
(estimates, invoices, the PM's job page); a bookkeeper the same. Every role word the list did not know became "Project Manager". The field team now has the field
training (the same rule the laborer → tech step already uses), Bookkeeper / Accounting / Receptionist the office training, and the head line names the person's own
position. What somebody already ticked stays. Raises are not touched. Test: tools/tests/test_TRAINROLE_fn.mjs. A second run prints "already patched"."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
if '__GC_PATCH_TRAINROLE__' in src:
    print('already patched'); sys.exit(0)

def rep(old, new):
    global src
    assert src.count(old) == 1, (old[:90], src.count(old)); src = src.replace(old, new)

rep("  if (/marketing/.test(r)) return 'marketing';\n  if (/project manager|\\bpm\\b|manager/.test(r)) return 'pm';\n  return 'pm';\n}",
    "  if (/marketing/.test(r)) return 'marketing';\n"
    "  if (/technician|\\btech\\b|crew|labou?rer|foreman|\\bfield\\b|helper|installer|apprentice/.test(r)) return 'super';   /* __GC_PATCH_TRAINROLE__: the field team = the field training, never the PM's */\n"
    "  if (/bookkeep|account|controller|reception|coordinator/.test(r)) return 'office';\n"
    "  if (/project manager|\\bpm\\b|manager/.test(r)) return 'pm';\n  return 'pm';\n}\n"
    "/* the person's own position, as it is written on the team list */\n"
    "function ownLabel(rk){ var r = ''; try { r = s(W._gcRoleOf ? W._gcRoleOf(me()) : '') || s(me().role); } catch (e) {} return r || roleLabel(rk); }")
rep("Required for you (' + esc(roleLabel(rk)) + '): <b data-trtotal", "Required for you (' + esc(ownLabel(rk)) + '): <b data-trtotal")
open(path, 'w', encoding='utf-8').write(src)
print('patched')
