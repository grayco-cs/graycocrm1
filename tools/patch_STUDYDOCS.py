#!/usr/bin/env python3
"""Idempotent patch STUDYDOCS (owner 12/4: "these study guides i want in my crm as a company document for employees to be able to
do for training, and when i do other classes in here i want those study guides in there too").
Company documents gets a 🎓 Training & study guides folder listing every entry in tools/studyguides.json
([url, title, description]) as a link every employee can open (access 'all'). To add a new class's study guide: put the PDF in
training/, add a row to tools/studyguides.json and rerun this script — the list is rewritten each run.
Usage: python3 tools/patch_STUDYDOCS.py [index.html]"""
import json, os, sys
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(here)
P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, 'index.html')
rows = json.load(open(os.path.join(here, 'studyguides.json'), encoding='utf-8'))
for r in rows:
    assert len(r) == 3 and r[0].startswith('/training/') and os.path.exists(os.path.join(root, r[0].lstrip('/'))), r
t = open(P, encoding='utf-8').read(); orig = t
# 1. the folder
FA = "['envreq', '☣️', 'Environmental required forms']];/*COMPDOCS2*/"
FB = "['envreq', '☣️', 'Environmental required forms'], ['training', '🎓', 'Training & study guides']];/*COMPDOCS2*/"
if FB not in t:
    assert t.count(FA) == 1, 'STUDYDOCS: FOLDERS anchor'; t = t.replace(FA, FB); print('STUDYDOCS: folder added')
# 2. the entries (line rewritten every run)
line = "  /*STUDYDOCS*/ " + json.dumps(rows, ensure_ascii=False) + ".forEach(function(x, i){ E.push({ id: 'sg_' + x[0].replace(/[^a-z0-9]+/gi, '_'), type: 'link', folder: 'training', title: x[1], desc: x[2], url: x[0], access: 'all' }); });\n"
if '/*STUDYDOCS*/' in t:
    i = t.index('  /*STUDYDOCS*/'); j = t.index('\n', i) + 1; t = t[:i] + line + t[j:]
else:
    i = t.index('  /*COMPDOCS4*/'); j = t.index('\n', i) + 1; t = t[:j] + line + t[j:]
if t != orig: open(P, 'w', encoding='utf-8').write(t); print('STUDYDOCS: index.html written (%d documents)' % len(rows))
else: print('STUDYDOCS: already current')
