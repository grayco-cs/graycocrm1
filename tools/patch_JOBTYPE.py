#!/usr/bin/env python3
"""patch JOBTYPE (12/28, found by the checker's shuffled day 12293): a note typed on a job in the moment a refresh is landing is not wiped off the screen.
A colleague whose clock is fast had added a note; the refresh that brings it was reading on a slow phone when a note was typed there on the same job. The phone's note was not on its disk yet and, by the clocks,
"older" than the colleague's: the refresh put its own list on the screen, and the note was gone before it had been written or sent anywhere. For bills and receipts patch PULLTYPE joins what was typed in that moment;
jobs were left out. Now an item (a note, a photo, a line with its own id) that a person added on this screen in the last 10 seconds, and that the refresh found neither on the disk nor in the office, is carried over into
what it shows. It only adds: an item that was on the screen before, or came from the office (deleted by somebody else meanwhile), is not brought back.
tools/job3_block.html, index.html. Idempotent. usage: python3 tools/patch_JOBTYPE.py [dir]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
API = [("  fresh: function(prev, next){\n", """  /* patch JOBTYPE: r = the job a refresh is about to show, scr = the job on the screen, was = the job on the disk when the refresh began: r with the items a person added on this screen in the last seconds */
  typed: function(r, scr, was){
    var id = idOf(r), m = NEWI[id], n = Date.now(), o = null; if (!m || !was || scr === r) return r;
    Object.keys(m).forEach(function(k){ if (!Array.isArray(scr[k]) || !(r[k] == null || Array.isArray(r[k]))) return;
      var add = scr[k].filter(function(y){ return isO(y) && y.id != null && n - (m[k][y.id] || 0) < 10000 && !hasItem(r, k, y.id) && !hasItem(was, k, y.id); });
      if (add.length) { o = o || Object.assign({}, r); o[k] = (r[k] || []).concat(add); } });
    if (!o) return r; o.updatedAt = o.savedAt = new Date(Math.max(at(r), at(scr)) + 1).toISOString(); return o;
  },
  fresh: function(prev, next){
"""),
("var WAIT = {}, HIST = {}, SCREEN = false;\n", """var WAIT = {}, HIST = {}, SCREEN = false;
/* patch JOBTYPE: what a person added on this screen (job -> list -> item -> when): not on the screen before and not known from the office */
var NEWI = {}, hasItem = function(x, k, q){ return isO(x) && Array.isArray(x[k]) && x[k].some(function(y){ return isO(y) && y.id === q; }); };
var newItems = function(id, was, y){ var n = Date.now(); if (!was) return;
  Object.keys(y).forEach(function(k){ if (y[k] === was[k] || !Array.isArray(y[k])) return; y[k].forEach(function(e){ if (!isO(e) || e.id == null || hasItem(was, k, e.id) || hasItem(SEEN[id], k, e.id) || hasItem(BASE[id], k, e.id)) return; var m = NEWI[id] || (NEWI[id] = {}); if (!m[k] || Object.keys(m[k]).length > 60) m[k] = {}; m[k][e.id] = n; }); }); };
"""),
("      q = P[id]; if (q === r) continue; var m = Math.max(", """      q = P[id]; if (q === r) continue; try { newItems(id, q, r); } catch (e) {}   /* patch JOBTYPE */
      var m = Math.max("""),
]
PAGE = [("                  } }catch(_u){}\n", """                    if(key==='projects' && window._gcJob3 && window._gcJob3.typed){ var _cb={}, _lb={}; _cur.forEach(function(r){ if(r && r.id!=null) _cb[r.id]=r; }); (Array.isArray(local)?local:[]).forEach(function(r){ if(r && r.id!=null) _lb[r.id]=r; });
                      _out=_out.map(function(r){ return r && r.id!=null && _cb[r.id] ? window._gcJob3.typed(r, _cb[r.id], _lb[r.id]) : r; }); }   /* patch JOBTYPE */
                  } }catch(_u){}
""")]
for name, pairs in (('tools/job3_block.html', API), ('index.html', API + PAGE)):
    P = os.path.join(R, name); t = open(P, encoding='utf-8', newline='').read()
    if 'patch JOBTYPE' in t: print(name + ': already patched'); continue
    for a, b in pairs:
        if t.count(a) != 1: print('patch_JOBTYPE: %s has a place %d times: %s' % (name, t.count(a), a[:90])); sys.exit(1)
        t = t.replace(a, b)
    open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print(name + ': patched JOBTYPE')
