#!/usr/bin/env python3
"""patch DUEBACK2 (12/22) — a due date a person set on the bid site reaches the CRM lead even when the lead list was still loading.

  python3 tools/patch_DUEBACK2.py

BIDDUE copies the date once per page. On a slow start the bid jobs arrive before the lead list: the copy answered "no such lead yet" and was
never tried again until the page was reopened, so the lead kept its old bid date. Now it tries again (every 5 seconds, 5 times at most).
The same for a job renamed on the bid site: on a slow computer the new name was saved before the page had it, so nothing was saved.
A second run prints "already patched"."""
import os
F = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html'); MARK = '/* patch DUEBACK2 */'
A = "    DUEBACK[k] = 1;\n    Promise.resolve(W._gcLA.setDue(l.id, v)).then(function(okd){ if (okd !== false) toast("
B = ("    DUEBACK[k] = 1; var tn = DUETRY[k] = (DUETRY[k] || 0) + 1;   " + MARK + "\n"
     "    Promise.resolve(W._gcLA.setDue(l.id, v)).then(function(okd){ if (okd === false && tn < 5) later(function(){ delete DUEBACK[k]; }, 5000);   /* the lead list was still loading: again in a moment */\n"
     "      if (okd !== false) toast(")
MARK2 = '/* patch DUEBACK2-name */'
A2 = "    NAMESYNC[k] = 1;\n    var at = new Date().toISOString(), next = null;\n"
B2 = "    NAMESYNC[k] = 1; var tn = NAMETRY[k] = (NAMETRY[k] || 0) + 1, looks = 0;   " + MARK2 + "\n    var at = new Date().toISOString(), next = null;\n"
A3 = "    later(function(){\n      try { if (next) { if (W._crm) W._crm.projects = next;"
B3 = ("    later(function saveName(){   /* the page may draw the new name a moment later (a slow computer): wait for it, then save; not taken → again in 5 seconds */\n"
      "      if (!next && ++looks < 50) return later(saveName, 200);\n"
      "      if (!arr(next).some(function(x){ return x && x.id === p.id && s(x.name) === w; })) { try { W.__GC_MANUAL_SAVE__ = false; } catch (e) {} if (tn < 5) later(function(){ delete NAMESYNC[k]; }, 5000); return; }\n"
      "      try { if (next) { if (W._crm) W._crm.projects = next;")
t = open(F, encoding='utf-8', newline='').read(); did = 0
if MARK not in t:
    assert t.count(A) == 1 and t.count('var DUEBACK = {};\n') == 1, (t.count(A), t.count('var DUEBACK = {};\n'))
    t = t.replace(A, B).replace('var DUEBACK = {};\n', 'var DUEBACK = {}, DUETRY = {};\n'); did = 1
if MARK2 not in t:
    assert t.count(A2) == 1 and t.count(A3) == 1 and t.count('var NAMESYNC = {};\n') == 1, (t.count(A2), t.count(A3), t.count('var NAMESYNC = {};\n'))
    t = t.replace(A2, B2).replace(A3, B3).replace('var NAMESYNC = {};\n', 'var NAMESYNC = {}, NAMETRY = {};\n'); did = 1
if did: open(F, 'w', encoding='utf-8', newline='').write(t); print('DUEBACK2 patched')
else: print('DUEBACK2 already patched')
