#!/usr/bin/env python3
"""patch PEOPLEKEEP — what is typed on a person is never lost or hidden by an older copy of the people list (owner 12/10:
"I entered their numbers, they're gone. Why is any info I'm typing in ever deleting?" — ⚙ Admin → 👤 Employees showed "—"
for the Estimator's and the Project Manager's cell while the cloud's people list had both numbers, stamped).

  python3 tools/patch_PEOPLEKEEP.py [repo-dir]

Causes (both reproduced in tools/tests/test_PEOPLEKEEP.mjs):
  1. the "—" (index.html, the pull's _applyOrQueue / _gcSyncMayApply and "2b. the people list on this screen follows this
     computer's disk copy"): a pulled people list is drawn only at a quiet moment — never while any box has focus (the tab
     search box takes focus when the CRM opens) — and the disk-follow redraw looks only at id / name / e-mail / role / payType /
     active / title / aka, not the phone. The cloud and this computer's disk had both numbers; the Employees list kept the old
     copy ("—") for as long as a box had focus, and a save made from that screen sent its old copy on.
  2. the loss of other typed fields: the people list (gc_kv "users") is merged record by record — the copy with the newer save
     stamp wins with ALL its fields (_gcUnionMerge's newer(); _gcPullMerge's mergeRecords). Only the phone had a guard
     (PHONESAVE). An older copy (a computer / tab that had not caught up, then saved anything on that person) blanked or rolled
     back a title / e-mail typed elsewhere; ✏️ EDIT did not stamp the record at all.

What this changes in index.html:
  • a new block (tools/peoplekeep_block.js) after STAFFPHONE: per typed field stamps (_pfAt), and a field-by-field keep
    after every people-list merge (union merge and the pull's last step): an empty field never replaces a non-empty one
    unless it was cleared on purpose later; a typed value newer than the other copy's whole record wins that field;
    a pulled people list fills the screen's empty typed fields at once (also while a box has focus);
  • ✏️ EDIT (Admin → Employees) and My Profile → ✏️ Edit My Info stamp the fields they change (window._gcPeopleStamp).
Each anchor must occur exactly once; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.join(HERE, '..')
MARK = '__GC_PATCH_PEOPLEKEEP__'
P_HTML = os.path.join(ROOT, 'index.html')
BLOCK = open(os.path.join(HERE, 'peoplekeep_block.js'), encoding='utf-8').read()
assert MARK in BLOCK

html = open(P_HTML, encoding='utf-8').read()
if MARK in html:
    print('already patched')
    sys.exit(0)


def rep(text, old, new, what):
    n = text.count(old)
    assert n == 1, (what, n)
    return text.replace(old, new)


# 1. the block, right after STAFFPHONE's (which comes after PHONESAVE's: its merge guard runs first)
END_SP = "(patch STAFFPHONE)'); } catch (e) {}\n})();\n</script>"
html = rep(html, END_SP, END_SP + '\n' + BLOCK.rstrip('\n'), 'after STAFFPHONE')

# 2. ⚙ Admin → Employees → ✏️ EDIT → Save Changes: the changed typed fields are stamped
PS = '((window._gcPeopleStamp&&window._gcPeopleStamp('
html = rep(html, 'Ya(j=>j.map(kt=>kt.id===W.id?{...kt,...Ne,...((window._gcPhoneStamp&&window._gcPhoneStamp(kt,Ne))||{})/* PHONESAVE */}:kt))',
           'Ya(j=>j.map(kt=>kt.id===W.id?{...kt,...Ne,...((window._gcPhoneStamp&&window._gcPhoneStamp(kt,Ne))||{})/* PHONESAVE */,...'
           + PS + 'kt,Ne))||{})/* PEOPLEKEEP */}:kt))',
           'edit save')

# 3. My Profile → ✏️ Edit My Info → Save: the same
html = rep(html, 'Ya(N=>N.map(Ee=>Ee.id===g.id?{...Ee,...y,..._ps}:Ee))',
           'Ya(N=>N.map(Ee=>Ee.id===g.id?{...Ee,...y,..._ps,...' + PS + 'Ee,y))||{})/* PEOPLEKEEP */}:Ee))',
           'my profile save')

open(P_HTML, 'w', encoding='utf-8').write(html)
print('patched PEOPLEKEEP')
