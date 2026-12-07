#!/usr/bin/env python3
"""patch LEADSCORE (owner 12/7): 📊 Lead scoreboard — "shows which lead sources actually turn into signed jobs and how fast each PM
follows up. You can see where to spend marketing money and who needs a nudge."

  python3 tools/patch_LEADSCORE.py [index.html]

What it puts in the page — one <script id="gc-patch-leadscore">, right after the marketing-numbers block it builds on:
  · netlify/functions/_lib/leadscore.js word for word (window.__gcLeadScore) — the numbers; the server's soc.js op mm_leadscore runs
    the same file for the Marketing Manager (sources only, no names).
  · tools/leadscore_tail.js word for word (window._gcLeadScore) — the scoreboard: Leads → 📊 Lead scoreboard (admins), 📣 Marketing →
    Dashboard / My leads (admins + the marketing role); 30 / 90 / 365 days or custom; 🏠 residential / 🏗 commercial bids / all;
    sort by any column, best / worst marked, every number opens the leads behind it.
  · the page's copy of netlify/functions/_lib/mktmath.js brought up to date (word for word): its Memphis-day formatter is made once
    (it was made on every call — most of the scoreboard's first-open time) and a lead's job is looked up once.
Anchors are asserted to occur exactly once; a re-run prints "already patched". Marker: /* LEADSCORE */
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
MARK = '/* LEADSCORE */'
CORE_HEAD = '\n/* LEADSCORE */ /* ═══ netlify/functions/_lib/leadscore.js (word for word) ═══ */\n'
TAIL_HEAD = '\n/* LEADSCORE */ /* ═══ tools/leadscore_tail.js (word for word) ═══ */\n'
END = '\n/* LEADSCORE end */\n'

def rd(rel): return open(os.path.join(ROOT, rel), encoding='utf-8').read()

def once(t, a, b):
    n = t.count(a)
    assert n == 1, 'anchor found %d times: %r' % (n, a[:100])
    return t.replace(a, b)

t = open(path, encoding='utf-8').read()
core, tail, mkm = rd('netlify/functions/_lib/leadscore.js'), rd('tools/leadscore_tail.js'), rd('netlify/functions/_lib/mktmath.js')
assert '</script' not in core and '</script' not in tail, 'a copy must not close the script'
OPEN = '<script id="gc-patch-leadscore">\n'
BLOCK = OPEN + CORE_HEAD.lstrip('\n') + core + TAIL_HEAD + tail + END + '</script>\n'

def sync_mktmath(t):
    a = '<script id="gc-patch-mktmath-core">\n'
    assert t.count(a) == 1, 'mktmath-core block found %d times' % t.count(a)
    i = t.index(a) + len(a); j = t.index('</script>\n', i)
    if t[i:j] == mkm: return t, False
    assert 'netlify/functions/_lib/mktmath.js — ONE copy' in t[i:j], 'the mktmath block does not look like the library copy'
    return t[:i] + mkm + t[j:], True

if MARK in t:
    assert t.count(OPEN) == 1
    i = t.index(OPEN); j = t.index('</script>\n', i) + len('</script>\n')
    t2 = t[:i] + BLOCK + t[j:]
    t2, ch = sync_mktmath(t2)
    if t2 == t:
        print('already patched'); sys.exit(0)
    open(path, 'w', encoding='utf-8').write(t2)
    print('already patched (the word-for-word copies brought up to date)'); sys.exit(0)

t, _ = sync_mktmath(t)
A = '</script>\n<script id="gc-patch-mktmath">\n'
t = once(t, A, '</script>\n' + BLOCK + '<script id="gc-patch-mktmath">\n')
open(path, 'w', encoding='utf-8').write(t)
print('patched')
