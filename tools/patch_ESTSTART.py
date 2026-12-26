#!/usr/bin/env python3
"""ESTSTART: an estimate added right after the CRM opens stays on the screen.
At the start (and after every Save in the builder) the estimate list is read, joined and drawn again as a whole. An estimate added
while that ran was not in the copy that was read, so it went off the screen again and the next save wrote the list without it.
A whole estimate list that comes in now never takes one off the screen (a real delete does) and never puts an older copy over a
newer one. The old data lock meant to do this, but the page hands its setter out again at every draw. Idempotent."""
import sys, os
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
if os.path.isdir(p): p = os.path.join(p, 'index.html')
s = open(p, encoding='utf-8', newline='').read()
if '/* patch ESTSTART' in s: print('already patched'); sys.exit(0)
R = [
("""ga=(v)=>_ga0(p=>{const r0=typeof v==="function"?v(p):v;const r=""", """ga=(v)=>_ga0(p=>{const r0=typeof v==="function"?v(p):(window._gcEstKeep?window._gcEstKeep(v,p):v);const r="""),
("""/* the screen list is folded where it is set (one count, no 11 → 31 → 11) */
""", """/* patch ESTSTART: a whole list (a sync, the start-up join, a save that read the disk) never takes an estimate off the screen, and never
   puts an older copy over a newer one. A delete does: its mark, or the delete button's own flag */
window._gcEstKeep = function(list, prev){
  try{
    if(!Array.isArray(list) || !Array.isArray(prev) || !prev.length || list === prev || window.__GC_EXPLICIT_DELETE__ === true) return list;
    var at = {}, out = null, add = [], dead = window._gcxDeadIds ? window._gcxDeadIds('estimates') : {};
    list.forEach(function(e, i){ if(e && e.id && !(e.id in at)) at[e.id] = i; });
    prev.forEach(function(e){
      if(!e || !e.id) return;
      if(!(e.id in at)){ if(!e._isDraft && !dead[e.id]) add.push(e); return; }
      var n = list[at[e.id]]; if(n !== e && !(n && n.deleted) && stampOf(e) > stampOf(n)){ out = out || list.slice(); out[at[e.id]] = e; }
    });
    if(add.length && window._gcApplyTombstoneFilter){ var live = {}; (window._gcApplyTombstoneFilter('estimates', add) || []).forEach(function(e){ live[e.id] = 1; }); add = add.filter(function(e){ return live[e.id]; }); }
    return add.length ? add.concat(out || list) : (out || list);
  }catch(e){ return list; }
};
/* the screen list is folded where it is set (one count, no 11 → 31 → 11) */
"""),
]
for a, b in R:
    if s.count(a) != 1: print('anchor not found', s.count(a), a[:70]); sys.exit(1)
    s = s.replace(a, b)
open(p, 'w', encoding='utf-8', newline='').write(s); print('patched')
