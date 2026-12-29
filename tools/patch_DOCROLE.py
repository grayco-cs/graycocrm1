#!/usr/bin/env python3
"""patch_DOCROLE.py [index.html] — __GC_PATCH_DOCROLE__ — customer papers that go into the portal by themselves (DOCAUTO).
Every open CRM does this work every ten minutes. For a technician, marketing or a person without a role the server says no (doors by role), but the page had by then
made and stored up to four PDFs per job, and it did that again ten minutes later. The background work asks the server first (the job's paper list, once per open
page) and stops when the answer is "not for you" (403). A person's own tap is not changed; no answer / an error is not a "no". Copy: tools/docauto_tail.js.
Test: tools/tests/test_DOCROLE_fn.mjs. A second run prints "already patched"."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
M = '__GC_PATCH_DOCROLE__'
A = "  BUSY[pid] = 1;\n  try {\n    var list = opts.ids ? opts.ids.map(byId)"
B = """  /* __GC_PATCH_DOCROLE__: the background work asks first whether this person may (nothing is made or stored for a "no") */
  if (!opts.force && !opts.ids) {
    if (MAY === 0) MAY = await W.fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'list', projectId: String(pid) }) }).then(function(r){ return r.status === 403 ? -1 : r.ok ? 1 : 0; }, function(){ return 0; });
    if (MAY < 1) return { ok: false, why: MAY ? 'not for this role' : 'no answer' };
  }
"""
def do(s):
    assert s.count(A) == 1, s.count(A); s = s.replace(A, B + A)
    v = "var BUSY = {};\n/* send the job's papers"
    assert s.count(v) == 1, s.count(v); s = s.replace(v, "var MAY = 0, BUSY = {};\n/* send the job's papers")
    w = "if (Date.now() - LAST < 10 * 60000 || paused() || D.hidden) return;"
    assert s.count(w) == 1, s.count(w); return s.replace(w, "if (Date.now() - LAST < 10 * 60000 || paused() || D.hidden || MAY < 0) return;")
src = open(path, encoding='utf-8').read()
if M in src:
    print('already patched'); sys.exit(0)
open(path, 'w', encoding='utf-8').write(do(src))
if len(sys.argv) < 2:
    c = os.path.join(HERE, 'docauto_tail.js'); t = open(c, encoding='utf-8').read()
    if M not in t: open(c, 'w', encoding='utf-8').write(do(t))
print('patched')
