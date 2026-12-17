#!/usr/bin/env python3
"""Idempotent patch IDBONE: the app's main idbGet / idbSet keep ONE connection to the browser database (patch LOADPERF follow-up).

The canonical idbGet / idbSet ("GrayCo — canonical idbGet") opened a NEW connection to IndexedDB grayco_crm for every single read
and write and never closed it: a desk open made ~460 connections in its first 20 s (measured with the offline harness), each one
work for the browser on the page's main thread, and every one of them stays open. Now the first call opens it and later calls
reuse it — the same database, the same store, the same values, the same answers:
  * when another part of the app (or another tab) needs a newer database version, this connection closes itself and the next call
    opens a fresh one (so it never blocks an upgrade — the old per-call connections did);
  * a read or write on a connection the browser closed is retried once on a fresh connection (a write is never lost);
  * opening fails → the next call tries again (nothing is cached on failure).
Usage: python3 tools/patch_IDBONE.py [index.html]
"""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__))
PATH = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(HERE), 'index.html')
MARK = '/* patch IDBONE */'

OPEN_OLD = '''function openDB(){
  return new Promise(function(res, rej){
    try{
      var q = indexedDB.open('grayco_crm', 3);
      q.onupgradeneeded = function(){ try{ var db=q.result; if(!db.objectStoreNames.contains('kv')) db.createObjectStore('kv'); }catch(e){} };
      q.onsuccess = function(){ res(q.result); };
      q.onerror   = function(){ rej(q.error); };
    }catch(e){ rej(e); }
  });
}'''
OPEN_NEW = '''var _oneDB = null;   /* patch IDBONE */
function openDB(){
  if(_oneDB) return _oneDB;
  var p = _oneDB = new Promise(function(res, rej){
    try{
      var q = indexedDB.open('grayco_crm', 3);
      q.onupgradeneeded = function(){ try{ var db=q.result; if(!db.objectStoreNames.contains('kv')) db.createObjectStore('kv'); }catch(e){} };
      q.onsuccess = function(){ var db = q.result; try{ db.onversionchange = function(){ try{ db.close(); }catch(_){} if(_oneDB === p) _oneDB = null; }; db.onclose = function(){ if(_oneDB === p) _oneDB = null; }; }catch(_){} res(db); };
      q.onerror   = function(){ if(_oneDB === p) _oneDB = null; rej(q.error); };
    }catch(e){ if(_oneDB === p) _oneDB = null; rej(e); }
  });
  return p;
}
function _oneStale(e){ return !!(e && (e.name === 'InvalidStateError' || e.name === 'TransactionInactiveError')); }'''

READ_OLD = '''function readKV(key){
  return openDB().then(function(db){
    return new Promise(function(res){
      try{
        if(!db.objectStoreNames.contains('kv')){ res(null); return; }
        var g = db.transaction('kv','readonly').objectStore('kv').get(key);
        g.onsuccess = function(){ res(unwrap(g.result)); };
        g.onerror   = function(){ res(null); };
      }catch(e){ res(null); }
    });
  }).catch(function(){ return null; });
}'''
READ_NEW = '''function readKV(key, _again){
  return openDB().then(function(db){
    return new Promise(function(res){
      try{
        if(!db.objectStoreNames.contains('kv')){ res(null); return; }
        var g = db.transaction('kv','readonly').objectStore('kv').get(key);
        g.onsuccess = function(){ res(unwrap(g.result)); };
        g.onerror   = function(){ res(null); };
      }catch(e){ if(!_again && _oneStale(e)){ _oneDB = null; res(readKV(key, true)); return; } res(null); }
    });
  }).catch(function(){ return null; });
}'''

WRITE_OLD = '''  return openDB().then(function(db){
    return new Promise(function(res){
      try{
        if(!db.objectStoreNames.contains('kv')){ res(false); return; }
        var tx = db.transaction('kv','readwrite');
        tx.objectStore('kv').put(value, key);
        tx.oncomplete = function(){ res(true); };
        tx.onerror    = function(){ res(false); };
      }catch(e){ res(false); }
    });
  }).catch(function(){ return false; });
}'''
WRITE_NEW = '''  return _oneWrite(key, value, false);
}
function _oneWrite(key, value, _again){
  return openDB().then(function(db){
    return new Promise(function(res){
      try{
        if(!db.objectStoreNames.contains('kv')){ res(false); return; }
        var tx = db.transaction('kv','readwrite');
        tx.objectStore('kv').put(value, key);
        tx.oncomplete = function(){ res(true); };
        tx.onerror    = function(){ res(false); };
      }catch(e){ if(!_again && _oneStale(e)){ _oneDB = null; res(_oneWrite(key, value, true)); return; } res(false); }
    });
  }).catch(function(){ return false; });
}'''

src = open(PATH, encoding='utf-8').read()
if MARK in src:
    print('IDBONE: already patched'); sys.exit(0)
anchor = "if(window.__GC_IDBGET_FIX__) return; window.__GC_IDBGET_FIX__ = true;"
assert src.count(anchor) == 1, ('IDBONE anchor', src.count(anchor))
a = src.index(anchor); b = src.index('</script>', a); blk = src[a:b]
for old, new, name in ((OPEN_OLD, OPEN_NEW, 'openDB'), (READ_OLD, READ_NEW, 'readKV'), (WRITE_OLD, WRITE_NEW, 'writeKV')):
    assert blk.count(old) == 1, ('IDBONE', name, blk.count(old))
    blk = blk.replace(old, new)
src = src[:a] + blk + src[b:]
open(PATH, 'w', encoding='utf-8').write(src)
print('IDBONE: patched')
