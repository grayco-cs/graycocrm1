#!/usr/bin/env python3
"""patch CUST95 (owner 12/23: "Those need to be reasonable times 9-5 max"): automatic customer texts and e-mails go 9 AM-5 PM Central.
The servers hold and spread them (netlify/functions/_lib/custquiet.js, cust-release.js); this page shows the same hours. Portal posts by
themselves and what goes to subs keep 7 AM-7 PM. Idempotent."""
import pathlib
P = pathlib.Path(__file__).resolve().parent.parent / 'index.html'
x = P.read_text()
if 'patch CUST95:' in x and '_gcCQWhen' in x:
    print('CUST95: already patched'); raise SystemExit
def rep(a, b, n=1):
    global x
    c = x.count(a); assert c == n, (c, a[:110]); x = x.replace(a, b)
rep("""var SAY = '⏰ Scheduled for 7:00 AM — customers don\\'t get posts or texts 7 PM–7 AM';
var TZ = 'America/Chicago', START_H = 19, END_H = 7;""",
"""/* patch CUST95: customers get texts and e-mails 9 AM–5 PM Central, a few minutes apart, one automatic message a day at most */
var SAY = '⏰ Scheduled — customers get texts and e-mails 9 AM–5 PM only';
var TZ = 'America/Chicago', START_H = 17, END_H = 9;""")
rep("""W._gcCQSay = function(j){ return SAY; };""",
"""W._gcCQ.postQuiet = function(ms){ var h = parts(ms == null ? nowMs() : ms).h; return h >= 19 || h < 7; };   /* portal posts, subs, a person's own */
W._gcCQSay = function(j){ return s(j && j.say) || SAY; };
/* when a waiting item goes: "Dec 28, 9:00 AM" from the server's own releaseAt */
W._gcCQWhen = function(at){ var t = Date.parse(at || ''); if (!isFinite(t)) return '9 AM–5 PM'; if (t <= nowMs()) return '— next in line'; try { return new Date(t).toLocaleString('en-US', { timeZone: TZ, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (e) { return '9 AM–5 PM'; } };""")
rep("""   Staff work and approve at night; nothing goes to customers or subs 7:00 PM – 7:00 AM Central. The servers hold it and
   send it at 7:00 AM (""", """   Staff work and approve at night; customers get texts and e-mails 9 AM – 5 PM Central (patch CUST95); portal posts and
   subs 7 AM – 7 PM. The servers hold the rest and send it in its turn (""")
rep("""   "Scheduled 7:00 AM" line on an approval,""", """   "Scheduled" line on an approval,""")
rep("""⏰ Customer quiet hours 7 PM–7 AM Central: approvals / texts go at 7:00 AM (patch CUSTQUIET)""", """⏰ Customer texts and e-mails 9 AM–5 PM Central (patch CUSTQUIET / CUST95)""")
rep("""'⏰ Scheduled 7:00 AM') /* patch CUSTQUIET */ : step === 'sending'""", """'⏰ Scheduled ' + (window._gcCQWhen ? window._gcCQWhen(x.releaseAt) : '9 AM–5 PM')) /* patch CUSTQUIET */ : step === 'sending'""")
rep("""window._gcCQSay(j) : '⏰ Scheduled for 7:00 AM')""", """window._gcCQSay(j) : '⏰ Scheduled')""", 3)
rep("""'⏰ Approve now — it goes out at 7:00 AM' /* patch CUSTQUIET */""", """(x.kind === 'portal_publish' ? '⏰ Approve now — it shows in the portal 7 AM–7 PM' : '⏰ Approve now — it goes out 9 AM–5 PM') /* patch CUSTQUIET */""")
rep("""Approve now — it goes out at 7:00 AM""", """Approve now — it goes out 9 AM–5 PM""", x.count("Approve now — it goes out at 7:00 AM")) if x.count("Approve now — it goes out at 7:00 AM") else None
rep("""   post on ✅ Approvals (never a text; CUSTQUIET holds it 7 PM – 7 AM).""", """   post on ✅ Approvals (never a text; CUSTQUIET holds it at night).""")
# a person's own estimate e-mail goes at once 7 AM-7 PM; pressed at night it goes from 9:00 AM; the automatic text with it 9 AM-5 PM
rep("function quietNow(){ try { return !!(W._gcCQ && W._gcCQ.quiet()); }", "function quietNow(){ try { return !!(W._gcCQ && (W._gcCQ.postQuiet || W._gcCQ.quiet)()); }")
rep("⏰ 7 PM–7 AM: it is saved now and goes to the customer at 7:00 AM.", "⏰ It is late: saved now, and it goes to the customer from 9:00 AM.")
rep("portal approval; 7 PM–7 AM it waits for 7:00 AM).", "portal approval; at night it waits for the morning).")
rep("(held ? ', goes out 7:00 AM' : '')", "(held ? ', goes out from 9:00 AM' : '')", 2)
rep("'⏰ The text goes at 7:00 AM (automatic texts go 7 AM–6 PM).'", "'⏰ The text waits its turn (automatic texts go 9 AM–5 PM).'")
rep("' at 7:00 AM (v' + ver", "' from 9:00 AM (v' + ver")
rep("'⏰ The e-mail goes at 7:00 AM.'", "'⏰ The e-mail goes from 9:00 AM.'")
rep("⏰ Estimate saved — goes out 7:00 AM (customer quiet hours).", "⏰ Estimate saved — goes out from 9:00 AM (customer hours).")
rep("'⏰ Approved — it goes at 7:00 AM (customers get nothing 7 PM–7 AM).'", "s(j.say) || '⏰ Approved — it goes out in its turn (customers: 9 AM–5 PM).'")
rep("' goes to ' + to + ' ' + (j.releaseAt ? sendWhen(j.releaseAt) : 'at 7 AM') + ' (quiet hours)'", "' goes to ' + to + ' ' + (j.releaseAt ? sendWhen(j.releaseAt) : '9 AM–5 PM') + ' (customer hours)'")
P.write_text(x); print('CUST95: patched')
