#!/usr/bin/env python3
"""patch PAYMARK (12/24): an online payment's "booked" mark on an invoice (onlinePays) is never replaced by an older list of marks, and a page that finds the
   payment row already on the invoice does not book it again. The rule itself: /onesource-core.js (onlineIds, onlineBooked).
   Changes index.html and tools/acctstick_tail.js (the block's source). A second run says "already patched"."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(here); MARK = 'patch PAYMARK'
def swap(t, a, b, what):
    if t.count(a) != 1: sys.exit('PAYMARK: %s: %d places instead of 1: %s' % (what, t.count(a), a[:90]))
    return t.replace(a, b)
STICK = [("    if (s(E.at) > top) top = s(E.at);\n    if (E.del) {", "    if (f === 'onlinePays' && L === 'invs') return;   /* patch PAYMARK: marks are only added (the join in payFix), never set back to an older list */\n    if (s(E.at) > top) top = s(E.at);\n    if (E.del) {")]
INDEX = [("      if (arr(inv.onlinePays).map(String).indexOf(String(e.id)) > -1) { done[e.id] = nowIso(); return; }   /* another computer booked it */",
          "      if ((Array.isArray(inv.onlinePays) ? inv.onlinePays : []).map(String).indexOf(String(e.id)) > -1 || (window.GCOneSrc && window.GCOneSrc.inv && window.GCOneSrc.inv.onlineBooked && window.GCOneSrc.inv.onlineBooked(inv, e.id))) { done[e.id] = nowIso(); return; }   /* another computer booked it · patch PAYMARK: its row on the invoice is the proof too */"),
         ("n.onlinePays = arr(x.onlinePays).map(String).concat([String(e.id)]);", "n.onlinePays = (Array.isArray(x.onlinePays) ? x.onlinePays : []).map(String).concat([String(e.id)]);")]
def main():
    p = os.path.join(root, 'index.html'); t = open(p, encoding='utf-8', newline='').read(); q = os.path.join(here, 'acctstick_tail.js')
    if MARK in t: print('already patched'); return
    i = t.index('>', t.index('<script id="gc-patch-acctstick">')) + 1; e = t.index('</script>', i); b = t[i:e]
    for x, y in STICK: b = swap(b, x, y, 'decisions block')
    t = t[:i] + b + t[e:]
    for x, y in INDEX: t = swap(t, x, y, 'index')
    open(p, 'w', encoding='utf-8', newline='').write(t); open(q, 'w', encoding='utf-8', newline='').write(b.strip('\n') + '\n'); print('patched')
main()
