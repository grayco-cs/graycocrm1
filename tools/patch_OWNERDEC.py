#!/usr/bin/env python3
"""Idempotent patch OWNERDEC: the owner's decisions of 12/4 on the CRM page.

    python3 tools/patch_OWNERDEC.py [index.html]        (default: ./index.html; also keeps tools/companydocs.js in step)

  1. W-9 — "w9 should be filled out when I request, I want it empty": the W9AUTO page module is replaced by the current
     tools/w9auto_client.js (the CRM fills the blank IRS form itself; the W-9 details box, admin / office only; "✍️ unsigned —
     sign before sending"). Every "upload GrayCo's signed W-9" text is replaced: ⚙ Admin → Company info (the W-9 card), the
     setup to-do, 📁 Company documents → 🧾 Tax (no upload slot for GrayCo's W-9 any more, not required, always offered).
  2. Lead e-mail: the lead window's Contact row gets ✉️ "E-mail from the CRM" (tools/ownerdec_client.js; the reply comes back
     onto the lead) and the lead's e-mail list can be refreshed after a send (window._gcLLFetch).
  3. ⏸ Data entry: the small button and its tooltip say "Data entry ends Jan 1" (the server ends it by itself, _lib/pause.js).
  4. DOCUNIFY's comment on invoices it creates: past-due reminders still go on ✅ Approvals (_lib/auto-ar.js).
  5. "🔕 E-mail off / 🔕 Texts off": the switches and badges on the Customer 360 contacts and the lead window
     (tools/ownerdec_client.js, window._gcContactPref).
No timers, no popups. Every find-string must occur exactly once.
"""
import os, sys
here = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '__GC_PATCH_OWNERDEC__'
CD = os.path.join(here, 'companydocs.js')

def rep(text, old, new, where='index.html'):
    n = text.count(old)
    assert n == 1, ('OWNERDEC find-string count != 1 in ' + where, n, old[:110])
    return text.replace(old, new)

# 📁 Company documents → 🧾 Tax: GrayCo's W-9 is filled in by the CRM — no upload, not required, always offered
CD_EDITS = [
    ("""  slot({ id: 'w9', folder: 'tax', title: 'GrayCo\\'s W-9 (signed)', desc: 'GrayCo\\'s own signed IRS Form W-9 for GCs and customers who pay us. Carries the tax ID — admins and the office only unless the owner opens it.', kind: 'w9', expiry: false, access: 'office', shareGc: true, required: true });""",
     """  slot({ id: 'w9', folder: 'tax', title: 'GrayCo\\'s W-9 (filled in by the CRM)', desc: 'GrayCo\\'s own W-9 for GCs and customers who pay us: the CRM fills in the blank IRS form from the company settings and dates it the day it goes out — nothing to upload. Carries the tax ID — admins and the office open it.', kind: 'w9', expiry: false, access: 'office', shareGc: true, required: false });   /* patch OWNERDEC */"""),
    ("""  var d = bySlot(e.id), st = status(e), ed = canEdit();""",
     """  var d = bySlot(e.id), st = e.id === 'w9' ? null : status(e), ed = canEdit() && e.id !== 'w9';   /* patch OWNERDEC: GrayCo's W-9 is made by the CRM — no upload */"""),
    ("""    + (d ? btn('open-up', d.id, '👁 View / download') : (ed ? '' : '<span class="w">Not uploaded yet — ask the office.</span>'))
    + (e.id === 'w9' && W._gcW9 ? W._gcW9.rowButtons(!!d) : '')   /* patch W9AUTO: GrayCo's W-9 dated today */""",
     """    + (e.id === 'w9' ? '' : d ? btn('open-up', d.id, '👁 View / download') : (ed ? '' : '<span class="w">Not uploaded yet — ask the office.</span>'))
    + (e.id === 'w9' && W._gcW9 ? W._gcW9.rowButtons() : '')   /* patch W9AUTO + OWNERDEC: GrayCo's W-9, filled in and dated today */"""),
]
if os.path.exists(CD):
    cd = open(CD, encoding='utf-8').read()
    if 'patch OWNERDEC' not in cd:
        for o, n in CD_EDITS: cd = rep(cd, o, n, 'companydocs.js')
        open(CD, 'w', encoding='utf-8').write(cd)

# 1. the W9AUTO module: always the current tools/w9auto_client.js (idempotent: replaced only when it differs)
w9 = open(os.path.join(here, 'w9auto_client.js'), encoding='utf-8').read().strip()
OPEN = '<script id="gc-patch-w9auto">\n'
assert src.count(OPEN) == 1, ('OWNERDEC: the W9AUTO module block', src.count(OPEN))
a = src.index(OPEN) + len(OPEN); b = src.index('\n</script>', a)
if src[a:b] != w9:
    src = src[:a] + w9 + src[b:]
    print('OWNERDEC: W9AUTO module updated')

if MARK in src:
    open(path, 'w', encoding='utf-8').write(src)
    print('OWNERDEC: already patched'); sys.exit(0)

for o, n in CD_EDITS: src = rep(src, o, n)

# 1b. ⚙ Admin → Company info: the W-9 row and card — no upload
src = rep(src, """    { t: 'GrayCo\\u2019s signed W-9', d: 'Our own W-9 with the new address (' + window._gcCompanyAddress.config().next + '), signed — the copy GCs and the portal get. Kept in Company Documents (the blank IRS form ships with the CRM).', w: 'Company Documents → W-9', kind: 'embed', embed: 'w9' },""",
"""    { t: 'GrayCo\\u2019s W-9', d: 'Filled in by the CRM from the company settings (address ' + window._gcCompanyAddress.config().next + ') on the blank IRS form and dated the day it goes out — nothing to upload. The tax ID shows masked to the last 4.', w: 'Company Documents → W-9', kind: 'embed', embed: 'w9' },   /* patch OWNERDEC */""")
src = rep(src, """    var st9 = cd.w9 && cd.w9.stored;
    return '<div id="gc-adm-w9" class="w" style="color:#334155;margin-top:4px">' + (st9 ? chip(true, 'On file') + ' ' + esc(st9.name || 'W-9') + (st9.savedAt ? ' · ' + esc(new Date(st9.savedAt).toLocaleDateString()) : '') : chip(false, '', 'Not uploaded yet')) + '</div>'
      + '<div style="display:flex;gap:8px;margin-top:6px"><button type="button" class="gc-adm-btn" id="gc-adm-w9-up"' + (fnOf('_gcStoreCompanyDoc') ? '' : ' disabled') + '>' + (st9 ? 'Replace' : 'Upload') + ' signed W-9 (PDF)</button>'
      + '<button type="button" class="gc-adm-btn ghost" id="gc-adm-w9-open"' + (fnOf('_gcOpenCompanyDocuments') ? '' : ' disabled') + '>Company Documents</button>' + (W._gcW9 ? W._gcW9.buttons({}) : '') + '</div>';   /* patch W9AUTO */""",
"""    return '<div id="gc-adm-w9" class="w" style="color:#334155;margin-top:4px">' + (W._gcW9 ? W._gcW9.adminCard() : 'GrayCo’s W-9 is filled in by the CRM.') + '</div>'   /* patch OWNERDEC: no upload — the CRM fills the blank form */
      + '<div style="display:flex;gap:8px;margin-top:6px"><button type="button" class="gc-adm-btn ghost" id="gc-adm-w9-open"' + (fnOf('_gcOpenCompanyDocuments') ? '' : ' disabled') + '>Company Documents</button></div>';""")
src = rep(src, """  { id: 'adm_seed_w9_v1', label: 'Fill out and sign GrayCo\\u2019s W-9 with the new address (' + window._gcCompanyAddress.config().next + ') and upload it in Admin → Company info so it goes in the print pack and the sub/GC portal', assignees: OWNERS3,
    note: 'Admin → Admin settings → Company info → GrayCo’s signed W-9 → Upload. The blank form is in Company Documents.' },""",
"""  { id: 'adm_seed_w9_v1', label: 'Check GrayCo\\u2019s W-9 details once (Admin → Company info → GrayCo\\u2019s W-9 → 📝 W-9 details): the CRM fills in the blank IRS form itself with the new address (' + window._gcCompanyAddress.config().next + ') and today\\u2019s date', assignees: OWNERS3,
    note: 'Nothing to upload. Enter only what the card says is missing (the tax classification); the signature line stays blank until it is signed.' },   /* patch OWNERDEC */""")

src = rep(src, """p('GrayCo\\u2019s W-9 is the signed IRS form from 📁 Company documents → 🧾 Tax, dated today. Open it with""",
"""p('GrayCo\\u2019s W-9 is the blank IRS form filled in by the CRM from the company settings, dated today. Open it with""")
src = rep(src, """how: '⚙ Admin settings → 📄 Company documents → upload the COI, W-9, license and safety papers with their expiry dates.' }""",
"""how: '⚙ Admin settings → 📄 Company documents → upload the COI, license and safety papers with their expiry dates (GrayCo’s W-9 is filled in by the CRM — nothing to upload).' }   /* patch OWNERDEC */""")

# 2. the lead window: ✉️ E-mail from the CRM + the 🔕 badges / switches; the e-mail list refreshed after a send
src = rep(src, """    + (c.email && W._gcW9 ? W._gcW9.leadButton(l, c) : '')   /* patch W9AUTO */""",
"""    + (c.email && W._gcW9 ? W._gcW9.leadButton(l, c) : '')   /* patch W9AUTO */
    + (c.email && W._gcOwnerDec ? W._gcOwnerDec.leadMailButton(l, c) : '')   /* patch OWNERDEC: the lead's reply comes back onto the lead */
    + (W._gcContactPref ? W._gcContactPref.slot({ kind: 'lead', id: s(l.id), name: s(c.name) || s(l.name || l.title), email: s(c.email), phone: s(c.phone) }) : '')   /* patch OWNERDEC: 🔕 */""")
src = rep(src, """function llContacted(id, list){""", """W._gcLLFetch = function(id){ llFetch(id, true); };   /* patch OWNERDEC: after ✉️ E-mail from the CRM */
function llContacted(id, list){""")

# 3. ⏸ Data entry ends Jan 1
src = rep(src, """STATE = { known: true, paused: !!o.paused, flag: o.flag || { on: false }, why: s(o.why), at: Date.now() }; paint(); }""",
"""STATE = { known: true, paused: !!o.paused, flag: o.flag || { on: false }, why: s(o.why), at: Date.now(), ends: o.ended ? '' : s(o.endsLabel || 'Jan 1') }; paint(); }   /* patch OWNERDEC: it ends by itself */""")
src = rep(src, """  var tip = 'Data-entry mode: nothing is sent to customers, subs or GCs. ' +""",
"""  var tip = (STATE.ends !== '' ? 'Data entry ends ' + (STATE.ends || 'Jan 1') + ' (12:00 AM Central — customer automations resume by themselves). ' : '') + 'Data-entry mode: nothing is sent to customers, subs or GCs. ' +   /* patch OWNERDEC */""")
src = rep(src, """  var html = '\\u23f8 Data entry is off';""",
"""  var html = '\\u23f8 Data entry is off' + (STATE.ends !== '' ? ' \\u00b7 ends ' + esc(STATE.ends || 'Jan 1') : '');   /* patch OWNERDEC: "Data entry ends Jan 1" */""")

# 4. DOCUNIFY: invoices it creates are reminded when past due (through ✅ Approvals)
src = rep(src, """noSend: true };   /* the paper was issued outside the CRM: never e-mailed / reminded by itself (a person sends from 💰 Invoices) */""",
"""noSend: true };   /* the paper was issued outside the CRM: never e-mailed by itself (a person sends from 💰 Invoices); past-due reminders still go on ✅ Approvals (patch OWNERDEC, _lib/auto-ar.js docMade) */""")

# 5. Customer 360 contacts: 🔕 badges / switches on each contact
src = rep(src, """p.email ? '<a href="mailto:' + esc(p.email) + '">' + esc(p.email) + '</a>' : ''].filter(Boolean).join(' · ') + '</div></div>'""",
"""p.email ? '<a href="mailto:' + esc(p.email) + '">' + esc(p.email) + '</a>' : ''].filter(Boolean).join(' · ') + '</div>' + (W._gcContactPref ? W._gcContactPref.slot({ kind: i ? 'contact' : 'customer', id: i ? s(c.id || name) + ':' + s(p.email || p.phone || i) : s(c.id || name), name: s(p.name) || name, email: s(p.email), phone: s(p.phone) }) : '') + '</div>'   /* patch OWNERDEC: 🔕 */""")

mod = open(os.path.join(here, 'ownerdec_client.js'), encoding='utf-8').read().strip()
src = src.rstrip('\n') + '\n<script id="gc-patch-ownerdec">\n' + mod + '\n</script>\n'
open(path, 'w', encoding='utf-8').write(src)
print('OWNERDEC: patched')
