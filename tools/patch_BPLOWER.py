#!/usr/bin/env python3
"""patch BPLOWER (owner 12/3): move the job page's 📐 Plan sets (big files) card from above the tabs to just under the open tab's content ("under the main table")."""
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
s = open(p, encoding='utf-8').read()
old = "  if (strip && strip.parentElement && strip.parentElement.parentNode) return { before: strip.parentElement };\n"
new = ("  if (strip && strip.parentElement && strip.parentElement.parentNode) { /* patch BPLOWER: under the open tab's content (owner 12/3) */\n"
       "    var tc = strip.parentElement.nextElementSibling; while (tc && tc.id === 'gc-bp-card') tc = tc.nextElementSibling;\n"
       "    return tc ? { after: tc } : { before: strip.parentElement }; }\n")
assert s.count(old) == 1, 'anchor'
s = s.replace(old, new)
open(p, 'w', encoding='utf-8').write(s)
print('BPLOWER: patched')
