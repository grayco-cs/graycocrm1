"""patch ESTSIMPLE (owner 12/22: the manual estimate builder has "way too much going on, simplify"; "don't have that autosave is on thing").
The block is tools/estsimple.js word for word, in front of gc-patch-estsigned; small hooks in EST3's bar and ⋯ More, the builder's line and
the save words: nothing while saves land, words only when one has not landed for 20 seconds. Run twice = already patched."""
import os, sys
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); P = os.path.join(R, 'index.html')
src = open(P, encoding='utf-8', newline='').read(); was = src
blk = '<script id="gc-patch-estsimple">\n' + open(os.path.join(R, 'tools/estsimple.js'), encoding='utf-8').read() + '</script>\n'
if '<script id="gc-patch-estsimple">' in src:
    a = src.index('<script id="gc-patch-estsimple">'); b = src.index('</script>\n', a) + len('</script>\n'); src = src[:a] + blk + src[b:]
else:
    k = '<script id="gc-patch-estsigned">'; assert src.count(k) == 1; src = src.replace(k, blk + k)
REP = [
 ("  decorateLines();\n}\n/* ⚠️ on a line whose newest price", "  decorateLines();\n  try { if (W._gcEstSimple) W._gcEstSimple.paint(); } catch (e) { warn(e); }   /* patch ESTSIMPLE */\n}\n/* ⚠️ on a line whose newest price"),
 ("function editMore(anchor){\n  menuEl(anchor, [\n", "function editMore(anchor){\n  var ep = W._gcEstSimple;   /* patch ESTSIMPLE: the bar's other buttons are here */\n  menuEl(anchor, (ep ? ep.more() : []).concat([\n"),
 ("    ['⧉ Save as a separate copy', dup], ['🕘 Versions", "    ['🕘 Versions"),
 ("    ['🔄 Refresh from the company', function(){ if (W._gcRefreshCompanyEstimates) W._gcRefreshCompanyEstimates(); }]\n  ]);\n}\nfunction openTemplates()", "    ['🔄 Refresh from the company', function(){ if (W._gcRefreshCompanyEstimates) W._gcRefreshCompanyEstimates(); }]\n  ], ep ? ep.last() : []));\n}\nfunction openTemplates()"),
 ("'No job linked yet', esIs(rec) ? 'to look at only' : 'saves by itself'].join(' · ')", "'No job linked yet', esIs(rec) ? 'to look at only' : ''].filter(Boolean).join(' · ')"),
 ("if (spans[1]) spans[1].textContent = 'Saves by itself';", "if (spans[1]) spans[1].textContent = '';"),
 ('return`<div class="el" data-lineid="${l.id}">\n', 'return`<div class="el" data-lineid="${l.id}"${window.__epLines&&window.__epLines[l.id]?\' data-ep-on="1"\':\'\'}>\n'),
 ('        <button class="btn sm del ghost" data-dlid="${l.id}"', '        <button type="button" class="ep-ln" data-ep-line="${l.id}" aria-label="More for this line" aria-expanded="${!!(window.__epLines&&window.__epLines[l.id])}">⋯</button>\n        <button class="btn sm del ghost" data-dlid="${l.id}"'),
 ("'@media (max-width:600px){.etc-strip .etc-chips{display:none}#et-strip-info{font-size:11px}}'", "'@media (max-width:600px){#et-strip-info{font-size:11px}}'"),
 ("  if (el.__h !== h) { el.innerHTML = h; el.__h = h; }\n}\nfunction css(){\n  if ($('gc-esttypes-css')) return;", "  if (el.__h !== h) { el.innerHTML = h; el.__h = h; try { if (window._gcEstSimple) window._gcEstSimple.paint(); } catch (e) {} }   /* patch ESTSIMPLE */\n}\nfunction css(){\n  if ($('gc-esttypes-css')) return;"),
 ("          toast('✅ Estimate saved — '+arr.length+' on file, shared with the company.', '#16a34a');", "          /* patch ESTSIMPLE: it saves by itself and says nothing; only a save that did not land speaks up */"),
]
for a, b in REP:
    if b in src: continue
    assert src.count(a) == 1, (a[:90], src.count(a)); src = src.replace(a, b)
a = src.index("  var h, cls = '';\n  if (EB.savedAt && EB.savedAt >= EB.draftAt)") if "  if (EB.savedAt && EB.savedAt >= EB.draftAt) h = 'Saved ✓ '" in src else -1
if a >= 0:
    b = src.index("  if (el.innerHTML !== h) el.innerHTML = h;", a)
    src = src[:a] + """  /* patch ESTSIMPLE (owner 12/22: "don't have that autosave is on thing, we know it is"): quiet while saves land */
  var h = '', cls = '', late = !!(EB.draftAt && !(EB.savedAt && EB.savedAt >= EB.draftAt));
  try { if (typeof W._gcUnsent === 'function' && W._gcUnsent().some(function(x){ return x && /estimates|__est__gc_ests_v2/.test(x.key); })) late = true; } catch (e) {}
  if (!late) EB.lateAt = 0; else if (!EB.lateAt) EB.lateAt = Date.now();
  if (late && Date.now() - EB.lateAt > 20000) { h = '⚠ Not sent to the CRM yet<small>kept on this device, still trying</small>'; cls = 'wait'; }
""" + src[b:]
if src == was: print('already patched'); sys.exit(0)
open(P, 'w', encoding='utf-8', newline='').write(src); print('patched')
