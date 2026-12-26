#!/usr/bin/env python3
# patch MAILOWN (code check 12/26, fault 19), the page part: "All company mail the CRM receives" (who wrote what to which address) shows for
# admins and the office only; nobody else's page asks for it. The server gives others only their own jobs' rows (netlify/functions/mail-center.js).
import sys
P = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
s = open(P, encoding='utf-8').read()
if 'patch MAILOWN' in s: print('MAILOWN: already patched'); sys.exit(0)
def rep(a, b):
    global s
    assert s.count(a) == 1, (s.count(a), a[:90])
    s = s.replace(a, b)
rep("routing: !!o.routingConfirmed, admin: !!o.admin, me: o.me, loaded: Date.now() }; }\n", "routing: !!o.routingConfirmed, admin: !!o.admin, allLog: !!(o.allLog || o.admin), me: o.me, loaded: Date.now() }; }   /* patch MAILOWN */\n")
rep("""  h += '<div class="gcm-card" data-gcm-log>""", """  if (DATA.allLog) h += '<div class="gcm-card" data-gcm-log>""")
rep("function loadLog(){\n  return j(FN + '?log=1", "function loadLog(){\n  if (!DATA.allLog) return Promise.resolve(LOG);   /* patch MAILOWN: admins and the office */\n  return j(FN + '?log=1")
open(P, 'w', encoding='utf-8').write(s); print('MAILOWN: patched')
