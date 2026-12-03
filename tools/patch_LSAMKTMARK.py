#!/usr/bin/env python3
"""patch LSAMKTMARK (owner 12/3: "marketing should be able to mark good or bad too"): the Marketing role sees 📞 Google calls and marks
a Google LSA lead 👍 Good (send to a PM) / 👎 Bad, like the office. By role, never by name. Usage: python3 tools/patch_LSAMKTMARK.py <repo root>"""
import sys, os
root = sys.argv[1] if len(sys.argv) > 1 else '.'
def edit(rel, pairs):
    p = os.path.join(root, rel); s = open(p, encoding='utf-8').read()
    for old, new in pairs:
        assert s.count(old) == 1, (rel, old[:80]); s = s.replace(old, new)
    open(p, 'w', encoding='utf-8').write(s)
MK = "(who.ok && (who.marketing === true || /marketing/i.test(String(who.role || '') + ' ' + String(who.profile || ''))))"
edit('netlify/functions/texts.js', [
  ("const r = await require('./_lib/smsalert.js').lsaMark(b, { name: s(who.name), email: low(who.email), admin: !!who.admin, office: !!who.office });",
   "const r = await require('./_lib/smsalert.js').lsaMark(b, { name: s(who.name), email: low(who.email), admin: !!who.admin, office: !!who.office || " + MK + " });   /* patch LSAMKTMARK */"),
  ("      if (!(who.admin || who.office)) return J(403, { ok: false, error: 'Only an admin or the office can do this.' }, C);\n      const SA = require('./_lib/smsalert.js');",
   "      const mktLsa = " + MK + ";   /* patch LSAMKTMARK: marketing marks Good / Bad like the office */\n      if (!(who.admin || who.office || mktLsa)) return J(403, { ok: false, error: 'Only an admin, the office or marketing can do this.' }, C);\n      const SA = require('./_lib/smsalert.js');"),
  ("      const me = { name: s(who.name), email: low(who.email), admin: !!who.admin, office: !!who.office };\n      if (qs.lsaleads && m === 'GET') {",
   "      const me = { name: s(who.name), email: low(who.email), admin: !!who.admin, office: !!who.office || mktLsa, marketing: mktLsa };\n      if (qs.lsaleads && m === 'GET') {"),
  ("admin: !!who.admin, office: !!who.office, assign: !!(who.admin || who.office), owners:",
   "admin: !!who.admin, office: !!who.office || mktLsa, marketing: mktLsa, assign: !!(who.admin || who.office || mktLsa), owners:"),
])
edit('netlify/functions/_lib/smsalert.js', [
  ("' Nothing to do unless it is junk — the owners and the offic",
   "' Mark it 👍 Good (send to a PM) or 👎 Bad in Leads → 📞 Google calls if you know — the owners and the offic"),
])
edit('index.html', [
  ("function staffOk(){ return admin() || officeOnly(); }",
   "function mktRole(){ var u = me(); return /marketing/i.test(s(u.role) + ' ' + s(u.profile) + ' ' + s(u.title)); }   /* patch LSAMKTMARK */\nfunction staffOk(){ return admin() || officeOnly() || mktRole(); }"),
])
print('LSAMKTMARK: patched')
