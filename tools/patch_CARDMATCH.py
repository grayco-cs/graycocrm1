#!/usr/bin/env python3
"""patch CARDMATCH (owner 12/19: "Match expenses from credit cards and bank etc with amounts not receipts in accounts and on cards").

tools/cardmatch.js (put on the page between CARDMATCH markers, refreshed when the file changed):
  • every company card / bank charge is matched to a receipt by amount (exact, or a tip / tax over the receipt), date (±3 days)
    and store name; manual links and a receipt added to the charge count as matched;
  • Accounting → the money tools row gets "💳 Charges with no receipt (N)" (Admin / Office / owner only): charges with no receipt
    (card or account, date, store, amount, card holder, a "Match to receipt" picker, "📷 Add receipt") and the other way round,
    receipts with no charge. Local only: no texting, no new home-screen flags, nothing new sent to the cloud on a timer.

Idempotent: a second run prints "already patched".
  python3 tools/patch_CARDMATCH.py [index.html]
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
if os.path.isdir(path): path = os.path.join(path, 'index.html')
OPEN = '<script id="gc-patch-cardmatch">'
CLOSE = '</script><!-- /CARDMATCH -->'

src = open(path, encoding='utf-8').read()
orig = src
js = open(os.path.join(HERE, 'cardmatch.js'), encoding='utf-8').read().rstrip('\n')
block = OPEN + '\n' + js + '\n' + CLOSE
i = src.find(OPEN)
if i < 0:
    src = src.rstrip('\n') + '\n' + block + '\n'
else:
    j = src.find(CLOSE, i)
    if j < 0: raise SystemExit('CARDMATCH: block end missing')
    if src[i:j + len(CLOSE)] != block: src = src[:i] + block + src[j + len(CLOSE):]
if src.count(OPEN) != 1: raise SystemExit('CARDMATCH: block found %d times' % src.count(OPEN))
if src != orig:
    open(path, 'w', encoding='utf-8').write(src); print('CARDMATCH: patched')
else:
    print('CARDMATCH: already patched')
