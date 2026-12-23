#!/usr/bin/env python3
"""patch BIGSAVE: a big list saved on a very weak signal gets the time it needs. The network layer (patch FIELDFAST) cut a database save off
after 20 s + 1 s per 25 KB: below ~200 kbps up, the job list (~600 KB) could never finish — it was cut and started over, again and again.
Now a save of 50 KB or more gets 20 s + 1 s per 6 KB (~50 kbps), 5 minutes at most (sbWrite's own limit). Small saves are unchanged. Idempotent."""
import os, sys
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); n = 0
E = [
 ("kind === 'edge' ? 60000 + n / 25 : 20000 + n / 25];",
  "kind === 'edge' ? 60000 + n / 25 : n < 50000 ? 20000 + n / 25 : Math.min(300000, 20000 + n / 6)];   /* patch BIGSAVE: a big list on one bar */"),
 ("(20 s + 1 s per 25 KB; a function 30 s,", "(20 s + 1 s per 25 KB, from 50 KB on 1 s per 6 KB; a function 30 s,"),
]
for f in ('index.html', 'tools/fieldfast_net.js'):
    p = os.path.join(R, f); t = open(p, encoding='utf-8', newline='').read(); o = t
    for a, b in E:
        if b in t: continue
        if t.count(a) != 1: sys.exit('BIGSAVE %s: %d of: %s' % (f, t.count(a), a[:80]))
        t = t.replace(a, b)
    if t != o: open(p, 'w', encoding='utf-8', newline='').write(t); n += 1
print('BIGSAVE patched (%d)' % n if n else 'BIGSAVE already patched')
