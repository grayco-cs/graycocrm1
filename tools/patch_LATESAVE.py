#!/usr/bin/env python3
"""patch LATESAVE (12/22, overnight test: a photo stayed on the screen and never reached the phone's storage or the cloud).
After a background refresh the page skips the next save of that list (it is the refresh, not a person). A photo, paper, lead, daily log, punch item,
sub … added within that second was taken for the refresh and never saved — gone at the next reload. Now the refresh is remembered row by row:
the list is the refresh only when every row came from it. Anything else is compared with this device's stored list 0.9 s later and saved when a row
is new or newer. The money lists (projects, invoices, estimates …) already saved in that second. No new timers that call the cloud on their own.
Run twice = already patched."""
import os
P = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html')
MARK = '/* patch LATESAVE */'
T = 'window.__gcSyncV=window.__gcSyncV||{};'
EDITS = [
 (',ma=(t,a)=>{try{window._gcCustAllSaw',
  ',_gcLateT=new Map,_gcLate=(t,a)=>{' + MARK + 'try{const v=(window.__gcSyncV||{})[t];if(!Array.isArray(a)||!a.length||v===a)return;if(Array.isArray(v)){const S=new Set(v);if(a.every(r=>S.has(r)))return}'
  '_gcLateT.set(t,setTimeout(async()=>{_gcLateT.delete(t);const z=await sl(t,null);if(!Array.isArray(z)||Mf.has(t))return;const M=new Map(z.map(r=>[r&&r.id,r]));'
  'a.some(r=>r&&r.id&&(!M.has(r.id)||String(r.updatedAt||"")>String(M.get(r.id).updatedAt||"")))&&(window.__gcLateN=(window.__gcLateN||0)+1,console.log("[GC] saved an entry made during a refresh: "+t),du.delete(t),ma(t,a))},900))}catch(_e){}},ma=(t,a)=>{try{_gcLateT.has(t)&&(clearTimeout(_gcLateT.get(t)),_gcLateT.delete(t))}catch(_l){}try{window._gcCustAllSaw', 1),
 ('if(du.has(t)){du.delete(t);if(!_gcCrit.has(t))return;', 'if(du.has(t)){du.delete(t);if(!_gcCrit.has(t)){_gcLate(t,a);return}', 1),
 ('?function(v){du.add(k);f(v);', '?function(v){du.add(k);window._gcSyncMark(k,v);f(v);', 1),
 ('window._gcApplySyncRaw=function(k,v){if(x.current[k]){du.add(k);', 'window._gcSyncMark=function(k,v){' + T + 'window.__gcSyncV[k]=Array.isArray(v)?v:null};window._gcApplySyncRaw=function(k,v){if(x.current[k]){du.add(k);window._gcSyncMark(k,v);', 1),
 ('du.add(k); x.current[k](_m);', 'du.add(k); window._gcSyncMark(k,_vv); x.current[k](_m);', 1),
 ('du.add(k);x.current[k](_vv);', 'du.add(k);window._gcSyncMark(k,_vv);x.current[k](_vv);', 1),
 ('x.current[y]&&(du.add(y),', 'x.current[y]&&(du.add(y),window._gcSyncMark&&window._gcSyncMark(y,T),', 1),
 ('catch(__e){}du.add(_),(function(){try{if(window._gcApplyTombstoneFilter)Q=', 'catch(__e){}du.add(_),window._gcSyncMark&&window._gcSyncMark(_,Q),(function(){try{if(window._gcApplyTombstoneFilter)Q=', 1),
]
t = open(P, encoding='utf-8', newline='').read()
if MARK in t: print('LATESAVE already patched')
else:
    for a, b, n in EDITS:
        assert t.count(a) == n, (t.count(a), a[:80]); t = t.replace(a, b)
    open(P, 'w', encoding='utf-8', newline='').write(t); print('LATESAVE patched')
