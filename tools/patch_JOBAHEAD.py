#!/usr/bin/env python3
"""patch JOBAHEAD (12/28, found by the checker's shuffled day 17053; live has it too): a photo or note that is only on this device goes up, also when the job's time stamp is not newer.
A photo was put on a job while the job list was going up, then the signal was gone. A colleague saved the same job meanwhile. When the phone read the office's copy again the two were combined, but the combined
job carried the colleague's time stamp; "does this device have more than the office?" looked at the stamp only, said no, and the photo stayed on that phone for good.
Now a job with a photo, note or other entry (by its id) the office's copy of the same list lacks goes up with the next normal push. No timer, no request of its own; ten times at most, like the payments (PAYKEEP).
index.html. Idempotent. usage: python3 tools/patch_JOBAHEAD.py [dir]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAIRS = [
 ("var _gcsvPayTries = {};\nfunction _gcsvPayAhead(mine, cloud){",
  """/* patch JOBAHEAD: a photo, note or other entry of a job that the office's copy lacks: the combined job can carry a colleague's time stamp, so the entries are looked at (ten times at most each) */
var _gcsvItemTries = {};
function _gcsvItemAhead(mine, cloud){
  try{
    var c = {}, i, r, k, f, l, hit = false; for(i = 0; i < cloud.length; i++) if(cloud[i] && cloud[i].id != null) c[String(cloud[i].id)] = cloud[i];
    for(i = 0; i < mine.length; i++){ r = mine[i]; k = r && r.id != null && c[String(r.id)]; if(!k || k === r) continue;
      for(f in r){ l = r[f]; if(!Array.isArray(l) || !l.length || l === k[f]) continue; var o = {}; (Array.isArray(k[f]) ? k[f] : []).forEach(function(x){ if(x && x.id != null) o[String(x.id)] = 1; });
        l.forEach(function(x){ if(!x || typeof x !== 'object' || x.id == null || o[String(x.id)]) return; var t = r.id + '|' + f + '|' + x.id; if((_gcsvItemTries[t] || 0) >= 10) return; _gcsvItemTries[t] = (_gcsvItemTries[t] || 0) + 1; hit = true; }); } }
    return hit;
  }catch(e){ return false; }
}
var _gcsvPayTries = {};
function _gcsvPayAhead(mine, cloud){"""),
 ("(_gcsvAhead(_val, _cloudRaw) || (row.key === 'invs'", "(_gcsvAhead(_val, _cloudRaw) || (row.key === 'projects' && _gcsvItemAhead(_val, _cloudRaw)) /* patch JOBAHEAD */ || (row.key === 'invs'"),
]
P = os.path.join(R, 'index.html'); t = open(P, encoding='utf-8', newline='').read()
if 'patch JOBAHEAD' in t: print('index.html: already patched'); sys.exit(0)
for a, b in PAIRS:
    if t.count(a) != 1: print('patch_JOBAHEAD: a place %d times: %s' % (t.count(a), a[:110])); sys.exit(1)
    t = t.replace(a, b)
open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print('index.html: patched JOBAHEAD')
