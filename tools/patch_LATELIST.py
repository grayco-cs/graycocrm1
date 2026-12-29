#!/usr/bin/env python3
"""patch LATELIST (12/28, a brand new phone in a real browser; live too): something typed while the first load is still held back is kept.
While a sheet or a form is open, a list that comes in from the office is shown (the page's view) and the list the page saves from is drawn later. A person's own tap does not wait: it is put on the list the page
saves from, and on a new phone that list is still empty, or the job that just came in is not in it. The note was put on nothing: the phone said "Posted" and it was on no screen, no disk and never sent.
Now, when a person's change is on a record that shows but is not in that list yet, the shown list is taken along: the change lands, and the held list is joined with it when it is drawn. A record that was in that
list before and was taken off, or that is deleted, does not come back. Jobs, invoices, expenses, schedule, leads, documents, staff, customers. index.html (the last setter layer). Idempotent.
usage: python3 tools/patch_LATELIST.py [dir]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(R, 'index.html'); t = open(P, encoding='utf-8', newline='').read()
if 'patch LATELIST' in t: print('index.html: already patched'); sys.exit(0)
PAIRS = [("window.__gcSafeSetter = function(name, raw){\n", """/* patch LATELIST: a person's change on a record that shows, but is not in the list the page saves from yet (its first load is held back while a form is open): the shown list is taken along */
var WASIN = {};
function late(name, fn, prev){
  var nx = fn(prev);
  try{
    if(!Array.isArray(prev) || !Array.isArray(nx)) return nx; var had = WASIN[name] || (WASIN[name] = new Set()), on = new Set();
    for(var i = 0; i < prev.length; i++){ var id = idOf(prev[i]); if(id){ on.add(id); had.add(id); } }
    var view = screenList(name); if(!Array.isArray(view) || view === prev) return nx;
    var miss = new Map(), more = view.filter(function(r){ var q = idOf(r); return q && !on.has(q) && !had.has(q); }); if(!more.length) return nx;
    window._gcLiveRows(KEY_OF[name], more).forEach(function(r){ miss.set(idOf(r), r); });
    if(!miss.size) return nx; var all = fn(prev.concat(Array.from(miss.values()))); if(!Array.isArray(all)) return nx;
    return all.some(function(r){ var m = miss.get(idOf(r)); return m && m !== r; }) ? all : nx;   /* the change is on one of them */
  }catch(e){ return nx; }
}
window.__gcSafeSetter = function(name, raw){
"""),
("    if(typeof v === 'function'){ var cv = v; v = function(prev){ return pastCopy(cv(prev), prev); };",
 "    if(typeof v === 'function' && how === 'page'){ var lv = v; v = function(prev){ return late(name, lv, prev); }; arguments[0] = v; }   /* patch LATELIST */\n    if(typeof v === 'function'){ var cv = v; v = function(prev){ return pastCopy(cv(prev), prev); };")]
for a, b in PAIRS:
    if t.count(a) != 1: print('patch_LATELIST: a place was found %d times: %s' % (t.count(a), a[:90])); sys.exit(1)
    t = t.replace(a, b)
open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print('index.html: patched LATELIST')
