#!/usr/bin/env python3
"""Idempotent patch APMSPELL (security check, 24 Dec): "Asst. Project Manager", "Asst PM", "PM Assistant", "Supt" were read as a full PM or as nobody, so
an assistant or a superintendent written that way saw customer money. One rule for every spelling: the page's copies say word for word what the server's
netlify/functions/_lib apmrole.js, people.js and nomoney.js say (pickroles.js comes in with tools/patch_INSPICK.py).
Usage: python3 tools/patch_APMSPELL.py [index.html]"""
import os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
rd = lambda *f: open(os.path.join(ROOT, *f), encoding='utf-8').read()
t = open(p, encoding='utf-8').read(); t0 = t
RE = re.search(r'const APM_RE = (/.*/i);', rd('netlify', 'functions', '_lib', 'apmrole.js')).group(1)
SUPER = re.search(r'function isSuper\(r\)\{ r = s\(r\); (return .*; \})', rd('netlify', 'functions', '_lib', 'nomoney.js')).group(1)
OLD = r"/(^|[^a-z])apm([^a-z]|$)|assistant\s*(p\.?\s*m\.?([^a-z]|$)|project\s*manager)/i"
for old, new in [
    ('  pm: function(u){ return !isOffice(u) && /project manager|\\bpm\\b/.test(txt(u)) && !/assistant/.test(txt(u)); },', '  pm: function(u){ return !isOffice(u) && /project manager|\\bpm\\b/.test(txt(u)) && !/\\b(assist|assistant|asst|apm)\\b/.test(txt(u)); },'),
    ("  'super': function(u){ return /superintendent|\\bsuper\\b|foreman/.test(txt(u)); },", "  'super': function(u){ return /superintendent|\\b(super|supt)\\b|foreman/.test(txt(u)); },"),
    ('var RE = ' + OLD + ';', 'var RE = ' + RE + ';'),
    (r"function isApm(u){ var t = roleText(u); return /assistant\s*(project\s*manager|pm)/.test(t) || /(^|[^a-z])apm([^a-z]|$)/.test(t); }", 'function isApm(u){ var t = roleText(u); return ' + RE + '.test(t); }'),
    (r"  apm: function(u){ return /assistant\s*(project\s*manager|pm)|(^|[^a-z])apm([^a-z]|$)/.test(txt(u)); },", '  apm: function(u){ return ' + RE + '.test(txt(u)); },'),
    (r"function isSuperTxt(r){ return /^(superintendent|field supervisor)$/i.test(r) || (/super/i.test(r) && !/office|admin|owner|assistant|\bapm\b|project manager/i.test(r)); }", 'function isSuperTxt(r){ ' + SUPER)]:
    if new in t: continue
    assert t.count(old) == 1, (old[:60], t.count(old)); t = t.replace(old, new)
if t == t0: print('APMSPELL: already patched'); sys.exit(0)
open(p, 'w', encoding='utf-8').write(t); print('APMSPELL: patched')
