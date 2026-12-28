#!/usr/bin/env python3
"""patch SHOWPASS (12/28, found by the checker's shuffled days, 9062 weak,slow,skew): notes that came in with this computer's own upload show on its screen.
Every 12 seconds the page sends a list that changed here; it reads the office's copy first and joins the two. What it picked up there (two notes from a phone) went to this computer's disk and up again,
but not on the screen, and with clocks a few minutes apart the refresh never asked for that list again: the screen stayed without them until the page was opened again. Now the next refresh lays this
computer's own joined copy on the screen, the same way as a list it has just read. Nothing more is downloaded.
And the refresh asks for the time stamps of the last 10 minutes, not 3: with clocks 3 minutes and 20 seconds apart it missed a colleague's save the same way.
index.html. Idempotent. usage: python3 tools/patch_SHOWPASS.py [dir]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAIRS = [
 ("new Date(_sl - 180000).toISOString() : _since); }   /* patch LATELAND: 3 minutes back", "new Date(_sl - 600000).toISOString() : _since); }   /* patch SHOWPASS: 10 minutes back, not 3 */   /* patch LATELAND: 3 minutes back"),
 ("_sinceMem='', _doneAt={};   /* patch DATALOAD */\n", """_sinceMem='', _doneAt={};   /* patch DATALOAD */
  /* patch SHOWPASS: lists whose joined copy (made by the upload pass) has something the screen does not show yet */
  var _show={};
  function _unseen(key, val){ try{ var cur=window._crm && window._crm[key==='invs'?'invoices':key], m={}; if(!Array.isArray(cur) || !Array.isArray(val)) return; cur.forEach(function(r){ if(r && r.id!=null) m[r.id]=String(r.updatedAt||''); });
    if(val.some(function(r){ return r && r.id!=null && (!(r.id in m) || String(r.updatedAt||'')>m[r.id]); })) _show[key]=1; }catch(e){} }
"""),
 ("if(window._gcScope && window._gcScope.same(key, val)){ await idbSet(key, val); _lastPush", "if(window._gcScope && window._gcScope.same(key, val)){ await idbSet(key, val); _unseen(key, val); _lastPush"),
 ("            await idbSet(key, val);\n          }catch(e){}\n        }\n        var _ssr", "            await idbSet(key, val); _unseen(key, val);   /* patch SHOWPASS */\n          }catch(e){}\n        }\n        var _ssr"),
 ("      if(Array.isArray(rows)){\n        for(var i=0;i<rows.length;i++){\n          var key=String(rows[i].key||''); var val=rows[i].value;\n          if(CORE.indexOf(key)<0) continue;\n          try{ if(window._gcScope){",
  "      if(Array.isArray(rows)){\n        for(var _sk in _show){ delete _show[_sk]; if(rows.some(function(q){ return String(q.key)===_sk; })) continue; var _own=await idbGet(_sk); if(Array.isArray(_own) && _own.length) rows.push({ key:_sk, value:_own, own:1 }); }   /* patch SHOWPASS: no download */\n        for(var i=0;i<rows.length;i++){\n          var key=String(rows[i].key||''); var val=rows[i].value;\n          if(CORE.indexOf(key)<0) continue;\n          if(!rows[i].own){\n          try{ if(window._gcScope){"),
 ("heard(val); }catch(_ms){}   /* patch MONEYFLASH */\n          if(key==='gc_tombstones'){\n            // merge tombstones (union) so deletes from any machine apply here", "heard(val); }catch(_ms){}   /* patch MONEYFLASH */\n          }\n          if(key==='gc_tombstones'){\n            // merge tombstones (union) so deletes from any machine apply here"),
]
for name in ('index.html',):
    P = os.path.join(R, name); t = open(P, encoding='utf-8', newline='').read()
    if 'patch SHOWPASS' in t: print(name + ': already patched'); continue
    for a, b in PAIRS:
        if t.count(a) != 1: print('patch_SHOWPASS: %s has a place %d times: %s' % (name, t.count(a), a[:110])); sys.exit(1)
        t = t.replace(a, b)
    open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print(name + ': patched SHOWPASS')
