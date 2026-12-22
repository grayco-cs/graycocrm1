#!/usr/bin/env python3
"""patch SAVEKEEP (overnight test 12/22). 1) A pull of the rate book / material log / estimate list drops the old localStorage copy and counts on
IndexedDB; when the browser refuses that write (full phone) the only copy was in the page's memory: now the plain copy is written back.
2) A write the browser ABORTS (disk full) never answered, so whatever waited on it hung: it now answers "not saved".
3) The estimate pickers said "undefined" for an estimate without a date. Idempotent."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
E = [
 ("      var _pmOk = await idbSet(row.key, _val);\n", "      var _pmOk = await idbSet(row.key, _val);\n      try{ if(!_pmOk && String(row.key).indexOf('__est__') === 0) localStorage.setItem(String(row.key).replace('__est__',''), typeof _val === 'string' ? _val : JSON.stringify(_val)); }catch(_ls){}   /* patch SAVEKEEP: IndexedDB refused it: keep the plain copy, never only in this page's memory */\n"),
 ("        tx.objectStore('kv').put(value, key);\n        tx.oncomplete = function(){ res(true); };\n        tx.onerror    = function(){ res(false); };\n      }catch(e){ if(!_again", "        tx.objectStore('kv').put(value, key);\n        tx.oncomplete = function(){ res(true); };\n        tx.onerror    = function(){ res(false); };\n        tx.onabort    = function(){ res(false); };   /* SAVEKEEP */\n      }catch(e){ if(!_again"),
 ("${e.name}${e.num?' #'+e.num:''} · ${e.date}</option>", "${e.name||'Estimate'}${e.num?' #'+e.num:''}${e.date?' · '+e.date:''}</option>"),
]
t = o = open(path, encoding='utf-8').read()
for a, b in E:
    if b in t: continue
    assert t.count(a) == 1, (t.count(a), a[:70]); t = t.replace(a, b)
if t != o: open(path, 'w', encoding='utf-8').write(t); print('SAVEKEEP: patched')
else: print('SAVEKEEP: already patched')
