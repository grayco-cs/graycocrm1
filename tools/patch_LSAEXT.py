#!/usr/bin/env python3
"""patch LSAEXT: Google sometimes gives its own number with an extension, "(888) 555-0166 ext. 013" (patch LSAGOOGLE). Two lead cards took the last ten
digits of it, "(555) 010-0013": somebody else's phone. They now show and call the right number, and every tap-to-call link dials the
extension after the number answers. The portal's copy of the same rule (texts, sign-in) is in portal-access.js and five _lib files."""
import os, sys
F = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D0 = "function digits(v){ return s(v).replace(/\\D/g, '').slice(-10); }\nfunction cardHtml(L, field){"
D1 = "function digits(v){ return s(v).replace(/\\s*(?:ext\\.?|x)\\s*\\d{1,8}\\s*$/i, '').replace(/\\D/g, '').slice(-10) + (/(?:ext\\.?|x)\\s*(\\d{1,8})\\s*$/i.test(s(v)) ? ',' + RegExp.$1 : ''); }   /* patch LSAEXT */\nfunction cardHtml(L, field){"
BLOCK = """<script id="gc-patch-lsaext">/* patch LSAEXT: a tap on a phone number with an extension calls the number and then dials the extension (a comma is a pause) */
document.addEventListener('click', function(e){
  var a = e.target && e.target.closest ? e.target.closest('a[href^="tel:"]') : null; if (!a) return;
  var v = a.getAttribute('href').slice(4); try { v = decodeURIComponent(v); } catch (x) {} if (/[,;]/.test(v) || /^\\s*(\\+(?!1)|011)/.test(v)) return;
  var d = v.replace(/\\D/g, ''); if (d.length > 11 && d.charAt(0) === '1') d = d.slice(1); if (d.length < 11 || (d.length === 11 && d.charAt(0) === '1') || d.length > 18) return;
  a.setAttribute('href', 'tel:' + d.slice(0, 10) + ',' + d.slice(10));
}, true);
</script>
"""
t = open(F, encoding='utf-8', newline='').read()
def once(x, a, b):
    if x.count(a) != 1: print('LSAEXT: expected 1, found', x.count(a), 'of', a[:80]); sys.exit(1)
    return x.replace(a, b)
if 'patch LSAEXT' in t: print('LSAEXT: already patched'); sys.exit(0)
# 1. the "New lead for you" card (tools/newlead_tail.js is the same block)
t = once(t, D0, D1)
# 2. "What they said" on the lead page
t = once(t, "ph = s(l.phone || l.clientPhone || c0.phone || liObj(it.contact).phone || ex.smsFrom).replace(/\\D/g, '').slice(-10);\n",
  "ph = s(l.phone || l.clientPhone || c0.phone || liObj(it.contact).phone || ex.smsFrom), xt = (/(?:ext\\.?|x)\\s*(\\d{1,8})\\s*$/i.exec(ph) || ['', ''])[1];   /* patch LSAEXT */\n  ph = ph.replace(/\\s*(?:ext\\.?|x)\\s*\\d{1,8}\\s*$/i, '').replace(/\\D/g, '').slice(-10);\n")
t = once(t, "facts: facts, phone: ph.length === 10 ? ph : '', src: src };", "facts: facts, phone: ph.length === 10 ? ph : '', ext: ph.length === 10 ? xt : '', src: src };")
t = once(t, "(i.phone ? '<a href=\"tel:' + esc(i.phone) + '\" data-li-tel style=\"margin-left:auto;font-weight:700;color:#1d4ed8;text-decoration:none\">📞 ' + esc(recTidy(i.phone)) + '</a>'",
  "(i.phone ? '<a href=\"tel:' + esc(i.phone + (i.ext ? ',' + i.ext : '')) + '\" data-li-tel style=\"margin-left:auto;font-weight:700;color:#1d4ed8;text-decoration:none\">📞 ' + esc(recTidy(i.phone) + (i.ext ? ' ext. ' + i.ext : '')) + '</a>'")
i = t.rindex('</script>') + 9
if t[i:i + 1] == '\n': i += 1
t = t[:i] + BLOCK + t[i:]
P = os.path.join(R, 'tools/newlead_tail.js'); n = open(P, encoding='utf-8', newline='').read()
if 'patch LSAEXT' not in n: n = once(n, D0, D1); open(P, 'w', encoding='utf-8', newline='').write(n)
open(F, 'w', encoding='utf-8', newline='').write(t); print('LSAEXT: patched')
