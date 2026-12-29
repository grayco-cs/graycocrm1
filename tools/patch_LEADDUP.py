#!/usr/bin/env python3
"""patch LEADDUP (owner 12/29: "Leads 181 … something isn't right"): the Leads page shows Admins the leads that were joined by mistake, and an open lead
its quiet "Maybe the same as …" line. The code is /leadjoin.js, the rule /dupes-core.js. Idempotent."""
import os, sys
P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'index.html')
t = open(P, encoding='utf-8', newline='').read(); n = 0
for a, b in [
 ('<script src="nodupes.js"></script>', '<script src="nodupes.js"></script><script src="leadjoin.js"></script>'),
 ("""    + '<div class="gcl-body gcl-hide-rso">' + (out""", """    + (W._gcLeadJoin && W._gcLeadJoin.line ? W._gcLeadJoin.line() : '')   /* patch LEADDUP: leads joined by mistake (Admins) */\n    + '<div class="gcl-body gcl-hide-rso">' + (out"""),
 ("  return hd + wonNext(l)\n", "  return hd + wonNext(l)\n    + (W._gcLeadJoin && W._gcLeadJoin.quiet ? W._gcLeadJoin.quiet(l) : '')   /* patch LEADDUP: maybe the same as … */\n"),
 ("if (x.classList.contains('gcl-wonnext') /* patch WONNEXT: always in sight */", "if (x.hasAttribute('data-lj-quiet') /* patch LEADDUP */ || x.classList.contains('gcl-wonnext') /* patch WONNEXT: always in sight */"),
]:
    if b in t: continue
    if t.count(a) != 1: sys.exit('LEADDUP: found %d times: %s' % (t.count(a), a[:60]))
    t = t.replace(a, b); n += 1
if n: open(P, 'w', encoding='utf-8', newline='').write(t); print('LEADDUP patched (%d)' % n)
else: print('LEADDUP already patched')
# the drawer block's word-for-word copy
if len(sys.argv) < 2:
    C = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'leadpage_block.js'); c = open(C, encoding='utf-8', newline='').read()
    a = "if (x.classList.contains('gcl-wonnext') /* patch WONNEXT"; b = "if (x.hasAttribute('data-lj-quiet') /* patch LEADDUP */ || x.classList.contains('gcl-wonnext') /* patch WONNEXT"
    if b not in c and c.count(a) == 1: open(C, 'w', encoding='utf-8', newline='').write(c.replace(a, b)); print('copy patched')
