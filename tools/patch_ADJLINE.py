#!/usr/bin/env python3
"""ADJLINE: a claim e-mail that names the adjuster itself ("Adjuster: Ada Adjuster 901-555-0177") hid the CRM's own clean adjuster line, so the claim page showed no adjuster.
Every "Adjuster:" line is looked at now (the first one with a phone or an e-mail counts), and a phone right behind the name is taken too.
The rule is word for word the same in netlify/functions/_lib/insrule.js (edited together). A second run changes nothing."""
import sys, os
OLD = r"""  var m = words(r).map(function(w){ return /(?:^|\n)\s*Adjuster:[ \t]*([^\n]{2,200})/i.exec(w); }).filter(Boolean)[0]; if (!m) return o;
  m[1].split(' · ').map(s).filter(Boolean).forEach(function(v){ if (/^\S+@\S+\.\S+$/.test(v)) o.email = o.email || v; else if (v.replace(/\D/g, '').length >= 10 && !/[a-z]{4,}/i.test(v)) o.phone = o.phone || v; else if (!o.name) o.name = personName(v); });
  return o.phone || o.email ? o : { name: '', phone: '', email: '' };   /* a remark that starts with "Adjuster:" is not an adjuster: his line has a phone or an e-mail */
"""
NEW = r"""  var best = null; words(r).forEach(function(w){ var re = /(?:^|\n)[ \t]*Adjuster:[ \t]*([^\n]{2,200})/gi, m, c; while ((m = re.exec(w))) { c = adjLine(m[1]); if (!c.phone && !c.email) continue; if (best && best.name && c.name === best.name) { best.phone = best.phone || c.phone; best.email = best.email || c.email; } else if (!best || (!best.name && c.name)) best = c; } });   /* patch ADJLINE: every such line, not only the first (the e-mail's own words come before ours) */
  return best || o;   /* a remark that starts with "Adjuster:" is not an adjuster: his line has a phone or an e-mail */
"""
OLD2 = "function adjOf(r){\n"
NEW2 = r"""function adjOf(r){
  function adjLine(t){ var c = { name: '', phone: '', email: '' }, q = /^(.*[a-z.)])[ ,]+(\(?\d{3}\)?[ .-]?\d{3}[ .-]?\d{4})$/i.exec(s(t)); if (q && !/ · /.test(t) && personName(q[1])) t = q[1] + ' · ' + q[2];   /* "Ada Adjuster 901-555-0177" */
    s(t).split(' · ').map(s).filter(Boolean).forEach(function(v){ if (/^\S+@\S+\.\S+$/.test(v)) c.email = c.email || v; else if (v.replace(/\D/g, '').length >= 10 && !/[a-z]{4,}/i.test(v)) c.phone = c.phone || v; else if (!c.name) c.name = personName(v); });
    return c; }
"""
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); done = 0
for p in sys.argv[1:] or ['index.html', 'netlify/functions/_lib/insrule.js']:
    f = os.path.join(root, p); t = open(f, encoding='utf-8', newline='').read()
    if 'patch ADJLINE' in t: print(p + ': already patched'); continue
    assert t.count(OLD) == 1 and t.count(OLD2) >= 1, p + ': anchor not found'
    a = t.index(OLD); b = t.rindex(OLD2, 0, a); assert a - b < 600
    t = t[:b] + NEW2 + t[b + len(OLD2):a] + NEW + t[a + len(OLD):]
    open(f, 'w', encoding='utf-8', newline='').write(t); print(p + ': patched')
