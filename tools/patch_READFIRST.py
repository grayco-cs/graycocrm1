#!/usr/bin/env python3
"""patch READFIRST (12/28, found by the checker's shuffled day 15036; live has it too): a list is only sent after the office's copy was really read.
Every 12 seconds the page sends a list that changed here: it reads the office's copy, joins the two and sends the result. On a weak signal the read could fail and the sending work: then only this
computer's own list was sent, over a receipt a phone had saved in between. Once the phone was put away the receipt was gone everywhere. Now a pass whose read got no answer sends nothing; the list
stays marked as not sent and goes with the next pass, 12 seconds later. The two layers under every upload ("a push is a union") did the same ("unreadable: push as is"): they now answer like a busy
database, so the save waits and is sent again by the ways that are there for that already. A read that is refused (no right to it) and a list that is not there yet go as before.
index.html. Idempotent. usage: python3 tools/patch_READFIRST.py [dir]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAIRS = [
 ("          // union with cloud so we only ADD (never wipe another machine's records)\n          try{\n", "          // union with cloud so we only ADD (never wipe another machine's records)\n          var _read=false;   /* patch READFIRST */\n          try{\n"),
 ("            var rows=await r.json();\n            var cloud=(Array.isArray(rows)&&rows.length&&Array.isArray(rows[0].value))?rows[0].value:[];\n            try{ if(window._gcScope && Array.isArray(rows) && rows.length) window._gcScope.seen(",
  "            var rows=await r.json(); _read=!(r.status>=500 || r.status===408 || r.status===429); if(!_read) continue;   /* patch READFIRST: no answer to the read, nothing is sent */\n            var cloud=(Array.isArray(rows)&&rows.length&&Array.isArray(rows[0].value))?rows[0].value:[];\n            try{ if(window._gcScope && Array.isArray(rows) && rows.length) window._gcScope.seen("),
 ("await idbSet(key, val); _unseen(key, val);   /* patch SHOWPASS */\n          }catch(e){}\n", "await idbSet(key, val); _unseen(key, val);   /* patch SHOWPASS */\n          }catch(e){}\n          if(!_read) continue;   /* patch READFIRST: it stays marked as not sent, the next pass tries again */\n"),
 ("    if(!r || !r.ok) return null;\n    var rows = await r.json();\n    if(!Array.isArray(rows) || !rows.length) return [];\n    if(out) out.at",
  "    if(!r || !r.ok){ if(out && (!r || r.status>=500 || r.status===408 || r.status===429)) out.unread = true; return null; }   /* patch READFIRST */\n    var rows = await r.json();\n    if(!Array.isArray(rows) || !rows.length) return [];\n    if(out) out.at"),
 ("    return Array.isArray(v) ? v : null;\n  }catch(e){ return null; }\n}\nvar unions = 0, kept = 0;", "    return Array.isArray(v) ? v : null;\n  }catch(e){ if(out) out.unread = true; return null; }\n}\nvar unions = 0, kept = 0;"),
 ("    var out = {}, cloud = await cloudList(b.key, out);\n", "    var out = {}, cloud = await cloudList(b.key, out);\n    if(out.unread) return new Response('', { status:503, headers:{ 'x-gc-unread':'1' } });   /* patch READFIRST: what others saved could not be read: nothing is sent over it, the save waits and goes again */\n"),
 ("      try{\n        var base = String(url).split('/rest/v1/')[0];", "      var gotIt = false;\n      try{\n        var base = String(url).split('/rest/v1/')[0];"),
 ("        if(!r || !r.ok) continue;\n        var got = await r.json(); var cloud", "        if(r && (r.status>=500 || r.status===408 || r.status===429)) return r;   /* patch READFIRST */\n        if(!r || !r.ok) continue;\n        var got = await r.json(); gotIt = true; var cloud"),
 ("      }catch(e){ if(mine3[b.key]) throw e; }\n    }\n    if(touched) opts", "      }catch(e){ if(mine3[b.key] || !gotIt) throw e; }   /* patch READFIRST: no answer to the read, nothing is sent */\n    }\n    if(touched) opts"),
]
P = os.path.join(R, 'index.html'); t = open(P, encoding='utf-8', newline='').read()
if 'patch READFIRST' in t: print('index.html: already patched'); sys.exit(0)
for a, b in PAIRS:
    if t.count(a) != 1: print('patch_READFIRST: a place %d times: %s' % (t.count(a), a[:110])); sys.exit(1)
    t = t.replace(a, b)
open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print('index.html: patched READFIRST')
