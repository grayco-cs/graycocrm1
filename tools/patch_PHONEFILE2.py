#!/usr/bin/env python3
"""patch PHONEFILE2 (owner 12/19: "And be able to read crinkled up receipts too").

tools/receiptread.js (put on the page between RECEIPTREAD markers, after PHONEFILE, refreshed when the file changed): before a receipt
is read, the picture is turned upright (EXIF), made at most 2000 px, grey, its contrast stretched and a dim one brightened; the receipt
form gets a confidence for each box (window._gcPhoneFile.confOf).

Marker-tagged edits in the CRM's receipt reader (window._gcAUTAI.readReceipt, the one every receipt photo goes through):
  • the picture is prepared first (window._gcReceiptPrep) and read as it is (not shrunk a second time);
  • the reader is asked for its best reading of a crumpled / tilted / dim / torn receipt, a confidence for each field, and never to
    invent a total (null when the TOTAL line cannot be read);
  • a total that is not a positive number comes back as null (never 0 or a made-up sum).

Idempotent: a second run prints "already patched".
  python3 tools/patch_PHONEFILE2.py [index.html]
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
if os.path.isdir(path): path = os.path.join(path, 'index.html')
OPEN = '<script id="gc-patch-receiptread">'
CLOSE = '</script><!-- /RECEIPTREAD -->'
AFTER = '</script><!-- /PHONEFILE -->'
M = '/*PHONEFILE2*/'

src = open(path, encoding='utf-8').read()
orig = src
if AFTER not in src: raise SystemExit('PHONEFILE2: run tools/patch_PHONEFILE.py first')

EDITS = [
  ("function readReceipt(file){\n  return new Promise(function(res, rej){ var fr = new FileReader(); fr.onload",
   "function readReceipt(file){ " + M + "\n  return Promise.resolve(W._gcReceiptPrep ? W._gcReceiptPrep(file) : file).then(null, function(){ return file; }).then(function(f0){ file = f0 || file;\n"
   "  return new Promise(function(res, rej){ var fr = new FileReader(); if (file && file.__gcPrepped) fr.__gcRaw = true; fr.onload"),
  ("        return o;\n      });\n  });\n}\nvar RCPT = null;",
   "        if (o && typeof o === 'object' && !(parseFloat(o.total) > 0)) o.total = null;   /* PHONEFILE2: never a made-up total */\n"
   "        return o;\n      });\n  }); });\n}\nvar RCPT = null;"),
  ("Use null for anything not printed; never guess.' }];",
   "Use null for anything not printed. The photo may be crumpled, folded, torn, tilted, sideways, upside down, faded or dim: give your best reading of each field, and say how sure you are of each in \"confidence\":{\"vendor\":\"high|medium|low\",\"date\":\"high|medium|low\",\"total\":\"high|medium|low\",\"tax\":\"high|medium|low\",\"lineItems\":\"high|medium|low\"} (low = a best guess from a hard-to-read spot). NEVER invent a total: if the TOTAL / AMOUNT DUE line cannot be read, total is null (do not add up the items to make one).' }];   " + M),
]
for old, new in EDITS:
    if new in src: continue
    n = src.count(old)
    if n != 1: raise SystemExit('PHONEFILE2: anchor found %d times: %r' % (n, old[:80]))
    src = src.replace(old, new)

js = open(os.path.join(HERE, 'receiptread.js'), encoding='utf-8').read().rstrip('\n')
if '</script' in js.lower(): raise SystemExit('PHONEFILE2: receiptread.js holds </script>')
block = OPEN + '\n' + js + '\n' + CLOSE
i = src.find(OPEN)
if i < 0:
    k = src.find(AFTER) + len(AFTER)
    src = src[:k] + '\n' + block + src[k:]
else:
    j = src.find(CLOSE, i)
    if j < 0: raise SystemExit('PHONEFILE2: block end missing')
    if src[i:j + len(CLOSE)] != block: src = src[:i] + block + src[j + len(CLOSE):]
if src.count(OPEN) != 1: raise SystemExit('PHONEFILE2: block found %d times' % src.count(OPEN))

if src != orig:
    open(path, 'w', encoding='utf-8').write(src); print('PHONEFILE2: patched')
else:
    print('PHONEFILE2: already patched')
