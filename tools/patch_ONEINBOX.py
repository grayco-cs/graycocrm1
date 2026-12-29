#!/usr/bin/env python3
"""patch ONEINBOX (12/29): the Approvals page has every card itself, by type, so the button to the older second inbox goes (it also held a one-tap
"Approve all low-risk" that sent messages to customers; _lib/apprinbox.js refuses those now). Test: test_APPRINBOX.mjs. A second run says "already patched"."""
import pathlib
h = pathlib.Path(__file__).resolve().parent.parent / 'index.html'; x = h.read_text()
B = '<button type="button" class="apx-b go" data-gc-inbox-open="1" style="margin:4px 0 6px">📥 Open the Approvals inbox</button>'
if B in x: h.write_text(x.replace(B, '')); print('ONEINBOX: patched')
else: print('ONEINBOX: already patched')
