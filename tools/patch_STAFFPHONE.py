#!/usr/bin/env python3
"""patch STAFFPHONE — one effective staff phone for every reader (owner 12/10: ⚙ Admin → Employees showed "—" for a Project
Manager and an Estimator; "I've put it in here before and it's in other places").

  python3 tools/patch_STAFFPHONE.py [repo-dir]

Cause: the readers did not agree on where a staff number lives, and two edit forms could blank it.
  • The Employees list, the 👁 profile and My Profile read only `phone`; the text routing read `phone || cell || mobile ||
    cellPhone`, other server readers `cell || mobile || phone`; the bid site `phone || cell || mobile`. A number kept in another
    field showed in some places and "—" in others.
  • ✏️ EDIT and My Profile → ✏️ Edit My Info opened with `phone` only and ALWAYS saved the Phone box. A box that opened empty (the
    number was in another field, or saved from the 🔔 "📱 Cell for texts" box / another computer after the form opened) saved an
    empty phone — and PHONESAVE stamps that change (phoneAt = now), so the empty number then beat the real one in every merge.
What this changes in index.html (the server side is in netlify/functions/_lib/staffphone.js and its readers):
  • a new block (tools/staffphone_block.js) after PHONESAVE: window._gcStaffPhone = Cell for texts → phone → cell → mobile → …
    (the same order as the server); the Employees list shows where a number came from when it is not the Phone field; the
    Cell-for-texts numbers are read ONCE per page open, only when an owner / the office opens Employees, a 👁 profile or ✏️ EDIT
    (no timer);
  • the Employees list Phone column, the 👁 profile (header + Personal Info) and My Profile read it;
  • ✏️ EDIT / Edit My Info open with it and never save a blank (or unchanged old) number over one the box did not show.
Each anchor must occur exactly once; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.join(HERE, '..')
MARK = '__GC_PATCH_STAFFPHONE__'
P_HTML = os.path.join(ROOT, 'index.html')
BLOCK = open(os.path.join(HERE, 'staffphone_block.js'), encoding='utf-8').read()
assert MARK in BLOCK

html = open(P_HTML, encoding='utf-8').read()
if MARK in html:
    print('already patched')
    sys.exit(0)


def rep(text, old, new, what):
    n = text.count(old)
    assert n == 1, (what, n)
    return text.replace(old, new)


SP = 'window._gcStaffPhone'
# 1. the block, right after PHONESAVE's
END_PS = "try { console.log('[GC] 📞 Staff phones: one home (the people list), stamped, kept through merges (patch PHONESAVE)'); } catch (e) {}\n})();\n</script>"
html = rep(html, END_PS, END_PS + '\n' + BLOCK.rstrip('\n'), 'after PHONESAVE')

# 2. ⚙ Admin → Employees: the Phone column
html = rep(html, 'e.jsx("td",{style:{padding:"6px 10px"},children:ye.phone||"—"})',
           'e.jsx("td",{style:{padding:"6px 10px"},children:(window._gcStaffPhoneCell?window._gcStaffPhoneCell(ye):ye.phone)||"—"})/* STAFFPHONE */',
           'employees phone column')

# 3. the 👁 profile: header line + Personal Info (_gcStaffPhoneView: also the one-time Cell-for-texts read for owners / the office)
SV = 'window._gcStaffPhoneView'
html = rep(html, 'ye.phone?` · ${ye.phone}`:""',
           '(' + SV + '?' + SV + '(ye):ye.phone)?` · ${(' + SV + '?' + SV + '(ye):ye.phone)}`:""/* STAFFPHONE */',
           'profile header')
html = rep(html, 'e.jsx(Te,{l:"Phone",v:ye.phone})',
           'e.jsx(Te,{l:"Phone",v:(' + SV + '?' + SV + '(ye):ye.phone)})/* STAFFPHONE */',
           'profile personal info')

# 4. ✏️ EDIT: open with the effective number; Save never blanks / rolls back a number the box did not show
html = rep(html, 'Te.password="",$e(Te),Oe("info")}',
           'Te.password="",(window._gcStaffPhoneOpen&&(Te.phone=window._gcStaffPhoneOpen(ye)||Te.phone||""))/* STAFFPHONE */,$e(Te),Oe("info")}',
           'edit open')
html = rep(html, '(window._gcOnUserRenamed&&window._gcOnUserRenamed(W,Ne)),',
           '(window._gcStaffPhoneForm&&window._gcStaffPhoneForm(W,Ne))/* STAFFPHONE */,(window._gcOnUserRenamed&&window._gcOnUserRenamed(W,Ne)),',
           'edit save')

# 5. My Profile → ✏️ Edit My Info: the same
html = rep(html, 'w=()=>{T({phone:g.phone||"",',
           'w=()=>{T({phone:(window._gcStaffPhoneOpen?window._gcStaffPhoneOpen(g):g.phone)||""/* STAFFPHONE */,',
           'my profile open')
html = rep(html, 'E=()=>{const _ps=(window._gcPhoneStamp&&window._gcPhoneStamp(g,y))||{};',
           'E=()=>{(window._gcStaffPhoneForm&&window._gcStaffPhoneForm(g,y))/* STAFFPHONE */;const _ps=(window._gcPhoneStamp&&window._gcPhoneStamp(g,y))||{};',
           'my profile save')
html = rep(html, 'g.email,g.phone?" · "+g.phone:""',
           'g.email,(' + SP + '?' + SP + '(g):g.phone)?" · "+(' + SP + '?' + SP + '(g):g.phone):""/* STAFFPHONE */',
           'my profile header')
html = rep(html, '["Phone",g.phone]', '["Phone",(' + SP + '?' + SP + '(g):g.phone)/* STAFFPHONE */]', 'my profile basic info')

open(P_HTML, 'w', encoding='utf-8').write(html)
print('patched STAFFPHONE')
