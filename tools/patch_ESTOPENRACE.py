#!/usr/bin/env python3
"""Idempotent patch ESTOPENRACE: an estimate opened as the first thing came up blank.
The Estimate Builder's own init() runs in the background on its first open (gcEstBuilder.open → 150 ms → init(), which awaits the
price book, the estimates and then the saved draft slots). _gcEST3.open / any opener that calls loadEst() may load an estimate
before init() ends; init() then put the saved draft slots back over it ("Estimate 1", no lines). The same swap in
_gcReloadEstimatorData (a newer drafts copy from the cloud).
Now both restores keep every slot loaded from an estimate in this session (it has _savedEstId and is not one of the saved slots):
the saved drafts come back beside it (blank ones and copies of the same estimate dropped, 6 tabs at most) and the estimate stays
the open tab. Nothing loaded → the restore is exactly as before. No timers, no cloud writes of its own."""
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
t = open(p, encoding='utf-8').read()
MARK = '__GC_PATCH_ESTOPENRACE__'
if MARK in t: print('ESTOPENRACE: already patched'); sys.exit(0)
def once(old, new):
    global t
    n = t.count(old); assert n == 1, ('ESTOPENRACE anchor', n, old[:100]); t = t.replace(old, new)

HELPER = r"""/* __GC_PATCH_ESTOPENRACE__: init() / a cloud reload put the saved draft slots back — keep the estimates opened meanwhile.
   Returns {slots, active} with them kept (and open), or null when nothing was opened from an estimate (the old restore). */
function _gcKeepLoadedSlots(saved){
  try{
    if(!Array.isArray(saved)||!saved.length||!Array.isArray(openSlots)) return null;
    var ids={}; saved.forEach(function(x){ if(x&&x.slotId) ids[x.slotId]=1; });
    var keep=openSlots.filter(function(x){ return x&&x._savedEstId&&!ids[x.slotId]; });
    if(!keep.length) return null;
    try{ saveSlotState(); }catch(e){}
    var cur=openSlots[activeSlot], est={}; keep.forEach(function(x){ est[x._savedEstId]=1; });
    var rest=saved.filter(function(x){ var f=(x&&x.fields)||{}; return x&&!(x._savedEstId&&est[x._savedEstId])&&((x.lines||[]).length||x._savedEstId||f.name||f.num||f.gc); });
    var slots=rest.slice(0,Math.max(0,6-keep.length)).concat(keep), a=slots.indexOf(cur);
    return { slots: slots, active: a<0 ? slots.length-1 : a };
  }catch(e){ return null; }
}
"""

# 1. the helper, in the builder's own script (its `let openSlots / activeSlot` are in scope)
once("async function init(){\n  try{let r=await window.storage.get(RK,true);",
     HELPER + "async function init(){\n  try{let r=await window.storage.get(RK,true);")

# 2. init(): the saved draft slots come back beside an estimate already opened
once("""        openSlots=_parsed.slots;
        activeSlot=Math.min(_parsed.active||0, openSlots.length-1);""",
     """        var _gcK=_gcKeepLoadedSlots(_parsed.slots);   /* patch ESTOPENRACE */
        openSlots=_gcK?_gcK.slots:_parsed.slots;
        activeSlot=_gcK?_gcK.active:Math.min(_parsed.active||0, openSlots.length-1);""")

# 3. the same for a newer drafts copy from the cloud
once("""            openSlots = _p.slots;
            activeSlot = Math.min(_p.active||0, openSlots.length-1);""",
     """            var _gcK = _gcKeepLoadedSlots(_p.slots);   /* patch ESTOPENRACE */
            openSlots = _gcK ? _gcK.slots : _p.slots;
            activeSlot = _gcK ? _gcK.active : Math.min(_p.active||0, openSlots.length-1);""")

assert t.count(MARK) == 1
open(p, 'w', encoding='utf-8').write(t)
print('ESTOPENRACE: patched')
