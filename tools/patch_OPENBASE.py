#!/usr/bin/env python3
"""patch OPENBASE (12/28, found by the checker's shuffled days): something typed on a job right before the page was closed still reaches the office.
The PM adds a photo to a job on the phone and closes the page before it went up; meanwhile the office saves the same job; the PM opens the page again. A page remembers, per job, the last copy it had in
common with the office (JOB3) and compares with it before an upload. When a page opened it took the device's own list for that copy, with the unsent photo in it: "the office took the photo off". The photo
stayed on the phone, and nobody else ever saw it (4 of 4 orders on the phone; the same on the live page). Now the common copy of a job that has something unsent is kept on the device (its own small
store, gc_job_base; at most 60 jobs; nothing goes to the cloud) and used when the page opens. index.html + tools/job3_block.html. Idempotent. usage: python3 tools/patch_OPENBASE.py [dir]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAIRS = [
 ("""/* this device's list as it was when the page opened, read before anything starts */
""", """/* patch OPENBASE: the common copy of every job that has something unsent is kept on the device, for the next time the page opens (closed right after a save, before it went up) */
var DISK = null, KEPT = '', READY = 0, OLD = {}, FIRST = {};
function store(mode, f, no){ try { var q = W.indexedDB.open('gc_job_base'); q.onupgradeneeded = function(){ q.result.createObjectStore('s'); }; q.onsuccess = function(){ var db = q.result; db.onversionchange = function(){ db.close(); }; try { var t = db.transaction('s', mode); f(t.objectStore('s')); t.oncomplete = function(){ db.close(); }; } catch (e) { try { db.close(); } catch (x) {} if (no) no(); } }; q.onerror = function(e){ try { e.preventDefault(); } catch (x) {} if (no) no(); }; } catch (e) { if (no) no(); } }
function keepBase(l){
  if (Array.isArray(l)) DISK = l; if (READY < 2 || !DISK) return; var o = {}, sig = '', w = DISK.filter(function(r){ var b = BASE[idOf(r)]; return b && b !== r && at(r) > at(b); });
  if (w.length > 60) w = w.sort(function(x, y){ return at(y) - at(x); }).slice(0, 60);
  w.forEach(function(r){ var id = idOf(r); if (bare(r) === bare(BASE[id])) return; o[id] = { b: BASE[id], at: at(r) }; sig += id + at(BASE[id]) + '/' + at(r) + ' '; });
  if (sig === KEPT) return; KEPT = sig; store('readwrite', function(s){ s.put(o, 'm'); });
}
function opened(){ if (++READY < 2) return; Object.keys(OLD).forEach(function(id){ var x = OLD[id], r = FIRST[id]; if (r && x && isO(x.b) && BASE[id] === r && at(r) >= x.at && at(r) > at(x.b)) BASE[id] = x.b; }); FIRST = {}; KEPT = Object.keys(OLD).length ? '?' : ''; OLD = {}; keepBase(); }
store('readonly', function(s){ var g = s.get('m'); g.onsuccess = function(){ if (isO(g.result)) OLD = g.result; opened(); }; g.onerror = opened; }, opened);
/* this device's list as it was when the page opened, read before anything starts */
"""),
 ("(Array.isArray(v) ? v : []).forEach(function(r){ var id = idOf(r); if (id && !BASE[id]) BASE[id] = r; }); } catch (e) {} db.close(); }; g.onerror = function(){ db.close(); }; } catch (e) { try { db.close(); } catch (x) {} } };\n  q.onerror = function(e){ try { e.preventDefault(); } catch (x) {} };",
  "(Array.isArray(v) ? v : []).forEach(function(r){ var id = idOf(r); if (id && !BASE[id]) BASE[id] = FIRST[id] = r; }); if (!DISK && Array.isArray(v)) DISK = v; } catch (e) {} db.close(); opened(); }; g.onerror = function(){ db.close(); opened(); }; } catch (e) { try { db.close(); } catch (x) {} opened(); } };\n  q.onerror = function(e){ try { e.preventDefault(); } catch (x) {} opened(); };"),
 ("try { if (k === 'projects' && this.name === 'kv') api.disk(v); } catch (e) {}", "try { if (k === 'projects' && this.name === 'kv') { api.disk(v); keepBase(v); } } catch (e) {}"),
 ("q.savedAt = p.savedAt; } setBase(id, q, c, t); }); }); }", "q.savedAt = p.savedAt; } setBase(id, q, c, t); }); }); try { keepBase(); } catch (e) {} }"),
]
for name in ('index.html', 'tools/job3_block.html'):
    P = os.path.join(R, name); t = open(P, encoding='utf-8', newline='').read()
    if 'patch OPENBASE' in t: print(name + ': already patched'); continue
    for a, b in PAIRS:
        if t.count(a) != 1: print('patch_OPENBASE: %s has a place %d times: %s' % (name, t.count(a), a[:90])); sys.exit(1)
        t = t.replace(a, b)
    open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print(name + ': patched OPENBASE')
