#!/usr/bin/env python3
"""patch WELCOMEPROFILE — the new hire's welcome text carries their first sign-in + "Finish your profile" link, and the staff
send it from the Employees row (owner 12/10: "When you send your first Welcome to GrayCo text to a new hire, have them fill out
info about their profile." / "Can I send the text and the new hire gets the new text?" / "That text also links them to the CRM and
logs them in, makes them make a password, and shows them how to make it an app on their phone.")

  python3 tools/patch_WELCOMEPROFILE.py [repo-dir]

The server side is in netlify/functions/_lib/hireprof.js, hire-profile.js, smsalert.welcome and texts.js ?nprefs=1&welcome=1;
the new hire's page is /hire-profile.html (crm.webmanifest + crm-icon-*.png make the CRM installable). In index.html:
  1. a new block (tools/welcomeprofile_block.js) at the end: "📱 Send welcome text" (preview → Send now / Send at 7 AM, ↻ Resend,
     "add a cell first") and the "✅ Profile done" / "⏳ Waiting on profile" chips on ⚙ Admin → 👤 Employees rows (admins and the
     office, by role);
  2. 👁 Profile → 🔔 card's 📨 Send welcome text opens the same preview (inline);
  3. PEOPLEKEEP's typed fields: + the profile fields the server stamps (speaksEs, personalEmail, bootSize, languages, ppeNeeds,
     hasDL, certCards, wpSentAt, wpDoneAt) — an older copy never blanks or rolls them back;
  4. ✏️ EDIT / Create Employee: "Speaks Spanish" (yes / no), stamped like the other typed fields;
  5. the CRM's manifest: /crm.webmanifest (name, start_url /, icons) instead of the icon-less data: manifest.
Each anchor must occur exactly once; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.join(HERE, '..')
MARK = '__GC_PATCH_WELCOMEPROFILE__'
P_HTML = os.path.join(ROOT, 'index.html')
BLOCK = open(os.path.join(HERE, 'welcomeprofile_block.js'), encoding='utf-8').read()
assert MARK in BLOCK

html = open(P_HTML, encoding='utf-8').read()
if MARK in html:
    print('already patched')
    sys.exit(0)
assert '__GC_PATCH_PEOPLEKEEP__' in html, 'needs PEOPLEKEEP first (tools/patch_PEOPLEKEEP.py)'


def rep(text, old, new, what):
    n = text.count(old)
    assert n == 1, (what, n)
    return text.replace(old, new)


MORE = ", 'speaksEs', 'personalEmail', 'bootSize', 'languages', 'ppeNeeds', 'hasDL', 'certCards', 'wpSentAt', 'wpDoneAt'"
# 3. PEOPLEKEEP: the new typed fields
html = rep(html, "'aka', 'vehicle', 'vehiclePlate', 'shirtSize', 'certs', 'hireDate'];",
           "'aka', 'vehicle', 'vehiclePlate', 'shirtSize', 'certs', 'hireDate'" + MORE + "];   /* + WELCOMEPROFILE */", 'peoplekeep fields')
html = rep(html, "shirtSize: 1, certs: 1, hireDate: 1 };",
           "shirtSize: 1, certs: 1, hireDate: 1, speaksEs: 1, personalEmail: 1, bootSize: 1, languages: 1, ppeNeeds: 1, hasDL: 1, certCards: 1, wpSentAt: 1, wpDoneAt: 1 };   /* + WELCOMEPROFILE */",
           'peoplekeep typed')

# 4. ✏️ EDIT / Create Employee: Speaks Spanish
html = rep(html, 'vehiclePlate:"",certs:"",shirtSize:"",notes:"",photo:""}', 'vehiclePlate:"",certs:"",shirtSize:"",speaksEs:"",notes:"",photo:""}', 'edit form defaults')
html = rep(html, 'certs:K.certs,shirtSize:K.shirtSize,', 'certs:K.certs,shirtSize:K.shirtSize,speaksEs:K.speaksEs||"",/* WELCOMEPROFILE */', 'edit form save')
html = rep(html, 'placeholder:"OSHA 30, EPA Lead, CDL..."})}),e.jsx("div",{}),',
           'placeholder:"OSHA 30, EPA Lead, CDL..."})}),e.jsx(re,{l:"Speaks Spanish",children:e.jsxs("select",{style:R,"data-gc-speakses":"1",value:K.speaksEs||"",onChange:Te=>$e({...K,speaksEs:Te.target.value}),children:[e.jsx("option",{value:"",children:"—"}),e.jsx("option",{value:"yes",children:"Yes — show the Español / English button"}),e.jsx("option",{value:"no",children:"No"})]})})/* WELCOMEPROFILE */,',
           'edit form field')

# 2. 👁 Profile → 🔔 card: the 📨 button opens the preview
html = rep(html, "    if (go === 'welcome') {",
           "    if (go === 'welcome' && W._gcWelcomeUI) { W._gcWelcomeUI.inline(b.parentNode, { email: o.email, name: o.name }); return; }   /* WELCOMEPROFILE: preview first */\n    if (go === 'welcome') {",
           'notifyprof welcome')

# 5. the manifest
i = html.index('<link rel="manifest" href="data:application/json;base64,')
j = html.index('>', i) + 1
assert html.count('<link rel="manifest" href="data:application/json;base64,') == 1
html = html[:i] + '<link rel="manifest" href="/crm.webmanifest"><!-- WELCOMEPROFILE: name, start_url /, icons (installable) -->' + html[j:]

# 1. the block, at the end
html = html.rstrip('\n') + '\n' + BLOCK.rstrip('\n') + '\n'

open(P_HTML, 'w', encoding='utf-8').write(html)
print('patched WELCOMEPROFILE')
