#!/usr/bin/env python3
"""patch NOTEONCE (overnight run 12/23, test_AWARDSUB C4): "won — no sub picked yet" and the other once-per-job PM notices went out twice when the check ran
again before the first save was in (slow phone, two screens). Now: remembered on this screen at once, and the save itself looks at the newest record —
already noted there (another computer was first) = no second notice. Idempotent."""
import os, sys
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
E = [
 ("function noSubOnce(p, keys, pk){\n  var notes = (p && p.awardSubNotes) || {}; keys = keys.filter(function(k){ return !notes['nosel:' + k] && !QTGEN(k); });",
  "var TOLD = {};   /* patch NOTEONCE: asked on this screen already (the save may still be on its way) */\nfunction noSubOnce(p, keys, pk){\n  var notes = (p && p.awardSubNotes) || {}, pre = s(p && p.id) + '|nosel:', had = {}, ran = 0; keys = keys.filter(function(k){ return !notes['nosel:' + k] && !TOLD[pre + k] && !QTGEN(k); }); keys.forEach(function(k){ TOLD[pre + k] = 1; });"),
 ("q.awardSubNotes = Object.assign({}, q.awardSubNotes || {}); keys.forEach(function(k){ q.awardSubNotes['nosel:' + k] = nowIso(); }); }).then(function(ok){\n    if (ok) {",
  "q.awardSubNotes = Object.assign({}, q.awardSubNotes || {}); keys.forEach(function(k){ if (!q.awardSubNotes['nosel:' + k]) q.awardSubNotes['nosel:' + k] = nowIso(); else if (!ran) had[k] = 1; }); ran = 1; }).then(function(ok){\n    if (!ok) keys.forEach(function(k){ delete TOLD[pre + k]; });\n    names = keys.filter(function(k){ return !had[k]; }).map(function(k){ return pk[k] || k; });\n    if (ok && names.length) {"),
 ("var notes = (p && p.awardSubNotes) || {}; if (notes[k]) return Promise.resolve(false);\n  return saveP(s(p.id), function(q){ q.awardSubNotes = Object.assign({}, q.awardSubNotes || {}); q.awardSubNotes[k] = nowIso(); }).then(function(ok){ if (ok) notifyPm(",
  "var notes = (p && p.awardSubNotes) || {}, tk = s(p && p.id) + '|' + k, had = false, ran = 0; if (notes[k] || TOLD[tk]) return Promise.resolve(false); TOLD[tk] = 1;\n  return saveP(s(p.id), function(q){ q.awardSubNotes = Object.assign({}, q.awardSubNotes || {}); if (!q.awardSubNotes[k]) q.awardSubNotes[k] = nowIso(); else if (!ran) had = true; ran = 1; }).then(function(ok){ if (!ok) delete TOLD[tk]; if (ok && !had) notifyPm("),
]
for f in ['index.html'] + [x for x in sys.argv[1:]]:
    p = os.path.join(R, f); t = open(p, encoding='utf-8', newline='').read(); n = 0
    for a, b in E:
        if b in t: continue
        if t.count(a) != 1: sys.exit('NOTEONCE %s: %d of %s' % (f, t.count(a), a[:60]))
        t = t.replace(a, b); n += 1
    if n: open(p, 'w', encoding='utf-8', newline='').write(t)
    print('NOTEONCE', f, 'patched %d' % n if n else 'already patched')
