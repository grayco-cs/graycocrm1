#!/usr/bin/env python3
"""SAVEFAULT: five ways a save got lost or came back when several people save at once.
a  my own item taken out of a list came back when a coworker had changed the same list in between: what counts as "both have it" after an
   upload is now worked out item by item, not list by list;
b  a tick on an existing item made with no signal was dropped when a coworker's newer copy of the job came in first;
c  a change of more than 20 rows at once in a list over 2,000 rows, made on a screen a little behind, was not marked as changed;
d  a change that finished while nobody was clicking (a long upload) was never marked as changed in such a list;
e  a server error after the save had landed sent the list again over what a coworker saved in between: it is read and joined again.
Page and tools copies (job3_block.html, patch_SENDLESS.py) in step. Idempotent."""
import sys, os
root = sys.argv[1] if len(sys.argv) > 1 else '.'
if root.endswith('index.html'): root = os.path.dirname(root) or '.'
JOB = [
("""/* field k: the newer copy's value nv plus what only the old copy ov has, never what an earlier common copy had (that was taken off since) */
function plusNew(nv, ov, was){
""", """/* patch SAVEFAULT: what both sides have after an upload: p = what this device had, r = what went up (with what others added), b = the common copy before.
   Item by item and field by field; what is only in r was not received here yet, so it is not common (and never looks deleted here later) */
function com(b, p, r, d){
  if (canon(p) === canon(r)) return r;
  if (p === undefined || r === undefined) return b;
  if (Array.isArray(p) && Array.isArray(r)) {
    var kb = {}, kp = {}, kr = {}, dup = false, idx = function(l, m){ (Array.isArray(l) ? l : []).forEach(function(x){ var k = ikey(x); if (k in m) dup = true; m[k] = x; }); };
    idx(b, kb); idx(p, kp); idx(r, kr); if (dup) return b;
    var out = []; r.forEach(function(x){ var k = ikey(x), v = k in kp ? com(kb[k], kp[k], x, d + 1) : kb[k]; if (v !== undefined) out.push(v); });
    Object.keys(kb).forEach(function(k){ if (!(k in kr) && k in kp) out.push(kb[k]); });
    return out;
  }
  if (isO(p) && isO(r) && d < 8) { var o = {}, bb = isO(b) ? b : {}; Object.keys(Object.assign({}, bb, p, r)).forEach(function(k){ var v = com(bb[k], p[k], r[k], d + 1); if (v !== undefined) o[k] = v; }); return o; }
  return b;
}
/* patch SAVEFAULT: an item both copies have, changed here (it is like no earlier common copy of it): that change goes onto the newer item. Compared with the
   earlier copy it is closest to, so an item that is only behind changes nothing */
function ticks(nv, ov, was){
  var ko = {}, ch = false; ov.forEach(function(x){ ko[ikey(x)] = x; });
  var far = function(a, b){ if (!isO(a) || !isO(b)) return 99; return Object.keys(Object.assign({}, a, b)).filter(function(k){ return canon(a[k]) !== canon(b[k]); }).length; };
  var out = nv.map(function(x){
    var k = ikey(x), y = ko[k]; if (k.charAt(0) !== 'i' || y === undefined || canon(x) === canon(y)) return x;
    var best = null, n = 1e9; was.forEach(function(l){ (Array.isArray(l) ? l : []).forEach(function(w){ if (ikey(w) !== k) return; var f = far(w, y); if (f <= n) { n = f; best = w; } }); });
    if (!best || n === 0) return x; var v = m3(best, x, y, false, 1); if (canon(v) !== canon(x)) { ch = true; return v; } return x;
  });
  return ch ? out : nv;
}
/* field k: the newer copy's value nv plus what only the old copy ov has, never what an earlier common copy had (that was taken off since) */
function plusNew(nv, ov, was, here){
  if (here && Array.isArray(nv) && Array.isArray(ov)) nv = ticks(nv, ov, was);   /* patch SAVEFAULT */
"""),
("""    o = Object.assign({}, b); Object.keys(r).forEach(function(k){ if (META[k] || k === '_fe') return; if (mineAt(r, c, k)) o[k] = r[k]; else { var v = plusNew(b[k], r[k], had(k)); if (v !== undefined) o[k] = v; } });
""", """    var old1 = (PREV[id] || [])[0], here = !!old1 && at(r) > at(old1.r);   /* patch SAVEFAULT: saved here after a copy this page knows */
    o = Object.assign({}, b); Object.keys(r).forEach(function(k){ if (META[k] || k === '_fe') return; if (mineAt(r, c, k)) o[k] = r[k]; else { var v = plusNew(b[k], r[k], had(k), here); if (v !== undefined) o[k] = v; } });
"""),
("""else if (!BASE[id]) BASE[id] = lack(q, r); }); },""", """else if (!BASE[id]) BASE[id] = both(q, r); }); },"""),
("""if (!b) { BASE[id] = lack(r, p); return; }
      var q = Object.assign({}, b); Object.keys(Object.assign({}, b, p, r)).forEach(function(k){ if (META[k] || canon(p[k]) !== canon(r[k])) return; if (r[k] === undefined) delete q[k]; else q[k] = r[k]; });
""", """if (!b) { BASE[id] = both(r, p); return; }
      var q = Object.assign({}, b); Object.keys(Object.assign({}, b, p, r)).forEach(function(k){ if (META[k]) return; var v = com(b[k], p[k], r[k], 0); if (v === undefined) delete q[k]; else q[k] = v; });   /* patch SAVEFAULT */
"""),
("""function lack(q, r){ var o = {}; Object.keys(q).forEach(function(k){ if (r[k] !== undefined) o[k] = q[k]; }); return o; }
""", """function both(q, r){ var o = {}; Object.keys(q).forEach(function(k){ if (r[k] === undefined) return; var v = META[k] ? q[k] : com(undefined, r[k], q[k], 0); if (v !== undefined) o[k] = v; }); return o; }   /* patch SAVEFAULT */
"""),
]
BIG = [
("""function _wkMark(key, value, now, act){
  var had = _wkLast[key], old = _wkSig[key], m = new Map(), back = [];
""", """/* patch SAVEFAULT: h = what the row said before (the last 4 copies seen here), so an old copy is told from a change made on a copy a little behind */
function _wkKnow(p, sig, t){ return { s:sig, t:t, h: p && p.s !== sig ? (p.h || []).concat([{ s:p.s, t:p.t }]).slice(-4) : p && p.h }; }
function _wkMark(key, value, now, act){
  var had = _wkLast[key], old = _wkSig[key], m = new Map(), back = [], late = [], n0 = Date.now(), near = !act && window.__GC_NOSTAMP__ !== true && n0 - (+window.__GC_LAST_INPUT__ || 0) < 1200000;
"""),
("""if(_wkAt(r) < p.t) back.push(r); else put(r); }   /* a later time of its own: it came with it */
    }
    if(id) m.set(id, { s:sig, t:_wkAt(r) });
  });
""", """if(_wkAt(r) < p.t){ if(!(p.h || []).some(function(q){ return q.s === sig; })){ if((p.h || []).some(function(q){ return q.t === _wkAt(r); })) put(r); else back.push(r); } } else put(r); }   /* a later time of its own: it came with it */
    } else if(old && p && p.s !== sig && _wkAt(r) === p.t && !(p.h || []).some(function(q){ return q.s === sig; })){ late.push([r, p]); }   /* patch SAVEFAULT: changed with no time of its own and nobody clicking */
    if(id) m.set(id, _wkKnow(p, sig, _wkAt(r)));
  });
  /* patch SAVEFAULT: a person was here a moment ago and one or a few rows finished late (an upload): marked now. Else they stay "not marked yet" for the next click */
  late.forEach(function(x){ var r = x[0], id = String(r.id); if(near && late.length <= 20){ put(r); m.get(id).t = _wkAt(r); } else m.set(id, x[1]); });
"""),
]
NET = [
("""    if (!r || !r.ok) return plain();
    return r.json().then(function(x){
""", """    var raced = function(){ S.raced++; return new Response('{}', { status: 409, headers: { 'x-gc-raced': '1', 'Content-Type': 'application/json' } }); };
    if (r && r.status >= 500) return raced();   /* patch SAVEFAULT: it may have landed: read again and join, never the whole list over it */
    if (!r || !r.ok) return plain();
    return r.json().then(function(x){
"""),
("""      S.raced++; return new Response('{}', { status: 409, headers: { 'x-gc-raced': '1', 'Content-Type': 'application/json' } });
    }, plain);
""", """      return raced();
    }, raced);
"""),
]
bad = 0
for f, reps in (('index.html', JOB + BIG + NET), ('tools/job3_block.html', JOB), ('tools/patch_SENDLESS.py', BIG + NET)):
    p = os.path.join(root, f)
    if not os.path.exists(p): continue
    s = open(p, encoding='utf-8', newline='').read()
    if 'patch SAVEFAULT' in s: print(f, 'already patched'); continue
    miss = [(s.count(a), a[:90]) for a, b in reps if s.count(a) != 1]
    if miss: print(f, 'anchor not found', miss); bad = 1; continue
    for a, b in reps: s = s.replace(a, b)
    open(p, 'w', encoding='utf-8', newline='').write(s); print(f, 'patched')
sys.exit(bad)
