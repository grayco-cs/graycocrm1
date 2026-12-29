#!/usr/bin/env python3
"""patch LEADONCE (check of the Leads page work, 12/29): a 👍 / an assignment on a lead whose job somebody typed in by hand links that job instead of
making a second one, and taking an estimator off (or picking one) is not an approval: it makes no project from an old lead. Rules: leadflow.js. Idempotent."""
import sys, os
p = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'index.html'); t = open(p, encoding='utf-8', newline='').read()
if '/* patch LEADONCE */' in t: print('LEADONCE already patched'); sys.exit(0)
if '/* patch LEADISJOB */' not in t: sys.exit('LEADONCE: run tools/patch_LEADISJOB.py first')
R = [
 ("!p.deleted && !/archiv|deleted/i.test(s(p.status)); })[0] || null; }\n/* the roles that make jobs",
  "!p.deleted && !/archiv|deleted/i.test(s(p.status)); })[0] || (W._gcLeadFlow ? W._gcLeadFlow.same(l) : null); }   /* patch LEADONCE: also the one job that is clearly the same */\n/* the roles that make jobs"),
 ("  if (had) { patchLead(id, { pid: had.id, inboxState: 'job' });", "  if (had) { if (W._gcLeadFlow) W._gcLeadFlow.know(l, had.id); /* LEADONCE */ patchLead(id, { pid: had.id, inboxState: 'job' });"),
 ("if (h2) { patchLead(id, { pid: h2.id, inboxState: 'job' }); clDone(id, h2.id);", "if (h2) { if (W._gcLeadFlow) W._gcLeadFlow.know(l2, h2.id); /* LEADONCE */ patchLead(id, { pid: h2.id, inboxState: 'job' }); clDone(id, h2.id);"),
 ("!/archiv|deleted/i.test(s(p.status)); })[0];   /* patch GOODJOB: a job made from this lead already", "!/archiv|deleted/i.test(s(p.status)); })[0] || (window._gcLeadFlow ? window._gcLeadFlow.same(lead) : null) /* LEADONCE */;   /* patch GOODJOB: a job made from this lead already"),
 ("  if (C.assignee(l) && (l.assignConfirmed ||", "  if (C.assignee(l) && !(W._gcLeadFlow && W._gcLeadFlow.core.estOnly(l)) /* LEADONCE */ && (l.assignConfirmed ||"),
]
bad = ['%d of: %s' % (t.count(a), a[:120]) for a, b in R if t.count(a) != 1]
if bad: sys.exit('LEADONCE:\n' + '\n'.join(bad))
for a, b in R: t = t.replace(a, b)
open(p, 'w', encoding='utf-8', newline='').write(t); print('LEADONCE patched (%d)' % len(R))
