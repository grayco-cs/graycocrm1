#!/usr/bin/env python3
"""patch NOTEMARK (12/28, on top of MARKWORD): a note typed on the phone while an earlier upload of the jobs was still on its way reaches the office too.
MARKWORD asks "does what went up have every photo, note or payment this phone has" and tells them apart by their id. The notes of a job ("Updates & notes") have no id, so a second note was not seen as missing:
the phone took its mark "a person changed this" off and kept the note for itself. Now an entry without an id is told apart by what it says (the order of its words in the record does not matter: the
database changes it). tools/fieldguard_block.html, index.html. Idempotent. usage: python3 tools/patch_NOTEMARK.py [dir]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAIRS = [("  var lacks = function(x, r){ return Object.keys(r).some(", """  var says = function(e){ return JSON.stringify(e, function(k, v){ if (!v || typeof v !== 'object' || Array.isArray(v)) return v; var o = {}; Object.keys(v).sort().forEach(function(q){ o[q] = v[q]; }); return o; }); };   /* patch NOTEMARK: a note of a job has no id */
  var noId = function(e){ return e != null && e !== '' && (typeof e !== 'object' || e.id == null); };
  var lacks = function(x, r){ return Object.keys(r).some("""),
 ("    if (Array.isArray(v)) return v.some(function(e){ return e && typeof e === 'object' && e.id != null &&", "    if (Array.isArray(v) && v.some(noId) && JSON.stringify(v) !== JSON.stringify(x[f])) { var had = {}; (Array.isArray(x[f]) ? x[f] : []).forEach(function(q){ if (noId(q)) had[says(q)] = 1; }); if (v.some(function(e){ return noId(e) && !had[says(e)]; })) return true; }   /* patch NOTEMARK */\n    if (Array.isArray(v)) return v.some(function(e){ return e && typeof e === 'object' && e.id != null &&")]
for name in ('tools/fieldguard_block.html', 'index.html'):
    P = os.path.join(R, name); t = open(P, encoding='utf-8', newline='').read()
    if 'patch NOTEMARK' in t: print(name + ': already patched'); continue
    for a, b in PAIRS:
        if t.count(a) != 1: print('patch_NOTEMARK: %s has a place %d times: %s' % (name, t.count(a), a[:90])); sys.exit(1)
        t = t.replace(a, b)
    open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print(name + ': patched NOTEMARK')
