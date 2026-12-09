#!/usr/bin/env python3
"""patch PUBSWEEP — for the LIVE website's own repository (grayco-cs/grayco-website; grayco-cs.com is deployed from it, not from this
repo's website/ folder). Run inside a checkout of it:  python3 /path/to/graycocrm1/tools/pubsweep_website_fix.py
Idempotent. It makes the site say 5792 Ferguson Road, Bartlett, TN 38134 (Google's JSON-LD, the built-in content, the page title of
/contact, the Bartlett landing page, the newsletter page footer), shows content saved in the editor before the move with the new
address (fixOldAddress), and stops the data/content.json 404 (a console error on every live page)."""
import os, sys
NEW = '5792 Ferguson Road, Bartlett, TN 38134'
def edit(path, pairs):
    if not os.path.exists(path): print('skip (missing) ' + path); return
    t = open(path, encoding='utf-8').read(); n0 = t
    for old, new in pairs: t = t.replace(old, new)
    if t != n0: open(path, 'w', encoding='utf-8').write(t); print('patched ' + path)
    else: print('already patched ' + path)
FIX = ("  if (data && data.hero) { CONTENT = Object.assign(JSON.parse(JSON.stringify(DEFAULT_CONTENT)), fixOldAddress(data)); render(); }\n}\n"
       "/* GrayCo's office is 5792 Ferguson Rd, Bartlett, TN 38134. Content saved in the editor before the move still says the\n"
       "   old address — it is shown (and saved again from the editor) with the new one. */\n"
       "function fixOldAddress(d){\n  try {\n    return JSON.parse(JSON.stringify(d)\n"
       "      .replace(/(?:4007 Broadway|5796 Ferguson) R(?:oa)?d\\.?,? Bartlett,? TN 3813[45]/g, '5792 Ferguson Road, Bartlett, TN 38134')\n"
       "      .replace(/\\b(?:4007 Broadway|5796 Ferguson) R(oa)?d\\b/g, '5792 Ferguson Road')\n"
       "      .replace(/\\bon Broadway Road in Bartlett\\b/g, 'on Ferguson Road in Bartlett'));\n  } catch (e) { return d; }\n}")
CJ = "  try { const r = await fetch('/data/content.json', {cache:'no-store'}); if (r.ok) data = await r.json(); } catch(e){}\n"
edit('index.html', [
    ('"streetAddress": "4007 Broadway Road", "addressLocality": "Bartlett", "addressRegion": "TN", "postalCode": "38135"',
     '"streetAddress": "5792 Ferguson Road", "addressLocality": "Bartlett", "addressRegion": "TN", "postalCode": "38134"'),
    ('4007 Broadway Road, Bartlett, TN 38135', NEW),
    ('"GrayCo is headquartered on Broadway Road in Bartlett.', '"GrayCo is headquartered on Ferguson Road in Bartlett.'),
    ("  if (data && data.hero) { CONTENT = Object.assign(JSON.parse(JSON.stringify(DEFAULT_CONTENT)), data); render(); }\n}", FIX),
    (CJ, "  /* data/content.json exists only in an artifact preview — on the live site it was a 404 (a console error) on every page */\n"
         "  if (!liveSite()) { try { const r = await fetch('/data/content.json', {cache:'no-store'}); if (r.ok) data = await r.json(); } catch(e){} }\n")])
edit('posts/index.html', [('4007 Broadway Rd, Bartlett, TN 38135', '5792 Ferguson Rd, Bartlett, TN 38134')])
edit('landing/pages.mjs', [('headquartered on Broadway Road', 'headquartered on Ferguson Road'), ('based at 4007 Broadway Road in Bartlett', 'based at 5792 Ferguson Road in Bartlett')])
t = open('index.html', encoding='utf-8').read() if os.path.exists('index.html') else ''
left = [l for l in t.split('\n') if ('4007 Broadway' in l or '38135' in l) and 'replace(' not in l]
print('old address left in index.html: %d line(s)' % len(left)); sys.exit(1 if left else 0)
