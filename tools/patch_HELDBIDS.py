#!/usr/bin/env python3
"""patch HELDBIDS: held bids@/leads@ e-mails from new senders show on the Leads page (admins). Idempotent."""
import os, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); n = 0
def rd(p): return open(os.path.join(R, p), encoding='utf-8', newline='').read()
def wr(p, t): open(os.path.join(R, p), 'w', encoding='utf-8', newline='').write(t)
def once(t, a, b, what):
    global n
    if b in t: return t
    if t.count(a) != 1: sys.exit('HELDBIDS: %s found %d times' % (what, t.count(a)))
    n += 1; return t.replace(a, b)
HUB_A = "      + '<div class=\"gclu-counts gcl-hide-rso\">'\n"
HUB_B = "      + (window._gcHeldBids ? window._gcHeldBids.html() : '')   /* patch HELDBIDS */\n" + HUB_A
t = rd('index.html'); blk = rd('tools/heldbids.js').strip()
if 'id="gc-patch-heldbids"' in t:
    i = t.index('<script id="gc-patch-heldbids">'); e = t.index('</script>', i) + 9
    if t[i:e] != blk: t = t[:i] + blk + t[e:]; n += 1
else:
    i = t.rfind('</script>')
    if i < 0 or len(t) - i > 4000: sys.exit('HELDBIDS: end of the page not found')
    i += 9; t = t[:i] + '\n' + blk + t[i:]; n += 1
t = once(t, HUB_A, HUB_B, 'the count boxes')
t = once(t, "    lastErr = '';\n    /* patch INBOXCHEAP */", "    try { if (window._gcHeldBids && Array.isArray(j.held)) window._gcHeldBids.set(j.held); } catch (e) {}   /* patch HELDBIDS */\n    lastErr = '';\n    /* patch INBOXCHEAP */", 'the inbox load')
h = once(rd('tools/leadsui_hub.js'), HUB_A, HUB_B, 'leadsui_hub.js')
if n: wr('index.html', t); wr('tools/leadsui_hub.js', h); print('HELDBIDS patched (%d)' % n)
else: print('HELDBIDS already patched')
