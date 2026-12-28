#!/usr/bin/env python3
"""patch PLANOPEN (12/28): a PM or superintendent on the phone taps a plan's name under 📄 Documents of a job. A big plan set, or a file kept as a plain web address, did not
open: only its name came up at the bottom for a second. A big plan set now opens in its own tab (a signed address, asked for at the tap), a web address opens as it is.
tools/fieldsimple.js is updated word for word. Idempotent."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
R = [("function viewDoc(it, p){\n  if (it.url && !it.file) { try", """/* patch PLANOPEN: the tab is opened with the tap (a phone blocks one opened later), the address follows */
function openPlan(o, it){
  var w = null; try { w = W.open('', '_blank'); if (w) w.opener = null; } catch (e) {} stat(o, 'Opening ' + esc(it.name || it.t) + '…');
  W.fetch('/.netlify/functions/bigplans', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() }, body: JSON.stringify({ action: 'sign', id: it.id }) }).then(function(r){ return r.json(); }).then(function(r){
    if (!r || !r.ok || !r.url) throw new Error((r && r.error) || 'no link'); if (w && !w.closed) w.location.href = r.url; else FD().saveUrl(r.url, it.name); stat(o, '✓ ' + esc(it.name || it.t) + ' is open in its own tab.', 'ok');
  }).catch(function(e){ try { if (w) w.close(); } catch (x) {} stat(o, 'Could not open ' + esc(it.name || it.t) + (W.navigator.onLine === false ? ' — no signal. Try again when you have one.' : ' — ' + esc(s(e && e.message))), 'warn'); });
}
function viewDoc(it, p, o){
  if (it.big && o) return openPlan(o, it);
  if (it.url && !it.ref && !(it.d && /^data:/.test(s(it.d.data)))) { try"""),
 ("    if (a === 'view') return viewDoc(it, p);\n", "    if (a === 'view') return viewDoc(it, p, o);\n")]
def one(p):
    t = open(p, encoding='utf-8', newline='').read(); n = 0
    for a, b in R:
        if b in t: continue
        if t.count(a) != 1: sys.exit('PLANOPEN: %d places in %s' % (t.count(a), os.path.basename(p)))
        t = t.replace(a, b); n += 1
    if not n: print('PLANOPEN: already patched', os.path.basename(p)); return
    open(p, 'w', encoding='utf-8', newline='').write(t); print('PLANOPEN: patched', os.path.basename(p))
one(P)
if len(sys.argv) < 2: one(os.path.join(here, 'fieldsimple.js'))
