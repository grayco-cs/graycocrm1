#!/usr/bin/env python3
"""Idempotent patch SUBTWIN: when the CRM files an invoice a sub sent in the portal, only the same invoice, on the same job, that is really booked makes it a double.
Before, any older invoice of that sub with the same number did (one that was not approved, or a #104 on another job), and the new one was dropped.
index.html and its word-for-word copy tools/subscope_tail.js.   Usage: python3 tools/patch_SUBTWIN.py [repo dir]"""
import os, sys
root = sys.argv[1] if len(sys.argv) > 1 else '.'; did = 0
FIX = [('/* patch SUBTWIN: really booked */',
  "return i && i.type === 'sub' && !/void|rejected|cancel|deleted/i.test(s(i.status)); });",
  "return i && i.type === 'sub' && i.deleted !== true && i._pmDenied !== true && !/void|reject|cancel|deleted|declin|denied/i.test(s(i.status)); });   /* patch SUBTWIN: really booked */"),
 ('/* patch SUBTWIN: on this job */',
  "      if (k) return invNo(h.invNum || h.invNo) === k;\n      var th",
  "      if (s(h.pid) !== s(iv.pid)) return false;   /* patch SUBTWIN: on this job */\n      if (k) return invNo(h.invNum || h.invNo) === k;\n      var th"),
 ('/* patch SUBTWIN2: */',
  "if (s(h.pid) !== s(iv.pid)) return false;   /* patch SUBTWIN: on this job */",
  "if (s(h.pid) !== s(iv.pid) && !(k && !s(h.pid) && Math.round(num(h.amt) * 100) === Math.round(num(iv.amt) * 100))) return false;   /* patch SUBTWIN: on this job */   /* patch SUBTWIN2: */ /* or it has no job yet and is the same number and amount */"),
 ('return Math.round(num(h.amt) * 100) === Math.round(num(iv.amt) * 100) && th && t',
  "return s(h.pid) === s(iv.pid) && Math.round(num(h.amt) * 100) === Math.round(num(iv.amt) * 100) && th && t",
  "return Math.round(num(h.amt) * 100) === Math.round(num(iv.amt) * 100) && th && t"),
 ('(same sub, same job, same invoice #',
  "same as one already booked (same sub, same invoice # — or no # and the same job + amount within 30 days): not booked twice */",
  "same as one already booked (same sub, same job, same invoice # — or no # and the same amount within 30 days): not booked twice */")]
for f in ('index.html', 'tools/subscope_tail.js'):
    p = os.path.join(root, f); t = t0 = open(p, encoding='utf-8', newline='').read()
    for mark, a, b in FIX:
        if mark in t: continue
        assert t.count(a) == 1, (f, t.count(a), a[:90]); t = t.replace(a, b)
    if t != t0: open(p, 'w', encoding='utf-8', newline='').write(t); did += 1
print('patched' if did else 'already patched')
