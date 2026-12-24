#!/usr/bin/env python3
"""patch NEWPERSON2 (a new person's first screens, from the pictures of patch NEWPERSON):
1. on a phone the small "👋 Start here" tag sat on "New appointment" / "New estimate": it is in the free part of the home's top line now (left of ❓)
   and only on the home;
2. an Assistant PM's home said "Residential PM": the line was drawn before the people list was there and not drawn again. It reads "Assistant PM",
   nothing until it is known, and is drawn again when it changes (the rights were the APM's all along);
3. the plus on the green buttons (dark red in some fonts) is a plain + in the button's own colour.
index.html, and the same words in tools/patch_NEWPERSON.py and tools/patch_POSTEAM.py. Idempotent."""
import os, sys
T = os.path.dirname(os.path.abspath(__file__)); P = os.path.join(os.path.dirname(T), 'index.html')
PLUS = [("➕ Add a person</button>';", "+ Add a person</button>';"), ("'➕ Add them and make the sign-in'", "'+ Add them and make the sign-in'"),
        ('data-a="again">➕ Add another person<', 'data-a="again">+ Add another person<'), ("['add', '➕ Add a person']", "['add', '+ Add a person']")]
R = [("(phone ? 'top:78px;right:10px' : 'right:24px;bottom:' + (s(t.style.bottom) || '24px')) + ';background:#fff;color:' + GREEN + ';border:2px solid ' + GREEN + ';border-radius:999px;padding:8px 14px;font:800 13px Inter,Arial,sans-serif;",
      "(phone ? 'top:calc(3px + env(safe-area-inset-top,0px));right:62px' : 'right:24px;bottom:' + (s(t.style.bottom) || '24px')) /* patch NEWPERSON2: not over the home's own buttons */ + ';background:#fff;color:' + GREEN + ';border:2px solid ' + GREEN + ';border-radius:999px;' + (phone ? 'padding:4px 12px;font:800 12px/18px' : 'padding:8px 14px;font:800 13px') + ' Inter,Arial,sans-serif;"),
     ("    t.innerHTML = '👋 Start here';\n",
      "    t.innerHTML = '👋 Start here';\n    if (phone && !D.getElementById('gc-starttag-css')) { var stc = D.createElement('style'); stc.id = 'gc-starttag-css'; stc.textContent = 'html._fieldmode:not(:has(#_gcJobPick.gc-fh)) #_gcHelpWelcome[data-gc-welcome-folded],html._fieldmode:has(#_gcJobDash) #_gcHelpWelcome[data-gc-welcome-folded]{display:none!important}'; D.head.appendChild(stc); }   /* patch NEWPERSON2: on the home only */\n"),
     ("esc(myName()) + ' · ' + esc(((k === 'pm' && W._gcIAmApm && W._gcIAmApm()) ? 'Assistant PM' : ROLE_NAMES[k]) || '') + ' · ' + esc(dt)", "[myName(), k === 'pm' ? pmWord() : ROLE_NAMES[k], dt].filter(Boolean).map(esc).join(' · ')"),
     ("function sigOf(m){\n  return JSON.stringify([rk(), myName(),", """/* patch NEWPERSON2: an Assistant PM works the PM's screens but never reads as a PM; no word until the people list or the sign-in's position is here */
function pmWord(){
  try { if (W._gcIAmApm && W._gcIAmApm()) return 'Assistant PM'; if (!(W._gcRP && W._gcRP.profile && W._gcRP.profile()) && !arr(W._crm && W._crm.users).length) return ''; } catch (e) {}
  return ROLE_NAMES.pm;
}
function sigOf(m){
  return JSON.stringify([rk(), pmWord(), myName(),"""),
] + PLUS
def go(p, rules, must):
    t = open(p, encoding='utf-8', newline='').read(); n = 0
    for a, b in rules:
        if (a in b and b in t) or (a not in t and (b in t or not must)): continue
        if t.count(a) != 1: sys.exit('NEWPERSON2: %d of %s in %s' % (t.count(a), a[:70], os.path.basename(p)))
        t = t.replace(a, b); n += 1
    if n: open(p, 'w', encoding='utf-8', newline='').write(t)
    return n
if 'function pmWord(){' in open(P, encoding='utf-8', newline='').read(): print('NEWPERSON2 already patched'); sys.exit()   # patch NEWPERSON3 changed some of its lines afterwards
n = go(P, R, True) + go(os.path.join(T, 'patch_NEWPERSON.py'), PLUS, False) + go(os.path.join(T, 'patch_POSTEAM.py'), PLUS, False)
print('NEWPERSON2 patched (%d)' % n if n else 'NEWPERSON2 already patched')
