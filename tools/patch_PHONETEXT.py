#!/usr/bin/env python3
"""patch PHONETEXT — tap a phone number in the staff CRM → 📞 Call · 💬 Text from GrayCo number · 📋 Copy (owner 12/14: "if I click
the phone I should be able to text them from our texting number").

  python3 tools/patch_PHONETEXT.py [index.html]

Loads /phonetext-core.js (pure helpers, also used by netlify/functions/texts.js) and /phonetext.js (the menu + the compose box; one
capture-phase click listener on tel: / sms: links, staff only). Server side: texts.js ?phonetext=1 + send { manual: true } (no change
here). A re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '<!-- patch PHONETEXT: phone links: 📞 Call · 💬 Text from GrayCo number · 📋 Copy -->'   # the words are inside the note (as text after it they showed at the bottom of the page)
if 'patch PHONETEXT' in src:
    print('already patched'); sys.exit(0)
anchor = '<script src="filedl.js" defer></script>   <!-- patch FILEDL: job file rows open / download whatever their record shape -->'
if src.count(anchor) != 1:
    anchor = '<script src="filedl.js" defer></script>'
assert src.count(anchor) == 1, src.count(anchor)
add = ('\n<script src="phonetext-core.js"></script>\n<script src="phonetext.js" defer></script>   ' + MARK)
src = src.replace(anchor, anchor + add)
open(path, 'w', encoding='utf-8').write(src)
print('patched PHONETEXT')
