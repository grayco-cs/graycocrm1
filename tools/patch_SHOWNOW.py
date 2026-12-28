#!/usr/bin/env python3
"""patch SHOWNOW (12/28, found by the checker's shuffled day 13237): what this computer's upload picked up from the office is on the screen at once, not at the next refresh.
A phone had typed a word on a bill. A colleague's own upload picked it up and wrote it to that computer's disk; the screen showed it only at the next refresh, up to 12 seconds later (patch SHOWPASS). In
between the colleague recorded a payment on that bill, from the screen that did not have the word yet: the bill was saved without it, and the word was gone everywhere.
Now the upload pass lays its joined copy on the screen right away, by the refresh's own way, without asking the office anything. While somebody is typing it waits for the next refresh, as before.
index.html. Idempotent. usage: python3 tools/patch_SHOWNOW.py [dir]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAIRS = [
 ("String(r.updatedAt||'')>m[r.id]); })) _show[key]=1; }catch(e){} }\n", "String(r.updatedAt||'')>m[r.id]); })){ _show[key]=1; _showSoon(0); } }catch(e){} }\n  /* patch SHOWNOW: on the screen at once, from this computer's own disk (nothing is asked for); while a refresh runs, a moment later */\n  function _showSoon(n){ setTimeout(function(){ try{ if(!Object.keys(_show).length || window.__GC_IS_TYPING__) return; if(_busy){ if(n<20) _showSoon(n+1); return; } pullMerge(true); }catch(e){} }, n ? 250 : 0); }\n"),
 ("  async function pullMerge(){\n", "  async function pullMerge(own){   /* patch SHOWNOW: own === true: only what this computer has on its disk already, no request */\n"),
 ("      var r=await fetch(_url,{headers:hdr(cr.k)});\n      // The incremental query", "      var r=own===true ? { ok:true, text:async function(){ return '[]'; } } : await fetch(_url,{headers:hdr(cr.k)});\n      // The incremental query"),
 ("      var _late = false;\n      if(Array.isArray(rows)){\n        var _heads", "      var _late = own===true;   /* patch SHOWNOW: our place stays */\n      if(Array.isArray(rows)){\n        var _heads"),
]
for name in ('index.html',):
    P = os.path.join(R, name); t = open(P, encoding='utf-8', newline='').read()
    if 'patch SHOWNOW' in t: print(name + ': already patched'); continue
    for a, b in PAIRS:
        if t.count(a) != 1: print('patch_SHOWNOW: %s has a place %d times: %s' % (name, t.count(a), a[:110])); sys.exit(1)
        t = t.replace(a, b)
    open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print(name + ': patched SHOWNOW')
