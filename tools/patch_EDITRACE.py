#!/usr/bin/env python3
"""patch EDITRACE (12/24): a change made in the split second while the CRM brings a list in from the cloud is never replaced by the older copy.
The refresh reads this computer's saved copy, joins it with the cloud's and puts the result on the screen; a record edited in between was not in
what it read, so the older copy was drawn over it (and saved). Found by the "many PMs at once" test: the office gave a lead to another PM,
"Assigned to …" was said, and half a second later the old PM was back.
  1. gc-safe setter (every screen list goes through it): when a whole list comes in, a record whose copy on the screen was saved LATER than the
     one coming in stays (joined by the CRM's own union rule, so a deletion still wins), and is saved again.
  2. the start-up reader (disk → screen) joins leads / estimates / schedule / expenses / vendors with what is on the screen (as customers do).
  3. giving a lead to somebody says "done" only when it was saved.
Idempotent: a second run says "already patched".   usage: python3 tools/patch_EDITRACE.py [index.html]"""
import sys
P = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
s = open(P, encoding='utf-8', newline='').read()
if 'patch EDITRACE' in s: print('EDITRACE: already patched'); sys.exit(0)
def one(a, b):
    global s
    n = s.count(a)
    if n != 1: print('EDITRACE: anchor found %d times: %s' % (n, a[:90])); sys.exit(1)
    s = s.replace(a, b)
one("""    var u = toUpdate(v, name);
    if(!u){ stats.plain++; return raw.call(this, v); }
""", """    var u = toUpdate(v, name);
    if(!u){ stats.plain++; return raw.call(this, keepNewer(name, v)); }
""")
one("""var made = new WeakMap();
window.__gcSafeSetter = function(name, raw){""", """/* patch EDITRACE: a whole list comes in (a refresh) — a record the screen has a LATER saved copy of stays, and is saved again */
var AGAIN = {};
function keepNewer(name, list){
  var key = KEY_OF[name];
  return function(prev){
    try{
      if(!Array.isArray(prev) || !prev.length || prev === list) return list;
      var by = new Map(), out = null, kept = [];
      for(var i=0;i<prev.length;i++){ var id = idOf(prev[i]); if(id) by.set(id, prev[i]); }
      for(var j=0;j<list.length;j++){
        var w = list[j], p = by.get(idOf(w));
        if(!p || p === w || !(stampOf(p) > stampOf(w)) || !stampOf(w)) continue;
        var m = null; try{ m = typeof window._gcUnionMerge === 'function' ? window._gcUnionMerge(key, [w], [p]) : null; }catch(e){ m = null; }
        if(m && !m.length) continue;                                /* deleted: the deletion stands */
        if(!out) out = list.slice();
        out[j] = m && m[0] ? m[0] : p; kept.push(out[j]);
      }
      if(!out) return list;
      stats.newer = (stats.newer || 0) + kept.length; again(name, key, kept);
      return out;
    }catch(e){ return list; }
  };
}
function again(name, key, kept){                                    /* once, a moment later: the disk and the cloud get the kept copies too */
  var a = AGAIN[key] || (AGAIN[key] = { t: 0, ids: {} }); kept.forEach(function(r){ a.ids[idOf(r)] = r; }); if(a.t) return;
  a.t = setTimeout(function(){
    var ids = a.ids; delete AGAIN[key];
    Promise.resolve(typeof window.idbGet === 'function' ? window.idbGet(key) : null).then(function(disk){
      if(!Array.isArray(disk) || !disk.length) return;
      var n = 0, out = disk.map(function(r){ var k = ids[idOf(r)]; if(!k || !(stampOf(k) > stampOf(r))) return r; n++; return k; });
      if(n && typeof window.idbSet === 'function') window.idbSet(key, out);
      if(typeof window._supaUpsert === 'function') window._supaUpsert(key, out);
    }).catch(function(){});
  }, 400);
}
var made = new WeakMap();
window.__gcSafeSetter = function(name, raw){""")
LK = '%s(window._gcLoadKeep?window._gcLoadKeep("%s",%s):%s)'
for k, st, v in (('estimates', 'ga', 'B'), ('expenses', 'Nn', 'U'), ('schedule', 'rn', 'Z'), ('vendors', 'La', 'E'), ('leads', '$r', 'z')):
    one('const %s=await g("%s",[]);%s(%s)' % (v, k, st, v), 'const %s=await g("%s",[]);%s' % (v, k, LK % (st, k, v, v)))
one("""    return first.then(function(){ return save(id, replaceWith(function(x){ return GO.assignLine(x, a, to); })); }).then(function(){ drawAll(); return true; });""",
"""    return first.then(function(ok){ if (ok === false) { drawAll(); return false; }   /* patch EDITRACE: not saved = not done */
      return save(id, replaceWith(function(x){ return GO.assignLine(x, a, to); })).then(function(){ drawAll(); return true; }); });""")
open(P, 'w', encoding='utf-8', newline='').write(s); print('EDITRACE: patched')
