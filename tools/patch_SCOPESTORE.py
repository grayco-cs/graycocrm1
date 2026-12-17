#!/usr/bin/env python3
"""patch SCOPESTORE (owner 12/17): "Make sure PMs and everyone doesn't have to download and carry all data for everyone else's stuff …
Admin has to be able to have huge data storage and usage and speed still. It should have arms instead of one central storage."

The logic lives in two new files (scopestore-core.js: the rules; scopestore-sync.js: the page side, every part behind a switch that is
OFF by default — docs/STORAGE.md). This script only adds the small hooks in index.html, each a no-op while the switches are off:

  1. loads /scopestore-core.js and /scopestore-sync.js just before the company sync script;
  2. sbWrite: a list the database took is remembered as "in the cloud" (_gcScope.sent);
  3. the three uploaders — _gcPushAll, the union push next to the cross-browser pull (pushChanged1) and the live push (pushKey) —
     ask _gcScope.push(key, value) first: true = handled (already in the cloud / sent record by record / saved in gc_rec);
     what they read from or put in the cloud is remembered (_gcScope.seen / sent);
  4. the pulls (pullAll, pullMerge, the live feed) remember what the cloud holds and, with gc_rec_read, skip the lists that come
     from gc_rec (_gcScope.pullSkip; window._gcPullSkip asks it too);
  5. the live feed listens to gc_kv_ping instead of gc_kv with gc_ping_on (_gcScope.realtimeTable());
  6. _sv (the server's record version) is a bookkeeping field like updatedAt: VOL (STATUSFIX) and _GCSV_META (3-way merge) skip it;
  7. the end of each company pull tells the storage side the app is up (_gcScope.appUp) — no timers of its own;
  8. the estimates disk list treats copies that differ only in _sv as the same estimate.

  python3 tools/patch_SCOPESTORE.py [index.html]      (a re-run prints "already patched")
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
MARK = '__GC_PATCH_SCOPESTORE__'

S = 'window._gcScope'
EDITS = [
  # 1. load the two files before the company sync
  ("<script>\n// ════════════════════════════════════════════════════════════════════════════\n// GrayCo CRM — Supabase Company-Wide Sync\n",
   "<script src=\"scopestore-core.js\"></script>   <!-- " + MARK + ": the storage rules (docs/STORAGE.md) -->\n"
   "<script src=\"scopestore-sync.js\"></script>   <!-- patch SCOPESTORE: storage switches, all OFF by default -->\n"
   "<script>\n// ════════════════════════════════════════════════════════════════════════════\n// GrayCo CRM — Supabase Company-Wide Sync\n"),
  # 2. sbWrite: taken by the database
  ("      console.warn('[GC Sync] Upload rejected for \"'+key+'\" (HTTP '+r.status+'). Will retry.');\n      return false;\n    }\n    return true;\n",
   "      console.warn('[GC Sync] Upload rejected for \"'+key+'\" (HTTP '+r.status+'). Will retry.');\n      return false;\n    }\n"
   "    try{ if(" + S + ") " + S + ".sent(key, value); }catch(_ss){}   /* patch SCOPESTORE: the cloud has it */\n    return true;\n"),
  # 3a. _gcPushAll
  ("      var _s = _sig || JSON.stringify(_v);\n      if(_s.length > _MAX_SYNC_BYTES){\n",
   "      var _s = _sig || JSON.stringify(_v);\n"
   "      try{ if(" + S + " && await " + S + ".push(_k, _v)){ _idbSnapshot[_k] = _s; delete _gcsvFly[_k]; _gcsvOk(_k); _n++; continue; } }catch(_ssp){}   /* patch SCOPESTORE: already in the cloud / sent record by record */\n"
   "      if(_s.length > _MAX_SYNC_BYTES){\n"),
  # 3b. pushChanged1 (the union push)
  ("        try{ if(window.__gcFG && typeof window.__gcFG.guarded==='function' && window.__gcFG.guarded() && (window._gcSyncKeys||[]).indexOf(key)>=0){ _lastPush[key]=sig; continue; } }catch(_g){}\n        var body;\n",
   "        try{ if(window.__gcFG && typeof window.__gcFG.guarded==='function' && window.__gcFG.guarded() && (window._gcSyncKeys||[]).indexOf(key)>=0){ _lastPush[key]=sig; continue; } }catch(_g){}\n"
   "        try{ if(" + S + " && await " + S + ".push(key, val)){ _lastPush[key]=sig; continue; } }catch(_ssp){}   /* patch SCOPESTORE */\n        var body;\n"),
  ("            var cloud=(Array.isArray(rows)&&rows.length&&Array.isArray(rows[0].value))?rows[0].value:[];\n            val=window._gcUnionMerge(key, cloud, val);\n",
   "            var cloud=(Array.isArray(rows)&&rows.length&&Array.isArray(rows[0].value))?rows[0].value:[];\n"
   "            try{ if(" + S + " && Array.isArray(rows) && rows.length) " + S + ".seen(key, rows[0].value); }catch(_sn){}   /* patch SCOPESTORE */\n"
   "            val=window._gcUnionMerge(key, cloud, val);\n"
   "            try{ if(" + S + " && " + S + ".same(key, val)){ await idbSet(key, val); _lastPush[key]=JSON.stringify(val).length+':'+(Array.isArray(val)?val.length:0); continue; } }catch(_sm){}   /* patch SCOPESTORE: the union is what the cloud has */\n"),
  ("        await fetch(cr.u+'/rest/v1/gc_kv?on_conflict=key',{method:'POST',\n          headers:Object.assign({},hdr(cr.k),{'Prefer':'resolution=merge-duplicates,return=minimal'}),\n          body:JSON.stringify({key:key,value:val,updated_at:new Date().toISOString()})});\n",
   "        var _ssr = await fetch(cr.u+'/rest/v1/gc_kv?on_conflict=key',{method:'POST',\n          headers:Object.assign({},hdr(cr.k),{'Prefer':'resolution=merge-duplicates,return=minimal'}),\n          body:JSON.stringify({key:key,value:val,updated_at:new Date().toISOString()})});\n"
   "        try{ if(" + S + " && _ssr && _ssr.ok) " + S + ".sent(key, val); }catch(_ss){}   /* patch SCOPESTORE */\n"),
  # 4a. pullMerge
  ("          if(CORE.indexOf(key)<0) continue;\n          try{ if(window._gcCloudSeen) window._gcCloudSeen(key, val); }catch(_cs){}   /* patch CUSTSYNC */\n",
   "          if(CORE.indexOf(key)<0) continue;\n"
   "          try{ if(" + S + "){ if(" + S + ".pullSkip(key)) continue; " + S + ".seen(key, val); } }catch(_sn){}   /* patch SCOPESTORE */\n"
   "          try{ if(window._gcCloudSeen) window._gcCloudSeen(key, val); }catch(_cs){}   /* patch CUSTSYNC */\n"),
  # 3c. pushKey (the live push)
  ("  var ls = JSON.stringify(local);\n  if(ls.length > 3400000) return;                          /* the company sync sends lists this big in chunks */\n",
   "  try{ if(" + S + " && await " + S + ".push(k, local)){ stats.skipped++; return; } }catch(_ssp){}   /* patch SCOPESTORE */\n"
   "  var ls = JSON.stringify(local);\n  if(ls.length > 3400000) return;                          /* the company sync sends lists this big in chunks */\n"),
  ("  if(typeof cloud === 'string' && /^\\s*[\\[{]/.test(cloud)){ try{ cloud = JSON.parse(cloud); asText = true; }catch(e){} }   /* some lists are kept as text in the cloud: merged as lists, sent back as text */\n",
   "  if(typeof cloud === 'string' && /^\\s*[\\[{]/.test(cloud)){ try{ cloud = JSON.parse(cloud); asText = true; }catch(e){} }   /* some lists are kept as text in the cloud: merged as lists, sent back as text */\n"
   "  try{ if(" + S + " && cloud !== undefined) " + S + ".seen(k, cloud); }catch(_sn){}   /* patch SCOPESTORE */\n"),
  ("  if(!w.ok) throw new Error('write ' + w.status);\n  sent[k] = { at:Date.now(), sig:sigOf(ms) };",
   "  if(!w.ok) throw new Error('write ' + w.status);\n  try{ if(" + S + ") " + S + ".sent(k, merged); }catch(_ss){}   /* patch SCOPESTORE */\n  sent[k] = { at:Date.now(), sig:sigOf(ms) };"),
  # 4b. the live feed
  ("    if(k === 'schedule__manifest'){ schedOnNote(rec); return; }   /* patch RTFEED */\n    if(!k || !isShared(k)) return;\n",
   "    if(k === 'schedule__manifest'){ schedOnNote(rec); return; }   /* patch RTFEED */\n    if(!k || !isShared(k)) return;\n"
   "    try{ if(" + S + "){ if(" + S + ".pullSkip(k)) return; if(rec.value !== undefined){ if(" + S + ".echo(k, rec.value)) return; " + S + ".seen(k, rec.value); } else " + S + ".unknown(k); } }catch(_sn){}   /* patch SCOPESTORE: our own record patch coming back (same records, new _sv) is not news */\n"),
  # 5. the live feed's table
  ("    filters().forEach(function(f){ channel.on('postgres_changes', { event:'*', schema:'public', table:'gc_kv', filter:f }, onEvent); });\n",
   "    var _ssT = 'gc_kv'; try{ if(" + S + ") _ssT = " + S + ".realtimeTable(); }catch(_st){}   /* patch SCOPESTORE: gc_kv_ping with gc_ping_on */\n"
   "    filters().forEach(function(f){ channel.on('postgres_changes', { event:'*', schema:'public', table:_ssT, filter:f }, onEvent); });\n"),
  # 4c. pullAll
  ("      if(window._gcPullSkip && window._gcPullSkip(row.key)) continue;   /* patch D: per-computer key */\n",
   "      if(window._gcPullSkip && window._gcPullSkip(row.key)) continue;   /* patch D: per-computer key */\n"
   "      try{ if(" + S + ") " + S + ".seen(row.key, _cloudRaw); }catch(_sn){}   /* patch SCOPESTORE */\n"),
  ("window._gcPullSkip = function(k){ return !!PULL_SKIP[k]; };",
   "window._gcPullSkip = function(k){ return !!PULL_SKIP[k] || !!(" + S + " && " + S + ".pullSkip(k)); };   /* patch SCOPESTORE: gc_rec lists with gc_rec_read */"),
  # 6. _sv is bookkeeping
  ("var VOL = { updatedAt:1, updated_at:1, savedAt:1, updatedBy:1, jobYear:1, jobYearFrom:1, _fe:1, _lastEdit:1 };",
   "var VOL = { updatedAt:1, updated_at:1, savedAt:1, updatedBy:1, jobYear:1, jobYearFrom:1, _fe:1, _lastEdit:1, _sv:1 /* patch SCOPESTORE */ };"),
  ("var _GCSV_META = { updatedAt: 1, savedAt: 1, updatedBy: 1, modified: 1, updated_at: 1, _fe: 1 };",
   "var _GCSV_META = { updatedAt: 1, savedAt: 1, updatedBy: 1, modified: 1, updated_at: 1, _fe: 1, _sv: 1 /* patch SCOPESTORE */ };"),
  # 7. the app is up
  # 18. the estimates disk list (patch EST): a copy that differs only in _sv is the same estimate — no "edit that kept the old
  #     stamps" re-stamp (that re-stamp sent every estimate up again after each record patch)
  ("function same(a, b){ if(a === b) return true; var x = js(a), y = js(b); if(x === y) return true; if(x.length !== y.length) return false; return canon(a) === canon(b); }\n",
   "function same(a, b){ if(a === b) return true; var x = js(a), y = js(b); if(x === y) return true; if(a && b && typeof a === 'object' && typeof b === 'object' && a._sv !== b._sv){ var a2 = Object.assign({}, a), b2 = Object.assign({}, b); delete a2._sv; delete b2._sv; return canon(a2) === canon(b2); }   /* patch SCOPESTORE: _sv is bookkeeping */\n  if(x.length !== y.length) return false; return canon(a) === canon(b); }\n"),
  ("  __gcPullDoneN++;   /* patch RESUME: pulls done (for _gcFastOpen.marks.info()) */\n",
   "  __gcPullDoneN++;   /* patch RESUME: pulls done (for _gcFastOpen.marks.info()) */\n"
   "  try{ if(" + S + " && " + S + ".appUp) " + S + ".appUp(); }catch(_su){}   /* patch SCOPESTORE */\n"),
]

def main():
    src = open(path, encoding='utf-8').read()
    if MARK in src:
        print('patch SCOPESTORE: already patched'); return 0
    for i, (a, b) in enumerate(EDITS):
        n = src.count(a)
        if n != 1:
            print('patch SCOPESTORE: edit %d anchor found %d times — not patched' % (i + 1, n)); return 1
    for a, b in EDITS:
        src = src.replace(a, b, 1)
    open(path, 'w', encoding='utf-8').write(src)
    print('patch SCOPESTORE: %d hooks added' % len(EDITS)); return 0

if __name__ == '__main__':
    sys.exit(main())
