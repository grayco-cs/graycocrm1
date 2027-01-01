#!/usr/bin/env python3
"""patch YEARTURN (12/31): Projects opens on this year, and a job still running (or still a bid) from last year belongs to this year
(owner 12/29: jobs active before and after are in the current year). Finished and lost jobs stay in their own year.
Before, the first 2027 job would have hidden every running 2026 job. tools/yearback.js and its word-for-word copy in index.html. Run twice = nothing changes."""
import os
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = "function jobYear(p){\n"
N = A + ("  try { var k = W._gcJOCls ? W._gcJOCls(p) : ''; if (k === 'active' || k === 'bidding') return today().slice(0, 4); } catch (e) {}   /* patch YEARTURN: not finished = this year */\n")
B = " return (d || '2025-01-01').slice(0, 4);\n"
M = " d = (d || '2025-01-01').slice(0, 4); var ty = today().slice(0, 4); return d > ty ? ty : d;   /* never a year that has not begun (a day written after 6 PM) */\n"
for f in ('tools/yearback.js', 'index.html'):
    p = os.path.join(R, f); s = open(p, encoding='utf-8', newline='').read()
    if 'patch YEARTURN' in s: print(f, 'already patched'); continue
    assert s.count(A) == 1 and s.count(B) == 1, (f, s.count(A), s.count(B)); open(p, 'w', encoding='utf-8', newline='').write(s.replace(A, N).replace(B, M)); print(f, 'patched')
