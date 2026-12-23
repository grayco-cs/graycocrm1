#!/usr/bin/env python3
"""patch ASKTEXT (found by the overnight press-every-button run, 12/23)
1. window._gcIn(msg, value): prompt(msg, value) for a click handler, asked on the page. First press: the sheet, returns null; its Save presses the same button
   again and the typed text comes back. Used on: approve / deny a sub's bill (Cancel used to APPROVE it), vendor credit limit / balance / due day, a sub's bid
   amount, supplier order note, product library rename. confirm → _gcOk: supplier document, product library remove, price index "Run now", clear past payroll rows.
2. PM Commissions: a person with no commission rate yet showed "undefined%" → "not set".   Idempotent."""
import os, sys
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
FN = '''W._gcIn = function(msg, val){   /* patch ASKTEXT: prompt(msg, val) for a click handler, asked on the page */
  var ev = W.event, el = ev && ev.type === 'click' ? ev.target : OKC && OKN() - OKC.at < 4000 ? OKC.el : null; msg = s(msg);
  if (OKD && OKD.msg === msg && OKD.text != null && OKN() - OKD.at < 8000) { var t = OKD.text; OKD = null; return t; }
  if (!el || !D.body) return W.prompt(msg, val);
  var i = msg.search(/\\n|\\? | \\(/), cut = i < 0 ? msg.length : msg.charAt(i) === '?' ? i + 1 : i;
  sheet({ title: msg.slice(0, cut).trim().replace(/:$/, ''), text: msg.slice(cut).trim().replace(/:$/, ''), input: { value: val }, choices: [{ label: /^add a note/i.test(msg) ? 'Approve' : /denying/i.test(msg) ? 'Deny' : 'Save', value: true, primary: true }] }).then(function(v){
    if (v == null) return; OKD = { msg: msg, text: s(v), at: OKN() };
    try { el.click(); } catch (e) {} });
  var o = D.getElementById('gc-sheet'); if (o) o.style.zIndex = '2147483647';
  return null;
};
'''
ANC = "/* two boxes on one sheet (a task and its detail"
E = []
def sub(a, b, n=1): E.append((a, b, n))
sub(ANC, FN + ANC)
sub("if (OKD && OKD.msg === msg && OKN() - OKD.at < 8000) { OKD = null; return true; }", "if (OKD && OKD.msg === msg && OKD.text == null && OKN() - OKD.at < 8000) { OKD = null; return true; }")
P = '(window._gcIn||window.prompt)('
sub("var _an=prompt('Add a note for the PM (optional) — leave blank to just approve:'); apAct(", "var _an=" + P + "'Add a note for the PM (optional) — leave blank to just approve:'); if(_an===null) return; apAct(")
for q in ("var _rsn=prompt('Why are you denying this? (this note goes back to the PM)')", "var _note=prompt('Why are you denying this invoice? (this note goes back to the PM)')",
          "const Xt=prompt(`Enter bid amount from ${vt.name}:`)", "const Je=prompt(`Current balance for ${ke.name}:`", "const Je=prompt(`Credit limit for ${ke.name}:`",
          "const Je=prompt(`Due day (1-31) for ${ke.name}:`", "const w=prompt(`Credit limit for ${B.name}:`)", "var txt = prompt('Order note for '", "nv = prompt('New name for “'"):
    sub(q, q.replace('prompt(', P))
C = '(window._gcOk||window.confirm)('
for q in ("if (!confirm('Remove this document from the supplier?'))", "sure = confirm('Remove “'", "!running && confirm('Check the national price index now", "if(rows.length && confirm('Clear all '+rows.length"):
    sub(q, q.replace('confirm(', C))
sub('["Comm %",X.commPct+"%"]', '["Comm %",X.commPct==null||X.commPct===""?"not set":X.commPct+"%"]')
def run(name, E):
    p = os.path.join(R, name); t = open(p, encoding='utf-8', newline='').read(); n = 0
    for a, b, k in E:
        if b in t: continue
        if t.count(a) != k: sys.exit('ASKTEXT %s: %d of %s' % (name, t.count(a), a[:70]))
        t = t.replace(a, b); n += 1
    if n: open(p, 'w', encoding='utf-8', newline='').write(t)
    print('ASKTEXT', name, 'patched %d' % n if n else 'already patched')
run('index.html', E)
run('tools/pastpay_tail.js', [e for e in E if 'Clear all' in e[0]])
