#!/usr/bin/env python3
"""patch BACKSAVE (12/28, found by the checker's shuffled days, 9053 weak,slow,skew): a word typed on a bill while the page refreshes stays.
The background refresh writes the bills it read to this computer. A person had typed 50 ms before, so that write counted as the person's save: a bill it had only received got the time "now", newer than
the word just typed on it, and the word was gone from every screen. Now a list written by the refresh gives a changed record 1 ms more than the time it came with (it still goes up), never "now".
tools/statusfix_core.js, tools/patch_SENDLESS.py (its text of the same block), index.html. Idempotent. usage: python3 tools/patch_BACKSAVE.py [dir]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CORE = ("    var was = Date.parse(r.updatedAt || ''); r.updatedAt = was >= Date.parse(now) ? new Date(was + 1).toISOString() : now;", "    var was = Date.parse(r.updatedAt || ''); r.updatedAt = was >= Date.parse(now) || (was > 0 && W.__GC_BACKSAVE__ === true) ? new Date(was + 1).toISOString() : now;   /* patch BACKSAVE: the refresh's own write is never \"now\" */")
PAGE = [CORE,
 ("  async function idbSet(k,v){ if(window.idbSet) return await window.idbSet(k,v); if(window._gcRecIDBput) return await window._gcRecIDBput(k,v); }\n\n  var _busy=false, _lastPush={}, _sinceMem='', _doneAt={};   /* patch DATALOAD */",
  "  async function idbSet(k,v){ if(window.idbSet){ var _bw; window.__GC_BACKSAVE__=true; try{ _bw=window.idbSet(k,v); } finally{ window.__GC_BACKSAVE__=false; } return await _bw; } if(window._gcRecIDBput) return await window._gcRecIDBput(k,v); }   /* patch BACKSAVE: the refresh's write, not a person's */\n\n  var _busy=false, _lastPush={}, _sinceMem='', _doneAt={};   /* patch DATALOAD */"),
 ("  var put = function(r){ r.updatedAt = now; if(!r.savedAt) r.savedAt = now; };\n  value.forEach(function(r){", "  var put = function(r){ r.updatedAt = window.__GC_BACKSAVE__ === true && _wkAt(r) ? new Date(_wkAt(r) + 1).toISOString() : now; if(!r.savedAt) r.savedAt = now; };   /* patch BACKSAVE */\n  value.forEach(function(r){")]
for name, pairs in (('tools/statusfix_core.js', [CORE]), ('tools/patch_SENDLESS.py', [PAGE[2]]), ('index.html', PAGE)):
    P = os.path.join(R, name); t = open(P, encoding='utf-8', newline='').read()
    if 'patch BACKSAVE' in t: print(name + ': already patched'); continue
    for a, b in pairs:
        if t.count(a) != 1: print('patch_BACKSAVE: %s has a place %d times: %s' % (name, t.count(a), a[:90])); sys.exit(1)
        t = t.replace(a, b)
    open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print(name + ': patched BACKSAVE')
