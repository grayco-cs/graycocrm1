#!/usr/bin/env python3
"""patch MANUALBID (owner 12/3) — "neded to be able to add manuel bids here so i can estimate better, make sure it works together".
The bid site's Activity card per sub gets ＋ Enter bid (and ＋ a sub not listed); those bids are stored by subportal.js exactly like a portal
bid (source 'manual', enteredBy), so bid-hub.js lists them in the CRM's 📨 Bids (compare / ➕ Add to estimate / 🏆 Award / AWARDSUB) as
before. This is the CRM side:
  · 📨 Bids "Came in" cell: for a bid entered by hand — who entered it, when / how it was received, and "✎ edited n×" (its history is on
    the bid site)
  · 🏆 Award sheet: the "✉️ E-mail <sub> the award" box starts UNticked for a bid entered by hand (GrayCo never e-mails such a sub by
    itself; ticking it still sends — bid-hub only mails a manual bid when mail is true)
A withdrawn manual bid is left out by bid-hub (never deleted). Each anchor once; idempotent."""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '/* patch MANUALBID */'
if MARK in src:
    print('already patched'); sys.exit(0)
EDITS = [
  ("+ '<td class=\"mut\">' + src[0] + ' ' + esc(src[1]) + (b.at ? '<br>' + esc(when(b.at)) : '')",
   "+ '<td class=\"mut\">' + src[0] + ' ' + esc(src[1]) + (b.at ? '<br>' + esc(when(b.at)) : '')"
   " + (b.source === 'manual' ? '<div data-be-manual=\"' + esc(k) + '\">' + (b.enteredBy ? 'by ' + esc(b.enteredBy) : '') + (b.receivedVia ? ' · got by ' + esc(b.receivedVia) : '') + (b.edited ? ' · ✎ edited ' + esc(b.edited) + '×' : '') + '</div>' : '') " + MARK),
  ("'<label class=\"ck\"><input type=\"checkbox\" data-be-mail checked> <span>✉️ E-mail ' + esc(coName(b)) + ' the award'",
   "'<label class=\"ck\"><input type=\"checkbox\" data-be-mail' + (b.source === 'manual' ? '' : ' checked') + '> <span>✉️ E-mail ' + esc(coName(b)) + ' the award' + (b.source === 'manual' ? ' <span class=\"mut\" data-be-manualmail>(entered by GrayCo — off unless you tick it)</span>' : '') " + MARK + " + ''"),
]
for a, _ in EDITS:
    assert src.count(a) == 1, ('anchor count != 1', a[:70], src.count(a))
for a, b in EDITS:
    src = src.replace(a, b)
open(path, 'w', encoding='utf-8').write(src)
print('patched', len(EDITS))
