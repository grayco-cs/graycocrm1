#!/usr/bin/env python3
"""patch MARKWORD (12/28, found by the checker's shuffled days, 8026 weak,skew,fault): a word typed on a bill on the phone while an earlier upload of the bills was still on its way reaches the office.
(9079 weak,slow,skew: two photos on a job the same way.) The office changed the same bill in the same seconds. On the phone the two were put together (the word and the office's change) under the office's time (or the earlier upload
carried the office's later time). The earlier upload, which did not have the word,
then came back OK with the same time, and the phone took its mark "a person changed this" off: the word stayed on the phone. PHONEMARK compared only the times; now also: does the
upload have every plain word and every photo, note or payment the phone has. tools/fieldguard_block.html, index.html. Idempotent. usage: python3 tools/patch_MARKWORD.py [dir]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAIRS = [("x = m[id]; if (x) return stampOf(r) > stampOf(x);", "x = m[id]; if (x) return stampOf(r) > stampOf(x) || (x !== r && lacks(x, r));"),
 ("  var behind = function(b, rows){", """  /* patch MARKWORD: a word, a photo, a note or a payment on this phone is not in what went up, whatever the times say (another computer's clock may be ahead) */
  var lacks = function(x, r){ return Object.keys(r).some(function(f){ var v = r[f], t = typeof v; if (f.charAt(0) === '_') return false;
    if (Array.isArray(v)) return v.some(function(e){ return e && typeof e === 'object' && e.id != null && !(Array.isArray(x[f]) && x[f].some(function(q){ return q && q.id === e.id; })); });
    return x[f] === undefined && ((t === 'string' && v !== '' && v.length < 2000 && v.slice(0, 5) !== 'data:') || t === 'number' || v === true); }); };
  var behind = function(b, rows){""")]
for name in ('tools/fieldguard_block.html', 'index.html'):
    P = os.path.join(R, name); t = open(P, encoding='utf-8', newline='').read()
    if 'patch MARKWORD' in t: print(name + ': already patched'); continue
    for a, b in PAIRS:
        if t.count(a) != 1: print('patch_MARKWORD: %s has a place %d times: %s' % (name, t.count(a), a[:90])); sys.exit(1)
        t = t.replace(a, b)
    open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print(name + ': patched MARKWORD')
