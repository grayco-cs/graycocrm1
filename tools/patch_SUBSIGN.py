#!/usr/bin/env python3
"""Idempotent patch SUBSIGN (owner 12/16: "documents for approval for sub to sign have to go in their portal too, that's like davis bacon
papers scopes etc.").
index.html only (the server side: netlify/functions/portal.js gateOnApproved / approval / gateQueue / gateAllows, the shared rule
/subsign-core.js, the sub's portal list _lib/subsign.js — unchanged):
- loads /subsign-core.js (window.GCSubSign — the same file the portal server requires);
- ✅ Approvals: a "Put in the customer portal" card whose paper a SUB signs reads "✅ Put in <Sub>’s portal" (its sentence and its
  "why" say so too); approving it sends the sub's id; no sub matched → a picker of the job's subs (runtime: tools/subsign_tail.js);
- the toast / note after approving says "In <Sub>’s portal to sign — not the customer’s".
Console: window._gcSubSign.plan(<approval id>)"""
import sys, os
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
t = open(p, encoding='utf-8').read()
MARK = '__GC_PATCH_SUBSIGN__'
if MARK in t:
    print('SUBSIGN: already patched'); sys.exit(0)

def once(old, new):
    global t
    n = t.count(old); assert n == 1, ('SUBSIGN anchor', n, old[:110]); t = t.replace(old, new)

# 1. the shared rule, beside docver-core.js
once('<script src="docver-core.js"></script>', '<script src="docver-core.js"></script>\n<script src="subsign-core.js"></script>   <!-- patch SUBSIGN: shared with netlify/functions/portal.js (whose paper is it: a sub\'s → the sub\'s portal) -->')

# 2. the ✅ Approvals card: "✅ Put in <Sub>’s portal" + its sentence
once("""{ l: x.kind === 'portal_publish' ? '✅ Approve — put in portal' : (realAdmin() || lastStep) ? '✅ Approve & send' : '✅ Approve → Owner 1 / Owner 2', mode: (x.kind === 'portal_publish' || realAdmin() || lastStep) ? 'confirm' : 'defer', what: x.kind === 'portal_publish' ? 'This puts it in the customer’s portal.' :""",
     """{ l: x.kind === 'portal_publish' ? ((W._gcSubSignLabel && W._gcSubSignLabel(x)) || {}).l || '✅ Approve — put in portal' : (realAdmin() || lastStep) ? '✅ Approve & send' : '✅ Approve → Owner 1 / Owner 2', mode: (x.kind === 'portal_publish' || realAdmin() || lastStep) ? 'confirm' : 'defer', what: x.kind === 'portal_publish' ? ((W._gcSubSignLabel && W._gcSubSignLabel(x)) || {}).what || 'This puts it in the customer’s portal.' :""")   # patch SUBSIGN
once("""  var what = x.kind === 'portal_publish' ? 'puts it in ' + who + '’s customer portal (no e-mail)' :""",
     """  var what = x.kind === 'portal_publish' ? (W._gcSubSignSay && W._gcSubSignSay(x)) || 'puts it in ' + who + '’s customer portal (no e-mail)' :""")
once("""  if (kind === 'portal_publish') return { t: 1, why: 'Goes in the customer’s portal' };""",
     """  if (kind === 'portal_publish') return { t: 1, why: (window._gcSubSignLabel && window._gcSubSignLabel(x)) ? 'Goes in a sub’s portal to sign' : 'Goes in the customer’s portal' };   /* patch SUBSIGN */""")

once("""  return { key: 'ap2:' + x.id, id: s(x.id), src: 'queue', kind: s(x.kind), kindL: kindLabel(x.kind), icon: ICON[x.kind] || (x.channel === 'sms' ? '💬' : '✉️'),
    title: s(x.title) || (kindLabel(x.kind) + (x.to ? ' to ' + s(x.to) : '')),""",
     """  return { key: 'ap2:' + x.id, id: s(x.id), src: 'queue', kind: s(x.kind), kindL: (x.kind === 'portal_publish' && W._gcSubSignTitle && W._gcSubSignTitle(x)) ? 'Put in a sub’s portal' : kindLabel(x.kind), icon: ICON[x.kind] || (x.channel === 'sms' ? '💬' : '✉️'),
    title: (x.kind === 'portal_publish' && W._gcSubSignTitle && W._gcSubSignTitle(x)) || s(x.title) || (kindLabel(x.kind) + (x.to ? ' to ' + s(x.to) : '')),""")   # patch SUBSIGN: an older card's title

# 3. after approving: where it went
once("""toast(j.ok ? (j.scheduled ? (window._gcCQSay ? window._gcCQSay(j) : '⏰ Scheduled for 7:00 AM') /* patch CUSTQUIET */ : j.sent ? '✅ Approved and sent.' :""",
     """toast(j.ok ? (j.scheduled ? (window._gcCQSay ? window._gcCQSay(j) : '⏰ Scheduled for 7:00 AM') /* patch CUSTQUIET */ : j.sent ? (j.subPortal ? '✅ In ' + j.subPortal + '’s portal to sign — not the customer’s.' /* patch SUBSIGN */ : '✅ Approved and sent.') :""")
once("""notes[id] = j.scheduled ? (window._gcCQSay ? window._gcCQSay(j) : '⏰ Scheduled for 7:00 AM') /* patch CUSTQUIET: approved 7 PM–7 AM → 7:00 AM */ : j.sent ? '✅ Sent to ' + s(j.item && j.item.to) :""",
     """notes[id] = j.scheduled ? (window._gcCQSay ? window._gcCQSay(j) : '⏰ Scheduled for 7:00 AM') /* patch CUSTQUIET: approved 7 PM–7 AM → 7:00 AM */ : j.sent ? (j.subPortal ? '✅ In ' + j.subPortal + '’s portal to sign — not the customer’s.' /* patch SUBSIGN */ : '✅ Sent to ' + s(j.item && j.item.to)) :""")

# 4. the runtime (the label, the approval door's sub pick, the picker)
tail = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'subsign_tail.js'), encoding='utf-8').read()
assert '</script>' not in tail and MARK in tail
t = t.rstrip('\n') + '\n<script>\n' + tail + '</script>\n'
assert t.count(MARK) >= 1
open(p, 'w', encoding='utf-8').write(t)
print('SUBSIGN: patched')
