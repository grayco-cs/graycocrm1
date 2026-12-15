#!/usr/bin/env python3
"""patch NOTAKEOFF (owner 12/15): GrayCo's takeoff (plan builder / auto estimate quantities) is internal. A bid item's scope put on the
bid portal is the work and materials only — no " — 1,200 SF" quantities. Server: netlify/functions/_lib/notakeoff.js strips them from
every CRM-made scope a sub sees (jobs already posted included). Idempotent."""
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OLD = "function scopeText(g){ return g.lines.map(function(l){ var b = l.bidItem || {}, q = num(b.qty0) || num(l.qty); return '• ' + s(l.desc).replace(/^❓\\s*/, '').replace(/\\s+—\\s+price needed.*$/, '') + (q ? ' — ' + q.toLocaleString('en-US') + ' ' + s(b.unit0 || l.unit || '').replace(/^per\\s+/i, '') : ''); }).join('\\n'); }"
NEW = "function scopeText(g){ return g.lines.map(function(l){ return '• ' + s(l.desc).replace(/^❓\\s*/, '').replace(/\\s+—\\s+price needed.*$/, ''); }).join('\\n'); }   /* patch NOTAKEOFF: the work and materials only — our quantities (takeoff) stay internal */"
n = 0
for f in ('index.html', 'tools/esttypes_tail.js'):
    p = os.path.join(ROOT, f); t = open(p, encoding='utf-8').read()
    if 'patch NOTAKEOFF' in t: continue
    if t.count(OLD) != 1: sys.exit('scopeText anchor not found once in ' + f)
    open(p, 'w', encoding='utf-8').write(t.replace(OLD, NEW)); n += 1
print('patched %d' % n)
