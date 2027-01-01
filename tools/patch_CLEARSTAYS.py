#!/usr/bin/env python3
"""CLEARSTAYS: a box a person empties stays empty, and a search box is never filled again by itself.
The draft guardian (keeps typing that a redraw wiped) also put back text that was cleared on purpose: search on
Leads, clear it, tap elsewhere, and the old search was back, so leads looked gone. Typing lost to a redraw still comes back."""
import io, os
P = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html')
t = io.open(P, encoding='utf-8', newline='').read(); o = t
R = [
 ("    if(el.matches && el.matches('._peChk,._caNo,[data-srref]')) return false;   /* patch BILLONCE */\n",
  "    if(el.matches && el.matches('._peChk,._caNo,[data-srref]')) return false;   /* patch BILLONCE */\n    if(el.type==='search' || (el.tagName==='INPUT' && /^\\W*(search|find|filter)\\b/i.test(el.getAttribute('placeholder')||''))) return false;   /* patch CLEARSTAYS: a search is not work to lose */\n"),
 ("  document.addEventListener('input', function(e){ remember(e.target); }, true);\n  document.addEventListener('change', function(e){ remember(e.target); }, true);\n\n  // React-safe",
  "  /* patch CLEARSTAYS: emptied by the person in it = meant; forget the draft (also under another position) */\n  function forget(e){\n    var el=e.target; if(!watchable(el) || el.value!=='' || !(e.isTrusted || document.activeElement===el)) return;\n    var s=sig(el); if(!s) return; var b=s.slice(0, s.lastIndexOf('|')+1), named=b.split('|').slice(2).join('')!=='', d=drafts(), n=0;\n    Object.keys(d).forEach(function(k){ if(k===s || (named && k.slice(0, k.lastIndexOf('|')+1)===b)){ delete d[k]; n++; } }); if(n) saveDrafts(d);\n  }\n  document.addEventListener('input', function(e){ remember(e.target); forget(e); }, true);\n  document.addEventListener('change', function(e){ remember(e.target); }, true);\n\n  // React-safe"),
]
for a, b in R:
    if b in t: continue
    assert t.count(a) == 1, ('CLEARSTAYS anchor', t.count(a), a[:90]); t = t.replace(a, b)
if t == o: print('CLEARSTAYS: already patched')
else: io.open(P, 'w', encoding='utf-8', newline='').write(t); print('CLEARSTAYS: patched')
