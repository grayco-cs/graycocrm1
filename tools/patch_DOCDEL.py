#!/usr/bin/env python3
"""DOCDEL: a document somebody deleted stays off the job.
The cloud pull reads the list, waits (for the disk, for the "Delete?" question to close) and then draws what it read. A document
deleted in that time was in the old copy, so it came back on the screen and was saved again. The delete list is now looked at
at the moment the pull draws (every list) and on every new list of job files that reaches the screen. Idempotent; needs DOCMIX."""
import sys, os
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
if os.path.isdir(p): p = os.path.join(p, 'index.html')
s = open(p, encoding='utf-8', newline='').read()
if '/* patch DOCDEL' in s: print('already patched'); sys.exit(0)
R = [
("""            await idbSet(key, m);
            try{ if(window._applyOrQueue) window._applyOrQueue(key, m); }catch(e){}
""", """            await idbSet(key, m);
            /* patch DOCDEL: deleted while this pull was reading or writing: not put back, here or on the screen */
            var _live=window._gcLiveRows || function(k, l){ return l; };
            var _m1=_live(key, m); if(_m1!==m){ m=_m1; await idbSet(key, m); }
            try{ if(window._applyOrQueue) window._applyOrQueue(key, m); }catch(e){}
"""),
("""_s((function(m, _out, key){ return function(prev){ try{ if(!Array.isArray(prev)""", """_s((function(m, _out, key){ return function(prev){ m=_live(key, m); _out=_live(key, _out); try{ if(!Array.isArray(prev)"""),
("""                } else _s(_out); } }catch(e){}
""", """                } else _s(_live(key, _out)); } }catch(e){}
"""),
("""    if(G || N) return w2.call(this, v);
    return w2.apply(this, arguments);
""", """    if(name === '_setProjectDocs'){ var dv = v; v = typeof dv === 'function' ? function(prev){ return window._gcLiveRows('projectDocs', dv(prev)); } : window._gcLiveRows('projectDocs', dv); return w2.call(this, v); }   /* patch DOCDEL */
    if(G || N) return w2.call(this, v);
    return w2.apply(this, arguments);
"""),
("""window.__gcSafeSetter = function(name, raw){
""", """/* patch DOCDEL: an older copy of the job files (a sync, a paper being filed) never brings a deleted document back; Restore lifts the mark first */
window._gcLiveRows = function(key, l){ try{ if(!Array.isArray(l)) return l; var d = window._gcxDeadIds ? window._gcxDeadIds(key) : {}, x = window._gcApplyTombstoneFilter ? window._gcApplyTombstoneFilter(key, l) : l;
  x = x.filter(function(r){ return !(r && r.id != null && d[r.id]); }); return x.length === l.length ? l : x; }catch(e){ return l; } };
window.__gcSafeSetter = function(name, raw){
"""),
("""                if(key==='projectDocs' && !(Array.isArray(_cur) && _cur.length) && window._gcUnionMerge){
""", """                if(key==='projectDocs' && window._gcUnionMerge){   /* patch DOCDEL: always from the screen's own list (window._crm may hold an old copy) */
"""),
("""    tombstone(type, String(id), by, 'deleted on the ' + type + ' screen');
""", """    tombstone(type, String(id), by, 'deleted on the ' + type + ' screen');
    try{ if(type === 'projectDocs' && window._crm && Array.isArray(window._crm.projectDocs)) window._crm.projectDocs = window._gcLiveRows('projectDocs', window._crm.projectDocs); }catch(e){}   /* patch DOCDEL */
"""),
]
for a, b in R:
    if s.count(a) != 1: print('anchor not found', s.count(a), a[:70]); sys.exit(1)
    s = s.replace(a, b)
open(p, 'w', encoding='utf-8', newline='').write(s); print('patched')
