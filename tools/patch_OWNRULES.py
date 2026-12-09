#!/usr/bin/env python3
"""Idempotent patch OWNRULES — the owner's decisions of 12/9 on the CRM page. "Owner" = Owner 1 / Owner 2 (owners.js), "office" = the
office role; gated by role, never by a name. In the CRM only: no text, no e-mail, no popup.

  0. <script id="gc-patch-ownrules-core"> = netlify/functions/_lib/ownrules.js (window._gcOwnRulesCore: the change-order kinds and steps,
     the margin lines, the alert decision, the Owners' nudge record, the Friday lines) + <script id="gc-patch-ownrules"> =
     tools/ownrules_tail.js (the CRM side), ahead of patch DEPTH2.
  1. CHANGE ORDERS are approved by the job's PM (the server: portal.js stepsFor → ['pm'], no PM → ['office']):
       · an Owner's "waiting on me" (patch APPR waitingOnMe) never holds a change order unless he is that job's PM (old items at the admin
         step included — the office has them, they are her kind);
       · ✅ Approvals' row: a change order with no PM "Waiting on: the office (no PM on this job)" (not "escalated"); To-Do's
         "waiting on others" and the job's ✍️ Signatures say the office too;
       · ✨ New change order: "Over $2,500: approved by the job's PM (the office when the job has no PM) — PM and customer signatures";
         requiresOwnerApproval is false; the old owner-only change-order queues are not owner-only (patch "Approval permissions",
         the Owner Inbox).
  2. OFFICE ASSIGNS LEADS without an Owner's approval: the 📢 bid portal form's PM pick on a LEAD by the office (by role) is assigned at
     once (no pmPending "waiting for Owner approval"); every assign fires gc-lead-assigned → the Owners' in-app nudge (tools/ownrules_tail.js,
     window._gcAssignNudge(lead, by, to) for any other path).
  3. MARGIN ALERTS: patch DEPTH2's own "projected margin under the 20 % target" To-Do (PM + admins) is replaced by OWNRULES' alert
     (insurance 30 % / others 20 % / the job's expected margin; PM + office; Owners: a badge + the Friday update).
  4. COSTS TO CONFIRM: tools/ownrules_tail.js (reads patch MATCHOK's records and questions).
Every find-string must occur exactly once. Usage: python3 tools/patch_OWNRULES.py [index.html]
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..')
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '__GC_PATCH_OWNRULES__'
if MARK in src:
    print('OWNRULES: already patched'); sys.exit(0)
assert '__GC_PATCH_MATCHOK__' in src, 'patch MATCHOK must be applied first'

def rd(p): return open(os.path.join(ROOT, p), encoding='utf-8').read()
CORE = rd('netlify/functions/_lib/ownrules.js').rstrip('\n')
TAIL = rd('tools/ownrules_tail.js').rstrip('\n')
assert '</script' not in CORE.lower()
assert TAIL.startswith('<script id="gc-patch-ownrules">') and TAIL.count('</script>') == 1 and MARK in TAIL

def rep(old, new):
    global src
    n = src.count(old)
    assert n == 1, ('OWNRULES find-string count != 1', n, old[:100])
    src = src.replace(old, new)

C = '/* patch OWNRULES (owner 12/9)'

# 0. the rules + the CRM side, ahead of patch DEPTH2 (which they read at run time)
rep('<script id="gc-patch-depth2">',
    '<script id="gc-patch-ownrules-core">\n' + CORE + '\n</script>\n' + TAIL + '\n<script id="gc-patch-depth2">')

# 1a. an Owner's "waiting on me": not a change order, unless he is the job's PM
rep("""  if(isAdmin()) return x.step === 'admin' || pmIsMe(x);""",
    """  if(isAdmin()) return (x.step === 'admin' && !(window._gcOwnRulesCore && window._gcOwnRulesCore.isCoKind(x))) || pmIsMe(x);   """ + C + """: a change order is the PM's / the office's — an Owner's only as that job's PM */""")

# 1b. the ✅ Approvals row: a change order with no PM waits on the office (its own step, not an escalation)
rep("""  if (step === 'admin' && ap4Kind(x)) waits = 'Owner 1, Owner 2 or the office';   /* patch APOFFICE4 */""",
    """  if (step === 'admin' && ap4Kind(x)) waits = 'Owner 1, Owner 2 or the office';   /* patch APOFFICE4 */
  var orOff = x.step === 'office' && x.status === 'waiting';   """ + C + """: a change order on a job with no PM — the office approves */
  if (orOff) { step = 'office'; waits = 'the office (no PM on this job)'; }""")
rep("""mine: mine, escalated: step === 'office', chain: chain,""",
    """mine: mine, escalated: step === 'office' && !orOff, chain: chain,""")

# 1c. To-Do's "waiting on others" and the job's ✍️ Signatures pill
rep("""    var who = x.step === 'pm' ? s(x.pm) : 'Owner 1 or Owner 2';""",
    """    var who = x.step === 'pm' ? s(x.pm) : x.step === 'office' ? 'the office' : 'Owner 1 or Owner 2';   """ + C + """ */""")
rep("""(e.step === 'admin' ? 'admin' : 'PM')""",
    """(e.step === 'admin' ? 'admin' : e.step === 'office' ? 'the office' : 'PM') /* patch OWNRULES */""")

# 1d. ✨ New change order: the PM approves (the office when there is no PM) — never "owner approval"
rep("""th.innerHTML='Over $2,500: requires <b>owner approval</b> (Owner 1 or Owner 2) AND signatures from <b>PM and customer</b> below.';""",
    """th.innerHTML='Over $2,500: approved by <b>the job\\'s PM</b> (the office when the job has no PM) — signatures from <b>PM and customer</b> below.';   """ + C + """ */""")
rep("""th.innerHTML='Under $2,500: <b>no owner approval required</b> (Owner 1/Owner 2 may still approve). No signatures needed.';""",
    """th.innerHTML='Under $2,500: approved by <b>the job\\'s PM</b> (the office when the job has no PM). No signatures needed.';   """ + C + """ */""")
rep("""      requiresOwnerApproval: Math.abs(amt)>2500,""",
    """      requiresOwnerApproval: false, approvedBy: _ctx.pm ? 'pm' : 'office',   """ + C + """: the job's PM approves, the office when there is no PM */""")
rep("""  var OWNER_ONLY_KEYS = ['gc_invoice_approvals','gc_co_approvals','gc_changeorder_approvals','gc_outbound_approvals'];""",
    """  var OWNER_ONLY_KEYS = ['gc_invoice_approvals','gc_outbound_approvals'];   """ + C + """: change orders are the PM's / the office's, not owner-only */""")
rep("""    {key:'gc_co_approvals', label:'Change Order', icon:'±'},
    {key:'gc_changeorder_approvals', label:'Change Order', icon:'±'},
""", """    /* patch OWNRULES (owner 12/9): change orders are not an Owner's queue (the job's PM / the office) */
""")

# 2. the 📢 bid portal form: the office's PM pick on a LEAD is assigned at once (an Owner's too, as before);
#    patch LEADSADM may already let the office set the PM directly — then nothing more to do here
if 'LEADSADM: the office sets a PM directly' not in src:
    rep("""  var out = [], own = isAdmin();""",
        """  var out = [], own = isAdmin() || (rec.kind === 'L' && (function(){ try { return typeof W._gcIsOfficeFull === 'function' && !!W._gcIsOfficeFull() && !(W._gcVAS && W._gcVAS.active && W._gcVAS.active()); } catch (e) { return false; } })());   """ + C + """: the office assigns leads without an Owner's approval — the Owners get the in-app nudge */""")

# 3. patch DEPTH2: its margin To-Do (PM + admins at 20 %) is OWNRULES' alert now (the job's own line; PM + office; never the Owners)
rep("""      var key = 'dp2:jc:' + r.pid + ':' + (a.kind === 'cat' ? 'cat-' + a.k : 'margin-' + r.target);""",
    """      if (a.kind === 'margin' && W._gcOwnRules) return;   """ + C + """: the margin alert is OWNRULES' (PM + office) */
      var key = 'dp2:jc:' + r.pid + ':' + (a.kind === 'cat' ? 'cat-' + a.k : 'margin-' + r.target);""")

open(path, 'w', encoding='utf-8').write(src)
print('OWNRULES: patched')
