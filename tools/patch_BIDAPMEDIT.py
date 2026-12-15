#!/usr/bin/env python3
"""BIDAPMEDIT (owner 12/14: "the PMs and estimators and APMs ... the jobs they are linked to on the bid portal"): bid-hub posterRole also
counts the APM (apm / assistantPm) on the bid job's CRM project or lead, and the PM / estimator e-mails in the job's contacts. Idempotent."""
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'netlify/functions/bid-hub.js'
s = open(p, encoding='utf-8').read()
if 'BIDAPMEDIT' in s:
    print('BIDAPMEDIT already patched'); sys.exit(0)
A = "  if (job && (low(job.postedBy) === who.email || low(job.pmEmail) === who.email)) return 'poster';\n"
B = "  if (p && (names.indexOf(low(p.pm)) > -1 || low(p.pmEmail) === who.email)) return 'pm';\n"
C = "  if (l && (names.indexOf(low(l.pm)) > -1 || names.indexOf(low(l.estimator)) > -1 || low(l.pmEmail) === who.email || low(l.estimatorEmail) === who.email)) return 'pm';"
for x in (A, B, C):
    if s.count(x) != 1: print('BIDAPMEDIT: anchor not found once: ' + x[:60]); sys.exit(1)
s = s.replace(A, A + "  if (job && job.contacts && (low(job.contacts.pmEmail) === who.email || low(job.contacts.estEmail) === who.email)) return 'poster';   /* BIDAPMEDIT */\n")
s = s.replace(B, B + "  if (p && (names.indexOf(low(p.apm)) > -1 || names.indexOf(low(p.assistantPm)) > -1 || low(p.apmEmail) === who.email)) return 'pm';   /* BIDAPMEDIT: the job's APM */\n")
s = s.replace(C, C + "\n  if (l && (names.indexOf(low(l.apm)) > -1 || names.indexOf(low(l.assistantPm)) > -1 || low(l.apmEmail) === who.email)) return 'pm';   /* BIDAPMEDIT: the lead's APM */")
open(p, 'w', encoding='utf-8').write(s)
print('BIDAPMEDIT patched')
