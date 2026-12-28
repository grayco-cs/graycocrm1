#!/usr/bin/env python3
"""FRESHREAD: somebody else saved in the same moment, so a list of the second set (LISTRACE2: payroll approvals, logs ...) is read again, joined
and sent again - but that read was answered from this page's own memory (the same read within 4 seconds), without the other person's save, and
after 4 tries the list went over it. The read now says cache:'no-store', which that memory lets through. Idempotent."""
import sys, os
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
if os.path.isdir(p): p = os.path.join(p, 'index.html')
t = open(p, encoding='utf-8', newline='').read()
if 'patch FRESHREAD' in t: print(p + ' already patched'); sys.exit(0)
a = """encodeURIComponent(b.key)+'&select=value,updated_at', { headers: hdrs(opts.headers) });
"""
assert t.count(a) == 1, t.count(a)
t = t.replace(a, """encodeURIComponent(b.key)+'&select=value,updated_at', { headers: hdrs(opts.headers), cache:'no-store' });   /* patch FRESHREAD: never this page's remembered answer */
""")
open(p, 'w', encoding='utf-8', newline='').write(t); print(p + ' patched')
