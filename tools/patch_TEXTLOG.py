#!/usr/bin/env python3
"""patch TEXTLOG: 💬 Text from the GrayCo number (the phone-number menu, patch PHONETEXT) on a lead is written on that lead — Notes & activity
and ✅ Contacted — the same way the lead's own 🏢 text box does it. The number menu said "saved on the record" but the lead stayed
"Not contacted" and its notes had nothing. Idempotent."""
import os, sys
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); n = 0
def ed(f, a, b):
    global n
    p = os.path.join(R, f); t = open(p, encoding='utf-8', newline='').read()
    if b in t: return
    if t.count(a) != 1: sys.exit('TEXTLOG %s: %d of: %s' % (f, t.count(a), a[:90]))
    open(p, 'w', encoding='utf-8', newline='').write(t.replace(a, b)); n += 1
A = "detail: { id: res.id, pid: payload.pid, rec: payload.rec, held: !!res.held } }"
ed('phonetext.js', A, "detail: { id: res.id, pid: payload.pid, rec: payload.rec, held: !!res.held, text: body } }")   # patch TEXTLOG
A = "W._gcLLFetch = function(id){ llFetch(id, true); };"
ed('index.html', A, """/* patch TEXTLOG: a text sent from the phone-number menu (phonetext.js) → on this lead too: Notes & activity + ✅ Contacted */
W.addEventListener('gc-phonetext-sent', function(ev){
  var d = ev && ev.detail || {}, r = d.rec || {}; if (r.kind !== 'lead' || !s(r.id) || !s(d.text)) return;
  try { Promise.resolve(patchLead(s(r.id), function(x){ llAct(x, '', 'text', '💬 Text from the GrayCo number: "' + s(d.text) + '"' + (d.held ? ' (scheduled)' : '')); if (!d.held) llFirst(x, nowIso()); })).then(function(){ if (UI.open === s(r.id) && D.getElementById('gcl-drawer')) openDrawer(s(r.id)); }, function(){}); } catch (e) {}
});
""" + A)
print('TEXTLOG patched (%d)' % n if n else 'TEXTLOG already patched')
