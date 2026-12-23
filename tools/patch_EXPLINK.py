#!/usr/bin/env python3
"""patch EXPLINK: an expense entered on a phone / a job is posted to Accounting under a NEW id with srcInvId "EXPENSE_<its id>". An edit or a delete of
that row in Accounting looked for an expense with the row's own id, found none, and the job, the P&L and the Dashboard kept the old amount
(and the sweep put the row back). mirrorIds now follows the EXPENSE_ link. The edit form also replaced the whole row (link, receipt picture, who entered it: gone, and the sweep
then posted the expense a second time): it keeps everything it does not show. Idempotent."""
import os, sys
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html'); t = open(p, encoding='utf-8', newline='').read()
A = "ids[bareId(v)]=1; } }); delete ids['']; return ids;"
B = "ids[bareId(v)]=1; } }); var x=/^EXPENSE_(.+)$/.exec(String((row&&row.srcInvId)||'')); if(x) ids[x[1]]=1;   /* patch EXPLINK: the expense this row was posted from */ delete ids['']; return ids;"
A2 = "if(eid){ rows = rows.map(function(r){return r._id===eid?exp:r;}); }"
B2 = "if(eid){ rows = rows.map(function(r){ if(r._id!==eid) return r; var o=Object.assign({}, r, exp, {source:r.source||exp.source, enteredBy:r.enteredBy||exp.enteredBy, approvalStatus:r.approvalStatus, updatedAt:new Date().toISOString()}); if('amt' in r) o.amt=exp.amount; if('cat' in r) o.cat=exp.category; if('vendor' in r) o.vendor=exp.payee; return o; }); }   /* patch EXPLINK: what the form does not show stays on the row (its link, the receipt, who entered it) */"
n = 0
for a, b in ((A, B), (A2, B2)):
    if b in t: continue
    if t.count(a) != 1: sys.exit('EXPLINK %d of %s' % (t.count(a), a[:50]))
    t = t.replace(a, b); n += 1
if n: open(p, 'w', encoding='utf-8', newline='').write(t)
print('EXPLINK patched' if n else 'EXPLINK already patched')
