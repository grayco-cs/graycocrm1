#!/usr/bin/env python3
"""Idempotent. PORTALLEAD (owner 12/22: "when customers with portals request work it automatically goes to lead text"): a request from a
customer's portal is a customer lead, never a bid invite (a property manager's / commercial request was one: the CRM only, no lead text).
The same line is in netlify/functions/_lib/lead-watch.js."""
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
t = open(p, encoding='utf-8').read()
A = "  if (isWebsite(l)) return 'website';\n"
N = "  if (s(l.origin) === 'portal' || s(l.portalRequest || ex.portalRequest)) return 'source';   /* patch PORTALLEAD: a customer's own portal request is a customer lead, never a bid */\n"
if N in t: print('PORTALLEAD: already patched'); sys.exit(0)
assert t.count(A) == 1, t.count(A)
open(p, 'w', encoding='utf-8').write(t.replace(A, N + A)); print('PORTALLEAD: patched')
