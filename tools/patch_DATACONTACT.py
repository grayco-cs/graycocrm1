#!/usr/bin/env python3
"""Idempotent patch DATACONTACT (owner 12/23, a new job with no customer, phone or e-mail that read "Data 75% · 1 missing"): "there's no
contact phone or email so that should be data missing". The customer's name and a way to reach them (a phone or an e-mail, his
11/5 rule) count from the job's first day (they waited for an estimate), and the chip says it when the job has neither a phone nor an e-mail. Same words in netlify/functions/_lib/jobdata.js and
index.html.   Usage: python3 tools/patch_DATACONTACT.py"""
import os
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
P = [("{ key: 'custName', label: 'Customer full name', group: 'Customer (for the estimate)', from: 'estimate',", "{ key: 'custName', label: 'Customer full name', group: 'Customer', from: 'bidding',"),
     ("{ key: 'contact', label: 'Customer phone or e-mail', group: 'Customer', from: 'won', test:", "{ key: 'contact', label: 'Customer phone or e-mail', group: 'Customer', from: 'bidding', not: 'estimate', test:"),   # an estimate asks for each of them
     ("    if (it.to && RANK[stage] > RANK[it.to]) return false;\n", "    if (it.to && RANK[stage] > RANK[it.to]) return false;\n    if (it.not === stage) return false;   /* patch DATACONTACT */\n")]
P.append(("    return 'Data ' + r.score + '%' + (r.need.length ? ' · ' + r.need.length + ' missing' : ' · complete');",
          "    var k = r.need.map(function(m){ return m.key; }), none = k.indexOf('contact') >= 0 || (k.indexOf('custMobile') >= 0 && k.indexOf('custEmail') >= 0);   /* patch DATACONTACT */\n    return 'Data ' + r.score + '%' + (r.need.length ? ' · ' + r.need.length + ' missing' + (none ? ' · no phone or e-mail' : '') : ' · complete');"))
n = 0
for f in ('netlify/functions/_lib/jobdata.js', 'index.html'):
    p = os.path.join(R, f); t = open(p, encoding='utf-8').read(); t0 = t
    for a, b in P:
        if b in t: continue
        assert t.count(a) == 1, (f, a[:60], t.count(a)); t = t.replace(a, b)
    if t != t0: open(p, 'w', encoding='utf-8').write(t); n += 1
print('DATACONTACT: patched %d' % n if n else 'DATACONTACT: already patched')
