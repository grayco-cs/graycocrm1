#!/usr/bin/env python3
"""patch JOBSPM (night test 12/28): the office gives a new lead to a PM; three seconds later the lead's job is made by itself — with no PM on it,
because the Lead Inbox made it from its own older copy of the lead (from before the assignment). The PM did not see the job. Now the job is made
from the newest copy of the lead that the screen has.
   python3 tools/patch_JOBSPM.py [index.html]     a second run says "already patched" """
import sys, os
F = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html')
s = open(F, encoding='utf-8').read()
if 'patch JOBSPM' in s: print('already patched'); sys.exit(0)
R = [("function createJob(id){\n  var l = findLead(id); if (!l) return Promise.reject(new Error('Lead not found.'));\n",
      "/* patch JOBSPM: the lead as the screen has it now (its PM was picked a moment ago), when that is newer than the Lead Inbox's own copy */\n"
      "function newestLead(id){\n  var l = findLead(id), c = null, k = s(l ? l.id : id); try { c = arr(window._crm && window._crm.leads).find(function(x){ return x && s(x.id) === k; }) || null; } catch (e) {}\n"
      "  return c && (!l || (Date.parse(c.updatedAt || '') || 0) > (Date.parse(l.updatedAt || '') || 0)) ? c : l;\n}\n"
      "function createJob(id){\n  var l = newestLead(id); if (!l) return Promise.reject(new Error('Lead not found.'));\n"),
     ("function fillJob(leadId){\n  var l = findLead(leadId); if (!l)", "function fillJob(leadId){\n  var l = newestLead(leadId); if (!l)")]
for a, b in R:
    if s.count(a) != 1: sys.exit('JOBSPM: found ' + str(s.count(a)) + ' times: ' + a[:80])
    s = s.replace(a, b)
open(F, 'w', encoding='utf-8').write(s); print('patched')
