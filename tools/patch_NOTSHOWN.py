#!/usr/bin/env python3
"""NOTSHOWN: what a coworker put on a job reaches this page's store a few seconds before the screen has it. A person who saved in those seconds sent the job as
his screen had it, and because he had just tapped, the coworker's new item counted as "taken off by him" and was gone for everybody. Now the page remembers what
came in and has not been on the screen yet: that is never something he took off or changed back. Everything he does himself counts as before.
Page and tools copy (job3_block.html) in step. Idempotent."""
import sys, os
root = sys.argv[1] if len(sys.argv) > 1 else '.'
if root.endswith('index.html'): root = os.path.dirname(root) or '.'
R = [
("""var PREV = {}, CAME = {}, lastIn = 0;
""", """var PREV = {}, CAME = {}, lastIn = 0;
/* patch NOTSHOWN: per field that came in: scr = what the screen still has of it (none once it showed all of it). WAIT = the jobs with such a field,
   HIST = the last copies of a job the screen had. caught(): f = what the screen had, b = the newer value, x = what the screen says now → what it has now
   (old = x is an earlier copy: only what it shows of b counts). behind(): what in x is still as in f → b's */
var WAIT = {};
function keyed(l){ var m = {}; for (var i = 0; i < l.length; i++) { var k = ikey(l[i]); if (k.charAt(0) !== 'i' || k in m) return null; m[k] = l[i]; } return m; }
function caught(f, b, x, d, old){
  if (canon(x) === canon(b)) return b; if (canon(x) === canon(f)) return f;
  if (Array.isArray(b) && Array.isArray(x) && (f === undefined || Array.isArray(f))) { var kf = keyed(f || []), kb = keyed(b), kx = keyed(x); if (!kf || !kb || !kx) return old ? f : b; var o = [];
    Object.keys(kb).forEach(function(k){ if (!(k in kf)) { if (k in kx) o.push(kb[k]); } else o.push(k in kx ? caught(kf[k], kb[k], kx[k], d + 1, old) : old ? kf[k] : kb[k]); }); Object.keys(kf).forEach(function(k){ if (!(k in kb) && (old || k in kx)) o.push(kf[k]); });
    var ko = keyed(o); return o.length === b.length && Object.keys(kb).every(function(k){ return k in ko && canon(ko[k]) === canon(kb[k]); }) ? b : o; }
  if (isO(b) && isO(x) && isO(f) && d < 5) { var q = {}; Object.keys(Object.assign({}, f, b)).forEach(function(k){ var v = canon(f[k]) === canon(b[k]) ? b[k] : caught(f[k], b[k], x[k], d + 1, old); if (v !== undefined) q[k] = v; }); return q; }
  return old ? f : b;
}
function behind(f, b, x, d){
  if (canon(x) === canon(b)) return x; if (canon(x) === canon(f)) return b;
  if (Array.isArray(b) && Array.isArray(x) && (f === undefined || Array.isArray(f))) { var kf = keyed(f || []), kb = keyed(b), kx = keyed(x); if (!kf || !kb || !kx) return x;
    var o = []; x.forEach(function(y){ var k = ikey(y); if (!(k in kb)) { if (!(k in kf) || canon(kf[k]) !== canon(y)) o.push(y); } else o.push(k in kf ? behind(kf[k], kb[k], y, d + 1) : y); });
    b.forEach(function(y){ var k = ikey(y); if (!(k in kx) && !(k in kf)) o.push(y); }); return o; }
  if (isO(b) && isO(x) && isO(f) && d < 5) { var q = Object.assign({}, x); Object.keys(Object.assign({}, f, b)).forEach(function(k){ if (canon(f[k]) === canon(b[k])) return; var v = behind(f[k], b[k], x[k], d + 1); if (v === undefined) delete q[k]; else q[k] = v; }); return q; }
  return x;
}
/* a job as the screen has it (the page's own list, just before and after a change) */
function onScreen(l){ if (!Array.isArray(l)) return; l.forEach(function(r){ var id = idOf(r), m = id && WAIT[id] && CAME[id], b = m && BASE[id], left = false; if (!b) return;
  Object.keys(m).forEach(function(k){ var w = m[k]; if (!w.scr) return; var v = caught(w.scr.v, b[k], r[k], 0); if (canon(v) === canon(b[k])) w.scr = null; else { w.scr = { v: v }; left = true; } }); if (!left) delete WAIT[id]; }); }
"""),
("""m[k] = { t: n, from: b[k] }; else delete m[k]; });
""", """{ var w = m[k] && m[k].scr; m[k] = { t: n, from: b[k] }; if (!META[k] && k !== '_fe') { w = w ? w.v : b[k]; (HIST[id] || []).forEach(function(x){ w = caught(w, q[k], x[k], 0, true); }); if (canon(w) !== canon(q[k])) { m[k].scr = { v: w }; WAIT[id] = 1; } } } else if (!(m[k] && m[k].scr)) delete m[k]; });   /* patch NOTSHOWN */
"""),
("""    var m = CAME[id] && CAME[id][k]; if (!m || lastIn >= m.t) return;
""", """    var m = CAME[id] && CAME[id][k]; if (!m) return;
    if (m.scr && SCREEN) { var w = behind(m.scr.v, b[k], r[k], 0); if (canon(w) !== canon(r[k])) { take(k, w); return; } }   /* patch NOTSHOWN: it has not been on this screen yet: not taken off, not changed back */
    if (lastIn >= m.t) return;
"""),
("""  fresh: function(prev, next){
""", """  behind: function(id, k){ var m = CAME[id] && CAME[id][k]; return !!(m && m.scr); },   /* patch NOTSHOWN: something of this field came in and has not been on the screen yet */
  fresh: function(prev, next){
    SCREEN = true; if (Array.isArray(next)) for (var h = 0; h < next.length; h++) { var y = next[h], yi = y !== (Array.isArray(prev) ? prev[h] : null) && idOf(y), l = yi && (HIST[yi] || (HIST[yi] = [])); if (l && l[l.length - 1] !== y) { l.push(y); if (l.length > 6) l.shift(); } }
    if (Object.keys(WAIT).length) { try { onScreen(prev); onScreen(next); } catch (e) {} }   /* patch NOTSHOWN */
"""),
("""var WAIT = {};
""", """var WAIT = {}, HIST = {}, SCREEN = false;
"""),
]
for name in ['index.html', 'tools/job3_block.html']:
    P = os.path.join(root, name); t = open(P, encoding='utf-8', newline='').read()
    if 'patch NOTSHOWN' in t: print(name + ' already patched'); continue
    for a, b in R:
        assert t.count(a) == 1, (name, t.count(a), a[:90]); t = t.replace(a, b)
    open(P, 'w', encoding='utf-8', newline='').write(t); print(name + ' patched')
