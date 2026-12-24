#!/usr/bin/env python3
"""patch PMINBOX (app watch 12/23): the Lead Inbox (its count, its list, an opened lead) follows the same rule as the Leads page. A PM saw every
unassigned company lead there and an "N new leads not assigned yet" count; now only the leads that are his ("PMs get leads only from admin or
office"). Admins, the office and everyone whose Leads page shows all leads: unchanged. The reminders and imports still read the whole list.
index.html. Test: tools/tests/test_PMINBOX.mjs. Idempotent."""
import os, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, 'index.html')
SEEN = '''/* patch PMINBOX: what THIS person may see in the inbox: the Leads page's own rule (_gcLeadScope), one answer per list for 3 s */
var SEEN_C = { ref: null, k: '', at: 0, ids: null };
function seenLeads(){
  var list = inboxLeads(), LS = window._gcLeadScope, sc = null;
  try { sc = LS && LS.of ? LS.of() : null; } catch (e) {}
  if (!sc || sc.kind === 'all') return list;
  var k = s(sc.kind) + '|' + s(sc.label), L = leads();
  if (!(SEEN_C.ids && SEEN_C.ref === L && SEEN_C.k === k && Date.now() - SEEN_C.at < 3000)) { var o = {}; try { LS.visible().forEach(function(id){ o[id] = 1; }); } catch (e) {} SEEN_C = { ref: L, k: k, at: Date.now(), ids: o }; }
  return list.filter(function(l){ return SEEN_C.ids[l.id] === 1; });
}
'''
R = [
 ("function newCount(){ return inboxLeads().filter(isNew).length; }", SEEN + "function newCount(){ return seenLeads().filter(isNew).length; }", 1),
 ("  var list = inboxLeads();\n  if (UI.show === 'new')", "  var list = seenLeads();\n  if (UI.show === 'new')", 1),
 ("  var l = inboxLeads().filter(function(x){ return x.id === LX.open; })[0];", "  var l = seenLeads().filter(function(x){ return x.id === LX.open; })[0];", 1),
 ("P = window._gcPrimeSub; inboxLeads().forEach(function(l){", "P = window._gcPrimeSub; seenLeads().forEach(function(l){", 2),
 ("  var out = inboxLeads().filter(function(l){ return !o.unassigned || isNew(l); })", "  var out = seenLeads().filter(function(l){ return !o.unassigned || isNew(l); })", 1),
]
t = open(p, encoding='utf-8', errors='surrogateescape', newline='').read(); n = 0
for a, b, c in R:
    if b in t: continue
    if t.count(a) != c: sys.exit('PMINBOX: %d of: %s' % (t.count(a), a[:90]))
    t = t.replace(a, b); n += 1
if n: open(p, 'w', encoding='utf-8', errors='surrogateescape', newline='').write(t)
print('PMINBOX: %d edits' % n if n else 'PMINBOX: already patched')
