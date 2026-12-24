#!/usr/bin/env python3
"""patch LEFTPERSON: "Mark as no longer employed" ends the sign-in in the same press and says so only when the server confirmed it; then one card: their open
jobs, leads and schedule entries and one pick for who takes them. Someone who comes back starts clean (no old second role, estimating, office or
payroll mark on the people record), and the people record keeps which sign-in is theirs (signInEmail). The block is tools/leftperson.js. After patch NEWPERSON. With onesource.js (🧮 Data check line) and
netlify/functions/_lib/positions-store.js (a switched-off row that comes back: payroll, profile and marketing written anew). Idempotent."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); page = os.path.join(os.path.dirname(here), 'index.html')
t = open(page, encoding='utf-8', newline='').read(); o = t
b = '<script id="gc-patch-leftperson">\n' + open(os.path.join(here, 'leftperson.js'), encoding='utf-8').read() + '</script>\n'
i = t.find('<script id="gc-patch-leftperson">')
if i >= 0: j = t.index('</script>\n', i) + 10; t = t[:i] + b + t[j:]
else:
    k = t.index('<script id="gc-patch-givesub">'); t = t[:k] + b + t[k:]
for a, c in [
  ("(typeof window._gcTeamAccess==='function'?'<div style=\"margin-top:10px;padding:10px;border:1px solid #fcd34d", "(typeof window._gcTeamAccess==='function'&&!window._gcLeftCard/* patch LEFTPERSON */?'<div style=\"margin-top:10px;padding:10px;border:1px solid #fcd34d"),
  ("      var _si=document.getElementById('_ob_signin');", "      if(window._gcLeftCard) window._gcLeftCard(document.getElementById('_ob_msg'), nm);   /* patch LEFTPERSON: their sign-in, their open work */\n      var _si=document.getElementById('_ob_signin');"),
  ("They stop appearing as an employee and every rule naming them switches off.')) return;", "They stop appearing as an employee, every rule naming them switches off, and their sign-in ends now.'/* patch LEFTPERSON */)) return;"),
  ("Object.assign({}, u, { departed: false, tombstoned: false }, stampP(", "Object.assign({}, u, { departed: false, tombstoned: false }, backClean(u), stampP("),
  ("stampP(u, { role: p.role, title: p.title, email: p.email }), { email: p.email },", "stampP(u, { role: p.role, title: p.title, email: p.email }), { email: p.email, signInEmail: low(p.email) },"),
  ("next = cur.concat([{ id: newId(), name: p.name, email: p.email, password: '',", "next = cur.concat([{ id: newId(), name: p.name, email: p.email, signInEmail: low(p.email), password: '',"),
  ("function peopleRec(p){\n", "function backClean(u){ return u.departed || u.active === false ? { role2: '', profile: '', canEstimate: false, payroll: false, office: false, marketing: false, admin: false, isAdmin: false } : {}; }   /* patch LEFTPERSON: back again = the position picked now, nothing of the old one */\nfunction peopleRec(p){\n")]:
    if c in t: continue
    if t.count(a) != 1: sys.exit('LEFTPERSON: %d of %s' % (t.count(a), a[:70]))
    t = t.replace(a, c)
if t == o: print('LEFTPERSON already patched'); sys.exit()
open(page, 'w', encoding='utf-8', newline='').write(t); print('LEFTPERSON patched')
