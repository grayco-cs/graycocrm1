#!/usr/bin/env python3
"""patch PULLTYPE (12/28): the page reads the news from the office: it joins the office's list with this computer's stored copy and puts the result on the screen. Something a person typed on a
record in that moment (a fraction of a second) was on the screen but not in the stored copy yet: the older copy of the record went over it and the words were gone. A record changed on this screen in
the last 10 seconds, newer than the copy the read started with, is joined with what came in now (the same join as always); new records were already kept (LEADPERF), jobs have their own rule (NOTSHOWN).
2) The store stamps every changed record of a write "now" while a person is at work. The read above wrote back the copy it had read a moment earlier, and that got the newest stamp, so it won
everywhere. A record that is word for word an earlier copy, with an older stamp than the last one written, is that earlier copy and nobody's change: it keeps its own stamp.
3) The list of decisions (ACCTSTICK) knows what a join made, so it does not take it for a person's change - but only the last join, and only while somebody
was clicking. Two reads at once, or a first click just before the write: it counted as "this person changed it back". The joins of the last 20 seconds are remembered now.
index.html, tools/statusfix_core.js, tools/acctstick_tail.js. Idempotent. usage: python3 tools/patch_PULLTYPE.py [dir]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CORE = [
 ("var LAST = {}, stats = { writes:0, stamped:0, kept:0, held:0 };\n",
  "var LAST = {}, stats = { writes:0, stamped:0, kept:0, held:0 };\nvar PAST = {};   /* patch PULLTYPE: list -> { id -> { u: its stamp when last written, g: its last 3 other copies } }, only for records that changed here */\n"),
 ("  var prev = LAST[key], next = {}, n = 0;\n  now = now || new Date().toISOString();\n",
  "  var prev = LAST[key], next = {}, n = 0, past = PAST[key] || (PAST[key] = {});\n  now = now || new Date().toISOString();\n"),
 ("    if (seedOnly || !prev) continue;                 /* first write seen here: the baseline, not a change */\n    if (prev[id] === g){ stats.kept++; continue; }   /* unchanged: keeps the stamp of its last real change */\n",
  "    if (prev && prev[id] !== undefined && prev[id] !== g){ var h = past[id] || (past[id] = { u:'', g:[] }), back = h.u && h.g.indexOf(g) >= 0 && String(r.updatedAt || '') < h.u; h.g = [prev[id]].concat(h.g.filter(function(x){ return x !== prev[id]; })).slice(0, 3); if (back){ stats.kept++; continue; } }   /* patch PULLTYPE: an earlier copy written back by a read that began before the change: nobody's change */\n    if (seedOnly || !prev){ if (past[id]) past[id].u = String(r.updatedAt || ''); continue; }                 /* first write seen here: the baseline, not a change */\n    if (prev[id] === g){ stats.kept++; continue; }   /* unchanged: keeps the stamp of its last real change */\n"),
 ("    if (!r.savedAt) r.savedAt = now; n++;\n  }\n  LAST[key] = next; stats.writes++;",
  "    if (!r.savedAt) r.savedAt = now; n++; if (past[id]) past[id].u = String(r.updatedAt || '');\n  }\n  LAST[key] = next; stats.writes++;"),
]
PULL = [
 ("            var m=window._gcUnionMerge(key, Array.isArray(local)?local:[], val);\n            await idbSet(key, m);\n            /* patch DOCDEL",
  "            var m=window._gcUnionMerge(key, Array.isArray(local)?local:[], val);\n            var _was={}; try{ m.forEach(function(r){ if(r && r.id!=null) _was[r.id]=String(r.updatedAt||''); }); }catch(_w0){}   /* patch PULLTYPE: the stamps as they came (the store may re-stamp) */\n            await idbSet(key, m);\n            /* patch DOCDEL"),
 ("                    if(_extra.length){ _extra=window._gcUnionMerge(key, _extra, []); if(Array.isArray(_extra) && _extra.length){ _out=m.concat(_extra); } }\n                  } }catch(_u){}\n",
  """                    if(_extra.length){ _extra=window._gcUnionMerge(key, _extra, []); if(Array.isArray(_extra) && _extra.length){ _out=m.concat(_extra); } }
                    /* patch PULLTYPE: typed on this screen while this read was under way: joined with what came in, not replaced by it */
                    if(key!=='projects' && key!=='projectDocs'){ var _now=Date.now(), _ty={};
                      _cur.forEach(function(r){ if(!r || r.id==null || !(r.id in _was)) return; var u=Date.parse(r.updatedAt)||0; if(u && _now-u<10000 && u<=_now+1000 && u>(Date.parse(_was[r.id])||0)) _ty[r.id]=r; });
                      if(Object.keys(_ty).length) _out=_out.map(function(r){ var c=r && r.id!=null && _ty[r.id]; if(!c || c===r) return r;
                        var j=window._gcUnionMerge(key, [c], [Object.assign({}, r, {updatedAt:_was[r.id]})]); j=Array.isArray(j) && j.length===1 ? j[0] : null; if(!j) return r;
                        return Object.assign({}, j, {updatedAt:new Date(Math.max(Date.parse(r.updatedAt)||0, Date.parse(j.updatedAt)||0)+1).toISOString()}); }); }
                  } }catch(_u){}
""")]
STICK = [
 ("  if (Date.now() - lastInput > 50000) return;\n  var A = {}, B = {}, m = CHG[L] = {}, t = Date.now();\n", "  var A = {}, B = {}, m = CHG[L] || (CHG[L] = {}), t = Date.now();   /* patch PULLTYPE: also when nobody touched the page for a while: the first click may come before the write */\n"),
 ("if (r === A[id] && r === B[id]) return; m[id] = { b: body(r), t: t }; });\n}\n", "if (r === A[id] && r === B[id]) return; m[id] = [{ r: r, t: t }].concat(arr(m[id]).filter(function(c){ return c.r !== r && t - c.t < 20000; })).slice(0, 4); });\n}\n"),
 ("function fromMerge(L, id, b){ var c = CHG[L] && CHG[L][id]; return !!(c && c.b === b && Date.now() - c.t < 20000); }\n", "function fromMerge(L, id, b){ return arr(CHG[L] && CHG[L][id]).some(function(c){ return Date.now() - c.t < 20000 && (c.b || (c.b = body(c.r))) === b; }); }   /* patch PULLTYPE: the last joins, not only the last one */\n")]
for name, PAIRS in (('tools/statusfix_core.js', CORE), ('tools/acctstick_tail.js', STICK), ('index.html', CORE + STICK + PULL)):
    P = os.path.join(R, name); t = open(P, encoding='utf-8', newline='').read()
    if 'patch PULLTYPE' in t: print(name + ': already patched'); continue
    for a, b in PAIRS:
        if t.count(a) != 1: print('patch_PULLTYPE: %s has a place %d times: %s' % (name, t.count(a), a[:90])); sys.exit(1)
        t = t.replace(a, b)
    open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print(name + ': patched PULLTYPE')
