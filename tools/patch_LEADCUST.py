#!/usr/bin/env python3
"""patch LEADCUST (12/23): a job made from a lead takes the lead's CUSTOMER (lead.client). Three places that make the job looked at contact names
only and fell back to the lead's own name ("Mine Sample Porch"), so the portal, texts and proposals would greet the job. Never "GrayCo".
Changes index.html and any tools/*.js word-for-word copy that carries the same line. Idempotent."""
import glob, os, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); n = 0
C = "(l && !/^gray\\s*co\\b/i.test(s(l.client)) ? s(l.client) : '')"
PAIRS = [
 ("client: s(e.client) || s(l && (l.contact || l.name)),", "client: s(e.client) || " + C + " || s(l && (l.contact || l.name)),   /* patch LEADCUST */"),
 ("client: s(e.client) || s(l && (l.contactName || l.name)),", "client: s(e.client) || " + C + " || s(l && (l.contactName || l.name)),   /* patch LEADCUST */"),
 ("|| (/^gray\\s*co\\b/i.test(s(lead.owner)) ? '' : lead.owner) || lead.contactName || lead.name,", "|| (/^gray\\s*co\\b/i.test(s(lead.owner)) ? '' : lead.owner) || (/^gray\\s*co\\b/i.test(s(lead.client)) ? '' : s(lead.client)) || lead.contactName || lead.name,   /* patch LEADCUST */"),
]
for p in [os.path.join(R, 'index.html')] + sorted(glob.glob(os.path.join(R, 'tools', '*.js'))):
    t = open(p, encoding='utf-8', newline='').read(); t0 = t; main = p.endswith('index.html')
    for a, b in PAIRS:
        if b in t: continue
        k = t.count(a)
        if main and k != 1: sys.exit('LEADCUST: %d spots for %s' % (k, a[:50]))
        if k: t = t.replace(a, b); n += 1
    if t != t0: open(p, 'w', encoding='utf-8', newline='').write(t)
print('LEADCUST patched (%d)' % n if n else 'LEADCUST already patched')
