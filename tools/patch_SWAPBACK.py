#!/usr/bin/env python3
"""patch SWAPBACK: something changed and changed right back (On hold -> Active within seconds; a lead's stage; a phone number) stays as the person left it.
The field-by-field join compared this device's copy only with the cloud's copy as of the last pull. A field changed AND changed back since then looked
"never touched here", so the cloud's copy - which was this device's own earlier save - won and the change came undone, with the newer time stamp on it.
Now the join also knows what this device itself sent since that pull: when the other copy's value is one of those, this device's later value stays.
usage: python3 tools/patch_SWAPBACK.py index.html"""
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
t = open(p, encoding='utf-8', newline='').read()
if '__GC_PATCH_SWAPBACK__' in t: print('already patched'); sys.exit(0)
def rep(a, b):
    global t
    assert t.count(a) == 1, (t.count(a), a[:80]); t = t.replace(a, b)
rep("""  _gcsvBase[key] = m;
};
var _GCSV_META""", """  _gcsvBase[key] = m;
  /* SWAPBACK: what the cloud has now is in the base; only what was sent after that is still needed */
  var _sw = _gcsvSentV[key]; if(_sw) list.forEach(function(r){ var h = r && r.id != null && _sw[String(r.id)]; if(!h) return; var st = _gcsvSt(r); h = h.filter(function(e){ return e.s > st; }); if(h.length) _sw[String(r.id)] = h; else delete _sw[String(r.id)]; });
};
/* __GC_PATCH_SWAPBACK__ patch SWAPBACK: the versions of a record this device itself sent since the base (at most 12 each, only records that differ from it) */
var _gcsvSentV = {}, _gcsvMineY = false;
/* every caller hands this device's copy over first; the ones that hand the cloud's over first come through here */
window._gcMineLast = function(key, cloud, mine){ _gcsvMineY = true; try{ return window._gcUnionMerge(key, cloud, mine); } finally { _gcsvMineY = false; } };
function _gcsvSt(r){ return String(r.updatedAt || r.updated_at || r.savedAt || ''); }
window._gcsvSent = function(key, list){
  if(!_gcsv3Keys[key] || !Array.isArray(list)) return;
  var bm = _gcsvBase[key]; if(!bm) return;
  var all = _gcsvSentV[key] || (_gcsvSentV[key] = {});
  for(var i = 0; i < list.length; i++){
    var r = list[i]; if(!r || typeof r !== 'object' || r.id == null) continue;
    var id = String(r.id), st = _gcsvSt(r), raw = bm[id]; if(!raw || !st) continue;
    var h = all[id]; if(h && h.length && h[h.length - 1].s === st) continue;
    var j; try{ j = JSON.stringify(r); }catch(e){ continue; }
    if(j === raw) continue;
    var o, f = {}, n = 0; try{ o = JSON.parse(raw); }catch(e){ continue; }
    Object.keys(r).concat(Object.keys(o)).forEach(function(k){ if(_GCSV_META[k] || k in f) return; var v = _gcsvJ(r[k]); if(v !== _gcsvJ(o[k])){ f[k] = v; n++; } });   /* only what was changed here */
    if(!n) continue;
    h = h || (all[id] = []); h.push({ s: st, f: f }); if(h.length > 12) h.shift();
  }
};
/* did this device send this value itself, before the save it has now? */
function _gcsvJ(v){ try{ return v === undefined ? '\\u0000' : JSON.stringify(v); }catch(e){ return String(v); } }
function _gcsvOwn(key, now, k, otherV){
  var h = _gcsvSentV[key] && _gcsvSentV[key][String(now.id)]; if(!h) return false;
  var st = _gcsvSt(now);
  return h.some(function(e){ return e.s < st && e.f[k] === otherV; });
}
var _GCSV_META""")
rep("    else if(a === c) { v = y[k]; took++; }\n    else if(b === c) { v = x[k]; took++; }",
    "    else if(a === c) { v = !_gcsvMineY && _gcsvOwn(key, x, k, b) ? x[k] : y[k]; took++; }   /* SWAPBACK: changed and changed back here */\n"
    "    else if(b === c) { v = _gcsvMineY && _gcsvOwn(key, y, k, a) ? y[k] : x[k]; took++; }")
# three uploads hand the cloud's copy over first and this device's second
for call in ("window._gcUnionMerge(key, _cloud, value)", "window._gcUnionMerge(key, _cloudVal, val)", "window._gcUnionMerge(key, cloud, val)"):
    rep(call, call.replace("window._gcUnionMerge(", "(window._gcMineLast || window._gcUnionMerge)("))
rep("    if(!Array.isArray(cloud) || !cloud.length) continue;          /* nothing there, or unreadable: push as is */\n",
    "    try{ if(window._gcsvSent) window._gcsvSent(b.key, b.value); }catch(_sb){}   /* SWAPBACK: this device's own rows, before the cloud's are joined in */\n"
    "    if(!Array.isArray(cloud) || !cloud.length) continue;          /* nothing there, or unreadable: push as is */\n")
open(p, 'w', encoding='utf-8', newline='').write(t); print('patched')
