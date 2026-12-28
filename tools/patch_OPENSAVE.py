#!/usr/bin/env python3
"""patch OPENSAVE (12/28, found by the checker's browser rounds): a save made while the page is still getting the office's lists goes up by itself.
A page that opens gets all lists and then notes every list on the device as "the office has this". On a weak signal (or a slow phone) that takes up to a minute. A receipt or a note a person saved in between
was in that note too: it stayed on the phone, nothing said so, and the office got it only when something else in the same list was changed there. Now a list a person saved during that time is not noted as
known when it differs from what came from the office: it goes up with the next normal push (no timer of its own).
The same for a list the phone still has marked as saved by the person and not taken by the office (closed half a second after the save, opened again without signal). A person's save while a later refresh is running asks for that push too, and
refreshes that follow one another without a pause (weak signal) hold it back for about half a minute at most, no longer for good.
index.html. Idempotent. usage: python3 tools/patch_OPENSAVE.py [dir]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAIRS = [
 ("var _spWritten = null;   /* null = look at every list */\n", "var _spWritten = null;   /* null = look at every list */\nvar _openSaves = {};   /* patch OPENSAVE: the lists a person saved before this page's first look at the office was done (null after it) */\nvar _gcsvWaits = 0;\nfunction _personActs(){ return Date.now() - (window.__GC_LAST_INPUT__ || 0) < 8000; }\n"),
 ("        try{\n          if(_spWritten && this.name === 'kv' && this.transaction", "        try{\n          if(_openSaves && (n === 'put' || n === 'add') && this.name === 'kv' && typeof b === 'string' && _personActs() && SYNC_KEYS.indexOf(b) >= 0) _openSaves[b] = 1; else if(_openSaves === null && !_spWritten && (n === 'put' || n === 'add') && this.name === 'kv' && typeof b === 'string' && _personActs() && SYNC_KEYS.indexOf(b) >= 0) _gcsvSoon();   /* patch OPENSAVE */\n          if(_spWritten && this.name === 'kv' && this.transaction"),
 ("&& typeof kk === 'string' && !_syncing && SYNC_KEYS.indexOf(kk) >= 0) _gcsvSoon();", "&& typeof kk === 'string' && (!_syncing || _personActs()) && SYNC_KEYS.indexOf(kk) >= 0) _gcsvSoon();"),
 ("    if(val !== null && val !== undefined){\n      _idbSnapshot[SYNC_KEYS[i]] = JSON.stringify(val);\n    }\n  }\n}", "    if(val !== null && val !== undefined){\n      var _now = JSON.stringify(val);\n      var _fgd = window.__gcFG && window.__gcFG.dirty;\n      if((_openSaves && _openSaves[SYNC_KEYS[i]] && _idbSnapshot[SYNC_KEYS[i]] !== _now) || (_fgd && _fgd[SYNC_KEYS[i]])){ window._gcSyncDirty(SYNC_KEYS[i]); continue; }   /* patch OPENSAVE: saved here while the page was loading, or (a phone's own mark) before it was closed: not known to the office yet */\n      _idbSnapshot[SYNC_KEYS[i]] = _now;\n    }\n  }\n  _openSaves = null;\n}"),
 ("    try{ if(window.__GC_SYNC_NOW__ || _syncing){ _gcsvSoon(); return; } }catch(e){}\n", "    try{ if(window.__GC_SYNC_NOW__ || (_syncing && (_openSaves || ++_gcsvWaits < 6))){ _gcsvSoon(); return; } }catch(e){}   /* patch OPENSAVE: a refresh that never ends (weak signal, one after the other) holds a save back for about half a minute at most */\n    _gcsvWaits = 0;\n"),
]
for name in ('index.html',):
    P = os.path.join(R, name); t = open(P, encoding='utf-8', newline='').read()
    if 'patch OPENSAVE' in t: print(name + ': already patched'); continue
    for a, b in PAIRS:
        if t.count(a) != 1: print('patch_OPENSAVE: %s has a place %d times: %s' % (name, t.count(a), a[:90])); sys.exit(1)
        t = t.replace(a, b)
    open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print(name + ': patched OPENSAVE')
