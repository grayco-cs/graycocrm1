#!/usr/bin/env python3
# patch BRAINNOMONEY (code check 12/26, fault 17), the page part: the Business Brain window is never taken for a window about subs, so the
# rule that hides amounts from superintendents, Assistant PMs and field people always applies to it (the server leaves them out as well:
# netlify/functions/_lib/brain-tools.js).
import sys
P = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
s = open(P, encoding='utf-8').read()
if 'patch BRAINNOMONEY' in s: print('BRAINNOMONEY: already patched'); sys.exit(0)
A = "  if (o.id === 'gc-pj-sh') return false;   /* the phone's job screens */\n"
assert s.count(A) == 1
s = s.replace(A, A + "  if (o.id === 'gcb-ov') return false;   /* patch BRAINNOMONEY: the Business Brain answers about jobs */\n")
open(P, 'w', encoding='utf-8').write(s); print('BRAINNOMONEY: patched')
