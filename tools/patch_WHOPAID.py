#!/usr/bin/env python3
"""patch WHOPAID (12/26): a payment typed in the ledger says WHO recorded it. The app's built-in "Office" person (id U5) has the same
e-mail as the real office person; whichever loaded first won, so a payment sometimes said "recorded by Office". The real person's record wins.
Usage: python3 tools/patch_WHOPAID.py index.html   (a second run says "already patched")"""
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
s = open(p, encoding='utf8', errors='surrogateescape', newline='').read()
OLD = "var u=(((window._crm||{}).users)||[]).filter(function(x){return x&&String(x.email||'').toLowerCase()===e;})[0];return (u&&u.name)||e||'staff';}catch(x){return 'staff';}})()"
NEW = "var L=(((window._crm||{}).users)||[]).filter(function(x){return x&&String(x.email||'').toLowerCase()===e;}),u=L.filter(function(x){return !(String(x.id)==='U5'&&x.name==='Office');})[0]||L[0];/* patch WHOPAID */return (u&&u.name)||e||'staff';}catch(x){return 'staff';}})()"
if '/* patch WHOPAID */' in s: print('already patched'); sys.exit(0)
i = s.find('/*__GC_PAIDCHECKS_WHO__*/')
assert i > 0 and s.count('/*__GC_PAIDCHECKS_WHO__*/') == 1 and s[i:i+900].count(OLD) == 1, 'WHOPAID: the place was not found'
s = s[:i] + s[i:].replace(OLD, NEW, 1)
open(p, 'w', encoding='utf8', errors='surrogateescape', newline='').write(s); print('patched')
