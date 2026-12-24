#!/usr/bin/env python3
"""patch PERSONWALL (12/24) — the CRM page's part: "Sent by the CRM" shows a message that the daily limit per person stopped as
"Not sent, daily limit reached" (it said "Sent"), and the list can be filtered by it. The rest is netlify/functions/_lib/personwall.js.
  python3 tools/patch_PERSONWALL.py [index.html]      a second run says "already patched"."""
import os, sys
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'index.html')
R = [("  if (r.status === 'failed') return '<span class=\"gc-sl-c bad\">Failed</span>';\n",
      "  if (/^not sent/.test(r.status)) return '<span class=\"gc-sl-c bad\">Not sent, daily limit reached</span>';   /* patch PERSONWALL */\n  if (/^failed/.test(r.status)) return '<span class=\"gc-sl-c bad\">Failed</span>';\n"),
     ("['paused', '⏸ Paused'], ['failed', 'Failed']].map(", "['paused', '⏸ Paused'], ['not sent, daily limit reached', 'Not sent, daily limit reached'], ['failed', 'Failed']].map(")]
t = open(path, encoding='utf-8').read()
if all(b in t for a, b in R):
    print('already patched'); sys.exit(0)
for a, b in R:
    assert t.count(a) == 1, 'anchor found %d times: %s' % (t.count(a), a[:60])
    t = t.replace(a, b)
open(path, 'w', encoding='utf-8').write(t)
print('PERSONWALL: patched ' + path)
