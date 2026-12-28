#!/usr/bin/env python3
"""patch GCFORM: job page › 🏗 Bidding to › ＋ Add GC / ✏️ asked six questions one after another in the browser's grey boxes; Cancel on
the last one lost all five answers. Now one form with six boxes, what is wrong is said in the form. index.html + the copy tools/bidgc_tail.js. Idempotent."""
import pathlib
R = pathlib.Path(__file__).resolve().parent.parent
A, Z = "  var name = W.prompt('GC company name:'", "  if (g.id) setOne(pid, g.id, o); else add(pid, o);\n"
NEW = """  /* patch GCFORM: one form (it was six grey browser boxes in a row) */
  var old = D.getElementById('gc-bidgc-form'); if (old) old.remove();
  var o = D.createElement('div'), F = [['name', 'GC company *', 'text'], ['contact', 'Contact person', 'text'], ['email', 'E-mail', 'email'], ['phone', 'Phone', 'tel'], ['amount', 'Bid amount sent ($)', 'text'], ['sentDate', 'Date sent', 'date']];
  o.id = 'gc-bidgc-form'; o.setAttribute('data-gc-keep', '1'); o.style.cssText = 'position:fixed;inset:0;z-index:2147482996;background:rgba(17,24,39,.45);display:flex;align-items:center;justify-content:center;padding:14px;font:14px Inter,Arial,sans-serif;color:#0f172a';
  o.innerHTML = '<form novalidate role="dialog" aria-modal="true" aria-label="GC we bid to" style="background:#fff;border-radius:14px;padding:16px;width:480px;max-width:100%;max-height:88vh;overflow:auto;box-sizing:border-box"><b style="font-size:16px">🏗 ' + (g.id ? 'Change ' + esc(g.name) : 'Add a GC we bid to') + '</b><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;margin:12px 0">'
    + F.map(function(f){ return '<label style="font-weight:600;font-size:12.5px">' + f[1] + '<input name="' + f[0] + '" type="' + f[2] + '"' + (f[0] === 'amount' ? ' inputmode="decimal"' : '') + ' value="' + esc(g[f[0]]) + '" autocomplete="off" style="display:block;width:100%;box-sizing:border-box;margin-top:4px;min-height:40px;padding:8px 10px;border:1px solid #cbd5e1;border-radius:8px;font:16px Inter,Arial,sans-serif"></label>'; }).join('')
    + '</div><div class="m">Not sent yet? Leave the amount and the date empty.</div><div data-gf-say role="alert" style="color:#991b1b;font-weight:600;min-height:20px;margin-top:6px"></div><div style="display:flex;gap:8px;justify-content:flex-end"><button type="button" data-gf-x style="min-height:40px;padding:8px 14px;border:1px solid #cbd5e1;background:#fff;border-radius:8px;font:600 14px Inter,Arial,sans-serif;cursor:pointer">Cancel</button><button type="submit" style="min-height:40px;padding:8px 16px;border:0;background:#15803d;color:#fff;border-radius:8px;font:700 14px Inter,Arial,sans-serif;cursor:pointer">Save</button></div></form>';
  o.addEventListener('click', function(e){ if (e.target === o || (e.target.closest && e.target.closest('[data-gf-x]'))) o.remove(); });
  o.firstChild.addEventListener('submit', function(e){
    e.preventDefault(); var v = {}, say = function(t, k){ o.querySelector('[data-gf-say]').textContent = t; o.querySelector('[name=' + k + ']').focus(); }; F.forEach(function(f){ v[f[0]] = s(o.querySelector('[name=' + f[0] + ']').value); });
    if (!v.name) return say('Type the GC\\'s company name.', 'name'); v.amount = v.amount.replace(/[$,\\s]/g, ''); if (v.amount && !isFinite(Number(v.amount))) return say('The bid amount must be a number.', 'amount');
    if (g.id) setOne(pid, g.id, v); else add(pid, v); o.remove(); if (W._gcToast) W._gcToast(g.id ? 'Saved.' : v.name + ' added.');
  });
  D.body.appendChild(o); ST.call(W, function(){ var n = o.querySelector('[name=name]'); if (n) n.focus(); }, 60);
"""
n = 0
for f in ('index.html', 'tools/bidgc_tail.js'):
    p = R / f; t = p.read_text(encoding='utf-8')
    if NEW in t: continue
    assert t.count(A) == 1, f; i = t.index(A); j = t.index(Z, i) + len(Z); assert j - i < 1500, f
    p.write_text(t[:i] + NEW + t[j:], encoding='utf-8'); n += 1
print('patched %d' % n if n else 'already patched')
