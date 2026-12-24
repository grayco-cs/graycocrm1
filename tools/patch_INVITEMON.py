#!/usr/bin/env python3
"""patch INVITEMON (owner 12/24: "bid invites wait until Monday if in weekend for us to get and for us to assign or invite") — the page's side:
a sub invite made on a weekend says "⏰ Sends Mon 7:00 AM" (before: only the hour). The rule itself: netlify/functions/_lib/subnotify.js.
Safe to run again."""
import sys
P = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
t = open(P, encoding='utf8', newline='').read()
E = [("""  try { return new Date(t).toLocaleTimeString('en-US', { timeZone: 'America/Chicago', hour: 'numeric', minute: '2-digit' }); } catch (e) { return '7:00 AM'; }
}
function chip(x, jobId){""", """  try { return new Date(t).toLocaleString('en-US', Object.assign({ timeZone: 'America/Chicago', hour: 'numeric', minute: '2-digit' }, t - Date.now() > 14 * 3600e3 ? { weekday: 'short' } : {})); } catch (e) { return '7:00 AM'; }   /* INVITEMON */
}
function chip(x, jobId){"""),
 ("""' title="Invites made after 6 PM go at 7:00 AM Central"'""", """' title="Invites made after 6 PM or on a weekend go the next work morning, 7:00 AM Central"'"""),
 ("""data-gcsi-hold title="Invites made 6 PM – 7 AM wait for the morning">⏰ Sends 7:00 AM</span>'""", """data-gcsi-hold title="Invites made 6 PM – 7 AM or on a weekend wait for the next work morning">⏰ Sends ' + (r.hold.sendsAt && Date.parse(r.hold.sendsAt) - Date.now() > 14 * 3600e3 ? new Date(r.hold.sendsAt).toLocaleDateString('en-US', { timeZone: 'America/Chicago', weekday: 'short' }) + ' ' : '') + '7:00 AM</span>'""")]
n = 0
for a, b in E:
    if b in t: continue
    if t.count(a) != 1: sys.exit('INVITEMON: %d places for %s (nothing changed)' % (t.count(a), a[:60]))
    t = t.replace(a, b); n += 1
if n: open(P, 'w', encoding='utf8', newline='').write(t)
print('INVITEMON patched: %d places' % n if n else 'INVITEMON already patched')
