#!/usr/bin/env python3
"""patch AUTOREGSYNC: index.html carries netlify/functions/_lib/automations.js word for word between the AUTOREG markers. Re-run after any change to it."""
import pathlib, re
R = pathlib.Path(__file__).resolve().parent.parent
a = (R / 'netlify/functions/_lib/automations.js').read_text(); h = R / 'index.html'; x = h.read_text()
m = re.search(r'/\* AUTOREG-BEGIN \*/\n([\s\S]*?)/\* AUTOREG-END \*/', x)
if m.group(1) == a: print('AUTOREGSYNC: already in sync')
else: h.write_text(x[:m.start(1)] + a + x[m.end(1):]); print('AUTOREGSYNC: synced')
