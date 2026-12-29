#!/usr/bin/env python3
"""patch PAYTODO2 + SYSTILES (owner 12/29).
1. "nick also gets payroll todos not wesley owner 2 gets them": payroll lines on the To-Do and the payroll reminders go to whoever holds Owner 2 (Team
   roles, never a name). No Owner 2 set → every admin, as before. A line given to somebody by hand stays theirs. Approvals itself is unchanged.
2. "none of these click": a comment without its end mark in the block SYS switched off the line that opens a GrayCo Systems tile.
Idempotent: a second run says "already patched". Usage: python3 tools/patch_PAYTWOTODO.py [index.html]"""
import os, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(R, 'index.html')
def fix(path, pairs):
    t = t0 = open(path, encoding='utf-8', newline='').read()
    for a, b in pairs:
        if b in t: continue
        assert t.count(a) == 1, (path, a[:70], t.count(a))
        t = t.replace(a, b)
    if t != t0: open(path, 'w', encoding='utf-8', newline='').write(t)
    return t != t0
C = "one message per sub"
SY = (C + "\n  if (a === 'sendall')", C + " */\n  if (a === 'sendall')")
VIS = "g.visible = g.vis === 'office' ? isOffice() : g.vis === 'who' ? g.mine : g.vis === 'both' ? (company || g.mine) : company;\n"
TD = [(VIS, VIS + "    if (g.visible && payForTwo(g, me)) g.visible = false;   /* patch PAYTODO2 */\n"),
      ("function myKey(){ return myEmail() || low(myName()); }\nfunction isAdmin(){",
       """function myKey(){ return myEmail() || low(myName()); }
/* patch PAYTODO2 (owner 12/29): payroll lines are Owner 2's (the role, Team roles); nobody holds it → every admin, as before */
function payForTwo(g, me){
  if (!/^(payroll|autopay_)/i.test(s(g.thing).replace(/^task\\|/, '')) && !/autopay_/i.test(s(g.key)) && !(/\\bpayroll\\b/i.test(s(g.title)) && !/certified|davis|wh-?347|\\b94[01]\\b|tax/i.test(s(g.title)))) return false;
  if (!isAdmin() || (g.vis !== 'company' && g.mine)) return false;   /* the office keeps what it does itself */
  var two = ''; try { two = low(W._gcRoleHolders.email('owner2')); } catch (e) {}
  return !!two && low(me) !== two;
}
function isAdmin(){""")]
D = [("payrollTo = duty('payroll', admins0), pmFallback = admins;",
      "two = await ownerTwo(admins0), payrollTo = duty('payroll', two), pmFallback = admins;   /* patch PAYTODO2: payroll reminders are Owner 2's */"),
     ("async function collect(now){", """/* patch PAYTODO2 (owner 12/29: "owner 2 gets them"): whoever holds Owner 2 (Team roles); nobody → every admin, as before */
async function ownerTwo(admins){ try { const o = (await require('./smsalert.js').loadOwners()).find(x => x && x.slot === 2), e = low(o && o.email); if (e && admins.map(low).indexOf(e) >= 0) return [e]; } catch (e) {} return admins; }
async function collect(now){"""),
     ("    admins.forEach(function(e){ add(e, it); });\n    const esc24",
      "    (/^(pay_draft|pay_week|clockout_review)$/.test(s(x.kind)) ? payrollTo : admins).forEach(function(e){ add(e, it); });\n    const esc24")]
c = [fix(P, [SY] + TD), fix(os.path.join(R, 'netlify/functions/_lib/auto-digest.js'), D), fix(os.path.join(R, 'tools/patch_INVONCE.py'), [(C + '"""),\n]', C + ' */"""),\n]')])]
print('PAYTODO2 + SYSTILES ok' if any(c) else 'already patched')
