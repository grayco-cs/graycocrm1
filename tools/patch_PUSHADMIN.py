#!/usr/bin/env python3
"""patch PUSHADMIN (owner 12/16): phone notifications are on by default for admins (by role).
The 🔔 card on an admin's phone has Turn on and No (no "Later"): it comes back each time until the admin turns it on
or taps No (remembered on that phone). PMs and everyone else keep Later as before. Idempotent."""
import sys
P = 'index.html'
s = open(P, encoding='utf-8').read()
if 'patch PUSHADMIN' in s:
    print('already patched'); sys.exit(0)
R = [
("  var want = !!home && signedIn() && live() && !!mode && !PC.onSeen && !PC.fail && !(Date.now() - (+lsGet(sk) || 0) < sms);",
 "  var adm = mode === 'push' && isAdmin();   /* patch PUSHADMIN: on by default for admins — only No (this phone) stops the card */\n"
 "  var want = !!home && signedIn() && live() && !!mode && !PC.onSeen && !PC.fail && (adm ? lsGet('gc_away_push_no') !== '1' : !(Date.now() - (+lsGet(sk) || 0) < sms));"),
("    c.innerHTML = '<span style=\"font-size:22px\">🔔</span><span style=\"flex:1;min-width:160px\"><b>Get your approvals on this phone</b><br><span style=\"font-size:12px\">A notification for each new approval — tap it to open that one.</span></span>' +\n"
 "      '<button type=\"button\" data-gcaway-card=\"on\" style=\"' + BTN + 'background:#16a34a;color:#fff\">Turn on</button><button type=\"button\" data-gcaway-card=\"later\" style=\"border:none;background:none;color:#065f46;cursor:pointer;font-size:12px\">Later</button>';",
 "    c.innerHTML = adm ? '<span style=\"font-size:22px\">🔔</span><span style=\"flex:1;min-width:160px\"><b>Phone notifications are on for admins</b><br><span style=\"font-size:12px\">Tap Turn on → Allow to finish on this phone. Tap No only if you don\\'t want them here.</span></span>' +\n"
 "      '<button type=\"button\" data-gcaway-card=\"on\" style=\"' + BTN + 'background:#16a34a;color:#fff\">Turn on</button><button type=\"button\" data-gcaway-card=\"no\" style=\"border:1px solid #10b981;background:#fff;color:#065f46;border-radius:8px;padding:6px 10px;cursor:pointer;font-size:12px\">No</button>'\n"
 "    : '<span style=\"font-size:22px\">🔔</span><span style=\"flex:1;min-width:160px\"><b>Get your approvals on this phone</b><br><span style=\"font-size:12px\">A notification for each new approval — tap it to open that one.</span></span>' +\n"
 "      '<button type=\"button\" data-gcaway-card=\"on\" style=\"' + BTN + 'background:#16a34a;color:#fff\">Turn on</button><button type=\"button\" data-gcaway-card=\"later\" style=\"border:none;background:none;color:#065f46;cursor:pointer;font-size:12px\">Later</button>';"),
("    if (a === 'later') { lsSet(sk, String(Date.now())); c.remove(); return; }",
 "    if (a === 'later') { lsSet(sk, String(Date.now())); c.remove(); return; }\n"
 "    if (a === 'no') { lsSet('gc_away_push_no', '1'); c.remove(); return; }   /* patch PUSHADMIN: an admin's No, this phone only */"),
]
for a, b in R:
    if s.count(a) != 1:
        print('anchor not found once:', a[:80]); sys.exit(1)
    s = s.replace(a, b)
open(P, 'w', encoding='utf-8').write(s)
print('patched PUSHADMIN')
