#!/usr/bin/env python3
"""Idempotent patch LEADSPAM (owner 12/11): the page runs the same Sales & spam rules as the server.

netlify/functions/_lib/salesguard.js holds the rules between RULES-BEGIN and RULES-END (patch SALESBLOCK); the page
(gc-patch-salesblock) carries a verbatim copy. LEADSPAM added pitch rules to the server copy (SEO / web design /
"I reviewed your website" / rank on Google / app development / funding / "N more leads a month" / "business owner",
a free e-mail with no project named), so the copy here is replaced with it. The held items read
"🚫 Sales pitch / spam" and the screened list is "🚫 Spam / solicitations" (Admin / Office; "Not spam" restores)."""
import sys, os
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
HERE = os.path.dirname(os.path.abspath(__file__))
t = open(p, encoding='utf-8').read()
g = open(os.path.join(HERE, '..', 'netlify', 'functions', '_lib', 'salesguard.js'), encoding='utf-8').read()
B, E = '/* RULES-BEGIN', '/* RULES-END */'
rules = g[g.index(B):g.index(E) + len(E)]
MARK = '/* patch LEADSPAM: free / personal mail providers'
if MARK in t and rules in t:
    print('LEADSPAM: already patched'); sys.exit(0)
assert t.count(B) == 1 and t.count(E) == 1, 'LEADSPAM: rules block count'
i, j = t.index(B), t.index(E) + len(E)
t = t[:i] + rules + t[j:]
def once(old, new):
    global t
    if new in t: return
    assert t.count(old) == 1, ('LEADSPAM anchor', old[:80])
    t = t.replace(old, new)
once("+ '<div class=\"gcsb-why\">🧹 ' + esc(x.why) + '</div>",
     "+ '<div class=\"gcsb-why\">' + (x.kind === 'sales' ? '🚫 Sales pitch / spam — ' : '🧹 ') + esc(x.why) + '</div>")
once("🔒 Screened out: <b>", "🚫 Spam / solicitations: <b>")
open(p, 'w', encoding='utf-8').write(t); print('LEADSPAM: patched')
